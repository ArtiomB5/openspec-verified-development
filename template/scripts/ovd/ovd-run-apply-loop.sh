#!/usr/bin/env bash
set -euo pipefail

CHANGE_ID="${1:?Specify change-id, e.g.: ./scripts/ovd/ovd-run-apply-loop.sh add-oauth2}"
: "${TEST_CMD:?Set TEST_CMD, e.g.: TEST_CMD=\"npm test\"}"
MAX_ITERS="${MAX_ITERS:-5}"
AGENT_CMD="${AGENT_CMD:-qwen -p}"
export OPENSPEC_CHANGE="$CHANGE_ID"
if [ ! -f "openspec/changes/${CHANGE_ID}/tasks.md" ]; then
  echo "FAIL: openspec/changes/${CHANGE_ID}/tasks.md not found — check the change-id."
  exit 1
fi

node scripts/ovd/hooks/ovd-validate-review.mjs

for i in $(seq 1 "$MAX_ITERS"); do
  echo "=== Iteration $i of $MAX_ITERS ($CHANGE_ID) ==="

  $AGENT_CMD "Execute the next unchecked item in openspec/changes/${CHANGE_ID}/tasks.md strictly according to specs/. If test-trace.jsonl exists in the root, apply Self-Debug first: explain in writing what the code does and why the external signal (test-trace.jsonl / LSP) indicates an error, then fix the code without altering existing assertions. Update checkboxes in tasks.md after edits." \
    || echo "agent CLI exited non-zero — continuing to the checks."

  GATES_OK=1
  node scripts/ovd/hooks/ovd-validate-review.mjs || { echo "validate-review gate failed — see FAIL lines above."; GATES_OK=0; }
  node scripts/ovd/hooks/ovd-check-ast-rules.mjs || { echo "ast-rules gate failed — see DRIFT/FAIL lines above."; GATES_OK=0; }

  if [ "$GATES_OK" = 1 ] && node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs && [ -f "openspec/changes/${CHANGE_ID}/tasks.md" ] && ! grep -qE '^\s*-\s*\[\s\]' "openspec/changes/${CHANGE_ID}/tasks.md"; then
    echo "SUCCESS: all tasks closed, tests and gates passed on iteration $i."
    exit 0
  fi

  echo "Tasks incomplete or tests failed — details in test-trace.jsonl, continuing to next iteration."
done

echo "STOP: reached MAX_ITERS=$MAX_ITERS. Inspect test-trace.jsonl and tasks.md."
exit 1
