# Stackon Plan client readiness

## Published release and owner acceptance

**v0.3.7 published December 20, 2026 at 09:19:25 UTC** from
`2172f78fba4cadc6d96e5efa9b04d999906199a3`, release run **50604980731**.
All CLI and macOS arm64/x64, Windows x64 and Linux x64 desktop builds passed.
CLI manifest and Windows/Linux update feeds return 0.3.7.
Downloaded published Windows baseline archive matched `SHA256SUMS`; its isolated synthetic
Plan lifecycle and two generation checks passed (approved-temp
`plan-packaged-ec84c948-2e8c-467e-a1ab-1f99696856c3/evidence.json`).
Post-release run **50606805096 passed** all four Linux/macOS installer/launch jobs.

Owner subsequently marked client testing **tested and complete**. This is owner-confirmed
acceptance, separate from the agent's synthetic gateway and earlier hosted sandbox evidence.
Mobile is deferred until after live launch pending DigitalOcean and GitHub Actions minutes.
Production billing/sales remain disabled until their separate activation step.

## December 20 release-candidate update

Owner closed launch task 1 and authorized task 2 (compatible clients). This update supersedes
the historical preparation-only state below. Candidate version: **0.3.7**, channel **latest**.

- Graduated `stackon_plan`: removed its registry/UI entry and provider, meter and default-model gates.
  Console authentication, active subscription and server-side Plan enablement remain authoritative.
  Configured/recent models retain priority; Medium is chosen only when the server offers it.
- Updated existing core/provider, server-flag, app model-selection and TUI selection coverage.
  Focused core (16), app (6), server (8) and TUI selection/usage suites passed.
- `bun run check`, `bun run lint:changed origin/main`, rebrand (zero replacements) and
  `git diff --check` passed. OpenAPI, TypeScript and Rust clients regenerated. Windows generators
  used the existing temporary URL-path adapter; the normal Rust wrapper fails on Windows paths.
- Targeted Rust `cargo check --locked` passed for `opencode-api-types`, `opencode-api`,
  `opencode-plugin` and `opencode-local`.
- Latest-channel Windows x64 and baseline CLI builds succeeded. The **compiled baseline executable**
  completed local synthetic device authorization, no-plan → active → suspended → recovered →
  ended → disabled transitions, retained suspended balances and model withdrawal/reappearance.
  Active states offered Medium/High, excluded Background from the public picker, and completed two
  synthetic gateway generations. No experimental flag override and no real provider spend.
- The first smoke attempts exposed harness errors (stream draining, expecting hidden models in the
  public list, then using a different Location from the stateless generation route). Correcting the
  harness produced the passing run; no application workaround was added.
- Passing evidence:
  `%LOCALAPPDATA%\Temp\opencode\plan-packaged-91e182ac-0961-425d-b6b4-824038b6bf69\evidence.json`.
  Runner: `plan-release-smoke.mjs` in the same approved temp root. All its processes were stopped.
- Production-channel Windows desktop **build and unpacked package succeeded**, bundling CLI 0.3.7:
  `dist/desktop/app/Stackon.exe`. Logs: approved-temp `plan-release-{check,build,desktop-build,desktop-pack}.log`.
  The desktop executable has not been launched or visually accepted; GUI-control tools are unavailable
  in this session. The owner's running app/service was not replaced.
- Historical hosted real-Anthropic evidence is separate: see HQ `docs/plan-sandbox-results.md`.
  This candidate smoke used only a localhost synthetic gateway, not a hosted paid account.
- Production billing/sales remain disabled. Google email/DNS and the paid-site draft are untouched.

Cross-platform publication and owner acceptance are recorded above. Mobile resumption will require
US-only availability and device acceptance; it is held until after launch.

## Historical preparation record

Checked December 20, 2026, before task 2 authorization. No release occurred in that preparation pass.

## Source and integration state

- Checked agent implementation: `plan-payment-recovery@07d41abf15a4e1771fb571dcd638af14ab42923e`.
  All changes since `e242154b50` are in `NEXT-STEPS.md`; implementation is unchanged.
- Read-only fetch confirmed local `main` and `origin/main` both at
  `6ffecb3d62f7171ab2de35cc51adeb9b83796d27`. Both are ancestors of the feature head:
  zero remote-only commits, 25 feature-only commits before this readiness document.
- There are no new `origin/main` changes to reconcile and no feature-versus-main changes in `site/`.
  `plan-payment-recovery` does not exist on origin. The Builder's detached `stackon-site-work` was untouched.
- Console summary source checked at `bae04aa80e7ae5798fd68ac640105974eef3e541`;
  `src/lib/plan/summary.ts` was clean, blob `b4fa88504658144bc43fdce2cfd789c59999d70a`.
- Mobile implementation remains `43293e37af0deb9e2382ed19de6c5d73854334d0`;
  see its `docs/plan-client-readiness.md`.

## Fresh checks

Windows, Bun `1.4.4 (38afee6c8)`. All commands exited successfully:

