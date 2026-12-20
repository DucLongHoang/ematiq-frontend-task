#!/usr/bin/env bash
file=$(jq -r '.tool_input.file_path // empty')
case "$file" in *.ts|*.tsx|*.json|*.css) ;; *) exit 0 ;; esac
cd "$CLAUDE_PROJECT_DIR" || exit 0
if ! out=$(pnpm exec biome check --write "$file" 2>&1); then
  echo "$out" >&2
  exit 2
fi
