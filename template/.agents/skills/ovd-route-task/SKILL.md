---
name: ovd-route-task
description: Automatic routing to the right OpenSpec workflow (small, medium, or large; feature or bugfix).
---
# Core Mandates
- Do NOT modify code during classification.
- Make all independent read-only searches (LSP, `read_file`, `grep_search`, `glob`) in parallel.

# Primary Workflows
1. Assess task scale and type (feature vs bugfix) and route accordingly:
   - Small bug (1-2 files) -> `/openspec-explore` (locate via LSP) -> `openspec new change <id> --schema quick-fix`, set `skip_specs: true` in its `.openspec.yaml` -> `/openspec-apply-change` (`fail-to-pass` test -> Self-Debug -> fix -> LSP & test check) -> `/openspec-archive-change`.
   - Small feature (1-2 files, unambiguous) -> `/openspec-propose` (`intent-driven`, `design.md` skipped) -> `review.xml` -> `/openspec-apply-change` -> `/openspec-verify-change` -> `/openspec-archive-change`.
   - Medium task (3+ modules or unclear contracts):
     - Feature -> `/openspec-explore` + `/ovd-clarify` (Fork `ro-research` for 3+ modules) -> `/openspec-propose` (with `design.md`) -> `goldfish-reviewer` (loop: NEEDS_REVISION -> `/openspec-update-change` -> re-review until `READY`) -> fresh session `/openspec-apply-change` -> `/openspec-verify-change` (`/ovd-fix-findings` on gaps) -> `/open-code-review-delegate` -> `/openspec-archive-change`.
     - Cross-module bug -> `/openspec-explore` + `/coordinate` or Fork `ro-research` to investigate -> contract unchanged: `quick-fix` route; contract changes: `intent-driven` with `design.md` -> integration `fail-to-pass` test + Self-Debug -> fix -> `ocr` -> archive.
   - Large task (epic / architectural bug) -> parent change (`intent-driven`, `design.md` mandatory) + child changes with `parent_epic` -> each child through the medium route in `worktree` / Agent Team / Agent Board -> `/openspec-bulk-archive-change`.
2. Unsure about the route or the change state -> invoke the `/openspec` router skill and ask.

# Final Reminder
Never start editing code before completing the selected planning and review route.
