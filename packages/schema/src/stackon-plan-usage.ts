// Stackon-only (not in upstream): the usage meter of the paid Stackon Plan (stackon-hq docs/paid-plan-design.md,
// "API contract v1"). Credits are the plan's unit: 1 credit is $0.01 of Claude usage at Anthropic's list prices.
export * as StackonPlanUsage from "./stackon-plan-usage.js"

import { Schema } from "effect"
import { optional } from "./schema.js"

const Instant = Schema.Finite.annotate({ description: "Milliseconds since the Unix epoch" })
const Credits = Schema.Finite.annotate({ description: "Stackon Plan credits; 1 credit is $0.01 of model usage" })

/** The usage of the Stackon Plan a location's Stackon Console sign-in has. Only an active plan has one. */
export interface Info extends Schema.Schema.Type<typeof Info> {}
export const Info = Schema.Struct({
  plan: Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    /** When the billing period ends and the plan renews. */
    periodEnd: Instant,
    /** Set while a payment is overdue: the plan stays usable until then. */
    graceUntil: Instant.pipe(optional),
  }),
  credits: Schema.Struct({
    /** Everything that can be spent now. */
    available: Credits,
    /** Granted in the current billing period. */
    thisPeriod: Credits,
    /** Left from the previous billing period. */
    carriedOver: Credits,
    topUps: Credits,
    /** The credits that expire soonest, and when. */
    nextExpiry: Schema.Struct({ credits: Credits, at: Instant }).pipe(optional),
  }),
  /** Credits charged since the billing period began, by thinking level; `background` is titles and summaries. */
  used: Schema.Struct({
    medium: Credits,
    high: Credits,
    background: Credits,
  }),
  /** The plan page in Stackon Console: upgrade, top up, billing. */
  manageURL: Schema.String,
}).annotate({ identifier: "StackonPlanUsage.Info" })
