# Stackon Mobile v2: Console sign-in and finding your computers (draft)

Status: approved, 2026-12-09. The owner chose the recommendation for each of D1–D4 (see [Decisions](#decisions)). Builds on `stackon-mobile-design.md` (v2 paragraph) and
`stackon-console-design.md` (v1 feature 5: Mobile signs in to Console to find the user's devices; the connection
itself stays the existing pairing).

## Goal

Sign in on the phone with the same GitHub or Microsoft account as Stackon Console, and see your computers: which are
online, when they were last seen, and how to reach them. The phone still connects with a pairing token, so **Console
never holds a computer's credentials**.

What this adds over today:

- **Computers you haven't paired** show up, with how to pair them.
- **A remote address that changed while you were away** reaches the phone through Console. Today the phone learns
  addresses from the computer itself (`/api/info`), which it can't reach when the only address it knows is stale
  (remote access turned off and on gives a new one).
- **Online / last seen** for every computer, without trying each address.

## What exists (2026-12-09)

- **Console** (`stackon-console`, Next.js on Vercel, Supabase `axndxezhjkvmzmwhplcc`):
  - Web sign-in with GitHub and Microsoft (Supabase OAuth, PKCE, cookies only).
  - `public.devices`: `id, user_id, name, os, stackon_version, token_hash, created_at, last_seen_at, revoked_at`.
    RLS "read own"; users can't write.
  - `stackon login` is a device-code flow that gives the computer a `stk_dev_…` token (only its hash is stored).
- **The computer** (`stackon-agent`):
  - Calls `GET /console/api/device/keys` at startup and every 15 minutes (`plugin/provider/stackon.ts`). That
    already authenticates the device and bumps `last_seen_at`.
  - The remote address is `https://<route>.<tunnel host>`. The route survives restarts and is replaced only when
    remote access is turned off and on (`service-config.ts`). The service process knows it (`remote.urls`), and
    `/api/info` lists it.
  - It has no stable machine ID except the Console `device_id` stored with its credential.
- **The phone:** keeps one entry per computer with all its addresses (`ServerProbe`), and already uses the remote
  address when home Wi-Fi doesn't answer.

## Design

### 1. The computer reports its remote address

- New Console route `POST /console/api/device/heartbeat`, Bearer `stk_dev_…`:
  `{ remoteURL: string | null, version }` → 204. It sets `remote_url`, `remote_url_updated_at`, `stackon_version`
  and `last_seen_at`. Rate limit 30 per 10 min per device.
- **Only the remote (https) address**, never home-network addresses: they're useless away from home, and the phone
  learns them from `/api/info` anyway. (Decision D2.)
- **Sent by the service process** (the one that runs the tunnel): at startup, every 15 minutes, and whenever the
  tunnel's address changes (`RemoteTunnel.run`'s `onURL`). Only when the computer is signed in to Console. A
  heartbeat with `null` clears it when remote access is off.
- Migration: `alter table public.devices add column remote_url text, add column remote_url_updated_at timestamptz`
  (readable by the owner, like the other columns).

### 2. The phone signs in

- **`ASWebAuthenticationSession` with Supabase's own OAuth + PKCE endpoints**, written by hand (about 150 lines:
  `/auth/v1/authorize`, `/auth/v1/token?grant_type=pkce`, refresh with `grant_type=refresh_token`). No Supabase
  Swift SDK, keeping the app free of third-party dependencies. (Decision D3.)
- Redirect `ai.stackon.mobile://auth-callback`, added to Supabase → Auth → URL Configuration → Redirect URLs.
- Tokens in the Keychain. Sign out deletes them and asks Console to revoke the refresh token.

### 3. The phone lists computers

- New Console route `GET /console/api/me/devices`, Bearer Supabase access token (verified with
  `supabase.auth.getClaims(token)`), returning
  `[{ id, name, os, stackonVersion, lastSeenAt, remoteURL, revoked: false }]` for the signed-in user. A route rather
  than reading the table directly, so the app doesn't depend on the database's shape. (Decision D4.)
