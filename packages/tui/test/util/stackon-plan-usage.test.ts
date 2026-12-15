import { describe, expect, test } from "bun:test"
import type { StackonPlanUsageInfo } from "@opencode/client"
import { planUsage } from "../../src/util/stackon-plan-usage"

// Midday UTC, so the day reads the same in every time zone the tests run in.
const info: StackonPlanUsageInfo = {
  plan: { id: "base", name: "Base", periodEnd: Date.UTC(2027, 0, 11, 12) },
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

  test("a used-up plan in a payment grace period says so, and leaves out the lines that hold nothing", () => {
    const usage = planUsage({
      ...info,
      plan: { ...info.plan, graceUntil: Date.UTC(2027, 0, 14, 12) },
      credits: { available: 0.4, thisPeriod: 1000, carriedOver: 0, topUps: 0 },
      used: { medium: 999.6, high: 0, background: 0 },
    })

    expect(usage).toMatchObject({
      empty: true,
      available: "0 credits available",
      status: "Payment overdue. Your plan works until Jan 14, 2027.",
      overdue: true,
      credits: [{ label: "This billing period", value: "1,000" }],
      used: [
        { label: "Thinking: Medium", value: "1,000" },
        { label: "Thinking: High", value: "0" },
      ],
    })
  })
})
