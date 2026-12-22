# 3. Пошаговое внедрение в проект

← [Содержание](../README.md#содержание)

### Итоговая карта файлов в репозитории

```text
.
├── AGENTS.md                        # Правила для агентов (<= 200 строк)
├── QWEN.md -> AGENTS.md             # Симлинк для Qwen Code (Windows: копия)
├── THREAT-MODEL.md                  # Модель угроз для Cloudflare security-audit
├── README.md                        # Краткий обзор каркаса
├── docs/                            # Полное руководство и происхождение внешних навыков
├── .gitignore                       # Исключение test-trace*.jsonl, junit.xml, baseline.json, .tmp/ (НЕ для targets.txt!)
├── .agents/skills/
│   ├── .openspec-target            # Список настроенных инструментов-таргетов (создаёт openspec; не редактировать)
│   ├── ovd-clarify/                 # Навык уточнения требований
│   ├── ovd-goldfish-review/         # Навык изолированного ревью
│   ├── ovd-spec-completeness/       # Навык сверки покрытия REQ-XXX
│   ├── ovd-blind-regeneration/      # Навык проверки полноты specs/
│   ├── ovd-fix-findings/            # Автоисправление недоделок после verify
│   ├── codeguard/                   # Правила безопасного кода (CoSAI)
│   ├── security-audit/              # Аудит безопасности (Cloudflare)
│   ├── open-code-review-delegate/   # Навык построчного ревью (ocr)
│   ├── ovd-route-task/              # Автовыбор сценария (Шаг 5, п.6)
│   ├── qa-check/                    # Браузер-first QA-навык `/qa-check` (+ опциональный `/qa-check lean`)
│   ├── playwright-cli/              # Внешний навык Playwright CLI (--browser=chrome --headed)
│   ├── code-proof/                  # Внешний навык Lean 4: lane breeze/flight (для `/qa-check lean`)
│   └── openspec*/                   # Генерируемые навыки OpenSpec: entry openspec + 8 openspec-* (openspec update)
├── qa-explore/                      # Отчёты QA-сессий (reports/*.md коммитятся) и прочее (auth-*.json, screenshots/ — ignored)
├── .qwen/                           # (Раздел 5: автономная реализация в Qwen Code)
│   ├── agents/goldfish-reviewer.md  # Read-only субагент для ревью спеков
│   ├── fork-profiles/ro-research.md # Read-only профиль для fork-исследований
│   ├── skills/                      # Симлинки openspec*/ (openspec update)
│   └── workflows/                   # Dynamic Workflows: openspec-feature.js — автономный конвейер (Раздел 5.3), README.md — включение
├── .claude/skills/                  # Симлинки openspec*/ (openspec update)
├── .code-proof/                     # Артефакты `/qa-check lean` (ignored; .code-proof/{breeze,flight}/<run>/)
├── openspec/
│   ├── config.yaml                  # Конфиг, rules и lifecycle.actions
│   ├── project-checks.env.example   # Шаблон обязательных TYPECHECK_CMD и TEST_CMD для pre-commit/CI
│   ├── ast-rules/                   # Структурные AST-правила (+ негативные правила миграций)
│   │   # В каждом change: openspec/changes/<id>/targets.txt (список файлов, 1 строка = 1 путь)
│   ├── schemas/intent-driven/       # Схема фич + templates/ (proposal, spec, design, review.xml, tasks)
│   ├── proofs/                      # Git-tracked слепки доказательств (x-formal: breeze|flight; README-заглушка)
│   ├── specs/                       # Спецификации системы (после archive)
│   ├── changes/                     # Активные изменения (changes)
│   └── changes/archive/             # Архив завершённых изменений
└── scripts/ovd/
    ├── ovd-run-apply-loop.sh             # Fallback-цикл apply для клиентов без Workflow tool (Раздел 5.4)
    └── hooks/
        ├── ovd-review.xsd                # XSD-схема для review.xml
        ├── ovd-validate-review.mjs       # Проверка review.xml и REQ-XXX
        ├── ovd-check-ast-rules.mjs       # Проверка AST-правил и негативных правил (конвенция forbid-*.yml / # max_matches: 0)
        ├── ovd-check-context-rot.mjs     # Аудит путей в AGENTS/CLAUDE/QWEN.md
        ├── ovd-check-proofs.mjs          # CI-проверка свежести openspec/proofs/ (не в pre-commit)
        ├── ovd-run-tests-with-trace.mjs  # Запуск тестов с таймаутом и трассой
        ├── ovd-stop-gate.sh              # Stop-хук Qwen Code: не отпускает агента, пока гейты не зелёные (Раздел 5.4)
        └── pre-commit                    # Git-хук (имя задано Git)

```

> Примечание: файлы `README.md`-заглушки (`openspec/specs/`, `openspec/changes/`, `openspec/ast-rules/`, `openspec/proofs/`, `.qwen/workflows/`) фиксируют presence в git (в `openspec/proofs/README.md` зафиксировано правило: только лёгкие текстовые файлы `INPUT.md`, `Verify*.lean`, `LEDGER*.md`, `REPORT.md` для долгоживущих доказательств `x-formal: breeze|flight`; без `.lake/`, `lake-packages/`, `replay.*` и секретов); `.gitignore` дополнительно исключает артефакты сборки и scratchpad-каталог `.tmp/` (`node_modules/`, `dist/`, `coverage/`, `.DS_Store`, `.tmp/`), `baseline.json`, типовые отчёты `security-audit` в корне репозитория, а также QA/Lean-артефакты (`.code-proof/`, `.lake/`, `lake-packages/`, `.playwright-cli/`, `qa-explore/auth-*.json`, `qa-explore/screenshots/`, `.tmp/qa-explore/`) — см. правила 8–9, 11 в `AGENTS.md`, Раздел 5.6 и Шаг 8.

### Шаг 1. Установка базовых CLI-утилит

1. Установите **Node.js ≥ 22.20.0**, **OpenSpec 2.4.1** и **Open CodeReview**:

```bash
node -v   # must be >= v22.20.0
npm install -g @fission-ai/openspec@2.4.1
openspec --version
npm install -g @alibaba-group/open-code-review
ocr --version   # requires Git >= 2.41
npm install -g @playwright/cli@latest
playwright-cli --version

```

> **Playwright CLI и Lean (для `/qa-check` и `/qa-check lean`, Раздел 7).** Playwright CLI открывает **системный Google Chrome** в видимом окне (`--browser=chrome --headed`) [[81], [82]]. Для формальной верификации `code-proof` нужны `elan` (Lean 4), `bash`, `python3 ≥ 3.11`, `git`, `jq`; установка `elan`:
> ```bash
> curl https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh -sSf | sh
> ```
> Для первого `flight` нужна сеть (Lake скачивает зависимости); `breeze` офлайн после установки Lean. Навыки `qa-check`, `playwright-cli` и `code-proof` ставятся на Шаге 5.

> **SAST/SCA и входной контроль навыков (Раздел 8).** Проверено 2026-12-21: `semgrep 1.190.0` (LGPL-2.1-only), `osv-scanner 2.8.0` (Apache-2.0). Установка:
> ```bash
> # macOS
> brew install semgrep osv-scanner
> # Linux/Windows: pipx install semgrep; для OSV — бинарник из GitHub Releases или
> # go install github.com/google/osv-scanner/v2/cmd/osv-scanner@latest
> semgrep --version && osv-scanner --version
> ```
> Semgrep запускается **только по локальным YAML-правилам** (`--config openspec/semgrep-rules/`, `--metrics=off`, `--disable-version-check`); правила из реестра не вендорятся (Semgrep Rules License v1.0, [[109](06_istochniki.md#src-109)]). OSV-Scanner для приватных проектов — с офлайн-базой (`--offline`, `--download-offline-databases`) или осознанным egress. `@safeskill/cli` — опциональный внешний инструмент (не навык проекта), только для публичных/некорпоративных навыков; для приватного кода — локальный протокол допуска (Шаг 5, Раздел 8).

> **Официальные способы установки OpenSpec** [[54]]: помимо npm есть standalone-бинарник без Node.js (`curl -fsSL https://openspec.dev/cli/install.sh | sh` на macOS/Linux, `irm https://openspec.dev/cli/install.ps1 | iex` на Windows), Homebrew (`brew install openspec`) и Nix (`nix profile add github:Fission-AI/OpenSpec`). В гайде фиксируем npm-версию `2.4.1` ради воспроизводимости. `openspec update` проверяет новую версию CLI и обновляет установленные навыки (навыки сами по себе не обновляются); для standalone также есть `openspec install` — перевод с npm на standalone без переинициализации проектов.

2. Установите **`ripgrep`**, **`xmllint`**, **`ast-grep`** и **`jq`** (jq нужен `code-proof`):

* **macOS (Homebrew):**

```bash
brew install ripgrep libxml2 ast-grep jq

```

* **Ubuntu / Debian:**

```bash
sudo apt-get update && sudo apt-get install -y ripgrep libxml2-utils jq
npm install -g @ast-grep/cli

```

* **Windows (PowerShell):**

```bash
winget install BurntSushi.ripgrep.MSVC
# xmllint: choco install xsltproc (includes xmllint) or in MSYS2: pacman -S libxml2; jq: winget install jqlang.jq
npm install -g @ast-grep/cli

```

> **Примечание для Windows (симлинки):** `openspec update` создаёт симлинки для навыков. Перед инициализацией включите в Windows **Developer Mode** и выполните `git config --global core.symlinks true`, иначе OpenSpec переключится на копирование файлов.

### Шаг 2. Инициализация OpenSpec и создание схем

#### Вариант А: Новый проект (Greenfield)

```bash
openspec init --scope project --tools qwen,claude
openspec config profile

```

`openspec init` [[55]] создаёт `openspec/` (`config.yaml`, `specs/`, `changes/archive/`) и устанавливает навыки. С 2.1 по умолчанию используется **глобальный** scope (навыки в `~/.agents/skills/` на всю машину), поэтому `--scope project` здесь сознательный: навыки коммитятся в репозиторий рядом с кодом (`.agents/skills/.openspec-target` — маркер списка настроенных инструментов-таргетов, id по строке на каждый, а не маркер скоупа [[3]]; сам скоуп фиксирует запись `skillsScope: project` в `config.yaml` [[5]]); альтернативы — флаг `--scope global` и переменная `OPENSPEC_SKILLS_SCOPE`. Флаг `--tools <id,…>` пропускает интерактивный выбор клиентов (список id — на странице Supported Tools [[3]]); `--profile core|custom` переопределяет глобальный профиль для этого запуска.

В интерактивном меню `openspec config profile` [[8]] показаны все **12 workflow**: 6 встроенных по умолчанию (`explore`, `propose`, `apply`, `update`, `sync`, `archive`) и 6 опциональных (`new`, `continue`, `ff`, `verify`, `bulk-archive`, `onboard`); роутер-навык `openspec` ставится с любым профилем. **Включите** `verify` (`openspec-verify-change`) и `bulk-archive` (`openspec-bulk-archive-change`) — в гайде они участвуют в пайплайне, но в core не входят. Невзаимодействующие формы: `openspec config profile core` (сброс к базовым шести; аргументом этой команды может быть только `core`) и `openspec config set profile custom` (возврат к сохранённому не-core набору, настроенному интерактивно). Затем синхронизируйте навыки и создайте схемы:

```bash
openspec update
openspec schema fork spec-driven intent-driven

```

#### Вариант Б: Существующий проект на OpenSpec 2.4.1 (Brownfield)

1. Завершите или заархивируйте текущие changes (`openspec archive <id>`).

2. Включите `verify` и `bulk-archive` через `openspec config profile` и выполните `openspec update`.

3. Создайте форк базовой схемы:

```bash
openspec schema fork spec-driven intent-driven

```

> **Важно:** `openspec schema fork` **не обновляет** `openspec/config.yaml` автоматически — схему по умолчанию мы пропишем вручную на следующем шаге.

> **Перенос сетапа между проектами:** каталоги `openspec/schemas/` с готовым `intent-driven` можно публиковать как **preset-коллекцию** (репозиторий с `schemas/` и `presets/`, подключение `openspec preset` и полем `presets:` в `config.yaml`) [[9]] — тогда новые проекты получают тот же набор схем и артефактов одной ссылкой вместо ручного копирования каркаса.

### Шаг 3. Настройка `openspec/config.yaml`

Замените содержимое `openspec/config.yaml` целиком [[5]]:

```yaml
schema: intent-driven
skillsScope: project

context: |
  This project uses an open-source, LSP-oriented OpenSpec + /ovd-clarify workflow.
  1. Before editing code, use LSP (Go to Definition, Find All References, Diagnostics).
  2. Every requirement in specs/ MUST have a unique ID such as REQ-001, REQ-002.
  3. Do NOT modify or weaken existing test assertions without explicit justification in proposal.md.
  4. Use `rg` (`grep_search`) for REQ-ID text search — `-F` for literal IDs (`rg -F "REQ-042"`), the regex `REQ-[A-Z0-9]+(-[A-Z0-9]+)*` only for extraction from `specs/`; use `ast-grep` for structural code search.
  5. Self-Debug Rule: when a test fails or a compiler/LSP error occurs, first explain in writing what the code currently does and why the external signal (`test-trace.jsonl`, compiler error, or LSP diagnostic) indicates a mismatch. Never retry blindly without a new external signal.
  6. Keep `.gitignore` committed: it excludes `test-trace*.jsonl`, `junit.xml`, `.tmp/` — and NEVER `openspec/changes/*/targets.txt` (the commit gate cross-checks it via git; apply-loop fails on an ignored targets file).

rules:
  proposal:
    - "Specify `parent_epic: <id|null>` at the top of the document."
    - "NEVER store impact scans only in `.tmp/` (git-ignored and lost across fresh sessions / worktrees). Write the exact file list (1 path per line) to git-tracked `openspec/changes/<id>/targets.txt` via `rg -l` and compiler/typechecker errors (`TYPECHECK_CMD`)."
    - "Never estimate counts like `~200 places in 128 files` without enumerating every file in `targets.txt`."
    - "If `wc -l targets.txt` is `> 10`, apply `ast-grep --rewrite` first instead of editing 100+ files one by one; pilot the pattern on 3–5 files (including one negative must-not-match control) before the mass rewrite, and run `TYPECHECK_CMD` + `TEST_CMD` after it."
    - "Format Impact Map strictly as 5 columns: Symbol | File | Role | Action (create/update/migrate/unchanged) | Rationale."
    - "The Impact Map table MUST NOT be empty: at least one row with Action create/update/migrate and a concrete file path — the commit gate rejects empty or placeholder-only tables (bugfixes included)."
  specs:
    - Write verifiable requirements with REQ-XXX identifiers.
    - When designing auth, crypto, SQL/DB, user input, file handling, APIs, or IaC, check the matching domain rules in `.agents/skills/codeguard/` before finalizing specs.
    - For auto-merge into openspec/specs/ on archive, format specs/<capability>/spec.md as delta specs (## ADDED/MODIFIED/REMOVED/RENAMED Requirements + #### Scenario:).
  design:
    - "Conditional artifact: create design.md only for cross-cutting changes (3+ modules), new external dependencies or data-model changes, security/performance/migration complexity, or unresolved technical ambiguity; skip it otherwise and say so."
    - "Reconcile design decisions against the full `Impact Map` from proposal.md; if repo-wide dependency discovery reveals broader coupling than assumed, update design.md to cover all affected boundaries."
    - Record decisions with rationale and alternatives; for trust-boundary decisions (auth, crypto, SQL/DB, input, files, API, IaC) cite the matching `.agents/skills/codeguard/` rule.
  review:
    - "Verify `openspec/changes/<id>/targets.txt` exists in git (not `.tmp/`), is non-empty, and matches a fresh `rg -l` / `TYPECHECK_CMD` check across the repo."
    - "Perform a two-way audit: (1) Spec-to-Code (verify every REQ-XXX against code/LSP) and (2) Code-to-Spec Audit (for every changed symbol/contract in proposal.md, verify every consumer appears in `targets.txt` and `specs/`)."
    - "If ANY consumer of a changed contract exists in the repo and is missing from specs/ and Impact Map (or marked `unchanged` without valid proof), emit ONE top-level `<finding severity=\"CRITICAL\">Unaccounted consumers: <file>:<symbol>; ...</finding>` listing every missing consumer, and set `verdict=NEEDS_REVISION`."
    - Cover every REQ-XXX from specs/ with a corresponding <requirement> element.
    - For REMOVED/RENAMED delta requirements (no implementation obligation) use covered='n/a'; unlike covered='false' it never blocks verdict=READY.
    - Record defects not tied to a single requirement (design-vs-specs conflicts, missing consumers, underspecified cross-cutting contracts) as top-level <finding severity="..."> elements before <verdict> — at most 2 top-level findings (XSD maxOccurs="2"); group related defects into one. Findings nested in <requirement> are uncapped.
    - Ensure `status` and `<verdict>` match (READY or NEEDS_REVISION).
  tasks:
    - "Generate `tasks.md` strictly AFTER `targets.txt` is complete and `review.xml` reaches `verdict=READY`."
    - "If `wc -l targets.txt > 10`, Task 1.1 MUST pilot the `ast-grep` pattern on 3–5 files (one negative must-not-match control), then run `ast-grep --rewrite`; remaining files from `comm -23` are batched by module/directory."
    - "For medium and large tasks, append the 5-column Coverage Map & Verification Receipt table (REQ-ID | Code File | Test / Proof | Assurance | Not checked / Assumption) at the end."
    - "Within a task, identical read-only checks SHOULD run as one batch script instead of separate tool calls (see AGENTS.md rule 8)."

operations:
  apply:
    guidance:
      - Before implementation, verify `openspec/changes/<id>/targets.txt` exists and `review.xml` has `verdict=READY`.
      - "When the change fixes a bug, the first task must be a failing fail-to-pass regression test captured in `test-trace.jsonl` before the minimal fix; NEVER weaken existing assertions."
      - "Circuit Breaker on Unaccounted Scope: if during apply you discover ANY file that must be changed but is NOT listed in `targets.txt`, STOP `apply` immediately and update `targets.txt` + `proposal.md` before editing."
      - "If `wc -l targets.txt > 10`, pilot the `ast-grep` pattern (3–5 files + one negative must-not-match control), then apply `ast-grep --rewrite`; NEVER manually edit 100+ files one by one in chat turns."
      - "Before declaring apply complete, check `BASE=$(git merge-base main HEAD 2>/dev/null || git merge-base master HEAD 2>/dev/null || echo HEAD); comm -23 <(sed -e 's/\\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' openspec/changes/<id>/targets.txt | grep -vE '^(#|$)' | LC_ALL=C sort -u) <({ git diff --name-only \"$BASE\"; git ls-files --others --exclude-standard; } | LC_ALL=C sort -u)` is empty, run `RESIDUAL_CMD` (0 matches), `TYPECHECK_CMD`, and `TEST_CMD`."
      - Before writing or editing security-relevant code (auth, crypto, SQL/DB, user input, files, API, IaC), explicitly read ONLY the matching domain reference file(s) in `.agents/skills/codeguard/` — usually one, some domains span 2-3 (SQL/DB -> input-validation-injection.md + data-storage.md). Do NOT load all CodeGuard rules at once.
      - After each task block, compare `git status --short` against the files listed in tasks.md to prevent untracked edits.
      - "On any test failure or LSP diagnostic error, apply Self-Debug: (1) cite the external signal (`test-trace.jsonl` / LSP), (2) explain the current code behavior and root cause, (3) apply the minimal fix."
      - If a key symbol signature or location changes, update the matching rule in openspec/ast-rules/*.yml.
      - Before checking off `- [x]` in tasks.md, verify EVERY linked REQ-XXX from specs/ against the actual code (LSP + `read_file`).
      - After all tasks and tests pass, run `/openspec-verify-change`, `/open-code-review-delegate`, and (for medium/large or security-critical changes) Cloudflare `security-audit` in `diff-review` mode once against `main` with `--baseline`.
  archive:
    guidance:
      - Use `/openspec-bulk-archive-change` for epics with child changes.
      - "Prefer the archive skills: they sync delta specs into `openspec/specs/` first (the CLI's deterministic merge is in maintenance mode). For a change without spec deltas (refactor, tooling, docs) set `skip_specs: true` in `openspec/changes/<id>/.openspec.yaml` before archiving (when the change was scaffolded by the workflow skills — the skill runs `openspec new change` internally, which writes it automatically for spec-less schemas); never set it while files exist under the change's `specs/`."

lifecycle:
  actions:
    verify-review-ready:
      title: Verify review.xml is READY before apply
      instructions: |
        Confirm that review.xml exists for the active change and has verdict=READY
        If verdict=NEEDS_REVISION, stop and report.
    check-untracked-edits:
      title: Compare modified files before archive
      instructions: |
        Run `git status --short` and verify all modified files match tasks.md.
        If the change has no spec deltas (empty specs/, tooling/docs), set
        `skip_specs: true` in its `.openspec.yaml` before archiving. If specs/ uses
        free-form REQ-XXX without delta Scenarios, warn that the CLI fallback
        `--skip-specs --no-validate` applies only in that case.
  triggers:
    - on: change.apply.before
      action: verify-review-ready
      mode: auto
    - on: change.archive.before
      action: check-untracked-edits
      mode: suggest
```

> **YAML-нюанс:** значения, содержащие `: `, берите в двойные кавычки (см. `rules.proposal` и `operations.apply.guidance`). Без кавычек YAML прочитает их как вложенные ключи, и `openspec update` молча проигнорирует правило `proposal` и всю `guidance` для `apply`.

### Шаг 4. Настройка схемы `intent-driven` и шаблонов

Схемы и артефакты настраиваются штатными средствами кастомизации OpenSpec [[4]].

#### 4.1. Файл `openspec/schemas/intent-driven/schema.yaml`

```yaml
name: intent-driven
version: 1
description: Intent-driven schema with mandatory XSD-validated review before tasks

artifacts:
  - id: proposal
    generates: proposal.md
    description: Change rationale, parent_epic, Impact Map, and scope boundaries
    template: proposal.md
    requires: []

  - id: specs
    generates: specs/**/*.md
    description: Verifiable requirements (REQ-XXX and/or delta Scenarios for archive)
    template: spec.md
    requires: [proposal]

  - id: design
    generates: design.md
    description: Technical design decisions for the change
    template: design.md
    instruction: |
      Conditional artifact. When to include design.md (create only if any apply):
      - Cross-cutting change (multiple services/modules) or new architectural pattern
      - New external dependency or significant data model changes
      - Security, performance, or migration complexity
      - Ambiguity that benefits from technical decisions before coding
      Otherwise skip this artifact and say so. Dependencies are enablers, not
      gates: if review stays blocked only because design was skipped, proceed.
      Sections: Context; Goals / Non-Goals; Decisions (why X over Y, alternatives);
      Risks / Trade-offs ([Risk] -> Mitigation); Migration Plan; Open Questions.
      Focus on architecture and approach, not line-by-line implementation.
    requires: [proposal]

  - id: review
    generates: review.xml
    description: Formal REQ-XXX coverage review validated against scripts/ovd/hooks/ovd-review.xsd
    template: review.xml
    requires: [specs, design]

  - id: tasks
    generates: tasks.md
    description: Step-by-step implementation plan and coverage map (after READY review)
    template: tasks.md
    requires: [review]

apply:
  requires: [tasks]
  tracks: tasks.md

```

`design` повторяет семантику встроенной схемы `spec-driven` [[57]]: артефакт объявлен в графе (`review` требует `[specs, design]`), но **условный** — его `instruction` помечает его опциональным («create only if…»), и навыки `propose`/`ff` пропускают его, объявив пользователю; «Dependencies are enablers, not gates» — если `review` остаётся `blocked` только из-за пропущенного `design`, навыки пишут его всё равно. Статус `skipped` CLI резервирует за `skip_specs` (для `specs`), поэтому пропуск `design` — решение агента по `instruction`, а не состояние в графе.

**Важное различие для `specs/`** [[56](06_istochniki.md#src-56)]: навык `/openspec-archive-change` перед переносом в архив сначала синхронизирует дельта-спецификации в `openspec/specs/` (через `/openspec-sync-specs`; CLI-мердж `openspec archive` — maintenance mode). Отсюда три маршрута архивации:

* **Дельта-формат** (`## ADDED/MODIFIED/REMOVED/RENAMED Requirements`, `### Requirement:`, `#### Scenario:`) — штатный путь: `/openspec-archive-change` валидирует и смержит дельты в `openspec/specs/<capability>/spec.md`.
* **Change без дельт вовсе** (рефакторинг, tooling, docs) — задайте **`skip_specs: true`** в `openspec/changes/<id>/.openspec.yaml`: `openspec validate` принимает ноль дельт, а артефакты, генерирующие `specs/`, считаются выполненными (в `openspec status`/`view` артефакт помечается `skipped`). Поле нельзя задавать, если файлы в `specs/` уже есть — это ошибка валидации.
* **Свободные REQ-XXX без `#### Scenario:`** в существующих `specs/` (наследие до дельта-формата) — `skip_specs` недоступен (файлы есть), поэтому остаётся CLI-обход `openspec archive <id> --skip-specs --no-validate` (`--no-validate` помечен в CLI-справке как «not recommended, requires confirmation»); надёжнее мигрировать такие файлы в дельта-формат.

Если REMOVED-дельта опустошает capability, удаление главного спека при архивации требует `retire_capabilities: true` в том же `.openspec.yaml` (удаление восстанавливаемо только из git — это осознанно оставлено автору change).

#### 4.2. Шаблон `openspec/schemas/intent-driven/templates/proposal.md`

Замените стандартный шаблон OpenSpec целиком: `parent_epic` в первой строке, замысел, обязательная таблица `Impact Map` со всеми найденными потребителями (заполняется трёхслойным поиском до генерации `tasks.md`), явные границы и раздел о целостности тестов.

```markdown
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
using `rg -l` and compiler/typechecker errors (`TYPECHECK_CMD`). -->

- **Targets file:** `openspec/changes/<id>/targets.txt` (`<exact line count via wc -l>`)
- **Strategy:** `direct` (`<= 10 files`) | `ast-grep --rewrite + tail` (`> 10 files`)
- **Residual check (`RESIDUAL_CMD`):** `<rg/grep command returning exit 1 when 0 matches remain (ast-grep run --json=compact natively returns 0/1/2; see pre-commit comment)>`

| Target Symbol / Contract | Consumer File / Location | Role (`def`/`call-site`/`impl`/`dto`/`schema`/`test`/`config`) | Action (`create`/`update`/`migrate`/`unchanged`) | Rationale / Strategy |
| :--- | :--- | :--- | :--- | :--- |
| `<Module.method>` | `src/...` | `def` | `update` | `<Exact change; use ast-grep --rewrite if >10 files>` |

## Out of Scope

- <Explicit non-goals not connected to changed contracts>

## Test Integrity

<Any intentional change to existing behavior. If assertions change, justify it here.>

## Impact

- Specs: `specs/<capability>/spec.md`
- Code: `<paths>`
- Risks: <migrations, rollout, rollback>

```

#### 4.3. Шаблон `openspec/schemas/intent-driven/templates/spec.md`

Дельта-спецификация с `REQ-XXX` и `#### Scenario:` — навык `/openspec-archive-change` смержит её в `openspec/specs/<capability>/spec.md` (CLI-мердж — maintenance mode, см. примечание к Шагу 4.1; формулировка — в help-тексте исходников CLI, issue #2033). Перед `openspec validate` удалите неиспользуемые секции-примеры `## MODIFIED/RENAMED/REMOVED Requirements`: CLI парсит заголовки даже внутри HTML-комментариев.

```markdown
# Spec: <capability>

Every requirement MUST carry a unique `REQ-<номер>` identifier (for example `REQ-001`). Use the delta format
(`## ADDED Requirements`, `### Requirement:`, `#### Scenario:`) so `openspec archive`
can merge the file into `openspec/specs/<capability>/spec.md`.

## ADDED Requirements

### Requirement: REQ-001 <short title>
The system SHALL <verifiable behavior>.

#### Scenario: <scenario name>
- **WHEN** <trigger or input>
- **THEN** <observable outcome>

### Requirement: REQ-002 <short title>
The system SHALL <verifiable behavior>.

#### Scenario: <scenario name>
- **WHEN** <trigger or input>
- **THEN** <observable outcome>

## MODIFIED Requirements

<!--
Delete this section if unused. When a requirement changes, add here a real
heading: three hashes, then "Requirement: REQ-00N <short title>", then the
full updated requirement text with its scenarios.
Do NOT leave commented-out headings as examples: openspec validate parses
headings even inside HTML comments.
-->

## REMOVED Requirements

<!--
Delete this section if unused. When a requirement is removed, add here a real
heading: three hashes, then "Requirement: REQ-00N <short title>", then a
"Reason: <why it is removed>" line.
-->

```

#### 4.4. Шаблон `openspec/schemas/intent-driven/templates/design.md`

Создайте файл целиком; структура повторяет встроенный шаблон `spec-driven` [[57]] с двумя надстройками — отсылка к `codeguard` для решений на границах доверия и явное условие пропуска (ALIGN с полем `instruction` из Шага 4.1).

```markdown
# Design

<!-- Conditional artifact: create only for cross-cutting changes, new dependencies or
data-model changes, security/performance/migration complexity, or unresolved technical
ambiguity. Otherwise skip this file and say so. -->

## Context

<!-- Current state and constraints that shape the approach. See proposal.md for motivation - don't restate it -->

## Goals / Non-Goals

**Goals:**
<!-- What this design aims to achieve -->

**Non-Goals:**
<!-- What is explicitly out of scope -->

## Decisions

<!-- Key design decisions with rationale and alternatives considered (why X over Y).
For decisions touching trust boundaries (auth, crypto, SQL/DB, input, files, API, IaC),
cite the matching rule from .agents/skills/codeguard/. -->

## Risks / Trade-offs

<!-- Known risks and trade-offs. Format: [Risk] -> Mitigation -->

## Migration Plan

<!-- Steps to deploy, rollback strategy (if applicable) -->

## Proof Strategy *(required only when `x-formal != none`; omit otherwise)*

- **Lane & semantics:** `breeze` (`wp`|`sc`|`wp,sc`) | `flight`
- **Target functions:** `<file>:<symbol>`
- **Formally proved (REQ-XXX):** `<plain rule + theorem name>`
- **SPOT / Refute:** `<positive example>` / `<false twin verifier must reject>`

## Trusted Boundary (TCB) *(required only when `x-formal != none`)*

| Component | Why trusted (not proved) | Empirical test | `// TRUSTED:` marker |
| :--- | :--- | :--- | :--- |
| `<component>` | `<reason>` | `<test path>` | `// TRUSTED: <reason>` |

## Explicitly Not Promised *(required only when `x-formal != none`)*

<!-- List properties outside both formal proof and tests: latency, hung network/DB, rate limits, UI rendering. -->

## Open Questions

<!-- Only genuinely deferrable unknowns - if a question would change specs/, the approach,
or the task breakdown, resolve it with the user now. Omit this section if none. -->

```

#### 4.5. Шаблон `openspec/schemas/intent-driven/templates/review.xml`

```xml
<review status="NEEDS_REVISION">
  <requirement req_id="REQ-001" covered="false">
    <finding severity="MAJOR">Describe the specification gap or conflict.</finding>
  </requirement>
  <requirement req_id="REQ-002" covered="true"/>
  <!-- REMOVED/RENAMED-дельты (нет обязательства реализации): covered="n/a" — READY не блокирует.
       Конфликты вне конкретного REQ (design vs specs, недоопределённые сквозные контракты):
       top-level <finding severity="MAJOR">...</finding> перед <verdict>
       (не более 2 top-level — XSD maxOccurs="2"; смежные дефекты группируй в один finding). -->
  <verdict>NEEDS_REVISION</verdict>
</review>
```

#### 4.6. Шаблон `openspec/schemas/intent-driven/templates/tasks.md`

Замените стандартный шаблон и оставьте «Coverage Map» в самом конце файла:

```markdown
## 1. Implementation

- [ ] 1.1 *(If `wc -l targets.txt > 10`)* Pilot `ast-grep run --pattern '<p>' -l <lang>` on 3–5 representative files including one negative control (a file that must NOT match) and inspect the hits; then run `ast-grep run --pattern '<p>' --rewrite '<r>' -l <lang> -U` (`-U`/`--update-all` — неинтерактивная in-place правка; `-i`/`--interactive` только в живой сессии — в headless-цикле он виснет/падает), re-run `TYPECHECK_CMD` + tests, then inspect remaining files with `comm -23`.
- [ ] 1.2 <Edit remaining module/contract slice from `openspec/changes/<id>/targets.txt`.>
- [ ] 1.3 <Add or extend tests covering the new behavior.>

## 2. Merge-Readiness Verification

- [ ] 2.1 Confirm `BASE=$(git merge-base main HEAD 2>/dev/null || git merge-base master HEAD 2>/dev/null || echo HEAD); comm -23 <(sed -e 's/\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' openspec/changes/<id>/targets.txt | grep -vE '^(#|$)' | LC_ALL=C sort -u) <({ git diff --name-only "$BASE"; git ls-files --others --exclude-standard; } | LC_ALL=C sort -u)` is empty.
- [ ] 2.2 Confirm `RESIDUAL_CMD` returns 0 remaining old occurrences.
- [ ] 2.3 Run repository-wide `TYPECHECK_CMD` and `scripts/ovd/hooks/ovd-run-tests-with-trace.mjs`.

## Coverage Map & Verification Receipt

<!-- Assurance: Proven (Lean + Mutation Check killed) | Tested (unit/e2e/qa-check) | Trusted (// TRUSTED + boundary test) | Not applicable (out of scope/not promised) -->

| REQ-ID | Code File | Test / Proof | Assurance | Not checked / Assumption |
| :--- | :--- | :--- | :--- | :--- |
| REQ-001 | `src/...` | `tests/...` | `Tested` | Specific test inputs only |

```


#### 4.7. Проверка схем

Команды выполняются из корня проекта — каталога, содержащего `openspec/`; в OpenSpec 2.4.1 группа `openspec schema` помечена как экспериментальная.

```bash
openspec schema validate intent-driven

```

### Шаг 5. Установка локальных навыков в `.agents/skills/`

Создайте локальные навыки проекта в `.agents/skills/<имя-навыка>/SKILL.md` (читаются Qwen Code, Gemini CLI, OpenCode, Claude Code и Codex) [[2]]: 6 базовых `ovd-*` и `qa-check`. Собственные навыки проекта используют префикс `ovd-` (openspec-verified development — имя руководства) — он отделяет их от генерируемых `openspec-*` и сторонних (`codeguard`, `security-audit`, `open-code-review-delegate`, `playwright-cli`, `code-proof`). Документированное исключение из префикса — `qa-check` (команда `/qa-check` задана интерфейсом навыка) и его режим `/qa-check lean`; это явно оговорено в Разделе 7. Навыки ссылаются на скрипты из `scripts/ovd/hooks/` — эти файлы появятся на Шаге 8; порядок шагов менять не нужно.

1. **`.agents/skills/ovd-clarify/SKILL.md`**

```markdown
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
1. Build the affected-file list via the three-layer search (AGENTS.md rule 1), parallelizing independent calls: (1) definitions of the changed symbols — `ast-grep` + LSP Go-to-Definition; (2) direct references/call sites — LSP Find-All-References + `rg -l`; (3) importers, inheritors, contract implementers — LSP type hierarchy + `rg -l` on import/inherit names; stay within 2 hops of the changed symbols and exclude stdlib/vendor/generated paths. For typed languages, verify against `TYPECHECK_CMD` compiler errors. If `openspec/changes/<change-id>/` does not exist yet, create it first by running `openspec new change <change-id> --schema intent-driven` yourself (this is an agent-internal CLI call; never ask the user to run it, and never mkdir by hand — `.openspec.yaml` must be generated by the CLI). Save the exact file list (1 path per line) to git-tracked `openspec/changes/<change-id>/targets.txt` (NEVER `.tmp/`) and stage it with `git add openspec/changes/<change-id>/targets.txt` (or commit before launching `/openspec-feature`). If `wc -l targets.txt > 10`, plan a piloted `ast-grep --rewrite` pass (pilot pattern on 3–5 files including one negative must-not-match control) before manual edits.
2. Present a concise summary of discovered affected layers/consumers and formulate 2-5 multiple-choice questions (`a/b/c`):
   - (a) When a question depends on existing code, include 2-4 lines of factual LSP context first so the user can answer without opening source.
   - (b) For any requirement containing "only", "must not", "never", "forbidden", or "exclusively", check necessity vs sufficiency (implication `=>` vs biconditional `<=>` — e.g. "token only with valid password" is satisfied by rejecting everyone; ask whether valid password must also always succeed).
   - (c) When options differ on a single edge case (`>=` vs `>`, discount before/after threshold), show a 1-line comparison (`input -> a -> b`).
   Question 1 MUST address contract compatibility across discovered consumers (e.g., `1a` preserve backward compatibility via adapter/default arguments vs `1b` update all discovered call-sites directly).
2b. Selective `x-formal` trigger (Rule of Three YES): propose `x-formal: breeze` in `.openspec.yaml` ONLY if all three hold simultaneously: (1) high cost of bug (money, permissions, security, data corruption), (2) rule can be stated as a crisp invariant (not UX/copy), (3) example-based tests can easily miss an edge input. UI, styling, buttons, copy, configs, and simple CRUD are ALWAYS `x-formal: none` (do not even offer `code-proof`). Do not offer `flight` without an explicit human request.
3. Stop and wait for the user's compact reply (e.g., `1a 2c 3b`). Record the confirmed answers in your handoff summary so `/openspec-propose` writes them into `proposal.md` (`Impact Map`) and `specs/` (if `proposal.md` and `specs/` already exist, update them via `/openspec-update-change`).

# Final Reminder
Keep output brief and actionable. Never guess hidden contracts — ask first.

```

2. **`.agents/skills/ovd-goldfish-review/SKILL.md`**

```markdown
---
name: ovd-goldfish-review
description: Isolated specification review generating review.xml validated against scripts/ovd/hooks/ovd-review.xsd.
---
# Core Mandates
- Read ONLY `proposal.md`, `specs/**/*.md`, `targets.txt`, and `design.md` (when present) of the active change (ignore prior conversation history).
- Do NOT modify source code; edit only `review.xml`.
- Analyze feasibility freely via LSP first, then produce strict XML.
- Make all independent read-only checks (reading `specs/`, LSP queries) in parallel.

# Primary Workflows
1. **Spec-to-Code Pass:** List all `specs/` files, extract every `REQ-XXX` in one batched grep pass, and verify referenced symbols, types, and dependencies in parallel via LSP. If `design.md` exists, check that its decisions match `specs/` and log a top-level `<finding>` on any contradiction.
2. **Code-to-Spec Audit (`targets.txt` Completeness):** Independently re-run `rg -l` / `ast-grep` / LSP (plus `TYPECHECK_CMD` when changing a signature) across the entire repo and verify every consumer appears in git-tracked `openspec/changes/<change-id>/targets.txt` (NEVER `.tmp/`). Any unaccounted file or `~` estimate MUST be aggregated into ONE top-level `<finding severity="CRITICAL">Unaccounted consumers: <path>; ...</finding>` listing all of them.
3. Write `openspec/changes/<change-id>/review.xml`: map every `REQ-XXX` to `<requirement req_id="REQ-XXX" covered="true|false|n/a">`; use `covered="n/a"` ONLY for REMOVED/RENAMED delta requirements (the gate rejects `n/a` on ADDED/MODIFIED when verdict=READY). Element order per XSD: all `<requirement>` elements first, then top-level `<finding>` elements (at most 2 — XSD `maxOccurs="2"`; group related defects into one finding), then `<verdict>`.
4. Set `status="NEEDS_REVISION"` and `<verdict>NEEDS_REVISION</verdict>` if any `<finding severity="CRITICAL">` or `covered="false"` exists; otherwise set `READY`.
5. Validate immediately: `xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd openspec/changes/<change-id>/review.xml && OPENSPEC_CHANGE=<change-id> node scripts/ovd/hooks/ovd-validate-review.mjs` — fix schema or gate errors and re-run until both exit 0.

# Final Reminder
Every `REQ-XXX` in `specs/` MUST appear in `review.xml` without omissions. Keep findings concise and factual.
```

3. **`.agents/skills/ovd-spec-completeness/SKILL.md`**

```markdown
---
name: ovd-spec-completeness
description: 1-to-1 verification of REQ-XXX coverage in code and tests before commit.
---
# Core Mandates
- Never mark a requirement covered without directly inspecting the code and test via LSP / `read_file`.
- Do NOT modify or weaken existing test assertions.
- Make independent file reads in parallel; update `tasks.md` sequentially after checks complete.

# Primary Workflows
1. Run `openspec status --change "<change-id>" --json` and extract all `REQ-XXX` from `specs/` using `grep_search` (or `rg "REQ-[A-Z0-9]+(-[A-Z0-9]+)*"`).
2. Confirm `BASE=$(git merge-base main HEAD 2>/dev/null || git merge-base master HEAD 2>/dev/null || echo HEAD); comm -23 <(sed -e 's/\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' openspec/changes/<change-id>/targets.txt | grep -vE '^(#|$)' | LC_ALL=C sort -u) <({ git diff --name-only "$BASE"; git ls-files --others --exclude-standard; } | LC_ALL=C sort -u)` is empty and `RESIDUAL_CMD` returns 0 matches. Then verify each `REQ-XXX` against actual implementation code and tests in one batched read-only script — search literal IDs with `rg -F "REQ-042"` (fixed-string; regex only for extracting IDs from `specs/`); write only diagnostic logs to `.tmp/`.
3. Update the "Coverage Map & Verification Receipt" 5-column table in `tasks.md` and compare changed files against `git status --short`.

# Final Reminder
If any implementation gap is found, list the uncovered `REQ-XXX` explicitly and block the commit. Never claim full coverage without reading the actual files.
```

4. **`.agents/skills/ovd-blind-regeneration/SKILL.md`**

```markdown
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

```

5. **`.agents/skills/ovd-fix-findings/SKILL.md`**

```markdown
---
name: ovd-fix-findings
description: "Triage /openspec-verify-change, ocr, security-audit, Semgrep/OSV-Scanner, and /qa-check findings: autonomously fix current-change defects using Self-Debug on external signals, leaving future tasks untouched."
---
# Core Mandates
- Strictly separate findings into: (A) current-change implementation/security defects and (B) future-stage work (prod rollout, E2E staging, sibling features).
- NEVER edit code or create stubs for group (B) — mark them `[DEFERRED]`.
- Self-Debug: before fixing any defect, explain in writing what the code does and why the external signal (`test-trace.jsonl`, LSP diagnostic, verify, `ocr`, `security-audit`, or `/qa-check` evidence / `code-proof` `replay.*`) indicates a failure. Never edit blindly.
- Do NOT modify existing test assertions to fit broken code.
- Comments: default to none — do not add unnecessary comments during fixes.
- Batch the read-only inspection: gather reports and files via one generated script pass; apply fixes as direct, individually confirmed edits, never inside a script loop.

# Primary Workflows
1. Read `proposal.md`, `specs/**/*.md`, `tasks.md`, `test-trace.jsonl` (if present), the verification / `ocr` / `security-audit` report (`diff-review` artifacts in `$OUT` — skeleton convention `.tmp/security-audit/`: `review-result.json`, `review-comment.md`), local Semgrep/OSV reports when present (`.tmp/semgrep/report.json`, `.tmp/osv/report.json`), and `/qa-check` report(s) in `qa-explore/reports/` (including `replay.*` paths from `/qa-check lean`) in one batched read-only pass (full inventory in the `.tmp/` scratchpad, not in chat), and run `openspec status --change "<change-id>" --json`.
2. Classify each finding (for `security-audit` diff-review, read `findings[]` of `review-result.json`: prioritize `severity: critical|high` with `confidence: high`; gate exit `2` means the review did not run — re-run it, do not fix; gate exit `3` — first complete the verdict check and act on `confirmed` findings only; gate exit `4` means the diff budget was not fully covered — re-run on the uncovered slice or escalate before marking clean):
   - `[FIX_NOW]`: code/migration/test violates a `REQ-XXX` in current `specs/`, a task in `tasks.md`, or a code-review/security rule.
   - `[SPEC_CONFLICT]`: contradiction within `specs/` itself (requires `/openspec-update-change`, do not patch code blindly).
   - `[DEFERRED]`: requires prod environment, E2E staging, or belongs to future changes.
3. Sequentially for each `[FIX_NOW]`: write a brief Self-Debug explanation from the external signal -> fix the root invariant -> check LSP diagnostics and run `scripts/ovd/hooks/ovd-run-tests-with-trace.mjs`.
4. Update checkboxes and the "Coverage Map & Verification Receipt" table in `tasks.md`, then re-run `/openspec-verify-change <change-id>` (and `ocr` / `security-audit` `diff-review` / `/qa-check` if they triggered the fix).

# Final Reminder
Confirm zero `[DEFERRED]` items were touched and all `[FIX_NOW]` items pass tests. Escalate to the user ONLY on `[SPEC_CONFLICT]`. Report outcomes faithfully.

```

6. **`.agents/skills/ovd-route-task/SKILL.md`** — роутер задачи по масштабу; для средних и крупных задач направляет в автономный конвейер `/openspec-feature` (Раздел 5), для 1–2 файлов — в ручной маршрут 4.1:

```markdown
---
name: ovd-route-task
description: Automatic routing to the right OpenSpec workflow by task scale (small, medium, or large).
---
# Core Mandates
- Do NOT modify code during classification.
- Make all independent read-only searches (LSP, `read_file`, `grep_search`, `glob`) in parallel.

# Primary Workflows
1. Assess task scale and route by size (bugfixes use the same routes; see notes below):
   - Small (1-2 files, unambiguous; default `x-formal: none`; do NOT invoke `code-proof` on UI/styling/configs/simple CRUD) -> `/openspec-propose` (`intent-driven`, `design.md` skipped) -> `review.xml` (author-filled, verdict=READY; mechanical gate mandatory) -> `/openspec-apply-change` -> `/openspec-verify-change` (findings -> `/ovd-fix-findings`) -> `security-audit diff-review` when trust boundaries are touched -> `/openspec-archive-change`. Do NOT use the autonomous pipeline here (overhead without benefit).
   - Medium (3+ modules or unclear contracts) -> `/openspec-explore` + `/ovd-clarify` (Fork `ro-research` for 3+ modules) -> `/openspec-propose` (with `design.md`; set `x-formal: breeze` in `.openspec.yaml` ONLY if all three hold: high cost of bug + formalizable invariant + edge-case risk; otherwise `x-formal: none`) -> then hand off to the autonomous pipeline: `/openspec-feature <change-id>` (Qwen Code workflow, guide §5) runs goldfish review loop (`goldfish-reviewer`, NEEDS_REVISION -> `/openspec-update-change` until `READY`) -> fresh-context apply -> `/openspec-verify-change` + `/ovd-spec-completeness` (`/ovd-fix-findings` on gaps) -> `/open-code-review-delegate` + `security-audit diff-review --baseline` -> commit; it STOPS before archive. Without Qwen Code workflows, run the same chain manually: goldfish loop -> fresh session `/openspec-apply-change` -> verify -> code review -> commit. Finish manually: `/openspec-archive-change`.
   - Large (epic; `x-formal: flight` only on explicit human request for critical multi-module core/protocols) -> parent change (`intent-driven`, `design.md` mandatory) + child changes with `parent_epic` -> one git worktree per child -> each child through the medium route (nested `/openspec-feature` per child; alternatives: `/coordinate` Agent Team or Agent Board, both experimental) -> `security-audit unit-review` (`--baseline --stale-only`) on the epic branch -> `/openspec-bulk-archive-change`.
2. Bugfix notes (no separate route): first task under `/openspec-apply-change` is a failing `fail-to-pass` regression test captured in `test-trace.jsonl`, then Self-Debug -> minimal fix; never weaken existing assertions. If the fix changes a public contract, treat it as an architectural decision: medium route with mandatory `design.md`.
3. Autonomous pipeline escalations (`status: BLOCKED` from `/openspec-feature`): `SCOPE_DRIFT` -> `/openspec-update-change` + review gate, then restart; `SPEC_CONFLICT` -> human decision, `/openspec-update-change` + review gate, then restart. Never archive from inside the pipeline.
4. Unsure about the route or the change state -> invoke the `/openspec` router skill and ask.

# Final Reminder
Never start editing code before completing the selected planning and review route.

```

7. **`.agents/skills/qa-check/SKILL.md`** — браузер-first QA-навык `/qa-check` (advisory; опциональный `/qa-check lean` подключает `code-proof`). Его полный разбор — в [Разделе 7](07_qa_check.md): интерфейс `/qa-check` и `/qa-check lean`, вывод `id`/`url`/`role`/`mode`, браузерная фаза в видимом Chrome (`--browser=chrome --headed`), вердикт до чтения кода, отчёт SBTM/PROOF в `qa-explore/reports/` и отдельный формальный блок `code-proof` (`breeze`/`flight`).

#### Внешние навыки и инструменты (`CodeGuard`, `ocr`, `security-audit`, `playwright-cli`, `code-proof`)

Все команды ниже выполняйте **из корня проекта** (относительные пути `.agents/skills/...` иначе уйдут не туда); фиксированные пути `/tmp/<name>` — одноразовые копии, при параллельных установках на общей машине замените их на `mktemp -d`.

1. **CoSAI Project CodeGuard (только превентивные правила `skills/codeguard/`):**

```bash
# Рекомендуется фиксировать тег/SHA (например: --branch v2.0.0)
git clone --depth 1 https://github.com/cosai-oasis/project-codeguard.git /tmp/project-codeguard
rm -rf .agents/skills/codeguard
cp -r /tmp/project-codeguard/skills/codeguard .agents/skills/codeguard
rm -rf /tmp/project-codeguard

```

2. **Open CodeReview (`ocr`) в Delegation Mode:** (CLI ставится на Шаге 1; для `--format json` нужен `ocr` ≥ 1.9.0, для самого `ocr` — Git ≥ 2.41):

```bash
# Для командной работы зафиксируйте конкретный tag/commit через --branch <tag>
git clone --depth 1 https://github.com/alibaba/open-code-review.git /tmp/open-code-review
rm -rf .agents/skills/open-code-review-delegate
cp -r /tmp/open-code-review/skills/open-code-review-delegate .agents/skills/open-code-review-delegate
rm -rf /tmp/open-code-review

```

> Формат slash-команды `/open-code-review:delegate-review` появляется только при установке плагина `ocr` (Claude Code `/plugin marketplace add alibaba/open-code-review`; Copilot CLI `/plugins install ...`); в гайде и каркасе используется переносимый вариант — навык `open-code-review-delegate`, который читают все клиенты из `.agents/skills/`.

3. **Cloudflare `security-audit` (`diff-review` + `unit-review`):**

```bash
# Для командной работы зафиксируйте конкретный tag/commit через --branch <tag>
git clone --depth 1 https://github.com/cloudflare/security-audit-skill.git /tmp/security-audit-skill
mkdir -p .agents/skills
rm -rf .agents/skills/security-audit && cp -rL /tmp/security-audit-skill/skills/security-audit .agents/skills/security-audit
rm -rf /tmp/security-audit-skill

```

После установки выполните два разовых шага для точного `diff-review` без шума:

* Сгенерируйте в корне проекта `THREAT-MODEL.md` (командой агенту `write a threat model file for this repository`) и проверьте его вручную — файл фиксирует реальных атакующих и границы доверия [[22](06_istochniki.md#src-22)]. Обязателен формат навыка (маркер `<!-- threat-model-format: 1 -->` под заголовком): разделы `## System`, `## Principals`, `## Assets`, `## Wanted`, `## Not wanted`, `## Validation`, `## Surfaces`, `## Global invariants`, где каждая поверхность — заголовок `### S1 <name>` со строкой `- paths: <glob>` — только по ним `diff-review` сопоставляет изменённые файлы с поверхностями (иначе все файлы попадают «unmapped», и surface-логика молча не работает); каждая `Wanted`-запись указывает на поверхность, каждый инвариант — на место enforcement. Скелет в правильном формате уже лежит в каркасе.

* Запустите первичный `unit-review` (в изолированном контейнере или CI), чтобы получить `baseline.json` — далее `diff-review` будет отсекать уже известные дефекты и не заблокирует текущие задачи. Храните `baseline.json` и отчёты аудита в приватном хранилище/артефактах CI, а не в публичном Git; при размещении внутри репозитория выводите артефакты аудитов в игнорируемый scratchpad (например, `OUT=.tmp/security-audit/`) — корневые копии имён отчётов (`findings.json`, `review-result.json`, `*.sarif` и др.) также исключены в `.gitignore` (Шаг 8).

* *(Опционально для CI — цикл Cisco Flywheel [[20]]:)* если `diff-review` или `unit-review` выявил повторяющуюся архитектурную уязвимость вашего проекта, оформите её как локальное правило (антипаттерн + безопасный паттерн + тест) в `.agents/skills/codeguard/` и проверьте как обычный PR.

4. **Playwright CLI (`playwright-cli`)** — официальный навык для браузерной автоматизации (нужен `/qa-check`):

```bash
# --skills=agents кладёт навык в .agents/skills/playwright-cli/ (дефолт --skills ставит в .claude/skills/)
playwright-cli install --skills=agents
ls .agents/skills/playwright-cli/SKILL.md
```

5. **`code-proof` (Lean 4, lane `breeze` и `flight`)** — внешний навык для `/qa-check lean`; фиксируйте коммит и не коммитьте тяжёлые каталоги `.lake/` и `lake-packages/`:

```bash
git clone --depth 1 https://github.com/facebookresearch/code-proof.git /tmp/code-proof
git -C /tmp/code-proof rev-parse HEAD   # каркас зафиксирован на a9855841611852b50c570ee90a2f27e60556946c
rm -rf .agents/skills/code-proof
cp -r /tmp/code-proof/skills/code-proof .agents/skills/code-proof
rm -rf /tmp/code-proof
```

> Каталоги внешних навыков не редактируются; версии, коммиты и происхождение — в `docs/third-party-skills.md` и `sources/repositories.md`. Для `code-proof` используются только `breeze` и `flight` (третий тяжёлый lane исключён).

6. Обновите генерируемые навыки и симлинки OpenSpec (сторонние и `ovd-*` навыки клиенты читают напрямую из `.agents/skills/`, `openspec update` их не регистрирует):

```bash
openspec update

```

#### Допуск сторонних навыков и SafeSkill (опционально, Раздел 8)

Любой новый сторонний навык перед добавлением в `.agents/skills/` проходит допуск (подробно — [8.2](08_bezopasnost.md#82-входной-контроль-навыков-safeskillio)):

1. Зафиксировать происхождение: репозиторий/источник, коммит или версию, дату, SHA-256; запись — в `docs/third-party-skills.md`.
2. Прочитать `SKILL.md` и **все** файлы навыка: скрипты, бинарники, referenced-документы, манифесты.
3. Проверить сетевые вызовы (`curl`/`wget`/fetch), чтение `.env`, `~/.ssh`, `~/.aws`, переменных окружения, `eval`/shell/`child_process`, установку пакетов.
4. Для **публичных/некорпоративных** навыков — опционально прогнать через SafeSkill.io (веб/API или `npx safeskill` вне репозитория) и приложить `sha256`/`permalink`/вердикт; для **приватного кода** загрузка в облако запрещена. SafeSkill.io — единственное явное исключение из принципа 1 (раздел 8).
5. При обновлении — сравнить diff с допущенной версией и проверить новые файлы/сетевые адреса.
6. Записать решение о допуске; **никакой автоустановки** по ссылке или имени пакета — только фиксированный коммит/версия после проверки.

Semgrep и OSV-Scanner — **не навыки**, а локальные CLI-инструменты из Шага 1: Semgrep-правила проекта рекомендуется держать в `openspec/semgrep-rules/` (собственные YAML), а `osv-scanner.toml` — рядом с lock-файлом или в `--config`. `@safeskill/cli` не становится навыком проекта.

### Шаг 5а. Офлайн-копии источников (`sources/`)

В репозитории руководства офлайн-копии всех источников Раздела 6 лежат в `sources/` (сводка — `sources/README.md`). При добавлении нового раздела (как Разделы 7–8) порядок такой:

1. Скачайте новые PDF в `sources/papers/` и веб-страницы в `sources/pages/` (имена — `<номер>_<слаг>.<ext>`; для источника 82 — две копии: introduction и configuration/command-reference).
2. Добавьте строки в таблицы `sources/README.md` и `sources/repositories.md` (для скиллов — репозиторий, зафиксированный коммит), обновите дату догрузки и счётчики.
3. Внесите источники в `guide/06_istochniki.md` с уникальными якорями `<a id="src-N"></a>` и классом (`A`/`B`/`C`/`Инж.`); существующую нумерацию не сдвигайте.
4. Проверьте целостность:

```bash
for f in sources/papers/*.pdf; do file "$f" | grep -q PDF || echo "BAD $f"; done
grep -oE 'src-[0-9]+' guide/06_istochniki.md | sort | uniq -d   # пусто = якоря уникальны
```

> Регламент обновления: раз в квартал или при новой версии — повторная загрузка теми же именами → сверка версии/коммита → дословная перепроверка цифр → обновление `sources/README.md` и `guide/06_istochniki.md`. Если цифра не подтвердилась, правим утверждение в тексте руководства (например, `guide/07_qa_check.md`), а не источник.

### Шаг 6. Создание `AGENTS.md` / `QWEN.md` и регламент аудита

Создайте файл `AGENTS.md` в корне репозитория (не более 200 строк). Для Qwen Code добавьте `QWEN.md` **симлинком** на тот же файл, чтобы правила не разъезжались:

```bash
ln -s AGENTS.md QWEN.md
```

*(На Windows без Developer Mode симлинк недоступен — создайте копию `cp AGENTS.md QWEN.md` и сверяйте оба файла в недельном аудите. `ovd-check-context-rot.mjs` читает оба имени.)*

```markdown
## Engineering & OpenSpec Rules

1. **Deterministic `targets.txt` First (three-layer search):** Before modifying code (ALL workflows, including 1–2 file features and bugfixes), collect every affected file into git-tracked `openspec/changes/<id>/targets.txt` (1 path per line) — NEVER in `.tmp/`. Search in three ordered layers: (1) definitions of the changed symbols (`ast-grep` patterns, LSP Go-to-Definition); (2) direct references and call sites (LSP Find-All-References + `rg -l`); (3) importers, inheritors and contract implementers (LSP type hierarchy + `rg -l` on import/inherit names). Stay within 2 hops of the changed symbols, exclude stdlib/vendor/generated paths, and finish with compiler errors (`TYPECHECK_CMD`). If `wc -l targets.txt > 10`, first pilot the `ast-grep` pattern without rewrite on 3–5 representative files including one negative control that must NOT match; inspect the pilot diff, then run `ast-grep --rewrite` on the full list, then `TYPECHECK_CMD` + `TEST_CMD` — an applicable rule is not yet a correct edit.
2. **Search & AST:** Use `rg` (`grep_search`) for `REQ-XXX` and config lookups — `-F` for literal IDs (`rg -F "REQ-042"`); use `ast-grep` for structural code search.
3. **Self-Debug on External Signals:** On any test failure or compiler/LSP error, first explain in writing what the code does and why the external signal (`test-trace.jsonl` / LSP) indicates a bug, then apply the minimal fix. Never retry blindly without a new external signal.
4. **Context Isolation (Goldfish Gate):** After `/ovd-clarify` and `verdict=READY` in `review.xml`, start the `apply` phase in a fresh session (or isolated subagent) reading only `specs/`, `tasks.md`, and target code files. In the autonomous pipeline (`/openspec-feature`, guide §5) every stage agent starts with a clean context via workflow `agent()` — the rule is satisfied mechanically. For 1–2-file changes (guide §4.1) the fresh session may be skipped: the author fills `review.xml` with `verdict=READY`, while the mechanical gate (`xmllint` + `ovd-validate-review.mjs`) stays mandatory.
5. **Targets & Merge Gate:** After each task block and before commit, confirm `BASE=$(git merge-base main HEAD 2>/dev/null || git merge-base master HEAD 2>/dev/null || echo HEAD); comm -23 <(sed -e 's/\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' openspec/changes/<id>/targets.txt | grep -vE '^(#|$)' | LC_ALL=C sort -u) <({ git diff --name-only "$BASE"; git ls-files --others --exclude-standard; } | LC_ALL=C sort -u)` is empty, `RESIDUAL_CMD` returns 0 matches, and `TYPECHECK_CMD` + `TEST_CMD` pass.
6. **Test Integrity:** Never rewrite existing assertions to pass broken code; if behavior intentionally changes, update `proposal.md` and `specs/` first.
7. **Security Gate:** Before editing auth, crypto, SQL/DB, user input, file handling, API, or IaC code, read the matching reference file(s) (1-3, not the whole skill) in `.agents/skills/codeguard/`. After tasks and tests pass on security-relevant or medium/large changes, run `security-audit` in `diff-review` mode. Use local Semgrep/OSV-Scanner results as deterministic signals (guide §8) and route findings to `/ovd-fix-findings`. Before adding any third-party skill to `.agents/skills/`, admit it: pin the commit/version, read `SKILL.md` and every script, check network/secret access and the diff, record provenance in `docs/third-party-skills.md`; no auto-install and no cloud upload of private code.
8. **Batched Read-Only Execution:** Run homogeneous read-only checks (REQ tracing, file inventory, spec-vs-code diff) as one generated script over CLI utilities; write transient logs to `.tmp/` (git-ignored) and target file lists ONLY to `openspec/changes/<id>/targets.txt`; print only discrepancies (target: 20 lines or fewer). Mutating and externally visible operations go through direct, individually confirmed calls — never inside a generated script loop.
9. **Tool Output Contracts:** Parse tool and gate-script output strictly by the documented contracts (guide Step 8, "Output contracts" block); never guess field names, and never interpolate raw external text (tickets, logs, user input) into generated code — pass it via files or quoted argv.
10. **Circuit Breaker on Unaccounted Scope:** During `apply`, if you discover ANY file or contract consumer requiring changes that is NOT listed in `openspec/changes/<id>/targets.txt`, STOP `apply` immediately without editing unlisted files and escalate to `/openspec-update-change` + `/ovd-goldfish-review`.
11. **Browser-First QA Evidence:** For `/qa-check`, record the browser verdict and reproducible evidence BEFORE reading source code; code only explains an observed verdict. Never silently assume a low-confidence URL, role, or mode — ask one focused question. Run the `lean` variant only on explicit request; treat `replay.*` as an external signal for Self-Debug. Never claim "no issues" without evidence, and always close a headed Playwright session.
12. **Selective Formal Proofs (`x-formal != none`):** Use `code-proof` only when `.openspec.yaml` sets `x-formal: breeze|flight` (Rule of Three YES: high bug cost + formalizable invariant + edge-case risk) or on explicit `/qa-check lean` — never for UI, styling, configs, or simple CRUD. When active, require `Trusted Boundary (TCB)` and `Explicitly Not Promised` in `design.md`, mark unproved assumptions in code with `// TRUSTED: ` plus boundary tests, run Mutation Check (1–2 mutants per key clause) only in `.tmp/mutation/`, never weaken a theorem silently (escalate `[SPEC_CONFLICT]`), and never delete unit tests based on a `breeze` model proof.
```

**Регламент аудита `AGENTS.md` / `QWEN.md` *(раз в неделю или после каждого спринта)*:**

* Проверить размер файла (не более 200 строк).

* Удалить устаревшие инструкции и битые пути к файлам (дополнительно к `ovd-check-context-rot.mjs`).

* Перенести редкие инструкции (деплой, специфические миграции) в отдельные навыки `.agents/skills/<name>/SKILL.md`.

### Шаг 7. Настройка структурных AST-привязок (`ast-grep`)

> **Граница с Semgrep (Раздел 8).** `openspec/ast-rules/*.yml` — это привязки **спек-код**: позитивные/негативные проверки существования символов и дрейфа `REQ-XXX` (обрабатываются `ovd-check-ast-rules.mjs`). `openspec/semgrep-rules/*.yml` — **безопасностные паттерны** Semgrep (taint/sink, запрещённые API, секреты), запускаемые отдельно (`semgrep scan --config openspec/semgrep-rules/ --error`). Не смешивайте каталоги и не заменяйте ast-привязки Semgrep-правилами: у них разные контракты и коды возврата.

1. Создайте шаблон правила `openspec/ast-rules/auth-service.yml.example` *(создавайте под реальные критичные символы проекта; обязательно указывайте `files:` и `severity: hint`)*:

```yaml
id: auth-service-ast-rule
language: typescript
severity: hint
message: "AST anchor: AuthService implementation"
files:
  - "src/auth/**"
rule:
  kind: class_declaration
  has:
    kind: type_identifier
    regex: "^AuthService$"

```

Суффикс `.example` намеренный: `ovd-check-ast-rules.mjs` читает только `*.yml` / `*.yaml`, поэтому каркас проходит гейты до появления реального кода. Скопируйте шаблон под свой проект и замените `files:` и `regex`:

```bash
cp openspec/ast-rules/auth-service.yml.example openspec/ast-rules/auth-service.yml

```

Для контроля завершённости миграций создайте **негативное правило** — «запрещённый паттерн не должен остаться в коде». Негативность объявляется **конвенцией гайда**, а не полем ast-grep: именем файла `forbid-*.yml` ИЛИ строкой-комментарием `# max_matches: 0` (в rule-schema ast-grep поля `max_matches` нет — как YAML-ключ оно отклоняется/игнорируется):

```yaml
# max_matches: 0
id: forbid-legacy-verify-token
language: typescript
severity: hint
message: "Legacy verifyToken() must not remain after migration"
files:
  - "src/**"
rule:
  kind: call_expression
  has:
    kind: identifier
    regex: "^verifyToken$"

```

Позитивное правило с нулём совпадений = дрейф привязки (символ переименован/удалён); негативное правило с ненулём совпадений = миграция не завершена. Локально оба случая печатают `WARN`, в CI (`--strict`) — `DRIFT` и `exit 1`.

2. Создайте скрипт `scripts/ovd/hooks/ovd-check-ast-rules.mjs`:

```js
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = new Set(process.argv.slice(2));
const strictMode = args.has('--strict') || (!args.has('--warn') && Boolean(process.env.CI));
let hasDrift = false;
const reportDrift = (msg) => {
  if (strictMode) {
    console.error(`DRIFT ${msg}`);
    hasDrift = true;
    return;
  }
  console.warn(`WARN ${msg}`);
};

const rulesDir = 'openspec/ast-rules';
if (!fs.existsSync(rulesDir)) process.exit(0);

const files = fs.readdirSync(rulesDir).filter(f => f.endsWith('.yml') || f.endsWith('.yaml'));
for (const file of files) {
  const rulePath = path.join(rulesDir, file);
  const ruleContent = fs.readFileSync(rulePath, 'utf8');
  const severities = [...ruleContent.matchAll(/^severity:\s*['"]?([A-Za-z_]+)['"]?\s*$/gm)].map(m => m[1].toLowerCase());
  if (severities.some(s => s !== 'hint')) {
    console.error(`FAIL [ast-rule ${file}]: only severity: hint is allowed (severity: error makes ast-grep scan exit non-zero on matches and breaks drift reporting; warning/info exit 0 but are skipped by consumers of --json); found: ${severities.join(', ')}`);
    process.exit(1);
  }
  let out;
  try {
    out = execFileSync('ast-grep', ['scan', '--rule', rulePath, '--json=compact'], {
      encoding: 'utf8',
      shell: process.platform === 'win32'
    });
  } catch (e) {
    if (e.code === 'ENOENT') {
      console.error('FAIL: ast-grep not found in PATH (install via brew install ast-grep or npm i -g @ast-grep/cli)');
      process.exit(1);
    }
    const stdout = typeof e.stdout === 'string' ? e.stdout.trim() : '';
    if (!stdout.startsWith('[')) {
      console.error(`FAIL [ast-rule ${file}]: ast-grep error (exit ${e.status ?? 'unknown'}): ${e.message}`);
      process.exit(1);
    }
    out = e.stdout;
  }
  let matches;
  try {
    matches = JSON.parse(out.trim() || '[]');
  } catch (e) {
    console.error(`FAIL [ast-rule ${file}]: invalid JSON from ast-grep: ${e.message}`);
    process.exit(1);
  }
  // Конвенция негативного правила: имя файла forbid-*.yml ИЛИ строка-комментарий "# max_matches: 0".
  // Это маркер для этого скрипта, а не поле rule-schema ast-grep.
  const isNegativeRule = /^#\s*max_matches:\s*0\s*$/m.test(ruleContent) || file.startsWith('forbid-');
  if (isNegativeRule) {
    if (matches.length > 0) {
      reportDrift(`[ast-rule ${file}]: forbidden pattern still has ${matches.length} occurrence(s)`);
    }
  } else if (matches.length === 0) {
    reportDrift(`[ast-rule ${file}]: rule matched 0 symbols in code (check symbol or files: filter)`);
  }
}

if (hasDrift) process.exit(1);
```

### Шаг 8. Скрипты гейтов, XSD-схема и `pre-commit` хук

1. Добавьте в `.gitignore`:

```text
test-trace*.jsonl
junit.xml
coverage/
dist/
node_modules/
.DS_Store
.tmp/

# security-audit: baseline и отчёты храните в приватном хранилище / артефактах CI,
# вывод аудитов направляйте в игнорируемый .tmp/ (см. блок «Внешние открытые инструменты»);
# ниже — страховка от случайного появления отчётов в корне репозитория
baseline.json
/security-audit-out/
/security-audit-report/
/findings.json
/final.json
/FINAL-REPORT.md
/review-packet.md
/review-result.json
/review-comment.md
/review.sarif
/audit.sarif

# qa-check: browser evidence, auth state and Lean artifacts
.code-proof/
.lake/
lake-packages/
.playwright-cli/
# Qwen Code writes raw skill invocation args here (e.g. qwen-skill-args-qa-check.txt)
.qwen/tmp/
qa-explore/auth-*.json
qa-explore/screenshots/
.tmp/qa-explore/
```

2. Создайте **`scripts/ovd/hooks/ovd-review.xsd`**:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema">
  <xs:simpleType name="VerdictType">
    <xs:restriction base="xs:string">
      <xs:enumeration value="READY"/>
      <xs:enumeration value="NEEDS_REVISION"/>
    </xs:restriction>
  </xs:simpleType>

  <xs:simpleType name="CoveredType">
    <xs:restriction base="xs:string">
      <xs:enumeration value="true"/>
      <xs:enumeration value="false"/>
      <xs:enumeration value="n/a"/>
    </xs:restriction>
  </xs:simpleType>

  <xs:simpleType name="SeverityType">
    <xs:restriction base="xs:string">
      <xs:enumeration value="CRITICAL"/>
      <xs:enumeration value="MAJOR"/>
      <xs:enumeration value="MINOR"/>
    </xs:restriction>
  </xs:simpleType>

  <xs:complexType name="FindingType">
    <xs:simpleContent>
      <xs:extension base="xs:string">
        <xs:attribute name="severity" type="SeverityType" use="required"/>
      </xs:extension>
    </xs:simpleContent>
  </xs:complexType>

  <xs:element name="review">
    <xs:complexType>
      <xs:sequence>
        <xs:element name="requirement" minOccurs="0" maxOccurs="unbounded">
          <xs:complexType>
            <xs:sequence>
              <xs:element name="finding" type="FindingType" minOccurs="0" maxOccurs="unbounded"/>
            </xs:sequence>
            <xs:attribute name="req_id" use="required">
              <xs:simpleType>
                <xs:restriction base="xs:string">
                  <xs:minLength value="1"/>
                  <xs:pattern value="REQ-[A-Z0-9]+(-[A-Z0-9]+)*"/>
                </xs:restriction>
              </xs:simpleType>
            </xs:attribute>
            <xs:attribute name="covered" type="CoveredType" use="required"/>
          </xs:complexType>
        </xs:element>
        <!-- Кап для top-level findings: смежные дефекты группируются в один finding; вложенные в <requirement> не ограничены -->
        <xs:element name="finding" type="FindingType" minOccurs="0" maxOccurs="2"/>
        <xs:element name="verdict" type="VerdictType"/>
      </xs:sequence>
      <xs:attribute name="status" type="VerdictType" use="required"/>
    </xs:complexType>
    <xs:unique name="uniqueReqId">
      <xs:selector xpath="requirement"/>
      <xs:field xpath="@req_id"/>
    </xs:unique>
  </xs:element>
</xs:schema>
```

3. Создайте **`scripts/ovd/hooks/ovd-validate-review.mjs`**:

```js
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function listMarkdownFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listMarkdownFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

// По контракту openspec status --all --json (agent-contract §4.4): load-invalid change contributes
// { changeName, status:[diagnostics] } (no artifacts array), the sweep continues and exits 1
// with a valid envelope on stdout. Ненулевой exit ≠ поломка CLI (кроме ENOENT).
function getStatusAll() {
  let raw;
  try {
    raw = execFileSync('openspec', ['status', '--all', '--json'], {
      encoding: 'utf8',
      shell: process.platform === 'win32'
    });
  } catch (e) {
    if (e.code === 'ENOENT') {
      console.error('FAIL: openspec CLI not found in PATH');
      process.exit(1);
    }
    raw = e.stdout;
    if (!raw) {
      console.error(`FAIL: unable to run "openspec status --all --json": ${e.message}`);
      process.exit(1);
    }
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    console.error(`FAIL: unable to parse "openspec status --all --json" output: ${e.message}`);
    process.exit(1);
  }
  const changes = parsed.changes || [];
  const unreadable = changes.filter(c => !Array.isArray(c.artifacts));
  if (unreadable.length) {
    console.error(`WARN: ${unreadable.length} change(s) failed to load and are skipped: ${unreadable.map(c => c.changeName).join(', ')}`);
  }
  return changes.filter(c => Array.isArray(c.artifacts));
}

function isNonCodeFile(filePath) {
  return (
    filePath.startsWith('openspec/') ||
    filePath.startsWith('.agents/') ||
    filePath.startsWith('.qwen/') ||
    filePath.startsWith('.claude/') ||
    filePath.startsWith('.cursor/') ||
    filePath.startsWith('.github/') ||
    filePath.startsWith('docs/') ||
    ['AGENTS.md', 'CLAUDE.md', 'QWEN.md', '.gitignore', 'README.md', 'THREAT-MODEL.md', 'LICENSE'].includes(filePath)
  );
}

if (!fs.existsSync('openspec') && !fs.existsSync('.git')) {
  console.error('FAIL: run ovd-validate-review.mjs from the repository root');
  process.exit(1);
}

const changesDir = 'openspec/changes';
if (!fs.existsSync(changesDir)) process.exit(0);

let stagedFiles;
try {
  stagedFiles = execFileSync('git', ['diff', '--cached', '--name-only', '-z'], {
    encoding: 'utf8'
  }).split('\0').filter(Boolean);
} catch (e) {
  console.error(`FAIL: unable to list staged files via git (are you inside a Git repository?): ${e.message}`);
  process.exit(1);
}

const hasStagedCode = stagedFiles.some(f => !isNonCodeFile(f));

const activeStatuses = getStatusAll();
if (activeStatuses.length === 0) {
  // Fail-closed: код в индексе без активного change — незадекларированная правка
  if (hasStagedCode) {
    console.error('FAIL: staged code with no active OpenSpec change. Create one in chat (`/openspec-propose <id>`) or commit docs/artifacts separately.');
    process.exit(1);
  }
  process.exit(0);
}

const statusByName = new Map(activeStatuses.map(c => [c.changeName, c]));
const activeChanges = [...statusByName.keys()];

const explicitChange = process.env.OPENSPEC_CHANGE;
const stagedChanges = new Set(
  stagedFiles
    .map(f => f.match(/^openspec\/changes\/([^/]+)\//)?.[1])
    .filter(id => id && id !== 'archive')
);

let targetChanges = [];
if (explicitChange) {
  targetChanges = [explicitChange];
} else if (stagedChanges.size > 0) {
  targetChanges = [...stagedChanges];
} else if (hasStagedCode && activeChanges.length === 1) {
  targetChanges = [activeChanges[0]];
} else if (hasStagedCode && activeChanges.length > 1) {
  console.error(`FAIL: staged code with ${activeChanges.length} active changes (${activeChanges.join(', ')}). Set OPENSPEC_CHANGE=<id>.`);
  process.exit(1);
} else if (process.env.CI && activeChanges.length > 0) {
  targetChanges = activeChanges;
}

for (const entry of targetChanges) {
  const statusObj = statusByName.get(entry);
  const dir = path.join(changesDir, entry);
  if (!statusObj || !fs.existsSync(dir)) {
    console.error(`FAIL: change "${entry}" not found in active changes`);
    process.exit(1);
  }

  const propPath = path.join(dir, 'proposal.md');
  if (fs.existsSync(propPath)) {
    const rawParent = fs.readFileSync(propPath, 'utf8')
      .match(/^parent_epic:\s*([^#\n]+)/m)?.[1]?.trim();
    const parentEpic = rawParent?.replace(/^['"]|['"]$/g, '');
    if (parentEpic && parentEpic !== 'null') {
      const activeProp = path.join(changesDir, parentEpic, 'proposal.md');
      const archiveRoot = path.join(changesDir, 'archive');
      const esc = parentEpic.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const archRe = new RegExp(`^(\\d{4}-\\d{2}-\\d{2}-)?${esc}$`);
      const hasArchivedParent = fs.existsSync(archiveRoot) && fs.readdirSync(archiveRoot, { withFileTypes: true })
        .some(d => d.isDirectory() && archRe.test(d.name) && fs.existsSync(path.join(archiveRoot, d.name, 'proposal.md')));
      if (!fs.existsSync(activeProp) && !hasArchivedParent) {
        console.error(`FAIL [${entry}]: parent_epic "${parentEpic}" not found`);
        process.exit(1);
      }
    }
  }

  // Verify Impact Map completeness and traceability (applies to all schemas)
  const osYamlPath = path.join(dir, '.openspec.yaml');
  const skipSpecs = fs.existsSync(osYamlPath) &&
    /^skip_specs:\s*true\s*$/m.test(fs.readFileSync(osYamlPath, 'utf8'));
  const tasksPath = path.join(dir, 'tasks.md');
  if (fs.existsSync(propPath)) {
    const propText = fs.readFileSync(propPath, 'utf8');
    const impactSection = propText.match(/## Impact Map[^\n]*\n([\s\S]*?)(?:\n## |$)/)?.[1] || '';
    const requiredFiles = new Set();

    for (const line of impactSection.split('\n')) {
      if (!line.trim().startsWith('|') || line.includes(':---')) continue;
      const trimmedRow = line.trim().replace(/^\|/, '').replace(/\|$/, '');
      const cols = trimmedRow.split(/(?<!\\)\|/).map(c => c.trim());
      if (/^Target Symbol/i.test(cols[0] || '')) continue;
      if (cols.length < 5) {
        console.error(`FAIL [${entry}]: Impact Map row has ${cols.length} columns (expected 5: Symbol | File | Role | Action | Rationale)`);
        process.exit(1);
      }
      const action = cols[3].replace(/^`|`$/g, '').trim();
      if (/^(create|update|migrate)$/i.test(action)) {
        const fileRef = cols[1].replace(/^`|`$/g, '').replace(/:\d+(?:-\d+)?$/, '').trim();
        if (fileRef && !fileRef.startsWith('<')) requiredFiles.add(fileRef);
      }
    }

    if (requiredFiles.size === 0 && !skipSpecs) {
      console.error(`FAIL [${entry}]: Impact Map in proposal.md has no valid create/update/migrate targets`);
      process.exit(1);
    }

    if (fs.existsSync(tasksPath)) {
      const tasksText = fs.readFileSync(tasksPath, 'utf8');
      for (const reqFile of requiredFiles) {
        const escFile = reqFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const inTasks = new RegExp('(?:^|[\\s`(\\[|])' + escFile + '(?:$|[\\s`)|,;:]|\\.(?:[\\s)]|$))', 'm').test(tasksText);
        if (!inTasks) {
          console.error(`FAIL [${entry}]: Impact Map target "${reqFile}" (create/update/migrate) is missing from tasks.md`);
          process.exit(1);
        }
      }
    }
  }

  if (skipSpecs) continue; // change без дельт (docs/tooling/refactor): exemption по skip_specs: true

  const tasksArt = (statusObj.artifacts || []).find(a => a.id === 'tasks');
  // Наличие файла первично: статус артефакта может быть blocked при существующем tasks.md
  const hasTasks = fs.existsSync(path.join(dir, 'tasks.md')) || tasksArt?.status === 'done';
  const reviewPath = path.join(dir, 'review.xml');

  if ((hasTasks || hasStagedCode) && !fs.existsSync(reviewPath)) {
    console.error(`FAIL [${entry}]: missing required review.xml`);
    process.exit(1);
  }
  if (!fs.existsSync(reviewPath)) continue;

  try {
    execFileSync('xmllint', ['--noout', '--schema', 'scripts/ovd/hooks/ovd-review.xsd', reviewPath], { stdio: 'inherit' });
  } catch (e) {
    if (e.code === 'ENOENT') {
      console.error('FAIL: xmllint not found in PATH (install libxml2-utils / libxml2)');
    } else {
      console.error(`FAIL [${entry}]: review.xml failed XSD validation against scripts/ovd/hooks/ovd-review.xsd`);
    }
    process.exit(1);
  }

  const rawXml = fs.readFileSync(reviewPath, 'utf8');
  const cleanXml = rawXml.replace(/<!--[\s\S]*?-->/g, '');
  const status = cleanXml.match(/<review\b[^>]*status=["'](READY|NEEDS_REVISION)["']/)?.[1];
  const verdict = cleanXml.match(/<verdict>(READY|NEEDS_REVISION)<\/verdict>/)?.[1];

  if (!status || status !== verdict) {
    console.error(`FAIL [${entry}]: status (${status}) != verdict (${verdict})`);
    process.exit(1);
  }
  if ((hasTasks || hasStagedCode) && verdict !== 'READY') {
    console.error(`FAIL [${entry}]: commit blocked — verdict=${verdict} (READY required)`);
    process.exit(1);
  }
  if (verdict === 'READY' && /<finding\b[^>]*\bseverity=["']CRITICAL["']/.test(cleanXml)) {
    console.error(`FAIL [${entry}]: verdict=READY is invalid when CRITICAL findings exist`);
    process.exit(1);
  }

  const reqTags = [...cleanXml.matchAll(/<requirement\b([^>]*)>/g)].map(m => m[1]);
  // Пустой review.xml — покрытие «вакуумно истинно» (vacuous coverage), гейт не должен пропускать такой READY
  if (verdict === 'READY' && reqTags.length === 0 && !skipSpecs) {
    console.error(`FAIL [${entry}]: verdict=READY with zero <requirement> elements (vacuous coverage); changes without spec deltas must set skip_specs: true`);
    process.exit(1);
  }
  // Defensive-дубликат XSD-капа (top-level finding maxOccurs=2): считаем findings вне <requirement>
  {
    const reqRe = /<requirement\b[^>]*\/>|<requirement\b[\s\S]*?<\/requirement>/g;
    let reqEnd = 0, m;
    while ((m = reqRe.exec(cleanXml)) !== null) reqEnd = m.index + m[0].length;
    const verdictPos = cleanXml.indexOf('<verdict');
    const tail = cleanXml.slice(reqEnd, verdictPos === -1 ? cleanXml.length : verdictPos);
    const topLevelFindings = (tail.match(/<finding\b/g) || []).length;
    if (topLevelFindings > 2) {
      console.error(`FAIL [${entry}]: ${topLevelFindings} top-level <finding> elements (XSD maxOccurs=2) — group related defects into one finding`);
      process.exit(1);
    }
  }
  if (verdict === 'READY' && reqTags.some(attrs => /\bcovered=["'](false|0)["']/.test(attrs))) {
    console.error(`FAIL [${entry}]: verdict=READY is invalid when uncovered requirements exist (covered="false")`);
    process.exit(1);
  }

  // Грамматика REQ-ID каноническая и должна совпадать с ovd-review.xsd (REQ-[A-Z0-9]+(-[A-Z0-9]+)*)
  const reqIdRe = /\b(REQ-[A-Z0-9]+(?:-[A-Z0-9]+)*)\b/g;
  const xmlReqIds = new Set(
    reqTags.map(attrs => attrs.match(/\breq_id=["'](REQ-[A-Z0-9]+(?:-[A-Z0-9]+)*)["']/)?.[1]).filter(Boolean)
  );

  const specReqs = new Set();
  const retiredReqs = new Set(); // REQ из дельта-секций REMOVED/RENAMED — только для них допустимо covered="n/a"
  const specsDir = path.join(dir, 'specs');
  if (!fs.existsSync(specsDir)) {
    if (!skipSpecs) {
      console.error(`FAIL [${entry}]: specs/ directory is missing (intent-driven requires delta specs; set skip_specs: true in .openspec.yaml for doc/tooling changes)`);
      process.exit(1);
    }
  } else {
    for (const f of listMarkdownFiles(specsDir)) {
      const cleanSpec = fs.readFileSync(f, 'utf8')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/```[\s\S]*?```/g, '');
      let section = '';
      for (const line of cleanSpec.split('\n')) {
        const h = line.match(/^##\s+(.*)$/);
        if (h) { section = h[1].trim().toUpperCase(); continue; }
        const isRemovedReq = section.startsWith('REMOVED') && /^###\s+Requirement:/i.test(line);
        const isRenamedFrom = section.startsWith('RENAMED') && /^(?:-\s*FROM:\s*`?)?###\s+Requirement:/i.test(line);
        for (const m of line.matchAll(reqIdRe)) {
          specReqs.add(m[1]);
          if (isRemovedReq || isRenamedFrom) {
            retiredReqs.add(m[1]);
          }
          if (!xmlReqIds.has(m[1])) {
            console.error(`FAIL [${entry}]: ${m[1]} from specs/ is not covered by <requirement> in review.xml`);
            process.exit(1);
          }
        }
      }
    }
    if (specReqs.size === 0 && !skipSpecs) {
      console.error(`FAIL [${entry}]: specs/ contains no REQ-XXX identifiers (set skip_specs: true if no deltas)`);
      process.exit(1);
    }
  }

  for (const id of xmlReqIds) {
    if (!specReqs.has(id)) {
      console.error(`FAIL [${entry}]: stale req_id="${id}" in review.xml not found in specs/`);
      process.exit(1);
    }
  }

  if (verdict === 'READY') {
    for (const attrs of reqTags) {
      const id = attrs.match(/\breq_id=["'](REQ-[A-Z0-9]+(?:-[A-Z0-9]+)*)["']/)?.[1];
      const covered = attrs.match(/\bcovered=["']([^"']+)["']/)?.[1];
      if (covered === 'n/a' && id && !retiredReqs.has(id)) {
        console.error(`FAIL [${entry}]: covered="n/a" on ${id} is only valid for REMOVED/RENAMED delta requirements`);
        process.exit(1);
      }
    }
  }
}
```

4. Создайте **`scripts/ovd/hooks/ovd-run-tests-with-trace.mjs`** *(переменная `TEST_JUNIT_XML` опциональна)*:

```js
import fs from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';

const cmd = process.argv[2] || process.env.TEST_CMD;
if (!cmd) {
  console.error('FAIL: set TEST_CMD (e.g., TEST_CMD="npm test")');
  process.exit(1);
}

const rawSec = Number(process.env.TEST_TIMEOUT_SEC);
const timeoutMs = (Number.isFinite(rawSec) && rawSec > 0 ? rawSec : 300) * 1000;
const junitPath = process.env.TEST_JUNIT_XML || '';
const traceFile = process.env.TEST_TRACE_FILE || 'test-trace.jsonl';

function decodeXmlEntities(s) {
  return String(s)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function killTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      execFileSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      process.kill(-pid, 'SIGKILL');
    }
  } catch {}
}

if (junitPath && fs.existsSync(junitPath)) {
  try { fs.unlinkSync(junitPath); } catch {}
}

const child = spawn(cmd, {
  shell: true,
  detached: process.platform !== 'win32',
  stdio: ['inherit', 'pipe', 'pipe']
});

let stdout = '', stderr = '', timedOut = false;
const stdoutDec = new StringDecoder('utf8');
const stderrDec = new StringDecoder('utf8');

child.stdout.on('data', d => {
  process.stdout.write(d);
  stdout = (stdout + stdoutDec.write(d)).slice(-8000);
});
child.stderr.on('data', d => {
  process.stderr.write(d);
  stderr = (stderr + stderrDec.write(d)).slice(-8000);
});

const timer = setTimeout(() => {
  timedOut = true;
  killTree(child.pid);
}, timeoutMs);

const onSignal = sig => {
  killTree(child.pid);
  // close-колбэк не отработает (process.exit останавливает событийный цикл) —
  // запись провала по контракту guide/03 создаём здесь, exit_code всегда int
  const exitCode = sig === 'SIGINT' ? 130 : 143;
  try {
    fs.writeFileSync(traceFile, JSON.stringify({
      test_id: 'test-suite',
      status: 'FAIL',
      exit_code: exitCode,
      signal: sig,
      timed_out: false,
      tail_stderr: stderr.trim().slice(-1500),
      tail_stdout: stdout.trim().slice(-1500),
      timestamp: new Date().toISOString()
    }) + '\n');
  } catch {}
  process.exit(exitCode);
};
process.once('SIGINT', onSignal);
process.once('SIGTERM', onSignal);

function extractXmlBody(raw) {
  let out = '';
  let last = 0;
  for (const cm of raw.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g)) {
    out += decodeXmlEntities(raw.slice(last, cm.index));
    out += cm[1];
    last = cm.index + cm[0].length;
  }
  out += decodeXmlEntities(raw.slice(last));
  return out.trim();
}

// Значения атрибутов могут содержать кавычку другого вида (message="...property 'foo'...") — матчим только парные
function getXmlAttr(attrs, attr) {
  const m = attrs.match(new RegExp(`\\b${attr}=(?:"([^"]*)"|'([^']*)')`));
  return m ? (m[1] ?? m[2]) : undefined;
}

child.on('close', code => {
  clearTimeout(timer);
  stdout = (stdout + stdoutDec.end()).slice(-8000);
  stderr = (stderr + stderrDec.end()).slice(-8000);
  const records = [];
  const ts = new Date().toISOString();

  if (junitPath && fs.existsSync(junitPath)) {
    const xml = fs.readFileSync(junitPath, 'utf8');
    for (const m of xml.matchAll(/<testcase\b((?:[^>"']|"[^"]*"|'[^']*')*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)) {
      const body = m[2];
      if (!body) continue;

      const attrs = m[1];
      const name = getXmlAttr(attrs, 'name') || 'unknown';
      const classname = getXmlAttr(attrs, 'classname') || '';
      const testId = classname ? `${classname}::${name}` : name;

      for (const fail of body.matchAll(/<(failure|error)\b((?:[^>"']|"[^"]*"|'[^']*')*?)(?:\/>|>([\s\S]*?)<\/\1>)/g)) {
        const failAttrs = fail[2] || '';
        const failBody = extractXmlBody(fail[3] || '');
        const rawMsg = getXmlAttr(failAttrs, 'message');
        const msg = rawMsg !== undefined
          ? decodeXmlEntities(rawMsg)
          : (failBody.split('\n')[0] || fail[1]);
        records.push(JSON.stringify({
          test_id: testId,
          status: 'FAIL',
          observed: msg,
          stack: failBody.slice(0, 1500),
          timestamp: ts
        }));
      }
    }
    // TEST_JUNIT_XML задан, тесты «зелёные», но отчёт пуст/битый — конфигурация репортёра сломана
    if (code === 0 && records.length === 0 && !/<testcase\b/.test(xml)) {
      console.warn(`WARN [test-trace]: JUnit XML at ${junitPath} contains no <testcase> elements — check TEST_JUNIT_XML or the test reporter`);
    }
  }

  if (code !== 0 && records.length === 0) {
    records.push(JSON.stringify({
      test_id: 'test-suite',
      status: 'FAIL',
      // killTree шлёт SIGKILL — close приходит с code=null; контракт обещает int
      exit_code: code === null ? (timedOut ? 124 : 1) : code,
      timed_out: timedOut,
      tail_stderr: stderr.trim().slice(-1500),
      tail_stdout: stdout.trim().slice(-1500),
      timestamp: ts
    }));
  }

  if (records.length > 0) {
    fs.writeFileSync(traceFile, records.join('\n') + '\n');
    process.exit(timedOut ? 124 : (code && code !== 0 ? code : 1));
  }

  if (fs.existsSync(traceFile)) fs.unlinkSync(traceFile);
  process.exit(timedOut ? 124 : (code ?? 0));
});
```

5. Создайте **`scripts/ovd/hooks/ovd-check-context-rot.mjs`**:

```js
import fs from 'node:fs';
import path from 'node:path';

const ignoredPrefixes = ['specs/', '.tmp/'];
const knownRoots = ['./', '.agents/', '.qwen/', '.claude/', '.cursor/', 'openspec/', 'scripts/', 'src/', 'tests/', 'docs/'];
const fileExtRe = /\.(md|mjs|cjs|js|ts|tsx|sh|yml|yaml|json|xsd|xml|env|py|go|rs|toml)$/i;

const seenReal = new Set(); // симлинк QWEN.md -> AGENTS.md не должен дублировать предупреждения
for (const file of ['AGENTS.md', 'CLAUDE.md', 'QWEN.md']) {
  if (!fs.existsSync(file)) continue;
  let real;
  try { real = fs.realpathSync(file); } catch { continue; }
  if (seenReal.has(real)) continue;
  seenReal.add(real);
  const text = fs.readFileSync(file, 'utf8');
  for (const m of text.matchAll(/`([^`\n]+)`/g)) {
    const ref = m[1].trim();
    if (!ref || ref.startsWith('http') || ref.startsWith('/') || ref.includes('*') || ref.includes('<') || ref.includes(' ') || ref.includes('...')) continue;
    if (!ref.includes('/') || ['a/b/c', 'true/false'].includes(ref)) continue;
    const looksLikePath = knownRoots.some(p => ref.startsWith(p)) || fileExtRe.test(ref);
    if (!looksLikePath) continue;
    if (ignoredPrefixes.some(p => ref === p || ref.startsWith(p))) continue;
    if (!fs.existsSync(path.normalize(ref))) {
      console.warn(`WARN [context-rot]: missing path "${ref}" referenced in ${file}`);
    }
  }
}
```

6. Создайте шаблон **`openspec/project-checks.env.example`** (карта файлов из Раздела 3; `pre-commit` и CI читают его копию `openspec/project-checks.env`) и скопируйте его под свой проект:

```bash
# Скопируйте в openspec/project-checks.env и заполните под проект.
# Файл коммитится (это конфигурация проекта, НЕ секреты — креды сюда не писать).
# Хук экспортирует переменные через `set -a`: node-гейты читают TEST_CMD и др. из окружения.

# Обязательные (в CI их отсутствие = FAIL [typecheck]/[tests]):
TYPECHECK_CMD="npx tsc --noEmit"
TEST_CMD="npm test -- --run"

# Опциональные:
# TEST_JUNIT_XML="junit.xml"      # JUnit-отчёт: по-тестовая детализация в test-trace.jsonl
# TEST_TIMEOUT_SEC=300            # таймаут тестов, секунд (default 300)
# RESIDUAL_CMD='ast-grep run --pattern "oldCall(\$A)" -l typescript --json=compact >/dev/null'
#   ^ семантика rg/grep: 0=найдено (FAIL), 1=чисто, >=2=ошибка команды — см. комментарий в pre-commit
# BASE_REF=""                     # ОБЯЗАТЕЛЕН в CI: BASE_REF=$(git merge-base origin/main HEAD)
# HIDDEN_TESTS_DIR="tests/hidden" # опция CI (п. 8): каталог скрытых тестов
# HIDDEN_TEST_CMD="npm test -- --run"  # должен принимать путь HIDDEN_TESTS_DIR последним аргументом

```

```bash
cp openspec/project-checks.env.example openspec/project-checks.env
```

7. Создайте **`scripts/ovd/hooks/pre-commit`** и подключите его к Git:

```bash
#!/usr/bin/env bash
set -euo pipefail
# set -a экспортирует переменные из env-файла: node-гейты (ovd-run-tests-with-trace.mjs) читают TEST_CMD из окружения
if [ -f openspec/project-checks.env ]; then
  set -a; source openspec/project-checks.env; set +a
fi

# Нормализация списков путей: CRLF, ведущие/хвостовые пробелы, комментарии и пустые строки; детерминированная сортировка
norm_lines() { sed -e 's/\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' | { grep -vE '^(#|$)' || true; } | LC_ALL=C sort -u; }
targets_list() { norm_lines < "$1"; }
staged_files() { git diff --cached --name-only | norm_lines; }

# BASE: в CI BASE_REF обязателен (чистое дерево даёт пустой дифф против HEAD — все targets оказались бы «нетронутыми»);
# в свежем репозитории без HEAD используется empty tree
if [ -n "${CI:-}" ] && [ -z "${BASE_REF:-}" ]; then
  echo "FAIL [base]: BASE_REF is required in CI (e.g. BASE_REF=\$(git merge-base origin/main HEAD))"
  exit 1
fi
if [ -n "${BASE_REF:-}" ]; then
  BASE="$BASE_REF"
elif git rev-parse --verify -q HEAD >/dev/null 2>&1; then
  BASE="HEAD"
else
  BASE="$(git hash-object -t tree /dev/null)"
fi

# Покрытые изменением файлы: уже закоммиченные в ветке (относительно BASE) + текущий индекс git.
# Рабочее дерево НЕ считается: незастейдженные правки в коммит не попадут.
covered_files() {
  {
    git diff --name-only "$BASE" HEAD 2>/dev/null || true
    git diff --cached --name-only
  } | norm_lines
}

# 0) Защита от частичного стейджинга: staged-файл не должен иметь незастейдженных правок
PARTIAL=$(comm -12 <(staged_files) <(git diff --name-only | norm_lines))
if [ -n "$PARTIAL" ]; then
  echo "FAIL [index]: partially staged files (working tree differs from git index):"
  echo "$PARTIAL"
  echo "Run 'git add' on these files or 'git stash --keep-index' before committing."
  exit 1
fi

# Предикат «в индексе есть код вне docs/агент-конфигов» (без grep -q: читает весь поток, без SIGPIPE под pipefail).
# Тот же критерий, что isNonCodeFile / hasStagedCode в ovd-validate-review.mjs.
has_staged_code() {
  staged_files | grep -vE '^(openspec/|\.agents/|\.qwen/|\.claude/|\.cursor/|\.github/|docs/|AGENTS\.md$|CLAUDE\.md$|QWEN\.md$|\.gitignore$|README\.md$|THREAT-MODEL\.md$|LICENSE$)' >/dev/null
}

# 1) Определение активного change: OPENSPEC_CHANGE → застейдженные артефакты change → единственный активный change;
#    при 2+ активных changes и застейдженном коде — FAIL (те же приоритеты, что в ovd-validate-review.mjs)
ACTIVE_CHANGE="${OPENSPEC_CHANGE:-}"
if [ -z "$ACTIVE_CHANGE" ]; then
  STAGED_CHANGES=$(staged_files | sed -nE 's|^openspec/changes/([^/]+)/.*|\1|p' | { grep -vx archive || true; } | LC_ALL=C sort -u)
  if [ "$(printf '%s\n' "$STAGED_CHANGES" | grep -c . || true)" -eq 1 ]; then
    ACTIVE_CHANGE="$STAGED_CHANGES"
  fi
fi
if [ -z "$ACTIVE_CHANGE" ] && command -v openspec >/dev/null 2>&1; then
  ALL_CHANGES=$(openspec status --all --json 2>/dev/null | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')||'{}'); for(const c of d.changes||[]) if(Array.isArray(c.artifacts)) console.log(c.changeName);" 2>/dev/null | LC_ALL=C sort -u || true)
  N_ALL=$(printf '%s\n' "$ALL_CHANGES" | grep -c . || true)
  if [ "$N_ALL" -eq 1 ]; then
    ACTIVE_CHANGE="$ALL_CHANGES"
  elif [ "$N_ALL" -gt 1 ] && has_staged_code; then
    echo "FAIL [change]: staged code with $N_ALL active changes ($(printf '%s\n' "$ALL_CHANGES" | paste -sd, -)). Set OPENSPEC_CHANGE=<id>."
    exit 1
  fi
fi

# 2) Проверка coverage targets.txt — против индекса и коммитов ветки (не рабочего дерева).
#    Пропускается, если в индексе нет кода вне docs/агент-конфигов: план (targets.txt, артефакты
#    change) коммитится раньше кода — см. guide/04 Шаг 4. Покрытие всё равно проверится на коммите, который несёт код.
if [ -n "$ACTIVE_CHANGE" ] && { has_staged_code || [ -n "${CI:-}" ]; } && [ -f "openspec/changes/${ACTIVE_CHANGE}/targets.txt" ]; then
  MISSING=$(comm -23 <(targets_list "openspec/changes/${ACTIVE_CHANGE}/targets.txt") <(covered_files))
  if [ -n "$MISSING" ]; then
    echo "FAIL [targets.txt]: targets not staged and not committed on this branch:"
    echo "$MISSING"
    echo "(targets.txt сверяется с индексом git + коммитами относительно BASE; застейджьте файлы или обновите targets.txt)"
    exit 1
  fi
fi

# 3) Проверка RESIDUAL_CMD (rg/grep-семантика): 0=найдено, 1=чисто, >=2=ошибка команды
# ast-grep run сам возвращает нужные коды (0 — совпадения есть, 1 — нет, 2 — ошибка аргументов, 127 — нет бинаря);
# поиск по паттерну — подкоманда `run` (у `scan` флага --pattern нет). Метапеременная — `$A`, не голый `$`;
# в project-checks.env экранируйте доллар (`\$A`): значение исполняется через bash -c, неэкранированный `$A` раскрылся бы в пустоту:
# RESIDUAL_CMD='ast-grep run --pattern "oldCall(\$A)" -l typescript --json=compact >/dev/null'
# Осторожно: паттерн с синтаксической ошибкой (ERROR node) даёт exit 0 при пустом результате —
# коммит блокируется как «остаток найден» (fail-closed); диагностируйте по Warning в stderr.
if [ -n "${RESIDUAL_CMD:-}" ]; then
  set +e
  bash -c "$RESIDUAL_CMD"
  RC=$?
  set -e
  if [ "$RC" -eq 0 ]; then
    echo "FAIL [residual]: old pattern remains"
    exit 1
  elif [ "$RC" -ne 1 ]; then
    echo "FAIL [residual]: command error (exit $RC)"
    exit 1
  fi
fi

# 4) Лёгкие гейты OpenSpec (AST: --warn локально, --strict в CI)
node scripts/ovd/hooks/ovd-validate-review.mjs
if [ -n "${CI:-}" ]; then
  node scripts/ovd/hooks/ovd-check-ast-rules.mjs --strict
else
  node scripts/ovd/hooks/ovd-check-ast-rules.mjs --warn
fi
node scripts/ovd/hooks/ovd-check-context-rot.mjs || true

# 5) Компилятор/типы (явный if/else, не глотает падения локально; bash -c — изолированно от shell хука)
if [ -n "${TYPECHECK_CMD:-}" ]; then
  bash -c "$TYPECHECK_CMD" || { echo "FAIL [typecheck]: TYPECHECK_CMD failed"; exit 1; }
elif [ -n "${CI:-}" ]; then
  echo "FAIL [typecheck]: TYPECHECK_CMD is not set in CI"
  exit 1
fi

# 6) Тесты (явный if/else, не глотает падения локально)
if [ -n "${TEST_CMD:-}" ]; then
  node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs || { echo "FAIL [tests]: TEST_CMD failed"; exit 1; }
elif [ -n "${CI:-}" ]; then
  echo "FAIL [tests]: TEST_CMD is not set in CI"
  exit 1
fi
```

Выполните в корне проекта:

```bash
chmod +x scripts/ovd/hooks/pre-commit
git config core.hooksPath scripts/ovd/hooks

```

`core.hooksPath` работает на всех ОС и не зависит от симлинков — этот вариант зафиксирован в каркасе. Альтернатива — симлинк `ln -sf ../../scripts/ovd/hooks/pre-commit .git/hooks/pre-commit` (на Windows без Developer Mode скопируйте файл: `cp scripts/ovd/hooks/pre-commit .git/hooks/pre-commit`).

> Имя файла хука задаёт Git: `scripts/ovd/hooks/pre-commit` всегда называется `pre-commit`, без префикса `ovd-`.

8. **Опция для CI (`HIDDEN_TESTS_DIR`):**

```bash
if [ -n "${HIDDEN_TESTS_DIR:-}" ] && [ -d "${HIDDEN_TESTS_DIR}" ]; then
  HIDDEN_CMD="${HIDDEN_TEST_CMD:-${TEST_CMD:-}}"
  if [ -n "${HIDDEN_CMD}" ]; then
    TEST_TRACE_FILE=test-trace-hidden.jsonl node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs "${HIDDEN_CMD} \"${HIDDEN_TESTS_DIR}\""
  fi
fi

```

> **Оговорка:** `ovd-validate-review.mjs` и `ovd-check-ast-rules.mjs` читают рабочее дерево; `pre-commit` сверяет `targets.txt` с индексом git и коммитами ветки относительно `BASE` (в CI `BASE_REF` обязателен). Частичный стейджинг ловит блок 0 хука; если коммитите не всё изменённое в дереве, убедитесь, что файлы из `targets.txt` застейджены или уже закоммичены в ветке, иначе проверка выполнена для содержимого, отличного от коммитимого.

9. **Контракты вывода (для парсинга агентскими скриптами).** Исследования Anthropic и Amazon Science показывают: главная причина сбоев пакетного исполнения (Code Mode / PTC) — генерация скрипта «вслепую», по угаданным именам полей ответа [[45](06_istochniki.md#src-45), [46](06_istochniki.md#src-46), [49](06_istochniki.md#src-49)]. Ниже — стабильные контракты этого стека; правило 9 `AGENTS.md` обязывает агенты читать вывод только по ним. Контракты совпадают с фактическим поведением скриптов Шага 8 (их менять не нужно):

| Источник | Контракт успеха | Контракт ошибки / провала |
| :--- | :--- | :--- |
| `ovd-check-proofs.mjs` (только CI; НЕ в `pre-commit`) | `exit 0` (чисто или `openspec/proofs/` отсутствует / пуст) | `exit 1`; `FAIL [proof-stale <module>]: <relpath> changed (expected <old>, got <new>)` или `FAIL [proof-audit <module>]` |
| `ovd-validate-review.mjs`, `ovd-check-ast-rules.mjs`, `ovd-check-context-rot.mjs` | `exit 0`, stdout пустой (context-rot может печатать `WARN`-строки) | `exit 1`; в stdout/stderr строки формата `FAIL [<тег>]: <сообщение>` и `DRIFT [ast-rule <файл>]: <сообщение>`; context-rot — только `WARN [context-rot]: missing path "<путь>"` |
| `ovd-run-tests-with-trace.mjs` | `exit 0`; `test-trace.jsonl` удалён | провал — ненулевой код выхода тестовой команды (скрипт пробрасывает его; `1`, если записи junit есть, но команда завершилась с `0`), `124` (таймаут), `130`/`143` (SIGINT/SIGTERM). Провал фиксируется в `test-trace.jsonl` (см. ниже) |
| Cloudflare `security-audit` (`diff-review`, гейт `gate.cjs`) | `exit 0`; артефакты в переданном `OUT` (конвенция каркаса — `.tmp/security-audit/`): `review-result.json` с полями `findings[].severity` ∈ `critical`, `high`, `medium`, `low`, `confidence` ∈ `high`, `medium`, `low`, `change` ∈ `introduced`, `reopened`, `exposed`; `review-comment.md`, SARIF | `1` — есть блокирующие находки; `2` — ревью **не выполнено** (отсутствует/битый вывод ревьюера — не путать с «чисто»); `3` — среди блокирующих находок ни одна не имеет `confidence: high` (нужен verdict-check: `confirmed`, `refuted`, `unclear`); `4` — diff-бюджет покрыт не полностью |
| Semgrep (`semgrep scan --config openspec/semgrep-rules/ --metrics=off --disable-version-check --error --json`, вывод в `.tmp/semgrep/`) | `exit 0` — чисто; JSON `results[]` с `check_id`, `path`, `start.line`, `extra.message`, `extra.severity`, `extra.fingerprint`; SARIF 2.1.0 | `exit 1` — находки при `--error`; `2` — фатальная ошибка (наблюдалось: несуществующий target); `3` — синтаксис при `--strict`; `4/5/7/8` — правило/конфиг/язык (наблюдалось `7` для битого/отсутствующего YAML); `13` — API key; любой другой ненулевой — **fail-closed**, не «чисто» |
| OSV-Scanner (`osv-scanner scan source -r . --format json --output-file .tmp/osv/report.json`) | `exit 0` — чисто; JSON `results[].source.{path,type}`, `packages[].package.{name,version,ecosystem,purl}`, `packages[].groups[].{ids,aliases,max_severity}`; SARIF/SPDX/CycloneDX | `exit 1` — уязвимости; `127` — общая ошибка (наблюдалось: офлайн-база отсутствует); `128` — пакеты не найдены (fail-closed по умолчанию; `--allow-no-lockfiles` делает fail-open); `129–255` — зарезервированы; любой другой ненулевой — **fail-closed** |
| `openspec status --all --json` | JSON вида `{ "changes": [ { "changeName": "<id>", ... }, ... ] }` — корневое поле `changes`, элемент идентифицируется по `changeName` (см. `getStatusAll` в `ovd-validate-review.mjs`) | `ENOENT` → CLI отсутствует; ненулевой `exit` при валидном stdout → load-invalid change: элемент `{ "changeName", "status": [diagnostics] }` без массива `artifacts`, конверт полный, sweep продолжается, exit 1 (agent-contract §4.4) — валидатор печатает `WARN: N change(s) failed to load …` и пропускает такие changes |
| `review.xml` | строгий формат `ovd-review.xsd`: корень `<review status="READY\|NEEDS_REVISION">`, `<requirement req_id="REQ-XXX" covered="true\|false\|n/a">` (`n/a` — только для REMOVED/RENAMED-дельт, READY не блокирует), `<finding severity="CRITICAL\|MAJOR\|MINOR">` вложенно в `<requirement>` (без лимита) или top-level после всех `<requirement>` и перед `<verdict>` (для конфликтов вне конкретного REQ; **не более 2 top-level** — XSD `maxOccurs="2"`, смежные дефекты группируются в один finding; валидатор дублирует кап и запрещает `READY` с нулём `<requirement>` вне `skip_specs`), `<verdict>` | `xmllint`/`ovd-validate-review.mjs` блокируют: `verdict=READY` при `CRITICAL` (в любой позиции)/`covered="false"`/`covered="n/a"` вне REMOVED/RENAMED-секций, рассинхрон `status`≠`<verdict>`, лишние/отсутствующие `REQ-XXX`, отсутствие `specs/` у change без `skip_specs: true` |

   Схема **`test-trace.jsonl`** (JSONL, по одному объекту в строке; создаётся только при провале, максимальные объёмы полей закреплены в скрипте):

```js
// запись на конкретный упавший тест (из JUnit XML):
{ "test_id": "<classname>::<name>", "status": "FAIL", "observed": "<сообщение>", "stack": "<до 1500 символов>", "timestamp": "<ISO8601>" }
// запись на провал без JUnit-детализации:
{ "test_id": "test-suite", "status": "FAIL", "exit_code": <int>, "timed_out": <bool>, "tail_stderr": "<до 1500 символов>", "tail_stdout": "<до 1500 символов>", "timestamp": "<ISO8601>" }
// exit_code всегда int: 124 — таймаут (дочерний убит SIGKILL, close code null нормализован в 124);
// 130/143 — прерывание по SIGINT/SIGTERM, тогда дополнительно поле "signal": "SIGINT"|"SIGTERM"

```

> Правила для генерируемых агентом скриптов: не читать поля, которых нет в контракте; молчаливый `exit 0` считать успехом без дополнительного «чтения глазами»; при `exit 1` разбирать только префиксы `FAIL `/`DRIFT `/`WARN `. Оценки объёма (`test-trace.jsonl` — единицы–десятки записей; `openspec status --all --json` — десятки изменений) служат сигналом: большой вывод фильтруется в скрипте, а не переносится в чат.

10. **Опциональные SAST/SCA-проверки (кандидаты в жёсткий гейт, Раздел 8).** В проекте они пока не встроены; при подключении используйте fail-closed обёртки и вывод только в `.tmp/semgrep/` и `.tmp/osv/` (каталог `.tmp/` уже игнорируется):

```bash
# Semgrep: локальные правила, staged/diff или весь проект; --error обязателен
semgrep scan --config openspec/semgrep-rules/ --metrics=off --disable-version-check \
  --json --output .tmp/semgrep/report.json --error .
rc=$?; [ "$rc" -eq 0 ] || { echo "Semgrep: exit $rc (1 = findings, other = scanner failure)"; exit "$rc"; }

# OSV-Scanner: отдельный CI-job после установки зависимостей
osv-scanner scan source -r . --format json --output-file .tmp/osv/report.json
rc=$?; [ "$rc" -eq 0 ] || { echo "OSV-Scanner: exit $rc (1 = findings, !=0/1 = scanner failure)"; exit "$rc"; }
```

Находки (`exit 1`) разбираются через `/ovd-fix-findings` как внешний сигнал Self-Debug; любой другой ненулевой код — ошибка сканера (блокировка и исправление команды/окружения), а не «чисто». Для приватных проектов OSV запускается с офлайн-базой (`--offline`, `--download-offline-databases`) или через документированный egress; подробности и ограничения — [8.3–8.4](08_bezopasnost.md#83-локальный-sast-semgrep) и [8.8](08_bezopasnost.md#88-стыковка-с-openspec-и-гейтами).

### Шаг 9. Smoke-test перед первым коммитом

Выполните в корне репозитория (после проверки удалите `fixtures/` и `openspec/changes/smoke-test/`):

```bash
mkdir -p fixtures

cat << 'EOF' > fixtures/review.xml
<review status="READY">
  <requirement req_id="REQ-001" covered="true"/>
  <verdict>READY</verdict>
</review>
EOF

cat << 'EOF' > fixtures/review-bad.xml
<review status="NEEDS_REVISION">
  <requirement req_id="REQ-001" covered="false">
    <finding severity="CRITICAL">Missing token validation</finding>
  </requirement>
  <verdict>NEEDS_REVISION</verdict>
</review>
EOF

cat << 'EOF' > fixtures/review-xsd-bad.xml
<review status="READY">
  <requirement req_id="REQ-001" covered="yes"/>
  <verdict>READY</verdict>
</review>
EOF

node --check scripts/ovd/hooks/ovd-validate-review.mjs
node --check scripts/ovd/hooks/ovd-check-ast-rules.mjs
node --check scripts/ovd/hooks/ovd-run-tests-with-trace.mjs
node --check scripts/ovd/hooks/ovd-check-context-rot.mjs
bash -n scripts/ovd/hooks/pre-commit
xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd fixtures/review.xml
# review-bad.xml схемно ВАЛИДЕН (verdict/covered допустимы) — негатив по смыслу, не по XSD:
xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd fixtures/review-bad.xml
# Негатив XSD: covered="yes" вне перечисления — ожидаем ненулевой выход:
! xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd fixtures/review-xsd-bad.xml 2>/dev/null && echo "XSD negative test OK"
ast-grep --version

```

Для проверки негативного сценария создайте временный `change` (`openspec new change smoke-test` — самопроверка гейтов, техтерминал вне чатового маршрута OpenSpec), добавьте `specs/smoke/spec.md` (с `REQ-001`), `tasks.md`, копию `fixtures/review-bad.xml` как `review.xml` и `proposal.md` с заполненной таблицей `Impact Map` (строка `update` на файл, который упомянут в `tasks.md`, например `| Foo.bar | src/smoke.ts | def | update | Изменение сигнатуры |`), затем запустите `OPENSPEC_CHANGE=smoke-test node scripts/ovd/hooks/ovd-validate-review.mjs` — скрипт должен завершиться с кодом `1`.

**Негативные тесты `Impact Map`** — в том же change замените `review.xml` на копию `fixtures/review.xml` (`verdict=READY`, чтобы блокировала только карта) и проверьте оба отказа карты (далее — проверки `targets.txt` и расширенные регрессии валидатора):

1. **Пустая `Impact Map`:** оставьте в секции `## Impact Map` файла `proposal.md` только шапку и строки с файловыми ссылками-плейсхолдерами `<...>` (ни одной валидной строки `create`/`update`/`migrate`) — `OPENSPEC_CHANGE=smoke-test node scripts/ovd/hooks/ovd-validate-review.mjs` должен завершиться с кодом `1` и вывести `FAIL [smoke-test]: Impact Map in proposal.md has no valid create/update/migrate targets`.
2. **Пропуск узла в `tasks.md`:** добавьте в `Impact Map` строку `| Foo.bar | src/unlisted.ts | call-site | update | Adapt signature |`, не упоминая `src/unlisted.ts` в `tasks.md`, — скрипт должен завершиться с кодом `1` и вывести `FAIL [smoke-test]: Impact Map target "src/unlisted.ts" (create/update/migrate) is missing from tasks.md`.
3. **Негативные тесты `targets.txt` + `RESIDUAL_CMD`:**
   * **Нетронутый файл из `targets.txt`:** убедитесь, что в git-индексе есть хотя бы один файл кода вне `openspec/`/`docs/` (например, `git add src/smoke.ts` — без staged-кода `pre-commit` пропускает проверку `targets.txt` через `has_staged_code`), добавьте `src/unmodified.ts` в `openspec/changes/smoke-test/targets.txt` и запустите `OPENSPEC_CHANGE=smoke-test BASE_REF=HEAD bash scripts/ovd/hooks/pre-commit` → должен вернуть `exit 1` с `FAIL [targets.txt]`.
   * **Остаточное старое вхождение:** задайте `RESIDUAL_CMD="rg -q 'REQ-001' openspec/changes/smoke-test"` и запустите `pre-commit` → должен вернуть `exit 1` с `FAIL [residual]`. Выполняйте ПОСЛЕ предыдущей проверки и сначала удалите `src/unmodified.ts` из `targets.txt` (иначе раньше сработает `FAIL [targets.txt]` — блоки в хуке идут по порядку).
4. **Расширенные тесты валидатора (регрессии против тихого ослабления гейта):**
   * **Буквенный REQ-ID:** замените в `specs/smoke/spec.md` `REQ-001` на `REQ-AUTH-1` (в секции `## ADDED Requirements`) и в `review.xml` (`covered="true"`) → `OPENSPEC_CHANGE=smoke-test node scripts/ovd/hooks/ovd-validate-review.mjs` должен вернуть `exit 0` (грамматика XSD и валидатора совпадает).
   * **Отсутствие `specs/`:** временно переименуйте каталог (`mv openspec/changes/smoke-test/specs openspec/changes/smoke-test/specs.bak`) → `exit 1` с `specs/ directory is missing`; верните обратно.
   * **`n/a` на ADDED:** поставьте `covered="n/a"` на REQ из секции `## ADDED Requirements` при `verdict=READY` → `exit 1`; перенесите то же требование в секцию `## REMOVED Requirements` спека → `exit 0`.
   * **Staged-код без активного change:** заархивируйте все changes, застейджьте код (`git add src/smoke.ts`) и запустите `node scripts/ovd/hooks/ovd-validate-review.mjs` → `exit 1` с `staged code with no active OpenSpec change`.


