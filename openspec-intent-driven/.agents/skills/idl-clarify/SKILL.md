---
name: idl-clarify
description: Selective ambiguity resolution via LSP for medium and large tasks before writing specs or code.
---
# Core Mandates
- Use this skill only for medium/large tasks or explicit ambiguity; skip for trivial edits.
- Do NOT write or modify source code during this phase.
- Prefer Dedicated Tools: use LSP, `read_file`, `grep_search`, and `glob` instead of shell read commands.
- Make all independent read-only tool calls (LSP, `grep_search`, `glob`) in parallel.
- Tone: concise & direct, no conversational filler.

# Primary Workflows
1. Inspect affected modules in parallel using LSP (definitions, references, types) and `grep_search`.
2. Formulate 2-5 concise multiple-choice questions (`a/b/c`) covering contracts, edge cases, migrations, and error handling.
3. Stop and wait for the user's compact reply (e.g., `1a 2c 3b`), then record the decisions in your response or in `proposal.md` and `specs/`.

# Final Reminder
Keep output brief and actionable. Never guess hidden contracts — ask first.
