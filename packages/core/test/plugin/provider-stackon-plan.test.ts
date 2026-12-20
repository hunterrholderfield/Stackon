import { ai, AI, AIError, Message, ToolDefinition } from "@opencode/ai/effect"
import { Agent } from "@opencode/core/agent"
import { Credential } from "@opencode/core/credential"
import { Flag } from "@opencode/core/flag"
import { Integration } from "@opencode/core/integration"
import { Location } from "@opencode/core/location"
import { Model } from "@opencode/core/model"
import { ModelResolver } from "@opencode/core/model-resolver"
import { Plugin } from "@opencode/core/plugin"
import { PluginHooks } from "@opencode/core/plugin/hooks"
import { PluginHost } from "@opencode/core/plugin/host"
import { StackonPlugin } from "@opencode/core/plugin/provider/stackon"
import { StackonPlan } from "@opencode/core/plugin/provider/stackon-plan"
import { Provider } from "@opencode/core/provider"
import { StackonPlanUsage } from "@opencode/core/stackon-plan-usage"
import { Session } from "@opencode/core/session"
import { SessionModelRequest } from "@opencode/core/session/model-request"
import { SessionModelTransport } from "@opencode/core/session/model-transport"
import { Tool } from "@opencode/core/tool"
import { expect } from "bun:test"
import { Effect, Layer, Schedule, Stream } from "effect"
import { Socket } from "effect/socket"
import { testEffect } from "../lib/effect"
import { makePluginTestLayer, PluginTestLayer } from "./fixture"

const transport = SessionModelTransport.layer.pipe(Layer.provide(Socket.layerWebSocketConstructorGlobal))
const it = testEffect(Layer.merge(PluginTestLayer, transport))
// The usage meter reads the location's own flags, not the ones the plugin is started with here.
const withPlanFlag = testEffect(
  Layer.merge(
    makePluginTestLayer(undefined, undefined, [
      Flag.node.replace(Flag.testLayer([], { app: { channel: "dev" }, overrides: "stackon_plan" })),
    ]),
    transport,
  ),
)
const integrationID = Integration.ID.make("stackon")
const token = "stk_dev_token"

const usage = {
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

// A short Anthropic Messages reply as the gateway streams it; `model` names the real model, as the contract says.
const reply = [
  {
    type: "message_start",
    message: {
      id: "msg_1",
      type: "message",
      role: "assistant",
      model: "claude-sonnet-5-5",
      content: [],
      stop_reason: null,
      usage: { input_tokens: 12, output_tokens: 1 },
    },
  },
  { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
  { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hello" } },
  { type: "content_block_stop", index: 0 },
  { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } },
  { type: "message_stop" },
]
  .map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
  .join("")

const planError = (status: number, type: string, message: string) =>
  Response.json(
    { type: "error", error: { type, message }, manage_url: "https://stackon.test/console/plan?from=app" },
    { status },
  )

/** Stackon Console's side of API contract v1, on localhost. */
const consoleServer = Effect.acquireRelease(
  Effect.sync(() => {
    const state = {
      // "never": the account never had a plan (`plan: null`).
      plan: "active" as "active" | "suspended" | "ended" | "never",
      usageRequests: 0,
      keyRequests: 0,
      messages: [] as { url: string; headers: Headers; body: Record<string, unknown> }[],
      error: undefined as (() => Response) | undefined,
      usageError: undefined as (() => Response) | undefined,
    }
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      async fetch(request) {
        const path = new URL(request.url).pathname
        if (request.headers.get("authorization") !== `Bearer ${token}`)
          return planError(401, "authentication_error", "Unknown device token")
        if (path === "/console/api/device/keys") {
          state.keyRequests++
          return Response.json({ device_id: "dev_1", keys: [] })
        }
        if (path === "/console/api/plan/usage") {
          state.usageRequests++
          if (state.usageError) return state.usageError()
          if (state.plan === "never") return Response.json({ ...usage, plan: null, credits: null })
          return Response.json({ ...usage, plan: { ...usage.plan, status: state.plan } })
        }
        if (path !== "/console/api/plan/v1/messages") return new Response("Not found", { status: 404 })
        const body = (await request.json()) as Record<string, unknown>
        state.messages.push({ url: request.url, headers: request.headers, body })
        if (state.plan !== "active") return planError(403, "no_plan", "No active plan")
        if (state.error) return state.error()
        if (!["stackon-medium", "stackon-high", "stackon-small"].includes(String(body.model)))
          return planError(400, "invalid_model", "Unknown model")
        // Only plain custom tools: Anthropic-defined client tools and server tools carry another `type`.
        const tools = Array.isArray(body.tools) ? (body.tools as Record<string, unknown>[]) : []
        if (tools.some((tool) => tool.type !== undefined && tool.type !== "custom"))
          return planError(400, "tool_not_allowed", "Tool not allowed")
        if (JSON.stringify(body).length / 3.5 > 200_000)
          return planError(400, "request_too_large", "Request too large")
        return new Response(reply, { headers: { "content-type": "text/event-stream" } })
      },
    })
    return { server, state, url: new URL("/console", server.url).href }
  }),
  (fake) => Effect.promise(() => fake.server.stop(true)),
)

