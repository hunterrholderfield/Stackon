// Stackon-only (not in upstream): pairing a phone through Stackon Console (docs/stackon-mobile-v2.1-design.md).
export * as ConsolePairing from "./console-pairing.js"

import { Schema } from "effect"
import { ephemeral, inventory } from "./event.js"

/** A phone signed in to the same Stackon Console account asking to pair with this computer. */
export interface Request extends Schema.Schema.Type<typeof Request> {}
export const Request = Schema.Struct({
  id: Schema.String.annotate({ description: "Console's id for the request" }),
  phoneName: Schema.String.annotate({ description: "The name the phone gave, such as Hunter's iPhone" }),
  createdAt: Schema.String.annotate({ description: "When the phone asked, as an ISO 8601 time" }),
  expiresAt: Schema.String.annotate({ description: "When the request lapses unanswered, as an ISO 8601 time" }),
}).annotate({ identifier: "ConsolePairing.Request" })

/**
 * How a request ended.
 * - `approved`: someone at this computer approved it and the phone got its pairing code.
 * - `denied`: someone at this computer denied it.
 * - `expired`: it lapsed, or Console no longer has it (answered elsewhere, or deleted).
 */
export const Outcome = Schema.Literals(["approved", "denied", "expired"]).annotate({
  identifier: "ConsolePairing.Outcome",
})
export type Outcome = typeof Outcome.Type

const Requested = ephemeral({
  type: "experimental.pairing.requested",
  schema: { id: Schema.String, phoneName: Schema.String, createdAt: Schema.String, expiresAt: Schema.String },
})

const Resolved = ephemeral({
  type: "experimental.pairing.resolved",
  schema: { id: Schema.String, outcome: Outcome },
})

export const Event = { Requested, Resolved, Definitions: inventory(Requested, Resolved) }
