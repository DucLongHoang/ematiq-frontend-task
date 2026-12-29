import type { Temporal } from "temporal-polyfill"
import type { Item, PriceUpdate } from "./decode.ts"

const MAX_FAILED_ATTEMPTS = 3
const MAX_BATCH_SIZE = 200

type WithTime<T> = T & Readonly<{ at: Temporal.Instant }>

export type PriceUpdateWithTime = WithTime<PriceUpdate>

export type TableRow = Readonly<{ item: Item; price: PriceUpdateWithTime }>

export type ItemIds = readonly string[]

type WaitingPrice = Readonly<{ price: PriceUpdateWithTime; failedAttempts: number }>

export type FetchQueue = Readonly<{
  canRequest: boolean
  batchSize: number
  requestedIds: ItemIds
  waitingPrices: ReadonlyMap<string, WaitingPrice>
  suspectBatches: readonly ItemIds[]
  idsInTable: ReadonlySet<string>
  rejectedIds: ReadonlySet<string>
}>

export type RequestFailure = "temporary" | "invalidId" | "refused"

export type QueueEvent =
  | Readonly<{ type: "pricesReceived"; prices: readonly PriceUpdateWithTime[] }>
  | Readonly<{ type: "requestAllowed" }>
  | Readonly<{ type: "itemsReceived"; items: readonly Item[] }>
  | Readonly<{ type: "requestFailed"; failure: RequestFailure }>

export type QueueCommand =
  | Readonly<{ type: "fetchItems"; ids: ItemIds }>
  | Readonly<{ type: "updatePrices"; prices: readonly PriceUpdateWithTime[] }>
  | Readonly<{ type: "addRows"; rows: readonly TableRow[] }>
  | Readonly<{ type: "logProblem"; message: string }>

type QueueResult = readonly [FetchQueue, readonly QueueCommand[]]

export const emptyQueue: FetchQueue = {
  canRequest: true,
  batchSize: MAX_BATCH_SIZE,
  requestedIds: [],
  waitingPrices: new Map(),
  suspectBatches: [],
  idsInTable: new Set(),
  rejectedIds: new Set(),
}

const removeFromWaiting = (
  waitingPrices: FetchQueue["waitingPrices"],
  ids: ItemIds,
): FetchQueue["waitingPrices"] => {
  const removed = new Set(ids)

  return new Map([...waitingPrices].filter(([id]) => !removed.has(id)))
}

const receivePrices = (queue: FetchQueue, prices: readonly PriceUpdateWithTime[]): QueueResult => {
  const updates = prices.filter(({ id }) => queue.idsInTable.has(id))
  const waitingPrices = new Map(queue.waitingPrices)

  for (const price of prices) {
    if (!queue.idsInTable.has(price.id) && !queue.rejectedIds.has(price.id)) {
      waitingPrices.set(price.id, {
        price,
        failedAttempts: waitingPrices.get(price.id)?.failedAttempts ?? 0,
      })
    }
  }

  return [
    { ...queue, waitingPrices },
    updates.length > 0 ? [{ type: "updatePrices", prices: updates }] : [],
  ]
}

const moveFailedToEnd = (
  waitingPrices: FetchQueue["waitingPrices"],
  ids: ItemIds,
): FetchQueue["waitingPrices"] => {
  const failed = ids.flatMap((id): Array<[string, WaitingPrice]> => {
    const entry = waitingPrices.get(id)

    return entry ? [[id, { ...entry, failedAttempts: entry.failedAttempts + 1 }]] : []
  })

  return new Map([...removeFromWaiting(waitingPrices, ids), ...failed])
}

const retryOrGiveUp = (queue: FetchQueue, ids: ItemIds): QueueResult => {
  const waitingPrices = moveFailedToEnd(queue.waitingPrices, ids)
  const abandonedIds = [...waitingPrices]
    .filter(([, { failedAttempts }]) => failedAttempts >= MAX_FAILED_ATTEMPTS)
    .map(([id]) => id)

  if (abandonedIds.length === 0) {
    return [{ ...queue, waitingPrices }, []]
  }

  const message = `Gave up on ${abandonedIds.join(", ")} after ${MAX_FAILED_ATTEMPTS} failed requests`

  return [
    { ...queue, waitingPrices: removeFromWaiting(waitingPrices, abandonedIds) },
    [{ type: "logProblem", message }],
  ]
}

