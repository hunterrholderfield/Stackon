/** A phone asking through Stackon Console to pair with this computer; `createdAt` is when it asked (ISO 8601). */
export type ApprovalRequest = { readonly id: string; readonly phoneName: string; readonly createdAt: string }

/**
 * One request as this window sees it: `asking` while its dialog waits for the user (one dialog at a time, oldest
 * first), `answering` while the answer is on its way to the server.
 */
export type ApprovalEntry =
  | { readonly status: "asking"; readonly request: ApprovalRequest }
  | { readonly status: "answering"; readonly request: ApprovalRequest; readonly approve: boolean }

/**
 * The Console pairing prompts of the app's own server. `resolved` holds the ids the server reported answered or lapsed,
 * so a list read that started before that report never brings a request back.
 */
export type ApprovalState = { readonly entries: readonly ApprovalEntry[]; readonly resolved: readonly string[] }

export type ApprovalEvent =
  /** The server announced a request, or listed one it has. */
  | { readonly type: "requested"; readonly request: ApprovalRequest }
  /** The server reported the request answered (from any window) or lapsed. */
  | { readonly type: "resolved"; readonly id: string }
  /** The dialog closed: true for Approve, false for Deny or a dismissal. */
  | { readonly type: "chosen"; readonly id: string; readonly approve: boolean }
  /**
   * The server took the answer, or refused it. `failed` is false when it refused because the request was already
   * answered or gone, which its `resolved` report explains.
   */
  | { readonly type: "settled"; readonly id: string; readonly failed: boolean }

export type ApprovalEffect =
  | { readonly type: "answer"; readonly id: string; readonly approve: boolean }
  /** Tells the user the answer did not reach the phone. */
  | { readonly type: "failed"; readonly phoneName: string }

export type ApprovalTransition = { readonly state: ApprovalState; readonly effects: readonly ApprovalEffect[] }

const NONE: readonly ApprovalEffect[] = []

export function createApprovalState(): ApprovalState {
  return { entries: [], resolved: [] }
}

export function transitionApproval(state: ApprovalState, event: ApprovalEvent): ApprovalTransition {
  if (event.type === "requested") {
    const id = event.request.id

    if (state.resolved.includes(id) || state.entries.some((entry) => entry.request.id === id))
      return { state, effects: NONE }

    return {
      state: { ...state, entries: [...state.entries, { status: "asking", request: event.request }] },
      effects: NONE,
    }
  }

  if (event.type === "resolved") {
    if (state.resolved.includes(event.id)) return { state, effects: NONE }

    return {
      state: {
        entries: state.entries.filter((entry) => entry.request.id !== event.id),
        resolved: [...state.resolved, event.id],
      },
      effects: NONE,
    }
  }

  const entry = state.entries.find((candidate) => candidate.request.id === event.id)

  if (event.type === "chosen") {
    // A dialog that closes because its request was resolved finds no asking entry, and answers nothing.
    if (entry?.status !== "asking") return { state, effects: NONE }

    return {
      state: {
        ...state,
        entries: state.entries.map((candidate) =>
          candidate === entry ? { status: "answering", request: entry.request, approve: event.approve } : candidate,
        ),
      },
      effects: [{ type: "answer", id: event.id, approve: event.approve }],
    }
  }

  if (entry?.status !== "answering") return { state, effects: NONE }

  return {
    state: { ...state, entries: state.entries.filter((candidate) => candidate !== entry) },
    effects: event.failed ? [{ type: "failed", phoneName: entry.request.phoneName }] : NONE,
  }
}

/** The request whose dialog shows now: the oldest one still asking. */
export function approvalPrompt(state: ApprovalState) {
  return state.entries.find((entry) => entry.status === "asking")?.request
}