const fixture = Effect.fn(function* (
  options: { flag?: string; signedIn?: boolean; plan?: "active" | "ended" | "never" } = {},
) {
  const fake = yield* consoleServer
  fake.state.plan = options.plan ?? "active"
  const credentials = yield* Credential.Service
  const signIn = credentials.create({
    integrationID,
    value: Credential.OAuth.make({
      type: "oauth",
      methodID: Integration.MethodID.make("device"),
      access: token,
      refresh: token,
      expires: 0,
      metadata: { server: fake.url, deviceID: "dev_1" },
    }),
  })
  const signedIn = options.signedIn === false ? undefined : yield* signIn
  const plugin = yield* Plugin.Service
  yield* StackonPlugin.effect(yield* PluginHost.make(plugin, "test")).pipe(
    Effect.provide(Flag.testLayer([], { app: { channel: "dev" }, overrides: options.flag ?? "stackon_plan" })),
  )
  return { ...fake, signIn, signedIn }
})

// Real requests to a local server: wait on a deadline, not a number of attempts.
const eventually = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.retry(Schedule.spaced("5 millis")), Effect.timeout("10 seconds"))

const offered = Effect.gen(function* () {
  const providers = yield* Provider.Service
  return (yield* providers.available()).some((provider) => provider.id === StackonPlan.providerID)
})
const shown = eventually(offered.pipe(Effect.filterOrFail((value) => value)))
const hidden = eventually(offered.pipe(Effect.filterOrFail((value) => !value)))

const send = Effect.fn(function* (modelID: Model.ID, tools?: Tool.Snapshot) {
  const models = yield* Model.Service
  const sessions = yield* Session.Service
  const location = yield* Location.Service
  const model = yield* models.get(StackonPlan.providerID, modelID)
  if (!model) return yield* Effect.die(new Error(`Missing model ${modelID}`))
  const session = yield* sessions.create({ location: Location.Ref.make({ directory: location.directory }) })
  return yield* Effect.gen(function* () {
    const resolver = yield* ModelResolver.Service
    const resolved = yield* resolver.resolveModel(model)
    const requests = yield* SessionModelRequest.Service
    const prepared = yield* requests.primary({
      session,
      agent: Agent.ID.make("build"),
      model: resolved,
      tools,
      system: [],
      messages: [Message.user("Hello")],
    })
    return yield* ai
      .stream(prepared.request, prepared.options)
      .pipe(Stream.runCollect, Effect.provide(AI.layerFetch.pipe(Layer.fresh)))
  }).pipe(Effect.provide(SessionModelRequest.layer), Effect.provide(ModelResolver.layer))
})

it.live("offers Thinking: Medium and High with an active plan, keeps the background model hidden", () =>
  Effect.gen(function* () {
    const test = yield* fixture()
    yield* shown
    const models = yield* Model.Service
    const listed = (yield* models.available()).filter((model) => model.providerID === StackonPlan.providerID)
    expect(listed.map((model) => [model.id, model.name])).toEqual([
      ["stackon-medium", "Thinking: Medium"],
      ["stackon-high", "Thinking: High"],
    ])
    // No effort or variant control: the gateway decides both.
    expect(listed.every((model) => model.variants.length === 0)).toBe(true)
    // Below the gateway's ~200k-token cap, so sessions compact first.
    expect(listed.map((model) => model.limit)).toEqual([
      { context: 160_000, output: 64_000 },
      { context: 160_000, output: 64_000 },
    ])
    expect(yield* models.get(StackonPlan.providerID, StackonPlan.small)).toMatchObject({ enabled: false })
    expect(yield* models.default()).toMatchObject({ providerID: "stackon-plan", id: "stackon-medium" })

    const providers = yield* Provider.Service
    expect(yield* providers.get(StackonPlan.providerID)).toMatchObject({
      name: "Stackon",
      integrationID: "stackon",
      settings: { baseURL: `${test.url}/api/plan/v1` },
    })
    // The plan's credits are shown by the usage meter, not in the sign-in's name.
    const integrations = yield* Integration.Service
    expect((yield* integrations.get(integrationID))?.name).toBe("Stackon Console")
  }),
)

