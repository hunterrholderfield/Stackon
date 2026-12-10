import { Effect } from "effect"
import { HttpApiSchema } from "effect/http-api"
import {
  ConflictError,
  InvalidRequestError,
  PairingRequestNotFoundError,
  ServiceUnavailableError,
} from "@opencode/protocol/errors"
import { PairingRequests } from "../pairing-requests"
import { ServerInfo } from "../server-info"

export const makePairingRequests = Effect.gen(function* () {
  const requests = yield* PairingRequests.Service

  return {
    list: Effect.fn("PairingRequestsHandler.list")(function* () {
      return { data: yield* requests.list() }
    }),
    answer: Effect.fn("PairingRequestsHandler.answer")(function* (id: string, approve: boolean) {
      const info = yield* ServerInfo.Service
      yield* requests.answer(id, approve, info.urls()).pipe(
        Effect.catchTags({
          "PairingRequests.NotFoundError": (error) =>
            Effect.fail(
              new PairingRequestNotFoundError({
                requestID: error.id,
                message: "No such pairing request, or it expired",
              }),
            ),
          "PairingRequests.AnsweredError": (error) =>
            Effect.fail(
              new ConflictError({ message: "This pairing request was already answered", resource: error.id }),
            ),
          "PairingRequests.InvalidKeyError": () =>
            Effect.fail(new InvalidRequestError({ message: "The phone sent a key this computer cannot use" })),
          "PairingRequests.UnavailableError": (error) =>
            Effect.fail(new ServiceUnavailableError({ message: error.message, service: "stackon-console" })),
        }),
      )
      return HttpApiSchema.NoContent.make()
    }),
  }
})
