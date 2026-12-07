# Stackon Mobile: design (draft)

Status: draft, 2026-12-06. Items marked **Proposed** need the owner's sign-off; [Open questions](#open-questions) lists
what's undecided.

## Goal

A native iPhone app that lets you follow and steer your Stackon coding sessions away from your computer: see your
projects and sessions, read a run as it happens, send a prompt, approve or deny what the agent asks for, and stop a
run. It connects to **your own Stackon server** (the desktop app's or `stackon serve`), and later uses **Stackon
Console** to find your machines.

## Decided

| Area | Decision |
|---|---|
| Platform | Native Swift (SwiftUI) iOS app, not the old Expo app |
| Connects to | The user's own Stackon server, or Stackon Console |
| Distribution | Apple Developer Program (owner is enrolling): TestFlight, then the App Store |

## What the server already provides

Upstream OpenCode ships an iOS app against this same server, so the API is already phone-shaped. Facts below are from
the Stackon codebase (2026-12-06, upstream merged to `fcafe023c4`).

### Pairing and auth

1. On the computer, `stackon pair` creates a one-time code (`POST /api/pair`; 5-minute life, single use, kept in
   memory so a server restart voids it) and shows:
   - a link per address: `<server>/auth/connect/<code>`
   - a QR code whose content is JSON, not a URL: `{"code":"<code>","urls":["http://192.168.1.20:49374", ...]}`
     (loopback addresses left out; an optional `"name"`).
2. The app redeems the code with `GET /auth/connect/<code>` and `Accept: application/json`, which returns
   `{"token":"<expires>.<hmac>"}` (a browser `Accept` gets a cookie instead). Expired or used: 401.
   Like the web app, try every URL from the QR in parallel (5 s each) and keep the first that answers.
3. Every later request sends `Authorization: Basic base64("opencode:<token>")`. The token lasts **30 days**; there's
   no refresh. A password change on the server revokes all tokens. When `/api/info` returns 401, ask to pair again.

### Reaching the computer

| Where the phone is | Address | Notes |
|---|---|---|
| Same Wi-Fi | `http://<LAN IP>:49374` (macOS, Linux, WSL) or `:28894` (Windows) | The service listens on localhost by default: the user runs `stackon service set hostname 0.0.0.0` (the CLI prints this hint). Plain HTTP needs ATS `NSAllowsLocalNetworking` and the iOS Local Network permission. |
| Anywhere | `https://<random>.<opentunnel host>` from `stackon pair --remote` | TLS ends on the user's computer, so the relay sees nothing. Plain HTTPS for the app. Verify once that iOS trusts the tunnel's certificate. |

### API used by v1

All under the server's base URL, Basic auth on every call. `location` parameters use `?location[directory]=<path>`.

| Screen need | Request |
|---|---|
| Server health and version | `GET /api/info` → `{version, hostname?, urls[], ...}`; 503 while starting |
| Projects | `GET /api/project` → `Project.Info[]` |
| Sessions in a project | `GET /api/session?directory=…&limit=50&cursor=…` → `{data, cursor:{next?}}` |
| Which sessions are running | `GET /api/session/active` → `{data:{<sessionID>:{type:"running"}}}` |
| Transcript (paged) | `GET /api/session/{id}/message?limit=…&order=desc&cursor=…` |
| New session | `POST /api/session` `{location:{directory}, title?}` |
| Send a prompt | `POST /api/session/{id}/prompt` `{id, text, delivery?:"steer"\|"queue"}` (the client `id` makes retries safe) |
| Stop | `POST /api/session/{id}/interrupt` |
| Pending approvals | `GET /api/session/{id}/permission` (or per location: `GET /api/permission/request`) |
| Approve or deny | `POST /api/session/{id}/permission/{requestID}/reply` `{decision:"once"\|"always"\|"reject"}`; reply to the session that asked, which may be a subagent's |
| Questions from the agent | `GET /api/session/{id}/form`, `POST …/form/{formID}/reply` `{answer:{…}}` |
| Mark a finished run as seen | `POST /api/session/{id}/view` |

### Live updates

`GET /api/event` is Server-Sent Events: `data: <json>` frames only, first frame `server.connected`, a heartbeat comment
every 15 s, no resume. On every (re)connect the app re-reads what's on screen (newest transcript page, pending
approvals, running sessions). Events the app uses: `session.text.delta` and the other `session.*` step/tool events for
the live transcript; `permission.asked` / `permission.replied`; `form.created`; `session.execution.succeeded` /
`.failed` / `.interrupted`. Mirror the web client's timings: 45 s idle watchdog, 1 s reconnect, resync when the app
returns to the foreground or the network changes (`scenePhase`, `NWPathMonitor`).