it.live("keeps a configured default model", () =>
  Effect.gen(function* () {
    yield* fixture()
    yield* shown
    const models = yield* Model.Service
    // Registered after provider plugins, like the config plugin's default.
    yield* models.transform((editor) =>
      editor.default.set(StackonPlan.providerID, StackonPlan.high),
    )
    expect(yield* models.default()).toMatchObject({ id: "stackon-high" })
  }),
)

it.live("stays hidden without a plan, and goes away when the plan ends or the install signs out", () =>
  Effect.gen(function* () {
    const test = yield* fixture()
    const integrations = yield* Integration.Service
    yield* shown

    // Every change of sign-in checks again. The plan has ended, or the account never had one (`plan: null`).
    for (const plan of ["ended", "never"] as const) {
      test.state.plan = plan
      const again = yield* test.signIn
      // Back on the first sign-in, the provider would still show from the plan it was last checked with, so it is
      // hidden only once a check has found the plan gone.
      yield* integrations.connection.remove(again.id)
      yield* hidden
      // A new sign-in hides the provider until its own check, so it shows only once that check finds the plan.
      test.state.plan = "active"
      const back = yield* test.signIn
      yield* shown
      yield* integrations.connection.remove(back.id)
      yield* shown
    }

    if (!test.signedIn) throw new Error("Expected a sign-in")
    yield* integrations.connection.remove(test.signedIn.id)
    yield* hidden
  }),
)

it.live("hides the plan while it is switched off, and keeps it through an outage", () =>
  Effect.gen(function* () {
    const test = yield* fixture()
    yield* shown
    const hooks = yield* PluginHooks.Service
    // A 402 makes the plugin check the plan again, as a 15-minute sync would.
    const recheck = Effect.gen(function* () {
      const before = test.state.usageRequests
      yield* hooks.trigger("session", "http.response", {
        sessionID: Session.ID.make("ses_plan"),
        agent: Agent.ID.make("build"),
        model: Model.Ref.make({ providerID: StackonPlan.providerID, id: StackonPlan.medium }),
        kind: "primary",
        request: new Request("https://stackon.test/console/api/plan/v1/messages"),
        response: planError(402, "plan_exhausted", "No credits left"),
      })
      yield* eventually(Effect.sync(() => test.state.usageRequests).pipe(Effect.filterOrFail((n) => n > before)))
    })

    // Unavailable (or unreachable) keeps the last known state. Nothing changes, so give the check a moment to finish.
    test.state.usageError = () => planError(503, "plan_unavailable", "Upstream unavailable")
    yield* recheck
    yield* Effect.sleep("200 millis")
    expect(yield* offered).toBe(true)

    test.state.usageError = () => planError(503, "plan_disabled", "Plan disabled")
    yield* recheck
    yield* hidden

    // The next check that finds it on shows it again.
    test.state.usageError = undefined
    yield* recheck
    yield* shown
  }),
)

it.live("checks the plan when the install signs in", () =>
  Effect.gen(function* () {
    const test = yield* fixture({ signedIn: false })
    expect(yield* offered).toBe(false)
    expect(test.state.usageRequests).toBe(0)
    yield* test.signIn
    yield* shown
    expect(test.state.usageRequests).toBeGreaterThan(0)
  }),
)

it.live("stays off unless its flag is on", () =>
  Effect.gen(function* () {
    const test = yield* fixture({ flag: "-stackon_plan" })
    // The key sync still runs; the plan check would run alongside it.
    yield* eventually(Effect.sync(() => test.state.keyRequests).pipe(Effect.filterOrFail((count) => count > 0)))
    expect(test.state.usageRequests).toBe(0)
    expect(yield* offered).toBe(false)
    const integrations = yield* Integration.Service
    expect((yield* integrations.get(integrationID))?.name).toBe("Stackon Console")
  }),
)

