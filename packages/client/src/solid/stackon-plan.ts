// Stackon-only (not in upstream): the Stackon Plan's default model in the TUI and the desktop app. The provider and its
// models come from core (packages/core/src/plugin/provider/stackon-plan.ts).

/** Thinking: Medium, the plan's default. */
export const stackonPlanDefault = { providerID: "stackon-plan", modelID: "stackon-medium" } as const

/**
 * Thinking: Medium for a user with no model of their own, while the server's `stackon_plan` flag is on and the plan
 * provider offers it (`valid`). Clients try it after the configured model and the user's recent models, and before
 * their "first listed model" fallback, so it never replaces a model the user chose.
 */
export function stackonPlanModel(input: {
  readonly flag: boolean
  readonly valid: (model: { readonly providerID: string; readonly modelID: string }) => boolean
}) {
  if (!input.flag || !input.valid(stackonPlanDefault)) return undefined
  return { providerID: stackonPlanDefault.providerID, modelID: stackonPlanDefault.modelID }
}
