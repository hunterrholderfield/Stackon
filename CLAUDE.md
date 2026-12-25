# Stackon (desktop, CLI and site)

This repository is Stackon's fork of an upstream project. `AGENTS.md` is the upstream guide and
is imported below for its code style, testing and architecture rules. Where it disagrees with
this file, this file wins.

@AGENTS.md

## What is different in this fork

- **The default branch is `main`.** There is no `dev` branch. Base work on `origin/main`, diff
  against `origin/main` and target pull requests at `main`. Ignore the upstream guide's `dev`
  instructions.
- **This repository is public.** Never commit secrets, `.env` files, anything from the private
  repositories (`stackon-hq`, `stackon-console`, `stackon-mobile`), business or cost records, or
  home-network details. Legal drafts stay outside the repository.
- **Work on a branch and open a pull request.** `main` requires one (ruleset "protect main");
  only the owner and the `stackon-models` deploy key can push to it directly. Do not push to
  `main` unless the owner asks for it in that session.
- **`site/` on `main` goes live by itself.** The `stackon-models` workflow runs twice a day and
  deploys everything under `site/` on `main` to stackon.ai. Unfinished site work stays on a
  branch.
- **Do not release or deploy unless asked.** `stackon-release`, `stackon-smoke` and
  `stackon-models` are started by hand (`gh workflow run ...`) and only on the owner's request.
  Do not push tags. Releases and smoke runs use GitHub Actions minutes, including macOS runners.
- **Do not add or change workflow files** under `.github/workflows` unless the task is about
  them. Most upstream workflows are disabled here on purpose; the active ones start with
  `stackon-`.
- **Upstream sync is frozen** pending an owner decision. Do not merge or rebase from upstream.

## The rebrand script

`script/rebrand-stackon.mjs` renames the upstream product to Stackon across the tree and is
idempotent. CI (`stackon-check`) runs it and fails if it changes any file.

- After adding or editing text that names the upstream product, run
  `node script/rebrand-stackon.mjs` and commit the result.
- Internal names are kept on purpose: the `@opencode/*` package scope, `OPENCODE_*` environment
  variables, `opencode.json` and `.opencode/` paths. Do not rename them.
- Desktop icons are rendered from `site/assets/mark.svg` by
  `script/stackon-brand/make-assets.mjs`; see `packages/desktop/icons/README.md`.

## Setup and checks

- Bun 1.4.4 exactly (`packageManager` in `package.json`) and Node 24. Install with
  `bun install --frozen-lockfile`.
- In a cloud session `script/cloud-setup.sh` does this for you when the session starts (a
  SessionStart hook in `.claude/settings.json`; it does nothing locally). `bun install` fails in
  the cloud without it, because one dependency comes from another GitHub repository, which the
  script fetches with git instead.
- If the session-start output shows a `cloud-setup: WARNING`, or `node --version` is not 24 or
  `bun --version` is not 1.4.4 there, the environment is not ready: run
  `bash script/cloud-setup.sh`, read what it prints, and start later commands with the
  `export PATH=...` line it gives (a run by hand cannot change PATH for you). Until
  `bun install` has succeeded the pre-push checks do not run, so run `bun run check` yourself
  before any push.
- Before pushing: `bun run check` from the root, plus `bun run lint:changed` when GUI packages
  changed. The pre-push hook runs both and takes several minutes. The hook exists only after
  `bun install`; without it, run the checks by hand.
- CI on `main` and on pull requests (`stackon-check`): the rebrand check, `bun run typecheck`,
  `bun run test` in `packages/cli`, and `bash -n site/install`.
- Tests run from package directories, never from the root.
- `bun run dev:live` and the live desktop diagnostics in the upstream guide need a locally
  installed service and a real desktop. They do not work in a cloud or CI container.
- Desktop packaging, installer checks and anything needing a real Windows or macOS install
  cannot be verified in a Linux container. Say so instead of claiming it was checked.

## Handoff notes

- `NEXT-STEPS.md` holds this repository's state. Read its top banner before starting.
- The cross-project pick-up point is `NEXT-STEPS.md` in the private `stackon-hq` repository,
  which a session opened on this repository alone cannot see. Ask the owner for anything that
  depends on it.
- When a session changes this repository, add a short dated note at the top of `NEXT-STEPS.md`.
  Keep private details out of it: this file is public.
