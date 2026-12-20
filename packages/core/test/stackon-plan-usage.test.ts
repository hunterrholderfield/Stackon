import { expect } from "bun:test"
import { Credential } from "@opencode/core/credential"
import { Flag } from "@opencode/core/flag"
import { Integration } from "@opencode/core/integration"
import { StackonPlanUsage } from "@opencode/core/stackon-plan-usage"
import { Effect, Exit, Layer } from "effect"
import { HttpClient, type HttpClientRequest, HttpClientResponse } from "effect/http"
import { testEffect } from "./lib/effect"

const it = testEffect(Layer.empty)

const unused = () => Effect.die("unused")

const signedIn = Credential.OAuth.make({
  type: "oauth",
  methodID: Integration.MethodID.make("device"),
  access: "stk_dev_token",
  refresh: "stk_dev_token",
  expires: 0,
  metadata: { server: "https://stackon.test/console", deviceID: "dev_1" },
})

// `GET /api/plan/usage` as API contract v1 describes it.
const body = {
  plan: { id: "base", name: "Base", status: "active", periodEnd: "2027-01-11T00:00:00Z" },
  credits: {
    available: 1234.56,
    thisMonth: 800,
    carriedOver: 334.56,
    topUps: 100,
    nextExpiry: { credits: 334.56, at: "2027-01-01T00:00:00Z" },
  },
  usedThisMonth: { medium: 210.4, high: 55, background: 0.9 },
  manageUrl: "https://stackon.test/console/plan",
}

const planError = (status: number, type: string) =>
  Response.json({ type: "error", error: { type, message: type } }, { status })

/** Reads the plan usage of a location whose active Stackon Console connection resolves to `credential`. */
const read = (
  credential: Credential.Value | undefined,
  respond: () => Response,
  options: { flag?: string; requests?: HttpClientRequest.HttpClientRequest[] } = {},
) =>
  Effect.flatMap(StackonPlanUsage.Service, (usage) => usage.get()).pipe(
    Effect.provide(
      StackonPlanUsage.layer.pipe(
        Layer.provide(
          Layer.mergeAll(
            Flag.testLayer([], { app: { channel: "latest" }, overrides: options.flag ?? "stackon_plan" }),
            Layer.mock(Integration.Service, {
              revision: () => 0,
              get: unused,
              connection: {
                active: () =>
                  Effect.succeed(
                    credential && {
                      type: "credential" as const,
                      id: Credential.ID.make("console"),
                      label: "Stackon Console",
                      method: "oauth" as const,
                    },
                  ),
                resolve: () => Effect.succeed(credential),
                key: unused,
                external: unused,
                activate: unused,
                remove: unused,
                status: unused,
              },
              oauth: { connect: unused, status: unused, complete: unused, cancel: unused },
              command: { connect: unused, status: unused, cancel: unused },
            }),
            Layer.succeed(
              HttpClient.HttpClient,
              HttpClient.make((request: HttpClientRequest.HttpClientRequest) =>
                Effect.sync(() => {
                  options.requests?.push(request)
                  return HttpClientResponse.fromWeb(request, respond())
                }),
              ),
            ),
          ),
        ),
      ),
    ),
  )

it.effect("reads an active plan's credits and usage from the Console the install signed in to", () =>
  Effect.gen(function* () {
    const requests: HttpClientRequest.HttpClientRequest[] = []
    const usage = yield* read(signedIn, () => Response.json(body), { requests })

    expect(usage).toEqual({
      plan: { id: "base", name: "Base", status: "active", periodEnd: Date.parse("2027-01-11T00:00:00Z") },
      credits: {
        available: 1234.56,
        thisPeriod: 800,
        carriedOver: 334.56,
        topUps: 100,
        nextExpiry: { credits: 334.56, at: Date.parse("2027-01-01T00:00:00Z") },
      },
      used: { medium: 210.4, high: 55, background: 0.9 },
      manageURL: "https://stackon.test/console/plan",
    })
    expect(requests.map((request) => [request.url, request.headers.authorization])).toEqual([
      ["https://stackon.test/console/api/plan/usage", "Bearer stk_dev_token"],
    ])
  }),
)

it.effect("retains a suspended summary and leaves out an expiry when no credits are left to expire", () =>
  Effect.gen(function* () {
    const usage = yield* read(signedIn, () =>
      Response.json({
        ...body,
        plan: { ...body.plan, status: "suspended" },
        credits: { available: 0, thisMonth: 0, carriedOver: 0, topUps: 0, nextExpiry: null },
      }),
    )

    expect(usage?.plan.status).toBe("suspended")
    expect(usage?.used).toEqual(body.usedThisMonth)
    expect(usage?.manageURL).toBe(body.manageUrl)
    expect(usage?.credits).toEqual({ available: 0, thisPeriod: 0, carriedOver: 0, topUps: 0 })
  }),
)

it.effect("has no meter for an ended plan, an account that never had one, or one Console has nothing for", () =>
  Effect.gen(function* () {
    expect(yield* read(signedIn, () => Response.json({ ...body, plan: { ...body.plan, status: "ended" } }))).toBe(
      undefined,
    )
    expect(yield* read(signedIn, () => Response.json({ ...body, plan: null, credits: null }))).toBe(undefined)
    expect(yield* read(signedIn, () => planError(401, "authentication_error"))).toBe(undefined)
    expect(yield* read(signedIn, () => planError(403, "no_plan"))).toBe(undefined)
    expect(yield* read(signedIn, () => planError(503, "plan_disabled"))).toBe(undefined)
  }),
)

it.effect("asks Console nothing while signed out or while the stackon_plan flag is off", () =>
  Effect.gen(function* () {
    const requests: HttpClientRequest.HttpClientRequest[] = []
    expect(yield* read(undefined, () => Response.json(body), { requests })).toBe(undefined)
    expect(yield* read(signedIn, () => Response.json(body), { requests, flag: "-stackon_plan" })).toBe(undefined)
    expect(requests).toEqual([])
  }),
)

it.effect("reports usage Console can't provide right now as unavailable", () =>
  Effect.gen(function* () {
    const unavailable = yield* Effect.exit(read(signedIn, () => planError(503, "plan_unavailable")))
    const malformed = yield* Effect.exit(read(signedIn, () => Response.json({ plan: "base" })))

    for (const exit of [unavailable, malformed]) {
      expect(Exit.isFailure(exit)).toBe(true)
      if (Exit.isFailure(exit)) expect(String(exit.cause)).toContain("Stackon plan usage is unavailable")
    }
  }),
)
