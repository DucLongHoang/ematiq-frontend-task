# Plan: live price table

Input: the task and the API specification. Reasons and history live in the decision log.

## Goal

A static React page with one table of food and drinks. Rows appear and prices change
as the server streams them. The table can be sorted and filtered by any column, stays
usable when the network or the data misbehaves, and renders only the cells that changed.

Done means: every formatting example in the task is reproduced exactly, the request limit
holds under failure as well as success, and a test shows that a price change renders
only that row's price and last-update cells.

## Constraints

Quoted from the task:

- "The application should query the HTTP server at most **once every 5 seconds**."
- "No table cell may be rendered again unless its value has changed."
- "Application must be written in **React** with **TypeScript**." (React >=18, TypeScript >=7)
- "Application should use state management."
- "Application should be resistant to errors."
- "If the item is not in the table, it will first get the price from the http API and then
  add it to the table with the correct price."
- "Ability to sort the table by any column."
- "Ability to filter the table by the content of any column. If the filter matches at least
  one column, the row will be displayed."
- "Table should not use pagination"
- "The result should be static files running in the browser. No SSR."

Facts about the server that shape the plan (observed, not only specified):

- The HTTP response has **no price**, despite the task's wording. The price can only come
  from the stream.
- There is no initial snapshot. An item is unknown until its first price message.
- Each message is a list of 1 to 5 price changes, sent roughly once every 1.2 s on average.
- One invalid id fails the whole request, and the error does not say which id it was.
- There are 144 items. In a 60 s sample, 94 of them were seen.

## Decisions

### Data flow

| Decision                                                                | Why                                                                 | Rejected                                                             |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------- |
| A new row takes its price from the stream                               | The HTTP response has none                                          | Waiting for a price over HTTP: it never arrives                      |
| A row appears only once its details have arrived                        | The task says details first, then add                               | Placeholder rows: they add renders and sort oddly                    |
| Item details and prices are stored separately                           | Details never change, prices always do, so a price can update alone | One merged record per item: every price change touches the whole row |
| Ids waiting for details keep only their latest price                    | An older price is never shown                                       | A list of every change: it grows and has to be replayed              |
| A price change for an item already being fetched updates the kept price | The row must appear with the correct price                          | Queueing the id again: a duplicate request                           |
| "Last update" is the time the latest price arrived                      | Messages carry no timestamp                                         | The time the row was added: wrong for prices that waited             |

### Requests

| Decision                                                                                                          | Why                                                                                        | Rejected                                                                |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Send at once if 5 s have passed since the last request started, otherwise wait and batch                          | First rows appear quickly and the limit still holds                                        | A fixed 5 s tick: up to 5 s of needless delay                           |
| Failed requests count against the limit                                                                           | Retries cannot break the 5 s rule                                                          | Immediate retry: breaks the constraint                                  |
| One request in flight at a time, abandoned after 10 s                                                             | A hung request cannot block the queue for long, and slow answers are kept                  | No timeout: no new rows for minutes; 5 s or less: slow answers are lost |
| On network errors, server errors, timeouts and unreadable responses, requeue the ids with their prices            | Nothing is lost                                                                            | Dropping the batch: items go missing until their next change            |
| Give up on an id after 3 failed attempts and log it; a later price change may queue it afresh                     | Stops endless retries without losing the item for good                                     | Unlimited retries; a permanent ban, which one outage could trigger      |
| After an invalid-id response, split the batch in half and retry each half until the bad id is alone, then drop it | One bad id in 60 takes up to about 12 requests instead of 60, and good halves appear early | One id at a time: simpler, but holds up new rows for minutes            |
| After any other failure, ask for half as many ids; after a success, for all of them again                         | One item that breaks the server, or a URL that is too long, does not block the others      | Repeating the same batch: it fails the same way every time              |
| Ask for at most 200 ids at once                                                                                   | Keeps the URL short enough for common servers                                              | No limit: the server refuses the URL                                    |
| Treat a redirect as a failure                                                                                     | Every followed redirect is another request                                                 | Following it: breaks the 5 s rule                                       |
| If a success response lacks some ids, add what came and requeue the rest                                          | Same rule: nothing is lost                                                                 | Treating it as a total failure                                          |
| Do not retry a "not found" or "method not allowed" response; log it                                               | It is a bug on our side, and repeating it cannot help                                      | Retrying: wastes request slots                                          |

### Resilience

| Decision                                                                                 | Why                                                                     | Rejected                                                        |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------- |
| Validate everything from the server where it enters; drop and log only the invalid entry | One bad entry must not cost the good ones                               | Trusting the types; rejecting the whole message                 |
| Drop items whose creation date is outside the years 1 to 9999                            | Dates near the limit of the date library crash the page while rendering | Catching the crash in the table: the row would still be missing |
| Give up on a connection that does not open within 10 s                                   | The browser may wait for minutes without an error                       | Waiting: the page looks fine and never fills                    |
| Reconnect the stream with growing delays, keep the table, show the connection status     | Old prices with a warning are more useful than an empty page            | Clearing the table; failing silently                            |

### Display

| Decision                                                             | Why                                                                          | Rejected                                              |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------- |
| A cell's "value" is the text it displays                             | Two prices that both show `56,12 Kč` look the same, so nothing should render | Comparing raw values: renders with no visible change  |
| Sorting moves rows and filtering hides them, without rendering cells | The cell values have not changed                                             | Rebuilding the visible rows: renders every cell       |
| Czech number and date formats, at most two decimals, no padding      | Matches every example in the task                                            | Always two decimals: `12 Kč` would become `12,00 Kč`  |
| Sort by the underlying value, not the displayed text                 | `31. 12.` and `23:59` do not sort as text                                    | Sorting by text                                       |
| Sort prices by currency, then amount                                 | The specification has no exchange rate                                       | Comparing amounts across currencies; inventing a rate |
| A cuisine code without a known flag is shown as text                 | `ENG` is in the data but is not a standard country code                      | Guessing a country                                    |

## Open questions

None. The six questions raised while planning are answered in the decision log.

## Risks

| Risk                                                                                          | Impact                                                                | Response                                                                                              |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Hidden renders from sorting, filtering or a shared parent                                     | Breaks an explicit requirement without visible symptoms               | Count renders per cell in tests, including during sort and filter                                     |
| Timer edge cases in the request limit                                                         | Breaks the other explicit requirement                                 | Keep the queue logic free of side effects; test it with controlled time                               |
| Finding a bad id uses several request slots                                                   | One bad id in a batch of 60 can hold up new rows for about 1 minute   | Accept: only a client bug triggers it. Many bad ids in one batch cost up to about two requests per id |
| Prices missed while disconnected are never resent                                             | A row can show an old price after reconnecting, until its next change | Show the status; "Last update" shows the price's age                                                  |
| The table starts empty and fills over minutes                                                 | It can look broken                                                    | Show an explicit waiting state                                                                        |
| Development data is narrow: all prices in CZK, every creation date is the server's start time | Euro, large amounts and older dates never appear by hand              | Cover them with the task's examples in tests                                                          |
| Flags do not render as images on some systems, notably Windows                                | Two letters appear instead of a flag                                  | Give each flag its country name as a label                                                            |

## Scope

In: the table, the behavior above, tests for the critical cases, a small end-to-end check and
continuous integration.

Out: architecture dependency checks, statecharts,
model-based UI tests, runtime monitors, fault-injection proxies, mutation testing.
