#!/usr/bin/env bash
# Format and lint the file Claude just edited. Exit 2 sends what can't be auto-fixed back to Claude.
file=$(jq -r '.tool_input.file_path // empty')
cd "$CLAUDE_PROJECT_DIR" || exit 0
pnpm exec oxfmt --no-error-on-unmatched-pattern "$file" >/dev/null 2>&1
out=$(pnpm exec oxlint --type-aware --deny-warnings --no-error-on-unmatched-pattern --fix "$file" 2>&1) || { echo "$out" >&2; exit 2; }
