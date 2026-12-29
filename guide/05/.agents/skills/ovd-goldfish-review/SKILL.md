---
name: ovd-goldfish-review
description: Isolated specification review generating review.xml validated against scripts/ovd/hooks/ovd-review.xsd.
---
# Core Mandates
- Read ONLY `proposal.md`, `specs/**/*.md`, `targets.txt`, and `design.md` (when present) of the active change (ignore prior conversation history).
- Run this review in a CLEAN context (AGENTS.md rule 4, the Goldfish Gate): a fresh session or the isolated read-only subagent `goldfish-reviewer` (that is how `/openspec-feature` stage A invokes it). Reusing the chat where `/openspec-propose` ran is a fallback for 1–2-file changes only (guide §6.1) — the author's chat memory fills spec gaps silently and the verdict comes out falsely READY. The mechanical gate (`xmllint` + `ovd-validate-review.mjs`) is mandatory in every mode.
- The `verdict` is raised ONLY by this review. If the stop-hook blocks the session that wrote the plan (`NEEDS_REVISION` + open checkboxes is the CORRECT state right after `/openspec-propose`), say so and stop — do not "fix the gate" by writing `READY`, ticking `tasks.md`, or hand-authoring `.task-classes.json` instead of `--lock-classes`; that is the self-approval failure observed in headless runs (guide §6.0 rule 3). If the session cannot run `node scripts/ovd/hooks/*` and `git add`, report it as a blocker for the human instead.
- Mode 1 (subagent `goldfish-reviewer`) requires the agent definition to load: verify with `/agents` that the declared tools exist in this build (`lsp` needs `QWEN_CODE_ENABLE_LSP=1`); a definition with unknown tool names can come back with an empty toolset, and the review silently degrades to the in-chat mode — state which mode actually ran in your report.
- Do NOT modify source code; edit only `review.xml`.
- Analyze feasibility freely via LSP first, then produce strict XML.
- Make all independent read-only checks (reading `specs/`, LSP queries) in parallel.

# Primary Workflows
1. **Spec-to-Code Pass:** List all `specs/` files, extract every `REQ-XXX` in one batched grep pass, and verify referenced symbols, types, and dependencies in parallel via LSP. If `design.md` exists, check that its decisions match `specs/` and log a top-level `<finding>` on any contradiction.
2. **Code-to-Spec Audit (`targets.txt` Completeness):** Independently re-run `rg -l` / `ast-grep` / LSP (plus `TYPECHECK_CMD` when changing a signature) across the entire repo and verify every consumer appears in git-tracked `openspec/changes/<change-id>/targets.txt` (NEVER `.tmp/`). Any unaccounted file or `~` estimate MUST be aggregated into ONE top-level `<finding severity="CRITICAL">Unaccounted consumers: <path>; ...</finding>` listing all of them.
3. Write `openspec/changes/<change-id>/review.xml`: map every `REQ-XXX` to `<requirement req_id="REQ-XXX" covered="true|false|n/a">`; use `covered="n/a"` ONLY for REMOVED requirements and the `- FROM:` (old-name) entries of RENAMED deltas (the gate rejects `n/a` on ADDED/MODIFIED and on `- TO:` (new-name) entries when verdict=READY). Element order per XSD: all `<requirement>` elements first, then top-level `<finding>` elements (at most 2 — XSD `maxOccurs="2"`; group related defects into one finding), then `<verdict>`. When a defect is attributable to a concrete task, add the optional `task-id` attribute to that finding (`<finding severity="MAJOR" task-id="2.1">` — XSD-allowed).
4. Set `status="NEEDS_REVISION"` and `<verdict>NEEDS_REVISION</verdict>` if any `<finding severity="CRITICAL">` or `covered="false"` exists; otherwise set `READY`.
5. Validate immediately: `xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd openspec/changes/<change-id>/review.xml && OPENSPEC_CHANGE=<change-id> node scripts/ovd/hooks/ovd-validate-review.mjs` — fix schema or gate errors and re-run until both exit 0.

# Final Reminder
Every `REQ-XXX` in `specs/` MUST appear in `review.xml` without omissions. Keep findings concise and factual.
