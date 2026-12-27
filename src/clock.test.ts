import { Effect, TestClock, TestContext } from "effect"
import { Temporal } from "temporal-polyfill"
import { afterEach, expect, test, vi } from "vitest"
import { startClock } from "./clock.ts"

const { timeZone } = new Intl.DateTimeFormat().resolvedOptions()

afterEach(() => {
  vi.unstubAllEnvs()
})

const run = (start: string) =>
  Effect.gen(function* () {
    const days: string[] = []
    const startedAt = Temporal.PlainDateTime.from(start).toZonedDateTime(timeZone)
    yield* TestClock.setTime(startedAt.epochMilliseconds)
    yield* startClock((now) =>
      Effect.sync(() => {
        expect(now.timeZoneId).toBe(timeZone)
        days.push(now.toPlainDate().toString())
      }),
    )
    yield* TestClock.adjust(0)

    return days
  })

test("AC-06: today changes exactly at midnight", () =>
  Effect.gen(function* () {
    const days = yield* run("2026-12-31T23:58:30")
    expect(days).toEqual(["2026-12-31"])

    yield* TestClock.adjust("89999 millis")
    expect(days).toEqual(["2026-12-31"])

    yield* TestClock.adjust("1 millis")
    expect(days).toEqual(["2026-12-31", "2027-01-01"])

    yield* TestClock.adjust("10 minutes")
    expect(days).toHaveLength(2)
  }).pipe(Effect.scoped, Effect.provide(TestContext.TestContext), Effect.runPromise))

test("AC-06: a new time zone is noticed within a minute, even on the same day", () =>
  Effect.gen(function* () {
    vi.stubEnv("TZ", "Europe/Prague")
    const reported: string[] = []
    const noon = Temporal.ZonedDateTime.from("2026-12-31T12:00[Europe/Prague]")
    yield* TestClock.setTime(noon.epochMilliseconds)
    yield* startClock((now) =>
      Effect.sync(() => {
        reported.push(now.toString({ smallestUnit: "minute", offset: "never" }))
      }),
    )
    yield* TestClock.adjust("5 minutes")
    expect(reported).toEqual(["2026-12-31T12:00[Europe/Prague]"])

    vi.stubEnv("TZ", "Europe/London")
    yield* TestClock.adjust("1 minute")
    expect(reported).toEqual(["2026-12-31T12:00[Europe/Prague]", "2026-12-31T11:06[Europe/London]"])
  }).pipe(Effect.scoped, Effect.provide(TestContext.TestContext), Effect.runPromise))
