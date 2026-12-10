import { describe, expect, test } from "bun:test"
import {
  approvalPrompt,
  createApprovalState,
  transitionApproval,
  type ApprovalEffect,
  type ApprovalEvent,
  type ApprovalState,
} from "./approval-machine"

const PHONE = {
  id: "0b6f7a52-8d0e-4b8f-9a51-3c1f0e2d4a6b",
  phoneName: "Hunter's iPhone",
  createdAt: "2026-12-10T01:50:00.000Z",
}

const TABLET = { id: "5d1c2e8a-7f3b-4c6d-9e0a-1b2c3d4e5f60", phoneName: "iPad", createdAt: "2026-12-10T01:51:00.000Z" }

const replay = (events: readonly ApprovalEvent[], state: ApprovalState = createApprovalState()) =>
  events.reduce<{ state: ApprovalState; effects: ApprovalEffect[] }>(
    (current, event) => {
      const next = transitionApproval(current.state, event)

      return { state: next.state, effects: [...current.effects, ...next.effects] }
    },
    { state, effects: [] },
  )

describe("transitionApproval", () => {
  test("a request answered in another window closes this dialog without answering it again", () => {
    const run = replay([
      { type: "requested", request: PHONE },
      { type: "resolved", id: PHONE.id },
      // The dialog closed with its run and reports a dismissal.
      { type: "chosen", id: PHONE.id, approve: false },
    ])

    expect(approvalPrompt(run.state)).toBeUndefined()
    expect(run.effects).toEqual([])
  })

  test("a list read that started before the request was resolved never brings it back", () => {
    const run = replay([
      { type: "requested", request: PHONE },
      { type: "resolved", id: PHONE.id },
      { type: "requested", request: PHONE },
    ])

    expect(approvalPrompt(run.state)).toBeUndefined()
  })

  test("shows one request at a time, oldest first, and answers each once", () => {
    const asked = replay([
      { type: "requested", request: PHONE },
      { type: "requested", request: TABLET },
      { type: "requested", request: PHONE },
    ])

    expect(approvalPrompt(asked.state)).toBe(PHONE)

    const answered = replay(
      [
        { type: "chosen", id: PHONE.id, approve: true },
        { type: "chosen", id: PHONE.id, approve: false },
      ],
      asked.state,
    )

    expect(answered.effects).toEqual([{ type: "answer", id: PHONE.id, approve: true }])
    expect(approvalPrompt(answered.state)).toBe(TABLET)
  })

  test("reports an answer the server could not deliver, and stays quiet when the request was already answered", () => {
    const answering = replay([
      { type: "requested", request: PHONE },
      { type: "requested", request: TABLET },
      { type: "chosen", id: PHONE.id, approve: true },
      { type: "chosen", id: TABLET.id, approve: false },
    ]).state

    const run = replay(
      [
        { type: "settled", id: PHONE.id, failed: true },
        { type: "settled", id: TABLET.id, failed: false },
        { type: "settled", id: TABLET.id, failed: true },
      ],
      answering,
    )

    expect(run.effects).toEqual([{ type: "failed", phoneName: PHONE.phoneName }])
    expect(run.state.entries).toEqual([])
  })
})
