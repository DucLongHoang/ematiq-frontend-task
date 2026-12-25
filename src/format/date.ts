import type { Temporal } from "temporal-polyfill";

/** The formatters stay in UTC and are given wall-clock time, so one set serves every time zone. */
const createFormatter = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("cs-CZ", { ...options, timeZone: "UTC" });

const minutes = createFormatter({ hour: "2-digit", minute: "2-digit" });
const seconds = createFormatter({ hour: "2-digit", minute: "2-digit", second: "2-digit" });
const dayAndMonth = createFormatter({ day: "numeric", month: "numeric" });
const fullDate = createFormatter({ day: "numeric", month: "numeric", year: "numeric" });

const formatRelativeTo =
  (today: Intl.DateTimeFormat) =>
  (at: Temporal.Instant, now: Temporal.ZonedDateTime): string => {
    const local = at.toZonedDateTimeISO(now.timeZoneId).toPlainDateTime();
    const wallClock = local.toZonedDateTime("UTC").epochMilliseconds;

    if (local.toPlainDate().equals(now.toPlainDate())) {
      return today.format(wallClock);
    }
    return (local.year === now.year ? dayAndMonth : fullDate).format(wallClock);
  };

/** `now` decides both what counts as today and the time zone shown. */
export const formatCreatedAt = formatRelativeTo(minutes);

/** `now` decides both what counts as today and the time zone shown. */
export const formatLastUpdate = formatRelativeTo(seconds);
