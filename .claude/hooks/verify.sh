#!/usr/bin/env bash
# stop_hook_active is true when Claude is already continuing because of this hook: don't loop forever
[ "$(jq -r '.stop_hook_active')" = "true" ] && exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
if ! out=$(pnpm typecheck 2>&1 && pnpm test 2>&1); then
  echo "$out" | tail -40 >&2
  exit 2
fi
