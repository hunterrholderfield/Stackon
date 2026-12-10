import { beforeEach, describe, expect } from "bun:test"
import { createDecipheriv, createECDH, hkdfSync } from "node:crypto"
import { hostname } from "node:os"
import { Bus } from "@opencode/core/bus"
import { Credential } from "@opencode/core/credential"
import { Database } from "@opencode/core/database/database"
import { Integration } from "@opencode/core/integration"
import { ConsolePairing } from "@opencode/schema/console-pairing"
import { httpClient } from "@opencode/util/effect/app-node-platform"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { Effect, Exit, Layer, Schema, Scope, Stream } from "effect"
import { HttpClient, HttpClientResponse, HttpServer } from "effect/http"
import { TestClock } from "effect/testing"
import { tmpdirScoped } from "../../core/test/fixture/tmpdir"
import { advance } from "../../core/test/lib/clock"
import { it, testEffect } from "../../core/test/lib/effect"
import { ServerPairing } from "../src/pairing"
import { PairingRequests } from "../src/pairing-requests"
import { ServerProcess } from "../src/process"

const server = "https://console.test/console"
const id = "0b6f7a52-8d0e-4b8f-9a51-3c1f0e2d4a6b"

interface Sent {
  readonly method: string
  readonly url: string
  readonly authorization: string | undefined
  readonly body: unknown
}

// What the fake Console lists and answers, and what it was sent; reset before each test.
const fake = {
  requests: [] as Array<Record<string, string>>,
  listStatus: 200,
  answerStatus: 204,
  sent: [] as Sent[],
}

beforeEach(() => {
  fake.requests = []
  fake.listStatus = 200
  fake.answerStatus = 204
  fake.sent = []
})

const consoleAPI = HttpClient.make((request) =>
  Effect.sync(() => {
    const body = request.body._tag === "Uint8Array" ? JSON.parse(new TextDecoder().decode(request.body.body)) : null
    fake.sent.push({ method: request.method, url: request.url, authorization: request.headers.authorization, body })
    if (request.method === "GET")
      return HttpClientResponse.fromWeb(
        request,
        Response.json({ requests: fake.requests }, { status: fake.listStatus }),
      )
    return HttpClientResponse.fromWeb(request, new Response(null, { status: fake.answerStatus }))
  }),
)

const pairing = testEffect(
  LayerNode.compile(LayerNode.group([PairingRequests.node, ServerPairing.node, Credential.node, Bus.node]), {
    replacements: [
      Database.node.replace(Database.configured({ path: ":memory:" })),
      httpClient.replace(Layer.succeed(HttpClient.HttpClient, consoleAPI)),
    ],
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
      metadata: { server, deviceID: "dev_1" },
    }),
  })
})

// The phone's half: a one-time P-256 key pair, and opening the box exactly as Stackon Mobile does.
const phone = () => {
  const keys = createECDH("prime256v1")
  keys.generateKeys()
  return {
    publicKey: keys.getPublicKey("base64"),
    open: (requestID: string, serverKey: string, box: string) => {
      const shared = keys.computeSecret(Buffer.from(serverKey, "base64"))
      const key = Buffer.from(hkdfSync("sha256", shared, Buffer.from(requestID, "utf8"), "Stackon pairing v1", 32))
      const raw = Buffer.from(box, "base64")
      const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12))
      decipher.setAAD(Buffer.from(`Stackon pairing v1:${requestID}`, "utf8"))
      decipher.setAuthTag(raw.subarray(raw.length - 16))
      return JSON.parse(
        Buffer.concat([decipher.update(raw.subarray(12, raw.length - 16)), decipher.final()]).toString(),
      )
    },
  }
}

// TestClock starts at the epoch, so requests are dated from there.
const request = (publicKey: string) => ({
  id,
  phoneName: "Hunter's iPhone",
  publicKey,
  createdAt: new Date(0).toISOString(),
  expiresAt: new Date(120_000).toISOString(),
})

