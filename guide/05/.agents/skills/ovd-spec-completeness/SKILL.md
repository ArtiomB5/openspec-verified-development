---
name: ovd-spec-completeness
description: 1-to-1 verification of REQ-XXX coverage in code and tests before commit.
---
# Core Mandates
- Never mark a requirement covered without directly inspecting the code and test via LSP / `read_file`.
- Do NOT modify or weaken existing test assertions.
- Make independent file reads in parallel; update `tasks.md` sequentially after checks complete.

# Primary Workflows
1. Run `openspec status --all --json` (exit 1 with a valid envelope = load-invalid changes — Step 8, item 13 contract), take the element with `changeName == "<change-id>"`, and extract all `REQ-XXX` from `specs/` using `grep_search` (or `rg "REQ-[A-Z0-9]+(-[A-Z0-9]+)*"`).
2. Confirm `BASE=$(bash scripts/ovd/hooks/ovd-resolve-base.sh <change-id>); comm -23 <(sed -e 's/\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' openspec/changes/<change-id>/targets.txt | grep -vE '^(#|$)' | LC_ALL=C sort -u) <({ git -c core.quotePath=false diff --name-only "$BASE" HEAD; git -c core.quotePath=false diff --cached --name-only; } | LC_ALL=C sort -u)` is empty and `RESIDUAL_CMD` exits 1 (zero matches; exit 0 = residual found, exit >=2 = command error). NOTE: this is the commit-composition set (`diff "$BASE" HEAD` + `--cached`, AGENTS.md rule 5); the normative boundary set is the working tree + untracked, checked in BOTH directions (`targets ⊆ changed` and `changed ⊆ targets`, plus `targets.txt` untouched during apply) by pipeline stage B and `scripts/ovd/ovd-run-apply-loop.sh` — an untracked file that only exists in the tree is invisible here but blocks there, so report both when they differ. Then verify each `REQ-XXX` against actual implementation code and tests in one batched read-only script — search literal IDs with `rg -F "REQ-042"` (fixed-string; regex only for extracting IDs from `specs/`); write only diagnostic logs to `.tmp/`.
3. Update the "Coverage Map & Verification Receipt" 5-column table in `tasks.md` and compare changed files against `git status --short`; for tasks you tick, record/refresh the verification receipt (`ovd-receipts.mjs --record`, guide/05a Step 8 item 4a) so the strict `--task-state` gate sees fresh evidence. On a 1–2-file route (guide/06 §6.1) the table may not exist yet — schema rules require it only for medium/large changes: then report the REQ↔code/test mapping in the chat report instead, and add the table only if the change grows past §6.1 routing. Do not stall looking for an artifact the schema never asked for.

# Final Reminder
If any implementation gap is found, list the uncovered `REQ-XXX` explicitly and block the commit. Never claim full coverage without reading the actual files. This report uses no triage labels: `[FIX_NOW]` / `[SPEC_CONFLICT]` / `[DEFERRED]` are assigned by `/ovd-fix-findings` when it triages reports (this skill, `/openspec-verify-change` with CRITICAL/WARNING/SUGGESTION, `security-audit` with severity × confidence) — hand them over as findings, do not relabel them here.
