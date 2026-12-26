import type { Scope } from "effect";
import { Clock, Effect, Logger, TestClock, TestContext } from "effect";
import { Temporal } from "temporal-polyfill";
import { describe, expect, test } from "vitest";
import type { Item, PriceUpdate } from "./decode.ts";
import type { ItemIds, RequestFailure } from "./fetch-queue.ts";
import { startFetchQueue } from "./queue-runner.ts";

type Answer = (ids: ItemIds) => Effect.Effect<readonly Item[], RequestFailure>;

const price = (id: string, amount = 1): PriceUpdate => ({ id, amount, currency: "CZK" });

const item = (id: string): Item => ({
  id,
  name: `Name of ${id}`,
  type: "food",
  cuisineCountry: "CZE",
  createdAt: Temporal.Instant.fromEpochMilliseconds(0),
  isVegetarian: false,
  isVegan: false,
  isAlcoholic: false,
});

const succeed: Answer = (ids) => Effect.succeed(ids.map(item));
const slow: Answer = (ids) => Effect.delay(succeed(ids), "3 seconds");
const verySlow: Answer = (ids) => Effect.delay(succeed(ids), "7 seconds");
const hang: Answer = () => Effect.never;
const fail: Answer = () => Effect.fail("temporary");
const crash: Answer = () => Effect.die("a bug in the request code");

const startWorld = (answers: readonly Answer[] = []) =>
  Effect.gen(function* () {
    const requests: Array<{ second: number; ids: ItemIds }> = [];
    const ended: number[] = [];
    const rows: Array<{ id: string; amount: number; pricedAt: number; addedAt: number }> = [];
    const updates: Array<{ id: string; amount: number; pricedAt: number }> = [];
    const pending = { now: 0, most: 0 };
    const second = Effect.map(Clock.currentTimeMillis, (milliseconds) => milliseconds / 1000);

    const receivePrices = yield* startFetchQueue({
      requestItems: (ids) =>
        Effect.gen(function* () {
          requests.push({ second: yield* second, ids });
          pending.now += 1;
          pending.most = Math.max(pending.most, pending.now);

          return yield* (answers[requests.length - 1] ?? succeed)(ids);
        }).pipe(
          Effect.ensuring(
            Effect.map(second, (now) => {
              pending.now -= 1;
              ended.push(now);
            }),
          ),
        ),
      addRows: (added) =>
        Effect.map(second, (addedAt) => {
          for (const row of added) {
            const { amount, at } = row.price;
            rows.push({
              id: row.item.id,
              amount,
              pricedAt: at.epochMilliseconds / 1000,
              addedAt,
            });
          }
        }),
      updatePrices: (changed) =>
        Effect.sync(() => {
          for (const { id, amount, at } of changed) {
            updates.push({ id, amount, pricedAt: at.epochMilliseconds / 1000 });
          }
        }),
    });

    const receive = (...prices: PriceUpdate[]) =>
      Effect.zipRight(receivePrices(prices), TestClock.adjust(0));

    return { requests, ended, rows, updates, pending, receive };
  });

const silent = Logger.remove(Logger.defaultLogger);

const simulate = (scenario: Effect.Effect<void, never, Scope.Scope>) =>
  Effect.runPromise(
    scenario.pipe(Effect.scoped, Effect.provide([TestContext.TestContext, silent])),
  );

describe("AC-03: at most one request per 5 seconds", () => {
  test("AC-03: with a new item every second, requests start 5 s apart", () =>
    simulate(
      Effect.gen(function* () {
        const { requests, receive } = yield* startWorld();

        for (let index = 0; index < 11; index += 1) {
          yield* receive(price(`item-${index}`));
          yield* TestClock.adjust("1 second");
        }

        expect(requests).toEqual([
          { second: 0, ids: ["item-0"] },
          { second: 5, ids: ["item-1", "item-2", "item-3", "item-4"] },
          { second: 10, ids: ["item-5", "item-6", "item-7", "item-8", "item-9"] },
        ]);
      }),
    ));

  test("AC-03: the next request is allowed at 5 s and not before", () =>
    simulate(
      Effect.gen(function* () {
        const { requests, receive } = yield* startWorld();

        yield* receive(price("a"));
        yield* receive(price("b"));
        yield* TestClock.adjust("4999 millis");
        expect(requests).toHaveLength(1);

        yield* TestClock.adjust("1 millis");
        expect(requests).toEqual([
          { second: 0, ids: ["a"] },
          { second: 5, ids: ["b"] },
        ]);
      }),
    ));

  test("AC-03: after a quiet period a new item is requested at once", () =>
    simulate(
      Effect.gen(function* () {
        const { requests, receive } = yield* startWorld();

        yield* receive(price("a"));
        yield* TestClock.adjust("12 seconds");
        yield* receive(price("b"));

        expect(requests.map(({ second }) => second)).toEqual([0, 12]);
      }),
    ));

  test("AC-03: failures, crashes and timeouts neither speed up requests nor overlap them", () =>
    simulate(
      Effect.gen(function* () {
        const { requests, pending, receive } = yield* startWorld([fail, hang, slow, crash, hang]);

        for (let index = 0; index < 39; index += 1) {
          yield* receive(price(`item-${index}`));
          yield* TestClock.adjust("1 second");
        }

        const starts = requests.map(({ second }) => second);
        expect(starts).toEqual([0, 5, 15, 20, 25, 35]);
        expect(pending.most).toBe(1);
      }),
    ));

  test("AC-03: an answer after 7 s is kept, and the next request waits for it", () =>
    simulate(
      Effect.gen(function* () {
        const { requests, rows, pending, receive } = yield* startWorld([verySlow]);

        yield* receive(price("a"));
        yield* receive(price("b"));
        yield* TestClock.adjust("7 seconds");

        expect(requests).toEqual([
          { second: 0, ids: ["a"] },
          { second: 7, ids: ["b"] },
        ]);
        expect(rows.map(({ id, addedAt }) => ({ id, addedAt }))).toEqual([
          { id: "a", addedAt: 7 },
          { id: "b", addedAt: 7 },
        ]);
        expect(pending.most).toBe(1);
      }),
    ));
});

