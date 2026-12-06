# Stackon Console: design (draft)

Status: approved for building, 2026-12-06. Everything under [Decided](#decided) was confirmed by the owner.

## Goal

A hosted Stackon account at `stackon.ai/console`. People sign in for free, store their own model provider keys
(bring your own key) once, and use them from every Stackon they run, including Stackon Mobile.

## Decided

| Area | Decision |
|---|---|
| URL | `stackon.ai/console` |
| Price | Free accounts, bring your own key |
| Sign-in | GitHub OAuth and Microsoft (Office 365) OAuth |
| Database | A new Supabase project (not the old app's `blqyzzeognwiegghguur`) |
| Provider keys | Envelope encryption with a cloud KMS; Supabase stores only ciphertext |
| Mobile | Native Swift iOS app that connects to the user's own Stackon server or to Console |
| v1 scope | Control plane only; sessions run on the user's own Stackon (approved 2026-12-06) |
| Microsoft accounts | Work, school and personal accounts (Entra "any organizational directory and personal Microsoft accounts"; Supabase tenant `common`) |
| KMS | Google Cloud KMS, one symmetric key at **HSM** protection level |
| Stack | Next.js (App Router) on Vercel, in its own repo, separate from the Stackon monorepo (see [Stack](#stack)) |

## Stack

Next.js (App Router, TypeScript) on Vercel, with `@supabase/ssr` for auth and `google-auth-library` + `@vercel/oidc`
for KMS. It lives in its own repo so the Stackon monorepo's upstream merges never touch it.

- Vercel already serves stackon.ai, and Next.js is its first-class framework (`basePath: "/console"`).
- Supabase's server-side auth guides target Next.js.
- Vercel documents Workload Identity Federation with Google Cloud, so no service-account key is stored.
- The old app (`C:\Users\hunte\Desktop\StackOn`) is Next.js + Supabase, so its auth callback and key-storage code are
  direct references.
- Rejected: SolidStart inside the monorepo (it would share Stackon's UI, but merges about 40 upstream commits at a
  time and follows upstream's tooling), and a separate API plus SPA (more wiring, no gain).
- Look: Stackon's brand colors and fonts from `site/styles.css`, not Stackon's Solid components.
- Plan: Vercel Hobby is fine while building; Console needs Pro before launch (Hobby doesn't allow commercial use).
- Region: keep everything in or near N. Virginia: Vercel functions `iad1`, Supabase `us-east-1`, KMS `us-east4`.

## v1 scope

Console v1 is a **control plane**, not a place where agent sessions run. Sessions keep running in the user's own
Stackon (desktop, CLI or `stackon serve`), and nothing runs on Stackon-paid compute.

Why: running sessions in the cloud means one sandboxed container per user, executing their code. With free accounts,
compute and abuse handling would cost real money per signed-up user. Hosted sessions can come later (see
[Later](#later)).

v1 features:

1. **Sign in** with GitHub or Microsoft.
2. **Provider keys.** Add, replace and delete API keys per provider (Anthropic, OpenAI, Google, OpenRouter, ...).
   Console shows only the provider name and the last 4 characters, never the key itself.
3. **Connect your Stackon.** `stackon login` (new) signs a Stackon install into the account and registers it as a
   device. The device receives the user's provider keys over TLS and stores them in Stackon's existing local auth
   store, so local sessions use them without re-entering anything.
4. **Devices.** Console lists signed-in devices (name, OS, version, last seen) and can revoke one. Revoking stops
   future key syncs; it can't erase keys already on that machine, so the UI says to rotate the provider key too.
5. **Mobile sign-in.** Stackon Mobile signs in to Console to find the user's devices. The actual connection to a
   device stays the existing pairing (`stackon pair`, or `stackon pair --remote` through OpenTunnel).

## Architecture

```
browser / Stackon Mobile / stackon CLI
        │ HTTPS
        ▼
stackon.ai (Vercel project stackon-site, static)
        │ rewrite /console/*  ─────────────►  Console app (separate Vercel project, Next.js, basePath /console)
                                                 │                     │
                                                 ▼                     ▼
                                     Supabase (Auth + Postgres)   Google Cloud KMS
                                     ciphertext only              wraps/unwraps data keys
```

- **Routing.** `site/vercel.json` gets a rewrite of `/console/:path*` to the Console project, replacing the static
  coming-soon page at launch. Same origin, so cookies stay first-party on `stackon.ai`.
- **App.** Next.js on Vercel (see [Stack](#stack)). All key handling is in server routes. The browser never receives plaintext keys or ciphertext.
- **Stackon changes.** `stackon login`, device registration and key sync go in a Stackon plugin or a new package,
  not in upstream OpenCode files, so `script/rebrand-stackon.mjs` and upstream merges stay conflict-free.
  Upstream's own "OpenCode Console" login stays untouched.

## Sign-in

Supabase Auth with two providers:

| Provider | Supabase provider | Setup |
|---|---|---|
| GitHub | `github` | GitHub OAuth app; callback `https://<project-ref>.supabase.co/auth/v1/callback` |
| Microsoft / Office 365 | `azure` | Microsoft Entra app registration; same callback |

- **Which Microsoft accounts.** Work, school and personal. The Entra app uses "Accounts in any organizational
  directory and personal Microsoft accounts", and Supabase's Azure tenant URL is
  `https://login.microsoftonline.com/common`.
- **Email trust.** Microsoft can return email addresses the user doesn't control. Follow Supabase's Azure guide and
  enable the `xms_edov` optional claim so only verified emails are trusted, before allowing automatic linking of
  GitHub and Microsoft identities that share an email.
- **CLI and Mobile.** `stackon login` uses a device-code flow: the CLI shows a code and opens
  `stackon.ai/console/device`, where the signed-in user approves it. Mobile uses Supabase's native Swift SDK with
  `ASWebAuthenticationSession`. Both get a device token stored in the OS keychain (CLI: Stackon's auth store).

## Provider key storage

**KMS:** Google Cloud KMS, one symmetric key at HSM protection level.

Saving a key (server route only):

1. Generate a random 256-bit data key (DEK) in memory.
2. Encrypt the API key with AES-256-GCM using the DEK. Additional authenticated data = `user_id || provider`, so a
   ciphertext copied to another user's row fails to decrypt.
3. Wrap the DEK with one KMS `Encrypt` call.
4. Store `wrapped_dek`, `iv`, `ciphertext`, `kms_key_version`, `last4` and `provider` in Postgres.
5. Discard the plaintext key and DEK.

Using a key (key sync to a signed-in device): one KMS `Decrypt` of the DEK, decrypt, send over TLS, discard.

Rules:

- The secrets table lives in a schema that PostgREST doesn't expose, with RLS on and no `anon`/`authenticated`
  grants. Only server routes, through a narrow `security definer` function, read it.
- Vercel reaches KMS through **Workload Identity Federation (Vercel OIDC)**, so no long-lived Google service-account
  key exists anywhere. The KMS IAM role is `cloudkms.cryptoKeyEncrypterDecrypter` on the one key only.
- KMS audit logs (Cloud Audit Logs, data access) record every decrypt.
- Rotation: enable yearly key rotation. Old key versions stay enabled (and billed) until their rows are re-wrapped,
  then get destroyed. Re-wrapping only re-encrypts the DEK, not the API key.
- Don't use pgsodium (Supabase lists it as pending deprecation). Supabase Vault is fine for Console's own server
  secrets, but not for user keys.

## Data model (sketch)

| Table | Columns |
|---|---|
| `profiles` | `id` (auth user), `display_name`, `created_at` |
| `devices` | `id`, `user_id`, `name`, `os`, `stackon_version`, `token_hash`, `last_seen_at`, `revoked_at` |
| `private.provider_keys` | `id`, `user_id`, `provider`, `last4`, `ciphertext`, `iv`, `wrapped_dek`, `kms_key_version`, `created_at`, `updated_at` |

## Cost (solo developer, before revenue)

Prices change; check them when signing up.

| Service | Plan | Approximate monthly cost |
|---|---|---|
| Google Cloud KMS | 1 HSM key + about 50,000 operations | about $1.15 |
| Supabase | Free while building (projects pause after a week idle); Pro at launch | $0, then $25 |
| Vercel | Hobby doesn't allow commercial use; Pro at launch | $20 |
| Apple Developer Program | For Mobile | $99/year |

## Before launch

- Publish Console terms and a privacy policy on `/legal` (the site already promises this) and update the Pricing FAQ.
- Rate-limit sign-in, device-code approval and key sync.
- Security review of the key paths, RLS policies and the device token flow.
- Replace the coming-soon page and remove the "Soon" tag in `site/index.html`.

## Later

- **Hosted sessions:** per-user sandboxes (for example Cloud Run or Fly Machines) so Console works with nothing
  installed. This needs usage limits or a paid tier first, because it costs compute per user.
- **Teams:** shared keys and settings.
- **Own relay:** replace OpenTunnel for remote access with a Stackon relay, if needed.

## Setup checklist

Steps marked **you** need the owner's accounts; the rest can be scripted once access exists.

1. **You:** Google Cloud. Create a project, attach billing, enable the Cloud KMS API, and install `gcloud` (then
   `gcloud auth login`). Then: key ring `stackon-console` in `us-east4`, key `provider-keys` (symmetric,
   HSM, yearly rotation), a Workload Identity pool + OIDC provider for Vercel (issuer `https://oidc.vercel.com/<team>`),
   and a service account with `roles/cloudkms.cryptoKeyEncrypterDecrypter` on that key only.
2. **You:** Supabase. Create a new project in `us-east-1`, then give the repo the project URL, publishable key and
   secret key (as Vercel environment variables, never committed).
3. **You:** GitHub OAuth app (Settings → Developer settings), callback
   `https://<project-ref>.supabase.co/auth/v1/callback`. Put its client ID and secret in Supabase → Auth → GitHub.
4. **You:** Microsoft Entra app registration (portal.azure.com, free), supported account types "any organizational
   directory and personal Microsoft accounts", same callback, a client secret, and the `xms_edov` optional claim. Put
   them in Supabase → Auth → Azure with tenant URL `.../common`.
5. Vercel: create the `stackon-console` project, enable OIDC federation, and set the environment variables.
6. Build v1 (sign-in, keys, device-code login, devices), then the `stackon login` plugin in the Stackon repo.
7. Before launch: [Before launch](#before-launch) items, Vercel Pro, and the `/console` rewrite in `site/vercel.json`.
