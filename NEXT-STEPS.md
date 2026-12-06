# Stackon: state and next steps

Last updated 2026-12-06. Start the next session here.

## Where things stand

- **Code:** `main` on `hunterrholderfield/Stackon` is OpenCode (`upstream` remote, anomalyco/opencode) merged up to
  2026-12-06, rebranded by `script/rebrand-stackon.mjs`. App unit tests (3,161) pass and `bun run lint:changed` is
  clean.
- **Release:** **v0.2.0** is the latest GitHub release. It has 12 CLI archives, unsigned desktop installers
  (macOS dmg/zip for arm64 and x64, Windows x64 exe, Linux x64 AppImage/deb/rpm), `latest.json`, `latest.yml`,
  `latest-linux.yml` and `SHA256SUMS`. It was built by `.github/workflows/stackon-release.yml` (jobs: cli → desktop ×4 →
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

1. **Build Stackon Console** (hosted, free accounts, BYO keys). Open questions: where it's hosted, how accounts and
   sign-in work, and how users' provider keys are stored. Before launch, publish its terms and privacy policy on
   `/legal` (the page says this will happen), and update the Pricing FAQ.
2. **Build Stackon Mobile** (native iOS). Open questions: which server it talks to (the user's own `stackon serve`
   via `stackon pair`, Console, or both) and TestFlight/App Store distribution, which needs an Apple Developer account.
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

Run Actions → **stackon-release** → Run workflow with a new version (e.g. `0.2.1`). It takes about 30 minutes. If a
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
