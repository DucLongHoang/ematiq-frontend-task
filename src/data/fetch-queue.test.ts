import { FastCheck } from "effect";
import { Temporal } from "temporal-polyfill";
import { describe, expect, test } from "vitest";
import type { Item } from "./decode.ts";
import type { FetchQueue, QueueCommand, QueueEvent, PriceUpdateWithTime } from "./fetch-queue.ts";
import { emptyQueue, handleQueueEvent } from "./fetch-queue.ts";

const price = (id: string, amount = 1, second = 0): PriceUpdateWithTime => ({
  id,
  amount,
  currency: "CZK",
  at: Temporal.Instant.fromEpochMilliseconds(second * 1000),
});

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

const prices = (...received: PriceUpdateWithTime[]): QueueEvent => ({
  type: "pricesReceived",
  prices: received,
});
const items = (...ids: string[]): QueueEvent => ({ type: "itemsReceived", items: ids.map(item) });
const requestAllowed: QueueEvent = { type: "requestAllowed" };
const temporaryFailure: QueueEvent = { type: "requestFailed", failure: "temporary" };
const invalidId: QueueEvent = { type: "requestFailed", failure: "invalidId" };
const refused: QueueEvent = { type: "requestFailed", failure: "refused" };

const run = (events: readonly QueueEvent[], start: FetchQueue = emptyQueue) => {
  let queue = start;
  const steps: Array<readonly QueueCommand[]> = [];

  for (const event of events) {
    const [next, commands] = handleQueueEvent(queue, event);
    queue = next;
    steps.push(commands);
  }

  return { queue, steps, last: steps.at(-1) ?? [] };
};

const fetchOf = (...ids: string[]): QueueCommand => ({ type: "fetchItems", ids });

const fetchedIds = (commands: readonly QueueCommand[]) =>
  commands.flatMap((command) => (command.type === "fetchItems" ? [command.ids] : []));

const addedIds = (commands: readonly QueueCommand[]) =>
  commands.flatMap((command) =>
    command.type === "addRows" ? command.rows.map((row) => row.item.id) : [],
  );

const problems = (commands: readonly QueueCommand[]) =>
  commands.flatMap((command) => (command.type === "logProblem" ? [command.message] : []));

describe("AC-03: at most one request per 5 seconds", () => {
  test("AC-03: the first unknown item is requested at once", () => {
    expect(run([prices(price("a"))]).last).toEqual([fetchOf("a")]);
  });

  test("AC-03: items that arrive during the 5 seconds go out together afterwards", () => {
    const { steps } = run([
      prices(price("a")),
      items("a"),
      prices(price("b")),
      prices(price("c")),
      requestAllowed,
    ]);

    expect(steps.map(fetchedIds)).toEqual([[["a"]], [], [], [], [["b", "c"]]]);
  });

  test("AC-03: a request waits for the pending one, even after 5 seconds", () => {
    const { steps } = run([prices(price("a")), prices(price("b")), requestAllowed, items("a")]);

    expect(steps.map(fetchedIds)).toEqual([[["a"]], [], [], [["b"]]]);
  });

  test("AC-03: with nothing waiting no request is sent, then the next item goes at once", () => {
    const { steps } = run([prices(price("a")), items("a"), requestAllowed, prices(price("b"))]);

    expect(steps.map(fetchedIds)).toEqual([[["a"]], [], [], [["b"]]]);
  });

  test("AC-03: no order of events sends a request early or beside another", () => {
    const id = FastCheck.constantFrom("a", "b", "c", "d", "e");
    const event = FastCheck.oneof(
      FastCheck.array(id, { minLength: 1, maxLength: 5 }).map((ids) =>
        prices(...ids.map((each) => price(each))),
      ),
      FastCheck.subarray(["a", "b", "c", "d", "e"]).map((ids) => items(...ids)),
      FastCheck.constantFrom(requestAllowed, temporaryFailure, invalidId, refused),
    );

    FastCheck.assert(
      FastCheck.property(FastCheck.array(event, { maxLength: 60 }), (events) => {
        let canRequest = true;
        let isRequestPending = false;
        const { steps } = run(events);

        for (const [index, commands] of steps.entries()) {
          const type = events[index]?.type;
          canRequest ||= type === "requestAllowed";
          isRequestPending &&= type !== "itemsReceived" && type !== "requestFailed";

          for (const ids of fetchedIds(commands)) {
            expect({ canRequest, isRequestPending }).toEqual({
              canRequest: true,
              isRequestPending: false,
            });
            expect(ids.length).toBeGreaterThan(0);
            canRequest = false;
            isRequestPending = true;
          }
        }
      }),
    );
  });
});

describe("AC-04: a new item appears once, with its latest price", () => {
  test("AC-04: a row takes the last price that arrived before its details", () => {
    const { steps, last } = run([
      prices(price("a", 1, 1)),
      prices(price("a", 2, 2)),
      prices(price("a", 3, 3), price("a", 4, 3)),
      items("a"),
    ]);

    expect(steps.map(fetchedIds)).toEqual([[["a"]], [], [], []]);
    expect(last).toEqual([
      { type: "addRows", rows: [{ item: item("a"), price: price("a", 4, 3) }] },
    ]);
  });

  test("AC-04: a price for a queued item replaces the kept one", () => {
    const { last } = run([
      prices(price("a")),
      prices(price("b", 1, 1)),
      prices(price("b", 2, 2)),
      items("a"),
      requestAllowed,
      items("b"),
    ]);

    expect(last).toEqual([
      { type: "addRows", rows: [{ item: item("b"), price: price("b", 2, 2) }] },
    ]);
  });

  test("AC-04: a price for an item in the table updates it without a request", () => {
    const { last } = run([
      prices(price("a")),
      items("a"),
      requestAllowed,
      prices(price("a", 2, 2), price("b", 3, 2)),
    ]);

    expect(last).toEqual([{ type: "updatePrices", prices: [price("a", 2, 2)] }, fetchOf("b")]);
  });

  test("AC-04: items nobody asked for, and repeated items, add nothing", () => {
    expect(addedIds(run([prices(price("a")), items("a", "a", "z")]).last)).toEqual(["a"]);
  });
});

