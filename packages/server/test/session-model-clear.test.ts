import { expect } from "bun:test"
import { Effect } from "effect"
import { it } from "../../core/test/lib/effect"
import { ServerFetch } from "../src/fetch"

const makeRequest = Effect.fn(function* () {
  const handler = yield* ServerFetch.make({
    app: { version: "test" },
    database: { path: ":memory:" },
    fs: { filewatcher: false },
    models: { fetch: false },
  })
  return (path: string, method: string, body?: unknown) =>
    Effect.promise(async () => {
      const response = await handler(
        new Request(`http://opencode.local${path}`, {
          method,
          headers: { "content-type": "application/json" },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      )
      return { status: response.status, body: response.status === 204 ? undefined : await response.json() }
    })
})

it.live("clearing the model unpins the session and records it in the transcript", () =>
  Effect.gen(function* () {
    const request = yield* makeRequest()
    const created = yield* request("/api/session", "POST", {})
    const id = created.body.data.id
    const model = { providerID: "anthropic", id: "claude-sonnet" }
    expect((yield* request(`/api/session/${id}/model`, "POST", { model })).status).toBe(204)

    expect((yield* request(`/api/experimental/session/${id}/model`, "DELETE")).status).toBe(204)

    const session = yield* request(`/api/session/${id}`, "GET")
    expect(session.body.data).not.toHaveProperty("model")
    const messages = yield* request(`/api/session/${id}/message?order=asc`, "GET")
    expect(messages.body.data.map((message: { type: string }) => message.type)).toEqual([
      "model-switched",
      "model-cleared",
    ])
    expect(messages.body.data[1]).toEqual({
      id: expect.stringMatching(/^msg_/),
      type: "model-cleared",
      previous: { ...model, variant: "default" },
      time: { created: expect.any(Number) },
    })
  }).pipe(Effect.scoped),
)

it.live("clearing the model of an unknown session is not found", () =>
  Effect.gen(function* () {
    const request = yield* makeRequest()

    expect((yield* request("/api/experimental/session/ses_missing/model", "DELETE")).status).toBe(404)
  }).pipe(Effect.scoped),
)
