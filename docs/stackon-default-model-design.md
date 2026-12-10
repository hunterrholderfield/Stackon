# Following the server default model again (draft)

Status: **done and verified**, 2026-12-10: Stackon v0.3.5 (smoke-tested on all four platforms) and TestFlight
build 11; the owner unpinned a session on the iPhone and its next reply came from the default model. Approved
2026-12-10. The owner chose the recommendation for each of D1–D4. Stackon-only (not in upstream
OpenCode).

## Problem

A session's model comes from the first of these that is set (`core/src/session/context.ts:190`, then
`ModelResolver.fallback` in `core/src/model-resolver.ts:590`):

1. the session's chosen model (`Session.Info.model`)
2. the agent's model, if the agent sets one
3. the server default: the model the computer's settings make the default, or the first usable one

A new session has no chosen model, so it follows 2 or 3, including later changes to the default. Choosing a model
(`POST /api/session/{id}/model`, durable event `session.model.selected`) pins it. Both the route and the event require
a model, so **nothing can unpin a session**. Stackon Mobile's model list notes it: "Picking the default explicitly
still pins it".

**Correction while building (2026-12-10):** there is a step between 2 and 3. A session with no chosen model stays on
the model its last reply used (`SessionStore.lastModel`, `core/src/session/runner/model.ts:108`), and only a session
with no replies yet falls back to the server default. So an unpinned session does not keep following later default
changes; it picks a model once and keeps it. Clearing therefore also makes `lastModel` stop at the `model-cleared`
entry: the next reply uses the current default (or the agent's model), and the session stays on that, like any
unpinned session.

## Proposal

Let a client clear a session's chosen model so the session follows the agent's model or the server default again.

**Server (`stackon-agent`)**

- `Session.clearModel(sessionID)`: does nothing when no model is chosen; otherwise publishes a new durable event
  `session.model.cleared` `{ sessionID, previous }`.
- The projector sets `session.model` to none. The message updater adds a transcript entry (`model-cleared`) so
  every client shows "Switched to the default model". Nothing is added to what the model sees: the next step simply
  resolves 2 or 3, as for a new session.
- Route, experimental per the repo rules: `DELETE /api/experimental/session/{id}/model` → 204
  (`client.experimental.session.model.clear`, or the name the generator gives it). Regenerate the client.
- Tests: clearing publishes once and is idempotent; a cleared session resolves to the agent's model, else the current
  default, and follows a later default change; the projection and transcript entry; the route.

**Phone (`stackon-mobile`)**

- The model list gets **"Server default (Claude Opus 5.5)"** at the top, showing what the default is now. Choosing it
  calls the new route. The model button reads **"Default · Opus 5.5"** while the session follows the default.
- The reasoning button hides while following the default: a reasoning level is part of a chosen model.
- The transcript shows the new entry. An older computer without the route (404) hides the option.

## Decisions

| | Question | Decision |
|---|---|---|
| D1 | How the server records "cleared" | **A new durable event `session.model.cleared`**. It only adds to the history format, so older readers (and upstream's own events) are untouched. Making `model` optional in `session.model.selected` would change an upstream event every reader expects to carry a model |
| D2 | The route | **`DELETE /api/experimental/session/{id}/model`**, experimental as the repo requires for new behavior |
| D3 | Reasoning level when following the default | **Not offered** (the button hides). Keeping a level separately from the model would need more new state |
| D4 | Desktop app | **Phone only for now**. The desktop model picker is upstream's design; changing it adds more to carry through each upstream sync |

## Risks

| Risk | Mitigation |
|---|---|
| Session core is upstream code: every Stackon change there must be carried through each sync | Small, additive (one event, one route); listed in `NEXT-STEPS.md` under the upstream sync routine |
| Upstream later adds its own way to clear the model | Then switch to theirs and drop this; the route is experimental |
| The desktop app's timeline meets an event or entry type it doesn't know | Check how it renders unknown transcript entries before shipping; hide the entry there if needed |

## Build order

1. Server: event, projection, transcript entry, route, client, tests. Released in Stackon 0.3.5 (with the pairing
   prompt's request time).
2. App: the "Server default" choice and button label. TestFlight build 11.
3. Verify: pick a model on the phone, then Server default; the transcript notes it, and the next reply comes from the
   default model.
