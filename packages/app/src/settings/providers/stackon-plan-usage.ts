// Stackon-only (not in upstream): what the Stackon Plan's usage meter in Settings > Providers shows.
import type { StackonPlanUsageInfo } from "@opencode/client/promise"

export type PlanUsageRow = {
  readonly kind: "period" | "carried" | "topups" | "expiring" | "medium" | "high" | "background"
  /** Whole credits, as written on the row. */
  readonly credits: number
  /** Some usage, but less than half a credit: written as "Less than 1" rather than 0. */
  readonly lessThanOne?: true
  /** When an `expiring` row's credits expire. */
  readonly at?: number
}

export type PlanUsageView = {
  readonly plan: string
  /** The plan renews then; while a payment is overdue, it stays usable until `overdueUntil` instead. */
  readonly renewsAt: number
  readonly overdueUntil: number | undefined
  /** Whole credits that can be spent now. */
  readonly available: number
  /** The share of this billing period's credits already used, 0 to 1. */
  readonly fill: number
  /** No credits left: the gateway refuses requests until an upgrade, a top-up or the renewal. */
  readonly empty: boolean
  readonly credits: readonly PlanUsageRow[]
  readonly used: readonly PlanUsageRow[]
  readonly manageURL: string
}

/**
 * Credits are written whole: a balance rounds down, so the meter never promises a credit that isn't there, and usage
 * rounds to the nearest credit, so used and available add up to what the plan granted. Usage under half a credit is
 * "Less than 1", so a request that cost a fraction of a credit still shows. Rows with nothing in them are left out,
 * except this period's credits and the two thinking levels, which are always there to read.
 */
export function planUsageView(info: StackonPlanUsageInfo): PlanUsageView {
  const used = info.used.medium + info.used.high + info.used.background
  const available = Math.max(0, info.credits.available)
  const expiring = info.credits.nextExpiry

  const credits: PlanUsageRow[] = [
    { kind: "period", credits: Math.floor(info.credits.thisPeriod) },
    { kind: "carried", credits: Math.floor(info.credits.carriedOver) },
    { kind: "topups", credits: Math.floor(info.credits.topUps) },
    ...(expiring ? [{ kind: "expiring" as const, credits: Math.floor(expiring.credits), at: expiring.at }] : []),
  ]

  return {
    plan: info.plan.name,
    renewsAt: info.plan.periodEnd,
    overdueUntil: info.plan.graceUntil,
    available: Math.floor(available),
    fill: used + available > 0 ? used / (used + available) : 1,
    empty: available < 1,
    credits: credits.filter((row) => row.kind === "period" || row.credits > 0),
    used: [
      usedRow("medium", info.used.medium),
      usedRow("high", info.used.high),
      ...(info.used.background > 0 ? [usedRow("background", info.used.background)] : []),
    ],
    manageURL: info.manageURL,
  }
}

function usedRow(kind: "medium" | "high" | "background", value: number): PlanUsageRow {
  const credits = Math.round(value)

  return value > 0 && credits === 0 ? { kind, credits, lessThanOne: true } : { kind, credits }
}
