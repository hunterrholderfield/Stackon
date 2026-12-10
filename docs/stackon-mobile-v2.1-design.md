# Stackon Mobile v2.1: pair through Stackon Console (draft)

Status: approved, 2026-12-10. The owner chose the recommendation for each of D1–D5. Follows `stackon-mobile-v2-design.md` (done 2026-12-10), section 4.

## Goal

Pair the phone with a computer on your account without a QR code: tap the computer in Stackon Mobile, approve on the
computer, done. Console carries the request and the answer but **never sees the pairing code**: the computer encrypts
it to a key only the phone has.

## Flow

1. **Phone → Console.** You tap "Pair" on a computer under "Not paired with this phone". The phone makes a one-time
   P-256 key pair and sends `POST /console/api/me/devices/{id}/pair` (Bearer Supabase token):
   `{ phoneName, publicKey }`. Console stores a request (expires in 2 minutes) and answers its id.
2. **Computer ← Console.** The computer's Stackon service polls `GET /console/api/device/pair-requests` (device token)
   and sees the request.
3. **Computer asks you.** The service publishes a `pairing.requested` event. The desktop app's pairing feature shows
   **"Pair iPhone (Hunter's iPhone) with this computer?"** with Approve / Deny, plus a system notification when the
   app isn't in front. Nothing is approved without a person at the computer.
4. **Computer → Console.** On Approve, the service mints a pairing code in-process (the same 5-minute, single-use code
   `stackon pair` makes), encrypts `{ code, urls }` to the phone's key (ECDH P-256 + HKDF + AES-GCM, the push
   notification code with its own context string, so a pairing box can never pass as a notification), and posts
   `{ serverKey, box }`. On Deny it posts a denial.
5. **Phone.** It polls `GET /console/api/me/pair-requests/{id}`, decrypts the box, and redeems the code at the
   computer's address, exactly like a scanned QR code. Console deletes the request once it's answered and read, or
   when it expires.

`urls` are the computer's remote address when remote access is on, plus its home-network addresses (the phone tries
them all, as it does for a QR code). With remote access off, pairing works only from the same Wi-Fi, as today.

## What exists, what's new

- **Exists:** the desktop pairing feature (`gui-plugins/src/pairing`, settings page and QR dialog), the plugin SDK's
  `dialogs.confirm` and `attention.notify`, `ServerPairing.issue()` in the server, the push encryption
  (`core/src/push/crypto.ts`), the device token and Console lookup (`core/src/stackon-console.ts`), and on the phone
  `PairingPayload` / `Pairing.redeem` and `PushCrypto`.
- **New, Console:** a `pair_requests` table (phone key, phone name, status, sealed answer, expiry) with service-role
  functions; four routes (phone: create, read; computer: list pending, answer); rate limits.
- **New, Stackon:** a server-side loop (`packages/server`, next to the heartbeat) that polls, keeps pending requests
  in memory, and approves or denies; two experimental routes for the app
  (`GET /api/experimental/pairing/requests`, `POST …/requests/{id}` with `{ approve }`); the event; the dialog in the
  pairing feature. Ships in a Stackon release (0.3.4).
- **New, app:** "Pair" on an unpaired computer, the key pair, polling with a progress state ("Approve on HunterPC…"),
  decrypt and redeem; clear errors for denied, expired, and "open Stackon on your computer".

## Decisions

| | Question | Decision |
|---|---|---|
| D1 | Approval | **Always ask on the computer** (desktop app dialog). Auto-approving requests from your own Console account would let anyone with your GitHub/Microsoft login into your computer |
| D2 | How fast the computer notices | **Poll every 15 s while the desktop app is open, every 60 s otherwise** (about 40 small requests per 10 min while open); approval shows within ~15 s |
| D3 | Request lifetime | **2 minutes**; unanswered requests expire, and the phone says to open Stackon on the computer |
| D4 | What the computer sends | **A pairing code + addresses** (redeemed like a QR code), not the 30-day token itself: a leaked box is useless after 5 minutes or one use |
| D5 | Rollout | **On by default in the release** (it only acts when a signed-in phone asks and a person approves). The repo's rule is to flag new behavior; a flag would be off in releases, so you'd have to turn it on to use it |

## Risks

| Risk | Mitigation |
|---|---|
| Polling load on Console | One indexed lookup per poll; its own rate limit; 60 s when no app is open |
| Someone with your Console login requests pairing | Requires Approve on the computer; the dialog names the phone and the request time |
| Several app windows show the dialog | The server answers the first Approve/Deny; the rest close |
| No app running on the computer (Windows/Linux quit with the last window) | The request expires; the phone explains |
| Experimental routes change upstream | They're Stackon-only routes under `/api/experimental/pairing` |

## Build order

1. Console: migration, routes, limits (tested locally like v2).
2. Stackon: crypto context parameter, server loop and routes, event, desktop dialog; tests; then release 0.3.4 (it
   also carries the What's new heading).
3. App: "Pair" flow; CI, TestFlight build 8 (also carries the one-pull refresh fix).
4. Verify: pair a computer from the phone with no QR code, approve on the computer.

## Progress (2026-12-10)

**Done and verified end to end:** Console deployed with the migration applied; Stackon v0.3.4 released and
smoke-tested; TestFlight build 10. The owner removed HunterPC on the phone, tapped "Pair from this phone", approved in
the desktop app, and the phone connected. Along the way: the plugin guide quotes `pairing/renderer.tsx`, so it had to
be synced (sdk-docs blocks the push otherwise), and TestFlight now revokes CI-leftover development certificates before
archiving (builds 8 and 9 failed on one).

Written before release: Console `954c005` (migration `20261210000000_pair_requests`, four routes). Stackon `935c3a7003` (`packages/server/src/pairing-requests.ts`, experimental routes `client.experimental.pairing.list()`/`.answer()`, events `experimental.pairing.requested`/`.resolved`; the 15 s / 60 s switch counts open `/api/event` streams, so any connected client counts) and `71dfc9bc60` (the approval dialog in the desktop pairing feature; Escape counts as Deny). App `0f9d1a5` and a follow-up. Follow-up: show when the request was made in the dialog.
