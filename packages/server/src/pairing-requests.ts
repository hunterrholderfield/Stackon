// Stackon-only (not in upstream): phones asking through Stackon Console to pair with this computer
// (docs/stackon-mobile-v2.1-design.md). Console carries the request and the answer but never sees the pairing code.
export * as PairingRequests from "./pairing-requests"

import { hostname } from "node:os"
import { App } from "@opencode/core/app"
import { Bus } from "@opencode/core/bus"
import { Credential } from "@opencode/core/credential"
import { PushCrypto } from "@opencode/core/push/crypto"
import { StackonConsole } from "@opencode/core/stackon-console"
import { ConsolePairing } from "@opencode/schema/console-pairing"
import { makeGlobalNode } from "@opencode/util/effect/app-node"
import { httpClient } from "@opencode/util/effect/app-node-platform"
import { Clock, Context, Duration, Effect, Layer, Option, Schema, Scope } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import type { EventFeed } from "./event-feed"
import { ServerPairing } from "./pairing"

/** How often Console is asked while an app is connected to the event stream (D2: approval shows within ~15 s). */
export const activeInterval = Duration.seconds(15)
/** How often Console is asked while no app is connected. */
export const idleInterval = Duration.seconds(60)

export class NotFoundError extends Schema.TaggedError<NotFoundError>()("PairingRequests.NotFoundError", {
  id: Schema.String,
}) {}

/** Console already has an answer (or no longer has the request), or another window is answering it now. */
export class AnsweredError extends Schema.TaggedError<AnsweredError>()("PairingRequests.AnsweredError", {
  id: Schema.String,
}) {}

/** The phone's public key is not a P-256 point, so nothing can be encrypted to it. */
export class InvalidKeyError extends Schema.TaggedError<InvalidKeyError>()("PairingRequests.InvalidKeyError", {
  id: Schema.String,
}) {}

export class UnavailableError extends Schema.TaggedError<UnavailableError>()("PairingRequests.UnavailableError", {
  message: Schema.String,
}) {}

export interface Interface {
  /**
   * Asks Console for new requests every 15 seconds while an app is connected, else every minute, and only while the
   * install is signed in to Console. Announces new requests and resolves lapsed ones. Never fails.
   */
  readonly run: Effect.Effect<never>
  /** The unanswered requests, without the phones' keys. */
  readonly list: () => Effect.Effect<ReadonlyArray<ConsolePairing.Request>>
  /**
   * Approves or denies a request through Console. Approving mints a pairing code and seals it with `urls` and this
   * computer's name to the phone's key; the code never leaves this process otherwise.
   */
  readonly answer: (
    id: string,
    approve: boolean,
    urls: ReadonlyArray<string>,
  ) => Effect.Effect<void, NotFoundError | AnsweredError | InvalidKeyError | UnavailableError>
  /** Counts an app as connected until the scope closes. */
  readonly attach: Effect.Effect<void, never, Scope.Scope>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/server/PairingRequests") {}

const Listed = Schema.Struct({
  requests: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      phoneName: Schema.String,
      publicKey: Schema.String,
      createdAt: Schema.String,
      expiresAt: Schema.String,
    }),
  ),
})
type Pending = (typeof Listed.Type)["requests"][number]

