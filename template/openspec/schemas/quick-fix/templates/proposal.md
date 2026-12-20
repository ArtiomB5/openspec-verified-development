parent_epic: null

# Bugfix: <short title>

## Why

<Why this bug matters: user/system impact in one or two sentences.>

## What Changes

- <Behavioral fix summary>

<!-- Every Impact Map row with Action create/update/migrate must correspond to a declared change here.
     If an enumerated file turns out NOT to need editing, set its row to Action `unchanged` with proof in
     Rationale — the commit gate blocks silently untouched targets. -->

## Symptom & External Signal
Describe the observed behavior, expected behavior, and exact external signal (test trace, compiler error, or LSP diagnostic).

## Affected Symbol & Root Cause
- Target symbol (via LSP): `<Module.method / functionName>`
- Root cause (Self-Debug): <what the current code does and why the external signal indicates a bug>

## Impact Map (Source of Truth: `targets.txt`)

<!-- DO NOT paste 100+ rows into Markdown and DO NOT save scans in `.tmp/`.
Enumerate every file (1 path per line) in git-tracked `openspec/changes/<id>/targets.txt`
using `rg -l` and compiler/typechecker errors (`TYPECHECK_CMD`). -->

- **Targets file:** `openspec/changes/<id>/targets.txt` (`<exact line count via wc -l>`)
- **Strategy:** `direct` (`<= 10 files`) | `ast-grep --rewrite + tail` (`> 10 files`)
- **Residual check (`RESIDUAL_CMD`):** `<rg/grep command returning exit 1 when 0 matches remain (ast-grep run --json=compact natively returns 0/1/2; see pre-commit comment)>`

| Target Symbol / Contract | Consumer File / Location | Role (`def`/`call-site`/`impl`/`dto`/`schema`/`test`/`config`) | Action (`create`/`update`/`migrate`/`unchanged`) | Rationale / Strategy |
| :--- | :--- | :--- | :--- | :--- |
| `<Module.method>` | `src/...` | `def` | `update` | `<Exact change; use ast-grep --rewrite if >10 files>` |
