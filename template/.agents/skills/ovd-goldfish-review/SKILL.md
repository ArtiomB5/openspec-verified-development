---
name: ovd-goldfish-review
description: Isolated specification review generating review.xml validated against scripts/ovd/hooks/ovd-review.xsd.
---
# Core Mandates
- Read ONLY `proposal.md`, `specs/**/*.md`, and `design.md` (when present) of the active change (ignore prior conversation history).
- Do NOT modify source code; edit only `review.xml`.
- Analyze feasibility freely via LSP first, then produce strict XML.
- Make all independent read-only checks (reading `specs/`, LSP queries) in parallel.

# Primary Workflows
1. **Spec-to-Code Pass:** List all `specs/` files, extract every `REQ-XXX` in one batched grep pass, and verify referenced symbols, types, and dependencies in parallel via LSP. If `design.md` exists, check that its decisions match `specs/` and log a top-level `<finding>` on any contradiction.
2. **Code-to-Spec Audit (Impact Map Completeness):** Extract every changed symbol, type, route, event, or schema from `proposal.md`. Run a batched read-only pass (LSP References/Implementations + `ast-grep`/`rg` across the entire repo; write full dump to `.tmp/impact-audit.txt`) to find ALL consumers (direct, transitive DTO/fixtures, and string/config links). Compare against `proposal.md` (`Impact Map`) and `specs/`. Any unaccounted consumer or unproven `unchanged` entry MUST be logged as `<finding severity="CRITICAL">Unaccounted consumer: <path> (<symbol>)</finding>`.
3. Write `openspec/changes/<change-id>/review.xml`: map every `REQ-XXX` to `<requirement req_id="REQ-XXX" covered="true|false|n/a">`; use `covered="n/a"` for REMOVED/RENAMED delta requirements.
4. Set `status="NEEDS_REVISION"` and `<verdict>NEEDS_REVISION</verdict>` if any `<finding severity="CRITICAL">` or `covered="false"` exists; otherwise set `READY`.
5. Validate immediately: `xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd openspec/changes/<change-id>/review.xml` — fix schema errors and re-run until it validates.

# Final Reminder
Every `REQ-XXX` in `specs/` MUST appear in `review.xml` without omissions. Keep findings concise and factual.
