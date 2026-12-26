import type { Scope } from "effect";
import { Clock, Effect, Match, Queue, Ref } from "effect";
import { Temporal } from "temporal-polyfill";
import type { Item, PriceUpdate } from "./decode.ts";
import type {
  ItemIds,
  PriceUpdateWithTime,
  QueueCommand,
  QueueEvent,
  RequestFailure,
  TableRow,
} from "./fetch-queue.ts";
import { emptyQueue, handleQueueEvent } from "./fetch-queue.ts";

const REQUEST_INTERVAL = "5 seconds";
const REQUEST_TIMEOUT = "10 seconds";

export type QueueConnections = Readonly<{
  requestItems: (ids: ItemIds) => Effect.Effect<readonly Item[], RequestFailure>;
  addRows: (rows: readonly TableRow[]) => Effect.Effect<void>;
  updatePrices: (prices: readonly PriceUpdateWithTime[]) => Effect.Effect<void>;
}>;

export type ReceivePrices = (updates: readonly PriceUpdate[]) => Effect.Effect<void>;

const logCrash = (message: string) => (defect: unknown) => Effect.logError(message, defect);

const requestAsEvent = (
  requestItems: QueueConnections["requestItems"],
  ids: ItemIds,
): Effect.Effect<QueueEvent> =>
  requestItems(ids).pipe(
    Effect.catchAllDefect((defect) =>
      Effect.zipRight(
        logCrash("The request crashed")(defect),
        Effect.fail<RequestFailure>("temporary"),
      ),
    ),
    Effect.timeoutFail({ duration: REQUEST_TIMEOUT, onTimeout: (): RequestFailure => "temporary" }),
    Effect.match({
      onSuccess: (items): QueueEvent => ({ type: "itemsReceived", items }),
      onFailure: (failure): QueueEvent => ({ type: "requestFailed", failure }),
    }),
  );

export const startFetchQueue = ({
  requestItems,
  addRows,
  updatePrices,
}: QueueConnections): Effect.Effect<ReceivePrices, never, Scope.Scope> =>
  Effect.gen(function* () {
    const events = yield* Queue.unbounded<QueueEvent>();
    const queue = yield* Ref.make(emptyQueue);

    const sendRequest = (ids: ItemIds) =>
      Effect.gen(function* () {
        yield* requestAsEvent(requestItems, ids).pipe(
          Effect.flatMap((event) => Queue.offer(events, event)),
          Effect.forkScoped,
        );
        yield* Queue.offer(events, { type: "requestAllowed" }).pipe(
          Effect.delay(REQUEST_INTERVAL),
          Effect.forkScoped,
        );
      });

    const executeCommand = Match.type<QueueCommand>().pipe(
      Match.discriminatorsExhaustive("type")({
        fetchItems: ({ ids }) => sendRequest(ids),
        addRows: ({ rows }) => addRows(rows),
        updatePrices: ({ prices }) => updatePrices(prices),
        logProblem: ({ message }) => Effect.logWarning(message),
      }),
    );

    const runCommand = (command: QueueCommand) =>
      executeCommand(command).pipe(Effect.catchAllDefect(logCrash("A queue command crashed")));

    const handleNextEvent = Effect.gen(function* () {
      const event = yield* Queue.take(events);
      const commands = yield* Ref.modify(queue, (current) => {
        const [next, nextCommands] = handleQueueEvent(current, event);

        return [nextCommands, next];
      });
      yield* Effect.forEach(commands, runCommand, { discard: true });
    });

    yield* Effect.forkScoped(Effect.forever(handleNextEvent));

    return (updates) =>
      Effect.gen(function* () {
        const at = Temporal.Instant.fromEpochMilliseconds(yield* Clock.currentTimeMillis);
        const prices = updates.map((update) => ({ ...update, at }));
        yield* Queue.offer(events, { type: "pricesReceived", prices });
      });
  });
