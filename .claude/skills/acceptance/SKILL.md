---
name: acceptance
description: Derive docs/acceptance.md from docs/plan.md and the prototype findings - only the critical cases, Given/When/Then, each with an AC id a test will carry.
---

Read docs/plan.md. Write at most ~12 criteria: the ones whose failure would fail the task (re-render rule, 5 s limit, formats, error resistance). Given/When/Then, observable behaviour only, ids AC-01.... No implementation details. Then list which test file will cover each id.
