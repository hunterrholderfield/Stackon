# Stackon: state and next steps

Last updated 2026-12-06. Start the next session here.

## Where things stand

- **Code:** `main` on `hunterrholderfield/Stackon` is OpenCode (`upstream` remote, anomalyco/opencode) merged up to
  2026-12-06, rebranded by `script/rebrand-stackon.mjs` (which skips Stackon's own `NEXT-STEPS.md`, `docs/` and
  `site/`). CI (`stackon-check`) passes.
- **Release:** **v0.3.0** (2026-12-06) is the latest GitHub release: 12 CLI archives, unsigned desktop installers
  (macOS dmg/zip arm64 and x64, Windows x64 exe, Linux x64 AppImage/deb/rpm), update feeds and `SHA256SUMS`. Built by
  `.github/workflows/stackon-release.yml` (cli, then desktop x4, then publish). `curl -fsSL https://stackon.ai/install | bash`
  installs v0.3.0 (verified). v0.3.0 adds Stackon Console sign-in.
- **Site:** stackon.ai is the static `site/` folder on the Vercel project `stackon-site`: home, 43 docs pages, Download,
  Pricing, Changelog, Brand, Legal, **Terms**, **Privacy**, and Mobile ("Soon"). `site/vercel.json` rewrites
  `/console` and `/console/*` to the Console app.
- **Stackon Console:** live at **https://stackon.ai/console** (private repo `hunterrholderfield/stackon-console`, local
  `C:\Users\hunte\Desktop\stackon-harness\stackon-console`, Vercel project `stackon-console`, Git-connected). See below.

## Decisions (owner, 2026-12-06)

- Console: hosted, free accounts, bring your own key; sign-in with GitHub and Microsoft (work, school and personal);
  Next.js on Vercel in its own repo; a new Supabase project; provider keys under Google Cloud KMS with an HSM key.
- Mobile: a new native Swift (SwiftUI) iOS app that connects to the user's own Stackon server or to Console. The owner
  is buying an Apple Developer membership.
- Code signing: none. Installers stay unsigned.
- **Never delete the old Vercel project `stackon`** (the former Next.js site). It stays as the rollback.
- Terms and Privacy: operator **Hunter Holderfield**, **Kansas** law, contact **privacy@stackon.ai** (Cloudflare Email
  Routing, verified working).

## Stackon Console (v1 complete)

Design: `docs/stackon-console-design.md`. Owner setup steps: the Console repo's `docs/manual-setup.md`. Device API:
the Console repo's README.

- **Live and verified end to end:** GitHub and Microsoft sign-in; provider keys (AES-256-GCM per secret, data keys
  wrapped by Google Cloud KMS HSM key); device sign-in for `stackon login` (then "Stackon Console") or `/connect`;
  devices page with revoke; key sync (add, change and remove); rate limits; Delete account; Terms and Privacy linked
  from the sign-in page.
- **Services:** Supabase project `Stackon` (`axndxezhjkvmzmwhplcc`, us-east-1; migrations in the Console repo, security
  advisor clean apart from the password-protection lint, which doesn't apply); Google Cloud project `stackon-console`
  (520307372357) with key `provider-keys` in `us-east4`; Vercel env `CONSOLE_URL=https://stackon.ai/console`.
- **CLI side:** built-in plugin `packages/core/src/plugin/provider/stackon.ts` (default server `https://stackon.ai/console`,
  override with `STACKON_CONSOLE_URL`). Synced keys are labelled "Stackon Console"; keys added by hand are untouched.
- **Gotchas:** the Google impersonation grant must be
  `principalSet://iam.googleapis.com/projects/520307372357/locations/global/workloadIdentityPools/vercel/*`; Next.js
  Server Actions need `stackon.ai` in `experimental.serverActions.allowedOrigins`; on Vercel a static file beats a
  rewrite, so nothing may exist at `site/console/`.

## To do next

1. **Upgrade the Vercel team to Pro** ($20/month per developer seat). Hobby is for personal, non-commercial use only
   (Vercel Terms), and it pauses a team that goes over its limits instead of billing, which would take down both
   stackon.ai and the Console.
2. **Have a lawyer review** `/terms` and `/privacy` (`site/tools/make-pages.mjs`; change `effective` when the text
   changes).
3. **Build Stackon Mobile** (Swift): signs in to Console and pairs with a user's own server through `stackon pair`.
   Needs the Apple Developer membership for TestFlight and the App Store.
4. **Smoke-test the macOS and Linux installers.** Windows is confirmed. On each: install, launch, connect a provider,
   run a session, and try `stackon login` with Stackon Console.
5. **More desktop targets (optional):** Windows arm64 and Linux arm64 rows in the `desktop` job.
6. **Known issue:** under full-suite load, 14 CLI tests time out at 5s (`packages/cli`); they pass alone. This predates
   the rebrand.

## Routine: sync with upstream OpenCode

    git fetch upstream && git checkout -b upstream-sync main && git merge upstream/dev
    node script/rebrand-stackon.mjs          # idempotent; re-applies branding
    bun site/tools/build-docs.mjs            # refresh docs from upstream
    # tests: cd packages/app && bun run test:unit (and other changed packages); bun run lint:changed
    git checkout main && git merge --ff-only upstream-sync && git push origin main

Keep OpenCode's hosted services named "OpenCode" (Zen, Go, Console, the OpenCode team and account). The rebrand script
and the docs generator already have exceptions for them.

## Routine: release

Run Actions → **stackon-release** → Run workflow with a new version (e.g. `0.3.1`) after `stackon-check` passes on
`main`. It takes about 30 minutes. If a desktop job fails, nothing is published; fix the problem and re-run with the
same version.

## Routine: site

Edit `site/index.html` (shared header, nav, footer) or `site/tools/make-pages.mjs` (page content). Then:

    node site/tools/make-pages.mjs && bun site/tools/build-docs.mjs
    cd site && vercel deploy --prod

Commit the generated files too. Details: `site/README.md`.

## Routine: Console

Push to `main` in the Console repo to deploy. Database changes: add a file to `supabase/migrations/`, then
`npx supabase db push --remote --dry-run` and `npx supabase db push --remote --yes` from the Console repo (the CLI is
signed in on this PC).

## Tooling notes (Windows)

- Bun is in `%APPDATA%\npm`; in PowerShell run `$env:PATH = "$env:APPDATA\npm;$env:PATH"` first. The pre-push hook
  needs it.
- Run package tests from the package directory, never the repo root.
- In PowerShell 5.1, write commit messages to a file with `[IO.File]::WriteAllText` (no byte-order mark) and use
  `git commit -F`.
- Git Bash is at `C:\Program Files\Git\bin\bash.exe` for scripts such as the installer check.
