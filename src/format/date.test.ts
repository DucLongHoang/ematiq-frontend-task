import { Temporal } from "temporal-polyfill";
import { describe, expect, test } from "vitest";
import { formatCreatedAt, formatLastUpdate } from "./date.ts";

const prague = (local: string) =>
  Temporal.PlainDateTime.from(local).toZonedDateTime("Europe/Prague");

const now = prague("2026-12-31T23:59:59");

const viewedFrom = (timeZone: string) =>
  Temporal.Instant.from("2026-06-15T23:45:00Z").toZonedDateTimeISO(timeZone);

describe("AC-06: dates", () => {
  test.each([
    ["today", "2026-12-31T23:59:59", "23:59", "23:59:59"],
    ["the first second of today", "2026-12-31T00:00:00", "00:00", "00:00:00"],
    ["today, single digits", "2026-12-31T09:05:07", "09:05", "09:05:07"],
    ["yesterday", "2026-12-30T23:59:59", "30. 12.", "30. 12."],
    ["the first day of this year", "2026-01-01T00:00:00", "1. 1.", "1. 1."],
    ["last year", "2025-12-31T23:59:59", "31. 12. 2025", "31. 12. 2025"],
    ["the same day in another year", "2000-12-31T12:00:00", "31. 12. 2000", "31. 12. 2000"],
  ])("AC-06: %s", (_case, local, createdAt, lastUpdate) => {
    const at = prague(local).toInstant();
    expect(formatCreatedAt(at, now)).toBe(createdAt);
    expect(formatLastUpdate(at, now)).toBe(lastUpdate);
  });

  test("AC-06: a time becomes a date when midnight passes", () => {
    const at = now.toInstant();
    expect(formatLastUpdate(at, now.add({ seconds: 1 }))).toBe("31. 12. 2026");
  });

  test("AC-06: today and the displayed time follow the time zone of now", () => {
    const at = Temporal.Instant.from("2026-06-15T23:30:00Z");

    expect(formatCreatedAt(at, viewedFrom("Europe/Prague"))).toBe("01:30");
    expect(formatCreatedAt(at, viewedFrom("America/New_York"))).toBe("19:30");
  });
});
