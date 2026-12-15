// Stackon-only (not in upstream Stackon): signs this install in to Stackon Console with a device code, then keeps the
// provider keys saved in the Console in the local credential store. `stackon login` (then "Stackon Console") and
// `/connect` start the sign-in. Console side: hunterrholderfield/stackon-console (src/app/api/device/*).

import type { IntegrationOAuthMethodRegistration } from "@opencode/plugin/effect/integration"
import { define } from "@opencode/plugin/effect/plugin"
import { Duration, Effect, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { hostname } from "node:os"
import { App } from "../../app.js"
import { Credential } from "../../credential.js"
import { Flag } from "../../flag.js"
import { Integration } from "../../integration.js"
import { StackonConsole } from "../../stackon-console.js"
import { StackonPlanUsage } from "../../stackon-plan-usage.js"
import { activeCredential } from "./credential-settings.js"
import { ProviderRefresh } from "./refresh.js"
import { StackonPlan } from "./stackon-plan.js"

const integrationID = StackonConsole.integrationID
const serverDefault = StackonConsole.serverDefault
const methodID = Integration.MethodID.make("device")
/** Label of the credentials this plugin manages; keys a person added themselves are never touched. */
const syncLabel = "Stackon Console"
const syncInterval = Duration.minutes(15)
/** The Console's provider IDs, which are also the local integration IDs. */
const syncedProviders = ["anthropic", "openai", "google", "openrouter", "xai", "mistral", "groq", "deepseek"]

const Device = Schema.Struct({
  device_code: Schema.String,
  user_code: Schema.String,
  verification_uri_complete: Schema.String,
  expires_in: Schema.Number,
  interval: Schema.Number,
})
const Token = Schema.Struct({
  device_token: Schema.optional(Schema.String),
  device_id: Schema.optional(Schema.String),
  error: Schema.optional(Schema.String),
})
const Keys = Schema.Struct({
  device_id: Schema.String,
  keys: Schema.Array(Schema.Struct({ provider: Schema.String, key: Schema.String })),
})

function oauth(http: HttpClient.HttpClient, app: App.Info) {
  return {
    integrationID,
    method: {
      id: methodID,
      type: "oauth",
      label: "Stackon Console account",
      form: [{ key: "server", type: "string", format: "uri", hidden: true, default: serverDefault() }],
    },
    authorize: (answer) =>
      Effect.gen(function* () {
        const server = yield* normalizeServer(answer.server ?? serverDefault())
        const device = yield* post(http, `${server}/api/device/code`, {
          name: hostname().slice(0, 100) || "Stackon",
          os: `${process.platform} ${process.arch}`,
          version: app.version,
        }).pipe(
          Effect.flatMap(HttpClientResponse.filterStatusOk),
          Effect.flatMap(HttpClientResponse.schemaBodyJson(Device)),
        )
        const url = new URL(device.verification_uri_complete)
        if (url.origin !== new URL(server).origin) {
          return yield* Effect.fail(new Error(`Stackon Console sent a sign-in link for another site: ${url.origin}`))
        }
        return {
          mode: "auto" as const,
          url: url.href,
          instructions: `Enter code: ${device.user_code}`,
          expiresAt: Date.now() + device.expires_in * 1000,
          callback: poll(http, server, device.device_code, Duration.seconds(Math.max(device.interval, 1))),
        }
      }),
    label: () => syncLabel,
  } satisfies IntegrationOAuthMethodRegistration
}

export const StackonPlugin = define({
  id: "stackon.provider.stackon",
  effect: Effect.fn(function* (ctx) {
    const client = yield* HttpClient.HttpClient
    const http = HttpClient.mapRequest(client, HttpClientRequest.setHeader("User-Agent", App.useragent(ctx.app)))
    const credentials = yield* Credential.Service

    yield* ctx.integration.transform((editor) => {
      editor.update(integrationID, (integration) => {
        integration.name = "Stackon Console"
      })
      editor.method.update(oauth(http, ctx.app))
    })

    // Mirrors the Console's keys into credentials labelled "Stackon Console": adds new ones (a new one becomes the
    // provider's selection), updates changed ones in place, and removes ones deleted in the Console.
    const apply = Effect.fnUntraced(function* (provider: string, key: string | undefined) {
      const id = Integration.ID.make(provider)
      const synced = (yield* credentials.list(id)).find((item) => item.label === syncLabel && item.value.type === "key")
      if (!key) {
        if (synced) yield* credentials.remove(synced.id)
        return
      }
      const value = Credential.Key.make({ type: "key", key })
      if (!synced) {
        yield* credentials.create({ integrationID: id, label: syncLabel, value })
        return
      }
      if (synced.value.type === "key" && synced.value.key !== key) yield* credentials.update(synced.id, { value })
    })

    const sync = Effect.gen(function* () {
      const { credential } = yield* activeCredential(ctx, integrationID)
      if (credential?.type !== "oauth") return
      const server = typeof credential.metadata?.server === "string" ? credential.metadata.server : serverDefault()
      const response = yield* http.execute(
        HttpClientRequest.get(`${server}/api/device/keys`).pipe(
          HttpClientRequest.acceptJson,
          HttpClientRequest.bearerToken(credential.access),
        ),
      )
      if (response.status === 401) {
        // Revoked in the Console. Keys already synced stay until the person removes them or signs in again.
        return yield* Effect.logWarning("Stackon Console no longer accepts this device. Run `stackon login` to reconnect.")
      }
      const body = yield* HttpClientResponse.filterStatusOk(response).pipe(
        Effect.flatMap(HttpClientResponse.schemaBodyJson(Keys)),
      )
      const keys = new Map(body.keys.map((item) => [item.provider, item.key]))
      yield* Effect.forEach(syncedProviders, (provider) => apply(provider, keys.get(provider)), { discard: true })
    }).pipe(
      Effect.scoped,
      Effect.timeout(Duration.seconds(30)),
      Effect.catchCause((cause) => Effect.logWarning("Stackon Console key sync failed", cause)),
    )

    // The Stackon Plan provider follows this sign-in and is checked alongside the key sync.
    const plan = (yield* Flag.enabled("stackon_plan"))
      ? yield* StackonPlan.make(ctx, http, yield* StackonPlanUsage.Service)
      : undefined
    const refresh = plan ? Effect.all([sync, plan.check], { concurrency: 2, discard: true }) : sync

    // Sync right after signing in (the new credential becomes active), at startup, and every 15 minutes.
    yield* ProviderRefresh.onSwitch(integrationID, refresh)
    yield* refresh.pipe(Effect.andThen(Effect.sleep(syncInterval)), Effect.forever, Effect.forkScoped)
  }),
})

function poll(http: HttpClient.HttpClient, server: string, deviceCode: string, interval: Duration.Duration) {
  const loop = (wait: Duration.Duration): Effect.Effect<Credential.OAuth, unknown> =>
    Effect.gen(function* () {
      yield* Effect.sleep(wait)
      const token = yield* post(http, `${server}/api/device/token`, {
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        device_code: deviceCode,
      }).pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(Token)))
      if (token.device_token) {
        // Device tokens don't expire; revoking the device in the Console ends them. `expires: 0` means no refresh.
        return Credential.OAuth.make({
          type: "oauth",
          methodID,
          access: token.device_token,
          refresh: token.device_token,
          expires: 0,
          metadata: { server, deviceID: token.device_id },
        })
      }
      if (token.error === "authorization_pending") return yield* loop(wait)
      if (token.error === "slow_down") return yield* loop(Duration.sum(wait, Duration.seconds(5)))
      if (token.error === "access_denied") return yield* Effect.fail(new Error("Sign-in was denied in Stackon Console"))
      if (token.error === "expired_token") {
        return yield* Effect.fail(new Error("The sign-in code expired. Run `stackon login` again."))
      }
      return yield* Effect.fail(new Error(`Stackon Console sign-in failed${token.error ? `: ${token.error}` : ""}`))
    }).pipe(Effect.scoped)
  return loop(interval)
}

function post(http: HttpClient.HttpClient, url: string, body: Record<string, string>) {
  return HttpClientRequest.post(url).pipe(
    HttpClientRequest.acceptJson,
    HttpClientRequest.schemaBodyJson(Schema.Record(Schema.String, Schema.String))(body),
    Effect.flatMap((request) => http.execute(request)),
  )
}

function normalizeServer(input: unknown) {
  return Effect.try({
    try: () => {
      if (typeof input !== "string") throw new Error("expected string")
      const url = new URL(input)
      const local = url.hostname === "localhost" || url.hostname === "127.0.0.1"
      if (url.protocol !== "https:" && !(local && url.protocol === "http:")) throw new Error("expected HTTPS")
      return `${url.origin}${url.pathname.replace(/\/+$/, "")}`
    },
    catch: (cause) =>
      new Error(`Invalid Stackon Console URL: ${cause instanceof Error ? cause.message : String(cause)}`),
  })
}
