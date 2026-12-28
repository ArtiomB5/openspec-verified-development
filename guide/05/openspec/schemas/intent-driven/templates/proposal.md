parent_epic: null

# Change: <short title>

## Why

<Problem statement, user impact, and the intent this change must preserve.>

## What Changes

- <Behavioral change 1>
- <Behavioral change 2>

## Impact Map (Source of Truth: `targets.txt`)

<!-- DO NOT paste 100+ rows into Markdown and DO NOT save scans in `.tmp/`.
Enumerate every file (1 path per line) in git-tracked `openspec/changes/<id>/targets.txt`
using `rg -l` and compiler/typechecker errors (`TYPECHECK_CMD`).

File-deletion convention: the gate only understands create/update/migrate/unchanged, so a
pure deletion is expressed as `update` on the consumer files (editing their imports/call
sites IS the coverage) — do NOT list the deleted path itself in `targets.txt` as a create
target. A deletion-only change with no consumer edits is rare: mark its rows `unchanged`
and cover the removal with `## REMOVED Requirements` in `specs/`. -->

- **Targets file:** `openspec/changes/<id>/targets.txt` (`<exact line count via wc -l>`)
- **Strategy:** `direct` (`<= 10 files`) | `ast-grep --rewrite + tail` (`> 10 files`)
- **Residual check (`RESIDUAL_CMD`):** `<rg/grep command returning exit 1 when 0 matches remain (ast-grep run --json=compact natively returns 0/1/2 — 0 = matches found, 1 = no matches, 2 = error; при отсутствии бинаря shell вернёт 127 (это не код ast-grep); exit-code semantics verified locally on `@ast-grep/cli` 0.51.4 (offline docs do not list exit codes; caveat: a malformed pattern parses as an error node and exits 0 with ZERO matches — so prefer rg/grep for RESIDUAL_CMD, or assert on non-empty `--json=compact` output, not the exit code alone); see pre-commit comment)>`

| Target Symbol / Contract | Consumer File / Location | Role (`def`/`call-site`/`impl`/`dto`/`schema`/`test`/`config`) | Action (`create`/`update`/`migrate`/`unchanged`) | Rationale / Strategy |
| :--- | :--- | :--- | :--- | :--- |
| `<Module.method>` | `<src/path>` | `def` | `update` | `<Exact change; use ast-grep --rewrite if >10 files>` |

## Out of Scope

- <Explicit non-goals not connected to changed contracts>

## Test Integrity

<Any intentional change to existing behavior. If assertions change, justify it here.>

## Impact

- Specs: `specs/<capability>/spec.md`
- Code: `<paths>`
- Risks: <migrations, rollout, rollback>
