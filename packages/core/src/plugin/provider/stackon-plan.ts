// Stackon-only (not in upstream): the "Stackon" provider of the paid Stackon Plan (stackon-hq
// docs/paid-plan-design.md, "API contract v1"; Console side: hunterrholderfield/stackon-console, /api/plan/*). It is
// offered only while this install is signed in to Stackon Console and `GET {console}/api/plan/usage` reports an active
// plan; the Console plugin (stackon.ts) runs `check` at sign-in, at startup and on its 15-minute sync, and it runs
// again when the usage meter's read of Console disagrees with what it has. Requests use Anthropic's Messages format at
// `{console}/api/plan/v1` with the device token as a bearer token. The Console's gateway picks the real model and
// effort, so users only choose a thinking level and get no effort or variant control.
export * as StackonPlan from "./stackon-plan.js"

import type { Context } from "@opencode/plugin/effect/plugin"
import { Model } from "@opencode/schema/model"
import { Duration, Effect, Option, Schema, Scope, Semaphore, Stream } from "effect"
import type { HttpClient } from "effect/http"
import { Provider } from "../../provider.js"
import { StackonConsole } from "../../stackon-console.js"
import { StackonPlanUsage } from "../../stackon-plan-usage.js"
import { activeCredential } from "./credential-settings.js"

export const providerID = Provider.ID.make("stackon-plan")
export const medium = Model.ID.make("stackon-medium")
export const high = Model.ID.make("stackon-high")
/** Background calls such as session titles. Hidden from the model list; the subscriber's credits pay for them. */
export const small = Model.ID.make("stackon-small")

// The contract's error body: Anthropic's error shape, plus a top-level `manage_url` on plan errors. One inside `error`
// is still read as a fallback.
const PlanError = Schema.Struct({
  error: Schema.Struct({ type: Schema.String, manage_url: Schema.optional(Schema.String) }),
  manage_url: Schema.optional(Schema.String),
})
const decodeError = Schema.decodeUnknownOption(Schema.fromJsonString(PlanError))

/** The plan's models in picker order. No variants: the gateway sets effort and thinking, whatever the app sends. */
export const models: readonly Model.Info[] = [
  model(medium, "Thinking: Medium", "claude-sonnet", true),
  model(high, "Thinking: High", "claude-opus", true),
  model(small, "Background", "claude-haiku", false),
]

type Active = {
  readonly connection: NonNullable<Effect.Success<ReturnType<Context["integration"]["connection"]["active"]>>>
  readonly server: string
  readonly manageUrl: string
}