it.live("streams Anthropic Messages from the Console's gateway with the device token", () =>
  Effect.gen(function* () {
    const test = yield* fixture()
    yield* shown
    const events = yield* send(StackonPlan.high, {
      definitions: [
        ToolDefinition.make({ name: "bash", description: "Run a command", inputSchema: { type: "object" } }),
        ToolDefinition.make({ name: "edit", description: "Edit a file", inputSchema: { type: "object" } }),
      ],
      execute: () => Effect.die("unused"),
    })
    expect(events).toContainEqual(expect.objectContaining({ type: "text-delta", text: "Hello" }))
    const sent = test.state.messages[0]
    expect(sent?.url).toBe(`${test.url}/api/plan/v1/messages`)
    expect(sent?.headers.get("authorization")).toBe(`Bearer ${token}`)
    expect(sent?.headers.has("x-api-key")).toBe(false)
    // The only beta the plan models ask for; the gateway forwards it.
    expect(sent?.headers.get("anthropic-beta")).toBe("interleaved-thinking-2025-05-14")
    expect(sent?.body).toMatchObject({ model: "stackon-high", stream: true })
    // Plain custom tools, even for names Anthropic also defines tools for.
    const tools = sent?.body.tools as Record<string, unknown>[]
    expect(tools.map((tool) => [tool.name, "type" in tool])).toEqual([
      ["bash", false],
      ["edit", false],
    ])
  }),
)

it.live("runs session titles on the hidden background model", () =>
  Effect.gen(function* () {
    yield* fixture()
    yield* shown
    const hooks = yield* PluginHooks.Service
    const resolve = (kind: "title" | "primary" | "compaction") =>
      hooks
        .trigger("session", "experimental.model.resolve", {
          sessionID: Session.ID.make("ses_plan"),
          agent: Agent.ID.make("title"),
          kind,
          model: Model.Ref.make({ providerID: StackonPlan.providerID, id: StackonPlan.medium }),
        })
        .pipe(Effect.map((event) => event.model.id))
    expect(yield* resolve("title")).toBe(StackonPlan.small)
    expect(yield* resolve("primary")).toBe(StackonPlan.medium)
    expect(yield* resolve("compaction")).toBe(StackonPlan.medium)
  }),
)

it.live("explains plan errors, and hides the provider when the plan has ended", () =>
  Effect.gen(function* () {
    const test = yield* fixture()
    yield* shown
    const failure = (response: () => Response) =>
      Effect.gen(function* () {
        test.state.error = response
        const error = yield* send(StackonPlan.medium).pipe(Effect.flip)
        if (!(error instanceof AIError)) return yield* Effect.die(error)
        return error
      })

    const exhausted = yield* failure(() => planError(402, "plan_exhausted", "No credits left"))
    expect(exhausted.message).toBe(
      "Your Stackon plan's usage is used up for now. Upgrade or top up at https://stackon.test/console/plan?from=app.",
    )
    // A quota error, which sessions show once instead of retrying.
    expect(exhausted).toMatchObject({ reason: { _tag: "QuotaExceeded" } })

    const tooLarge = yield* failure(() => planError(400, "request_too_large", "Request too large"))
    expect(tooLarge.message).toBe(
      "This conversation is larger than a Stackon plan request allows (about 200,000 tokens). Compact the session or start a new one.",
    )
    // Still read as too large, so a session trims older media or compacts instead of failing.
    expect(tooLarge).toMatchObject({ reason: { _tag: "PayloadTooLarge" } })

    const revoked = yield* failure(() => planError(401, "authentication_error", "Unknown device token"))
    expect(revoked.message).toContain("Run `stackon login` to sign in again.")

    // Switched off: shown once, never retried.
    const disabled = yield* failure(() => planError(503, "plan_disabled", "Plan disabled"))
    expect(disabled.message).toBe("The Stackon Plan is switched off right now.")
    expect(disabled.isRetryable).toBe(false)
    // Unavailable, including Anthropic rejecting the gateway's key: retried after the gateway's wait.
    const unavailable = yield* failure(() => {
      const response = planError(503, "plan_unavailable", "Upstream unavailable")
      response.headers.set("retry-after", "30")
      return response
    })
    expect(unavailable.message).toContain("unavailable right now")
    expect(unavailable.isRetryable).toBe(true)
    expect(unavailable.retryAfterMs).toBe(30_000)

    // Anthropic's own errors pass through unchanged.
    const overloaded = yield* failure(() => planError(529, "overloaded_error", "Overloaded"))
    expect(overloaded.message).toContain("Overloaded")
    const invalid = yield* failure(() => planError(400, "invalid_request_error", "messages: bad"))
    expect(invalid.message).toContain("messages: bad")

    test.state.error = undefined
    test.state.plan = "ended"
    const ended = yield* send(StackonPlan.medium).pipe(Effect.flip)
    expect(ended.message).toBe(
      "Your Stackon plan isn't active. Manage your plan at https://stackon.test/console/plan?from=app to check its status, update payment and retry an unpaid invoice, or choose another model. Free Console management remains available.",
    )
    yield* hidden
  }),
)