describe("AC-04: a new item appears once, with its latest price", () => {
  test("AC-04: the row has the time its latest price arrived, not the time it was added", () =>
    simulate(
      Effect.gen(function* () {
        const { rows, receive } = yield* startWorld([slow]);

        yield* receive(price("a", 1));
        yield* TestClock.adjust("2 seconds");
        yield* receive(price("a", 2));
        yield* TestClock.adjust("1 second");

        expect(rows).toEqual([{ id: "a", amount: 2, pricedAt: 2, addedAt: 3 }]);
      }),
    ));

  test("AC-04: later prices update the row without a request", () =>
    simulate(
      Effect.gen(function* () {
        const { requests, rows, updates, receive } = yield* startWorld();

        yield* receive(price("a", 1));
        yield* TestClock.adjust("7 seconds");
        yield* receive(price("a", 2));

        expect(updates).toEqual([{ id: "a", amount: 2, pricedAt: 7 }]);
        expect(rows).toHaveLength(1);
        expect(requests).toHaveLength(1);
      }),
    ));
});

describe("AC-10: a failed request loses no items", () => {
  test("AC-10: a request without an answer is canceled after 10 s and repeated", () =>
    simulate(
      Effect.gen(function* () {
        const { requests, ended, rows, receive } = yield* startWorld([hang]);

        yield* receive(price("a", 1));
        yield* TestClock.adjust("9 seconds");
        yield* receive(price("a", 2));
        yield* TestClock.adjust("999 millis");
        expect(ended).toEqual([]);

        yield* TestClock.adjust("1 millis");
        expect(ended[0]).toBe(10);
        expect(requests.map(({ second }) => second)).toEqual([0, 10]);
        expect(rows).toEqual([{ id: "a", amount: 2, pricedAt: 9, addedAt: 10 }]);
      }),
    ));

  test.each([
    ["fails", fail],
    ["crashes", crash],
  ])("AC-10: a request that %s is repeated 5 s after it started", (_case, answer) =>
    simulate(
      Effect.gen(function* () {
        const { rows, receive } = yield* startWorld([answer]);

        yield* receive(price("a"));
        yield* TestClock.adjust("5 seconds");

        expect(rows).toEqual([{ id: "a", amount: 1, pricedAt: 0, addedAt: 5 }]);
      }),
    ),
  );

  test("AC-10: giving up on an item is logged", () => {
    const logged: unknown[] = [];
    const logger = Logger.replace(
      Logger.defaultLogger,
      Logger.make(({ message }) => logged.push(message)),
    );

    return simulate(
      Effect.gen(function* () {
        const { requests, receive } = yield* startWorld([fail, fail, fail]);

        yield* receive(price("a"));
        yield* TestClock.adjust("30 seconds");

        expect(requests).toHaveLength(3);
        expect(logged.flat()).toEqual(["Gave up on a after 3 failed requests"]);
      }).pipe(Effect.provide(logger)),
    );
  });
});

describe("AC-09: a crash costs only itself", () => {
  test("AC-09: after the table fails to take a row, later items still work", () =>
    simulate(
      Effect.gen(function* () {
        const added: string[] = [];
        const receivePrices = yield* startFetchQueue({
          requestItems: succeed,
          updatePrices: () => Effect.void,
          addRows: (rows) =>
            Effect.sync(() => {
              if (rows.some((row) => row.item.id === "a")) {
                throw new Error("a bug in the table");
              }

              added.push(...rows.map((row) => row.item.id));
            }),
        });

        yield* receivePrices([price("a")]);
        yield* TestClock.adjust("1 second");
        yield* receivePrices([price("b")]);
        yield* TestClock.adjust("5 seconds");

        expect(added).toEqual(["b"]);
      }),
    ));
});

describe("Stopping", () => {
  test("closing the scope cancels the pending request and sends no more", () =>
    simulate(
      Effect.gen(function* () {
        const world = yield* Effect.scoped(
          Effect.gen(function* () {
            const started = yield* startWorld([hang]);
            yield* started.receive(price("a"));
            yield* TestClock.adjust("1 second");

            return started;
          }),
        );

        expect(world.ended).toEqual([1]);
        yield* TestClock.adjust("20 seconds");
        expect(world.requests).toHaveLength(1);
      }),
    ));
});
