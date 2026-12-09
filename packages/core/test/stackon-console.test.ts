import { Credential } from "@opencode/core/credential"
import { Integration } from "@opencode/core/integration"
import { StackonConsole } from "@opencode/core/stackon-console"
import { describe, expect, test } from "bun:test"
import { Effect } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { advance, drain } from "./lib/clock"
import { testEffect } from "./lib/effect"
import { PluginTestLayer } from "./plugin/fixture"

const it = testEffect(PluginTestLayer)

type Sent = { url: string; authorization: string | undefined; body: unknown }

const consoleAPI = (sent: Sent[]) =>
  HttpClient.make((request) =>
    Effect.sync(() => {
      const body = request.body._tag === "Uint8Array" ? JSON.parse(new TextDecoder().decode(request.body.body)) : null
      sent.push({ url: request.url, authorization: request.headers.authorization, body })
      return HttpClientResponse.fromWeb(request, new Response(null, { status: 204 }))
    }),
  )

const signIn = Effect.fn(function* () {
  const credentials = yield* Credential.Service
  yield* credentials.create({
    integrationID: Integration.ID.make("stackon"),
    value: Credential.OAuth.make({
      type: "oauth",
      methodID: Integration.MethodID.make("device"),
      access: "stk_dev_token",
      refresh: "stk_dev_token",
      expires: 0,
      metadata: { server: "https://console.test/console", deviceID: "dev_1" },
    }),
  })
})

describe("StackonConsole", () => {
  test("picks the remote address out of the server's URLs", () => {
    expect(StackonConsole.remoteURL(["https://abc.tunnel.example"])).toBe("https://abc.tunnel.example")
    expect(StackonConsole.remoteURL(["http://127.0.0.1:4096", "https://abc.tunnel.example"])).toBe(
      "https://abc.tunnel.example",
    )
    expect(StackonConsole.remoteURL([])).toBeNull()
  })

  it.effect("reports the remote address at startup, when it changes and every 15 minutes", () =>
    Effect.gen(function* () {
      yield* signIn()
      const sent: Sent[] = []
      const remote = { urls: [] as string[] }
      yield* StackonConsole.heartbeat(() => remote.urls).pipe(
        Effect.provideService(HttpClient.HttpClient, consoleAPI(sent)),
        Effect.forkScoped({ startImmediately: true }),
      )
      yield* advance(() => sent.length === 1)
      expect(sent[0]).toMatchObject({
        url: "https://console.test/console/api/device/heartbeat",
        authorization: "Bearer stk_dev_token",
        body: { remoteURL: null },
      })

      // Remote access connects: reported within one check.
      remote.urls = ["https://abc.tunnel.example"]
      yield* TestClock.adjust(StackonConsole.checkInterval)
      yield* advance(() => sent.length === 2)
      expect(sent[1].body).toMatchObject({ remoteURL: "https://abc.tunnel.example" })

      // Unchanged: nothing until 15 minutes after the last report.
      yield* TestClock.adjust("10 minutes")
      yield* drain
      expect(sent.length).toBe(2)
      yield* TestClock.adjust("6 minutes")
      yield* advance(() => sent.length === 3)
      expect(sent[2].body).toMatchObject({ remoteURL: "https://abc.tunnel.example" })
    }),
  )

  it.effect("sends nothing while the install isn't signed in to Console", () =>
    Effect.gen(function* () {
      const sent: Sent[] = []
      yield* StackonConsole.heartbeat(() => ["https://abc.tunnel.example"]).pipe(
        Effect.provideService(HttpClient.HttpClient, consoleAPI(sent)),
        Effect.forkScoped({ startImmediately: true }),
      )
      yield* drain
      yield* TestClock.adjust("20 minutes")
      yield* drain
      expect(sent).toEqual([])
    }),
  )

  it.effect("keeps going when Console fails", () =>
    Effect.gen(function* () {
      yield* signIn()
      const attempts = { count: 0 }
      const failing = HttpClient.make((request) =>
        Effect.sync(() => {
          attempts.count++
          return HttpClientResponse.fromWeb(request, new Response("down", { status: 503 }))
        }),
      )
      yield* StackonConsole.heartbeat(() => []).pipe(
        Effect.provideService(HttpClient.HttpClient, failing),
        Effect.forkScoped({ startImmediately: true }),
      )
      yield* advance(() => attempts.count === 1)
      yield* TestClock.adjust("15 minutes")
      yield* advance(() => attempts.count === 2)
    }),
  )
})