// Seen in the first desktop trial: signed in, then subscribed on the website, and the plan's models only appeared at
// the next 15-minute check although the usage meter already showed the plan.
withPlanFlag.live("offers the plan as soon as the usage meter reads that it started", () =>
  Effect.gen(function* () {
    const test = yield* fixture({ plan: "never" })
    yield* eventually(Effect.sync(() => test.state.usageRequests).pipe(Effect.filterOrFail((count) => count > 0)))
    expect(yield* offered).toBe(false)

    test.state.plan = "active"
    const usage = yield* StackonPlanUsage.Service
    expect(yield* usage.get()).toMatchObject({ plan: { id: "base" } })
    yield* shown

    test.state.plan = "suspended"
    expect(yield* usage.get()).toMatchObject({
      plan: { status: "suspended" },
      credits: { available: 1234.56 },
    })
    yield* hidden

    test.state.plan = "active"
    yield* usage.get()
    yield* shown

    // A cached model request receives the compatible refusal and refreshes availability.
    test.state.plan = "suspended"
    const suspended = yield* send(StackonPlan.medium).pipe(Effect.flip)
    if (!(suspended instanceof AIError)) return yield* Effect.die(suspended)
    expect(suspended.message).toContain("update payment and retry an unpaid invoice")
    expect(suspended.isRetryable).toBe(false)
    yield* hidden

    // And the other way: the meter reading that the plan ended hides the models without waiting either.
    test.state.plan = "ended"
    expect(yield* usage.get()).toBeUndefined()
    yield* hidden
  }),
)

it.live("keeps the wait on retried plan errors", () =>
  Effect.gen(function* () {
    yield* fixture()
    yield* shown
    const hooks = yield* PluginHooks.Service
    const respond = (response: Response) =>
      hooks
        .trigger("session", "http.response", {
          sessionID: Session.ID.make("ses_plan"),
          agent: Agent.ID.make("build"),
          model: Model.Ref.make({ providerID: StackonPlan.providerID, id: StackonPlan.medium }),
          kind: "primary",
          request: new Request("https://stackon.test/console/api/plan/v1/messages"),
          response,
        })
        .pipe(
          Effect.flatMap((event) =>
            Effect.promise(async () => ({
              status: event.response.status,
              retryAfter: event.response.headers.get("retry-after"),
              body: await event.response.json(),
            })),
          ),
        )
    const limited = planError(429, "rate_limit_error", "Too many requests in flight")
    limited.headers.set("retry-after", "3")
    expect(yield* respond(limited)).toMatchObject({
      status: 429,
      retryAfter: "3",
      body: { type: "error", error: { type: "rate_limit_error", message: expect.stringContaining("Retrying shortly") } },
    })
    const unavailable = planError(503, "plan_unavailable", "Upstream unavailable")
    unavailable.headers.set("retry-after", "30")
    expect(yield* respond(unavailable)).toMatchObject({
      status: 503,
      retryAfter: "30",
      body: { error: { type: "plan_unavailable", message: expect.stringContaining("unavailable right now") } },
    })
    // Another 403, such as Anthropic's permission_error, passes through.
    expect(yield* respond(planError(403, "permission_error", "Not allowed"))).toMatchObject({
      status: 403,
      body: { error: { message: "Not allowed" } },
    })
  }),
)
