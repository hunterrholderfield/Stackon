import { describe, expect, test } from "bun:test"
import type { StackonPlanUsageInfo } from "@opencode/client"
import { planUsage } from "../../src/util/stackon-plan-usage"

// Midday UTC, so the day reads the same in every time zone the tests run in.
const info: StackonPlanUsageInfo = {
  plan: { id: "base", name: "Base", status: "active", periodEnd: Date.UTC(2027, 0, 11, 12) },
  credits: {
    available: 1234.56,
    thisPeriod: 800,
    carriedOver: 334.56,
    topUps: 100,
    nextExpiry: { credits: 334.56, at: Date.UTC(2027, 0, 1, 12) },
  },
  used: { medium: 210.4, high: 55, background: 0.9 },
  manageURL: "https://stackon.ai/console/plan",
}

describe("planUsage", () => {
  test("writes whole credits: balances rounded down, usage rounded to the nearest credit", () => {
    expect(planUsage(info)).toEqual({
      plan: "Base plan",
      empty: false,
      available: "1,234 credits available",
      status: "Renews Jan 11, 2027",
      overdue: false,
      credits: [
        { label: "This billing period", value: "800" },
        { label: "Carried over", value: "334" },
        { label: "Top-ups", value: "100" },
        { label: "Expiring Jan 1, 2027", value: "334" },
      ],
      used: [
        { label: "Thinking: Medium", value: "210" },
        { label: "Thinking: High", value: "55" },
        { label: "Background (titles and summaries)", value: "1" },
      ],
      manageURL: "https://stackon.ai/console/plan",
    })
  })

  // Seen in the first desktop trial: 3.45 credits read as 4 and 0.01 as 1, beside 996 available.
  test("usage under half a credit reads as less than one", () => {
    expect(
      planUsage({
        ...info,
        credits: { available: 996.54, thisPeriod: 996.54, carriedOver: 0, topUps: 0 },
        used: { medium: 3.45, high: 0, background: 0.01 },
      }).used,
    ).toEqual([
      { label: "Thinking: Medium", value: "3" },
      { label: "Thinking: High", value: "0" },
      { label: "Background (titles and summaries)", value: "less than 1" },
    ])
  })

  test("a suspended plan prioritizes payment recovery over top-ups even with no credits left", () => {
    const usage = planUsage({
      ...info,
      plan: { ...info.plan, status: "suspended" },
      credits: { available: 0.4, thisPeriod: 1000, carriedOver: 0, topUps: 0 },
      used: { medium: 999.6, high: 0, background: 0 },
    })

    expect(usage).toMatchObject({
      empty: false,
      available: "0 credits retained (paid access paused)",
      status: "Paid access is paused. Manage your plan to check its status, update payment and retry any unpaid invoice. Free Console management remains available.",
      overdue: true,
      credits: [{ label: "This billing period", value: "1,000" }],
      used: [
        { label: "Thinking: Medium", value: "1,000" },
        { label: "Thinking: High", value: "0" },
      ],
    })
  })
})
