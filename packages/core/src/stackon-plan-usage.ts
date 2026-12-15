// Stackon-only (not in upstream): reads the Stackon Plan's usage from Stackon Console (`GET {console}/api/plan/usage`,
// stackon-hq docs/paid-plan-design.md, "API contract v1"). The plan provider (plugin/provider/stackon-plan.ts) decides
// from it whether to offer the plan's models; the usage meter in the app and the TUI shows it.
export * as StackonPlanUsage from "./stackon-plan-usage.js"

import { StackonPlanUsage } from "@opencode/schema/stackon-plan-usage"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { httpClient } from "@opencode/util/effect/app-node-platform"
import { Context, Duration, Effect, Layer, Option, PubSub, Schema, Stream } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { Flag } from "./flag.js"
import { Integration } from "./integration.js"
import { StackonConsole } from "./stackon-console.js"

export const Info = StackonPlanUsage.Info
export type Info = StackonPlanUsage.Info

export class UnavailableError extends Schema.TaggedError<UnavailableError>()("StackonPlanUsage.UnavailableError", {
  message: Schema.String,
}) {}

export interface Interface {
  /**
   * The usage of the active Stackon Plan this location's Console sign-in has. Undefined while the `stackon_plan` flag
   * is off, the install isn't signed in, or the account has no active plan.
   */
  readonly get: () => Effect.Effect<Info | undefined, UnavailableError>
  /**
   * Whether each answer `get` had from Console showed an active plan. The plan provider checks its own state 15 minutes
   * apart, so it follows this to offer the plan's models as soon as the meter has seen a plan start or end.
   */
  readonly reads: Stream.Stream<boolean>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/StackonPlanUsage") {}

/** The body of `GET /api/plan/usage`. `credits` is null only for an account that never had a plan. */
export const Wire = Schema.Struct({
  plan: Schema.NullOr(
    Schema.Struct({
      id: Schema.String,
      name: Schema.String,
      status: Schema.String,
      periodEnd: Schema.String,
      graceUntil: Schema.optional(Schema.NullOr(Schema.String)),
    }),
  ),
  credits: Schema.optional(
    Schema.NullOr(
      Schema.Struct({
        available: Schema.Finite,
        thisMonth: Schema.Finite,
        carriedOver: Schema.Finite,
        topUps: Schema.Finite,
        nextExpiry: Schema.optional(Schema.NullOr(Schema.Struct({ credits: Schema.Finite, at: Schema.String }))),
      }),
    ),
  ),
  usedThisMonth: Schema.optional(
    Schema.Struct({ medium: Schema.Finite, high: Schema.Finite, background: Schema.Finite }),
  ),
  manageUrl: Schema.String,
})
export type Wire = typeof Wire.Type

const PlanError = Schema.Struct({ error: Schema.Struct({ type: Schema.String }) })
const decodeError = Schema.decodeUnknownOption(Schema.fromJsonString(PlanError))

/**
 * Asks Console for the account's plan usage. Undefined when Console says there is nothing to show: it no longer
 * accepts the device (401), the account has no plan (403), or the plan is switched off for everyone (503
 * `plan_disabled`). Fails on anything that may be transient, such as another 503, so callers keep what they had.
 */
export const read = Effect.fnUntraced(function* (http: HttpClient.HttpClient, server: string, access: string) {
  const response = yield* http.execute(
    HttpClientRequest.get(`${server}/api/plan/usage`).pipe(
      HttpClientRequest.acceptJson,
      HttpClientRequest.bearerToken(access),
    ),
  )
  if (response.status === 401 || response.status === 403) return undefined
  if (response.status === 503) {
    const body = Option.getOrUndefined(decodeError(yield* response.text))
    if (body?.error.type === "plan_disabled") return undefined
  }
  return yield* HttpClientResponse.filterStatusOk(response).pipe(
    Effect.flatMap(HttpClientResponse.schemaBodyJson(Wire)),
  )
})

/**
 * The meter of an active plan. `"active"` covers every usable state, a payment grace period included; an ended plan,
 * or an account that never had one, has no meter. Dates Console sent that can't be read are left out.
 */
export function info(wire: Wire): Info | undefined {
  if (wire.plan?.status !== "active" || !wire.credits) return undefined
  const periodEnd = Date.parse(wire.plan.periodEnd)
  if (!Number.isFinite(periodEnd)) return undefined
  const graceUntil = wire.plan.graceUntil ? Date.parse(wire.plan.graceUntil) : Number.NaN
  const expiresAt = wire.credits.nextExpiry ? Date.parse(wire.credits.nextExpiry.at) : Number.NaN
  return {
    plan: {
      id: wire.plan.id,
      name: wire.plan.name,
      periodEnd,
      ...(Number.isFinite(graceUntil) ? { graceUntil } : {}),
    },
    credits: {
      available: wire.credits.available,
      thisPeriod: wire.credits.thisMonth,
      carriedOver: wire.credits.carriedOver,
      topUps: wire.credits.topUps,
      ...(wire.credits.nextExpiry && Number.isFinite(expiresAt)
        ? { nextExpiry: { credits: wire.credits.nextExpiry.credits, at: expiresAt } }
        : {}),
    },
    used: wire.usedThisMonth ?? { medium: 0, high: 0, background: 0 },
    manageURL: wire.manageUrl,
  }
}

export const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const integrations = yield* Integration.Service
    const flags = yield* Flag.Service
    const http = yield* HttpClient.HttpClient
    const reads = yield* PubSub.sliding<boolean>(1)

    const get = Effect.fn("StackonPlanUsage.get")(function* () {
      if (!(yield* flags.enabled("stackon_plan"))) return undefined
      const connection = yield* integrations.connection.active(StackonConsole.integrationID)
      if (!connection) return undefined
      const credential = yield* integrations.connection
        .resolve(connection)
        .pipe(Effect.mapError((error) => new UnavailableError({ message: error.message })))
      if (credential?.type !== "oauth") return undefined
      const server =
        typeof credential.metadata?.server === "string" ? credential.metadata.server : StackonConsole.serverDefault()
      const wire = yield* read(http, server, credential.access).pipe(
        Effect.scoped,
        Effect.mapError(
          (error) => new UnavailableError({ message: `Stackon plan usage is unavailable: ${error.message}` }),
        ),
        Effect.timeoutOrElse({
          duration: Duration.seconds(15),
          orElse: () => Effect.fail(new UnavailableError({ message: "Stackon plan usage timed out" })),
        }),
      )
      const result = wire ? info(wire) : undefined
      yield* PubSub.publish(reads, result !== undefined)
      return result
    })

    return Service.of({ get, reads: Stream.fromPubSub(reads) })
  }),
)

export const node = makeLocationNode({
  service: Service,
  layer,
  deps: [Integration.node, Flag.node, httpClient],
})