### Push notifications (server side exists, experimental)

The server can notify a phone when it **needs permission**, **asks a question**, or **finishes a run**
(`packages/core/src/push/watcher.ts`, spec `specs/v2/push.md`):

- The phone registers: `PUT /api/experimental/push/device/{deviceID}` with an HTTPS `callbackURL`, its P-256 public
  key and `platform:"ios"`.
- The server encrypts each notification for that phone (ECDH P-256 → HKDF-SHA256 with info
  `"OpenCode mobile notifications v2"` → AES-256-GCM) and POSTs `{box}` to the callback URL.
- **Stackon needs its own relay** at that callback URL to forward the box to Apple's push service (APNs) with
  Stackon's APNs key. The phone decrypts it in a Notification Service Extension (CryptoKit does all of it). The relay
  never sees the content.
- The context string `"OpenCode mobile notifications v2"` is a protocol constant: **never rebrand it**, on either side.
  (The rebrand script leaves it alone because it's on an `export const` line.)
- Push routes are under `/api/experimental/`, so they may change between upstream versions; the app treats a 404 as
  "push unavailable".

## Proposed v1 scope

**v1 (TestFlight): your own server, foreground only.**

1. **Pair:** scan the QR from `stackon pair` (in-app scanner, VisionKit) or paste a link. Several computers can be
   saved; the token lives in the Keychain.
2. **Projects and sessions:** list, with a running indicator; create a session.
3. **Session:** live transcript (text, tool calls collapsed to one line each), composer (send, steer or queue), Stop.
4. **Approvals:** a banner and a list of pending permission requests with Allow once / Always / Deny, plus simple
   answers to the agent's questions.
5. **Health:** unreachable / needs re-pairing / incompatible version (below a minimum Stackon version) states.

**v1.1: notifications.** A push relay (proposed: a route in the Console app, `stackon.ai/console/api/push/...`,
using an APNs token key; no new hosting) plus the Notification Service Extension, so approvals and "run finished"
reach the phone while it's locked.

**v2: Console.** Sign in with GitHub or Microsoft (Supabase Swift SDK, `ASWebAuthenticationSession`) to list your
machines. Proposed model: a signed-in Stackon install with remote access on publishes its tunnel URL to Console; the
phone gets the list from Console but still pairs with a code, so **Console never holds server credentials**.

**Later:** iPad layout; a universal link (`stackon.ai/pair#…` plus an `apple-app-site-association` file on stackon.ai)
so the iPhone Camera can open the app from the QR, which today only an in-app scanner can read.

## Proposed technical approach

- Swift 6, SwiftUI, iOS 17+, iPhone first. No third-party dependencies in v1 (URLSession, async/await, Keychain,
  VisionKit); the Supabase Swift SDK arrives with v2.
- A small hand-written API client for the ~15 endpoints above, modelled on `packages/client` (the 1 MB OpenAPI spec
  in `packages/protocol/openapi.json` is the reference; a generator adds weight for little gain at this size).
- Session state as explicit state machines (connecting, live, resyncing, needs re-pair), matching how the web app
  models lifecycles.
- Bundle ID `ai.stackon.mobile`; app name "Stackon".
- CI on GitHub Actions macOS runners: build, unit tests and simulator UI tests on every push; TestFlight uploads
  with an App Store Connect API key.

## Risks

| Risk | Mitigation |
|---|---|
| Building iOS apps needs macOS and Xcode | See open question 1 |
| Phone can't reach a computer on another network | `stackon pair --remote`; Console discovery in v2 |
| Tokens expire after 30 days, no refresh | Clear "pair again" state; v2 could add a refresh endpoint |
| No live updates in the background | Push in v1.1 |
| Push and other `/api/experimental` routes can change upstream | Feature-detect (404 = unavailable); smoke-test after each upstream sync |
| Upstream renames protocol constants or routes | The app pins a minimum server version and checks capabilities |

## Open questions

1. **Mac:** do you have a Mac with Xcode? If not: build and test entirely on GitHub's macOS runners (slow feedback,
   no simulator to click through), rent a cloud Mac, or buy a Mac (an Apple-silicon Mac mini is the usual choice).
2. **Repo:** a new private repo `hunterrholderfield/stackon-mobile`, like the Console?
3. **Scope:** v1 = own server in the foreground, v1.1 = notifications, v2 = Console discovery, as above?
4. **Devices and identity:** iPhone only to start, iOS 17+, bundle ID `ai.stackon.mobile`, name "Stackon"?
