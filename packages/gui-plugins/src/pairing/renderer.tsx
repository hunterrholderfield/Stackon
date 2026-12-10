import { createSignal, lazy, onCleanup, Suspense, untrack } from "solid-js"
import { Command, createKeyed, SettingsPage, type Plugin } from "@opencode/plugin/gui"
import { onIdle } from "@opencode/plugin/gui/builtin"
import {
  approvalPrompt,
  createApprovalState,
  transitionApproval,
  type ApprovalEffect,
  type ApprovalEvent,
  type ApprovalState,
} from "./approval-machine"
import { Pairing } from "./contract"
import { createDispatch } from "./dispatch"
import type definition from "./index"

const setup: Plugin.Setup<typeof definition> = (ctx) => {
  if (!ctx.desktop) return
  const layout = ctx.layout
  const servers = ctx.servers
  const pairing = ctx.use(Pairing)
  const Page = lazy(() => import("./page"))
  const stored = ctx.stores.address

  const address = {
    get value() {
      return stored.value.url ?? undefined
    },
    set: (url: string | undefined) => stored.set({ url: url ?? null }),
  }

  // Settings rows are small; load them while idle so settings opens without a blank row.
  onCleanup(onIdle(() => void Page.preload()))

  // The desktop's own server. Its ref is already authenticated in this window, so codes need no main process.
  const local = () =>
    servers
      .list()
      .map((id) => servers.get(id))
      .find((server) => server?.builtin)

  // Phones asking through Stackon Console to pair (docs/stackon-mobile-v2.1-design.md), synced from the app's own
  // server's events. A restarted server has new data under the same id, and its prompts start over.
  createKeyed(
    local,
    (server) => {
      const [state, setState] = createSignal(createApprovalState())

      const settle = (id: string, failed: boolean) => {
        if (!ctx.signal.aborted) dispatch({ type: "settled", id, failed })
      }

      const dispatch = createDispatch<ApprovalState, ApprovalEvent, ApprovalEffect>({
        read: () => untrack(state),
        write: setState,
        transition: transitionApproval,
        run: (effect) => {
          if (effect.type === "failed") {
            ctx.toast.show({ variant: "error", title: ctx.t("request.failed", { phone: effect.phoneName }) })

            return
          }

          void server.client.experimental.pairing
            .answer({ id: effect.id, approve: effect.approve }, { signal: ctx.signal })
            .then(
              () => settle(effect.id, false),
              // Already answered (in another window) or gone: the server's resolved event says so; nothing to report.
              (cause: unknown) =>
                settle(
                  effect.id,
                  !(cause instanceof Error && ["PairingRequestNotFoundError", "ConflictError"].includes(cause.name)),
                ),
            )
        },
        failed: (effect) => (effect.type === "answer" ? { type: "settled", id: effect.id, failed: true } : undefined),
      })

      const refresh = () =>
        void server.client.experimental.pairing.list({ signal: ctx.signal }).then(
          (requests) => {
            if (ctx.signal.aborted) return
            requests.forEach((request) =>
              dispatch({
                type: "requested",
                request: { id: request.id, phoneName: request.phoneName, createdAt: request.createdAt },
              }),
            )
          },
          // A server without Console pairing has no such route; a dropped connection lists again on reconnect.
          () => undefined,
        )

      // The event stream opens with server.connected, so this lists on the first connection and every reconnect.
      onCleanup(server.data.on("server.connected", refresh))
      onCleanup(
        server.data.on("experimental.pairing.requested", (event) =>
          dispatch({
            type: "requested",
            request: { id: event.data.id, phoneName: event.data.phoneName, createdAt: event.data.createdAt },
          }),
        ),
      )
      onCleanup(
        server.data.on("experimental.pairing.resolved", (event) => dispatch({ type: "resolved", id: event.data.id })),
      )
      refresh()

      // One dialog at a time. It closes with this run when its request leaves the prompt, as when another window
      // answers first; its `false` then answers nothing.
      createKeyed(
        () => approvalPrompt(state()),
        (request) => {
          const title = ctx.t("request.title", { phone: request.phoneName })
          void ctx.attention.notify({ id: request.id, title, message: ctx.t("request.notification") })
          void ctx.dialogs
            .confirm({
              title,
              description: ctx.t("request.description", { time: requestTime(request.createdAt) }),
              confirm: ctx.t("request.approve"),
              cancel: ctx.t("request.deny"),
            })
            .then((approve) => {
              if (!ctx.signal.aborted) dispatch({ type: "chosen", id: request.id, approve })
            })
        },
      )
    },
    { equals: (previous, next) => previous.data === next.data },
  )

  ctx.add(SettingsPage, {
    id: "pairing",
    icon: ctx.icons.pair,
    get title() {
      return ctx.t("title")
    },
    get entries() {
      const pairingEntry = { id: "pairing", title: ctx.t("title"), keywords: "pair device qr phone remote" }

      // Remote access and the display setting exist only while pairing's main side answers.
      if (pairing().status !== "active") return [pairingEntry]

      return [
        pairingEntry,
        {
          id: "settings-remote-access",
          title: ctx.t("remote.title"),
          description: ctx.t("remote.description"),
          keywords: "internet tunnel opentunnel",
        },
        {
          id: "settings-keep-screen-active",
          title: ctx.t("screenActive.title"),
          description: ctx.t("screenActive.description"),
          keywords: "display sleep awake local",
        },
      ]
    },
    render: () => (
      <Suspense>
        <Page server={local} pairing={pairing} address={address} />
      </Suspense>
    ),
  })

  ctx.add(Command, () => ({
    id: "open",
    title: ctx.t("command.title"),
    group: ctx.t("command.category.server"),
    run: () => layout.settings("pairing"),
  }))
}

/** When the phone asked, as this computer shows a time of day (e.g. 6:42 PM); the raw value if it doesn't parse. */
function requestTime(createdAt: string) {
  const date = new Date(createdAt)

  if (Number.isNaN(date.getTime())) return createdAt

  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date)
}

export default setup
