## 1. Implementation

- [ ] 1.1 *(If `wc -l targets.txt > 10`)* Pilot `ast-grep run --pattern '<p>' -l <lang>` on 3–5 representative files including one negative control (a file that must NOT match) and inspect the hits; then run `ast-grep run --pattern '<p>' --rewrite '<r>' -l <lang> -U` (`-U`/`--update-all` — неинтерактивная in-place правка; `-i`/`--interactive` только в живой сессии — в headless-цикле он виснет/падает), re-run `TYPECHECK_CMD` + tests, then inspect remaining files with `comm -23`.
- [ ] 1.2 <Edit remaining module/contract slice from `openspec/changes/<id>/targets.txt`.>
- [ ] 1.3 <Add or extend tests covering the new behavior.>

## 2. Merge-Readiness Verification

- [ ] 2.1 Confirm `comm -23 <(sort -u openspec/changes/<id>/targets.txt) <({ git diff --name-only <base>; git ls-files --others --exclude-standard; } | sort -u)` is empty.
- [ ] 2.2 Confirm `RESIDUAL_CMD` returns 0 remaining old occurrences.
- [ ] 2.3 Run repository-wide `TYPECHECK_CMD` and `scripts/ovd/hooks/ovd-run-tests-with-trace.mjs`.

## Coverage Map (REQ -> Code -> Test)

| REQ-ID | Code File | Test | Status |
| :--- | :--- | :--- | :--- |
| REQ-001 | `src/...` | `tests/...` | `[ ]` |
