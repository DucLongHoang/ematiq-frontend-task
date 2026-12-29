import type { Scope } from "effect"
import { Effect, Queue } from "effect"
import { decodePriceMessage } from "./decode.ts"
import { keepValid } from "./keep-valid.ts"
import type { ReceivePrices } from "./queue-runner.ts"

const PRICES_URL = "ws://localhost:3000"
const MAX_WAIT_SECONDS = 30
const OPENING_TIMEOUT = "10 seconds"

export type ConnectionStatus = "connected" | "disconnected"

export type StreamConnections = Readonly<{
  receivePrices: ReceivePrices
  changeStatus: (status: ConnectionStatus) => Effect.Effect<void>
}>

type SocketEvent =
  | Readonly<{ type: "opened" }>
  | Readonly<{ type: "messageReceived"; data: unknown }>
  | Readonly<{ type: "closed" }>

const openSocket = (events: Queue.Enqueue<SocketEvent>) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const socket = new WebSocket(PRICES_URL)
      socket.addEventListener("open", () => events.unsafeOffer({ type: "opened" }))
      socket.addEventListener("message", ({ data }: MessageEvent<unknown>) =>
        events.unsafeOffer({ type: "messageReceived", data }),
      )
      socket.addEventListener("close", () => events.unsafeOffer({ type: "closed" }))

      return socket
    }),
    (socket) =>
      Effect.sync(() => {
        socket.close()
      }),
  )

const logCrash = (defect: unknown) => Effect.logError("The price stream crashed", defect)

const followConnection = ({ receivePrices, changeStatus }: StreamConnections) =>
  Effect.gen(function* () {
    const events = yield* Queue.unbounded<SocketEvent>()
    yield* openSocket(events)
    const nextEvent = Queue.take(events)
    const openingEvent = nextEvent.pipe(
      Effect.timeoutTo({
        duration: OPENING_TIMEOUT,
        onSuccess: (event) => event,
        onTimeout: (): SocketEvent => ({ type: "closed" }),
      }),
    )
    let wasOpened = false

    while (true) {
      const event = yield* wasOpened ? nextEvent : openingEvent

      if (event.type === "closed") {
        return wasOpened
      }

      if (event.type === "opened") {
        wasOpened = true
        yield* changeStatus("connected")
      } else {
        const message = decodePriceMessage(event.data)
        yield* receivePrices(yield* keepValid("the price stream", message))
      }
    }
  }).pipe(Effect.scoped)

export const startPriceStream = (
  connections: StreamConnections,
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* () {
    let failedAttempts = 0

    while (true) {
      const wasOpened = yield* followConnection(connections).pipe(
        Effect.catchAllDefect((defect) => Effect.as(logCrash(defect), false)),
      )
      yield* connections.changeStatus("disconnected").pipe(Effect.catchAllDefect(logCrash))
      failedAttempts = wasOpened ? 0 : failedAttempts
      yield* Effect.sleep(`${Math.min(2 ** failedAttempts, MAX_WAIT_SECONDS)} seconds`)
      failedAttempts += 1
    }
  }).pipe(Effect.forkScoped, Effect.asVoid)
