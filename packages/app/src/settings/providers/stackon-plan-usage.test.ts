import { describe, expect, test } from "bun:test"
import type { StackonPlanUsageInfo } from "@opencode/client/promise"
import { planUsageView } from "./stackon-plan-usage"

const info: StackonPlanUsageInfo = {
  plan: { id: "base", name: "Base", status: "active", periodEnd: 1799625600000 },
  credits: {
    available: 1234.56,
    thisPeriod: 800,
    carriedOver: 334.56,
    topUps: 100,
    nextExpiry: { credits: 334.56, at: 1798761600000 },
  },
  used: { medium: 210.4, high: 55, background: 0.9 },
  manageURL: "https://stackon.ai/console/plan",
}

describe("planUsageView", () => {
  test("suspension retains a positive balance, usage and management link", () => {
    const view = planUsageView({ ...info, plan: { ...info.plan, status: "suspended" } })
    expect(view).toMatchObject({ suspended: true, available: 1234, manageURL: info.manageURL })
    expect(view.credits).toHaveLength(4)
    expect(view.used).toContainEqual({ kind: "medium", credits: 210 })
  })

  test("rounds balances down and usage to the nearest credit, and fills the meter by the share of credits used", () => {
    const view = planUsageView(info)

    expect(view).toMatchObject({ plan: "Base", renewsAt: 1799625600000, available: 1234, empty: false })
    expect(view.suspended).toBe(false)
    expect(view.fill).toBeCloseTo(266.3 / (266.3 + 1234.56), 10)
    expect(view.credits).toEqual([
      { kind: "period", credits: 800 },
      { kind: "carried", credits: 334 },
      { kind: "topups", credits: 100 },
      { kind: "expiring", credits: 334, at: 1798761600000 },
    ])
    expect(view.used).toEqual([
      { kind: "medium", credits: 210 },
      { kind: "high", credits: 55 },
      { kind: "background", credits: 1 },
    ])
  })

  // Seen in the first desktop trial: 3.45 credits on Medium read as 4 and 0.01 in the background as 1, beside 996
  // available, more than the plan granted.
  test("usage under half a credit reads as less than one, not as a whole credit", () => {
    const view = planUsageView({
      ...info,
      credits: { available: 996.54, thisPeriod: 996.54, carriedOver: 0, topUps: 0 },
      used: { medium: 3.45, high: 0, background: 0.01 },
    })

    expect(view.available).toBe(996)
    expect(view.used).toEqual([
      { kind: "medium", credits: 3 },
      { kind: "high", credits: 0 },
      { kind: "background", credits: 0, lessThanOne: true },
    ])
  })

  test("a suspended plan retains its summary even with no whole credits left", () => {
    const view = planUsageView({
      ...info,
      plan: { ...info.plan, status: "suspended" },
      // A request that overran the last credits leaves a sliver; it isn't a credit to spend.
      credits: { available: 0.4, thisPeriod: 1000, carriedOver: 0, topUps: 0 },
      used: { medium: 999.6, high: 0, background: 0 },
    })

    expect(view).toMatchObject({ available: 0, empty: true, suspended: true, manageURL: info.manageURL })
    expect(view.fill).toBeCloseTo(0.9996, 10)
    expect(view.credits).toEqual([{ kind: "period", credits: 1000 }])
    expect(view.used).toEqual([
      { kind: "medium", credits: 1000 },
      { kind: "high", credits: 0 },
    ])
  })

  test("a plan with no credits and no usage shows a full meter, not an empty one", () => {
    const view = planUsageView({
      ...info,
      credits: { available: 0, thisPeriod: 0, carriedOver: 0, topUps: 0 },
      used: { medium: 0, high: 0, background: 0 },
    })

    expect(view).toMatchObject({ fill: 1, empty: true })
  })
})