export const make = Effect.fnUntraced(function* (
  ctx: Context,
  http: HttpClient.HttpClient,
  usage: StackonPlanUsage.Interface,
) {
  const scope = yield* Scope.Scope
  const loading = Semaphore.makeUnsafe(1)
  // The active plan and the sign-in it was checked for; undefined while there is none.
  const state: { current?: Active } = {}

  // Fails only on errors that may be transient, so the caller keeps what it had.
  const load = Effect.gen(function* () {
    const signedIn = yield* activeCredential(ctx, StackonConsole.integrationID)
    const connection = signedIn.connection
    const credential = signedIn.credential
    if (!connection || credential?.type !== "oauth") return undefined
    const server =
      typeof credential.metadata?.server === "string" ? credential.metadata.server : StackonConsole.serverDefault()
    // Nothing to show (signed out of Console, no plan, or the plan switched off for everyone) hides the provider
    // until a later check. A failure that may be transient, such as `plan_unavailable`, keeps the last known state.
    const usage = yield* StackonPlanUsage.read(http, server, credential.access)
    // Suspended and ended plans keep free Console management, but cannot use paid models.
    if (usage?.plan?.status !== "active") return undefined
    return {
      connection,
      server,
      manageUrl: usage.manageUrl,
    } satisfies Active
  }).pipe(Effect.scoped, Effect.timeout(Duration.seconds(30)))

  const check = loading
    .withPermit(
      load.pipe(
        Effect.flatMap((next) => {
          if (JSON.stringify(next) === JSON.stringify(state.current)) return Effect.void
          state.current = next
          return ctx.provider.reload()
        }),
      ),
    )
    .pipe(Effect.catchCause((cause) => Effect.logWarning("Stackon plan check failed", cause)))

  // Someone who signs in and then subscribes would otherwise wait for the next 15-minute check. The meter reads Console
  // whenever the app shows usage (the model picker opening, Settings), so a read that disagrees with this state checks
  // at once.
  yield* usage.reads.pipe(
    Stream.filter((active) => active !== (state.current !== undefined)),
    Stream.runForEach(() => check),
    Effect.forkIn(scope),
  )

  yield* ctx.provider.transform((editor) => {
    const active = state.current
    if (!active) return
    editor.add({
      info: {
        ...Provider.Info.empty(providerID),
        name: "Stackon",
        integrationID: StackonConsole.integrationID,
        package: "@opencode/ai/providers/anthropic",
        settings: { baseURL: `${active.server}/api/plan/v1` },
      },
      models,
      // Another account's plan never shows for this one.
      sourceConnection: active.connection,
    })
  })
  // Medium is the default for new sessions unless the user configured a default model, which is applied later and wins.
  yield* ctx.model.transform((editor) => {
    if (editor.default.get() || !editor.get(providerID, medium)) return
    editor.default.set(providerID, medium)
  })
  // Session titles run on the hidden background model instead of the session's thinking level.
  yield* ctx.session.hook(
    "experimental.model.resolve",
    (event) =>
      Effect.sync(() => {
        if (event.kind === "title") event.model = Model.Ref.make({ providerID, id: small })
      }),
    { providerID },
  )
  yield* ctx.session.hook(
    "http.response",
    Effect.fn(function* (event) {
      const status = event.response.status
      if (![400, 401, 402, 403, 429, 503].includes(status)) return
      const body = Option.getOrUndefined(decodeError(yield* Effect.promise(() => event.response.clone().text())))
      if (!body) return
      const manage =
        body.manage_url ??
        body.error.manage_url ??
        state.current?.manageUrl ??
        `${state.current?.server ?? StackonConsole.serverDefault()}/plan`
      const message = describe(status, body.error.type, manage)
      if (!message) return
      yield* Effect.promise(() => event.response.body?.cancel() ?? Promise.resolve())
      // 429 and `plan_unavailable` are retried, so they keep the server's wait. A switched-off plan is not retried.
      const wait = event.response.headers.get("retry-after")
      const disabled = body.error.type === "plan_disabled"
      const headers = disabled
        ? { "x-should-retry": "false" }
        : wait && (status === 429 || status === 503)
          ? { "retry-after": wait }
          : undefined
      // The type stays, so `request_too_large` still reads as too large (PayloadTooLarge): the session trims older
      // media or compacts.
      event.response = Response.json({ type: "error", error: { type: body.error.type, message } }, { status, headers })
      // A sign-in or plan error can mean the plan ended or the credits changed; refresh without holding the reply.
      if (status === 401 || status === 402 || status === 403) yield* Effect.forkIn(check, scope)
    }),
    { providerID },
  )

  return { check }
})

function model(id: Model.ID, name: string, family: string, enabled: boolean): Model.Info {
  return {
    ...Model.Info.default(providerID, id),
    name,
    family: Model.Family.make(family),
    capabilities: { tools: true, input: ["text", "image", "pdf"], output: ["text"], temperature: false },
    // The gateway refuses prompts over about 200k tokens, estimated at 3.5 characters per token, and caps max_tokens at
    // 64k. A 160k window makes sessions compact well before that estimate can reach the cap.
    limit: { context: 160_000, output: 64_000 },
    enabled,
  }
}

function describe(status: number, type: string, manage: string) {
  if (status === 400 && type === "request_too_large")
    return "This conversation is larger than a Stackon plan request allows (about 200,000 tokens). Compact the session or start a new one."
  if (status === 401) return "Stackon Console no longer accepts this device. Run `stackon login` to sign in again."
  if (status === 402) return `Your Stackon plan's usage is used up for now. Upgrade or top up at ${manage}.`
  if (status === 403 && type === "no_plan")
    return `Your Stackon plan isn't active. Manage your plan at ${manage} to check its status, update payment and retry an unpaid invoice, or choose another model. Free Console management remains available.`
  if (status === 429 && type === "rate_limit_error")
    return "Stackon is limiting requests right now (at most 4 at a time per account). Retrying shortly."
  if (status === 503 && type === "plan_disabled") return "The Stackon Plan is switched off right now."
  // Also how the gateway reports Anthropic rejecting its own key, so it never reads as this device's sign-in.
  if (status === 503 && type === "plan_unavailable")
    return "The Stackon plan is unavailable right now. Try again in a few minutes, or choose another model."
  return undefined
}
