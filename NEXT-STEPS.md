# Stackon: state and next steps

Current-state banner updated 2026-12-20 from the HQ publication handoff. The pick-up point for all Stackon work is
`stackon-hq/NEXT-STEPS.md`; this file holds what is particular to this repo.

**December 26 update: cloud setup after `/clear`.** The SessionStart hook in
`.claude/settings.json` now also runs after `/clear` and in a forked session (matcher
`startup|resume|clear|fork`). Before, both got a new environment file without the hook running, so
Node 24 and the pinned Bun would drop off PATH. `compact` is left out because compaction keeps the
session. Tested with Claude Code 2.1.358 in a scratch project: after `/clear` a hook with the new
matcher ran and one with the old matcher did not. Not tested: a forked session, and either case in
a cloud session opened on this repository.

**December 26 update: Supabase connector denied.** `.claude/settings.json` now denies the Supabase
connector's tools (`mcp__Supabase`): this repository has no use for them. Claude Code ignores
that file in a project's cloud threads and in cloud sessions with several repositories, so there
the rule has no effect; do not call those tools there either.

**December 25 update: cloud session setup.** A Claude Code cloud session opened on `main` now
sets itself up. `.claude/settings.json` has a SessionStart hook that runs
`script/cloud-setup.sh --hook`; outside a cloud session the hook does nothing. The script puts
Node 24 and the pinned Bun on PATH (Bun from the npm registry), fetches the pinned `ghostty-web`
commit with git into Bun's install cache, and runs `bun install --frozen-lockfile`. Without that
step the install fails in a cloud session, because its GitHub access covers this repository
only and Bun's download of that dependency gets a 403. A failed step prints a
`cloud-setup: WARNING` and the script still exits 0; `CLAUDE.md` says what to do then. Landed
through pull requests #8 (`main@beadf5ba54`) and #9 (`main@630adbf4c2`, two output fixes).
Verified in a cloud session started on `main@beadf5ba54`: the start-up output ended
`cloud-setup: ready`, Node 24.24.0 and Bun 1.4.4 were in place before any command, typecheck
passed 40/40 and the CLI tests 486 with 9 skipped. Not yet verified: #9 in a cloud session (it
was tested on macOS only), a resumed session, a non-root user, the nvm fallback and the time
limits. The `cloud-trial`, `cloud-setup` and `setup-output-polish` branches are deleted; `main`
is the only branch. The seven Dependabot pull requests (#1 to #7) were closed unmerged: each
changed `package.json` without `bun.lock` and failed `stackon-check`.

**December 25 update: repository hardening.** `CLAUDE.md` now holds this fork's rules for
Claude sessions (default branch `main`; it imports `AGENTS.md`). `main` is protected by the
ruleset `protect main`: changes go through a pull request, and force-push and deletion are
blocked; the owner bypasses as admin. The `stackon-models` workflow pushes price updates with
the deploy key `stackon-models push to main` (secret `MODELS_DEPLOY_KEY` in the environment
`main-push`, readable only from `main`), verified by run `51809099569`. Secret scanning, push
protection and Dependabot security updates are on. Still to do: move `VERCEL_TOKEN` into the
`main-push` environment (needs a new token from the owner). A throwaway cloud-session trial may
leave a `cloud-trial` branch; delete it once read.

**December 24 update: Desktop/CLI v0.3.8 is released** from `main@5183c59eb2` (release run
`51663980916`, 29 assets; post-release smoke `51672270201` passed on all four runners and the
free model replied on each). It replaces the desktop app icons: the macOS app showed the
OpenCode icon and Windows an older Stackon mark. The whole icon set (ICNS, ICO, PNG sizes,
the macOS 26 Icon Composer layer, Android and iOS) is now rendered from `site/assets/mark.svg`
by `script/stackon-brand/make-assets.mjs` and copied into every channel by
`script/rebrand-stackon.mjs`; the separate brand repo and `STACKON_BRAND_DIR` are no longer
used (see `packages/desktop/icons/README.md`). The v0.3.8 What's new entry is live
(`main@90eb6ae8b5`, deployed by the `stackon-models` workflow). The owner confirmed the new
icon on a real macOS install; **the Windows icon has not been seen on a real install yet.**
Installers remain unsigned, so macOS still needs right-click → Open the first time. The merged
`desktop-icons` branch can be deleted locally and on GitHub.

**Current status supersedes the older dated stages below (v0.3.7 is now superseded by the
update above):** Desktop/CLI **v0.3.7** is released
from `2172f78fba`; release `50604980731` and post-release smoke `50606805096` passed.
The approved free/local-first pricing/site is published on **`main@16db19570a`**, and the
subscription Console on **`main@76c5e55`**. Production billing/sales and both notice gates are
enabled; the five-minute notice cron actually returned 200 at **09:30:30 UTC December 20**.
No controlled live purchase was performed, and the owner's prohibition remains.
Google Workspace email stays intact.

Mobile **65 tests + unsigned Simulator build passed**, including integrated CI `50604697084`;
mobile remains on hold pending DigitalOcean and GitHub Actions minutes. **No further mobile
builds/uploads until the owner lifts the hold.** Earlier “uncompiled”, “local/unreleased”,
“billing off”, “paid pricing unpublished”, provider-plan and “resume build” statements below
describe past stages, not current instructions. The older `plan-legal` draft remains separate.
Preserve dated evidence; current publication/activation does not turn synthetic or sandbox checks
into agent-observed live payment acceptance. HQ source-to-panel reconciliation is now verified
(December 20, 21:27:59 UTC): v0.3.7/29 assets, live/test separation, source freshness and
persisted agent/routine context. Business-ledger status lives in the private HQ handoff
(`stackon-hq/NEXT-STEPS.md`).

## Start here

### December 20 compatible-client release work

**Released/accepted:** v0.3.7 from `2172f78fba` published at 09:19:25 UTC, workflow
`50604980731` passed all builds. Public manifests/feeds verified; downloaded Windows binary
passed synthetic Plan lifecycle checks. Post-release Linux/macOS smoke `50606805096` passed.
Owner marked client testing tested and complete. Mobile is deferred until after live launch
pending DigitalOcean and GitHub Actions minutes. The candidate evidence below is historical;
see the current banner and HQ for completed operations setup, billing/sales activation and publication.

Owner closed live Stripe task 1 and authorized task 2. Candidate **0.3.7/latest** removes the
development-only `stackon_plan` gate while preserving authenticated subscription/disabled checks.
Focused client tests, full lint/typecheck, changed-GUI lint, generated clients and targeted Rust
compilation pass. Compiled Windows baseline CLI passed synthetic local device sign-in and
active/suspended/recovered/ended/disabled lifecycle, model availability and two generation calls.
Windows desktop build/package succeeds with bundled CLI 0.3.7. Desktop visual acceptance and
hosted paid-client acceptance remain open; no owner service replacement. See
`docs/plan-client-readiness.md` for exact evidence and remaining cross-platform publication work.
Mobile's 65-test/Simulator build remains valid; upload waits for US-only availability confirmation.
Google email, billing/sales flags and the unpublished paid-site draft are unchanged.

### Local payment-recovery work — December 19, 2026

`plan-payment-recovery` branches from `stackon-plan@8bc5cc714b`, now merged with published main `6ffecb3d62`;
client changes are not released or pushed.
Suspended usage summaries stay visible with retained balances and Manage plan, but only `active` enables
paid models. Desktop/TUI grace promises are removed; gateway `403 no_plan` refreshes availability.
Protocol/TypeScript/Rust artifacts were regenerated (including previously stale pairing/model-cleared artifacts).
27 targeted core/provider, desktop, TUI and server tests passed; full check 40/40 and changed-file lint passed.
Rust artifacts were generated with a temporary Windows path adapter. Targeted Windows MSVC compilation now passes:
from `packages/cli-rs`, `bun run cargo check --locked -p opencode-api-types -p opencode-api -p opencode-plugin`
and `bun run cargo check --locked -p opencode-local`, using pinned Rust/Cargo 1.99.1.
Logs: approved temp directory `rust-plan-check-{toolchains,targeted,local}.log`; no generated-code errors.
Coordinate with Console and mobile `plan-payment-recovery`. The owner authorized early retirement of the
obsolete grace fixture; cleanup is verified and there is no December 20 wait. Actual Stripe sandbox events
have validated immediate suspension and invoice-specific recovery against isolated SQL. See
`stackon-hq/docs/plan-sandbox-results.md` for coverage, limitations and the remaining deployed integration checks.
Console's seven recovery/consent/retention/refund/archive/notice migrations were owner-authorized and applied
to shared Stackon Supabase at 2026-12-20 05:28 UTC; all 19 entries and permissions verified.
Console `559f2b1` is deployed with billing disabled (production
`dpl_FTGRrkfwu34bpnayqe6qwccHAARz`); public policy downloads, authenticated free-account/device flow,
disabled paid APIs and account deletion passed live checks at 05:36 UTC. Client code remains unreleased.
Separate sandbox preview later verified owner-assisted initial Checkout, genuine signed webhooks,
retained-credit suspension, exact-invoice recovery/duplicate safety, pending→succeeded refund and
overdue cancellation. A real billed-account deletion permission bug was fixed by the owner-approved
twentieth shared migration at 06:13 UTC; deployed deletion and retained evidence passed, and all
scoped preview/test resources were cleaned. Card-only ordering and failed-refund coverage remain open.
These checks do not certify unreleased clients.

**December 20 readiness follow-up:** 31 fresh targeted agent tests and nine actual Console-summary
interop cases passed; local readiness commit `4aca74076f`, with no source fix. Agent remains unpushed.
Owner approved pushing only mobile `plan-payment-recovery@fcabd85` for one build-only CI attempt:
run `50591219970` passed 65 tests and the unsigned iOS Simulator build (Xcode 26.6/Swift 6.3.3).
Mobile results are committed locally at `148148c`; real-iPhone tests and public release remain pending.
Real Anthropic calls through localhost Console production routes passed all three models, streaming
and nonstreaming, integer accounting and suspended/ended denials. This used isolated SQL, not the
deployed gateway or a released client. See each repo's `docs/plan-client-readiness.md` and HQ handoff.
The owner subsequently approved Console's two notice/support migrations and disabled rollout.
Console `main@cdc3e1f` is deployed (`dpl_GeZR9eXPxv2AGzAGycxhLCARLzwS`); all 22 shared migrations match.
The 06:42 UTC production smoke passed and its account/device were cleaned. Paid usage, sales and notices
remain off. Resend setup was deliberately deferred. No agent/client or paid-site release was authorized.

**Latest published change:** `6ffecb3d62` publishes the approved one-year Plan retention and no automatic
abandoned-Checkout expiry, with immutable `2026-12-19-r1` and `2026-12-19-r2` policy archives.
Deployment `dpl_97cm6j73WsoiukExcK71xsLMZ3dc`; 12 live routes, generator reproducibility and 40/40 checks passed.
Existing-user notices remain unsent. The Console release above is also deployed; paid billing remains disabled.

**Earlier published change:** `08555864c3` links **ANOMALIZING LLC** in all 57 site footers to
`https://anomaliz.ing` in the same tab. Owner confirmed it works. Final deployment:
`dpl_HoLWn9Lbpw5uYrAgX7sK6ZRJpa2B`; live homepage/Docs/Models link checks and `bun run check` passed.
December 19 policies and the wider docs layout are also published; see `site/README.md` and the HQ handoff.
Mercury and Stripe production onboarding are approved/setup. Owner confirmed Supabase subscription purchased,
8 GB database storage and Micro compute. Dashboard screenshot confirms physical backups, latest
2026-12-20 05:10:32 UTC. Owner accepted/closed backup readiness and waived the restore rehearsal (not performed).
Start next session with the HQ launch gates. Paid Pricing/homepage drafts are refreshed locally at
`plan-legal@2992220bf8`, with published policy files preserved; they remain unpublished.

**Docs, Download, Pricing and Mobile are redesigned and live (owner approved each, 2026-12-18; `95ac0a0017`).**
Each has its own stylesheet and, where needed, script (`docs.*`, `download.*`, `pricing.css`, `mobile.*`): see
`site/README.md`. Docs has full-text Search Docs (`site/docs/search-index.json`, written by `build-docs.mjs`).
The homepage is **done**, including the LLC footer link: preserve the approved design until the mobile app's
publication, when its homepage feature should include a **Remotion video** and the Mobile page's illustrated phone
should give way to real screenshots. `plan-legal` retains unpublished paid Pricing/homepage drafts; do not merge it wholesale.
Firefox and Playwright's WebKit were checked on 2026-12-18; a real Mac Safari has not been.

Website work lives in `site/`, not the Builder's `stackon-site-work` worktree. Start from the published `main`
for this site work and keep unfinished changes branched because the twice-daily Models job deploys all of `site/`
on `main`. Read `site/README.md` for generation and publishing. Docs use `site/tools/build-docs.mjs`,
Download/Pricing/Mobile use `site/tools/make-pages.mjs`; shared styles are in `site/styles.css` and `site/docs.css`.
Watch for shared-style regressions on the approved homepage.

Published and verified: `db68ba22fa` centered site and homepage redesign; `aa6ed09ff7` corrected favicon and Apple
touch icon; `b0df4080a5` animated setup circuit with sequential pulses and reduced-motion support.
54 pages checked at 320–2560px, internal links passed, homepage interactions verified. Full `bun run check`
passed (existing warnings); Safari/Firefox still need a check.

**The main pick-up point for all work is `stackon-hq/NEXT-STEPS.md`** (private repo `hunterrholderfield/stackon-hq`,
local `C:\Users\hunte\Desktop\stackon-harness\stackon-hq`). It lists what is waiting on the owner, Claude's next
tasks in order, and every branch that exists only on this PC. This file keeps the history and the routines for this
repo (upstream sync, release, site, Console).

At the end of the 2026-12-13 session: `main` here, in `stackon-console` and in `stackon-mobile` is clean and matches
GitHub. Work in progress sits on branches listed in the HQ file (some are local only on purpose).

Ongoing upkeep in this repo: sync upstream when it moves (see Routine: sync with upstream OpenCode) and run
`stackon-smoke` after any release. **Upstream replaced its desktop app on 2026-12-13** (see "Upstream: the Rune
desktop app" below): syncing past `e63e5a4b3f` needs the owner's decision first.

- **Live:** Stackon **v0.3.2** (CLI + desktop on Windows, macOS, Linux), stackon.ai, and **Stackon Console** at
  stackon.ai/console (sign-in, encrypted provider keys, `stackon login` device sign-in, key sync, devices, rate limits,
  Terms and Privacy). All verified end to end on 2026-12-06.
- **Stackon Mobile: feature-complete for personal use (2026-12-10).** Code: private repo
  `hunterrholderfield/stackon-mobile` (local `C:\Users\hunte\Desktop\stackon-harness\stackon-mobile`); **its README's
  "Pick up here" is where to start** (state, open items, how builds run). On the owner's iPhone via TestFlight
  **build 12**, verified end to end: v1, milestone 3, push notifications (relay in Console), one computer with several
  addresses, v2 (Console sign-in, computer list, heartbeat in Stackon 0.3.3), v2.1 (pairing through Console with
  approval in the desktop app, 0.3.4), Server default model (0.3.5), sessions following the phone between networks.
  Designs: `docs/stackon-mobile-design.md`, `stackon-mobile-v2-design.md`, `stackon-mobile-v2.1-design.md`,
  `stackon-default-model-design.md`, `stackon-apple-sign-in-design.md`. Open: Xcode 27 before April 2027 (the
  `xcode-27` runner is wired in; waiting for the GitHub Actions monthly allowance, used up 2026-12-10, to reset).
  App Store release work is under way: Sign in with Apple and account deletion are live on Console (the phone side
  waits for a build), the App Review server moves to DigitalOcean (Hetzner denied the account on 2026-12-11; the
  app has not been submitted yet), and the
  privacy/terms/legal/support pages for the phone are live (deployed 2026-12-10). The step-by-step resume point is "Pick up
  here" in the stackon-mobile README. Supabase plan: staying on Free for now (decided 2026-12-10; see below). When the macos-26 runner pool has no capacity, run the mobile workflows by hand
  with `macos-26-intel`.
- **Upstream:** merged up to `e63e5a4b3f` (2026-12-13, OpenCode v2.5.1 plus fixes) on 2026-12-15, the last upstream
  commit with the Electron desktop app. Released as **Stackon v0.3.6** (2026-12-16 UTC, run 49702632210);
  `stackon-smoke` run 49706666864 passed on all four runners, and Big Pickle replied in each real session.
- **Site:** stackon.ai/models (Models, Data "coming soon", Subscriptions) is live since 2026-12-16 UTC (`4e8fefc98d`,
  deployed with the owner's go-ahead). Generated by `site/tools/make-models.mjs`: the lab stack, the "From free to
  frontier" price line and the sortable model table, from a models.dev snapshot. The nav's Models link goes there.
- **Models page refresh (since 2026-12-16 UTC):** `.github/workflows/stackon-models.yml` re-runs `make-models.mjs` at
  8 AM and 5 PM Central (started by a Vercel Cron in the Console, `/console/api/cron/models-refresh`; the workflow's
  own GitHub schedules ran hours late and were removed on 2026-12-17 after both cron hits came on time), commits real price or
  model changes to `main`, and deploys `site/` to stackon.ai, so the page's "Prices checked" time (shown in the
  visitor's time zone) stays current. **It deploys everything in `site/` on `main`**: unfinished site work goes on a
  branch. Needs the repo secret `VERCEL_TOKEN` (the owner's Vercel token "stackon-models", created 2026-12-15 with a
  1-year expiry: **renew it before mid-December 2027**, then `gh secret set VERCEL_TOKEN`) and the repo variables
  `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`. Run it by hand from Actions → stackon-models; runs 49713759393 and
  49713967723 deployed fine.
- **Owner-only, still open:**
  - Lawyer review of `/terms` and `/privacy` (to-do item 1).
  - Supabase plan: the `Stackon` project (`axndxezhjkvmzmwhplcc`) needs the Pro plan for production; the free plan
    pauses after about a week without activity and has no backups, which would take Console sign-in and key sync
    offline. **Decided 2026-12-10: stay on Free for now.** The owner's PC is on daily and its heartbeat and key sync
    query the database every 15 minutes (usually enough, not guaranteed). Watch for Supabase's pause-warning email;
    move to Pro once other people rely on Console.
  - GitHub Actions: the monthly allowance ran out on 2026-12-10 (the mobile repo's macOS builds count 10x). Jobs
    then fail with "The job was not acquired by Runner". Wait for the reset or set a spending budget.
  - Try a real remote project from the Windows desktop app (SSH host or WSL). The install scripts are verified on
    Linux and macOS runners; the end-to-end connection from Windows hasn't been tried.
- **After any release:** run the `stackon-smoke` workflow (see Routine: release).

## Stackon HQ (added 2026-12-10)

A local-only dashboard and agent team for growth and money lives in its own private repo,
`hunterrholderfield/stackon-hq` (local `C:\Users\hunte\Desktop\stackon-harness\stackon-hq`). Start it with
`powershell -ExecutionPolicy Bypass -File scripts\start-all.ps1`, then open http://127.0.0.1:3300. Its
`docs/OPERATING_GUIDE.md` covers daily use; `docs/PLAN.md` holds the decisions and what is parked for a later
session. **Its own `NEXT-STEPS.md` is the pick-up point for HQ work**, including the exact steps to connect
Console and site numbers.

- **Console stats: live (2026-12-11).** The counts-only owner stats endpoint and its migration are on
  `stackon-console` `main`, applied and deployed; the HQ panel reads it.
- **Site analytics: live (2026-12-11).** Cloudflare Web Analytics loads from `site/main.js` (`CF_BEACON_TOKEN`);
  the privacy page is effective December 11, 2026. `site/tools/make-pages.mjs` is up to date with the committed
  pages again, so it is safe to run on `main`.

## Where things stand

- **Code:** `main` on `hunterrholderfield/Stackon` is OpenCode (`upstream` remote, anomalyco/opencode) merged up to
  2026-12-06, rebranded by `script/rebrand-stackon.mjs` (which skips Stackon's own `NEXT-STEPS.md`, `docs/` and
  `site/`). CI (`stackon-check`) passes.
- **Release:** **v0.3.4** (2026-12-10) is the latest: Stackon Mobile v2.1, pairing through Stackon Console with
  approval in the desktop app (`packages/server/src/pairing-requests.ts`, `gui-plugins/src/pairing`), and the What's
  new dialog's heading. Before it, **v0.3.3** (2026-12-10): the Stackon Console heartbeat for Stackon Mobile v2
  (`packages/core/src/stackon-console.ts`), smoke-tested on all four platforms (run 48437476686, the free model replied
  everywhere), with a What's new entry in `site/changelog.json`. Before it, **v0.3.2** (2026-12-06): 12 CLI archives, unsigned desktop installers
  (macOS dmg/zip arm64 and x64, Windows x64 exe, Linux x64 AppImage/deb/rpm), update feeds and `SHA256SUMS`. Built by
  `.github/workflows/stackon-release.yml` (cli, then desktop x4, then publish). v0.3.0 added Stackon Console sign-in;
  v0.3.1 fixes OpenCode Zen's free models (the default, Big Pickle), which rejected Stackon's 0.x version: the
  User-Agent now reports the upstream OpenCode version (`packages/core/src/stackon-upstream.ts`, generated by the
  rebrand script) plus `stackon/<version>`. v0.3.2 sends the app's Help menu, feedback, About, docs, crash-report,
  notification-icon and What's-new links to Stackon instead of OpenCode, and makes SSH and WSL remote projects install
  Stackon (stackon.ai/install, `~/.stackon/bin/stackon`, release archives in `~/.stackon/desktop-ssh/<version>`)
  instead of OpenCode. Both are applied by `script/rebrand-stackon.mjs`.
- **Verified on every platform (2026-12-06):** `stackon-smoke` run 47723432963 passed v0.3.2 on Ubuntu x64 and ARM64
  and macOS Apple silicon and Intel: install script, version, Console sign-in, a real session with Big Pickle, the SSH
  and WSL remote install scripts, and the desktop installers (.deb, AppImage, .rpm metadata, both .dmg) launching and
  rendering. Windows was confirmed by the owner.
- **Kept as OpenCode on purpose:** OpenCode's hosted services (Console, Go, Zen links), schema `$id` URLs, the MCP OAuth
  client document (`opencode.ai/oauth/opencode/client.json`), models.dev, provider attribution headers, internal
  names (`@opencode/*`, `OPENCODE_*`, `~/.local/state/opencode`), and the About page's credits and Anomaly notices.
- **`stackon.ai/changelog.json`** feeds the app's What's new dialog after an update. It's `[]`, so nothing shows; add
  entries (`[{ "tag": "v0.3.3", "highlights": [{ "source": "desktop", "title": "...", "description": "..." }] }]`)
  to announce a release.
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
- Terms and Privacy: operator **ANOMALIZING LLC, a Missouri limited liability company** (since 2026-12-18; the
  footer on every page reads "© <year> ANOMALIZING LLC"), **Missouri** law, contact **privacy@stackon.ai** (Cloudflare Email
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

Done: Vercel Pro (owner, 2026-12-06); macOS and Linux installer smoke tests (see above).

1. **Have a lawyer review** `/terms` and `/privacy` (`site/tools/make-pages.mjs`; change `effective` when the text
   changes).
2. **Build Stackon Mobile** (Swift): signs in to Console and pairs with a user's own server through `stackon pair`.
   Needs the Apple Developer membership for TestFlight and the App Store.
3. **More desktop targets (optional):** Windows arm64 and Linux arm64 rows in the `desktop` job (then add them to
   `stackon-smoke`).
4. **Known issues (Windows dev machine, all predate the fork's changes):**
   - Under full-suite load, 14 CLI tests time out at 5s (`packages/cli`); they pass alone.
   - 17 core tests fail on Windows (`packages/core`, after the 2026-12-15 merge): `location-filesystem`,
     `machine-path`, `persistent-pty-daemon`, `session-create`, `shell-retention`, `vcs`, `artifact` (1 each),
     `project-icon` (3), `env-secret` (2), `config/command-subagent` (4) and `config/reload` (1). Mostly symlinks,
     which Windows restricts. All 17 fail identically on plain upstream `e63e5a4b3f`, so treat only *new* failures as
     regressions after a sync: run the failing files on a plain upstream worktree to compare.

## Routine: sync with upstream OpenCode

    git fetch upstream && git checkout -b upstream-sync main && git merge upstream/dev
    node script/rebrand-stackon.mjs          # idempotent; re-applies branding
    bun site/tools/build-docs.mjs            # refresh docs from upstream
    # tests: cd packages/app && bun run test:unit (and other changed packages); bun run lint:changed
    git checkout main && git merge --ff-only upstream-sync && git push origin main

Keep OpenCode's hosted services named "OpenCode" (Zen, Go, Console, its free models "OpenCode Free", the OpenCode team
and account). The rebrand script and the docs generator already have exceptions for them. The script only renames
one way: when an exception is added, put the already-renamed lines back by hand.

**Large syncs: merge the rebranded trees (used 2026-12-15).** A plain `git merge upstream/dev` conflicts on almost every
file the rebrand touched. Instead, rebrand both sides and merge those with an explicit base, so only Stackon's own
changes can conflict (2026-12-15: 8 files instead of hundreds):

    # T = upstream target, B = git merge-base main T; two scratch worktrees, at B and at T
    # in each: copy script/rebrand-stackon.mjs, script/stackon-brand/ and site/assets/mark.svg from main,
    #   run the script, commit: B' and T'
    git merge-tree --write-tree --merge-base=B' main T'        # prints the tree and the conflicted files
    git checkout -b upstream-sync main && git merge --no-commit --no-ff -s ours T
    git read-tree -u --reset <tree>                             # conflicts arrive with markers; resolve them
    node script/rebrand-stackon.mjs                             # must now change nothing

Run the script on T first with a copy whose `edit` logs instead of throwing, to list every edit upstream broke. Generated
files (`packages/client` `bun run generate`; its cli-rs step fails on Windows) are regenerated after `bun install`.

### Upstream: the Rune desktop app (on hold until Rune ships in an OpenCode release)

Owner, 2026-12-16: no decision until Rune is in an OpenCode release; stay synced up to `e63e5a4b3f` until then.
Check OpenCode's releases when syncing.


On 2026-12-13 upstream deleted the Electron/SolidJS desktop app (`packages/app`, `gui-plugins`, `session-ui`,
`patchmark`, `lab`: `3dfd0fbe39`, `29e0256eb0`) and imported "Rune", a Rust desktop app
(`packages/desktop/apps/desktop`, `packages/desktop/crates`), whose `opencode serve` also serves a web build. OpenCode's
last release before it, v2.5.1, still shipped Electron. Every Stackon desktop feature lives in the deleted packages:
the rebrand, the pairing approval for Stackon Mobile, What's new and the update feed, the Electron installers in
`stackon-release.yml`, and on `stackon-plan` the usage meter and the plan's model pickers. The owner chose
(2026-12-15) to sync only up to `e63e5a4b3f`, the last commit before the removal, and decide about Rune later. Merging
anything past it brings the deletion. Options then: move Stackon's desktop to Rune (a port to Rust of all of the above,
many sessions), or keep Electron and take only server/core/CLI/TUI changes (more divergence each sync; upstream also
changed server pairing for Rune Web, `GET /auth/connect/:code`).

Stackon-only changes in session core to carry through each sync (resolve conflicts in their favour; drop them if
upstream adds its own way to do the same):

- Clearing a session's chosen model (`docs/stackon-default-model-design.md`): durable event `session.model.cleared`
  (schema `session-event.ts`, projector, `Session.clearModel`), transcript entry `model-cleared` (schema
  `session-message.ts`, message updater, `to-llm-message.ts`, search index, `SessionStore.lastModel` stopping at it),
  the route `DELETE /api/experimental/session/{id}/model` (`client.experimental.session.model.clear`), and its display
  in the TUI, the timeline (`session-ui`) and `client/src/solid/data.ts`.
- Stackon Plan, the paid subscription's app side (design: `stackon-hq` `docs/paid-plan-design.md`, "API contract
  v1"), behind flag `stackon_plan` (on in local and dev builds, off in releases until `OPENCODE_FLAGS=stackon_plan`
  or `experimental.stackon_plan: true`): `packages/core/src/plugin/provider/stackon-plan.ts` (the "Stackon" provider
  `stackon-plan` with Thinking: Medium and High and the hidden `stackon-small` for titles, plan checks against
  `/api/plan/usage`, error copy), started from `stackon.ts`; the flag in `packages/schema/src/config/flag.ts` and its
  generated lines (`protocol/openapi.json`, `client/src/promise/generated/types.ts`, and in `cli-rs`: `flags.rs`,
  `api-types/src/types.rs`, `opencode-plugin.d.ts`); test `packages/core/test/plugin/provider-stackon-plan.test.ts`.
  New-session default in the TUI and the desktop app: `stackonPlanModel` (`packages/client/src/solid/stackon-plan.ts`,
  exported from `@opencode/client/solid`) picks Thinking: Medium after the configured and recent models and before the
  first listed model, called from `tui/src/context/local.tsx` (`fallbackModel`), `app/src/providers/models/selection.tsx`
  (`fallback`) and `app/src/composer/selection.ts` (`key`). It reads the server's flag, so `stackon_plan` is in
  `ConfigFlag.ui` (which `server/test/flag.test.ts` expects); tests in `tui/test/context/local-selection.test.tsx` and
  `app/test-browser/fixtures/model-selection.ts`.
  It relies on upstream's `experimental.model.resolve` session hook and `ModelResolver` giving an OAuth token to
  `@opencode/ai/providers/anthropic` as `authToken` (a bearer token); recheck both after a sync.
- Stackon Plan usage meter (2026-12-14): `GET /api/experimental/usage/plan` (`experimental.usage.plan`, next to
  upstream's `usage.limits` in `protocol/src/groups/usage.ts` and `server/src/handlers/usage.ts`) answers
  `StackonPlanUsage.Info` (`schema/src/stackon-plan-usage.ts`) or null. The reader is the Location service
  `core/src/stackon-plan-usage.ts` (registered in `core/src/instance.ts`): null without asking Console while
  `stackon_plan` is off, signed out, or without an active plan. The plan provider reads Console through the same
  `StackonPlanUsage.read`. Clients: `data.location.usage.plan` in `client/src/solid/data.ts` (refreshed with the
  usage limits; a 404 from an older server is null), the "Stackon plan" section at the top of Settings > Providers
  (`app/src/settings/providers/stackon-plan.tsx`, view model `stackon-plan-usage.ts`, English strings
  `settings.providers.plan.*`), and a plan view in the TUI's `/usage` (`tui/src/component/usage.tsx`,
  `tui/src/util/stackon-plan-usage.ts`). Generated: `protocol/openapi.json`, the `client` promise and effect
  clients, `namespaceTypes("StackonPlanUsage", ...)` in `client/script/generate.ts`, and `["limits", "plan"]` in
  `client/test/promise.test.ts`; `cli-rs` was not regenerated (see below). Tests:
  `core/test/stackon-plan-usage.test.ts`, `server/test/usage-plan.test.ts`,
  `app/src/settings/providers/stackon-plan-usage.test.ts`, `tui/test/util/stackon-plan-usage.test.ts`. The Console
  sign-in is named plain "Stackon Console" again: the credits it used to carry in its name (and so in toasts) are
  the meter's job, and the plan check no longer reloads integrations.
  Since 2026-12-14 the meter also drives the plan provider: `StackonPlanUsage.Service.reads` publishes whether each
  Console read found an active plan, and the provider (`StackonPlan.make`, given the service by `stackon.ts`) checks at
  once when a read disagrees with it, instead of waiting for its 15-minute check. For that, `StackonPlanUsage.node` is
  in the built-in plugins' node list in `core/src/plugin/internal.ts` (an upstream file: keep the line through syncs)
  and in `core/test/plugin/fixture.ts`. The model pickers read the meter when they open (`refreshStackonPlanOnMount`
  in `app/src/usage/model.tsx`, called by `createModelUsage` and by the free-models picker `providers/models/unpaid.tsx`;
  `DialogModel` in `tui/src/component/dialog-model.tsx`). Test: "offers the plan as soon as the usage meter reads that
  it started" in `provider-stackon-plan.test.ts`. Usage on the meter rounds to the nearest credit, with less than half
  a credit written "Less than 1".
- Claude instructions for Stackon Plan models: `AnthropicPlugin` in `packages/core/src/plugin/optimize.ts` also
  appends the Claude prompt for models of the `stackon-plan` provider and models whose `family` starts with
  `claude`, not only IDs containing "claude" (test: `packages/core/test/plugin/optimize.test.ts`, "appends the
  Anthropic prompt for Stackon Plan models and Claude-family models").

## Routine: release

Run Actions â†’ **stackon-release** â†’ Run workflow with a new version (e.g. `0.3.1`) after `stackon-check` passes on
`main`. It takes about 30 minutes. If a desktop job fails, nothing is published; fix the problem and re-run with the
same version.

Then run Actions â†’ **stackon-smoke** with the same version (about 10 minutes). It doesn't start on its own, because
releases published with `GITHUB_TOKEN` can't trigger workflows. Its "real session" step is a soft check, so read its
line in the job summary or log: a green tick alone doesn't prove the free model replied. Screenshots of the desktop
app on each OS are in the run's artifacts.

## Routine: site

Edit `site/index.html` (shared header, nav, footer) or `site/tools/make-pages.mjs` (page content). Then:

    node site/tools/make-pages.mjs && node site/tools/make-models.mjs && bun site/tools/build-docs.mjs
    cd site && vercel deploy --prod

`make-models.mjs` also refreshes the `/models` price snapshot from models.dev, so re-run it now and then.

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
- `packages/cli-rs` `bun run generate` fails on Windows (its generators build paths with `URL.pathname`, giving
  `/C:/...`). Its generated files also lag behind Stackon's own API additions (`model-cleared`, Console pairing), so
  a full regeneration there brings unrelated changes; take only the hunks for what you changed.