describe("AC-10: a failed request loses no items", () => {
  test("AC-10: the items go out again with newer ones and keep their latest price", () => {
    const { steps, last } = run([
      prices(price("a", 1, 1)),
      prices(price("a", 2, 2), price("b", 5, 2)),
      temporaryFailure,
      requestAllowed,
      items("a", "b"),
    ]);

    expect(steps.map(fetchedIds)).toEqual([[["a"]], [], [], [["a", "b"]], []]);
    expect(last).toEqual([
      {
        type: "addRows",
        rows: [
          { item: item("a"), price: price("a", 2, 2) },
          { item: item("b"), price: price("b", 5, 2) },
        ],
      },
    ]);
  });

  test("AC-10: a partial response adds what came and asks again for the rest", () => {
    const { steps } = run([prices(price("a"), price("b")), items("b"), requestAllowed]);

    expect(steps.map(addedIds)).toEqual([[], ["b"], []]);
    expect(steps.map(fetchedIds)).toEqual([[["a", "b"]], [], [["a"]]]);
  });

  test.each([
    ["failures", temporaryFailure],
    ["responses without the item", items()],
  ])("AC-10: after 3 %s an item waits for its next price", (_case, outcome) => {
    const attempt = [outcome, requestAllowed];
    const { queue, steps } = run([prices(price("a")), ...attempt, ...attempt, ...attempt]);

    expect(steps.flatMap(fetchedIds)).toHaveLength(3);
    expect(steps.flatMap(problems)).toEqual(["Gave up on a after 3 failed requests"]);
    expect(run([prices(price("a", 9))], queue).last).toEqual([fetchOf("a")]);
  });

  test("AC-10: a price that arrives between attempts does not restart the count", () => {
    const attempt = [prices(price("a", 2)), temporaryFailure, requestAllowed];
    const { steps } = run([prices(price("a")), ...attempt, ...attempt, ...attempt]);

    expect(steps.flatMap(fetchedIds)).toHaveLength(3);
    expect(steps.flatMap(problems)).toHaveLength(1);
  });

  test("AC-10: a refused request is logged and not repeated", () => {
    const { queue, steps } = run([prices(price("a")), refused, requestAllowed]);

    expect(steps.flatMap(fetchedIds)).toEqual([["a"]]);
    expect(steps.flatMap(problems)).toEqual(["The server refused the request for a"]);
    expect(run([prices(price("a", 9))], queue).last).toEqual([fetchOf("a")]);
  });
});

describe("AC-11: one invalid id does not block the others", () => {
  const answerUntilIdle = (start: FetchQueue, bad: ReadonlySet<string>) => {
    let queue = start;
    let ids = queue.requestedIds;
    const commands: QueueCommand[] = [];
    let requests = 0;

    while (ids.length > 0) {
      const answer = ids.some((id) => bad.has(id)) ? invalidId : items(...ids);
      const { queue: next, steps } = run([answer, requestAllowed], queue);
      queue = next;
      ids = queue.requestedIds;
      commands.push(...steps.flat());
      requests += 1;
    }

    return { queue, commands, retries: requests - 1 };
  };

  const batch = Array.from({ length: 60 }, (_, index) => `item-${index}`);
  const requested = run([prices(...batch.map((id) => price(id)))]).queue;

  test("AC-11: a rejected batch is split in half", () => {
    const { steps } = run([
      prices(...["a", "b", "c", "d"].map((id) => price(id))),
      invalidId,
      requestAllowed,
      items("a", "b"),
      requestAllowed,
    ]);

    expect(steps.flatMap(fetchedIds)).toEqual([
      ["a", "b", "c", "d"],
      ["a", "b"],
      ["c", "d"],
    ]);
  });

  test.each(["item-0", "item-29", "item-59"])(
    "AC-11: with %s invalid, the other 59 appear within 12 more requests",
    (bad) => {
      const { commands, retries } = answerUntilIdle(requested, new Set([bad]));

      expect(new Set(addedIds(commands))).toEqual(new Set(batch.filter((id) => id !== bad)));
      expect(problems(commands)).toEqual([`The server rejected the id ${bad}`]);
      expect(retries).toBeLessThanOrEqual(12);
    },
  );

  test("AC-11: several invalid ids are all found", () => {
    const bad = new Set(["item-3", "item-4", "item-50"]);
    const { commands } = answerUntilIdle(requested, bad);

    expect(addedIds(commands)).toHaveLength(57);
    expect(problems(commands)).toHaveLength(3);
  });

  test("AC-11: a rejected id is never requested again", () => {
    const { queue } = run([prices(price("bad")), invalidId, requestAllowed]);

    expect(run([prices(price("bad", 2), price("good"))], queue).last).toEqual([fetchOf("good")]);
  });

  test("AC-11: items that arrive during the search wait until it ends", () => {
    const { steps } = run([
      prices(price("a"), price("b")),
      invalidId,
      prices(price("c")),
      requestAllowed,
      items("a"),
      requestAllowed,
      invalidId,
      requestAllowed,
    ]);

    expect(steps.flatMap(fetchedIds)).toEqual([["a", "b"], ["a"], ["b"], ["c"]]);
  });
});
