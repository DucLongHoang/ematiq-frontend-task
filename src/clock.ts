import type { Scope } from "effect"
import { Clock, Effect } from "effect"
import { Temporal } from "temporal-polyfill"

const MAX_WAIT_MS = 60_000

const readNow = Effect.map(Clock.currentTimeMillis, (milliseconds) =>
  Temporal.Instant.fromEpochMilliseconds(milliseconds).toZonedDateTimeISO(
    Temporal.Now.timeZoneId(),
  ),
)

const isSameDay = (a: Temporal.ZonedDateTime, b: Temporal.ZonedDateTime) =>
  a.startOfDay().equals(b.startOfDay())

const millisecondsToMidnight = (now: Temporal.ZonedDateTime) =>
  now.add({ days: 1 }).startOfDay().epochMilliseconds - now.epochMilliseconds

export const startClock = (
  changeNow: (now: Temporal.ZonedDateTime) => Effect.Effect<void>,
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* () {
    let shown = yield* readNow
    yield* changeNow(shown)

    const followDays = Effect.gen(function* () {
      while (true) {
        const now = yield* readNow

        if (!isSameDay(now, shown)) {
          shown = now
          yield* changeNow(now)
        }

        yield* Effect.sleep(Math.min(millisecondsToMidnight(now), MAX_WAIT_MS))
      }
    })
    yield* Effect.forkScoped(followDays)
  })
