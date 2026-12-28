---
name: ovd-route-task
description: Automatic routing to the right OpenSpec workflow by task scale (small, medium, or large).
---
# Core Mandates
- Do NOT modify code during classification.
- Make all independent read-only searches (LSP, `read_file`, `grep_search`, `glob`) in parallel.

# Primary Workflows
1. Assess task scale and route by size (bugfixes use the same routes; see notes below):
   - Small (1-2 files, unambiguous; default `x-formal: none`; do NOT invoke `code-proof` on UI/styling/configs/simple CRUD) -> `/openspec-explore` ONLY when the target files or their contracts are unclear (skip it when you already know what to change; if it is unclear whether a public contract is touched, route as Medium instead) -> `/openspec-propose` (`intent-driven`, `design.md` skipped) -> `review.xml` (author-filled, verdict=READY; mechanical gate mandatory) -> `/openspec-apply-change` -> `/openspec-verify-change` (findings -> `/ovd-fix-findings`) -> `security-audit diff-review` when trust boundaries are touched -> `/openspec-archive-change`. Do NOT use the autonomous pipeline here (overhead without benefit).
   - Medium (3+ modules or unclear contracts) -> `/openspec-explore` + `/ovd-clarify` (Fork `ro-research` for 3+ modules) -> `/openspec-propose` (with `design.md`; set `x-formal: breeze` in `.openspec.yaml` ONLY if all three hold: high cost of bug + formalizable invariant + edge-case risk; otherwise `x-formal: none`) -> then hand off to the autonomous pipeline: `/openspec-feature <change-id>` (Qwen Code workflow, guide §7) runs goldfish review loop (`goldfish-reviewer`, NEEDS_REVISION -> `/openspec-update-change` until `READY`) -> fresh-context apply -> `/openspec-verify-change` + `/ovd-spec-completeness` (`/ovd-fix-findings` on gaps) -> `/open-code-review-delegate` + `security-audit diff-review --baseline` -> commit; it STOPS before archive. Without Qwen Code workflows, run the same chain manually: goldfish loop -> fresh session `/openspec-apply-change` -> verify -> code review -> commit. Finish manually: `/openspec-archive-change`.
   - Large (epic; `x-formal: flight` only on explicit human request for critical multi-module core/protocols) -> parent change (`intent-driven`, `design.md` mandatory) + child changes with `parent_epic` -> one git worktree per child -> each child through the medium route (nested `/openspec-feature` per child; alternatives: `/coordinate` Agent Team or Agent Board, both experimental) -> `security-audit unit-review` (`--baseline --stale-only`) on the epic branch -> `/openspec-bulk-archive-change`.
2. Bugfix notes (no separate route): first task under `/openspec-apply-change` is a failing `fail-to-pass` regression test captured in `test-trace.jsonl`, then Self-Debug -> minimal fix; never weaken existing assertions. If the fix changes a public contract, treat it as an architectural decision: medium route with mandatory `design.md`.
3. Autonomous pipeline escalations (`status: BLOCKED` from `/openspec-feature`): `SCOPE_DRIFT` -> `/openspec-update-change` + review gate, then restart; `SPEC_CONFLICT` -> human decision, `/openspec-update-change` + review gate, then restart. Never archive from inside the pipeline.
4. Unsure about the route or the change state -> invoke the `/openspec` router skill and ask.

# Final Reminder
Never start editing code before completing the selected planning and review route.
