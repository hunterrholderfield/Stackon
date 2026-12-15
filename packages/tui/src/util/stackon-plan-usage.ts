// Stackon-only (not in upstream): how `/usage` writes the Stackon Plan's usage meter.
import type { StackonPlanUsageInfo } from "@opencode/client"

export type PlanUsageLine = { readonly label: string; readonly value: string }

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })
const day = (at: number) => new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })

/**
 * Credits are written whole: a balance rounds down, so it never promises a credit, and usage rounds to the nearest
 * credit, so used and available add up to what the plan granted. Usage under half a credit reads "less than 1".
 */
export function planUsage(info: StackonPlanUsageInfo) {
  const available = Math.max(0, info.credits.available)
  const expiring = info.credits.nextExpiry
  const left = (value: number) => whole.format(Math.floor(value))
  const used = (value: number) => (value > 0 && value < 0.5 ? "less than 1" : whole.format(Math.round(value)))
  const credits: PlanUsageLine[] = [
    { label: "This billing period", value: left(info.credits.thisPeriod) },
    ...(info.credits.carriedOver >= 1 ? [{ label: "Carried over", value: left(info.credits.carriedOver) }] : []),
    ...(info.credits.topUps >= 1 ? [{ label: "Top-ups", value: left(info.credits.topUps) }] : []),
    ...(expiring && expiring.credits >= 1
      ? [{ label: `Expiring ${day(expiring.at)}`, value: left(expiring.credits) }]
      : []),
  ]

  return {
    plan: `${info.plan.name} plan`,
    /** No credits left: requests are refused until an upgrade, a top-up or the renewal. */
    empty: available < 1,
    available: `${left(available)} credits available`,
    status:
      info.plan.graceUntil === undefined
        ? `Renews ${day(info.plan.periodEnd)}`
        : `Payment overdue. Your plan works until ${day(info.plan.graceUntil)}.`,
    overdue: info.plan.graceUntil !== undefined,
    credits,
    used: [
      { label: "Thinking: Medium", value: used(info.used.medium) },
      { label: "Thinking: High", value: used(info.used.high) },
      ...(info.used.background > 0
        ? [{ label: "Background (titles and summaries)", value: used(info.used.background) }]
        : []),
    ] satisfies PlanUsageLine[],
    manageURL: info.manageURL,
  }
}
