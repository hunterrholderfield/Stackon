# Stackon: state and next steps

Last updated 2026-12-06. Start the next session here.

## Where things stand

- **Code:** `main` on `hunterrholderfield/Stackon` is OpenCode (`upstream` remote, anomalyco/opencode) merged up to
  2026-12-06, rebranded by `script/rebrand-stackon.mjs`. App unit tests (3,161) pass and `bun run lint:changed` is
  clean.
- **Release:** **v0.2.0** is the latest GitHub release. It has 12 CLI archives, unsigned desktop installers
  (macOS dmg/zip for arm64 and x64, Windows x64 exe, Linux x64 AppImage/deb/rpm), `latest.json`, `latest.yml`,
  `latest-linux.yml` and `SHA256SUMS`. It was built by `.github/workflows/stackon-release.yml` (jobs: cli â†’ desktop Ã—4 â†’
  publish).
- **Site:** stackon.ai is served by the static `site/` folder on the Vercel project `stackon-site`. It has the home
  page, 43 docs pages, Download, Pricing (free, bring your own keys), Changelog, Brand and Legal, plus **Console** and
  **Mobile**, which are "coming soon" pages with a "Soon" tag in the nav. `/install`, `stackon upgrade` and the desktop
  updater all resolve to the latest GitHub release.

## To do next

Decided (user, 2026-12-06):

- The v0.2.0 installer works on Windows; the user is developing with the installed Stackon.
- **Stackon Console** is a hosted Stackon service with **free accounts** that use **bring your own key**.
- **Stackon Mobile** is a **native iOS app**.
- **Code signing:** none. Installers stay unsigned, and the Download page's unsigned notes stay.
- **Never delete the old Vercel project `stackon`** (the former Next.js site). It stays as the rollback.

Console and Mobile architecture (user, 2026-12-06):

- **Console URL:** `stackon.ai/console`. `stackon.ai` is the static `stackon-site` project, so Console is expected to be
  its own app (for example a separate Vercel project) that `site/vercel.json` rewrites `/console/*` to. Until it
  launches, the static coming-soon page stays at `/console`.
- **Database:** a **new** Supabase project, not the old app's `blqyzzeognwiegghguur`.
- **Provider keys:** envelope encryption with a **cloud KMS** (AWS KMS or Google Cloud KMS; not chosen yet). Supabase
  stores only ciphertext; keys are decrypted server-side only when a request needs them; KMS logs each decryption.
  Never return keys to the browser. Use Supabase Vault only for Console's own server secrets, if at all, and do not use
  pgsodium (Supabase lists it as pending deprecation).
- **Mobile:** a new **native Swift (SwiftUI) iOS app**, not the old Expo app in `Desktop\StackOn\mobile`. It connects
  either to the user's own Stackon server (`stackon serve`, paired as in `/docs/cli/web`) or to Console.
- The old app in `C:\Users\hunte\Desktop\StackOn` (Next.js + Supabase + Expo) is reference material only. Its
  `team_secrets` table, Supabase auth email templates and mobile pairing flow are worth reading before designing the
  new versions.

