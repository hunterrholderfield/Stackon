// Stackon-only (not in upstream): the Stackon Plan's usage meter in Settings > Providers. It shows only when the server
// has plan usage for the location: its `stackon_plan` flag is on and the install's Stackon Console sign-in has an
// active or suspended plan, so nothing here reads the flag.
import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import { createEffect, createMemo, For, on, onCleanup, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { useData } from "@/runtime/server/current"
import { SettingsList } from "@/settings/list"
import { SettingsRow } from "@/settings/row"
import { planUsageView, type PlanUsageRow } from "./stackon-plan-usage"
import "@/settings/settings.css"

const ROW_COPY = {
  period: { title: "settings.providers.plan.period.title", description: "settings.providers.plan.period.description" },
  carried: {
    title: "settings.providers.plan.carried.title",
    description: "settings.providers.plan.carried.description",
  },
  topups: { title: "settings.providers.plan.topups.title", description: "settings.providers.plan.topups.description" },
  expiring: {
    title: "settings.providers.plan.expiring.title",
    description: "settings.providers.plan.expiring.description",
  },
  medium: { title: "settings.providers.plan.medium.title", description: "settings.providers.plan.used.description" },
  high: { title: "settings.providers.plan.high.title", description: "settings.providers.plan.used.description" },
  background: {
    title: "settings.providers.plan.background.title",
    description: "settings.providers.plan.background.description",
  },
} as const

/** How much of the credits is used; the usage dialog's `Track` takes its colour from that dialog's own stylesheet. */
function Meter(props: { fill: number; empty: boolean }) {
  return (
    <div class="flex h-2 items-center self-stretch overflow-hidden rounded-[2px] bg-v2-background-bg-layer-03">
      <div
        class="h-2"
        classList={{
          "bg-v2-background-bg-inverse": !props.empty,
          "bg-[var(--v2-state-fg-danger)]": props.empty,
        }}
        style={{ width: `${Math.max(0, Math.min(1, props.fill)) * 100}%` }}
      />
    </div>
  )
}

export function StackonPlanSection(props: { directory: string | undefined }) {
  const data = useData()
  const language = useLanguage()
  const platform = usePlatform()

  const location = () => (props.directory ? { directory: props.directory } : data.location.default())

  // Credits move with every request: read them again when the page opens and as turns end. A failed read keeps what
  // was read before; with nothing read, the section stays hidden.
  const load = (ref: ReturnType<typeof location>) => {
    data.location.usage.plan.invalidate(ref)
    void data.location.usage.plan.sync(ref).catch(() => undefined)
  }

  createEffect(on(location, load))
  onCleanup(data.on("session.execution.succeeded", () => load(location())))
  onCleanup(data.on("session.execution.failed", () => load(location())))

  const view = createMemo(() => {
    const info = data.location.usage.plan.info(location())

    return info ? planUsageView(info) : undefined
  })

  const formats = createMemo(() => ({
    credits: new Intl.NumberFormat(language.intl(), { maximumFractionDigits: 0 }),
    date: new Intl.DateTimeFormat(language.intl(), { dateStyle: "medium" }),
  }))

  const credits = (value: number) => formats().credits.format(value)
  const date = (at: number) => formats().date.format(at)

  const row = (item: PlanUsageRow) => (
    <SettingsRow
      title={language.t(ROW_COPY[item.kind].title)}
      description={language.t(ROW_COPY[item.kind].description, { date: item.at === undefined ? "" : date(item.at) })}
    >
      <span class="tabular-nums text-v2-text-text-base">
        {item.lessThanOne ? language.t("settings.providers.plan.lessThanOne") : credits(item.credits)}
      </span>
    </SettingsRow>
  )

  return (
    <Show when={view()}>
      {(plan) => (
        <div class="settings-section" data-component="stackon-plan-section">
          <h3 class="settings-section-title">{language.t("settings.providers.plan.title")}</h3>
          <SettingsList>
            <SettingsRow
              title={language.t("settings.providers.plan.name", { plan: plan().plan })}
              description={
                plan().suspended
                  ? language.t("settings.providers.plan.suspended")
                  : language.t("settings.providers.plan.renews", { date: date(plan().renewsAt) })
              }
            >
              <Button size="normal" variant="neutral" onClick={() => platform.openExternal(plan().manageURL)}>
                {language.t("settings.providers.plan.manage")}
                <Icon name="arrow-up-right" />
              </Button>
            </SettingsRow>
            <SettingsRow
              title={language.t(
                plan().suspended ? "settings.providers.plan.balance" : "settings.providers.plan.available.title",
              )}
              description={
                <div class="flex flex-col gap-2 pt-1">
                  <Meter fill={plan().fill} empty={plan().empty} />
                  <span>
                    {plan().suspended
                      ? language.t("settings.providers.plan.retained")
                      : plan().empty
                      ? language.t("settings.providers.plan.available.empty")
                      : language.t("settings.providers.plan.available.description", {
                          percent: Math.round(plan().fill * 100),
                        })}
                  </span>
                </div>
              }
            >
              <span class="tabular-nums text-v2-text-text-base">{credits(plan().available)}</span>
            </SettingsRow>
            <For each={plan().credits}>{row}</For>
            <For each={plan().used}>{row}</For>
          </SettingsList>
        </div>
      )}
    </Show>
  )
}
