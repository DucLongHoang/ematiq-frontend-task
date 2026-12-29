# Live price table

A static React page with one table of food and drinks. Prices arrive over a WebSocket, and the details of each item over HTTP.

## Run it

Tested with Node 24 and pnpm 12.

```sh
pnpm install
pnpm dev
```

Open http://localhost:5173. `pnpm dev` starts the page and the data server together.

Other commands: `pnpm build`, `pnpm test`, `pnpm lint`, and `pnpm test:e2e` (first run `pnpm exec playwright install --only-shell chromium`).

## How it works

```
WebSocket ──> decode ──> item in the table? ── yes ──> update its price and time
                                 │
                                 no
                                 ↓
                         wait in the queue ──> GET /items, at most every 5 s ──> add the row
```

**A cell renders only when its value changes.** The value is the text it shows: 56.123 and 56.124 both read `56,12 Kč`, so the price cell does not render. Each changing cell reads its own Jotai atom. Sorting and filtering render no cells. `src/table/render.test.tsx` counts the renders.

**At most one HTTP request every 5 seconds.** New items wait and share the next request. Retries wait their turn too, so they cannot break the limit.

**Errors.** Invalid entries are dropped and logged. After a failed request the next one asks for half as many items, so one bad item cannot block the others. After 3 failures an item waits for its next price change. If the server rejects a request with a 400, the batch is halved until the bad id is found. If the WebSocket closes, the rows stay, a notice appears and the page reconnects.

## Choices

- One filter box searches the displayed text of all columns and ignores case and accents.
- A changed price flashes. The task does not ask for it, but it makes changes easy to see.

The reasons are in [docs/decisions.md](docs/decisions.md), and the acceptance criteria with their tests in [docs/acceptance.md](docs/acceptance.md).

## Known limits

- The 5-second limit applies per browser tab, and a reload starts it again.
- Prices missed while disconnected are not sent again, so a row can show an old price until its next change.
- A WebSocket that stays open but goes silent shows no notice.
- Chrome and Edge on Windows may show two letters instead of a flag (not tested).

## Use of AI

I built this with Claude Code. I reviewed the changes and made the final decisions.