// Lets real promise work (reading a response body) finish without moving the clock.
const settle = TestClock.withLive(Effect.sleep("10 millis"))

const gets = () => fake.sent.filter((sent) => sent.method === "GET").length

const start = Effect.fn(function* () {
  const requests = yield* PairingRequests.Service
  const bus = yield* Bus.Service
  const events: Array<{ type: string; data: unknown }> = []
  yield* bus.subscribe([ConsolePairing.Event.Requested, ConsolePairing.Event.Resolved]).pipe(
    Stream.runForEach((event) => Effect.sync(() => events.push({ type: event.type, data: event.data }))),
    Effect.forkScoped({ startImmediately: true }),
  )
  yield* requests.run.pipe(Effect.forkScoped({ startImmediately: true }))
  return { requests, events }
})

describe("PairingRequests", () => {
  pairing.effect("asks Console only while the install is signed in", () =>
    Effect.gen(function* () {
      yield* start()
      yield* settle
      yield* TestClock.adjust("2 minutes")
      yield* settle
      expect(fake.sent).toEqual([])

      yield* signIn()
      yield* TestClock.adjust("1 minute")
      yield* advance(() => gets() === 1)
      expect(fake.sent[0]).toMatchObject({
        method: "GET",
        url: `${server}/api/device/pair-requests`,
        authorization: "Bearer stk_dev_token",
      })
    }),
  )

  pairing.effect("asks every 15 seconds while an app is connected, every minute otherwise", () =>
    Effect.gen(function* () {
      yield* signIn()
      const started = yield* start()
      yield* advance(() => gets() === 1)

      yield* TestClock.adjust("40 seconds")
      yield* settle
      expect(gets()).toBe(1)
      yield* TestClock.adjust("25 seconds")
      yield* advance(() => gets() === 2)

      const app = yield* Scope.make()
      yield* started.requests.attach.pipe(Scope.provide(app))
      yield* TestClock.adjust("15 seconds")
      yield* advance(() => gets() === 3)
      yield* TestClock.adjust("15 seconds")
      yield* advance(() => gets() === 4)

      yield* Scope.close(app, Exit.void)
      yield* TestClock.adjust("30 seconds")
      yield* settle
      expect(gets()).toBe(4)
    }),
  )

  pairing.effect("announces a new request, lists it without the phone's key, and expires it", () =>
    Effect.gen(function* () {
      yield* signIn()
      fake.requests = [request(phone().publicKey)]
      const started = yield* start()
      yield* advance(() => started.events.length === 1)
      expect(started.events[0]).toEqual({
        type: "experimental.pairing.requested",
        data: {
        id,
        phoneName: "Hunter's iPhone",
        createdAt: new Date(0).toISOString(),
        expiresAt: new Date(120_000).toISOString(),
      },
      })
      expect(yield* started.requests.list()).toEqual([
        {
          id,
          phoneName: "Hunter's iPhone",
          createdAt: new Date(0).toISOString(),
          expiresAt: new Date(120_000).toISOString(),
        },
      ])

      yield* TestClock.adjust("2 minutes")
      yield* advance(() => started.events.length === 2)
      expect(started.events[1]).toEqual({ type: "experimental.pairing.resolved", data: { id, outcome: "expired" } })
      expect(yield* started.requests.list()).toEqual([])
    }),
  )

  pairing.effect("approving sends the phone a box that opens to a code this server accepts", () =>
    Effect.gen(function* () {
      yield* signIn()
      const device = phone()
      fake.requests = [request(device.publicKey)]
      const started = yield* start()
      yield* advance(() => started.events.length === 1)

      yield* started.requests.answer(id, true, [
        "http://127.0.0.1:4096",
        "http://192.168.1.20:4096",
        "https://abc.tunnel.example",
      ])
      const answer = fake.sent.find((sent) => sent.method === "POST")
      expect(answer).toMatchObject({
        url: `${server}/api/device/pair-requests/${id}`,
        authorization: "Bearer stk_dev_token",
        body: { approve: true },
      })
      const body = Schema.decodeUnknownSync(Schema.Struct({ serverKey: Schema.String, box: Schema.String }))(
        answer?.body,
      )
      const opened = device.open(id, body.serverKey, body.box)
      expect(opened).toEqual({
        code: expect.any(String),
        urls: ["http://192.168.1.20:4096", "https://abc.tunnel.example"],
        name: hostname(),
      })
      const codes = yield* ServerPairing.Service
      expect(yield* codes.consume(opened.code)).toBe(true)

      expect(started.events[1]).toEqual({ type: "experimental.pairing.resolved", data: { id, outcome: "approved" } })
      expect(yield* started.requests.list()).toEqual([])
      const again = yield* started.requests.answer(id, true, []).pipe(Effect.flip)
      expect(again._tag).toBe("PairingRequests.NotFoundError")
    }),
  )

  pairing.effect("denying tells Console no and sends nothing else", () =>
    Effect.gen(function* () {
      yield* signIn()
      fake.requests = [request(phone().publicKey)]
      const started = yield* start()
      yield* advance(() => started.events.length === 1)

      yield* started.requests.answer(id, false, ["https://abc.tunnel.example"])
      expect(fake.sent.find((sent) => sent.method === "POST")?.body).toEqual({ approve: false })
      expect(started.events[1]).toEqual({ type: "experimental.pairing.resolved", data: { id, outcome: "denied" } })
    }),
  )

  pairing.effect("a request Console already answered conflicts and goes away", () =>
    Effect.gen(function* () {
      yield* signIn()
      fake.requests = [request(phone().publicKey)]
      fake.answerStatus = 409
      const started = yield* start()
      yield* advance(() => started.events.length === 1)

      const error = yield* started.requests.answer(id, true, []).pipe(Effect.flip)
      expect(error._tag).toBe("PairingRequests.AnsweredError")
      expect(started.events[1]).toEqual({ type: "experimental.pairing.resolved", data: { id, outcome: "expired" } })
      expect(yield* started.requests.list()).toEqual([])
    }),
  )

  pairing.effect("keeps the request when Console cannot take the answer", () =>
    Effect.gen(function* () {
      yield* signIn()
      fake.requests = [request(phone().publicKey)]
      fake.answerStatus = 503
      const started = yield* start()
      yield* advance(() => started.events.length === 1)

      const error = yield* started.requests.answer(id, false, []).pipe(Effect.flip)
      expect(error._tag).toBe("PairingRequests.UnavailableError")
      expect((yield* started.requests.list()).map((item) => item.id)).toEqual([id])
      expect(started.events).toHaveLength(1)
    }),
  )
})

it.live("serves the experimental pairing routes", () =>
  Effect.gen(function* () {
    const directory = (yield* tmpdirScoped("opencode-pairing-routes-")).path
    const started = yield* ServerProcess.start<never, never>({
      password: "secret",
      app: { version: "test-version" },
      database: { path: ":memory:" },
      models: { fetch: false },
      config: { directory, project: false },
      fs: { filewatcher: false },
      hostname: "127.0.0.1",
      port: 0,
    })
    const base = HttpServer.formatAddress(started.address)
    const call = (path: string, init: RequestInit = {}) =>
      Effect.promise(async () => {
        const response = await fetch(`${base}${path}`, {
          ...init,
          headers: { authorization: `Basic ${btoa("opencode:secret")}`, "content-type": "application/json" },
        })
        const text = await response.text()
        return { status: response.status, body: text ? JSON.parse(text) : undefined }
      })

    expect(yield* call("/api/experimental/pairing/requests")).toEqual({ status: 200, body: { data: [] } })
    const unknown = yield* call(`/api/experimental/pairing/requests/${id}`, {
      method: "POST",
      body: JSON.stringify({ approve: true }),
    })
    expect(unknown.status).toBe(404)
  }),
)