| Working directory | Command | Result |
| --- | --- | --- |
| `packages/core` | `bun run script/test.ts test/stackon-plan-usage.test.ts test/plugin/provider-stackon-plan.test.ts` | 16 passed |
| `packages/app` | `bun test --conditions=browser --preload ../ui/test/solid-jsx.ts --preload ./happydom.ts ./src/settings/providers/stackon-plan-usage.test.ts` | 5 passed |
| `packages/tui` | `bun test --timeout 30000 test/util/stackon-plan-usage.test.ts test/usage-limits.test.tsx` | 7 passed |
| `packages/server` | `bun test test/usage-plan.test.ts` | 3 passed |

**31 tests passed, zero failures.** They exercise device-bearer requests, active model availability,
suspension with retained credit balances and model withdrawal, recovery, ended/disabled/signed-out handling,
non-retryable unpaid-plan refusals, Manage plan URLs, desktop meter calculations, TUI rendering and the
experimental usage endpoint.

A separate in-process interoperability check imported Console's actual `usageResponse` and agent
`StackonPlanUsage.Wire`/`info`, then decoded all **nine Base/Plus/Pro × active/suspended/ended** cases.
Names, fractional credits, billing-period usage, timestamps and `https://stackon.ai/console/plan`
survived the mapping; ended summaries produced no agent meter. This used fixture database rows and
the actual mapper, not live paid accounts. It does not execute Swift.

Historical evidence, **not rerun here**: 40/40 full `bun run check` tasks, changed-file lint, OpenAPI
freshness, and Rust/Cargo 1.99.1 Windows MSVC checks for `opencode-api-types`, `opencode-api`,
`opencode-plugin` and `opencode-local`. See `NEXT-STEPS.md` and approved-temp
`rust-plan-check-{toolchains,targeted,local}.log`. With no implementation changes or unresolved test
failures, those full checks and Rust compilation were not repeated.

No source fix was indicated by this review. No new UI screenshot or packaged desktop build was performed.
All test commands exited; fixture servers/renderers were disposed. No persistent service was started.
The app's existing service remained listening on port **28894**, PID 4724 at the final read-only check.

## Contract and shared-service evidence

- Console exposes `active | suspended | ended`. Only active offers Plan models. Suspension keeps the
  meter, usage and Manage plan link without permitting credit spending; the gateway remains authoritative
   for cached model requests. The former `stackon_plan` release gate was removed in the update above.
- `thisMonth`/`usedThisMonth` are legacy wire names for the **billing period**, not the calendar month.
  Keep the approved **Stackon Plan / Base / Plus / Pro** names and existing client design.
- Manage plan opens Console's `/console/plan`. Renewal assent, initial subscription/price-change consent,
  acknowledgment download, invoice payment and cancellation live on that authenticated web page.
  Clients neither collect assent nor treat a card update as proof of payment.
- Previously deployed sandbox evidence in `stackon-hq/docs/plan-sandbox-results.md` covers initial assent,
  genuine paid activation, suspended retained balances, exact-invoice recovery, duplicate-event safety,
  a separate duplicate-subscription refund and termination. Those are historical server/HTTP results,
  not fresh desktop or phone acceptance.
- The billed-account HTTP 500 was a database trigger privilege bug. Applied Console migration
  `20261220070000_plan_account_delete_privileges.sql` fixed it; deployed account deletion returned 204
  and admin lookup 404 while retention clocks survived. No client request/response change is needed.
  Do not duplicate the migration or treat duplicate webhook replay as duplicate account-delete coverage.
- Production billing remains disabled. Card-only/active-before-paid deployed ordering and failed-refund
  lifecycle gaps remain governed by the HQ launch checklist.

## Release/integration checklist

- [x] Current `origin/main` is already included; a **local-only** fast-forward is possible.
- [x] Current targeted client checks and actual Console-to-agent mapping pass.
- [ ] Obtain owner approval for client integration/publication; preserve local feature branches until then.
- [ ] When integration is authorized, re-fetch and verify ancestry and a clean tree:

  ```powershell
  git fetch origin main
  git status --short
  git merge-base --is-ancestor origin/main plan-payment-recovery
  git switch main
  git merge --ff-only plan-payment-recovery
  ```

  These are local integration commands, not publishing commands, and were **not run** here.
  If ancestry fails, stop and review the new commits. Record the final readiness-document commit as the
  integration head; the implementation head above deliberately predates documentation.
- [ ] Before a release candidate, verify the intended `stackon_plan` flag setting and complete an isolated
  packaged-client smoke against the approved Console environment: active → suspended → recovered → ended,
  retained versus spendable credits, management/renewal consent navigation, and free account management.
  Never start an implicit managed dev client against the owner's installed server.
- [ ] Obtain a macOS/CI build and phone acceptance for mobile separately; TypeScript checks cannot certify it.
- [ ] Keep desktop release and site publication separately authorized. `stackon-release.yml` publishes
  installers/update feeds; `stackon-models.yml` deploys all of `site/` on remote main. Neither was invoked.

Read-only GitHub observation: `stackon-check` run **50578581657** succeeded on published
`6ffecb3d62` at `2026-12-20T04:01:37Z`. It did not build this local feature head and does not establish
available private-repository macOS minutes. No CI workflow was dispatched in this readiness pass.
