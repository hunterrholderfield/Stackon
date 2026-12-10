import { describe, expect } from "bun:test"
import { Effect, Layer } from "effect"
import { Agent } from "@opencode/core/agent"
import { Bus } from "@opencode/core/bus"
import { Database } from "@opencode/core/database/database"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Location } from "@opencode/core/location"
import { LocationServiceMap } from "@opencode/core/location-service-map"
import { Model } from "@opencode/core/model"
import { ModelResolver } from "@opencode/core/model-resolver"
import { Project } from "@opencode/core/project"
import { Provider } from "@opencode/core/provider"
import { AbsolutePath } from "@opencode/core/schema"
import { Session } from "@opencode/core/session"
import { SessionEvent } from "@opencode/core/session/event"
import { SessionExecution } from "@opencode/core/session/execution"
import { SessionInbox } from "@opencode/core/session/inbox"
import { SessionMessage } from "@opencode/core/session/message"
import { SessionProjector } from "@opencode/core/session/projector"
import { SessionRunnerModel } from "@opencode/core/session/runner/model"
import { SessionStore } from "@opencode/core/session/store"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { location } from "./fixture/location"
import { promptLocationNode } from "./fixture/prompt-location"
import { testEffect } from "./lib/effect"
import { globalProjectNode } from "./lib/project"

const ref = location({ directory: AbsolutePath.make("/project") })
const it = testEffect(
  AppNodeBuilder.build(
    LayerNode.group([
      Database.node,
      Bus.node,
      SessionProjector.node,
      SessionStore.node,
      SessionInbox.node,
      Session.node,
      Provider.node,
      Model.node,
      ModelResolver.node,
      Agent.node,
      SessionRunnerModel.node,
    ]),
    [
      Bus.node.replace(Bus.configured({ persist: true })),
      Project.node.replace(globalProjectNode),
      LocationServiceMap.node.replace(promptLocationNode),
      SessionExecution.node.replace(SessionExecution.noopLayer),
      Location.node.replace(Layer.succeed(Location.Service, Location.Service.of(ref))),
    ],
  ),
)

const providerID = Provider.ID.make("test")
const pinned = Model.ID.make("pinned")
const first = Model.ID.make("first")
const second = Model.ID.make("second")
const agentModel = Model.ID.make("agent")

const setup = Effect.gen(function* () {
  const providers = yield* Provider.Service
  const models = yield* Model.Service
  yield* providers.transform((editor) => {
    editor.update(providerID, (provider) => {
      provider.package = "@opencode/ai/providers/openai"
    })
    for (const id of [pinned, first, second, agentModel]) editor.models.update(providerID, id, () => {})
  })
  yield* models.transform((editor) => editor.default.set(providerID, first))
  const sessions = yield* Session.Service
  const created = yield* sessions.create({ location: ref, model: Model.Ref.make({ providerID, id: pinned }) })
  // A step that ran on the chosen model, as after a reply.
  const bus = yield* Bus.Service
  yield* bus.publish(SessionEvent.Step.Started, {
    sessionID: created.id,
    assistantMessageID: SessionMessage.ID.create(),
    agent: Agent.defaultID,
    model: Model.Ref.make({ providerID, id: pinned }),
    started: 0,
  })
  return created.id
})

const selected = (sessionID: Session.ID) =>
  Effect.gen(function* () {
    const sessions = yield* Session.Service
    const models = yield* Model.Service
    const runner = yield* SessionRunnerModel.Service
    return (yield* runner.select(yield* sessions.get(sessionID), models.available)).info.id
  })

describe("Session.clearModel", () => {
  it.effect("follows the current server default, including a later change", () =>
    Effect.gen(function* () {
      const sessionID = yield* setup
      const sessions = yield* Session.Service
      expect(yield* selected(sessionID)).toBe(pinned)

      yield* sessions.clearModel(sessionID)
      expect(yield* selected(sessionID)).toBe(first)

      const models = yield* Model.Service
      yield* models.transform((editor) => editor.default.set(providerID, second))
      expect(yield* selected(sessionID)).toBe(second)
    }),
  )

  it.effect("follows the agent's model when the agent sets one", () =>
    Effect.gen(function* () {
      const sessionID = yield* setup
      const agents = yield* Agent.Service
      yield* agents.transform((editor) =>
        editor.update(Agent.defaultID, (agent) => {
          agent.model = Model.Ref.make({ providerID, id: agentModel })
        }),
      )
      const sessions = yield* Session.Service

      yield* sessions.clearModel(sessionID)

      expect(yield* selected(sessionID)).toBe(agentModel)
    }),
  )
})
