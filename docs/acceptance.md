# Acceptance criteria

Only the cases whose failure would fail the task. Each test carries its AC id in its name.
"Render" means a table cell being rendered again after it first appeared.

## Rendering

### AC-01: a price change renders only what changed

- **Given** a table with several rows
- **When** a new price arrives for one item
- **Then** only that row's Price and Last update cells render, and each only if its displayed
  text changed
- **And** a new price that displays the same text, within the same displayed second, renders no cell

### AC-02: sorting and filtering render no cells

- **Given** a table with several rows
- **When** the user sorts by a column, or types a filter and clears it again
- **Then** rows move, hide and reappear, and no cell renders

### AC-13: a changed price flashes

- **Given** a table with several rows
- **When** a new price changes the text of one price cell
- **Then** that cell flashes once, and no other cell does
- **And** a price that displays the same text, a new row, sorting and filtering cause no flash

## Requests and data flow

### AC-03: at most one request per 5 seconds

- **Given** unknown items keep arriving
- **When** requests succeed, fail or time out, in any order
- **Then** any two requests start at least 5 s apart, and no two are in flight together
- **And** the first request is sent without waiting
- **And** a redirect counts as a failure and is not followed
- **And** a request asks for at most 200 items

### AC-04: a new item appears once, with its latest price

- **Given** an item that is not in the table
- **When** several prices arrive for it before its details do
- **Then** no row shows until the details arrive
- **And** then one row appears with the latest price and that price's arrival time
- **And** its details are requested only once

## Formats

### AC-05: prices

- **Given** the amounts in the task
- **When** they are displayed
- **Then** they read (spaces may be non-breaking):

| Amount    | Currency | Displayed       |
| --------- | -------- | --------------- |
| 12        | CZK      | `12 Kč`         |
| 4.2       | EUR      | `4,2 €`         |
| 0.69      | CZK      | `0,69 Kč`       |
| 56.123    | CZK      | `56,12 Kč`      |
| 1234      | CZK      | `1 234 Kč`      |
| 9876543.2 | EUR      | `9 876 543,2 €` |
| -0.001    | CZK      | `0 Kč`          |

### AC-06: dates

- **Given** a current date and time zone
- **When** a date is displayed
- **Then** it reads:

| Date falls     | Creation date  | Last update    |
| -------------- | -------------- | -------------- |
| today          | `23:59`        | `23:59:59`     |
| this year      | `31. 12.`      | `31. 12.`      |
| any other year | `31. 12. 2000` | `31. 12. 2000` |

- **And** when midnight passes with the page open, yesterday's times change to dates

## Table

### AC-07: sorting by any column

- **Given** a filled table
- **When** the user sorts by any of the seven columns, in either direction
- **Then** rows are ordered by the underlying value: dates by time, prices by currency and then amount
- **And** the order stays correct as new prices arrive

### AC-08: filtering by any column

- **Given** a filled table
- **When** the user types in the filter box
- **Then** exactly the rows with a match in at least one column show, all on one page
- **And** case, accents and the kind of space do not matter: `svickova` finds "Svíčková",
  and both `1 234` and `1234` find `1 234 Kč`
- **And** a cuisine matches by flag, country code or country name

### AC-14: an empty table says why

- **Given** the page is open
- **When** no item has arrived yet, or the filter matches no item
- **Then** the page says that it is waiting for prices, or that nothing matches
- **And** the message goes away as soon as a row shows

## Error resistance

### AC-09: invalid data costs only itself

- **Given** a working table
- **When** a message or response contains a malformed entry, or is not readable at all
- **Then** the malformed part is dropped and logged, valid entries beside it are applied,
  and later updates still work
- **And** a creation date outside the years 1 to 9999 counts as malformed
- **And** a huge name or price is cut off with "…" and does not widen the page

### AC-10: a failed request loses no items

- **Given** items waiting for their details
- **When** the request fails, hangs, or returns only some of the items
- **Then** the returned items appear, and the missing ones are requested again and appear with
  their latest price
- **And** after 3 failed attempts an item is no longer requested until its price changes again
- **And** after a failure the next request asks for half as many items, and after a success for
  all of them again, so an item that always fails does not block the others

### AC-11: one invalid id does not block the others

- **Given** a batch with one id the server rejects
- **When** the server refuses the whole batch
- **Then** every valid item still appears, the rejected id is logged and dropped,
  and AC-03 still holds

### AC-12: the stream reconnects

- **Given** a filled table
- **When** the stream disconnects
- **Then** the rows stay, the page shows that it is disconnected, and it reconnects on its own
- **And** after reconnecting, new prices are applied and the status clears
- **And** a connection that does not open within 10 s counts as disconnected

## Coverage

Planned test files. An AC is done when its test exists and passes.

| AC    | Test file                                                                                | Kind                                                                  |
| ----- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| AC-01 | `src/table/render.test.tsx`                                                              | Component, counts renders per cell                                    |
| AC-02 | `src/table/render.test.tsx`                                                              | Component, counts renders per cell                                    |
| AC-03 | `src/data/fetch-queue.test.ts`, `src/data/queue-runner.test.ts`                          | Unit, controlled time, one property test                              |
| AC-04 | `src/data/fetch-queue.test.ts`, `src/data/queue-runner.test.ts`                          | Unit; also `e2e/table.spec.ts`                                        |
| AC-05 | `src/format/price.test.ts`                                                               | Unit, the task's examples                                             |
| AC-06 | `src/format/date.test.ts`                                                                | Unit; midnight in `src/clock.test.ts` and `src/table/render.test.tsx` |
| AC-07 | `src/table/sort.test.ts`                                                                 | Unit; also `e2e/table.spec.ts`                                        |
| AC-08 | `src/table/filter.test.ts`                                                               | Unit; also `e2e/table.spec.ts`                                        |
| AC-09 | `src/data/decode.test.ts`, `src/data/http.test.ts`, `src/data/price-stream.test.ts`      | Unit; also `e2e/table.spec.ts`                                        |
| AC-10 | `src/data/fetch-queue.test.ts`, `src/data/queue-runner.test.ts`, `src/data/http.test.ts` | Unit, controlled time                                                 |
| AC-11 | `src/data/fetch-queue.test.ts`, `src/data/http.test.ts`                                  | Unit, controlled time                                                 |
| AC-12 | `src/data/price-stream.test.ts`, `src/messages.test.tsx`                                 | Fake socket, controlled time; component; also `e2e/table.spec.ts`     |
| AC-13 | `src/table/render.test.tsx`                                                              | Component, records the flashed cells                                  |
| AC-14 | `src/messages.test.tsx`                                                                  | Component                                                             |
