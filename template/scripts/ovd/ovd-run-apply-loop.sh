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

  mkdir -p .tmp
  ITER_LOG=".tmp/apply-iter-${i}.log"

  if ! $AGENT_CMD "Execute the next unchecked item in openspec/changes/${CHANGE_ID}/tasks.md strictly according to specs/. CIRCUIT BREAKER: if implementing the task requires modifying ANY file or contract consumer not listed in tasks.md and proposal.md Impact Map, STOP immediately without editing unlisted files, print 'SCOPE_DRIFT: <file>' and exit non-zero. If test-trace.jsonl exists in the root, apply Self-Debug first: explain in writing what the code does and why the external signal (test-trace.jsonl / LSP) indicates an error, then fix the code without altering existing assertions. Update checkboxes in tasks.md after edits." >"$ITER_LOG" 2>&1; then
    cat "$ITER_LOG"
    if grep -q "SCOPE_DRIFT:" "$ITER_LOG"; then
      echo "ABORT: unaccounted scope detected during apply. Run /openspec-update-change and /ovd-goldfish-review before resuming."
      exit 2
    fi
    echo "agent CLI exited non-zero — continuing to the checks."
  else
    cat "$ITER_LOG"
    if grep -q "SCOPE_DRIFT:" "$ITER_LOG"; then
      echo "ABORT: unaccounted scope detected during apply. Run /openspec-update-change and /ovd-goldfish-review before resuming."
      exit 2
    fi
  fi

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
