// Stackon-only (not in upstream): what this install shares with Stackon Console besides key sync
// (plugin/provider/stackon.ts). Console side: hunterrholderfield/stackon-console.
export * as StackonConsole from "./stackon-console.js"

import { Clock, Duration, Effect } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { App } from "./app.js"
import { Credential } from "./credential.js"
import { Integration } from "./integration.js"

export const integrationID = Integration.ID.make("stackon")
/** Console base URL including its /console path. STACKON_CONSOLE_URL overrides it (for local Console development). */
export const defaultServer = "https://stackon.ai/console"
export const heartbeatInterval = Duration.minutes(15)
/** How often the remote address is checked for changes; also absorbs brief tunnel reconnects. */
export const checkInterval = Duration.seconds(30)
/**
 * The HKDF info and AAD prefix of a pairing box (PushCrypto with this in place of the notification context), so a box
 * made for pairing can never be opened as a notification or the other way round. Stackon Mobile uses the same string.
 */
export const pairingContext = "Stackon pairing v1"

export function serverDefault() {
  return process.env.STACKON_CONSOLE_URL || defaultServer
}

/** The active Console sign-in (credentials are listed active last), or undefined while the install isn't signed in. */
export const account = Effect.fnUntraced(function* (credentials: Credential.Interface) {
  const credential = (yield* credentials.list(integrationID)).map((item) => item.value).findLast(isOAuth)
  if (!credential) return undefined
  return {
    token: credential.access,
    server: typeof credential.metadata?.server === "string" ? credential.metadata.server : serverDefault(),
  }
})

/** The remote (OpenTunnel) address among the server's URLs, or null when remote access is off or disconnected. */
export function remoteURL(urls: ReadonlyArray<string>) {
  return urls.find((url) => url.startsWith("https://")) ?? null
}

/**
 * Tells Stackon Console this computer's remote address and version, so Stackon Mobile signed in to the same account
 * can find it away from home (docs/stackon-mobile-v2-design.md). Runs in the background service only. Sends at
 * startup, every 15 minutes, and within 30 seconds of the address changing; does nothing while the install isn't
 * signed in to Console. Never fails.
 */
export const heartbeat = Effect.fn("StackonConsole.heartbeat")(function* (remoteURLs: () => ReadonlyArray<string>) {
  const app = yield* App.Service
  const credentials = yield* Credential.Service
  const client = yield* HttpClient.HttpClient
  const http = HttpClient.mapRequest(client, HttpClientRequest.setHeader("User-Agent", App.useragent(app)))

  const send = (remote: string | null) =>
    Effect.gen(function* () {
      const signedIn = yield* account(credentials)
      if (!signedIn) return
      const response = yield* http.execute(
        HttpClientRequest.post(`${signedIn.server}/api/device/heartbeat`).pipe(
          HttpClientRequest.bearerToken(signedIn.token),
          HttpClientRequest.bodyJsonUnsafe({ remoteURL: remote, version: app.version }),
        ),
      )
      if (response.status === 401) {
        return yield* Effect.logWarning(
          "Stackon Console no longer accepts this device. Run `stackon login` to reconnect.",
        )
      }
      if (response.status >= 300)
        yield* Effect.logWarning("Stackon Console heartbeat failed", { status: response.status })
    }).pipe(
      Effect.scoped,
      Effect.timeout(Duration.seconds(30)),
      Effect.catchCause((cause) => Effect.logWarning("Stackon Console heartbeat failed", cause)),
    )

  // The last address sent (or tried) and when, undefined before the first; a failed or skipped send waits for the
  // next 15-minute slot.
  const last: { sent?: { remote: string | null; at: number } } = {}
  const check = Effect.gen(function* () {
    const remote = remoteURL(remoteURLs())
    const now = yield* Clock.currentTimeMillis
    if (last.sent?.remote === remote && now - last.sent.at < Duration.toMillis(heartbeatInterval)) return
    last.sent = { remote, at: now }
    yield* send(remote)
  })
  return yield* check.pipe(Effect.andThen(Effect.sleep(checkInterval)), Effect.forever)
})

function isOAuth(value: Credential.Value): value is Credential.OAuth {
  return value.type === "oauth"
}
