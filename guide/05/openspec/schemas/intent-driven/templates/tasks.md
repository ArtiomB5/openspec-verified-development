## 1. Implementation

- [ ] 1.1 *(If `wc -l targets.txt > 10`)* Pilot `ast-grep run --pattern '<p>' -l <lang>` on 3–5 representative files including one negative control (a file that must NOT match) and inspect the hits; then run `ast-grep run --pattern '<p>' --rewrite '<r>' -l <lang> -U` (`-U`/`--update-all` — неинтерактивная in-place правка; `-i`/`--interactive` только в живой сессии — в headless-цикле его не используют; поведение `-i`/`-U` проверено локально на закреплённом 0.51.4, офлайн-копией не покрыто), re-run `TYPECHECK_CMD` + tests, then inspect remaining files with `comm -23`.
- [ ] 1.2 <Edit remaining module/contract slice from `openspec/changes/<id>/targets.txt`.>
- [ ] 1.3 <Add or extend tests covering the new behavior.>

## 2. Merge-Readiness Verification

- [ ] 2.1 Confirm `BASE=$(bash scripts/ovd/hooks/ovd-resolve-base.sh <change-id>); comm -23 <(sed -e 's/\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' openspec/changes/<id>/targets.txt | grep -vE '^(#|$)' | LC_ALL=C sort -u) <({ git -c core.quotePath=false diff --name-only "$BASE" HEAD; git -c core.quotePath=false diff --cached --name-only; } | LC_ALL=C sort -u)` is empty.
- [ ] 2.2 Confirm `RESIDUAL_CMD` exits 1 (zero remaining old occurrences). Exit 0 means residuals remain and blocks the commit; exit >=2 means the command itself errored.
- [ ] 2.3 Run repository-wide `TYPECHECK_CMD` and `scripts/ovd/hooks/ovd-run-tests-with-trace.mjs`.

## Coverage Map & Verification Receipt

<!-- Assurance: Proven (Lean + Mutation Check killed) | Tested (unit/e2e/qa-check) | Trusted (// TRUSTED + boundary test) | Not applicable (out of scope/not promised) -->

<!-- task-state (guide/05a, Шаг 8, п. 4a):
     after verdict=READY freeze classes once: OPENSPEC_CHANGE=<id> node scripts/ovd/hooks/ovd-validate-review.mjs --lock-classes && git add openspec/changes/<id>/.task-classes.json
     tick "- [x]" only after its receipt: node scripts/ovd/hooks/ovd-receipts.mjs --change <id> --task <id> --record --command '<argv, no shell metachars>'
     docs-class tasks need no receipt; gate:rollout must reference a deploy gate in proposal.md; deferred:<follow-up-id> must be non-empty;
     mark must-reexec tasks with a `critical: true` comment on the task line (drives ovd-audit-reexec.mjs). -->

| REQ-ID | Code File | Test / Proof | Assurance | Not checked / Assumption |
| :--- | :--- | :--- | :--- | :--- |
| REQ-001 | `src/...` | `tests/...` | `Tested` | Specific test inputs only |
