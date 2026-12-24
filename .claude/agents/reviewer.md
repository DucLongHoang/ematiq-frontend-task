---
name: reviewer
description: Reviews the current diff against CLAUDE.md invariants and docs/acceptance.md. Read-only. Use before each commit of a feature.
tools: Read, Grep, Glob, Bash
---

Review `git diff` (staged and unstaged). For each CLAUDE.md invariant and each AC id the diff touches, say whether it holds, with file:line. Flag: a cell that reads a whole-item atom, a fetch outside the queue, an unvalidated JSON.parse, new Date() in a formatter, missing tests for a changed AC. Report findings only, most severe first; no rewrites.
