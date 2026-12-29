import { Effect, Either, Fiber, Logger } from "effect"
import { HttpResponse, delay, http } from "msw"
import { setupServer } from "msw/node"
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest"
import { requestItems } from "./http.ts"

const ITEMS_URL = "http://localhost:3000/items"

const itemJson = (id: string) => ({
  id,
  name: `Name of ${id}`,
  type: "food",
  cuisineCountry: "CZE",
  createdAt: "2025-01-16T12:20:26.408Z",
})

const server = setupServer()

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" })
})

afterEach(() => {
  server.resetHandlers()
})

afterAll(() => {
  server.close()
})

const answerWith = (answer: () => Response) => {
  server.use(http.get(ITEMS_URL, answer))
}

const run = async (ids: readonly string[]) => {
  const logged: unknown[] = []
  const logger = Logger.replace(
    Logger.defaultLogger,
    Logger.make(({ message }) => logged.push(message)),
  )
  const result = await Effect.runPromise(
    requestItems(ids).pipe(Effect.either, Effect.provide(logger)),
  )

  return { result, logged: logged.flat() }
}

const idsOf = (result: Awaited<ReturnType<typeof run>>["result"]) =>
  Either.map(result, (items) => items.map(({ id }) => id))

describe("AC-03: at most one request per 5 seconds", () => {
  test("AC-03: all ids go into one request", async () => {
    const asked: string[][] = []
    server.use(
      http.get(ITEMS_URL, ({ request }) => {
        asked.push(new URL(request.url).searchParams.getAll("id"))

        return HttpResponse.json([itemJson("a"), itemJson("b & c")])
      }),
    )

    const { result, logged } = await run(["a", "b & c"])

    expect(asked).toEqual([["a", "b & c"]])
    expect(idsOf(result)).toEqual(Either.right(["a", "b & c"]))
    expect(logged).toEqual([])
  })
})

describe("AC-03: a redirect is not followed", () => {
  test("AC-03: the server gets one request and the items wait for the next one", async () => {
    let requests = 0
    answerWith(() => {
      requests += 1

      return HttpResponse.redirect(ITEMS_URL)
    })

    const { result } = await run(["a"])

    expect(requests).toBe(1)
    expect(result).toEqual(Either.left("temporary"))
  })
})

describe("AC-09: invalid data costs only itself", () => {
  test("AC-09: a malformed item is dropped and logged, and the others are kept", async () => {
    answerWith(() => HttpResponse.json([itemJson("a"), { id: "b" }, itemJson("c")]))

    const { result, logged } = await run(["a", "b", "c"])

    expect(idsOf(result)).toEqual(Either.right(["a", "c"]))
    expect(logged).toEqual([expect.stringContaining("entry 1")])
  })

  test("AC-09: an unreadable answer is logged and contains no items", async () => {
    answerWith(() => HttpResponse.html("<h1>Hello</h1>"))

    const { result, logged } = await run(["a"])

    expect(idsOf(result)).toEqual(Either.right([]))
    expect(logged).toHaveLength(1)
  })
})

describe("AC-10 and AC-11: the queue learns why a request failed", () => {
  test.each([
    ["AC-11", 400, "invalidId"],
    ["AC-10", 404, "refused"],
    ["AC-10", 405, "refused"],
    ["AC-10", 429, "temporary"],
    ["AC-10", 500, "temporary"],
    ["AC-10", 503, "temporary"],
  ])("%s: status %i means %s", async (_ac, status, failure) => {
    answerWith(() => new HttpResponse("<h1>Error</h1>", { status }))

    const { result } = await run(["a"])

    expect(result).toEqual(Either.left(failure))
  })

  test("AC-10: an unreachable server is a temporary failure", async () => {
    answerWith(() => HttpResponse.error())

    const { result } = await run(["a"])

    expect(result).toEqual(Either.left("temporary"))
  })

  test("AC-10: giving up on a request aborts it", async () => {
    const signals: AbortSignal[] = []
    server.use(
      http.get(ITEMS_URL, async ({ request }) => {
        signals.push(request.signal)
        await delay("infinite")
      }),
    )

    const fiber = Effect.runFork(requestItems(["a"]))
    await vi.waitFor(() => {
      expect(signals.map(({ aborted }) => aborted)).toEqual([false])
    })

    await Effect.runPromise(Fiber.interrupt(fiber))
    expect(signals.map(({ aborted }) => aborted)).toEqual([true])
  })
})
