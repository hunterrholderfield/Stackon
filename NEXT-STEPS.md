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

1. **Smoke-test the v0.2.0 installers.** No installer has been installed or opened yet. The Windows one was only
   test-built locally. On each OS, install it, launch it, connect a provider, run a session, and check the app says
   "Stackon" everywhere. On Windows and Linux, also check that the updater reads
   `stackon.ai/update/api/latest/desktop/stackon/latest.yml`.
2. **Define Stackon Console and Stackon Mobile.** The coming-soon pages' "Planned" bullets are placeholders that need
   your approval or rewrite: edit `site/tools/make-pages.mjs` (`console` and `mobile` entries), then regenerate.
   Before building either product:
   - Decide whether **Console** is a hosted Stackon service (accounts, billing, team config). That would change the
     Pricing page and the Legal page's privacy section, which currently say Stackon needs no account and runs no
     service.
   - Decide whether **Mobile** builds on the web UI and `stackon pair` (`/docs/cli/web`) or is a native app.
   - When either ships, delete its "Soon" tag from the nav in `site/index.html` and replace its page.
3. **Code signing (optional, costs money).** It needs an Apple Developer ID plus notarization, and a Windows signing
   certificate. It removes the "unidentified developer" and SmartScreen prompts, and it is required for macOS
   auto-update. Without it, the Download page's unsigned notes stay.
4. **More desktop targets (optional).** Windows arm64 and Linux arm64 installers aren't built. Add matrix rows to the
   `desktop` job; their CLI builds (`cli-windows-arm64`, `cli-linux-arm64`) already exist.
5. **Clean-ups:**
   - Delete the old Vercel project `stackon` (the former Next.js site) once you're sure you won't roll back to it.
   - Under full-suite load, 14 CLI tests time out at 5s (`packages/cli`). They pass when run alone; this predates the
     rebrand.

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
