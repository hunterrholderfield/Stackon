# Sign in with Apple and in-app account deletion (draft)

Status: **Console side live and verified 2026-12-10; phone side written, waiting for a build.** Approved 2026-12-10;
the owner chose the recommendation for each of D1–D5. Apple Developer (capability on `ai.stackon.mobile`, Services ID
`ai.stackon.console`, Sign in with Apple key), Vercel env and the Supabase Apple provider (no secret) are set up.
Verified on stackon.ai/console: sign in with Apple ("Hide My Email" made a new account), delete it with the Apple
confirmation in one submit (fixed in `61099d2`; the first version needed a second click), and sign in again, where
Apple asked for the email choice again, which shows the revoke worked. Not testable by the owner: joining an existing
account by email (the owner's Apple ID uses a different email from GitHub/Microsoft); Supabase links by verified email
as it does for GitHub and Microsoft. The phone side (`stackon-mobile` `6fef631`) needs a CI run and a TestFlight build
once the GitHub Actions allowance resets. Needed before a public App Store release of Stackon
Mobile. Touches Stackon Mobile and Stackon Console only; no change to Stackon itself.

## Problem

App Review would most likely reject Stackon Mobile as it stands, for two reasons:

1. **Guideline 4.8 (Login Services).** The phone signs in to Stackon Console only with GitHub or Microsoft. An app
   whose primary account is set up through a third-party login must also offer a login that limits data to name and
   email, lets people hide their email, and doesn't track for ads: in practice, Sign in with Apple. None of the
   exceptions fit (Console isn't Stackon's "own account system"; it delegates to GitHub/Microsoft).
2. **Guideline 5.1.1(v) (Account deletion).** Signing in from the phone can create a Console account, so the app must
   let people delete it. Console already has "Delete my account" on the web, but the app has no way to reach it.

Apple also asks apps that use Sign in with Apple to **revoke the user's Apple tokens** when the account is deleted
(Sign in with Apple REST API, `/auth/revoke`). Supabase doesn't do that.

## Constraint: Apple accounts must work on the web too

Signing a computer in to Console (`stackon login stackon --method device`) is approved on the Console **website**.
Provider keys are managed there too. A person who only has an Apple-based account must be able to sign in on the web,
or the phone would show an empty computer list with no way to fix it. So this covers both the app and the website.

## Proposal

### How each side signs in with Apple

- **Phone: native.** `SignInWithAppleButton` (AuthenticationServices) with a random nonce (SHA-256 sent to Apple, the
  raw value to Supabase), then `POST /auth/v1/token?grant_type=id_token` `{ provider: "apple", id_token, nonce }`.
  This is the same `ConsoleClient.token(...)` helper the PKCE exchange uses, and it returns the same `ConsoleSession`.
  No browser sheet, Face ID confirmation, and no client secret involved.
- **Console website: Sign in with Apple JS** (Apple's script, popup mode) returns an ID token. A server action calls
  `supabase.auth.signInWithIdToken({ provider: "apple", token, nonce })` with the existing server client, which sets
  the session cookie like the OAuth callback does. The `next` return path (device approvals) works as today.
- **Why not Supabase's Apple OAuth flow for the web:** it needs a client secret that Apple expires **every 6 months**;
  forgetting to rotate it silently breaks Apple sign-in. Apple JS and native sign-in need no secret (Supabase only
  checks the token's audience against its Client IDs list).

### What we ask Apple for

**Email only, not the name.** Console never uses names; less data is also what 4.8 rewards. People can choose
"Hide My Email"; Console doesn't send email, so no relay setup is needed.

**Accounts with the same email join up.** Supabase links a new identity to an existing user with the same verified
email. Signing in with Apple using the email already on a GitHub account lands in that same account (the owner's case).
With "Hide My Email" it's a separate, new account; the sign-in screens say so in one line.

### Where the button goes

Apple's button first and at least as prominent as the others (Apple's design rules), then GitHub, then Microsoft, on
both the phone's Stackon Console screen and the Console login page. Black or white per light/dark mode.

### Deleting the account

- **Phone:** a "Delete account" button on the Stackon Console screen (signed in) → a confirmation that says what goes
  (the Console account, saved provider keys, the computer list and Console sign-ins of its computers; computers
  already paired with this phone **stay paired**, since pairing doesn't go through Console) → for an account that
  has an Apple identity, a Sign in with Apple prompt to confirm → `POST /console/api/me/delete` with the access
  token (and the Apple authorization code) → the app signs out and clears the Console list.
- **Console website:** the existing "type DELETE" form, plus the Apple prompt when the account has an Apple identity.
- **Console server:** one shared `deleteAccount(user, appleCode?)`: if the user has an Apple identity, exchange the
  fresh authorization code at Apple for a token and revoke it (`/auth/token` then `/auth/revoke`, client secret
  generated per call from the key, never stored), then the existing `auth.admin.deleteUser` cascade. If Apple's revoke
  call fails, the account is still deleted and the failure is logged; the person's data matters more than Apple's
  token bookkeeping.
- **Why ask for Apple again at deletion instead of storing Apple tokens at sign-in:** nothing new is stored and no
  migration is needed. Deleting an account is rare, and confirming identity before it is reasonable anyway.

## Setup the owner does (account changes, done together step by step)

1. **Apple Developer:**
   - Turn on "Sign in with Apple" for the App ID `ai.stackon.mobile`.
   - Create a Services ID (proposed `ai.stackon.console`) for the website: domain `stackon.ai`, return URL
     `https://stackon.ai/console/login`.
   - Create a key with Sign in with Apple enabled (for revoking at deletion). Keep the `.p8` file safe.
2. **Vercel (Console):** `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (the `.p8` contents),
   `APPLE_SERVICES_ID`.
3. **Supabase:** enable the Apple provider; Client IDs `ai.stackon.console,ai.stackon.mobile`; leave the OAuth secret
   empty. Confirm in the dashboard first that Supabase accepts Apple without a secret; if it insists, generate a
   one-off secret (it only matters for the OAuth flow, which we don't use).

## Changes

**Stackon Mobile**
- `project.yml` (XcodeGen writes `App/Stackon.entitlements` from it): add
  `com.apple.developer.applesignin: [Default]` to the app target. Cloud signing regenerates the profile with the
  capability once step 1 is done.
- `StackonKit/Console.swift`: `ConsoleClient.signInWithApple(idToken:nonce:config:)`, `deleteAccount(...)`; tests
  alongside the PKCE ones.
- `App/Console/ConsoleAccount.swift`, `AccountView.swift`: the Apple button and nonce, "Delete account" with the
  confirmation and Apple prompt.

**Stackon Console** (read `node_modules/next/dist/docs` first, per its AGENTS.md)
- Login page and `signInWithApple` server action; Apple JS loaded only on the login and delete pages.
- `src/lib/apple.ts`: client secret (ES256 JWT) per call, code exchange, revoke.
- `POST /api/me/delete` (bearer) and the web delete action both call the shared delete.
- Rate limits: the existing `signIn` and `accountDelete` buckets.
- README: the new routes and env vars.

**Docs:** privacy policy line for Sign in with Apple (part of the privacy/terms update).

## Order and testing

1. Owner setup (Apple, Vercel, Supabase): no GitHub Actions needed.
2. Console: build, deploy, test on the web now: Apple sign-in, the same-email join, deleting a throwaway Apple
   account (and seeing Stackon removed under Apple ID → Sign in with Apple on the iPhone).
3. Mobile: write and unit-test what Windows can check; after the Actions allowance resets, one CI run and a TestFlight
   build, then test Apple sign-in and deletion on the iPhone with a throwaway account.

## Decisions for the owner

- **D1. Website sign-in method.** Recommended: Apple JS (no secret to rotate). Alternative: Supabase OAuth (simpler
  code, secret expires every 6 months).
- **D2. Data asked of Apple.** Recommended: email only. Alternative: email and name.
- **D3. In-app deletion.** Recommended: native "Delete account" in the app. Alternative: a link to the Console
  website's delete form (Apple accepts it; less work, but the person signs in again on the web).
- **D4. Revoking Apple tokens.** Recommended: ask for Apple again at deletion, store nothing. Alternatives: store the
  Apple refresh token at sign-in (migration, no extra prompt), or skip revoking (some review risk).
- **D5. Button order.** Recommended: Apple first. Alternative: Apple last, same size.
