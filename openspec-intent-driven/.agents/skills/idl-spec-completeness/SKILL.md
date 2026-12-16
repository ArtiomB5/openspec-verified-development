---
name: idl-spec-completeness
description: 1-to-1 verification of REQ-XXX coverage in code and tests before commit.
---
# Core Mandates
- Never mark a requirement covered without directly inspecting the code and test via LSP / `read_file`.
- Do NOT modify or weaken existing test assertions.
- Make independent file reads in parallel; update `tasks.md` sequentially after checks complete.

# Primary Workflows
1. Run `openspec status --change "<id>" --json` and extract all `REQ-XXX` from `specs/` using `grep_search` (or `rg "REQ-\d+"`).
2. Verify each `REQ-XXX` against actual implementation code and tests (including edge cases and DB schemas). Run these homogeneous read-only checks as ONE generated batch script; write the full inventory dump to the scratchpad directory `.tmp/` (git-ignored) and report only uncovered or mismatched `REQ-XXX` in the reply.
3. Update the "Coverage Map" table in `tasks.md` and compare changed files against `git status --short`.

# Final Reminder
If any implementation gap is found, list the uncovered `REQ-XXX` explicitly and block the commit. Never claim full coverage without reading the actual files.
