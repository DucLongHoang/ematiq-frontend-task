import type { Scope } from "effect"
import { Effect, Logger, TestClock, TestContext } from "effect"
import { afterEach, describe, expect, test, vi } from "vitest"
import type { PriceUpdate } from "./decode.ts"
import type { ConnectionStatus } from "./price-stream.ts"
import { startPriceStream } from "./price-stream.ts"

class FakeSocket extends EventTarget {
  isClosed = false

  open() {
    this.dispatchEvent(new Event("open"))
  }

  send(data: unknown) {
    this.dispatchEvent(new MessageEvent("message", { data }))
  }

  disconnect() {
    this.dispatchEvent(new Event("error"))
    this.dispatchEvent(new Event("close"))
  }

  close() {
    this.isClosed = true
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

const settle = TestClock.adjust(0)

const startWorld = (changeStatus?: () => void) =>
  Effect.gen(function* () {
    const sockets: FakeSocket[] = []
    const openedAt: number[] = []
    const statuses: ConnectionStatus[] = []
    const received: PriceUpdate[] = []
    const clock = yield* Effect.clock

    vi.stubGlobal(
      "WebSocket",
      class extends FakeSocket {
        constructor() {
          super()
          sockets.push(this)
          openedAt.push(clock.unsafeCurrentTimeMillis() / 1000)
        }
      },
    )

    yield* startPriceStream({
      receivePrices: (updates) =>
        Effect.sync(() => {
          received.push(...updates)
        }),
      changeStatus: (status) =>
        Effect.sync(() => {
          statuses.push(status)
          changeStatus?.()
        }),
    })
    yield* settle

    const act = (action: (socket: FakeSocket) => void) =>
      Effect.zipRight(
        Effect.sync(() => {
          const socket = sockets.at(-1)

          if (!socket) {
            throw new Error("No socket was opened")
          }

          action(socket)
        }),
        settle,
      )

    return { sockets, openedAt, statuses, received, act }
  })

const simulate = async (scenario: Effect.Effect<void, never, Scope.Scope>) => {
  const logged: unknown[] = []
  const logger = Logger.replace(
    Logger.defaultLogger,
    Logger.make(({ message }) => logged.push(message)),
  )
  await Effect.runPromise(
    scenario.pipe(Effect.scoped, Effect.provide([TestContext.TestContext, logger])),
  )

  return logged.flat()
}

describe("AC-12: the stream reconnects", () => {
  test("AC-12: after a disconnect it reconnects, and new prices arrive again", () =>
    simulate(
      Effect.gen(function* () {
        const { sockets, statuses, received, act } = yield* startWorld()

        yield* act((socket) => {
          socket.open()
          socket.send('[["a", 1, "CZK"]]')
        })
        expect(statuses).toEqual(["connected"])

        yield* act((socket) => {
          socket.disconnect()
        })
        expect(statuses).toEqual(["connected", "disconnected"])
        expect(sockets).toHaveLength(1)

        yield* TestClock.adjust("1 second")
        yield* act((socket) => {
          socket.open()
          socket.send('[["b", 2, "EUR"]]')
        })

        expect(sockets).toHaveLength(2)
        expect(statuses).toEqual(["connected", "disconnected", "connected"])
        expect(received).toEqual([
          { id: "a", amount: 1, currency: "CZK" },
          { id: "b", amount: 2, currency: "EUR" },
        ])
      }),
    ))

  test("AC-12: while the server is down, the waits grow from 1 s to at most 30 s", () =>
    simulate(
      Effect.gen(function* () {
        const { openedAt, act } = yield* startWorld()

        for (const wait of [1, 2, 4, 8, 16, 30, 30]) {
          yield* act((socket) => {
            socket.disconnect()
          })
          yield* TestClock.adjust(wait * 1000)
        }

        expect(openedAt).toEqual([0, 1, 3, 7, 15, 31, 61, 91])
      }),
    ))

  test("AC-12: a connection that does not open within 10 s is given up", () =>
    simulate(
      Effect.gen(function* () {
        const { sockets, statuses, openedAt } = yield* startWorld()

        yield* TestClock.adjust("9999 millis")
        expect(statuses).toEqual([])

        yield* TestClock.adjust("1 millis")
        expect(statuses).toEqual(["disconnected"])
        expect(sockets[0]?.isClosed).toBe(true)

        yield* TestClock.adjust("1 second")
        expect(openedAt).toEqual([0, 11])
      }),
    ))

  test("AC-12: an open connection may stay quiet for longer than 10 s", () =>
    simulate(
      Effect.gen(function* () {
        const { sockets, statuses, act } = yield* startWorld()

        yield* act((socket) => {
          socket.open()
        })
        yield* TestClock.adjust("1 minute")

        expect(sockets).toHaveLength(1)
        expect(statuses).toEqual(["connected"])
      }),
    ))

  test("AC-12: a successful connection makes the next wait short again", () =>
    simulate(
      Effect.gen(function* () {
        const { openedAt, act } = yield* startWorld()

        yield* act((socket) => {
          socket.disconnect()
        })
        yield* TestClock.adjust("1 second")
        yield* act((socket) => {
          socket.disconnect()
        })
        yield* TestClock.adjust("2 seconds")
        yield* act((socket) => {
          socket.open()
          socket.disconnect()
        })
        yield* TestClock.adjust("1 second")

        expect(openedAt).toEqual([0, 1, 3, 4])
      }),
    ))
})

describe("AC-09: invalid data costs only itself", () => {
  test("AC-09: malformed parts are dropped and logged, and later prices still arrive", async () => {
    const logged = await simulate(
      Effect.gen(function* () {
        const { sockets, received, act } = yield* startWorld()

        yield* act((socket) => {
          socket.open()
          socket.send('[["a", 1, "CZK"], ["b", "free", "CZK"]]')
          socket.send("not json")
          socket.send(new ArrayBuffer(4))
          socket.send('[["c", 3, "CZK"]]')
        })

        expect(received.map(({ id }) => id)).toEqual(["a", "c"])
        expect(sockets).toHaveLength(1)
      }),
    )

    expect(logged).toHaveLength(3)
    expect(logged[0]).toContain("entry 1")
  })

  test("AC-09: a crash is logged, and the stream still reconnects", async () => {
    const logged = await simulate(
      Effect.gen(function* () {
        const { sockets, statuses, act } = yield* startWorld(() => {
          throw new Error("a bug in the page")
        })

        yield* act((socket) => {
          socket.open()
        })
        expect(sockets[0]?.isClosed).toBe(true)

        yield* TestClock.adjust("1 second")
        expect(sockets).toHaveLength(2)
        expect(statuses).toEqual(["connected", "disconnected"])
      }),
    )

    expect(logged).toContain("The price stream crashed")
  })
})

describe("Stopping", () => {
  test("closing the scope closes the socket and does not reconnect", () =>
    simulate(
      Effect.gen(function* () {
        const { sockets } = yield* Effect.scoped(startWorld())

        expect(sockets.map(({ isClosed }) => isClosed)).toEqual([true])
        yield* TestClock.adjust("1 minute")
        expect(sockets).toHaveLength(1)
      }),
    ))
})
