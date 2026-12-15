// Stackon-only (not in upstream): GET /api/experimental/usage/plan, the Stackon Plan's usage meter.
import fs from "node:fs/promises"
import path from "node:path"
import { expect } from "bun:test"
import { StackonPlanUsage } from "@opencode/core/stackon-plan-usage"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { Effect, Layer, Stream } from "effect"
import { tmpdir } from "../../core/test/fixture/tmpdir"
import { it } from "../../core/test/lib/effect"
import { ServerFetch } from "../src/fetch"

/** Requests a location's plan usage from a server whose StackonPlanUsage answers with `get`. */
const request = (get: StackonPlanUsage.Interface["get"]) =>
  Effect.gen(function* () {
    const tmp = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("opencode-usage-plan-endpoint-")))
    const global = path.join(tmp.path, "global")
    yield* Effect.promise(() => fs.mkdir(global))
    const handler = yield* ServerFetch.make(
      {
        database: { path: ":memory:" },
        config: { directory: global },
        fs: { filewatcher: false },
        models: { fetch: false },
      },
      {
        overrides: [
          StackonPlanUsage.node.replace(
            makeLocationNode({
              service: StackonPlanUsage.Service,
              layer: Layer.succeed(StackonPlanUsage.Service, StackonPlanUsage.Service.of({ get, reads: Stream.never })),
              deps: [],
            }),
          ),
        ],
      },
    )
    const url = new URL("/api/experimental/usage/plan", "http://opencode.local")
    url.searchParams.set("location[directory]", tmp.path)
    const response = yield* Effect.promise(() => handler(new Request(url)))
    return { status: response.status, body: yield* Effect.promise(() => response.json()) }
  })

it.live("returns the usage of the Stackon Plan a location's Console sign-in has", () =>
  Effect.gen(function* () {
    const usage: StackonPlanUsage.Info = {
      plan: { id: "base", name: "Base", periodEnd: 1799625600000, graceUntil: 1799884800000 },
      credits: {
        available: 1234.56,
        thisPeriod: 800,
        carriedOver: 334.56,
        topUps: 100,
        nextExpiry: { credits: 334.56, at: 1798761600000 },
      },
      used: { medium: 210.4, high: 55, background: 0.9 },
      manageURL: "https://stackon.ai/console/plan",
    }
    const result = yield* request(() => Effect.succeed(usage))

    expect(result.status).toBe(200)
    expect(result.body).toMatchObject({ data: usage })
  }),
)

it.live("returns null for a location without an active Stackon Plan", () =>
  Effect.gen(function* () {
    const result = yield* request(() => Effect.succeed(undefined))

    expect(result.status).toBe(200)
    expect(result.body).toMatchObject({ data: null })
  }),
)

it.live("reports plan usage Stackon Console can't provide as unavailable", () =>
  Effect.gen(function* () {
    const result = yield* request(() =>
      Effect.fail(new StackonPlanUsage.UnavailableError({ message: "Stackon plan usage timed out" })),
    )

    expect(result.status).toBe(503)
    expect(result.body).toMatchObject({ message: "Stackon plan usage timed out", service: "stackon-console" })
  }),
)
