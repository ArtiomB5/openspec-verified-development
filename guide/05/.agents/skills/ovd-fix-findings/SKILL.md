---
name: ovd-fix-findings
description: "Triage /openspec-verify-change, ocr, security-audit, Semgrep/OSV-Scanner, and /qa-check findings: autonomously fix current-change defects using Self-Debug on external signals, leaving future tasks untouched."
---
# Core Mandates
- Strictly separate findings into: (A) current-change implementation/security defects and (B) future-stage work (prod rollout, E2E staging, sibling features). The labels `[FIX_NOW]` / `[SPEC_CONFLICT]` / `[DEFERRED]` are assigned HERE, at triage: the upstream reports do not use them (`/openspec-verify-change` → CRITICAL/WARNING/SUGGESTION, `/ovd-spec-completeness` → uncovered `REQ-XXX`, `security-audit` → severity × confidence + `exit 2` = "review did not run", Semgrep/OSV → any code outside `0`/`1` is a scanner failure). Map each report line to a label before fixing anything, and cite the source report next to it.
- NEVER edit code or create stubs for group (B) — mark them `[DEFERRED]`.
- Self-Debug: before fixing any defect, explain in writing what the code does and why the external signal (`test-trace.jsonl`, LSP diagnostic, verify, `ocr`, `security-audit`, or `/qa-check` evidence / `code-proof` `replay.*`) indicates a failure. Never edit blindly.
- Do NOT modify existing test assertions to fit broken code.
- Comments: default to none — do not add unnecessary comments during fixes.
- Batch the read-only inspection: gather reports and files via one generated script pass; apply fixes as direct, individually confirmed edits, never inside a script loop.

# Primary Workflows
1. Read `proposal.md`, `specs/**/*.md`, `tasks.md`, `test-trace.jsonl` (if present), the verification / `ocr` / `security-audit` report (`diff-review` artifacts in `$OUT` — skeleton convention `.tmp/security-audit/`: `review-result.json`, `review-comment.md`), local Semgrep/OSV reports when present (`.tmp/semgrep/report.json`, `.tmp/osv/report.json`), and `/qa-check` report(s) in `qa-explore/reports/` (including `replay.*` paths from `/qa-check lean`) in one batched read-only pass (full inventory in the `.tmp/` scratchpad, not in chat), and run `openspec status --all --json` (use the element with `changeName == "<change-id>"`).
2. Classify each finding (for `security-audit` diff-review, read `findings[]` of `review-result.json`: prioritize `severity: critical|high` with `confidence: high`; gate exit `2` means the review did not run — re-run it, do not fix; gate exit `3` — first complete the verdict check and act on `confirmed` findings only; gate exit `4` means the diff budget was not fully covered — re-run on the uncovered slice or escalate before marking clean):
   - `[FIX_NOW]`: code/migration/test violates a `REQ-XXX` in current `specs/`, a task in `tasks.md`, or a code-review/security rule.
   - `[SPEC_CONFLICT]`: contradiction within `specs/` itself (requires `/openspec-update-change`, do not patch code blindly).
   - `[DEFERRED]`: requires prod environment, E2E staging, or belongs to future changes.
3. Sequentially for each `[FIX_NOW]`: write a brief Self-Debug explanation from the external signal -> fix the root invariant -> check LSP diagnostics and run `scripts/ovd/hooks/ovd-run-tests-with-trace.mjs`.
4. Update checkboxes and the "Coverage Map & Verification Receipt" table in `tasks.md`, then refresh each newly ticked non-docs task's receipt (`node scripts/ovd/hooks/ovd-receipts.mjs --change <change-id> --task <id> --record --command '<argv, no shell metachars>'` — guide/05a Step 8 item 4a; stale receipts fail the strict `--task-state` gate). If a `[FIX_NOW]` defect is closed by a new regression test, record the RED run first with `--record --expect-fail` (the recorder refuses it once the command passes) — otherwise nothing proves the test ever fell. Then re-run `/openspec-verify-change <change-id>` (and `ocr` / `security-audit` `diff-review` / `/qa-check` if they triggered the fix).

# Final Reminder
Confirm zero `[DEFERRED]` items were touched and all `[FIX_NOW]` items pass tests. Escalate to the user ONLY on `[SPEC_CONFLICT]`. Report outcomes faithfully.
