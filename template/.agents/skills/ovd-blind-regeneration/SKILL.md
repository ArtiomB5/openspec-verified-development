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
2. **Localization Completeness Check:** Verify that for every `REQ-XXX`, `specs/` and `tasks.md` explicitly enumerate ALL target files, modules, and call-sites where changes must be applied. If an implementer in a fresh session would have to search the repository to discover "where else this symbol/contract is used", log `<finding severity="CRITICAL">Underspecified target locations for <REQ-XXX>: implementer would need repo-wide discovery</finding>` in `openspec/changes/<change-id>/review.xml`.
3. If implementation would require guessing any contract or target location, add `<finding severity="MAJOR|CRITICAL">` to `openspec/changes/<change-id>/review.xml`: nested in the affected `<requirement>` when tied to one REQ, top-level (before `<verdict>`) when cross-cutting.

# Final Reminder
Never invent missing contracts on behalf of the spec author — every ambiguity must be logged in `review.xml`.