- **Sign-in:** GitHub OAuth and Microsoft (Office 365) OAuth.
- **KMS:** Google Cloud KMS with an HSM-protected key (confirmed).
- **Console v1** is a control plane (sessions run on users' own Stackon); Microsoft sign-in accepts work, school and
  personal accounts; the app is Next.js on Vercel in its own repo (all confirmed).
- **Apple Developer Program:** the user is buying a membership for Mobile.

1. **Stackon Console:** the approved design is `docs/stackon-console-design.md`. The code is in the private repo
   `hunterrholderfield/stackon-console` (local: `C:\Users\hunte\Desktop\stackon-harness\stackon-console`). Sign-in,
   provider keys (KMS envelope encryption) and the schema are scaffolded, and lint and the build pass; its README
   has the status table. Vercel project `stackon-console` serves it at https://stackon-console.vercel.app/console (Git-connected: pushes to `main` deploy; Supabase URL, publishable and secret keys, and CONSOLE_URL are set). Supabase project `Stackon` (`axndxezhjkvmzmwhplcc`, us-east-1) has the schema applied and the redirect URL set. GitHub and Microsoft sign-in work (tested 2026-12-06). Google Cloud project `stackon-console` (520307372357) has the HSM key and Workload Identity Federation for Vercel; a KMS encrypt/decrypt round trip passed. Gotcha: the impersonation grant must be `principalSet://iam.googleapis.com/projects/520307372357/locations/global/workloadIdentityPools/vercel/*`, not a `principal://.../subject/...` filter. Console v1 is complete and verified end to end (2026-12-06): provider keys, device sign-in (`stackon login`, then "Stackon Console", or `/connect`), the devices page with revoke, and key sync. The CLI side is the built-in plugin `packages/core/src/plugin/provider/stackon.ts`; it is on `main` but not in a release yet, so installed Stackon v0.2.0 doesn't have it. Next: release it (v0.3.0), then the launch items below. The owner-side setup is documented in the
   Console repo's `docs/manual-setup.md`. Before
   launch, publish its terms and privacy policy on `/legal` (the page says this will happen), and update the Pricing
   FAQ.
2. **Build Stackon Mobile** (Swift). It signs in to Console (see the design doc) and pairs with a user's own server
   through the existing `stackon pair` flow. Needs the Apple Developer membership for TestFlight and the App Store.
   That's separate from desktop code signing, which stays off.
3. When either ships, delete its "Soon" tag from the nav in `site/index.html` and replace its page in
   `site/tools/make-pages.mjs`.
4. **Smoke-test the macOS and Linux installers.** Windows is confirmed working. On each, install, launch, connect a
   provider and run a session. On Linux, also check that the updater reads
   `stackon.ai/update/api/latest/desktop/stackon/latest-linux.yml`.
5. **More desktop targets (optional).** Windows arm64 and Linux arm64 installers aren't built. Add matrix rows to the
   `desktop` job; their CLI builds (`cli-windows-arm64`, `cli-linux-arm64`) already exist.
6. **Known issue:** under full-suite load, 14 CLI tests time out at 5s (`packages/cli`). They pass when run alone;
   this predates the rebrand.

## Routine: sync with upstream OpenCode

    git fetch upstream && git checkout -b upstream-sync main && git merge upstream/dev
    node script/rebrand-stackon.mjs          # idempotent; re-applies branding
    bun site/tools/build-docs.mjs            # refresh docs from upstream
    # tests: cd packages/app && bun run test:unit (and other changed packages); bun run lint:changed
    git checkout main && git merge --ff-only upstream-sync && git push origin main

Keep OpenCode's hosted services named "OpenCode" (Zen, Go, Console, the OpenCode team and account). The rebrand script
and the docs generator already have exceptions for them.

## Routine: release

Run Actions â†’ **stackon-release** â†’ Run workflow with a new version (e.g. `0.2.1`). It takes about 30 minutes. If a
desktop job fails, nothing is published; fix the problem and re-run with the same version.

## Routine: site

Edit `site/index.html` (shared header, nav, footer) or `site/tools/make-pages.mjs` (page content). Then:

    node site/tools/make-pages.mjs && bun site/tools/build-docs.mjs
    cd site && vercel deploy --prod

Commit the generated files too. Details: `site/README.md`.

## Tooling notes (Windows)

- Bun is in `%APPDATA%\npm`; in PowerShell run `$env:PATH = "$env:APPDATA\npm;$env:PATH"` first. The pre-push hook
  needs it.
- Run package tests from the package directory, never the repo root.
- In PowerShell 5.1, write multi-line commit messages to a file and use `git commit -F`; quotes inside `-m` messages get
  split into separate arguments.