const retryWithFewer = (queue: FetchQueue, batch: ItemIds): QueueResult =>
  retryOrGiveUp({ ...queue, batchSize: Math.ceil(batch.length / 2) }, batch)

const receiveItems = (queue: FetchQueue, batch: ItemIds, items: readonly Item[]): QueueResult => {
  const itemsById = new Map(items.map((item) => [item.id, item]))
  const rows = batch.flatMap((id): TableRow[] => {
    const item = itemsById.get(id)
    const entry = queue.waitingPrices.get(id)

    return item && entry ? [{ item, price: entry.price }] : []
  })
  const added = rows.map(({ item }) => item.id)
  const [next, problems] = retryOrGiveUp(
    {
      ...queue,
      batchSize: MAX_BATCH_SIZE,
      idsInTable: new Set([...queue.idsInTable, ...added]),
      waitingPrices: removeFromWaiting(queue.waitingPrices, added),
    },
    batch.filter((id) => !itemsById.has(id)),
  )

  return [next, rows.length > 0 ? [{ type: "addRows", rows }, ...problems] : problems]
}

const splitOrReject = (queue: FetchQueue, batch: ItemIds): QueueResult => {
  if (batch.length === 1) {
    return [
      {
        ...queue,
        waitingPrices: removeFromWaiting(queue.waitingPrices, batch),
        rejectedIds: new Set([...queue.rejectedIds, ...batch]),
      },
      [
        {
          type: "logProblem",
          message: `The server rejected the id ${batch.join()}`,
        },
      ],
    ]
  }

  const middle = Math.ceil(batch.length / 2)
  const halves = [batch.slice(0, middle), batch.slice(middle)]

  return [{ ...queue, suspectBatches: [...halves, ...queue.suspectBatches] }, []]
}

const dropRefusedBatch = (queue: FetchQueue, batch: ItemIds): QueueResult => [
  { ...queue, waitingPrices: removeFromWaiting(queue.waitingPrices, batch) },
  [
    {
      type: "logProblem",
      message: `The server refused the request for ${batch.join(", ")}`,
    },
  ],
]

const failureHandlers: Readonly<Record<RequestFailure, typeof dropRefusedBatch>> = {
  temporary: retryWithFewer,
  invalidId: splitOrReject,
  refused: dropRefusedBatch,
}

const updateQueue = (queue: FetchQueue, event: QueueEvent): QueueResult => {
  if (event.type === "pricesReceived") {
    return receivePrices(queue, event.prices)
  }

  if (event.type === "requestAllowed") {
    return [{ ...queue, canRequest: true }, []]
  }

  if (queue.requestedIds.length === 0) {
    return [queue, []]
  }

  const idle = { ...queue, requestedIds: [] }

  return event.type === "itemsReceived"
    ? receiveItems(idle, queue.requestedIds, event.items)
    : failureHandlers[event.failure](idle, queue.requestedIds)
}

const planNextRequest = (queue: FetchQueue): QueueResult => {
  const [suspectBatch, ...suspectBatches] = queue.suspectBatches
  const ids = suspectBatch ?? [...queue.waitingPrices.keys()].slice(0, queue.batchSize)

  if (!queue.canRequest || queue.requestedIds.length > 0 || ids.length === 0) {
    return [queue, []]
  }

  return [
    { ...queue, canRequest: false, requestedIds: ids, suspectBatches },
    [{ type: "fetchItems", ids }],
  ]
}

export const handleQueueEvent = (queue: FetchQueue, event: QueueEvent): QueueResult => {
  const [applied, commands] = updateQueue(queue, event)
  const [next, requests] = planNextRequest(applied)

  return [next, [...commands, ...requests]]
}
