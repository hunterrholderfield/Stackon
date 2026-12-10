import { ConsolePairing } from "@opencode/schema/console-pairing"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiSchema, OpenApi } from "effect/http-api"
import { ConflictError, InvalidRequestError, PairingRequestNotFoundError, ServiceUnavailableError } from "../errors.js"

const EXPERIMENTAL = "Experimental: may change without compatibility guarantees."

const annotations = (identifier: string, summary: string, description: string) =>
  OpenApi.annotations({
    identifier: `experimental.pairing.${identifier}`,
    summary,
    description: `${description} ${EXPERIMENTAL}`,
    transform: (operation) => ({ ...operation, tags: ["experimental"] }),
  })

/**
 * Stackon-only: phones asking through Stackon Console to pair with this computer. Lives in the `server.experimental`
 * group (see `groups/experimental.ts`).
 */
export const ConsolePairingEndpoints = [
  HttpApiEndpoint.get("pairing.list", "/api/experimental/pairing/requests", {
    success: Schema.Struct({ data: Schema.Array(ConsolePairing.Request) }),
  }).annotateMerge(
    annotations(
      "list",
      "List pairing requests",
      "List the unanswered requests from phones signed in to this computer's Stackon Console account.",
    ),
  ),
  HttpApiEndpoint.post("pairing.answer", "/api/experimental/pairing/requests/:id", {
    params: { id: Schema.String },
    payload: Schema.Struct({ approve: Schema.Boolean }),
    success: HttpApiSchema.NoContent,
    error: [PairingRequestNotFoundError, ConflictError, InvalidRequestError, ServiceUnavailableError],
  }).annotateMerge(
    annotations(
      "answer",
      "Answer a pairing request",
      "Approve or deny a phone's request. Approving sends the phone a single-use pairing code through Console, encrypted to the phone's key; the code is never returned here. 404 when the request is unknown or expired, 409 when it was already answered.",
    ),
  ),
] as const
