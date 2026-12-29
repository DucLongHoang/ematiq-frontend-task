import { Effect } from "effect"
import type { Item } from "./decode.ts"
import { decodeItems } from "./decode.ts"
import type { ItemIds, RequestFailure } from "./fetch-queue.ts"
import { keepValid } from "./keep-valid.ts"

const ITEMS_URL = "http://localhost:3000/items"

const failuresByStatus: Readonly<Partial<Record<number, RequestFailure>>> = {
  400: "invalidId",
  404: "refused",
  405: "refused",
}

const fetchResponse = async (ids: ItemIds, signal: AbortSignal) => {
  const query = new URLSearchParams(ids.map((id) => ["id", id]))
  const response = await fetch(`${ITEMS_URL}?${query}`, { signal, redirect: "error" })

  return { isOk: response.ok, status: response.status, body: await response.text() }
}

export const requestItems = (ids: ItemIds): Effect.Effect<readonly Item[], RequestFailure> =>
  Effect.gen(function* () {
    const { isOk, status, body } = yield* Effect.tryPromise({
      try: (signal) => fetchResponse(ids, signal),
      catch: (): RequestFailure => "temporary",
    })

    if (!isOk) {
      return yield* Effect.fail(failuresByStatus[status] ?? "temporary")
    }

    return yield* keepValid("the items response", decodeItems(body))
  })
