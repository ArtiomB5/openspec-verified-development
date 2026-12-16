---
name: ovd-blind-regeneration
description: Verify that specs/ are self-contained enough for implementation in a fresh session without prior chat.
---
# Core Mandates
- Read ONLY `specs/**/*.md` and `tasks.md` without prior discussion history.
- Do NOT write code — only detect underspecified contracts via LSP.
- Make independent reads of `specs/` files in parallel.

# Primary Workflows
1. Reconstruct all input/output types, error formats, timeouts, and DB constraints from `specs/`.
2. If implementation would require guessing any detail, add `<finding severity="MAJOR|CRITICAL">` to `openspec/changes/<change-id>/review.xml`: nested in the affected `<requirement>` when tied to one REQ, top-level (before `<verdict>`) when the gap is cross-cutting.

# Final Reminder
Never invent missing contracts on behalf of the spec author — every ambiguity must be logged in `review.xml`.
