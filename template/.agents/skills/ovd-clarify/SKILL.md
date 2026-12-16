---
name: ovd-clarify
description: Selective ambiguity resolution via LSP for medium and large tasks before writing specs or code.
---
# Core Mandates
- Use this skill only for medium/large tasks or explicit ambiguity; skip for trivial edits.
- Do NOT write or modify source code during this phase.
- Prefer Dedicated Tools: use LSP, `read_file`, `grep_search`, and `glob` instead of shell read commands.
- Make all independent read-only tool calls (LSP, `grep_search`, `glob`) in parallel.
- Tone: concise & direct, no conversational filler.

# Primary Workflows
1. Run an exhaustive 3-layer impact discovery across the entire repo in parallel: (a) LSP (`Find All References`, `Implementations`, `Type Hierarchy`), (b) transitive DTO/model/test-fixture usages, and (c) batched `rg` / `ast-grep` for string keys, routes, events, DI tokens, SQL, and configs. Dump full consumer inventory to `.tmp/clarify-impact.txt`.
2. Present a concise summary of discovered affected layers/consumers and formulate 2-5 multiple-choice questions (`a/b/c`). Question 1 MUST address contract compatibility across discovered consumers (e.g., `1a` preserve backward compatibility via adapter/default arguments vs `1b` update all discovered call-sites directly).
3. Stop and wait for the user's compact reply (e.g., `1a 2c 3b`), then record the decisions in `proposal.md` (`Impact Map`) and `specs/`.

# Final Reminder
Keep output brief and actionable. Never guess hidden contracts — ask first.