const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const app = yield* App.Service
    const bus = yield* Bus.Service
    const credentials = yield* Credential.Service
    const codes = yield* ServerPairing.Service
    const client = yield* HttpClient.HttpClient
    const http = HttpClient.mapRequest(client, HttpClientRequest.setHeader("User-Agent", App.useragent(app)))

    // Unanswered requests by id. `answering` while an answer is on its way to Console: a poll does not drop it, and a
    // second window answering it gets a conflict.
    const pending = new Map<string, { readonly request: Pending; answering: boolean }>()
    // `failing` keeps a failure streak to one warning instead of one every poll.
    const state = { streams: 0, polled: undefined as number | undefined, failing: false }

    const resolve = (id: string, outcome: ConsolePairing.Outcome) =>
      Effect.suspend(() => {
        if (!pending.delete(id)) return Effect.void
        return bus.publish(ConsolePairing.Event.Resolved, { id, outcome }).pipe(Effect.asVoid)
      })

    const announce = (request: Pending) =>
      Effect.suspend(() => {
        pending.set(request.id, { request, answering: false })
        return bus
          .publish(ConsolePairing.Event.Requested, {
            id: request.id,
            phoneName: request.phoneName,
            createdAt: request.createdAt,
            expiresAt: request.expiresAt,
          })
          .pipe(Effect.asVoid)
      })

    const warn = (message: string, detail?: unknown) =>
      Effect.suspend(() => {
        if (state.failing) return Effect.void
        state.failing = true
        return Effect.logWarning(message, detail)
      })

    const poll = Effect.gen(function* () {
      const signedIn = yield* StackonConsole.account(credentials)
      if (!signedIn) return
      const response = yield* http.execute(
        HttpClientRequest.get(`${signedIn.server}/api/device/pair-requests`).pipe(
          HttpClientRequest.bearerToken(signedIn.token),
        ),
      )
      if (response.status === 401)
        return yield* warn("Stackon Console no longer accepts this device. Run `stackon login` to reconnect.")
      if (response.status !== 200)
        return yield* warn("Stackon Console pairing requests failed", { status: response.status })
      const listed = yield* HttpClientResponse.schemaBodyJson(Listed)(response)
      state.failing = false
      const now = yield* Clock.currentTimeMillis
      const current = listed.requests.filter((request) => Date.parse(request.expiresAt) > now)
      const ids = new Set(current.map((request) => request.id))
      // Gone from Console without an answer from here: it lapsed or was deleted there.
      yield* Effect.forEach(
        [...pending.values()].filter((entry) => !entry.answering && !ids.has(entry.request.id)),
        (entry) => resolve(entry.request.id, "expired"),
        { discard: true },
      )
      yield* Effect.forEach(
        current.filter((request) => !pending.has(request.id)),
        announce,
        { discard: true },
      )
    }).pipe(
      Effect.scoped,
      Effect.timeout(Duration.seconds(30)),
      Effect.catchCause((cause) => warn("Stackon Console pairing requests failed", cause)),
    )

    const expire = Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis
      yield* Effect.forEach(
        [...pending.values()].filter((entry) => !entry.answering && Date.parse(entry.request.expiresAt) <= now),
        (entry) => resolve(entry.request.id, "expired"),
        { discard: true },
      )
    })

    // Wakes every 15 seconds, so an app that connects while idle speeds polling up within one tick.
    const tick = Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis
      if (state.polled === undefined || state.streams > 0 || now - state.polled >= Duration.toMillis(idleInterval)) {
        state.polled = now
        yield* poll
      }
      yield* expire
    }).pipe(Effect.catchCause((cause) => Effect.logWarning("Stackon Console pairing failed", cause)))

    const seal = Effect.fnUntraced(function* (request: Pending, urls: ReadonlyArray<string>) {
      const agreement = PushCrypto.agree(
        PushCrypto.newServerKey(),
        request.publicKey,
        request.id,
        StackonConsole.pairingContext,
      )
      if (Option.isNone(agreement)) return yield* new InvalidKeyError({ id: request.id })
      const pairing = yield* codes.issue()
      // The phone redeems the code like a scanned QR code, which carries no loopback addresses either.
      const plaintext = JSON.stringify({ code: pairing.code, urls: urls.filter(reachable), name: hostname() })
      return {
        approve: true,
        serverKey: agreement.value.serverKey,
        box: PushCrypto.seal(agreement.value.secret, request.id, plaintext, undefined, StackonConsole.pairingContext),
      }
    })

    const send = Effect.fnUntraced(function* (request: Pending, approve: boolean, urls: ReadonlyArray<string>) {
      const signedIn = yield* StackonConsole.account(credentials)
      if (!signedIn)
        return yield* new UnavailableError({ message: "This computer is not signed in to Stackon Console" })
      const body = approve ? yield* seal(request, urls) : { approve: false }
      const response = yield* http
        .execute(
          HttpClientRequest.post(`${signedIn.server}/api/device/pair-requests/${encodeURIComponent(request.id)}`).pipe(
            HttpClientRequest.bearerToken(signedIn.token),
            HttpClientRequest.bodyJsonUnsafe(body),
          ),
        )
        .pipe(
          Effect.scoped,
          Effect.timeout(Duration.seconds(30)),
          Effect.mapError(() => new UnavailableError({ message: "Could not reach Stackon Console" })),
        )
      if (response.status === 409) {
        yield* resolve(request.id, "expired")
        return yield* new AnsweredError({ id: request.id })
      }
      if (response.status >= 300)
        return yield* new UnavailableError({ message: `Stackon Console answered ${response.status}` })
      yield* resolve(request.id, approve ? "approved" : "denied")
    })

    return Service.of({
      run: tick.pipe(Effect.andThen(Effect.sleep(activeInterval)), Effect.forever),
      list: Effect.fn("PairingRequests.list")(function* () {
        const now = yield* Clock.currentTimeMillis
        return [...pending.values()]
          .filter((entry) => !entry.answering && Date.parse(entry.request.expiresAt) > now)
          .map((entry) => ({
            id: entry.request.id,
            phoneName: entry.request.phoneName,
            createdAt: entry.request.createdAt,
            expiresAt: entry.request.expiresAt,
          }))
      }),
      answer: Effect.fn("PairingRequests.answer")(function* (id, approve, urls) {
        const now = yield* Clock.currentTimeMillis
        const entry = pending.get(id)
        if (!entry || Date.parse(entry.request.expiresAt) <= now) return yield* new NotFoundError({ id })
        if (entry.answering) return yield* new AnsweredError({ id })
        // Claimed before the first wait, so a second window's answer gets a conflict.
        entry.answering = true
        yield* send(entry.request, approve, urls).pipe(
          Effect.onError(() =>
            Effect.sync(() => {
              entry.answering = false
            }),
          ),
        )
      }),
      attach: Effect.acquireRelease(
        Effect.sync(() => {
          state.streams++
        }),
        () =>
          Effect.sync(() => {
            state.streams--
          }),
      ),
    })
  }),
)

export const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [App.node, Bus.node, Credential.node, ServerPairing.node, httpClient],
})

/** Counts every open event stream as a connected app, which speeds polling up. */
export const extension = Effect.gen(function* () {
  const requests = yield* Service
  return { open: () => requests.attach } satisfies EventFeed.Extension
})

function reachable(url: string) {
  const host = URL.parse(url)?.hostname
  return host !== undefined && host !== "localhost" && host !== "[::1]" && !host.startsWith("127.")
}
