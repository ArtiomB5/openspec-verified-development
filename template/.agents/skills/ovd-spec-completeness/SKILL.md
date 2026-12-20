---
name: ovd-spec-completeness
description: 1-to-1 verification of REQ-XXX coverage in code and tests before commit.
---
# Core Mandates
- Never mark a requirement covered without directly inspecting the code and test via LSP / `read_file`.
- Do NOT modify or weaken existing test assertions.
- Make independent file reads in parallel; update `tasks.md` sequentially after checks complete.

# Primary Workflows
1. Run `openspec status --change "<id>" --json` and extract all `REQ-XXX` from `specs/` using `grep_search` (or `rg "REQ-[A-Z0-9]+(-[A-Z0-9]+)*"`).
2. Confirm `comm -23 <(sort -u openspec/changes/<change-id>/targets.txt) <({ git diff --name-only <base>; git ls-files --others --exclude-standard; } | sort -u)` is empty and `RESIDUAL_CMD` returns 0 matches. Then verify each `REQ-XXX` against actual implementation code and tests in one batched read-only script — search literal IDs with `rg -F "REQ-042"` (fixed-string; regex only for extracting IDs from `specs/`); write only diagnostic logs to `.tmp/`.
3. Update the "Coverage Map" table in `tasks.md` and compare changed files against `git status --short`.

# Final Reminder
If any implementation gap is found, list the uncovered `REQ-XXX` explicitly and block the commit. Never claim full coverage without reading the actual files.
