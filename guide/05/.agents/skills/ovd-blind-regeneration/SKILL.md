---
name: ovd-blind-regeneration
description: Verify that specs/ are self-contained enough for implementation in a fresh session without prior chat.
---
# Core Mandates
- Read ONLY `specs/**/*.md`, `targets.txt`, and `tasks.md` without prior discussion history.
- Do NOT write code — only detect underspecified contracts via LSP.
- Make independent reads of `specs/` files in parallel.

# Primary Workflows
1. Reconstruct all input/output types, error formats, timeouts, and DB constraints from `specs/`.
2. **Localization Completeness Check:** Verify that for every `REQ-XXX`, `targets.txt` and `tasks.md` explicitly list ALL target files (1 path per line, zero `~` estimates) where changes must be applied. If an implementer in a fresh session would have to search the repository to discover "where else this symbol/contract is used", log `<finding severity="CRITICAL">Underspecified target locations for <REQ-XXX>: implementer would need repo-wide discovery</finding>` in `openspec/changes/<change-id>/review.xml`.
3. If implementation would require guessing any contract or target location, add `<finding severity="MAJOR|CRITICAL">` to `openspec/changes/<change-id>/review.xml`: nested in the affected `<requirement>` when tied to one REQ, top-level when cross-cutting (XSD order: top-level findings go AFTER all `<requirement>` elements and BEFORE `<verdict>`; at most 2 top-level findings — `maxOccurs="2"`, group related issues into one).
4. After adding findings, reconcile the verdict: if any CRITICAL finding or `covered="false"` now exists, set BOTH `status` attribute and `<verdict>` to `NEEDS_REVISION`; then re-run `xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd openspec/changes/<change-id>/review.xml && OPENSPEC_CHANGE=<change-id> node scripts/ovd/hooks/ovd-validate-review.mjs` and fix schema or gate errors before handing back.

# Final Reminder
Never invent missing contracts on behalf of the spec author — every ambiguity must be logged in `review.xml`.