- **Matching to paired computers:** a saved computer matches a Console device when the device's `remoteURL` is one of
  its addresses, or when its `consoleDeviceID` (saved after the first match) is the device's `id`. When the
  computer's remote address changes, the phone updates that entry's addresses from Console.
- **The computer list** shows paired computers as today (now with "last seen" from Console when offline), then
  "Not paired on this phone" for the rest, with the steps to pair (`stackon pair` on it, or `pair --remote` for
  away from home).

### 4. Pairing stays as it is (for v2)

A phone can't pair from Console alone: making a pairing code needs the computer's password (`POST /api/pair`), and
handing a code to Console would mean Console holds a live credential. A later option (D1) is an end-to-end sealed
request:

1. The phone asks Console to pair with a computer, sending a one-time public key.
2. The computer sees the request on its next check-in and asks you to approve it in the desktop app.
3. If you approve, it makes a pairing code, encrypts it to the phone's key (as push notifications do), and posts the
   ciphertext.
4. The phone decrypts it and redeems it at the computer's address.

Console only ever holds ciphertext. This needs a faster channel than a 15-minute check-in and an approval prompt in
the desktop app, so it's a separate step.

## Decisions

All four decided as recommended (2026-12-09).

| | Question | Decision |
|---|---|---|
| D1 | Scope of v2 | **List, status and addresses only**; pairing through Console (sealed, approved on the computer) as v2.1 |
| D2 | What a computer reports | **Remote address only** (plus version and last seen), never home-network addresses |
| D3 | Phone sign-in | **Hand-written PKCE** against Supabase (no SDK) |
| D4 | How the phone reads devices | **A Console route** with a Bearer Supabase token |

## Build order

Progress (2026-12-09): steps 1–3 are written; 1 and 2 tested locally, 3 pushed to stackon-mobile (`1cfa1d1`)
and waiting for a CI runner. Console v2 is deployed and its migration applied (2026-12-09); Stackon v0.3.3 released 2026-12-10 with the heartbeat; verified: the owner's PC reported to Console at 00:27 UTC. Remote verified the same night: Console had the new address within a minute of remote access turning on, and the phone on cellular connected through it. v2 is done. Step 1 also gained `GET /console/api/mobile/config`
(Supabase URL and publishable key, both public) so the app doesn't hard-code them (Console `7afabce`). Console
`d6f0958` (migration not applied to production); Stackon `6ce6a45e9c` (`StackonConsole.heartbeat` in
`packages/core/src/stackon-console.ts`, forked by the server in service mode; a 30-second check instead of a change
stream, so `start`'s signature and the tunnel code are untouched).

1. **Console:** migration, `POST /api/device/heartbeat`, `GET /api/me/devices` (Bearer JWT). Built and tested on
   the PC like the push relay. Deploying needs the migration applied to the production database (owner approves).
2. **Stackon (`stackon-agent`):** heartbeat from the service process. Tested with `bun test`; reaches the desktop
   app in the next Stackon release (0.3.2 won't send it).
3. **App:** sign-in, the merged computer list, address updates from Console. CI and TestFlight as before.
4. **Owner setup:** add the redirect URL in Supabase; approve the migration and deploys; release Stackon.

## Risks

| Risk | Mitigation |
|---|---|
| Console learns each computer's remote address | The address alone grants nothing (every request needs a token); Console already knows the device exists. Revoking a device stops its heartbeats. |
| A stale remote address in Console | `remote_url_updated_at`; the phone still checks `/api/info` and prefers what the computer says |
| Supabase OAuth endpoints change | They're Supabase's documented GoTrue API; the app treats failures as "sign in again" |
| Computers on Stackon 0.3.2 send no heartbeat | They show with "last seen" from key sync and no remote address until updated |
