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
1. List all `specs/` files and verify referenced symbols, types, and dependencies in parallel via LSP; extract every `REQ-XXX` with one batched grep pass over `specs/` instead of per-file reads, and keep raw listings out of the reply. If `design.md` exists, check that its decisions match `specs/` and log a top-level `<finding>` (before `<verdict>`) on any contradiction.
2. Write `openspec/changes/<change-id>/review.xml`: map every `REQ-XXX` to `<requirement req_id="REQ-XXX" covered="true|false|n/a">`; use `covered="n/a"` for REMOVED/RENAMED delta requirements (no implementation obligation — it does not block READY).
3. Set `status="NEEDS_REVISION"` and `<verdict>NEEDS_REVISION</verdict>` if any `<finding severity="CRITICAL">` or `covered="false"` exists; otherwise set `READY`.
4. Validate immediately: `xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd openspec/changes/<change-id>/review.xml` — fix schema errors and re-run until it validates; do not defer discovery of a malformed file to the commit gate.

# Final Reminder
Every `REQ-XXX` in `specs/` MUST appear in `review.xml` without omissions. Keep findings concise and factual.
