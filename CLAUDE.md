# Live price table (Ematiq take-home)

React + TS7 SPA: food/drink prices streamed over WS, item data fetched over HTTP.
Spec: task.md, api-specification.md · Plan: docs/plan.md · ACs: docs/acceptance.md · Why: docs/decisions.md

## Invariants

1. A cell re-renders only when its displayed string changes (see docs/decisions.md).
2. At most one HTTP request per 5 s; all fetches go through src/data/fetch-queue.ts.
3. WS/HTTP input is decoded with Effect Schema at the boundary; invalid data is dropped and logged.
4. Pure core, side effects at the edges; immutable data.
5. "Now"/"today" are injected; formatters never read the clock.
6. Formatting uses the cached cs-CZ Intl formatters in src/format/.
7. data-server.mjs is read-only. Effect is v3: no v4 APIs.

Lint enforces no comments, no effects, no raw timers or clock, and network only in edge modules (see .oxlintrc.json).

## Workflow

- Read docs/plan.md and docs/acceptance.md before changing behavior.
- A behavior change starts with a test named after its AC id.
- A correction becomes a lint rule or a test, not a new line here.
- Small conventional commits, one concern each.
- US English everywhere: code, docs, commits (behavior, color, initialize).

## Commands

pnpm dev | pnpm typecheck | pnpm lint (oxlint, type-aware) | pnpm lint:fix | pnpm format | pnpm test | pnpm test:e2e | pnpm build
