# Decision log

Product and data-flow decisions, with rejected alternatives, are in [plan.md](plan.md).
This file holds answered questions and technical decisions. Newest last.

## Answered by probing the data server (2026-12-25)

- **Where does a new row's price come from?** The WebSocket. The `/items` response has no price,
  although the task says it does.
- **What does a WS message look like?** An array of 1–5 `[id, price, currency]` tuples. The spec's
  "tuple of three elements" describes one entry. Every 600 ms there is a 50% chance to send;
  a draw of zero items sends nothing. 47 messages arrived in 60 s.
- **What do prices look like?** Base price ± up to 1.00 in steps of 0.01, all CZK. Floating-point
  addition can leave extra digits.
- **What are real `createdAt` values?** The server's start time for every item, so always "today"
  on a fresh server. Other date formats need test data.
- **What do errors look like?** Unknown id: 400. No id: 404. Non-GET: 405. All `text/html`.
  The 400 does not name the bad id.
- **Which cuisine codes lack a flag?** Only `ENG`, which is not ISO 3166-1 alpha-3.
  It is shown as text.

## Answered open questions (2026-12-25)

- **One filter box or one per column?** One box over all columns, as "matches at least one
  column" suggests.
- **What does the filter match?** The displayed text, ignoring case, accents and the kind of
  space, so `1 234` matches a price. Spaces between digits are optional, so `1234` matches it too.
  For cuisine: the flag, code and country name.
- **Do rows move while prices stream in?** Yes, so the sort order is always true. The cost is
  rows jumping when sorted by price or last update.
- **Which tags does a vegan item get?** Every tag whose flag is set, so usually both
  "Vegetarian" and "Vegan". It mirrors the API, and filtering by "vegetarian" finds vegan items.
- **What happens to dates at midnight?** "Today" advances while the page is open, and only date
  cells whose text changes render. Dates use the browser's time zone.
- **Is the 5 s limit per tab or per browser?** Per tab. Two tabs, or a quick reload, can together
  exceed one request per 5 s.

## Technical decisions

- **A cell's value is its formatted string.** One atom per id; each cell reads a derived atom
  holding its string, so an equal string causes no render. Rows are memoized and keyed by id.
- **A changed price flashes from the atom, not from CSS.** The price cell subscribes to its text
  atom and calls `cell.animate`, so there is no extra render, state or timer. A CSS animation
  restarted by `key` also plays when a row appears, moves in a sort or returns from a filter.
- **The fetch queue is a pure function**, `(state, event) → [state, commands]`. Timers and fetch
  live at the edge in Effect. Tested with `TestClock`, plus at most one property test.
- **Timers, timeouts and "now" go through Effect, not raw timers or Vitest fake timers.**
  `Effect.sleep`, `Effect.timeout` and `Clock` are canceled together when the fiber is interrupted
  (the timeout aborts the fetch), so there are no timer ids or `AbortController`s to clean up by
  hand. `TestClock` moves time per test without replacing globals. Plain TS works for one timer;
  the gate, request timeouts and WS reconnect would each repeat that cleanup.
- **Lint bans enforce the boundaries:** `useEffect`, raw timers, `Date`, `JSON.parse`, reading
  the clock, and `fetch`/`WebSocket` outside edge modules (`src/data/http.ts`,
  `src/data/price-stream.ts`, `src/clock.ts`). Rules in prose drift; checks don't.
- **No comments.** Names, small functions and tests carry the meaning. A local oxlint rule
  (`lint/no-comments.mjs`) allows only tool directives, so the after-edit hook rejects the rest.
- **Blank lines around blocks and before `return`** come from a lint rule, because oxfmt has no
  option for them. `pnpm lint:fix` adds the missing ones.
- **Size and complexity caps:** complexity 10, nesting depth 3, 3 parameters, 50 lines per
  function, 300 per file (ESLint's defaults, McCabe's 10). `type` over `interface`, no `any`,
  no `!`, exhaustive switches, strict compiler flags (`noUncheckedIndexedAccess` and others).
  The compiler takes what it can check; lint takes the rest.
- **Conventional commits** are checked by `.githooks/commit-msg`, wired by `pnpm install`
  (`prepare`). A zero-dependency shell check instead of commitlint and husky.
- **Test scope:** formatter tests from the task's examples, `TestClock` queue tests, Profiler
  render tests, 1–2 Playwright tests, GitHub Actions CI. The acceptance doc maps ACs to tests.
- **No decimal library.** Prices are displayed and compared, never calculated with, and `Intl`
  rounds to two decimals. Revisit if the app starts adding or converting amounts.
- **Dates use Temporal through `temporal-polyfill`.** "Now" is a zoned date-time passed in, so it
  carries both today's date and the time zone. `Intl` produces the Czech text.
- **An id the server rejects on its own is never requested again** in that session. Unlike a failed
  request, a rejection is about the id itself, and asking again would fail every batch it joins.
- **Rows stay in order of arrival until the first click on a header**, and equal rows keep that
  order in both directions. The task names no default order, and picking a column would guess one.
- **Text sorts in English alphabetical order**, because the names are English; only numbers and
  dates follow Czech rules, where `Ch` would come after `H`. Cuisines sort by country name, not
  code, because the name is what people look for.
