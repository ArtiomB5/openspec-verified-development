---
name: idl-route-task
description: Automatic routing to the right OpenSpec workflow (small, medium, or large; feature or bugfix).
---
# Core Mandates
- Do NOT modify code during classification.
- Make all independent read-only searches (LSP, `read_file`, `grep_search`, `glob`) in parallel.

# Primary Workflows
1. Assess task scale and type (feature vs bugfix) and route accordingly:
   - Small bug (1-2 files) -> `openspec new change <id> --schema quick-fix` -> `fail-to-pass` test -> Self-Debug -> fix -> LSP & test check.
   - Small feature (1-2 files, unambiguous) -> `/openspec-propose` (`intent-driven`) -> `review.xml` -> `/openspec-apply-change` -> `/openspec-verify-change`.
   - Medium task (3+ modules or unclear contracts):
     - Feature -> `/idl-clarify` (Fork `ro-research` for 3+ modules) -> `/openspec-propose` -> `goldfish-reviewer` (loop until `READY`) -> fresh session `/openspec-apply-change` -> `/openspec-verify-change` (`/idl-fix-findings` on gaps) -> `/open-code-review-delegate`.
     - Cross-module bug -> `/coordinate` or Fork `ro-research` to investigate -> `quick-fix` (or `intent-driven` if contract changes) -> integration `fail-to-pass` test + Self-Debug -> fix -> `ocr`.
   - Large task (epic / architectural bug) -> parent `change` + child changes with `parent_epic` -> `worktree` / Agent Team / Agent Board -> `/openspec-bulk-archive-change`.

# Final Reminder
Never start editing code before completing the selected planning and review route.
