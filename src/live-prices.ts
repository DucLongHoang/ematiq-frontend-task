import { Effect } from "effect"
import type { Store } from "jotai"
import { startClock } from "./clock.ts"
import { requestItems } from "./data/http.ts"
import { startPriceStream } from "./data/price-stream.ts"
import { startFetchQueue } from "./data/queue-runner.ts"
import { addRowsAtom, connectionStatusAtom, nowAtom, updatePricesAtom } from "./table/state.ts"

export const runLivePrices = (store: Store): Effect.Effect<never> =>
  Effect.gen(function* () {
    yield* startClock((now) =>
      Effect.sync(() => {
        store.set(nowAtom, now)
      }),
    )
    const receivePrices = yield* startFetchQueue({
      requestItems,
      addRows: (rows) =>
        Effect.sync(() => {
          store.set(addRowsAtom, rows)
        }),
      updatePrices: (prices) =>
        Effect.sync(() => {
          store.set(updatePricesAtom, prices)
        }),
    })
    yield* startPriceStream({
      receivePrices,
      changeStatus: (status) =>
        Effect.sync(() => {
          store.set(connectionStatusAtom, status)
        }),
    })

    return yield* Effect.never
  }).pipe(Effect.scoped)
