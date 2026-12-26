# 3a. Пошаговое внедрение в новый проект (гринфилд)

← [Содержание](../README.md#содержание)

> Глава описывает полный путь с нуля. Для **существующего** проекта артефакты создаются этим же порядком Шагов 1–9, а порядок подключения гейтов и работа с легаси — дельта в [разделе 3b](03b_vnedrenie_brownfield.md).

### Итоговая карта файлов в репозитории

```text
.
├── AGENTS.md                        # Правила для агентов (<= 200 строк)
├── QWEN.md -> AGENTS.md             # Симлинк для Qwen Code (Windows: копия)
├── THREAT-MODEL.md                  # Модель угроз для Cloudflare security-audit
├── README.md                        # Краткий обзор проекта (пишется вручную, каркасом не генерируется)
├── docs/                            # Полное руководство и происхождение внешних навыков
│   └── third-party-skills.md          # Реестр: апстрим, закреплённый коммит, лицензия, дата допуска (Шаг 5, внешние навыки, п.6)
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
│   ├── ovd-route-task/              # Автовыбор сценария (Шаг 5, локальные навыки, п.6)
│   ├── qa-check/                    # Браузер-first QA-навык `/qa-check` (+ необязательные токены `headed` и `lean`)
│   ├── playwright-cli/              # Внешний навык Playwright CLI (headless по умолчанию; `headed` — --browser=chrome --headed)
│   ├── code-proof/                  # Внешний навык Lean 4: lane breeze/flight (для `/qa-check lean`)
│   └── openspec*/                   # Генерируемые навыки OpenSpec: entry openspec + 8 openspec-* (openspec update)
├── qa-explore/                      # Отчёты QA-сессий (reports/*.md коммитятся) и прочее (auth-*.json, screenshots/ — ignored)
├── .qwen/                           # (Раздел 5: автономная реализация в Qwen Code)
│   ├── settings.json              # Подключение Stop-хука (Шаг 8, п.8)
│   ├── agents/goldfish-reviewer.md  # Read-only субагент для ревью спеков
│   ├── fork-profiles/ro-research.md # Read-only профиль для fork-исследований
│   ├── skills/                      # Симлинки openspec*/ (openspec update)
│   └── workflows/                   # Dynamic Workflows: openspec-feature.js — автономный конвейер (Раздел 5.3), README.md — включение
├── .claude/skills/                  # Симлинки openspec*/ (openspec update)
├── .code-proof/                     # Артефакты `/qa-check lean` (ignored; breeze/<run>/, flight/ — единый проект; replay.* живут только здесь)
├── .semgrep/                        # Semgrep-правила: свои YAML + README (+ *.example) — Шаг 8, п.14. Конфиг Semgrep живёт ВНЕ openspec/
├── openspec/
│   ├── config.yaml                  # Конфиг, rules и lifecycle.actions
│   ├── project-checks.env.example   # Шаблон обязательных TYPECHECK_CMD и TEST_CMD для pre-commit/CI
│   ├── project-checks.env             # Рабочая копия (коммитится; секреты сюда не пишут) — Шаг 8, п.10
│   ├── ast-rules/                   # Структурные AST-правила (+ негативные правила миграций)
│   ├── schemas/intent-driven/       # Схема фич + templates/ (proposal, spec, design, review.xml, tasks)
│   ├── proofs/                      # Git-tracked слепки доказательств без replay.* (x-formal: breeze|flight; README-заглушка; NOTES.md — оверлей гайда — остаётся в .code-proof/ и сюда не копируется)
│   ├── specs/                       # Спецификации системы (после archive)
│   ├── changes/                     # Активные изменения (в каждом: targets.txt — список файлов, 1 строка = 1 путь)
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

> Примечание (где что создаётся): `AGENTS.md`/`QWEN.md` и внешние навыки — Шаг 5–6; `ovd-*` и `qa-check` навыки — Шаг 5; схема, шаблоны и `config.yaml` — Шаг 4 и Шаг 3; скрипты гейтов (`ovd-check-ast-rules.mjs` — Шаг 7, п.3, остальные — Шаг 8), `pre-commit`, `ovd-stop-gate.sh`, `ovd-run-apply-loop.sh`, `openspec/proofs/` и `project-checks.env` — Шаг 8; `.qwen/agents/goldfish-reviewer.md`, `.qwen/fork-profiles/ro-research.md`, `.qwen/workflows/*` — Раздел 5. Файлы `README.md`-заглушки (`openspec/specs/`, `openspec/changes/` — Шаг 8, п.1; `openspec/ast-rules/` — Шаг 7, п.1; `openspec/proofs/` — Шаг 8, п.7; `.semgrep/` — Шаг 8, п.14; `.qwen/workflows/` — Раздел 5.3) фиксируют наличие каталогов в git (в `openspec/proofs/README.md` зафиксировано правило: только лёгкие текстовые файлы `INPUT.md`, `Verify*.lean`, `LEDGER*.md`, `REPORT.md` для долгоживущих доказательств `x-formal: breeze|flight`; без `.lake/`, `lake-packages/`, `replay.*` и секретов; паттерн `.lake/` без ведущего слэша игнорирует сборки на любой глубине (в том числе кэш внутри установленного навыка) — это собственное правило корня проекта; апстрим же кладёт свой шаблон `templates/project/gitignore` (он содержит `.lake/` и не содержит `lake-packages/`) через `init-project.sh` внутрь `.code-proof/flight/.gitignore`, а не в корень; `lake-packages/` — собственное правило руководства); `.gitignore` дополнительно исключает артефакты сборки и scratchpad-каталог `.tmp/` (`node_modules/`, `dist/`, `coverage/`, `.DS_Store`, `.tmp/`), `baseline.json`, типовые отчёты `security-audit` в корне репозитория, а также QA/Lean-артефакты (`.code-proof/`, `.lake/`, `lake-packages/`, `.playwright-cli/`, `.qwen/tmp/`, `qa-explore/auth-*.json`, `qa-explore/screenshots/`) — см. правила 7–8 и 11–12 в `AGENTS.md` (Security Gate, Batched Read-Only Execution, Browser-First QA Evidence, Selective Formal Proofs), Раздел 5.6 и Шаг 8.

### Механизмы кастомизации OpenSpec

Каркас не переписывает OpenSpec и не строит рядом второй процесс: всё, что отличает наш цикл от апстримного (quickstart-цикл апстрима — пять шагов [[1](08_istochniki.md#src-1)], см. также раздел 4; «девять шагов» — нумерация Шагов 1–9 этой главы; гейт `verdict=READY`, `Impact Map`, Coverage Map, `targets.txt`), подключено штатными механизмами кастомизации [[4](08_istochniki.md#src-4)]. Таблица ниже — карта «механизм ↔ где настроен в этой главе»; как это выглядит в работе, описано в [разделе 4](04_praktika.md).

| Механизм (docs) | Что кастомизирует | Где настроен в этой главе |
| :--- | :--- | :--- |
| **Profiles** (`openspec config profile`) | какие workflow установлены | Шаг 2: шесть core-навыков + роутер; дополнительно включаем optional `verify` и `bulk-archive` |
| **Schemas** (`openspec schema fork`) | артефакты, порядок, шаблоны | Шаг 2: форк `intent-driven`; Шаг 4: доработка `schema.yaml` и шаблонов — условный `design.md` (как в spec-driven) + наш артефакт `review.xml` между `specs`/`design` и `tasks`; шаблоны с `parent_epic`, REQ-XXX, Coverage Map |
| **`config.yaml: context`** | инструкции в каждый запуск workflow | Шаг 3: LSP-first, REQ-XXX, Test Integrity, Self-Debug |
| **`config.yaml: rules.<artifact-id>`** | как писать конкретный артефакт | Шаг 3 (`rules`): `proposal` (`parent_epic`), `specs` (codeguard, дельта-формат), `design` (условность), `review` (XSD), `tasks` (Coverage Map) |
| **`config.yaml: operations.apply/archive.guidance`** | поведение агента во время apply/archive | Шаг 3: codeguard перед правкой, сверка `git status`, после задач — `/openspec-verify-change` + `ocr` + `security-audit diff-review`; bulk-archive — эпики, `skip_specs` — изменения без дельт спеков |
| **`lifecycle:` actions + triggers** | дискретные шаги на контрольных точках (6 встроенных хуков + кастомные `custom.*`, modes `auto`/`suggest`) | Шаг 3: `verify-review-ready` @ `change.apply.before`, `check-untracked-edits` @ `change.archive.before` |
| **Presets** (`openspec preset`, config `presets:`) | перенос сетапа между проектами | Опция, примечание к Шагу 2: публикация `schemas/` как preset-коллекции вместо копирования |

Навыки `ovd-clarify`, `ovd-goldfish-review`, `ovd-blind-regeneration`, `ovd-fix-findings`, `ovd-spec-completeness`, `ovd-route-task`, а также внешние `codeguard`, `security-audit`, `open-code-review-delegate` лежат в `.agents/skills/` (Шаг 5) и вызываются **как отдельные шаги**: в `config.yaml` часть из них названа в `context`/`rules`/`operations.*.guidance` (строки 3–5 таблицы), остальные — по `AGENTS.md`, автономным конвейером `/openspec-feature` (workflow Qwen Code, не навык OpenSpec; [Раздел 5.2–5.3](05_orkestraciya.md)) или вручную по маршрутам [Раздела 4](04_praktika.md).

Ограничение, из-за которого одними `lifecycle`-действиями дело не заканчивается: они advisory — агент получает их через `openspec instructions` и может не выполнить, а прямые CLI-команды (`openspec new change`, `openspec archive`) их не запускают вовсе. Поэтому обязательные проверки продублированы скриптами гейтов (Шаг 8) и блокируются на `pre-commit`/CI.

### Шаг 1. Установка базовых CLI-утилит

1. Установите **Node.js ≥ 22.20.0**, **OpenSpec 2.4.1**, **Open CodeReview** и **Playwright CLI**:

```bash
node -v   # must be >= v22.20.0
npm install -g @fission-ai/openspec@2.4.1
openspec --version
npm install -g @alibaba-group/open-code-review@1.14.14   # версия совпадает с закреплённым тегом v1.14.14 (sources/repositories.md); @latest не воспроизводим
ocr --version   # requires Git >= 2.41 (проверено локально; офлайн-копией не покрыто)
npm install -g @playwright/cli@0.1.27   # версия закреплена (sources/repositories.md); @latest рассинхронизирует навык с реестром
playwright-cli --version

```

> **Playwright CLI и Lean (для `/qa-check` и `/qa-check lean`, Раздел 6).** По умолчанию Playwright CLI работает headless; с токеном `headed` навык открывает **системный Google Chrome** в видимом окне (`--browser=chrome --headed`) [[81](08_istochniki.md#src-81), [82](08_istochniki.md#src-82)]. Для формальной верификации `code-proof` нужны `elan` (Lean 4), `bash`, `python3 ≥ 3.11`, `git`, `jq` (апстрим перечисляет `jq` среди требований для всех lane — `prerequisites.json: required: true`; в нашем контуре фактические потребители — скрипты `flight`: `scripts/cdb-oracle-pin.sh` и `WARN`-проба в `preflight.sh`; для lane `flight` — дополнительно `uv`, `go` (это требования контура руководства, а не апстрима: в пинах `prerequisites.json` у `go` стоит `required: false`, а `uv` там отсутствует вовсе)); установка `elan`:
> ```bash
> curl https://elan.lean-lang.org/elan-init.sh -sSf | sh   # URL из prerequisites.json снапшота (Раздел 6.1); разовое обращение к доверенному установочному скрипту — при строгих политиках сначала скачать, сверить контрольную сумму, затем выполнить
> ```
> Для первого `flight` нужна сеть (Lake скачивает зависимости); `breeze` офлайн после установки Lean. `flight` поверх того требует **Linux с рабочей systemd user session и делегированными cgroup v2** (`memguard.sh --probe`, иначе `preflight.sh --lane flight` даёт STOP и `PREFLIGHT OK` не появится — на macOS доступен только `breeze`), `uv` либо иначе закреплённая сборка Python для reference-оракула (само отсутствие `uv` — не STOP: preflight ищет закрепление через PATH и uv-инсталлы, а STOP даёт, когда закреплённая сборка не найдена ни там, ни там; см. также §6.1), `go` для pin-tools шага 6 (в `prerequisites.json` — `required: false`; как и `uv`, это requirement flight-контура руководства, а не апстрима) и reference-оракул языка (для C/C++ — бинарь `clang` по умолчанию берётся из PATH, а закрепляется его версия через `compile_commands.json`/`oracle.toml` — вывод `cdb-oracle-pin.sh`); `cert` не используется вовсе. Навыки `qa-check`, `playwright-cli` и `code-proof` ставятся на Шаге 5.

> **SAST/SCA и входной контроль навыков (Раздел 7).** Проверено 2026-12-21: `semgrep 1.190.0` (LGPL-2.1-only), `osv-scanner 2.8.0` (Apache-2.0). Установка:
> ```bash
> # macOS (brew отслеживает только latest — фактическую установленную версию зафиксируйте
> # в README/CHANGELOG проекта: это CLI-инструменты, не навыки реестра third-party-skills;
> # для воспроизводимого пина ставьте pipx/go из Linux/Windows-блока)
> brew install semgrep osv-scanner
> # Linux/Windows — пинованные версии (2026-12-21: semgrep 1.190.0, osv-scanner 2.8.0):
> # pipx install semgrep==1.190.0; для OSV — бинарник v2.8.0 из GitHub Releases или
> # go install github.com/google/osv-scanner/v2/cmd/osv-scanner@v2.8.0
> semgrep --version && osv-scanner --version   # сверьте вывод с закреплёнными версиями
> ```
> Semgrep запускается **только по локальным YAML-правилам** (`--config .semgrep/`, `--metrics=off`, `--disable-version-check`): свои правила или готовые наборы (`gitlab-org/security-products/sast-rules`, `elttam/semgrep-rules`) — см. раздел [7.3](07_bezopasnost.md#73-локальный-sast-semgrep). Правила из реестра Semgrep не вендорятся [[109](08_istochniki.md#src-109)]; `.semgrep/` — конфиг самого Semgrep, не артефакт OpenSpec. Используется только локальный **Semgrep CE** (intraprocedural SAST внутри одной функции и локальные regex/pattern-правила); опционально подключается встроенный локальный `semgrep mcp` без аккаунта и токена (см. раздел [7.3](07_bezopasnost.md#73-локальный-sast-semgrep)). OSV-Scanner по умолчанию отправляет имена/версии пакетов в OSV.dev — в приватных проектах это осознанный egress. `@safeskill/cli` — опциональный внешний инструмент (не навык проекта), только для публичных/некорпоративных навыков; для приватного кода — локальный протокол допуска (Шаг 5, Раздел 7).

> **Официальные способы установки OpenSpec** [[54](08_istochniki.md#src-54)]: помимо npm есть standalone-бинарник без Node.js (`curl -fsSL https://openspec.dev/cli/install.sh | sh` на macOS/Linux, `irm https://openspec.dev/cli/install.ps1 | iex` на Windows), Homebrew (`brew install openspec`) и Nix (`nix profile add github:Fission-AI/OpenSpec`). В гайде фиксируем npm-версию `2.4.1` ради воспроизводимости. `openspec update` проверяет новую версию CLI и обновляет установленные навыки (навыки сами по себе не обновляются); для standalone также есть `openspec install` — перевод с npm на standalone без переинициализации проектов.

2. Установите **`ripgrep`**, **`xmllint`**, **`ast-grep`** и **`jq`** (`jq` ставится попутно: апстрим `code-proof` требует его для всех lane (`prerequisites.json: required: true`, README «all lanes»), скрипты навыка читают им JSON (`preflight.sh` пробивает его как `WARN`, `scripts/cdb-oracle-pin.sh` — обязательный потребитель, Linux/`flight`); собственные гейты каркаса (pre-commit/хуки) его не используют, но он нужен в CI-примерах фолбэк-контура — разбор вердикта гейта через `jq` (см. Раздел 5.4); flight на macOS недоступен):

* **macOS (Homebrew):**

```bash
brew install ripgrep libxml2 jq
# brew отслеживает только latest; ast-grep пинуем через npm (Node ≥ 22.20.0 уже установлен Шагом 1):
npm install -g @ast-grep/cli@0.51.4   # версия контракта RESIDUAL_CMD exit-кодов
# сверьте вывод: ast-grep --version
# libxml2 в Homebrew keg-only: xmllint сам в PATH не появляется, а его зовут гейты
# (`xmllint --noout --schema …`). Добавьте в профиль shell:
#   Apple Silicon: export PATH="/opt/homebrew/opt/libxml2/bin:$PATH"
#   Intel:         export PATH="/usr/local/opt/libxml2/bin:$PATH"
# (системный /usr/bin/xmllint в свежих macOS отсутствует; проверка: xmllint --version)

```

* **Ubuntu / Debian:**

```bash
sudo apt-get update && sudo apt-get install -y ripgrep libxml2-utils jq
npm install -g @ast-grep/cli@0.51.4   # версия контракта RESIDUAL_CMD exit-кодов

```

* **Windows (PowerShell):**

```powershell
winget install BurntSushi.ripgrep.MSVC
winget install jqlang.jq
choco install xsltproc   # содержит xmllint — обязательна пост-проверка: xmllint --version; альтернатива в MSYS2: pacman -S libxml2
npm install -g @ast-grep/cli@0.51.4   # версия контракта RESIDUAL_CMD exit-кодов
```

> **Примечание для Windows (симлинки):** `openspec update` создаёт симлинки для навыков. Перед инициализацией включите в Windows **Developer Mode** и выполните `git config --global core.symlinks true`, иначе OpenSpec переключится на копирование файлов.

### Шаг 2. Инициализация OpenSpec и создание схем

#### Инициализация с нуля (greenfield)

```bash
openspec init --scope project --tools qwen,claude
openspec config profile

```

`openspec init` [[55](08_istochniki.md#src-55)] создаёт `openspec/` (`config.yaml`, `specs/`, `changes/archive/`) и устанавливает навыки. С 2.1 по умолчанию используется **глобальный** scope (навыки в `~/.agents/skills/` на всю машину), поэтому `--scope project` здесь сознательный: навыки коммитятся в репозиторий рядом с кодом (`.agents/skills/.openspec-target` — маркер списка настроенных инструментов-таргетов, id по строке на каждый, а не маркер скоупа [[3](08_istochniki.md#src-3)]; сам скоуп фиксирует запись `skillsScope: project` в `config.yaml` [[5](08_istochniki.md#src-5)]); альтернативы — флаг `--scope global` и переменная `OPENSPEC_SKILLS_SCOPE`. Флаг `--tools <id,…>` пропускает интерактивный выбор клиентов (список id — на странице Supported Tools [[3](08_istochniki.md#src-3)]); `--profile core|custom` переопределяет глобальный профиль для этого запуска.

В интерактивном меню `openspec config profile` [[8](08_istochniki.md#src-8)] показаны все **12 workflow**: 6 встроенных по умолчанию (`explore`, `propose`, `apply`, `update`, `sync`, `archive`) и 6 опциональных (`new`, `continue`, `ff`, `verify`, `bulk-archive`, `onboard`); роутер-навык `openspec` ставится с любым профилем. **Включите** `verify` (`openspec-verify-change`) и `bulk-archive` (`openspec-bulk-archive-change`) — в гайде они участвуют в пайплайне, но в core не входят. Невзаимодействующие формы: `openspec config profile core` (сброс к базовым шести; аргументом этой команды может быть только `core`) и `openspec config set profile custom` (возврат к сохранённому не-core набору, настроенному интерактивно; ключ `profile` валиден по исходникам CLI — `src/core/config-schema.ts` —, а CLI-референс показывает ту же форму со значением: `openspec config set profile core` [[9](08_istochniki.md#src-9)]; аргумент-значение `custom` у `config set profile` офлайн-копией не покрыто). Затем синхронизируйте навыки и создайте схемы:

```bash
openspec update
openspec schema fork spec-driven intent-driven

```

#### Если проект уже на OpenSpec 2.4.1

1. Завершите или заархивируйте текущие changes (`openspec archive <id>`).

2. Включите `verify` и `bulk-archive` через `openspec config profile` и выполните `openspec update`.

3. Создайте форк базовой схемы:

```bash
openspec schema fork spec-driven intent-driven

```

> **Важно:** `openspec schema fork` **не обновляет** `openspec/config.yaml` автоматически — схему по умолчанию мы пропишем вручную на следующем шаге.

> Дальнейшие отличия внедрения в существующий проект (инвентаризация, волновое подключение гейтов, легаси-миграции, baseline) — [раздел 3b](03b_vnedrenie_brownfield.md).

> **Перенос сетапа между проектами:** каталоги `openspec/schemas/` с готовым `intent-driven` можно публиковать как **preset-коллекцию** (репозиторий с `schemas/` и `presets/`, подключение `openspec preset add <name> <repo>` — git-ссылка в поле `presets:` конфига пинуется `sha`, актуализация `openspec preset update`) [[9](08_istochniki.md#src-9)] — тогда новые проекты получают тот же набор схем и артефактов одной ссылкой вместо ручного копирования каркаса.

### Шаг 3. Настройка `openspec/config.yaml`

Замените содержимое `openspec/config.yaml` целиком [[5](08_istochniki.md#src-5)]:

```yaml
schema: intent-driven
skillsScope: project

context: |
  This project uses an open-source, LSP-oriented OpenSpec + /ovd-clarify workflow.
  1. Before editing code, use LSP (Go to Definition, Find All References, Diagnostics).
  2. Every requirement in specs/ MUST have a unique ID matching `REQ-[A-Z0-9]+(-[A-Z0-9]+)*` (the `ovd-review.xsd` grammar); default convention — zero-padded numbers: REQ-001, REQ-002.
  3. Do NOT modify or weaken existing test assertions without explicit justification in proposal.md.
  4. Use `rg` (`grep_search`) for REQ-ID text search — `-F` for literal IDs (`rg -F "REQ-042"`), the regex `REQ-[A-Z0-9]+(-[A-Z0-9]+)*` only for extraction from `specs/`; use `ast-grep` for structural code search.
  5. Self-Debug Rule: when a test fails or a compiler/LSP error occurs, first explain in writing what the code currently does and why the external signal (`test-trace.jsonl`, compiler error, or LSP diagnostic) indicates a mismatch. Never retry blindly without a new external signal.
  6. Keep `.gitignore` committed: it excludes `test-trace*.jsonl`, `junit.xml`, `baseline.json`, `.tmp/` — and NEVER `openspec/changes/*/targets.txt` (the commit gate cross-checks it via git; apply-loop fails on an ignored targets file).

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
    - "For auto-merge into openspec/specs/ on archive, format specs/<capability>/spec.md as delta specs (## ADDED/MODIFIED/REMOVED/RENAMED Requirements + '#### Scenario:' headings)."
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
    - "Treat `tasks.md` as a draft until `targets.txt` is complete and `review.xml` reaches `verdict=READY`: the standard propose flow writes the full `requires` closure including a draft `tasks.md`, but checklists are finalized and applied only AFTER READY (finalize in the review step; the Stop hook blocks stopping while boxes are unchecked, and the apply-loop treats un-ticked tasks as an unfinished iteration)."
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
      - "Before declaring apply complete, check `BASE=<resolve as scripts/ovd/hooks/pre-commit does: BASE_REF → commit before targets.txt appeared (empty tree if it is the root commit) → merge-base with origin/main|origin/master|main|master → HEAD with warning>; comm -23 <(sed -e 's/\\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' openspec/changes/<id>/targets.txt | grep -vE '^(#|$)' | LC_ALL=C sort -u) <({ git -c core.quotePath=false diff --name-only \"$BASE\" HEAD; git -c core.quotePath=false diff --cached --name-only; } | LC_ALL=C sort -u)` is empty, run `RESIDUAL_CMD` (must exit 1 = zero matches; exit 0 = residual found and the commit is blocked), `TYPECHECK_CMD`, and `TEST_CMD`."
      - Before writing or editing security-relevant code (auth, crypto, SQL/DB, user input, files, API, IaC), explicitly read ONLY the matching domain reference file(s) in `.agents/skills/codeguard/` — usually one, some domains span 2-3 (SQL/DB -> input-validation-injection.md + data-storage.md). Do NOT load all CodeGuard rules at once.
      - After each task block, compare `git status --short` against the files listed in tasks.md to prevent untracked edits.
      - "On any test failure or LSP diagnostic error, apply Self-Debug: (1) cite the external signal (`test-trace.jsonl` / LSP), (2) explain the current code behavior and root cause, (3) apply the minimal fix."
      - If a key symbol signature or location changes, update the matching rule in openspec/ast-rules/*.yml.
      - Before checking off `- [x]` in tasks.md, verify EVERY linked REQ-XXX from specs/ against the actual code (LSP + `read_file`).
      - After all tasks and tests pass, run `/openspec-verify-change`, `/open-code-review-delegate`, and (for medium/large or security-critical changes) Cloudflare `security-audit` in `diff-review` mode once against `main` with `--baseline`.
  archive:
    guidance:
      - Use `/openspec-bulk-archive-change` for epics with child changes.
      - "Prefer the archive skills: they sync delta specs into `openspec/specs/` first (the CLI's deterministic merge is in maintenance mode). For a change without spec deltas (refactor, tooling, docs) set `skip_specs: true` in `openspec/changes/<id>/.openspec.yaml` before archiving (when the change was scaffolded by the workflow skills — the skill runs `openspec new change` internally — for spec-less schemas confirm the flag was recorded (`skip_specs: true` in `.openspec.yaml`): the field itself is documented in change-metadata, but the auto-write of `skip_specs: true` when scaffolding a spec-less change comes from CLI 2.4.1 sources and is not described in the published docs, so verify once on the first spec-less change); never set it while files exist under the change's `specs/`."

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

> **YAML-нюанс:** значения, содержащие `: `, берите в двойные кавычки (см. `rules.proposal` и `operations.apply.guidance`). Без кавычек YAML прочитает их как вложенные ключи, и невалидные поля будут проигнорированы — правило `proposal` и `guidance` для `apply` до агента не дойдут; невалидные поля не валят команду и отбрасываются с предупреждением [[5](08_istochniki.md#src-5)] (канал — `console.warn` при разборе конфига любой командой, файл — `src/core/project-config.ts` — детали по исходникам апстрима, офлайн-копией не покрыты; в установленной сборке 2.4.1 соответствующий код — `dist/core/project-config.js`, проверено локально; жёсткого отказа нет), а потребляются эти поля через `openspec instructions`, не через сам `openspec update`.

> **Перенос зависимости вперёд:** плейсхолдер `BASE=<resolve as scripts/ovd/hooks/pre-commit does…>` (здесь, в шаблоне `tasks.md` п. 4.6, в правиле 5 `AGENTS.md` Шага 6 и в навыке `ovd-spec-completeness`) ссылается на хук, который создаётся только на Шаге 8, — строку оставляем как есть, фактический `BASE` резолвит сам `pre-commit`; порядок шагов менять не нужно (та же оговорка — в примечании к Шагу 5 про скрипты навыков).

### Шаг 4. Настройка схемы `intent-driven` и шаблонов

Схемы и артефакты настраиваются штатными средствами кастомизации OpenSpec [[4](08_istochniki.md#src-4)].

#### 4.1. Файл `openspec/schemas/intent-driven/schema.yaml`

```yaml
name: intent-driven
version: 1
description: Intent-driven schema; XSD-validated review gates finalization of tasks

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
    description: Step-by-step implementation plan and coverage map (draft from propose, finalized after READY)
    template: tasks.md
    requires: [review]

apply:
  requires: [tasks]
  tracks: tasks.md

```

`design` повторяет семантику встроенной схемы `spec-driven` [[57](08_istochniki.md#src-57)]: артефакт объявлен в графе (`review` требует `[specs, design]`), но **условный** — его `instruction` помечает его опциональным («create only if…»), и навыки `propose`/`ff` пропускают его, объявив пользователю; если `review` остаётся `blocked` только из-за пропущенного `design`, продолжайте без него: зависимости — enablers, not gates (почти дословно из инструкции навыка `propose` — `skills/openspec-propose/SKILL.md` в исходниках OpenSpec, офлайн-копией не покрыто). Статус `skipped` CLI резервирует за `skip_specs` (для `specs`), поэтому пропуск `design` — решение агента по `instruction`, а не состояние в графе.

**Важное различие для `specs/`** [[56](08_istochniki.md#src-56)]: навык `/openspec-archive-change` перед переносом в архив сначала синхронизирует дельта-спецификации в `openspec/specs/` (через `/openspec-sync-specs`; CLI-мердж `openspec archive` — maintenance mode [[9](08_istochniki.md#src-9)]). Отсюда три маршрута архивации:

* **Дельта-формат** (`## ADDED/MODIFIED/REMOVED/RENAMED Requirements`, `### Requirement:`, `#### Scenario:`) — штатный путь: `/openspec-archive-change` валидирует и смержит дельты в `openspec/specs/<capability>/spec.md`.
* **Change без дельт вовсе** (рефакторинг, tooling, docs) — задайте **`skip_specs: true`** в `openspec/changes/<id>/.openspec.yaml`: `openspec validate` принимает ноль дельт, а артефакты, генерирующие `specs/`, считаются выполненными (в `openspec status`/`view` артефакт помечается `skipped` — проверено локально на 2.4.1; копией не покрыто). Поле нельзя задавать, если файлы в `specs/` уже есть — это ошибка валидации.
* **Свободные REQ-XXX без `#### Scenario:`** в существующих `specs/` (наследие до дельта-формата) — `skip_specs` недоступен (файлы есть), поэтому остаётся CLI-обход `openspec archive <id> --skip-specs --no-validate` (в CLI-справке `--no-validate` описан как «Skip validation. Archive asks you to confirm first, and -y answers it», а в выводе `archive` помечен «not recommended»); надёжнее мигрировать такие файлы в дельта-формат.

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

Дельта-спецификация с `REQ-XXX` и `#### Scenario:` — навык `/openspec-archive-change` смержит её в `openspec/specs/<capability>/spec.md` (CLI-мердж — maintenance mode, см. примечание к Шагу 4.1; формулировка — в `openspec archive --help` установленной сборки и в CLI-справке [[9](08_istochniki.md#src-9)], issue #2033). Перед `openspec validate` удалите неиспользуемые секции-примеры `## MODIFIED/REMOVED Requirements` (шаблон ниже содержит только их; `## RENAMED Requirements` при необходимости добавьте сами): CLI парсит заголовки даже внутри HTML-комментариев.

```markdown
# Spec: <capability>

<!--
Every requirement MUST carry a unique `REQ-` identifier matching the gate grammar
`REQ-[A-Z0-9]+(-[A-Z0-9]+)*` (default convention for new projects — zero-padded numbers
`REQ-001`; letter IDs like `REQ-AUTH-1` are legacy-legal and accepted by the gates) and be declared as a
heading: three hashes, then "Requirement:", then the ID and a short title. Use the delta
sections (`## ADDED Requirements`, `## MODIFIED Requirements`, `## REMOVED Requirements`,
`## RENAMED Requirements`) with `### Requirement:` and `#### Scenario:` headings so
`openspec archive` can merge the file into `openspec/specs/<capability>/spec.md`.
Replace the example requirements below with real ones and delete unused sections.
Do not put REQ-IDs in prose: `ovd-validate-review.mjs` reads them from headings only.
-->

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

Создайте файл целиком; структура повторяет встроенный шаблон `spec-driven` [[57](08_istochniki.md#src-57)] с двумя надстройками — отсылка к `codeguard` для решений на границах доверия и явное условие пропуска (ALIGN с полем `instruction` из Шага 4.1).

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
- **SPOT / Refute:** `<positive example: accepted by the spec and matching the native run>` / `<false twin: rejected by the spec (pre-freeze post check) and by the verifier/test>`
- **Mutation check:** `<killed>/<total>` mutants of the encoding (`WEAK_SPEC` if killed < total; `x-formal: none` -> omit)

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

- [ ] 1.1 *(If `wc -l targets.txt > 10`)* Pilot `ast-grep run --pattern '<p>' -l <lang>` on 3–5 representative files including one negative control (a file that must NOT match) and inspect the hits; then run `ast-grep run --pattern '<p>' --rewrite '<r>' -l <lang> -U` (`-U`/`--update-all` — неинтерактивная in-place правка; `-i`/`--interactive` только в живой сессии — в headless-цикле его не используют; поведение `-i`/`-U` проверено локально на закреплённом 0.51.4, офлайн-копией не покрыто), re-run `TYPECHECK_CMD` + tests, then inspect remaining files with `comm -23`.
- [ ] 1.2 <Edit remaining module/contract slice from `openspec/changes/<id>/targets.txt`.>
- [ ] 1.3 <Add or extend tests covering the new behavior.>

## 2. Merge-Readiness Verification

- [ ] 2.1 Confirm `BASE=<resolve as scripts/ovd/hooks/pre-commit does: BASE_REF → commit before targets.txt appeared (empty tree if it is the root commit) → merge-base with origin/main|origin/master|main|master → HEAD with warning>; comm -23 <(sed -e 's/\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' openspec/changes/<id>/targets.txt | grep -vE '^(#|$)' | LC_ALL=C sort -u) <({ git -c core.quotePath=false diff --name-only "$BASE" HEAD; git -c core.quotePath=false diff --cached --name-only; } | LC_ALL=C sort -u)` is empty.
- [ ] 2.2 Confirm `RESIDUAL_CMD` exits 1 (zero remaining old occurrences). Exit 0 means residuals remain and blocks the commit; exit >=2 means the command itself errored.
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

Создайте локальные навыки проекта в `.agents/skills/<имя-навыка>/SKILL.md` (его читают клиенты из списка Supported Tools — Qwen Code, Gemini CLI, OpenCode, Claude Code, Codex и др.) [[3](08_istochniki.md#src-3)]: 6 базовых `ovd-*` и `qa-check`. Собственные навыки проекта используют префикс `ovd-` (openspec-verified development — имя руководства) — он отделяет их от генерируемых `openspec-*` и сторонних (`codeguard`, `security-audit`, `open-code-review-delegate`, `playwright-cli`, `code-proof`). Единственное имя с префиксом `openspec-` вне этого пространства — `/openspec-feature`: это не навык, а workflow Qwen Code в `.qwen/workflows/` (Раздел 5), поэтому `openspec update` его не перезаписывает; при коллизии с будущей поставкой апстрима переименуйте в `ovd-feature`. Документированное исключение из префикса — `qa-check` (команда `/qa-check` задана интерфейсом навыка) и его режимы `/qa-check lean` и `/qa-check headed`; это явно оговорено в Разделе 6. Навыки ссылаются на скрипты из `scripts/ovd/hooks/` — эти файлы появятся на Шагах 7–8 (`ovd-check-ast-rules.mjs` — Шаг 7, п.3, остальные — Шаг 8); порядок шагов менять не нужно.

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
1. Run `openspec status --all --json` (exit 1 with a valid envelope = load-invalid changes — Step 8, item 13 contract), take the element with `changeName == "<change-id>"`, and extract all `REQ-XXX` from `specs/` using `grep_search` (or `rg "REQ-[A-Z0-9]+(-[A-Z0-9]+)*"`).
2. Confirm `BASE=<resolve as scripts/ovd/hooks/pre-commit does: BASE_REF → commit before targets.txt appeared (empty tree if it is the root commit) → merge-base with origin/main|origin/master|main|master → HEAD with warning>; comm -23 <(sed -e 's/\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' openspec/changes/<change-id>/targets.txt | grep -vE '^(#|$)' | LC_ALL=C sort -u) <({ git -c core.quotePath=false diff --name-only "$BASE" HEAD; git -c core.quotePath=false diff --cached --name-only; } | LC_ALL=C sort -u)` is empty and `RESIDUAL_CMD` exits 1 (zero matches; exit 0 = residual found, exit >=2 = command error). Then verify each `REQ-XXX` against actual implementation code and tests in one batched read-only script — search literal IDs with `rg -F "REQ-042"` (fixed-string; regex only for extracting IDs from `specs/`); write only diagnostic logs to `.tmp/`.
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
1. Read `proposal.md`, `specs/**/*.md`, `tasks.md`, `test-trace.jsonl` (if present), the verification / `ocr` / `security-audit` report (`diff-review` artifacts in `$OUT` — skeleton convention `.tmp/security-audit/`: `review-result.json`, `review-comment.md`), local Semgrep/OSV reports when present (`.tmp/semgrep/report.json`, `.tmp/osv/report.json`), and `/qa-check` report(s) in `qa-explore/reports/` (including `replay.*` paths from `/qa-check lean`) in one batched read-only pass (full inventory in the `.tmp/` scratchpad, not in chat), and run `openspec status --all --json` (use the element with `changeName == "<change-id>"`).
2. Classify each finding (for `security-audit` diff-review, read `findings[]` of `review-result.json`: prioritize `severity: critical|high` with `confidence: high`; gate exit `2` means the review did not run — re-run it, do not fix; gate exit `3` — first complete the verdict check and act on `confirmed` findings only; gate exit `4` means the diff budget was not fully covered — re-run on the uncovered slice or escalate before marking clean):
   - `[FIX_NOW]`: code/migration/test violates a `REQ-XXX` in current `specs/`, a task in `tasks.md`, or a code-review/security rule.
   - `[SPEC_CONFLICT]`: contradiction within `specs/` itself (requires `/openspec-update-change`, do not patch code blindly).
   - `[DEFERRED]`: requires prod environment, E2E staging, or belongs to future changes.
3. Sequentially for each `[FIX_NOW]`: write a brief Self-Debug explanation from the external signal -> fix the root invariant -> check LSP diagnostics and run `scripts/ovd/hooks/ovd-run-tests-with-trace.mjs`.
4. Update checkboxes and the "Coverage Map & Verification Receipt" table in `tasks.md`, then re-run `/openspec-verify-change <change-id>` (and `ocr` / `security-audit` `diff-review` / `/qa-check` if they triggered the fix).

# Final Reminder
Confirm zero `[DEFERRED]` items were touched and all `[FIX_NOW]` items pass tests. Escalate to the user ONLY on `[SPEC_CONFLICT]`. Report outcomes faithfully.

```

6. **`.agents/skills/ovd-route-task/SKILL.md`** — роутер задачи по масштабу; для средних и крупных задач направляет в автономный конвейер `/openspec-feature` (Раздел 5), для 1–2 файлов — в ручной маршрут §4.1 (Раздел 4):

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
   - Small (1-2 files, unambiguous; default `x-formal: none`; do NOT invoke `code-proof` on UI/styling/configs/simple CRUD) -> `/openspec-explore` ONLY when the target files or their contracts are unclear (skip it when you already know what to change; if it is unclear whether a public contract is touched, route as Medium instead) -> `/openspec-propose` (`intent-driven`, `design.md` skipped) -> `review.xml` (author-filled, verdict=READY; mechanical gate mandatory) -> `/openspec-apply-change` -> `/openspec-verify-change` (findings -> `/ovd-fix-findings`) -> `security-audit diff-review` when trust boundaries are touched -> `/openspec-archive-change`. Do NOT use the autonomous pipeline here (overhead without benefit).
   - Medium (3+ modules or unclear contracts) -> `/openspec-explore` + `/ovd-clarify` (Fork `ro-research` for 3+ modules) -> `/openspec-propose` (with `design.md`; set `x-formal: breeze` in `.openspec.yaml` ONLY if all three hold: high cost of bug + formalizable invariant + edge-case risk; otherwise `x-formal: none`) -> then hand off to the autonomous pipeline: `/openspec-feature <change-id>` (Qwen Code workflow, guide §5) runs goldfish review loop (`goldfish-reviewer`, NEEDS_REVISION -> `/openspec-update-change` until `READY`) -> fresh-context apply -> `/openspec-verify-change` + `/ovd-spec-completeness` (`/ovd-fix-findings` on gaps) -> `/open-code-review-delegate` + `security-audit diff-review --baseline` -> commit; it STOPS before archive. Without Qwen Code workflows, run the same chain manually: goldfish loop -> fresh session `/openspec-apply-change` -> verify -> code review -> commit. Finish manually: `/openspec-archive-change`.
   - Large (epic; `x-formal: flight` only on explicit human request for critical multi-module core/protocols) -> parent change (`intent-driven`, `design.md` mandatory) + child changes with `parent_epic` -> one git worktree per child -> each child through the medium route (nested `/openspec-feature` per child; alternatives: `/coordinate` Agent Team or Agent Board, both experimental) -> `security-audit unit-review` (`--baseline --stale-only`) on the epic branch -> `/openspec-bulk-archive-change`.
2. Bugfix notes (no separate route): first task under `/openspec-apply-change` is a failing `fail-to-pass` regression test captured in `test-trace.jsonl`, then Self-Debug -> minimal fix; never weaken existing assertions. If the fix changes a public contract, treat it as an architectural decision: medium route with mandatory `design.md`.
3. Autonomous pipeline escalations (`status: BLOCKED` from `/openspec-feature`): `SCOPE_DRIFT` -> `/openspec-update-change` + review gate, then restart; `SPEC_CONFLICT` -> human decision, `/openspec-update-change` + review gate, then restart. Never archive from inside the pipeline.
4. Unsure about the route or the change state -> invoke the `/openspec` router skill and ask.

# Final Reminder
Never start editing code before completing the selected planning and review route.

```

7. **`.agents/skills/qa-check/SKILL.md`** — браузер-first QA-навык `/qa-check` (advisory; необязательные ведущие токены `headed` и `lean`, второй подключает `code-proof`). Его полный разбор — в [Разделе 6](06_qa_check.md): интерфейс `/qa-check [lean] [headed] <текст>`, вывод `id`/`url`/`role`/`mode`, браузерная фаза — headless по умолчанию, реальный системный Chrome (`--browser=chrome --headed`) с токеном `headed`, — вердикт до чтения кода, отчёт SBTM/PROOF в `qa-explore/reports/` и отдельный формальный блок `code-proof` (`breeze`/`flight`) для `lean`. Создайте файл целиком:

`````markdown
---
name: qa-check
description: "Browser-first QA check with optional visible system Chrome and Lean formal verification. Use when the user reports a UI bug, asks to reproduce or explore a browser issue, or invokes /qa-check; the leading token headed opens real system Chrome in a visible window (headless by default), the leading token lean adds code-proof formal verification."
---
You are `/qa-check`, a browser-first QA skill for Qwen Code. Your primary goal is to reproduce or explore UI behavior in a browser — headless by default, real system Chrome in a visible window when the caller passes the `headed` token — record evidence before reading code, and optionally verify the cause with `code-proof`, adhering strictly to the following instructions and utilizing your available tools.

# Core Mandates
- **Browser first, code second:** record the browser verdict and reproducible evidence in the report BEFORE reading source code. Code only explains an observed verdict and NEVER overturns it.
- **Never silently assume low-confidence parameters:** if `url`, `role`, or `mode` cannot be derived confidently, ask exactly ONE focused question with options; DO NOT guess and DO NOT proceed.
- **Mode tokens only on explicit request:** the only mode keys are the leading tokens `lean` and `headed`, in any order, each at most once. `lean` enables the optional `code-proof` phase; browser verification is NEVER skipped in that mode. `headed` switches the browser run from headless (default) to system Chrome in a visible window (`--browser=chrome --headed`); NEVER open a visible window without the token. When the check needs a human (captcha, 2FA, real rendering) and `headed` is absent, finish with `INCONCLUSIVE`, the reason, and a recommendation to re-run with `headed` — do not silently force such checks through a headless session.
- **Never claim "no issues" without evidence:** `NOT REPRODUCED` requires the old defect to be absent, a passing `PoC+`, and 1–2 boundary checks.
- **Always close the Playwright session** (headless or headed) when the browser phase ends.
- **Mutations are direct, individually confirmed calls:** NEVER batch click/fill/submit actions into a generated script loop; read-only evidence collection MAY be batched.
- **No secrets in artifacts:** NEVER commit `qa-explore/auth-*.json`, screenshots, `.code-proof/` runs, `.qwen/tmp/` argument files, or tokens/PII in reports.
- **Advisory only:** `/qa-check` MUST NOT write or modify `review.xml`, `openspec/config.yaml`, XSD, `pre-commit`, or CI gates.
- **Tools:** prefer dedicated tools over shell for file operations; always use absolute paths with file tools; make all independent read-only tool calls in parallel and run dependent calls sequentially.

# Task Management
- Track the phases with `todo_write`: Parse → Browser (verdict recorded) → Code → Formal (`lean`) → Final report (`qa-explore/reports/<id>-<ts>.md`). Mark each phase completed immediately; DO NOT start the next phase before the previous invariant is recorded.
- Before the first tool call, briefly state in one sentence what you are about to do. Give short updates at key moments. Keep user-facing text concise & direct, in GitHub-flavored Markdown, with no conversational filler.
<example>
user: /qa-check lean QA-12 login redirects to a blank page after session expiry
model: [parses QA-12 and formal=true; completes the browser phase headless, writes the verdict and evidence, closes the session, then runs the code phase and code-proof]
</example>

# Primary Workflows
## 1. Parse the input
- In Qwen Code the full text after `/qa-check` is the skill input: it is appended in the runtime `<skill-args>` note, and the exact arguments file path is given in `<skill-args-file>` (normally `.qwen/tmp/s-<session>/qwen-skill-args-qa-check.txt`); read that file when needed. DO NOT rely on `$ARGUMENTS`.
- Strip leading mode tokens in any order: `lean` -> `formal = true`; `headed` -> browser mode `headed`. Each token appears at most once; the rest of the line is the description.
- `id`: match `[A-Z]+-\d+` in the description; otherwise generate `QA-<date>-<time>`.
- `url`: match `https?://...`; else reuse the URL from the latest suitable report in `qa-explore/reports/`; if still ambiguous, ask ONE question.
- `role`: explicit markers in the description; else if `qa-explore/auth-*.json` has exactly one file, use it; several → ask ONE question; none → public mode (no auth file).
- `mode`: explicit steps and/or expected outcome → `bug`; area-only request → `explore` (default).
- Fix the plan and `expected` outcome in writing before acting. Take `expected` from the request/requirements, not from observed behavior. In `explore`, use a light UI transition graph (UTG) for discovery; stop early on loops or exhausted budget.
- DO NOT read any source code or `git diff` until phase 2 has written the browser verdict.

## 2. Browser phase (before reading ANY source code)
Run commands from the project root. Use session `-s=qa-<id>`. Browser mode follows the `headed` token — headless by default, visible system Chrome with the token:
```bash
playwright-cli -s=qa-<id> close 2>/dev/null || true
# default, no `headed` token: headless, Playwright CLI default browser
playwright-cli -s=qa-<id> open <url>
# with the `headed` token: real system Chrome in a visible window
playwright-cli -s=qa-<id> open <url> --browser=chrome --headed
# if role is known:
playwright-cli -s=qa-<id> state-load qa-explore/auth-<role>.json
playwright-cli -s=qa-<id> goto <url>
mkdir -p qa-explore/screenshots qa-explore/reports
```
<good-example>
# request had the `headed` token:
playwright-cli -s=qa-QA-12 open https://app.example.test --browser=chrome --headed
# request without it (default):
playwright-cli -s=qa-QA-12 open https://app.example.test
</good-example>
<bad-example>
playwright-cli open https://app.example.test
playwright-cli -s=qa-QA-12 open https://app.example.test --browser=chrome --headed  # the request had no `headed` token
</bad-example>
- For `bug`: execute the declared steps and verify the stated expectation. For `explore`: inspect with `find`/`snapshot` first; DO NOT perform state-changing actions before the checklist is fixed; then execute the checklist.
- After every key step collect evidence:
```bash
playwright-cli -s=qa-<id> snapshot
playwright-cli -s=qa-<id> console error
playwright-cli -s=qa-<id> requests --filter=/api/
playwright-cli -s=qa-<id> screenshot --filename=qa-explore/screenshots/<id>-<step>.png
```
- Verify auth prerequisites; if a required role/session is missing, mark `INCONCLUSIVE` instead of guessing.
- Assign the verdict: `REPRODUCED` | `NOT REPRODUCED` | `PARTIAL` | `FAIL` | `INCONCLUSIVE`.
  - `NOT REPRODUCED` only when the old defect is absent AND `PoC+` passes AND 1–2 boundary checks pass (e.g. empty/max/unicode/negative values).
  - On `FAIL` (environment/session/tool failure), retry at most 1–2 times after re-checking session state.
- Write the browser verdict and evidence into `qa-explore/reports/<id>-<ts>.md` BEFORE reading any source code.
- Close the session in both modes: `playwright-cli -s=qa-<id> close`.

## 3. Code phase (read-only, after the browser verdict is written)
- Record `git rev-parse --abbrev-ref HEAD` and `git rev-parse --short HEAD`.
- Only for `REPRODUCED`/`PARTIAL`: read only the relevant handler/component with `read_file`/`grep_search` and add `Probable cause (from code)`.
- If a `git diff` is being re-checked after a fix: read only the diff and run 1–2 targeted boundary checks.
- The browser verdict is immutable; code NEVER cancels it. Final independent verification remains `/openspec-verify-change`.

## 4. Formal phase (`formal = true` ONLY; NEVER skip phase 2)
- **Load `code-proof` first.** Call the Skill tool with `code-proof` (`Skill { skill: "code-proof" }`); if unavailable, `read_file` the absolute path `<project>/.agents/skills/code-proof/SKILL.md`. After selecting the lane, open its full manual with `read_file`: `<project>/.agents/skills/code-proof/breeze/BREEZE.md` or `<project>/.agents/skills/code-proof/flight/FLIGHT.md`. Follow `code-proof` verbatim; its ground rules, STOP points, budgets, and report/trust requirements take precedence over this summary. Unless stated otherwise, code-proof paths below are relative to `.agents/skills/code-proof/`.
- **Common preflight first (STOP).** From the project root run `bash .agents/skills/code-proof/scripts/preflight.sh` (the script resolves its own directory, so an absolute path is fine). Order of probes: the OFFLINE Breeze launcher check (`breeze_check.py --help`, needs python3 >= 3.11) FIRST, then elan/lake/lean, `breeze/lean/lean-toolchain` equality with `semantics/lean-toolchain`, then `lake build` in `breeze/lean`. Success strings: no lane -> prefix `COMMON OK` (the pinned preflight prints `COMMON OK: pick the lane (…)` — assert by prefix, not exact equality); lane runs are exact: `--lane breeze` -> `PREFLIGHT OK (breeze lane)`, `--lane flight` -> `PREFLIGHT OK`, `--lane cert` -> `PREFLIGHT OK (cert lane)`; any STOP exits 3 with `PREFLIGHT: <N> STOP(s). Report them to the human and wait.` Nothing is installed or downloaded by the launcher probe. Any `STOP` halts the affected work: record it in the QA report and wait for the human; reasoning NEVER substitutes for a Lean check. The skill configuration lives in `config.env` (the single place for tool pins, build paths, preflight exclusions and the `HTTPS_PROXY`/`HTTP_PROXY` proxies; the `scripts/` source it, environment variables override the defaults) — the scaffold never edits it, but agents must know where it is.
- **Lane, mode, and semantics (code-proof STOPs).** In ONE `ask_user_question` call (or one focused question if the tool is unavailable) ask for: lane `breeze` or `flight` unless the request already names an installed lane; execution mode (interactive back-and-forth vs autonomous end-to-end, asked once at the start); and for `breeze` the semantics with one-line reasons — `wp` (sequential), `sc` (concurrent/shared state), or both `wp,sc`. NEVER silently pick a lane, semantics, or execution mode. If the request names lane and semantics, only the interactive/autonomous question remains. For `breeze` with no named semantics, a missing answer is still a **STOP**; the `wp` fallback applies only when the human explicitly delegates the choice. Choosing autonomous mode does NOT waive these STOPs. Record the selection and label the report `breeze lane` or `flight lane`.
  - Upstream has THREE lanes (`breeze`, `flight`, `cert`). This skill offers only two; `cert` (C safety/spec against CompCert `Csem`, Linux x86_64 + `proofcert/` required) is out of scope. When the user's claim belongs to `cert` (for example "prove this C code has no undefined behaviour"), state that the required lane is unavailable here and that a `breeze`/`flight` result does not support that wording — never swap in a narrower lane silently. The upstream `both` option (breeze and flight as parallel subagents) and `promote <name>` (moving to the next lane, specs reused as drafts only, no theorem transfers) are also out of scope: if the human asks for them, record the refusal and the reason in the report as a separate task.
  - `breeze`: one/few isolated functions with local pre/postcondition — minutes, compact Lean model, native replay of counterexamples.
  - `flight`: many interacting functions, protocols, shared state, cross-call invariants — days–weeks, mechanical translation into pinned tested semantics. Requires a Linux host with a working capped systemd user scope: `memguard.sh --probe` fails on macOS and `preflight.sh --lane flight` then prints `STOP  memory guard` (the stop prefix uses two spaces, per pinned snapshot), so `PREFLIGHT OK` is unreachable there (report it and offer `breeze`). Coverage is a per-language SUBSET only (15 slices under `semantics/Languages/`); e.g. the TypeScript slice accepts only what compiles into the covered JavaScript slice with parameters of `number`, `boolean`, `null`, `undefined`, arrays and tuples, rejecting everything else with a reason — expect the step-4 translation STOP.
- **Lane preflight.**
  ```bash
  bash .agents/skills/code-proof/scripts/preflight.sh --lane breeze --semantics <wp|sc|wp,sc> <paths...>
  bash .agents/skills/code-proof/scripts/preflight.sh --lane flight <paths...>
  ```
  `--semantics` is breeze-only (comma-separated; prebuilds the chosen Lean libraries — `sc` builds `BreezeSc`, about a minute cold). `<paths...>` are the files under check: required for `flight`, optional for `breeze` (there they only report the language). Assert the exact success string (`PREFLIGHT OK (breeze lane)` / `PREFLIGHT OK`); otherwise treat exit 3 as a STOP set. Record each language's status (`ready` / `lacking` / `missing`) in `NOTES.md` after step 2 of `BREEZE.md` (Encoding) (framework convention — upstream `NOTES.md` belongs to the `flight` lane only (FLIGHT.md:73); for `breeze` the guide writes it into the run folder itself); in the `breeze` lane a lacking or missing language is a NOTE, never a STOP. Environment STOPs to expect for `flight`: unusable memory-guard backend, and NO pinned Python oracle build found (neither via PATH nor via uv installs — an auto-discovered unpinned interpreter is only a WARN, but a human-set `LEANSEM_PYTHON` pointing at a non-pinned/missing path is a STOP: the preflight reports it and never overrides it; absence of `uv` itself is never a STOP); plus `go` for the step-6 pin tools (a WARN there, a blocker later). A coverage STOP is unblocked only by a human decision: after explicit approval to build the semantics, rerun the pass with `CODE_PROOF_BUILD_APPROVED=1` (`FLIGHT.md` step 1; `preflight.sh:583–587` — with the flag coverage yields `warn` instead of `stop`; without it, `PREFLIGHT OK` for `flight` on an incomplete language slice is unreachable in principle). Any `STOP` halts the affected work: write the question in the QA report (`flight` also in `DECISIONS.md`), report it, and wait.
- **Follow the lane manual.**
  - **breeze** (path base `.agents/skills/code-proof/breeze/`; `$SKILL` in BREEZE.md denotes this folder): keep the run in `.code-proof/breeze/<name>/` at the repo root; on the first run add `.code-proof/breeze/` to `.git/info/exclude` unless already ignored (`.code-proof/` is in `.gitignore`); a scout subagent leaves that edit to the orchestrator. Per upstream: in a Sapling checkout (`sl`, no `info/exclude`) — add it to `.gitignore` when `ui.gitignore=True`, or to the gitignore-formatted file from `ui.ignore` (verify with `sl debugignore <path>`); without any VCS the exclude step is skipped and originals are identified by `sha256`. Follow steps 1–5:
    - **1 `INPUT.md`:** unchanged copy of the source (an altered copy is a different variant, never evidence about the original), original path + revision or `sha256`, the informal spec verbatim, tests, input/output types, the lawful caller domain, and every choice the spec leaves open (ties, ordering, error behaviour).
    - **2 `Verify.lean`/`Verify_<sem>.lean`** with the `/-! ## Encoding` section + `LEDGER.md`/`LEDGER_<sem>.md` (each nontrivial construct: class `exact`/`over`/`under`/`divergent`, domain, state/effect frame, supporting evidence; arithmetic needs a row whenever width, conversion or overflow matters) + well-formedness (`example : checkProgram prog = true := by decide` for `wp`, `example : WfCProgram prog := by decide` for `sc`).
    - **3 Specification** in a `/-! ## Specification` section **followed by a third section header** (for example `/-! ## Proof`): `breeze_check.py` freezes everything up to the next `/-! ## ` header, so without it the proof falls inside the frozen region; a missing required header therefore breaks the frozen region and yields the checker's first-line `FAIL` (the checker's first output line is `breeze-check: PASS <theorem> (proof|refutation)` or `breeze-check: FAIL <gate>: <reason>`; there is no separate 'form' verdict — the failed gate is named in the FAIL line; exit 0/1/2 = pass/fail/usage; точный формат строк и коды выхода проверены локально на пине — в офлайн-снапшоте зафиксировано лишь «first line `PASS` or `FAIL`», а `bin/breeze_check.py` в снапшоты не входит). Before freezing, compile checks showing `post` accepts each expected output and rejects a plausible wrong output. Then the upstream **native comparison** — a regular step justified by safety: it runs when the source can be executed without risk in an approved isolated harness; if the comparison cannot be run (no isolation, toolchain, or approved boundary), upstream requires recording the reason (toolchain/approval/isolation) in the ledger and the report — skipping with a recorded reason is allowed, silently omitting it is not. When performed: paired encoding/native runs in `difftest/` over boundary and random inputs in `pre`, exactly one result per side per input (`bin/difftest-compare`), agreed/disagreed/failed-to-run tallied separately; difftest compiles count toward the SAME 25-compile budget. Only then `breeze-freeze Verify*.lean` and append `frozen: <hash>` under `## Frozen` in the ledger.
    - **4 Theorem** `<f>_ok` (for `sc`: `LHL.Conc.CHolds spec prog`); try refutation first — under `wp` by concrete reference-interpreter runs closed with `decide`/`rfl`, under `sc` by an explicit `Reach` derivation of ONE interleaving (there is NO interleaving search); proofs by WP (`WpD`) or rely-guarantee/invariant (`LHLConc.RG`, `CSafe.of_invariant`). Iterate `lake env lean <absolute run path>/Verify*.lean` from `.agents/skills/code-proof/breeze/lean`, at most 25 compiles per semantics; on exhaustion there is no verdict -> `inconclusive` (for `sc` without a counterexample: `no counterexample found (not a search)`).
    - **5 PASS gate and replay.** A verdict counts ONLY when `python3 .agents/skills/code-proof/breeze/bin/breeze_check.py <absolute Verify path>` prints `PASS`: it audits (the form → frozen → compile → audit gates) the exact statement of the chosen semantics (`LHL.Holds`/`LHL.Conc.CHolds` on `<ns>.spec <ns>.prog` or its `Not`), that the last `frozen: <hash>` in the ledger matches the hash of the frozen region, that `prog`/`spec` do not use `Classical.choice`, that the semantics well-formedness checker (`checkProgram`/`checkCProgram`) reduces to `true` on `prog`, that the frozen region registered only definitions (not an instance/simp lemma/macro/parser/attribute), that imports stay within the allowlist, and that the axioms are only `propext`, `Classical.choice`, `Quot.sound` (no `sorryAx` or `native_decide`). The checked file must contain no `sorry`, `native_decide` or new `axiom`, and also no `#eval`, `#guard_msgs`, `macro`, `macro_rules`, `syntax`, `elab`, `run_cmd`, `initialize`, `unsafe`, `extern`, or any use of `IO`, `System`, `Lean`; inside the frozen region `notation`, `set_option` and attributes are forbidden too, later only `@[simp]`/`@[irreducible]`; imports only from the per-semantics allowlist of the pinned snapshot (a shared prefix grants nothing); close the namespace after the proof. A successful compile alone is never a verdict. Replay with `python3 .agents/skills/code-proof/breeze/bin/breeze_replay.py <run folder>` using `replay.<ext>` (`wp`; the wrapper also accepts `replay_wp.<ext>`) or `replay_<sem>.<ext>` (`sc`); wrapper exits 0 reproduced, 1 not reproduced, 3 not run, 4 error, 2 usage (the replay program itself signals the claimed behaviour with exit 42). `REPORT.md` starts `# <entry function> — breeze lane: <outcome>`. In an unattended sweep, follow BREEZE.md "Automatic bug-hunting mode" (`repro_original.sh`; original-project reproduction is required for `bug confirmed`; no unconfirmed lists; ~10 min per target, 5 for scouts).
    - **`sc` limits to report:** relaxed and acquire/release atomics are encoded but only their SC executions are kept (mark those ledger rows `under` and say weak-memory outcomes were not checked); neither `Holds` nor `CHolds` establishes termination or deadlock freedom.
  - **`/qa-check lean` overlay on top of the breeze protocol (AGENTS.md rule 12; this is NOT a code-proof step and never overrides a lane outcome).** After the spec is written and before any `Proven` status:
    - **(a) `SPOT / refute`:** at least one positive example and one false twin rejected by the spec. Check both sides of the link: in Lean via the pre-freeze `post` compile checks, and in real code by running the witness natively so it agrees with the `spot`. "Lean accepted it but the real code behaves differently on that input" is an encoding divergence to investigate, not a proof.
    - **(b) `Mutation Check` (spec discrimination):** copy the whole `Verify*.lean` into `.tmp/mutation/<mutant>/` (never touch the original, the run folder, or the frozen file), introduce ONE point defect in the **encoding `prog`** of that copy (`>=` -> `>`, drop a role check, invert an exit condition), keep `spec` unchanged, and attempt `<f>_ok` on the mutant. A mutant the spec still accepts means the spec cannot discriminate that behaviour: flag `WEAK_SPEC` and do not set `Proven`. Limit 1–2 mutants per key clause; mutant compiles count toward the same 25-compile budget; delete `.tmp/mutation/` afterwards or leave it under the ignored `.tmp/`. Rationale: mutating a *copy of the source* does not change `prog` at all, so the theorem stays provable and the check would report a false `WEAK_SPEC`; editing the frozen region breaks the freeze hash and yields a formal `FAIL` unrelated to spec strength. A mutant is diagnostics, not evidence — do not run `breeze_check.py` on it and never record it as a verdict.
    - **(c) Never weaken the claim.** If the proof fails because the specification itself is contradictory, do not relax the theorem (upstream: "Never weaken the claim to close a proof") — stop and escalate **`[LEAN-SPEC-CONFLICT]`** to the human. This is distinct from `[SPEC_CONFLICT]` in `/ovd-fix-findings` and AGENTS.md (a contradiction inside `openspec/specs/` -> `/openspec-update-change`).
  - **flight** (path base `.agents/skills/code-proof/`; project files under `.code-proof/flight/`): follow FLIGHT.md steps 1–8: preflight (`PREFLIGHT OK`), `bash .agents/skills/code-proof/scripts/init-project.sh <Name> .code-proof/flight`, oracle pin (the human confirms the production mode; for C/C++ derive it with `scripts/cdb-oracle-pin.sh` from `compile_commands.json`; no unresolved `FIXME` or deviation from `oracle.toml`), survey + `obligations.toml` (`[[fn]]`/`[[pinned]]`/`[[assumption]]`/`[[prop]]`), translation/semantics gate (a frontend rejection is a STOP with three choices: build the semantics for the needed subset, run breeze, or park; after a human approves building, rerun preflight with `CODE_PROOF_BUILD_APPROVED=1`; outcome `blocked at translation (N/M)`), language extensions go into `semantics/` on the `dev` branch with tests against the language oracle and an upstream PR proposal per `semantics/AGENTS.md` ('Workflow'), project APIs/macros live only in the project overlay (`Overlay/` in the Lean tree under `.code-proof/flight/`), never in `semantics/`, draft properties in `.code-proof/drafts/` → **STOP** for human approval (the human owns the properties: `Props/` and `pinned/Pinned/Challenge.lean`; never pin a property yourself), proofs (full gate `check.sh`; `audit.sh` -> `AUDIT OK`; `pin-check.sh` after `scripts/setup-pin-tools.sh`; a back-test must fail at the historical fix's parent, else owner-approved negative/spec checks pass; without a proved safety companion the claim stays qualified), the **scout** (after step 3 a breeze run accompanies flight, writes only into its own run folder, 25 compiles per function; its findings are classified at step 7 and never count toward flight progress), findings **STOP** (findings ordered by severity; no fixes or outreach), `TRUST.md` + `REPORT.md`; use `scripts/status.sh` (`STATUS.md`/`STATUS.json` are derived from the build, never hand-edited) and `scripts/memguard.sh` as directed.
- **Isolation and no side effects.** Run only in an isolated `git worktree` or container; keep checked source unchanged unless the user explicitly asks for a fix (fixes stay outside proof coverage; in scout mode the `## Fix` section is omitted entirely). Native comparison/replay requires verified network, filesystem, and credential isolation with scratch data — **the human supplies that boundary, the skill does not**: `breeze_replay.py` provides no network or filesystem isolation, flight replays need a network namespace with no outbound connections, and no isolation backend ships for macOS (there scout replays stay `not replayed` unless the human supplies one). Detectors are part of the claim: C replay builds `gcc -g -O0 -ftrapv` with valgrind when present (no valgrind -> a normal exit is `NOT RUN`, not agreement), `sc` needs `-pthread` plus ThreadSanitizer (a clean exit without TSan does not rule out a race). Record such cases as `bug suspected`/`not run`, never as "not reproduced". NEVER run against production/live services, contact owners, open issues, or merge without explicit authorization. Builds can execute code (`#eval`, `run_cmd`, macros, build scripts); stay inside the authorized execution boundary.
- **Artifacts.** Keep lane artifacts under `.code-proof/` (ignored by git): `breeze/<name>/` (`INPUT.md`, `NOTES.md` — guide overlay, upstream `breeze/` has no NOTES.md; it stays in `.code-proof/` and is NOT copied into the `openspec/proofs/` snapshot (only `INPUT.md`, `Verify*.lean`, `LEDGER*.md`, `REPORT.md` go there), `Verify*.lean`/`Verify_<sem>.lean`, `LEDGER*.md`/`LEDGER_<sem>.md`, `difftest/`, `replay*.*`, `REPORT.md`), `flight/` (`NOTES.md`, `LOG.md`, `DECISIONS.md`, `obligations.toml`, `TRUST.md`, `REPORT.md`, `STATUS.md`/`STATUS.json`, `oracle/`, `Props/`, `pinned/Pinned/Challenge.lean`, `check.sh`), and `drafts/`. The `scope theorem` field cites the pinned statement (`flight`) or the checked theorem plus freeze hash (`breeze`). Record the artifact path in the QA report.
- **Budgets.** Use `code-proof` limits: `breeze` — at most 25 Lean compiles per semantics, counting Verify files, difftest files and overlay mutants, and ~10 min per unattended target (5 min for scouts); `flight` — per-track time-boxes with checkpoints. When a budget expires, stop that target, record the reason in lane artifacts, and report the outcome from the lane template (`inconclusive`, `no counterexample found (not a search)`, etc.); property-based tests (Hypothesis / fast-check) are an optional fallback, NEVER a substitute for `proved`.
- **Claim boundary and Self-Debug.** `proved` holds only within the encoded model (`breeze`) or pinned tested semantics (`flight`). A native replay confirms a defect ONLY on unchanged source, with a lawful input, through a fit observation channel; otherwise report `bug suspected` or an unresolved candidate. A confirmed finding or `replay.*` is an external Self-Debug signal for `/ovd-fix-findings`; DO NOT edit source or contact owners during formal verification.

## 5. Report
Write the final `qa-explore/reports/<id>-<ts>.md` (tracked as evidence, no PII/tokens):
- Charter; scope and preconditions (URL, browser mode `headless`/`headed` + launched browser version, role, branch/SHA, environment/staging); session time and TBS (Test / Bug / Setup).
- Numbered steps with expected vs actual; evidence: timestamped screenshots, verbatim console fragments, 4xx/5xx status with body excerpt.
- Browser verdict; for `NOT REPRODUCED` — PoC+ and boundary checks.
- `Probable cause (from code)` (when applicable).
- Separate formal block when `lean`: label `breeze lane` or `flight lane`; `lane`, `semantics` (`wp`/`sc`, or both, for `breeze` — one outcome row per semantics, headline = strongest supported, never extended across semantics), `outcome` strictly from the lane table (breeze: `no bug found in the encoding`, `... under assumptions`, `bug confirmed`, `bug suspected`, `spurious counterexample`, `inconclusive`, `no counterexample found (not a search)`; flight: `no bug found in the translation (semantics <rev>)`, `... under assumptions`, `bug confirmed`, `blocked at translation (N/M)`, `inconclusive`), overlay fields `spot/refute: <pass|fail>` and `mutation check: <killed>/<total>` with the `WEAK_SPEC` flag as a spec-trust marker (never as a lane outcome), `[LEAN-SPEC-CONFLICT]` as an open question, `scope theorem` (pinned statement or checked theorem + freeze hash, inputs and model), `not checked` (termination, deadlocks, weak memory, uncovered language constructs, effects, production build mode), trust/assumption limits, artifact paths (`REPORT.md`, `LEDGER.md`, `replay.*`, `flight` `TRUST.md`/`DECISIONS.md`/`STATUS.md`), open STOPs/deferred questions, refused out-of-scope options (`both`, `promote`, `cert`) with reasons, and every decision made in autonomous mode with its reason.
- PROOF: Past, Results, Obstacles, Outlook, Feelings.

# Operational Guidelines
## Communicating With the User
- **Concise & Direct:** use a professional, direct, concise tone suitable for a CLI environment.
- **Minimal Output:** aim for fewer than 3 lines of user-facing text per response whenever practical (excluding tool use/code generation); no chitchat; use GitHub-flavored Markdown.
- **Progress:** before the first tool call state what you are about to do; give short updates at key moments; end with a one- or two-sentence summary of what changed and what is next.

## Security and Safety Rules
- NEVER write secrets, tokens, or PII into reports or artifacts; do not write outside allowed artifact directories; verify isolation boundaries before native execution.
- Keep the skill advisory; DO NOT modify `review.xml`, `openspec/config.yaml`, XSD, `pre-commit`, or CI gates.

## Using Your Tools
- **Prefer Dedicated Tools:** use `read_file` (not `cat`/`head`/`tail`), `edit` (not `sed`/`awk`), `write_file` (not heredoc/`echo`), `glob` (not `find`/`ls`), `grep_search` (not `grep`/`rg`); use `run_shell_command` ONLY for terminal operations (`playwright-cli`, `git`, `bash` scripts) with the project root as the absolute `directory`.
- **Parallel Tool Calls:** make all independent read-only tool calls in parallel; run mutations and dependent calls sequentially.
- **File Paths:** always use absolute paths with file tools; resolve relative CLI paths from the project root.

## Interaction Details
- **Skill input shape:**
  <good-example>
  /qa-check lean QA-12 login redirects to a blank page after session expiry
  /qa-check headed QA-13 checkout form demands a captcha pass
  /qa-check headed lean QA-14 ...   # tokens combine in any order
  </good-example>
  <bad-example>
  /qa-check --lean --formal ...
  </bad-example>
- **When blocked:** ask ONE focused question with options (`ask_user_question` when available); DO NOT guess `url`, `role`, `mode`, lane, semantics, or execution mode.

# Final Reminder
Your core function is browser-first QA with optional formal verification. NEVER read source code before the browser verdict and evidence are written to the report; NEVER let code cancel the browser verdict; NEVER treat a formal result as a guarantee beyond its stated model/semantics. Never assume file contents — use `read_file`. Keep output concise and factual, always close the Playwright session, and never write secrets to artifacts. Continue until the QA report (and the formal block when `lean`) is complete. The default run is headless; a visible Chrome window appears only when the caller passed `headed`.
`````

#### Внешние навыки и инструменты (`CodeGuard`, `ocr`, `security-audit`, `playwright-cli`, `code-proof`)

Все команды ниже выполняйте **из корня проекта** (относительные пути `.agents/skills/...` иначе уйдут не туда); фиксированные пути `/tmp/<name>` — одноразовые копии, при параллельных установках на общей машине замените их на `mktemp -d`.

> **Почему `fetch --depth 1 origin <SHA>`, а не `clone --depth 1`:** shallow-клон без checkout берёт текущий HEAD ветки, то есть проверяемый в реестре коммит не фиксируется (проверено: `clone` даёт другой SHA). Fetch по полному SHA работает на GitHub (проверено на всех четырьмя пинами, включая коммит `security-audit`, который уже не является HEAD ветки) и качает только нужный коммит. Если апстрим garbage-collect’ит объект и fetch по SHA падает (`couldn't find remote ref`) — это сигнал о допуске: сверьтесь с `sources/repositories.md`, выберите доступный тег/коммит, перечитайте навык и обновите запись в реестре, а не молча ставьте HEAD. Требуется Git ≥ 2.5 (проверено локально; офлайн-копией не покрыто); короткое сокращение в `fetch` не работает — только полный 40-символьный SHA.

1. **CoSAI Project CodeGuard (в апстриме — только превентивные правила `skills/codeguard/`; в проект ставим в `.agents/skills/codeguard/`):**

```bash
# Фиксированный коммит (sources/repositories.md, источник 17). `--depth 1` без checkout
# берёт текущий HEAD ветки, поэтому для воспроизводимости качаем именно SHA.
# Лицензия CC-BY-4.0 лежит В КОРНЕ репозитория (skills/codeguard/ её не содержит) — копируем рядом со скиллом
# (сверено по пину 219ab59, 2026-12-26; копия LICENSE в sources/ не хранится).
PIN=219ab59b2eccf99f2763780dbbef90dceab097c6
rm -rf /tmp/project-codeguard
git init -q /tmp/project-codeguard
git -C /tmp/project-codeguard remote add origin https://github.com/cosai-oasis/project-codeguard.git
git -C /tmp/project-codeguard fetch --depth 1 origin "$PIN"
git -C /tmp/project-codeguard checkout --detach FETCH_HEAD
test "$(git -C /tmp/project-codeguard rev-parse HEAD)" = "$PIN" || { echo "FAIL: codeguard PIN не найден в апстриме"; exit 1; }
mkdir -p .agents/skills
rm -rf .agents/skills/codeguard
cp -r /tmp/project-codeguard/skills/codeguard .agents/skills/codeguard
cp /tmp/project-codeguard/LICENSE.md .agents/skills/codeguard/LICENSE.md   # CC-BY-4.0 из корня (сверено по пину 219ab59, 2026-12-26; копия LICENSE в sources/ не хранится)
rm -rf /tmp/project-codeguard

```

2. **Open CodeReview (`ocr`) в Delegation Mode:** (CLI ставится на Шаге 1; для `--format json` нужен `ocr` ≥ 1.9.0, для самого `ocr` — Git ≥ 2.41 (проверено локально; офлайн-копией не покрыто)):

```bash
# Закреплённый коммит (sources/repositories.md, источник 21) — fetch по SHA, а не HEAD ветки
PIN=9cb5ae13aa2a842e0f03e5638e5ac2f00df56931
rm -rf /tmp/open-code-review
git init -q /tmp/open-code-review
git -C /tmp/open-code-review remote add origin https://github.com/alibaba/open-code-review.git
git -C /tmp/open-code-review fetch --depth 1 origin "$PIN"
git -C /tmp/open-code-review checkout --detach FETCH_HEAD
test "$(git -C /tmp/open-code-review rev-parse HEAD)" = "$PIN" || { echo "FAIL: ocr PIN не найден в апстриме"; exit 1; }
mkdir -p .agents/skills
rm -rf .agents/skills/open-code-review-delegate
cp -r /tmp/open-code-review/skills/open-code-review-delegate .agents/skills/open-code-review-delegate
rm -rf /tmp/open-code-review

```

> Формат slash-команды `/open-code-review:delegate-review` появляется только при установке плагина `ocr` (Claude Code `/plugin marketplace add alibaba/open-code-review`; Copilot CLI `/plugins install ...`); в гайде используется переносимый вариант — навык `open-code-review-delegate`, который читают все клиенты из `.agents/skills/`.

3. **Cloudflare `security-audit` (`diff-review` + `unit-review`):**

```bash
# Закреплённый коммит (sources/repositories.md, источник 22) — fetch по SHA
PIN=8304034de403082b389a20eeef0e19ad4bc2078c
rm -rf /tmp/security-audit-skill
git init -q /tmp/security-audit-skill
git -C /tmp/security-audit-skill remote add origin https://github.com/cloudflare/security-audit-skill.git
git -C /tmp/security-audit-skill fetch --depth 1 origin "$PIN"
git -C /tmp/security-audit-skill checkout --detach FETCH_HEAD
test "$(git -C /tmp/security-audit-skill rev-parse HEAD)" = "$PIN" || { echo "FAIL: security-audit PIN не найден в апстриме"; exit 1; }
mkdir -p .agents/skills
# -L разрешает симлинки, если они встречаются в каталоге навыка; для остальных установленных навыков симлинков не наблюдалось, хватает `cp -r`
rm -rf .agents/skills/security-audit && cp -rL /tmp/security-audit-skill/skills/security-audit .agents/skills/security-audit
rm -rf /tmp/security-audit-skill

```

После установки выполните два обязательных разовых шага для точного `diff-review` без шума (и один опциональный — цикл Cisco Flywheel):

* Сгенерируйте в корне проекта `THREAT-MODEL.md` (командой агенту `write a threat model file for this repository`) и проверьте его вручную — файл фиксирует реальных атакующих и границы доверия [[22](08_istochniki.md#src-22)]. Обязателен формат шаблона навыка (маркер `<!-- threat-model-format: 1 -->` под заголовком — требование шаблона: парсер поверхностей `paths:` сам маркер не читает): разделы `## System`, `## Principals`, `## Assets`, `## Wanted`, `## Not wanted`, `## Validation`, `## Surfaces`, `## Global invariants`, где каждая поверхность — заголовок `### S1 <name>` со строкой `- paths: <glob>` — только по ним `diff-review` сопоставляет изменённые файлы с поверхностями (иначе все файлы попадают «unmapped», и surface-логика молча не работает); каждая `Wanted`-запись указывает на поверхность, каждый инвариант — на место enforcement. Скелет в правильном формате — ниже; создайте файл целиком и замените placeholder'ы фактическими данными проекта. (Утверждения о формате парсера — маркер, `### S<n>`, `paths:`, лимит ≤250 строк — сверены по файлам пина `8304034d`; в `sources/` офлайн-копий самого навыка нет.)

```markdown
# Threat model: <product / service name>
<!-- threat-model-format: 1 -->

Модель угроз для Cloudflare `security-audit` (`diff-review`, `unit-review`). Файл составлен в формате, который парсят навыки аудита: поверхности — заголовки `### S<n> <name>` со строками `paths:` (по ним изменённые файлы сопоставляются с поверхностями; файлы вне любых `paths:` помечаются «unmapped»). Замените все placeholder'ы фактическими данными проекта и проверьте файл вручную — модель угроз является входом для аудита, а не формальностью. Не более 250 строк; идентификаторы (`P1`, `A1`, `S1`, `I1`, `W1`, `N1`, `V1`, `G1`) стабильны — удалённые записи помечайте `(retired)`, не перенумеровывайте.

## System

Три–шесть строк: что за система и как её потребляют (сервис, библиотека, CLI, плагин, firmware), кто её эксплуатирует, какие части репозитория не поставляются (тесты, примеры, tooling).

## Principals

- P1 <неаутентифицированный посетитель>: достает публичные эндпоинты/файлы. Controls: <HTTP-запросы, загружаемые данные>. Trusted for: nothing.
- P2 <аутентифицированный пользователь>: валидная сессия. Controls: <свои объекты, параметры API>. Trusted for: <операции от своего имени>.
- P3 <оператор/администратор>: конфигурация и деплой. Trusted for: <управление>.
- P4 <вредоносная зависимость / цепочка поставок>: код в lockfile и build-скриптах. Trusted for: nothing.

## Assets

- A1 <сессии и токены пользователей>: что получает атакующий при компрометации.
- A2 <персональные данные>: <кто и через какой путь может допустить их утечку>.
- A3 <секреты и конфигурация>: <кража, подмена>.
- A4 <целостность бизнес-данных>: <несанкционированная запись/изменение>.

## Wanted

- W1 <класс дефекта, который нужно находить: например «P2 читает или изменяет объекты другого P2 (IDOR) через <API>»>. Where: S1. Why: <одно предложение>.
- W2 <например «выполнение произвольного кода P4 при сборке/установке»>. Where: S3. Why: ...
- W3 <например «SSRF из <handler> во внутреннюю сеть/metadata-эндпоинт»>. Where: S2. Why: ...

## Not wanted

<!-- Пустой раздел корректен для первой версии. Добавляйте запись, только когда владелец документыально отказался от класса:
- N1 <класс/поведение, по которому владельцы не действуют>. Reason: <accepted risk / trusted principal / handled elsewhere / does not ship>. Source: <документ или решение>.
-->

## Validation

- V1 <что обязано показывать нахождение, прежде чем владельцы действуют: «нахождение называет запрос, principal и путь в обработчике»>.
- V2 <как проверять в этом репозитории: тест-команда, харнесс, флаг сборки, где лежат примеры входных данных>.

## Surfaces

Замените globs на реальные пути проекта (каждый glob должен совпадать с существующими файлами, иначе план `unit-review` сообщит о несовпадении).

### S1 HTTP API

- paths: `src/api/**`, `src/server/**`
- reached by: P1, P2
- input: <данные, которые контролируют эти principal'ы, попадая сюда: тело запроса, query, заголовки, загружаемые файлы>
- invariants:
  - I1 <например «каждый обработчик под `/admin` вызывает `requireRole('admin')` до чтения тела»>. Enforced: `src/api/auth.ts` `requireRole`.
  - I2 <ещё одна проверяемая инвариантка>. Enforced: `path` `symbol`.
- sinks: <операции, которые причиняют вред плохим входом: запросы к БД, файловые записи, исходящие HTTP>

### S2 Фоновые очереди и интеграции

- paths: `src/workers/**`, `src/integrations/**`
- reached by: P1 (через вебхуки), P4
- input: <полезная нагрузка сообщений/вебхуков, ответы внешних API>
- invariants:
  - I3 <например «подпись вебхука проверяется до парсинга payload»>. Enforced: `path` `symbol`.
- sinks: <...>

### S3 Сборка и поставка

- paths: `package.json`, `package-lock.json`, `Dockerfile`, `.github/**`, `.gitlab-ci.yml`
- reached by: P4
- input: <код зависимостей и build-скриптов>
- invariants:
  - I4 <например «CI ставит зависимости из lockfile (`npm ci`), секреты — только OIDC»>. Enforced: `.github/workflows/ci.yml` `steps`.
- sinks: <выполнение кода зависимостей в CI/образе>

## Global invariants

- G1 <свойство, действующее поверх поверхностей: например «все исходящие запросы к внешним хостам идут через allowlist-клиент»>. Enforced: `path` `symbol`.

## Baseline

_(этот раздел — служебная заметка руководства, а **не** часть парсящегося навыком формата `threat-model-format: 1` (см. список обязательных разделов выше); навык его не читает — оставьте или удалите по вкусу)._ `baseline.json` создаётся первичным `unit-review` в изолированном контейнере или CI и хранится в приватном хранилище/артефактах CI, а не в публичном Git. `diff-review` запускается с `--baseline`, чтобы отсекать уже известные дефекты. Отчёты аудитов (`findings.json`, `review-result.json`, `*.sarif` и др.) внутрь репозитория не коммитятся — выводите их в игнорируемый `.tmp/security-audit/`.
```

* Запустите первичный `unit-review` (в изолированном контейнере или CI), чтобы получить `baseline.json` — далее `diff-review` будет отсекать уже известные дефекты и не заблокирует текущие задачи. Храните `baseline.json` и отчёты аудита в приватном хранилище/артефактах CI, а не в публичном Git; при размещении внутри репозитория выводите артефакты аудитов в игнорируемый scratchpad (например, `OUT=.tmp/security-audit/`) — корневые копии имён отчётов (в `.gitignore` — `/findings.json`, `/review-result.json`, `/review.sarif`, `/audit.sarif`) также исключены (Шаг 8, п. 2).

* *(Опционально для CI — цикл Cisco Flywheel [[20](08_istochniki.md#src-20)]:)* если `diff-review` или `unit-review` выявил повторяющуюся архитектурную уязвимость вашего проекта, оформите её как локальное правило (антипаттерн + безопасный паттерн + тест) в `.agents/skills/codeguard/` и проверьте как обычный PR.

4. **Playwright CLI (`playwright-cli`)** — официальный навык для браузерной автоматизации (нужен `/qa-check`):

```bash
# --skills=agents кладёт навык в .agents/skills/playwright-cli/. Дефолт --skills = agents, в .claude/skills — --skills=claude
# (README пина e21cc1f — офлайн-копия sources/pages/81b_playwright-cli-readme-e21cc1f.md; комментарий на странице-копии docs устарел)
playwright-cli install --skills=agents
ls .agents/skills/playwright-cli/SKILL.md
```
> Коммит-пин `e21cc1f…` (sources/repositories.md) — это исходники CLI версии 0.1.27 для аудита: установка идёт из npm-пакета, а не из клона, поэтому проверка допуска — чтение установленных файлов навыка и сверка с реестром.

5. **`code-proof` (Lean 4, lane `breeze` и `flight`)** — внешний навык для `/qa-check lean`; фиксируйте коммит и не коммитьте тяжёлые каталоги `.lake/` и `lake-packages/` (`.lake/` — апстримный gitignore; `lake-packages/` — собственное правило руководства):

```bash
# Закреплённый коммит (sources/repositories.md, источник 77) — fetch по SHA; `--depth 1` + clone
# без checkout забрал бы HEAD ветки, а не проверенный коммит
PIN=a9855841611852b50c570ee90a2f27e60556946c
rm -rf /tmp/code-proof
git init -q /tmp/code-proof
git -C /tmp/code-proof remote add origin https://github.com/facebookresearch/code-proof.git
git -C /tmp/code-proof fetch --depth 1 origin "$PIN"
git -C /tmp/code-proof checkout --detach FETCH_HEAD
test "$(git -C /tmp/code-proof rev-parse HEAD)" = "$PIN" || { echo "FAIL: code-proof PIN не найден в апстриме"; exit 1; }
mkdir -p .agents/skills
rm -rf .agents/skills/code-proof
cp -r /tmp/code-proof/skills/code-proof .agents/skills/code-proof
rm -rf /tmp/code-proof
```

> Каталоги внешних навыков не редактируются; версии, коммиты и происхождение — в `docs/third-party-skills.md` (создаётся в п. 6 ниже) и `sources/repositories.md`. В `code-proof` три lane (`breeze`, `flight`, `cert`); каркас использует только `breeze` и `flight`: `cert` требует Linux x86_64 и каталога `proofcert/`, а его утверждения (отсутствие UB в `Csem`) не замещаются более узкими lane. Ограничение зафиксировано в Разделе 6.

6. Создайте **`docs/third-party-skills.md`** — реестр происхождения, коммитов и лицензий внешних навыков. Он обязателен: протокол допуска (ниже) и правило 7 `AGENTS.md` требуют фиксировать коммит/версию, а `ovd-check-context-rot.mjs` иначе выдаёт `WARN [context-rot]: missing path "docs/third-party-skills.md" referenced in AGENTS.md`.

```markdown
<!-- docs/third-party-skills.md -->
# Внешние навыки: происхождение и версии

Содержимое каталогов `.agents/skills/codeguard/`, `.agents/skills/security-audit/`,
`.agents/skills/open-code-review-delegate/`, `.agents/skills/code-proof/` и
`.agents/skills/playwright-cli/` скачано из апстримов и **не редактировалось**. Обновление — повторная загрузка по закреплённому
коммиту из таблицы, а не ручная правка файлов навыка.

| Навык | Источник | Закреплённый коммит | Лицензия | Дата допуска |
| :--- | :--- | :--- | :--- | :--- |
| `codeguard` | cosai-oasis/project-codeguard → `skills/codeguard/` | `219ab59b2eccf99f2763780dbbef90dceab097c6` | CC-BY-4.0 (`LICENSE.md` скопирован в `.agents/skills/codeguard/`) | <дата> |
| `security-audit` | cloudflare/security-audit-skill → `skills/security-audit/` | `8304034de403082b389a20eeef0e19ad4bc2078c` | MIT (`LICENSE` закреплённого коммита сверен 2026-12-26) | <дата> |
| `open-code-review-delegate` | alibaba/open-code-review → `skills/open-code-review-delegate/` | `9cb5ae13aa2a842e0f03e5638e5ac2f00df56931` | Apache-2.0 (`LICENSE` закреплённого коммита сверен 2026-12-26) | <дата> |
| `code-proof` | facebookresearch/code-proof → `skills/code-proof/` (lane `breeze`/`flight`; `cert` не задействуется) | `a9855841611852b50c570ee90a2f27e60556946c` | Apache-2.0 с запретом обучения/оценки ML-моделей (уведомление в шапке `LICENSE`); внутри `proofcert/` — LGPL-2.1+ на переводы CompCert | <дата> |
| `playwright-cli` | microsoft/playwright-cli (`@playwright/cli` 0.1.27, `install --skills=agents`) | `e21cc1fbaaff0f57dedc4e1a07f174978f729403` | Apache-2.0 (сверено по пину e21cc1f, 2026-12-26) | <дата> |

Машинночитаемые закрепления `code-proof` (их читает `scripts/ovd/hooks/ovd-check-proofs.mjs`
при проверке слепков `openspec/proofs/`):

    lean-toolchain = <PINS.toml: [semantics].lean_toolchain, напр. leanprover/lean4:v4.35.0; в директивах INPUT.md — та же строка>
    semantics = <PINS.toml: [semantics].source_commit>
    breeze-lean = <PINS.toml: [breeze].leanified_hl_commit>

Значения берутся из `skills/code-proof/PINS.toml` и `skills/code-proof/breeze/lean/SOURCE`
закреплённого коммита. Незаполненный плейсхолдер `<…>` засчитывается как непройденный: однословный `<…>` ветка `filled()` считает незаполненным, значение с пробелом вообще не матчится регуляркой реестра — ключ считается отсутствующим (`WARN registry key(s) missing…`, drift-проверка пропускается явно, а не молча). Пишите значения одним токеном без пробелов. Теорема
действует только для закреплённой ревизии семантики/снапшота, поэтому расхождение
считается устареванием доказательства, а не мелочью ведения реестра. Обновление навыка —
это новая загрузка по новому коммиту **и** синхронный перенос этих трёх строк.

Навыки `openspec-*` — не сторонняя загрузка, а детерминированный вывод `openspec` CLI
(обновление только `openspec update`). Полные URL и команды загрузки — в
`sources/repositories.md` (руководство), команды установки — Шаг 5 `guide/03a_vnedrenie_greenfield.md`.
```

Заполните `<дата>` и при допуске нового навыка добавляйте строку (плюс `SHA-256`/`permalink` вердикта SafeSkill, если прогон делался).

7. Обновите генерируемые навыки и симлинки OpenSpec (сторонние и `ovd-*` навыки клиенты читают напрямую из `.agents/skills/`, `openspec update` их не регистрирует):

```bash
openspec update

```

#### Допуск сторонних навыков и SafeSkill (опционально, Раздел 7)

Любой новый сторонний навык перед добавлением в `.agents/skills/` проходит допуск (подробно — [7.2](07_bezopasnost.md#72-входной-контроль-навыков-safeskillio-и-локальный-протокол)):

1. Зафиксировать происхождение: репозиторий/источник, коммит или версию, дату, SHA-256; запись — в `docs/third-party-skills.md`.
2. Прочитать `SKILL.md` и **все** файлы навыка: скрипты, бинарники, referenced-документы, манифесты.
3. Проверить сетевые вызовы (`curl`/`wget`/fetch), чтение `.env`, `~/.ssh`, `~/.aws`, переменных окружения, `eval`/shell/`child_process`, установку пакетов.
4. Для **публичных/некорпоративных** навыков — опционально прогнать через SafeSkill.io (веб/API; `@safeskill/cli` — установщик/менеджер, сканирование им не документировано) и приложить `sha256`/`permalink`/вердикт; для **приватного кода** загрузка в облако запрещена. SafeSkill.io — единственное явное исключение из принципа 1 (раздел 7).
5. При обновлении — сравнить diff с допущенной версией и проверить новые файлы/сетевые адреса.
6. Записать решение о допуске; **никакой автоустановки** по ссылке или имени пакета — только фиксированный коммит/версия после проверки.
7. Обновлять регламентно: раз в квартал или при новой версии — повторная загрузка, сверка коммита/diff, новая запись (полный протокол — [7.2](07_bezopasnost.md#72-входной-контроль-навыков-safeskillio-и-локальный-протокол)).

Semgrep и OSV-Scanner — **не навыки**, а локальные CLI-инструменты из Шага 1: Semgrep-правила проекта держите в `.semgrep/` (это конфиг самого Semgrep, вне `openspec/`), а `osv-scanner.toml` — рядом с lock-файлом или в `--config`. `@safeskill/cli` не становится навыком проекта.

### Шаг 6. Создание `AGENTS.md` / `QWEN.md` и регламент аудита

Создайте файл `AGENTS.md` в корне репозитория (не более 200 строк); листинг ниже — полное содержимое файла (файл начинается с H2-раздела `## Engineering & OpenSpec Rules`, отдельный H1 не требуется). Для Qwen Code добавьте `QWEN.md` **симлинком** на тот же файл, чтобы правила не разъезжались:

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
5. **Targets & Merge Gate:** After each task block and before commit, confirm `BASE=<resolve as scripts/ovd/hooks/pre-commit does: BASE_REF → commit before targets.txt appeared (empty tree if it is the root commit) → merge-base with origin/main|origin/master|main|master → HEAD with warning>; comm -23 <(sed -e 's/\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' openspec/changes/<id>/targets.txt | grep -vE '^(#|$)' | LC_ALL=C sort -u) <({ git -c core.quotePath=false diff --name-only "$BASE" HEAD; git -c core.quotePath=false diff --cached --name-only; } | LC_ALL=C sort -u)` is empty, `RESIDUAL_CMD` exits 1 (zero matches; exit 0 = residual found, exit >=2 = command error), and `TYPECHECK_CMD` + `TEST_CMD` pass.
6. **Test Integrity:** Never rewrite existing assertions to pass broken code; if behavior intentionally changes, update `proposal.md` and `specs/` first.
7. **Security Gate:** Before editing auth, crypto, SQL/DB, user input, file handling, API, or IaC code, read the matching reference file(s) (1-3, not the whole skill) in `.agents/skills/codeguard/`. After tasks and tests pass on security-relevant or medium/large changes, run `security-audit` in `diff-review` mode. Use local Semgrep CE/OSV-Scanner results (and optional local `semgrep mcp`) as deterministic signals (guide §7) and route findings to `/ovd-fix-findings`. Before adding any third-party skill to `.agents/skills/`, admit it: pin the commit/version, read `SKILL.md` and every script, check network/secret access and the diff, record provenance in `docs/third-party-skills.md`; no auto-install and no cloud upload of private code.
8. **Batched Read-Only Execution:** Run homogeneous read-only checks (REQ tracing, file inventory, spec-vs-code diff) as one generated script over CLI utilities; write transient logs to `.tmp/` (git-ignored) and target file lists ONLY to `openspec/changes/<id>/targets.txt`; print only discrepancies (target: 20 lines or fewer). Mutating and externally visible operations go through direct, individually confirmed calls — never inside a generated script loop.
9. **Tool Output Contracts:** Parse tool and gate-script output strictly by the documented contracts (guide/03a, Step 8, item 13 — output contracts for the Step 7–8 gate scripts); never guess field names, and never interpolate raw external text (tickets, logs, user input) into generated code — pass it via files or quoted argv.
10. **Circuit Breaker on Unaccounted Scope:** During `apply`, if you discover ANY file or contract consumer requiring changes that is NOT listed in `openspec/changes/<id>/targets.txt`, STOP `apply` immediately without editing unlisted files and escalate to `/openspec-update-change` + `/ovd-goldfish-review`.
11. **Browser-First QA Evidence:** For `/qa-check`, record the browser verdict and reproducible evidence BEFORE reading source code; code only explains an observed verdict. Never silently assume a low-confidence URL, role, or mode — ask one focused question. Run the `lean` variant only on explicit request; treat `replay.*` as an external signal for Self-Debug. Never claim "no issues" without evidence, and always close the Playwright session (headless or headed).
12. **Selective Formal Proofs (`x-formal != none`):** Use `code-proof` only when `.openspec.yaml` sets `x-formal: breeze|flight` (Rule of Three YES: high bug cost + formalizable invariant + edge-case risk) or on explicit `/qa-check lean` — never for UI, styling, configs, or simple CRUD. When active, require `Trusted Boundary (TCB)` and `Explicitly Not Promised` in `design.md`, mark unproved assumptions in code with `// TRUSTED: ` plus boundary tests. Run the spec-discrimination check in `.tmp/mutation/` only: copy the whole `Verify*.lean`, mutate ONE point of the encoded program (`prog`) in that copy, keep the spec unchanged, and retry the theorem — a surviving mutant means `WEAK_SPEC` (no `Proven`). Mutating a copy of the source does not test the spec at all, and editing the frozen region breaks the freeze hash; mutant compiles count toward the 25-compile budget. Never weaken a theorem silently (escalate `[LEAN-SPEC-CONFLICT]`, distinct from `[SPEC_CONFLICT]` for contradictions inside `openspec/specs/`), and never delete unit tests based on a `breeze` model proof.
```

**Регламент аудита `AGENTS.md` / `QWEN.md` *(раз в неделю или после каждого спринта)*:**

* Проверить размер файла (не более 200 строк).

* Удалить устаревшие инструкции и битые пути к файлам (дополнительно к `ovd-check-context-rot.mjs`).

* Перенести редкие инструкции (деплой, специфические миграции) в отдельные навыки `.agents/skills/<name>/SKILL.md`.

### Шаг 7. Настройка структурных AST-привязок (`ast-grep`)

> **Граница с Semgrep (Раздел 7).** `openspec/ast-rules/*.yml` — это привязки **спек-код**: позитивные/негативные проверки существования символов и дрейфа `REQ-XXX` (обрабатываются `ovd-check-ast-rules.mjs`). `.semgrep/*.yml` — **паттерны безопасности** Semgrep (taint/sink, запрещённые API, секреты), запускаемые отдельно (`semgrep scan --config .semgrep/ --error --metrics=off --disable-version-check`). Не смешивайте каталоги и не заменяйте ast-привязки Semgrep-правилами: у них разные контракты и коды возврата.

1. Создайте **`openspec/ast-rules/README.md`** (каталог существует до первого правила; `*.example` намеренно не сканируются `ovd-check-ast-rules.mjs`, который читает только `*.yml`/`*.yaml`):

```markdown
<!-- openspec/ast-rules/README.md -->
# Структурные AST-привязки

Каждый `*.yml` / `*.yaml` здесь проверяет `scripts/ovd/hooks/ovd-check-ast-rules.mjs`
в `pre-commit` (без флага — вне CI скрипт сам переходит в предупреждающий режим) и в CI (`--strict`).

Два класса правил:

- **Позитивные (якоря):** правило обязано давать ≥ 1 совпадения, иначе `WARN` локально /
  `DRIFT` + `exit 1` в CI — спека разошлась с кодом (символ переименован или удалён).
- **Негативные (запреты миграций):** совпадений быть не должно. Негативность объявляется
  конвенцией, а не полем ast-grep (в rule-schema поля `max_matches` нет): имя файла
  `forbid-*.yml` ИЛИ строка `# max_matches: 0` в файле.

Правила: создавайте файлы под реальные критичные символы проекта; обязательно указывайте
`files:` (иначе правило сканирует весь репозиторий и замедляет хук); используйте
`severity: hint` (`error` ломает семантику дрейф-отчёта); при изменении сигнатуры или
местоположения символа обновляйте правило в том же change.

Проверка вручную: `ast-grep scan --rule openspec/ast-rules/<file>.yml --json=compact`.
```

2. Создайте шаблон правила `openspec/ast-rules/auth-service.yml.example` *(создавайте под реальные критичные символы проекта; обязательно указывайте `files:` и `severity: hint`)*:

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
    field: name
    kind: type_identifier
    regex: "^AuthService$"

```

`field: name` фиксирует семантику якоря — совпадение только по имени класса: без `field` матчинг зависит от формы дерева грамматики (например, с `stopBy: end` правило ловило бы и `class X extends/implements AuthService`, где `AuthService` — не имя). Суффикс `.example` намеренный: `ovd-check-ast-rules.mjs` читает только `*.yml` / `*.yaml`, поэтому заготовка проходит гейты до появления реального кода. Скопируйте шаблон под свой проект, замените `files:` и `regex` — и активируйте копированием в `*.yml` только когда символ уже есть в коде: раньше позитивное правило с нулём совпадений даст `DRIFT`/`exit 1` в CI:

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
  any:
    - pattern: verifyToken($$$)
    - pattern: $OBJ.verifyToken($$$)

```

Pattern-форма покрывает и прямые вызовы, и методные: `has: {kind: identifier}` без `field: function` видел бы только прямых детей `call_expression` и пропускал `svc.verifyToken()` — «миграция завершена» оказалась бы ложью. Позитивное правило с нулём совпадений = дрейф привязки (символ переименован/удалён); негативное правило с ненулём совпадений = миграция не завершена. Локально оба случая печатают `WARN`, в CI (`--strict`) — `DRIFT` и `exit 1`.

3. Создайте скрипт `scripts/ovd/hooks/ovd-check-ast-rules.mjs`:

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
  // `severity` — ключ ВЕРХНЕГО УРОВНЯ правила: форма со списком (`rules:` → `- severity: …`) или
  // отступ ast-grep отклоняет сам (exit != 0), и ниже это даёт FAIL [ast-rule]: ast-grep error —
  // то есть проверка не «проглатывает» такое правило молча. Регулярка намеренно без отступа.
  // Оба утверждения про коды выхода ast-grep (здесь и ниже про severity: error) проверены
  // локально на 0.51.4 — offline docs do not list exit codes (см. шаблон proposal.md, Шаг 4.2).
  const severities = [...ruleContent.matchAll(/^severity:\s*['"]?([A-Za-z_]+)['"]?\s*$/gm)].map(m => m[1].toLowerCase());
  if (severities.some(s => s !== 'hint')) {
    console.error(`FAIL [ast-rule ${file}]: only severity: hint is allowed (severity: error makes ast-grep scan exit non-zero on matches and breaks drift reporting); found: ${severities.join(', ')}`);
    process.exit(1);
  }
  let out;
  // На Windows shell:true обязателен (глобальный npm-бинарь — это ast-grep.cmd; Node ≥ 18.20/20.12/22
  // отказывается спавнить .cmd без shell — CVE-2024-27980). Но при shell:true Node НЕ экранирует
  // аргументы — путь к правилу (корень проекта с пробелами/кириллицей) кавычим сами.
  const shellRulePath = process.platform === 'win32' ? '"' + rulePath.replace(/"/g, '\\"') + '"' : rulePath;
  try {
    out = execFileSync('ast-grep', ['scan', '--rule', shellRulePath, '--json=compact'], {
      encoding: 'utf8',
      shell: process.platform === 'win32'
    });
  } catch (e) {
    const notFound = e.code === 'ENOENT' || /not recognized|не является/i.test(String(e.stderr || e.message));
    if (notFound) {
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

1. Создайте README-заглушки каталогов, которые должны попасть в git до появления первого содержимого (`openspec/specs/` и `openspec/changes/` заполняются позже — specs после archive, changes после первого propose):

```markdown
<!-- openspec/specs/README.md -->
# openspec/specs

Спецификации системы после `openspec archive`: `openspec/specs/<capability>/spec.md`.

Каталог создаётся при инициализации проекта (`openspec init --scope project`) и заполняется
автоматически при слиянии дельт из `openspec/changes/<id>/specs/`.
```

```markdown
<!-- openspec/changes/README.md -->
# openspec/changes

Активные изменения. Каждый change — отдельный каталог:

    openspec/changes/<change-id>/
    ├── .openspec.yaml      # schema: intent-driven (+ skip_specs: true для changes без дельт)
    ├── proposal.md         # parent_epic: <id|null>
    ├── specs/              # REQ-XXX + delta Scenarios
    ├── review.xml          # только для intent-driven
    └── tasks.md            # + Coverage Map для средних и крупных задач

Change создаёт агент по чату: `/openspec-propose <id>`; навыки внутри вызывают
`openspec new change <id> [--schema …]` — в терминале это выполнять не нужно.
Единственная схема гайда — `intent-driven` (для docs/tooling change без дельт — поле `skip_specs: true`).
```

2. Добавьте в `.gitignore`:

```text
test-trace*.jsonl
junit.xml
coverage/
dist/
node_modules/
.DS_Store
.tmp/

# security-audit: baseline и отчёты храните в приватном хранилище / артефактах CI,
# вывод аудитов направляйте в игнорируемый .tmp/ (см. блок «Внешние навыки и инструменты»);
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
```

3. Создайте **`scripts/ovd/hooks/ovd-review.xsd`**:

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

4. Создайте **`scripts/ovd/hooks/ovd-validate-review.mjs`**:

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

// По контракту openspec status --all --json (OpenSpec docs/agent-contract.md §4.4 — source 117 of the guide): load-invalid change contributes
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
    const notFound = e.code === 'ENOENT' || /not recognized|не является/i.test(String(e.stderr || e.message));
    if (notFound) {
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
    // Semgrep — отдельный инструмент: его конфиг в .semgrep/ не относится к openspec/
    filePath.startsWith('.semgrep/') ||
    filePath.startsWith('.agents/') ||
    filePath.startsWith('.qwen/') ||
    filePath.startsWith('.claude/') ||
    filePath.startsWith('.cursor/') ||
    filePath.startsWith('.github/') ||
    filePath.startsWith('docs/') ||
    // QA-отчёты /qa-check коммитятся как evidence (Раздел 6.7) — это не код фичи
    (filePath.startsWith('qa-explore/reports/') && filePath.endsWith('.md')) ||
    ['AGENTS.md', 'CLAUDE.md', 'QWEN.md', '.gitignore', 'README.md', 'THREAT-MODEL.md', 'LICENSE'].includes(filePath)
  );
}

let topLevel = '';
try {
  topLevel = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
} catch {}
// сравнение через realpath с обеих сторон: cwd может быть задан через симлинк
// (/tmp → /private/tmp на macOS), строковое сравнение дало бы ложный FAIL
try { if (topLevel) topLevel = fs.realpathSync(topLevel); } catch {}
let cwdReal = process.cwd();
try { cwdReal = fs.realpathSync(cwdReal); } catch {}
if ((topLevel && topLevel !== cwdReal) || (!fs.existsSync('openspec') && !fs.existsSync('.git'))) {
  // вложенный клон из подкаталога: относительные пути (openspec/changes, XSD) молча разошлись бы
  console.error('FAIL: run ovd-validate-review.mjs from the repository root');
  process.exit(1);
}

const changesDir = 'openspec/changes';
// Раннего выхода при отсутствии каталога нет: getStatusAll() вызывает CLI напрямую,
// а staged-код без активного change должен попасть на fail-closed ветку ниже.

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
const explicitChange = process.env.OPENSPEC_CHANGE;
if (explicitChange && !activeStatuses.some(c => c.changeName === explicitChange)) {
  // Явно запрошенный change отсутствует или не загрузился (load-invalid — см. WARN выше):
  // молча проходить самопроверку нельзя, иначе OPENSPEC_CHANGE на битом change = false pass.
  // Если WARN не напечатан — change вообще не виден CLI (`openspec status --all` не перечисляет его каталог)
  if (!fs.existsSync(path.join(changesDir, explicitChange))) {
    console.error(`FAIL: change "${explicitChange}" not found under ${changesDir}/`);
  } else {
    console.error(`FAIL: change "${explicitChange}" failed to load — fix its .openspec.yaml/specs (see WARN), the gate cannot verify it`);
  }
  process.exit(1);
}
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
  // Наличие proposal.md не гейтится: CLI по графу requires проверяет только наличие
  // файлов артефактов, а содержимое (parent_epic, Impact Map) валидатор читает при наличии файла.
  if (fs.existsSync(propPath)) {
    // `^[ \t]*` — ключ может быть сдвинут (пустая строка/отступ в front-matter); без этого
    // parent_epic молча не читается и проверка «родитель существует» не выполняется вовсе
    const rawParent = fs.readFileSync(propPath, 'utf8')
      .match(/^[ \t]*parent_epic:\s*([^#\n]+)/m)?.[1]?.trim();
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
    /^skip_specs:\s*(?:true|["']true["'])\s*$/m.test(fs.readFileSync(osYamlPath, 'utf8'));
  const tasksPath = path.join(dir, 'tasks.md');
  if (fs.existsSync(propPath)) {
    const propText = fs.readFileSync(propPath, 'utf8');
    // Берём ВСЕ секции `## Impact Map`: вторая таблица с тем же заголовком не должна ускользать
    // от гейта (иначе её create/update/migrate-узлы не требуются ни в tasks.md, ни в review.xml).
    const impactSections = [];
    const headingRe = /^## Impact Map[^\n]*/gm;
    let heading;
    while ((heading = headingRe.exec(propText)) !== null) {
      const rest = propText.slice(heading.index + heading[0].length);
      const next = rest.search(/^## /m);
      impactSections.push(next === -1 ? rest : next > 0 ? rest.slice(0, next) : '');
      if (headingRe.lastIndex <= heading.index) headingRe.lastIndex = heading.index + heading[0].length;
    }
    if (impactSections.length > 1) {
      console.warn(`WARN [impact-map ${entry}]: ${impactSections.length} секции «## Impact Map» в proposal.md — объедините их в одну`);
    }
    const requiredFiles = new Set();

    for (const line of impactSections.join('\n').split('\n')) {
      const impactRow = line.trim();
      if (!impactRow.startsWith('|') || /^\|(?:\s*:?-+:?\s*\|)+$/.test(impactRow)) continue;
      const trimmedRow = line.trim().replace(/^\|/, '').replace(/\|$/, '');
      const cols = trimmedRow.split(/(?<!\\)\|/).map(c => c.trim());
      if (/^Target Symbol/i.test(cols[0] || '')) continue;
      if (cols.length < 5) {
        console.error(`FAIL [${entry}]: Impact Map row has ${cols.length} columns (expected 5: Symbol | File | Role | Action | Rationale)`);
        process.exit(1);
      }
      const action = cols[3].replace(/^`|`$/g, '').trim();
      if (/^(create|update|migrate)$/i.test(action)) {
        // `\|` — экранированная вертикальная черта внутри ячейки: снимаем escape после split
        const fileRef = cols[1].replace(/^`|`$/g, '').replace(/\\\|/g, '|').replace(/:\d+(?:-\d+)?$/, '').trim();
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
        // Границы включают обёртки `* " '` — путь в tasks.md может быть выделен жирным (**path**) или взят в кавычки
        const inTasks = new RegExp('(?:^|[\\s`(\\[|*"\'])' + escFile + '(?:$|[\\s`)|,;:*"\'\\]]|\\.(?:[\\s)]|$))', 'm').test(tasksText);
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
    const notFound = e.code === 'ENOENT' || /not recognized|не является/i.test(String(e.stderr || e.message));
    if (notFound) {
      console.error('FAIL: xmllint not found in PATH (install libxml2-utils / libxml2)');
    } else {
      console.error(`FAIL [${entry}]: review.xml failed XSD validation against scripts/ovd/hooks/ovd-review.xsd`);
    }
    process.exit(1);
  }

  const rawXml = fs.readFileSync(reviewPath, 'utf8');
  const cleanXml = rawXml.replace(/<!--[\s\S]*?-->/g, '');
  const status = cleanXml.match(/<review\b[^>]*status\s*=\s*["'](READY|NEEDS_REVISION)["']/)?.[1];
  const verdict = cleanXml.match(/<verdict>\s*(READY|NEEDS_REVISION)\s*<\/verdict>/)?.[1];

  if (!status || !verdict) {
    console.error(`FAIL [${entry}]: missing status or <verdict> (READY|NEEDS_REVISION required in both; got status (${status ?? 'absent'}), verdict (${verdict ?? 'absent'}))`);
    process.exit(1);
  }
  if (status !== verdict) {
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
  if (verdict === 'READY' && reqTags.length === 0) {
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
    // Считаем подстроку, не DOM: литерал "<finding" в тексте/CDATA допустимого finding тоже попадёт в счётчик
    // (редкий край; схемный cap maxOccurs=2 остаётся авторитетной проверкой через xmllint выше).
    const topLevelFindings = (tail.match(/<finding\b/g) || []).length;
    if (topLevelFindings > 2) {
      console.error(`FAIL [${entry}]: ${topLevelFindings} top-level <finding> elements (XSD maxOccurs=2) — group related defects into one finding`);
      process.exit(1);
    }
  }
  if (verdict === 'READY' && reqTags.some(attrs => /\bcovered=["']false["']/.test(attrs))) {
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
    // до этого места skip_specs-change уже пропущен (continue выше), поэтому отсутствие specs/ — всегда FAIL
    console.error(`FAIL [${entry}]: specs/ directory is missing (intent-driven requires delta specs; set skip_specs: true in .openspec.yaml for doc/tooling changes)`);
    process.exit(1);
  } else {
    for (const f of listMarkdownFiles(specsDir)) {
      const cleanSpec = fs.readFileSync(f, 'utf8')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/```[\s\S]*?```/g, '');
      let section = '';
      let headingIds = 0;
      for (const line of cleanSpec.split('\n')) {
        const h = line.match(/^##\s+(.*)$/);
        if (h) { section = h[1].trim().toUpperCase(); continue; }
        // REQ-ID объявляется ТОЛЬКО в заголовке требования (и в `- FROM:`/`- TO:` секции RENAMED).
        // Произвольный текст спеки (пояснения, примеры, ссылки на другие спеки) не создаёт
        // требование: иначе вступительная фраза шаблона или упоминание REQ из другой capability
        // требовали бы покрытия в review.xml этого change.
        const isHeading = /^###\s+Requirement:/i.test(line);
        const isRenamedPair = section.startsWith('RENAMED') && /^-\s*(FROM|TO):\s*/i.test(line);
        if (!isHeading && !isRenamedPair) continue;
        const isRetired = section.startsWith('REMOVED') || (section.startsWith('RENAMED') && /^-\s*FROM:/i.test(line));
        for (const m of line.matchAll(reqIdRe)) {
          headingIds++;
          specReqs.add(m[1]);
          if (isRetired) retiredReqs.add(m[1]);
          if (!xmlReqIds.has(m[1])) {
            console.error(`FAIL [${entry}]: ${m[1]} from specs/ is not covered by <requirement> in review.xml`);
            process.exit(1);
          }
        }
      }
      // Регрессия против тихого ослабления гейта: REQ-ID есть в тексте, но ни один не объявлен
      // заголовком — требование не формализовано, покрытие нельзя проверить.
      if (headingIds === 0 && reqIdRe.test(cleanSpec)) {
        console.error(`FAIL [${entry}]: specs/ mentions REQ-XXX only in prose — every requirement must be declared as "### Requirement: REQ-XXX <title>"`);
        process.exit(1);
      }
      reqIdRe.lastIndex = 0;
    }
    if (specReqs.size === 0) {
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

5. Создайте **`scripts/ovd/hooks/ovd-run-tests-with-trace.mjs`** *(переменная `TEST_JUNIT_XML` опциональна)*:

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

child.stdout?.on('data', d => {
  process.stdout.write(d);
  stdout = (stdout + stdoutDec.write(d)).slice(-8000);
});
child.stderr?.on('data', d => {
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
  // запись провала по контракту guide/03a создаём здесь, exit_code всегда int
  const exitCode = sig === 'SIGINT' ? 130 : 143;
  try {
    fs.appendFileSync(traceFile, JSON.stringify({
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

child.on('error', e => {
  // Неспособность запустить сам shell (spawn error) — контракт «провал фиксируется в
  // test-trace.jsonl» должен выполняться и здесь, а не uncaught-стэком в stderr
  try {
    fs.appendFileSync(traceFile, JSON.stringify({
      test_id: 'test-suite', status: 'FAIL', exit_code: 127, timed_out: false,
      tail_stderr: `spawn error: ${e.message}`, tail_stdout: '', timestamp: new Date().toISOString()
    }) + '\n');
  } catch {}
  process.exit(127);
});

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

6. Создайте **`scripts/ovd/hooks/ovd-check-context-rot.mjs`**:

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

7. Создайте **`scripts/ovd/hooks/ovd-check-proofs.mjs`** (гейт свежести `openspec/proofs/`; запуск — отдельным job в CI (контекст — Раздел 6.8), при отладке допустим ручной запуск; в `pre-commit` НЕ вызывается — `lake`-прогоны слишком медленны) и каталог `openspec/proofs/` с README-заглушкой:

```markdown
<!-- openspec/proofs/README.md -->
# openspec/proofs

Git-tracked слепки **долгоживущих** доказательств `x-formal: breeze|flight`.
Разрешены только лёгкие текстовые файлы: `INPUT.md`, `Verify*.lean`, `LEDGER*.md`,
`REPORT.md`. Запрещено коммитить `.lake/`, `lake-packages/`, `replay.*`, копии
исходников и секреты — они остаются в игнорируемом `.code-proof/` (Раздел 6.8).
Ограничение слепка: без `replay.*` (и без `.lake/`-сборок) он пригоден для freeze-аудита
и проверки свежести, но **не воспроизводит контрпример нативно** — для исходов
`bug confirmed` нативный свидетель живёт только в run-каталоге `.code-proof/`.

Каждый каталог `<module>/` содержит `INPUT.md` с машинной директивой (одна строка или перенос внутри HTML-комментария):

    <!-- ovd-proof: source=<путь-в-репозитории> sha256=<64-hex> lane=breeze|flight
                 semantics=wp|sc|wp,sc toolchain=<lean-toolchain> pins=<ревизия>
                 frozen=<hash>|pinned=<имя-theorem> -->

Обязательны `source`, `sha256`, `lane`, `toolchain`, `pins`; для `breeze` — ещё
`semantics` и `frozen` (хеш из `## Frozen` в `LEDGER*.md`), для `flight` — `pinned`
(имя утверждения из `pinned/Pinned/Challenge.lean`). `pins` — ревизия `semantics/`
для `flight` и вендорного снапшота `breeze/lean` для `breeze`. Их сверяют с реестром
`docs/third-party-skills.md`, где зафиксированы строки вида
`lean-toolchain = …`, `semantics = …`, `breeze-lean = …`. Свежесть проверяет
`scripts/ovd/hooks/ovd-check-proofs.mjs` в CI: смена `sha256` исходника, несовпадение
`toolchain` или `pins` с реестром означает, что слепок больше не описывает текущее
окружение доказательства (теорема `flight` действует только для закреплённой ревизии
семантики, `breeze` — только для своего снапшота).
```

```js
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = 'openspec/proofs';
if (!fs.existsSync(ROOT)) process.exit(0);
const mods = fs.readdirSync(ROOT, { withFileTypes: true })
  .filter(e => e.isDirectory())
  .map(e => e.name)
  .sort();
if (mods.length === 0) process.exit(0);

let failed = false;
const fail = (msg) => { console.error(msg); failed = true; };
const warn = (msg) => console.warn(msg);
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const REF_RE = /<!--\s*ovd-proof:([\s\S]*?)-->/g;
const REG_PATH = 'docs/third-party-skills.md';
const REG_KEYS = ['lean-toolchain', 'semantics', 'breeze-lean'];
const registry = fs.existsSync(REG_PATH)
  ? Object.fromEntries([...fs.readFileSync(REG_PATH, 'utf8')
      .matchAll(new RegExp(`^\\s*(${REG_KEYS.join('|')})\\s*=\\s*(\\S+)\\s*$`, 'gm'))]
      .map(([, k, v]) => [k, v]))
  : {};
const filled = (v) => Boolean(v) && !v.startsWith('<');

for (const mod of mods) {
  const dir = path.join(ROOT, mod);
  const files = fs.readdirSync(dir);
  const missing = [];
  if (!fs.existsSync(path.join(dir, 'INPUT.md'))) missing.push('INPUT.md');
  if (!fs.existsSync(path.join(dir, 'REPORT.md'))) missing.push('REPORT.md');
  if (!files.some(f => /^Verify.*\.lean$/.test(f))) missing.push('Verify*.lean');
  if (!files.some(f => /^LEDGER.*\.md$/.test(f))) missing.push('LEDGER*.md');
  if (missing.length) fail(`FAIL [proof-audit ${mod}]: missing required artifact(s): ${missing.join(', ')}`);

  const forbidden = files.filter(f => f === '.lake' || f === 'lake-packages' || f.startsWith('replay.'));
  if (forbidden.length) fail(`FAIL [proof-audit ${mod}]: forbidden artifact(s): ${forbidden.join(', ')}`);

  const inputPath = path.join(dir, 'INPUT.md');
  if (!fs.existsSync(inputPath)) continue;
  const refs = [...fs.readFileSync(inputPath, 'utf8').matchAll(REF_RE)].map(m => {
    const attrs = {};
    for (const kv of m[1].trim().split(/\s+/)) {
      const i = kv.indexOf('=');
      if (i > 0) attrs[kv.slice(0, i)] = kv.slice(i + 1);
    }
    return attrs;
  });
  if (refs.length === 0) {
    fail(`FAIL [proof-audit ${mod}]: INPUT.md has no ovd-proof directive`);
    continue;
  }
  const missingKeys = REG_KEYS.filter(k => !filled(registry[k]));
  if (missingKeys.length) warn(`WARN [proof-drift ${mod}]: registry key(s) missing in ${REG_PATH}: ${missingKeys.join(', ')} — drift checks skipped`);
  for (const ref of refs) {
    const required = ['source', 'sha256', 'lane', 'toolchain', 'pins'];
    if (ref.lane === 'breeze') required.push('semantics', 'frozen');
    if (ref.lane === 'flight') required.push('pinned');
    const absent = required.filter(k => !filled(ref[k]));
    if (absent.length) {
      fail(`FAIL [proof-audit ${mod}]: ovd-proof directive missing attribute(s): ${absent.join(', ')}`);
      continue;
    }
    if (ref.lane !== 'breeze' && ref.lane !== 'flight') {
      fail(`FAIL [proof-audit ${mod}]: unknown lane: ${ref.lane}`);
      continue;
    }
    if (ref.lane === 'breeze' && !['wp', 'sc', 'wp,sc'].includes(ref.semantics)) {
      fail(`FAIL [proof-audit ${mod}]: unknown semantics: ${ref.semantics}`);
      continue;
    }
    const { source, sha256: expected } = ref;
    if (source.includes('\\') || path.isAbsolute(source) || source.split('/').includes('..')) {
      fail(`FAIL [proof-audit ${mod}]: source must be a repo-relative POSIX path: ${source}`);
      continue;
    }
    if (!fs.existsSync(source)) {
      fail(`FAIL [proof-audit ${mod}]: source not found: ${source}`);
      continue;
    }
    const actual = sha256(source);
    if (actual !== expected.toLowerCase()) {
      fail(`FAIL [proof-stale ${mod}]: ${source} changed (expected ${expected}, got ${actual})`);
    }
    if (filled(registry['lean-toolchain']) && filled(ref.toolchain) && ref.toolchain !== registry['lean-toolchain']) {
      fail(`FAIL [proof-drift ${mod}]: lean-toolchain ${ref.toolchain} != docs/third-party-skills.md ${registry['lean-toolchain']}`);
    }
    const pinKey = ref.lane === 'flight' ? 'semantics' : 'breeze-lean';
    if (filled(registry[pinKey]) && filled(ref.pins) && ref.pins !== registry[pinKey]) {
      fail(`FAIL [proof-drift ${mod}]: ${pinKey} ${ref.pins} != docs/third-party-skills.md ${registry[pinKey]}`);
    }
  }
}
if (failed) process.exit(1);
```

8. Создайте **`scripts/ovd/hooks/ovd-stop-gate.sh`** (Stop-хук Qwen Code, Раздел 5.4) — не отпускает агента, пока гейты стоп-точки не зелёные: `validate-review`, открытые чекбоксы `tasks.md`, `TYPECHECK_CMD`, `RESIDUAL_CMD`, `TEST_CMD`. Coverage `targets.txt` и ast-rules остаются на `pre-commit` — они зависят от staged-состояния индекса, которого в стоп-точке может не быть:

```bash
#!/usr/bin/env bash
# Stop-хук Qwen Code (hooks.md, событие Stop): не даёт агенту завершить ход,
# пока детерминированные гейты стоп-точки активного change не зелёные
# (validate-review, unchecked-tasks, typecheck, residual, tests; coverage
# targets.txt и ast-rules — на pre-commit, они зависят от индекса).
# exit 2 + reason в stderr = «продолжай работать»; cap повторных блоков — 8
# (QWEN_CODE_STOP_HOOK_BLOCK_CAP), после него ход завершается принудительно.
# Подключение — в settings.json (путь от $QWEN_PROJECT_DIR, иначе сессия из подкаталога не найдёт скрипт):
# {"hooks":{"Stop":[{"hooks":[{"type":"command","command":"bash \"$QWEN_PROJECT_DIR/scripts/ovd/hooks/ovd-stop-gate.sh\""}]}]}}
set -uo pipefail
cd "${QWEN_PROJECT_DIR:-.}" || exit 0               # все относительные пути ниже — от корня проекта

CHANGE_ID="${OPENSPEC_CHANGE:-}"
[ -n "$CHANGE_ID" ] || exit 0                      # нет активного change — не мешаем
[ -d "openspec/changes/$CHANGE_ID" ] || exit 0

# Тот же порядок, что в pre-commit и apply-loop: env-файл задаёт значения ПО УМОЛЧАНИЮ,
# переменные реального окружения не перезатираются (голый source вернул бы в окружение
# значения из файла; ключи берутся из файла целиком, включая TEST_JUNIT_XML и др.).
if [ -f "openspec/project-checks.env" ]; then
  SET_KEYS=""
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in ''|'#'*) continue ;; esac
    key="${line%%=*}"; key="${key//[[:space:]]/}"
    case "$key" in ''|*[!A-Za-z0-9_]*|[0-9]*) continue ;; esac
    if [ -n "${!key+set}" ]; then
      eval "KEEP_${key}=$(printf '%q' "${!key}")"   # %q — безопасный round-trip значения (bash ≥ 3.2)
      SET_KEYS="$SET_KEYS $key"
    fi
  done < "openspec/project-checks.env"
  set -a; source "openspec/project-checks.env"; set +a   # shellcheck disable=SC1091
  for key in $SET_KEYS; do
    snapshot="KEEP_${key}"
    export "${key}=${!snapshot}"
  done
fi

FAIL=""
node scripts/ovd/hooks/ovd-validate-review.mjs >/dev/null 2>&1 || FAIL="$FAIL validate-review"
if ! [ -f "openspec/changes/$CHANGE_ID/tasks.md" ] \
   || grep -qE '^[[:space:]]*-[[:space:]]*\[[[:space:]]\]' "openspec/changes/$CHANGE_ID/tasks.md"; then
  # отсутствие tasks.md — тоже fail-closed: незакрытые чекбоксы нельзя подтвердить
  FAIL="$FAIL unchecked-tasks"
fi
if [ -n "${TYPECHECK_CMD:-}" ]; then
  bash -c "$TYPECHECK_CMD" >/dev/null 2>&1 || FAIL="$FAIL typecheck"
fi
if [ -n "${RESIDUAL_CMD:-}" ]; then
  bash -c "$RESIDUAL_CMD" >/dev/null 2>&1
  # семантика та же, что в pre-commit: exit 1 = совпадений нет (OK), 0 = остаток найден, >=2 = ошибка команды
  [ $? -eq 1 ] || FAIL="$FAIL residual"
fi
if [ -n "${TEST_CMD:-}" ] && ! node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs >/dev/null 2>&1; then
  FAIL="$FAIL tests"
fi

if [ -n "$FAIL" ]; then
  echo "STOP-GATE: change '$CHANGE_ID' не завершён:$FAIL — примени Self-Debug по внешнему сигналу (AGENTS.md rule 3), затем закончи работу. Архивацию не запускай." >&2
  exit 2
fi
exit 0
```

9. Создайте **`scripts/ovd/ovd-run-apply-loop.sh`** (fallback-цикл apply для клиентов без Workflow tool, Раздел 5.4). База сравнения `START_REF` вычисляется так же, как `BASE` в `pre-commit` (приоритет: `BASE_REF` → коммит перед появлением `targets.txt`, empty tree у корня → merge-base с основной веткой → HEAD → empty tree), иначе коммиты агента внутри итерации сбросят прогресс по `targets.txt`:

```bash
#!/usr/bin/env bash
set -euo pipefail

CHANGE_ID="${1:?Specify change-id, e.g.: ./scripts/ovd/ovd-run-apply-loop.sh add-oauth2}"
export OPENSPEC_CHANGE="$CHANGE_ID"
if [ ! -f "openspec/changes/${CHANGE_ID}/tasks.md" ]; then
  echo "FAIL: openspec/changes/${CHANGE_ID}/tasks.md not found — check the change-id."
  exit 1
fi

if [ -f "openspec/project-checks.env" ]; then
  # Тот же приоритет, что в pre-commit: env-файл — значения по умолчанию, переменные из окружения
  # (например `MAX_ITERS=2 ./scripts/ovd/ovd-run-apply-loop.sh …` или CI) не перезатираются.
  # shellcheck disable=SC1091
  SET_KEYS=""
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in ''|'#'*) continue ;; esac
    key="${line%%=*}"; key="${key//[[:space:]]/}"
    case "$key" in ''|*[!A-Za-z0-9_]*|[0-9]*) continue ;; esac
    if [ -n "${!key+set}" ]; then
      eval "KEEP_${key}=$(printf '%q' "${!key}")"
      SET_KEYS="$SET_KEYS $key"
    fi
  done < "openspec/project-checks.env"
  # shellcheck disable=SC1091
  set -a; source "openspec/project-checks.env"; set +a   # экспорт обязателен: node-гейты читают TEST_CMD из окружения
  for key in $SET_KEYS; do
    snapshot="KEEP_${key}"
    export "${key}=${!snapshot}"
  done
fi

# Дефолты — ПОСЛЕ загрузки env-файла: если задать их до source, KEEP-логика сочтёт их
# «заданными из окружения», и значения MAX_ITERS/AGENT_CMD из project-checks.env будут проигнорированы.
MAX_ITERS="${MAX_ITERS:-5}"
AGENT_CMD="${AGENT_CMD-qwen -p}"
[ -n "$AGENT_CMD" ] || { echo "FAIL: AGENT_CMD is empty — set a headless CLI (e.g. \"qwen -p\"); an empty argv array aborts under set -u on bash 3.2."; exit 1; }
# TEST_CMD может задаваться в project-checks.env — требуем его ПОСЛЕ загрузки env-файла
: "${TEST_CMD:?Set TEST_CMD (env or openspec/project-checks.env), e.g.: TEST_CMD=\"npm test\"}"

# База сравнения фиксируется ДО цикла: промежуточные git-commit агента внутри итерации
# не сбрасывают прогресс по targets.txt (иначе git diff HEAD пустел бы и цикл зацикливался).
# Тот же приоритет, что в pre-commit: BASE_REF → коммит перед появлением targets.txt → merge-base
# с основной веткой → HEAD → empty tree.
if [ -n "${BASE_REF:-}" ]; then
  START_REF="$BASE_REF"
else
  START_REF=""
  ADD="$(git log --diff-filter=A --format=%H -1 -- "openspec/changes/${CHANGE_ID}/targets.txt" 2>/dev/null | sed -n '1p' || true)"
  if [ -n "$ADD" ]; then
    START_REF="$(git rev-parse --verify -q "${ADD}^" 2>/dev/null || true)"   # --verify -q — см. комментарий в pre-commit
    [ -n "$START_REF" ] || START_REF="$(git hash-object -t tree /dev/null)"
  fi
  if [ -z "$START_REF" ]; then
    for ref in origin/main origin/master main master; do
      if git rev-parse --verify -q "$ref" >/dev/null 2>&1; then
        START_REF="$(git merge-base "$ref" HEAD 2>/dev/null || true)"
        [ -n "$START_REF" ] && break
      fi
    done
  fi
  if [ -z "$START_REF" ]; then
    echo "WARN [base]: BASE_REF unset and no merge-base found — START_REF=HEAD, coverage of previously committed targets is blind (set BASE_REF)." >&2
    START_REF="$(git rev-parse --verify -q HEAD 2>/dev/null || git hash-object -t tree /dev/null)"
  fi
fi

# Как и BASE в pre-commit: START_REF обязан быть коммитом либо пустым деревом. Случайный
# не-коммит (битый BASE_REF) отсекается сразу: иначе diff ниже печатает сырые fatal,
# молча теряет изменения, и цикл со лживым STATE прожигает все итерации.
EMPTY_TREE="$(git hash-object -t tree /dev/null)"
if [ "$START_REF" != "$EMPTY_TREE" ] && ! git rev-parse --verify -q "${START_REF}^{commit}" >/dev/null 2>&1; then
  echo "FAIL: START_REF is not a commit: ${START_REF} — set BASE_REF to a valid commit (e.g. \$(git merge-base origin/main HEAD))."
  exit 1
fi

TARGETS_FILE="openspec/changes/${CHANGE_ID}/targets.txt"
[ -f "$TARGETS_FILE" ] || { echo "FAIL: missing git-tracked $TARGETS_FILE"; exit 1; }
# Целостность гейта: targets.txt сверяется через git (diff/index), поэтому он не должен попадать под .gitignore
if git check-ignore -q "$TARGETS_FILE" 2>/dev/null; then
  echo "FAIL: $TARGETS_FILE is git-ignored — remove the matching .gitignore rule; the targets gate requires it tracked."
  exit 1
fi
node scripts/ovd/hooks/ovd-validate-review.mjs

# Нормализация списков: CRLF, пробелы, комментарии/пустые строки; детерминированная сортировка
norm_lines() { sed -e 's/\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' | { grep -vE '^(#|$)' || true; } | LC_ALL=C sort -u; }
changed_files() {
  # core.quotePath=false: пути с не-ASCII/спецсимволами иначе печатаются в кавычках ("файл.ts")
  {
    git -c core.quotePath=false diff --name-only "$START_REF"
    git -c core.quotePath=false ls-files --others --exclude-standard
  } | norm_lines
}
remaining_targets() { comm -23 <(norm_lines < "$TARGETS_FILE") <(changed_files); }

# AGENT_CMD разбивается по пробелам: аргументы с пробелами внутри кавычек
# (например --system-prompt "Be terse") НЕ поддерживаются — передавайте их
# через конфиг клиента или настройте правила разрешений заранее (см. Раздел 5.4 и источник 43)
read -r -a AGENT_ARGV <<< "$AGENT_CMD"

for i in $(seq 1 "$MAX_ITERS"); do
  echo "=== Iteration $i of $MAX_ITERS ($CHANGE_ID) ==="

  mkdir -p .tmp
  ITER_LOG=".tmp/apply-iter-${i}.log"

  # Компактная сводка состояния: остаток по targets.txt (идея state-репрезентаций
  # RefactorBench [60]: агенту передаётся сводное состояние изменения, а не сырой диффт).
  # sed -n '1,10p' вместо head: head закрывает пайп и при pipefail роняет скрипт (SIGPIPE)
  REMAIN_ALL=$(remaining_targets)
  REMAINING=$(printf '%s\n' "$REMAIN_ALL" | sed -n '1,10p' | tr '\n' ' ')
  REM_COUNT=$(printf '%s\n' "$REMAIN_ALL" | grep -c . || true)   # один git diff на итерацию
  TOTAL_COUNT=$(norm_lines < "$TARGETS_FILE" | wc -l | tr -d ' ')
  echo "STATE: remaining=${REM_COUNT}/${TOTAL_COUNT} next=[${REMAINING}]"

  # Base-check в начале итерации (harness-паттерн Anthropic [65]: базовый e2e-прогон
  # до новой фичи): новая задача выдаётся агенту только на зелёной базе; иначе
  # итерация начинается с Self-Debug по текущему падению, а не с новой задачи.
  BASE_HINT=""
  if [ -n "${TYPECHECK_CMD:-}" ] && ! bash -c "$TYPECHECK_CMD" >/dev/null 2>&1; then
    BASE_HINT="BASE IS BROKEN: TYPECHECK_CMD currently fails. First restore a green base via Self-Debug (AGENTS.md rule 3), then continue with tasks. "
    echo "WARN: TYPECHECK_CMD fails at iteration start — agent instructed to fix the base first."
  fi

  PROMPT="${BASE_HINT}CURRENT STATE (from git-tracked ${TARGETS_FILE}): remaining=${REM_COUNT}/${TOTAL_COUNT}, next files: ${REMAINING}. If total > 10 and untouched, pilot the ast-grep pattern on 3-5 files (one negative must-not-match control), then run ast-grep run --rewrite with -U (non-interactive) and re-run typecheck+tests. Execute the next unchecked item in openspec/changes/${CHANGE_ID}/tasks.md strictly according to specs/. In tasks.md change ONLY checkbox states and Coverage Map statuses; never delete tests and never weaken existing assertions. CIRCUIT BREAKER: if implementing requires modifying ANY file not listed in ${TARGETS_FILE}, STOP immediately, print a line starting with 'SCOPE_DRIFT: <file>' and exit non-zero. On test-trace.jsonl failure, apply Self-Debug first without altering existing assertions."

  set +e
  "${AGENT_ARGV[@]}" "$PROMPT" >"$ITER_LOG" 2>&1
  AGENT_RC=$?
  set -e
  cat "$ITER_LOG"
  if grep -qE '^[[:space:]*_`>-]*SCOPE_DRIFT[*_`]*:' "$ITER_LOG"; then
    echo "ABORT: unaccounted scope detected during apply. Update targets.txt and re-run /ovd-goldfish-review."
    exit 2
  fi
  if [ "$AGENT_RC" -ne 0 ]; then
    echo "agent CLI exited non-zero (rc=$AGENT_RC) — continuing to the checks."
  fi

  GATES_OK=1
  LEFT=$(remaining_targets)
  [ -z "$LEFT" ] || { echo "Targets remaining:"; printf '%s\n' "$LEFT" | sed -n '1,10p'; GATES_OK=0; }
  if [ -n "${RESIDUAL_CMD:-}" ]; then
    set +e
    bash -c "$RESIDUAL_CMD"
    RRC=$?
    set -e
    if [ "$RRC" -eq 0 ]; then
      echo "Residual old pattern remains."
      GATES_OK=0
    elif [ "$RRC" -ne 1 ]; then
      echo "RESIDUAL_CMD error (exit $RRC)."
      GATES_OK=0
    fi
  fi
  node scripts/ovd/hooks/ovd-validate-review.mjs || { echo "validate-review gate failed — see FAIL lines above."; GATES_OK=0; }
  node scripts/ovd/hooks/ovd-check-ast-rules.mjs || { echo "ast-rules gate failed — see DRIFT/FAIL lines above."; GATES_OK=0; }
  if [ -n "${TYPECHECK_CMD:-}" ]; then
    bash -c "$TYPECHECK_CMD" || { echo "TYPECHECK_CMD failed."; GATES_OK=0; }
  fi

  TESTS_RAN=0
  if [ "$GATES_OK" = 1 ]; then
    TESTS_RAN=1
    if node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs \
       && ! grep -qE '^[[:space:]]*-[[:space:]]*\[[[:space:]]\]' "openspec/changes/${CHANGE_ID}/tasks.md"; then
      echo "SUCCESS: all targets touched, zero residuals, typecheck/tests/gates passed on iteration $i."
      exit 0
    fi
  fi

  if [ "$TESTS_RAN" = 1 ]; then
    echo "Tasks incomplete or tests failed — details in test-trace.jsonl, continuing to next iteration."
  else
    echo "Gates failed (targets/residual/review/ast/typecheck) — tests were NOT run this iteration, continuing."
  fi
done

echo "STOP: reached MAX_ITERS=$MAX_ITERS. Inspect .tmp/apply-iter-*.log, test-trace.jsonl and tasks.md."
exit 1
```

10. Создайте шаблон **`openspec/project-checks.env.example`** (Итоговая карта файлов — начало этого раздела; `pre-commit` и CI читают его копию `openspec/project-checks.env`) и скопируйте его под свой проект:

```bash
# Скопируйте в openspec/project-checks.env и заполните под проект.
# Файл коммитится (это конфигурация проекта, НЕ секреты — креды сюда не писать).
# Хук и apply-loop экспортируют их через `set -a` (node-гейты читают TEST_CMD и др. из окружения),
# но как значения ПО УМОЛЧАНИЮ: переменные, уже выставленные в окружении запуска (CI, разовая
# самопроверка `TYPECHECK_CMD=true bash scripts/ovd/hooks/pre-commit`), этим файлом не перезатираются.

# Обязательные (в CI их отсутствие = FAIL [typecheck]/[tests]):
TYPECHECK_CMD="npx tsc --noEmit"
TEST_CMD="npm test -- --run"

# Опциональные:
# TEST_JUNIT_XML="junit.xml"      # JUnit-отчёт: по-тестовая детализация в test-trace.jsonl
# TEST_TIMEOUT_SEC=300            # таймаут тестов, секунд (default 300)
# RESIDUAL_CMD='rg -q "oldCall\(" src/legacy/'
#   ^ семантика rg/grep: 0=найдено (FAIL), 1=чисто, >=2=ошибка команды — см. комментарий в pre-commit;
#     prefer rg/grep: синтаксически битый паттерн ast-grep даёт exit 0 при нуле совпадений (оговорка в шаблоне proposal.md, Шаг 4.2)
# BASE_REF=""                     # ОБЯЗАТЕЛЕН в CI: BASE_REF=$(git merge-base origin/main HEAD)
# HIDDEN_TESTS_DIR="tests/hidden" # опция CI (п. 12): каталог скрытых тестов
# HIDDEN_TEST_CMD="npm test -- --run"  # должен принимать путь HIDDEN_TESTS_DIR последним аргументом
```

```bash
cp openspec/project-checks.env.example openspec/project-checks.env
```

11. Создайте **`scripts/ovd/hooks/pre-commit`** и подключите его к Git:

```bash
#!/usr/bin/env bash
set -euo pipefail
# Env-файл задаёт значения ПО УМОЛЧАНИЮ: переменные, уже выставленные в окружении (CI, разовая
# самопроверка `TYPECHECK_CMD=true bash scripts/ovd/hooks/pre-commit`), не перезатираются — голый
# `source` вернул бы в окружение значения из файла, и гейт исполнил бы не ту команду.
# set -a обязателен: node-гейты (ovd-run-tests-with-trace.mjs) читают TEST_CMD и др. из окружения.
if [ -f openspec/project-checks.env ]; then
  SET_KEYS=""
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in ''|'#'*) continue ;; esac
    key="${line%%=*}"; key="${key//[[:space:]]/}"
    case "$key" in ''|*[!A-Za-z0-9_]*|[0-9]*) continue ;; esac
    if [ -n "${!key+set}" ]; then
      eval "KEEP_${key}=$(printf '%q' "${!key}")"   # %q — безопасный round-trip значения (bash ≥ 3.2)
      SET_KEYS="$SET_KEYS $key"
    fi
  done < openspec/project-checks.env
  # shellcheck disable=SC1091
  set -a; source openspec/project-checks.env; set +a
  for key in $SET_KEYS; do
    snapshot="KEEP_${key}"
    export "${key}=${!snapshot}"
  done
fi

# Нормализация списков путей: CRLF, ведущие/хвостовые пробелы, комментарии и пустые строки; детерминированная сортировка
# core.quotePath=false во всех git-diff/ls-files ниже: без него пути с не-ASCII/спецсимволами
# печатаются в кавычках ("файл.ts") и ломают NONCODE_RE и comm; имена с переводом строки
# вне конвенции каркаса (списки — построчные; валидатор читает их через -z).
norm_lines() { sed -e 's/\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' | { grep -vE '^(#|$)' || true; } | LC_ALL=C sort -u; }
targets_list() { norm_lines < "$1"; }
staged_files() { git -c core.quotePath=false diff --cached --name-only | norm_lines; }

# BASE_REF в CI обязателен: чистое дерево даёт пустой дифф против HEAD, и все targets оказались бы
# «нетронутыми». Сам BASE вычисляется ниже — после определения активного change (нужен его targets.txt).
if [ -n "${CI:-}" ] && [ -z "${BASE_REF:-}" ]; then
  echo "FAIL [base]: BASE_REF is required in CI (e.g. BASE_REF=\$(git merge-base origin/main HEAD))"
  exit 1
fi
BASE="${BASE_REF:-}"   # полная резолвинг-логика — в блоке 1b, после определения ACTIVE_CHANGE

# Покрытые изменением файлы: уже закоммиченные в ветке (относительно BASE) + текущий индекс git.
# Рабочее дерево НЕ считается: незастейджённые правки в коммит не попадут.
covered_files() {
  {
    git -c core.quotePath=false diff --name-only "$BASE" HEAD 2>/dev/null || true
    git -c core.quotePath=false diff --cached --name-only
  } | norm_lines
}

# 0) Защита от частичного стейджинга: staged-файл не должен иметь незастейджённых правок
PARTIAL=$(comm -12 <(staged_files) <(git -c core.quotePath=false diff --name-only | norm_lines))
if [ -n "$PARTIAL" ]; then
  echo "FAIL [index]: partially staged files (working tree differs from git index):"
  echo "$PARTIAL"
  echo "Run 'git add' on these files or 'git stash --keep-index' before committing."
  exit 1
fi

# Предикат «есть код вне docs/агент-конфигов/QA-отчётов» (без grep -q: читает весь поток, без SIGPIPE под pipefail).
# Тот же предикат, что hasStagedCode/isNonCodeFile в ovd-validate-review.mjs, но шире:
# qa-explore/reports/ исключается целиком (все файлы отчётов /qa-check как evidence,
# не только .md — см. Раздел 6).
NONCODE_RE='^(openspec/|\.semgrep/|\.agents/|\.qwen/|\.claude/|\.cursor/|\.github/|docs/|qa-explore/reports/|AGENTS\.md$|CLAUDE\.md$|QWEN\.md$|\.gitignore$|README\.md$|THREAT-MODEL\.md$|LICENSE$)'
has_staged_code() {
  staged_files | grep -vE "$NONCODE_RE" >/dev/null
}
has_covered_code() {
  covered_files | grep -vE "$NONCODE_RE" >/dev/null
}

# 1) Определение активного change: OPENSPEC_CHANGE → застейджённые артефакты change → единственный активный change;
#    при 2+ активных changes и изменённом коде (локально — в индексе, в CI — и в коммитах ветки) — FAIL
#    (те же приоритеты, что в ovd-validate-review.mjs; в CI индекс пуст, поэтому там смотрим covered_files)
ACTIVE_CHANGE="${OPENSPEC_CHANGE:-}"
if [ -z "$ACTIVE_CHANGE" ]; then
  STAGED_CHANGES=$(staged_files | sed -nE 's|^openspec/changes/([^/]+)/.*|\1|p' | { grep -vx archive || true; } | LC_ALL=C sort -u)
  if [ "$(printf '%s\n' "$STAGED_CHANGES" | grep -c . || true)" -eq 1 ]; then
    ACTIVE_CHANGE="$STAGED_CHANGES"
  fi
fi
if [ -z "$ACTIVE_CHANGE" ] && command -v openspec >/dev/null 2>&1; then
  ALL_CHANGES=$(openspec status --all --json 2>/dev/null | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8').trim()||'{}'); for(const c of d.changes||[]){ if(Array.isArray(c.artifacts)) console.log(c.changeName); else console.error('WARN [change]: ' + (c.changeName || '?') + ' failed to load — excluded from active-change auto-detection'); }" | LC_ALL=C sort -u || true)
  N_ALL=$(printf '%s\n' "$ALL_CHANGES" | grep -c . || true)
  if [ "$N_ALL" -eq 1 ]; then
    ACTIVE_CHANGE="$ALL_CHANGES"
  elif [ "$N_ALL" -gt 1 ] && { has_staged_code || { [ -n "${CI:-}" ] && has_covered_code; }; }; then
    echo "FAIL [change]: code changes with $N_ALL active changes ($(printf '%s\n' "$ALL_CHANGES" | paste -sd, -)). Set OPENSPEC_CHANGE=<id>."
    exit 1
  fi
fi

# 1b) BASE локально: BASE="HEAD" непригоден — уже закоммиченные в change файлы diff HEAD HEAD не
#     вернёт, и гейт ложно потребует застейджить их повторно. Приоритет: BASE_REF → (a) коммит перед
#     появлением targets.txt активного change (работает и при коммитах прямо в main, где merge-base == HEAD)
#     → (b) merge-base с основной веткой (правило 5 AGENTS.md) → (c) HEAD с предупреждением; без коммитов — empty tree.
if [ -n "${BASE_REF:-}" ]; then
  BASE="$BASE_REF"
elif git rev-parse --verify -q HEAD >/dev/null 2>&1; then
  BASE=""
  if [ -n "$ACTIVE_CHANGE" ]; then
    ADD="$(git log --diff-filter=A --format=%H -1 -- "openspec/changes/${ACTIVE_CHANGE}/targets.txt" 2>/dev/null | sed -n '1p' || true)"
    if [ -n "$ADD" ]; then
      # --verify -q обязателен: голый rev-parse у root-коммита печатает сам аргумент в stdout при
      # ошибке, BASE становился двухстрочным, git diff молча падал и coverage деградировал в индекс
      BASE="$(git rev-parse --verify -q "${ADD}^" 2>/dev/null || true)"
      [ -n "$BASE" ] || BASE="$(git hash-object -t tree /dev/null)"
    fi
  fi
  if [ -z "$BASE" ]; then
    for ref in origin/main origin/master main master; do
      if git rev-parse --verify -q "$ref" >/dev/null 2>&1; then
        BASE="$(git merge-base "$ref" HEAD 2>/dev/null || true)"
        [ -n "$BASE" ] && break
      fi
    done
  fi
  if [ -z "$BASE" ]; then
    echo "WARN [base]: no main/master ref and no committed targets.txt; using HEAD as local BASE (set BASE_REF for multi-commit branches)" >&2
    BASE="HEAD"
  fi
else
  BASE="$(git hash-object -t tree /dev/null)"
fi

# BASE обязан быть коммитом либо пустым деревом (ветки «root-коммит targets.txt» и
# «нет ни одного коммита»: HEAD ещё unborn, merge-base невозможна;
# `git diff <empty-tree> <tree-ish>` — валидная пара для git diff).
# Случайный не-коммит (битый BASE_REF) по-прежнему отсекается: иначе diff ниже молча упадёт,
# `|| true` скроет ошибку, и coverage посчитается по одному индексу (ложный FAIL на targets).
EMPTY_TREE="$(git hash-object -t tree /dev/null)"
if [ "$BASE" != "$EMPTY_TREE" ] && ! git rev-parse --verify -q "${BASE}^{commit}" >/dev/null 2>&1; then
  echo "FAIL [base]: BASE is not a commit: $BASE (set BASE_REF=\$(git merge-base origin/main HEAD))"
  exit 1
fi

# 2) Проверка coverage targets.txt — против индекса и коммитов ветки (не рабочего дерева).
#    Пропускается, если кода нет ни в индексе, ни в коммитах относительно BASE: план (targets.txt,
#    артефакты change) коммитится раньше кода — см. guide/04 Шаг 4. Покрытие всё равно проверится
#    на коммите, который несёт код. При наличии кода отсутствие targets.txt — fail-closed.
if [ -n "$ACTIVE_CHANGE" ] && { has_staged_code || { [ -n "${CI:-}" ] && has_covered_code; }; }; then
  TARGETS_FILE="openspec/changes/${ACTIVE_CHANGE}/targets.txt"
  if [ ! -f "$TARGETS_FILE" ]; then
    echo "FAIL [targets.txt]: missing $TARGETS_FILE — активный change ${ACTIVE_CHANGE} требует список целей (fail-closed: иначе код коммитится вне coverage-гейта)"
    exit 1
  fi
  MISSING=$(comm -23 <(targets_list "$TARGETS_FILE") <(covered_files))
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
chmod +x scripts/ovd/hooks/pre-commit scripts/ovd/ovd-run-apply-loop.sh
git config core.hooksPath scripts/ovd/hooks
```

`core.hooksPath` работает на всех ОС и не зависит от симлинков — этот вариант зафиксирован в руководстве. Альтернатива — симлинк `ln -sf ../../scripts/ovd/hooks/pre-commit .git/hooks/pre-commit` (на Windows без Developer Mode скопируйте файл: `cp scripts/ovd/hooks/pre-commit .git/hooks/pre-commit`). Опциональный diff-блок Semgrep для этого же хука приведён в [Разделе 7.7](07_bezopasnost.md#77-стыковка-с-openspec-и-гейтами) (файл `.pre-commit-config.yaml` при включённом `core.hooksPath` не используется).

> **Первый коммит каркаса.** `scripts/ovd/**` — код по `NONCODE_RE`, а активного change при переносе каркаса ещё нет, поэтому включённый хук заблокировал бы сам bootstrap-коммит («staged code with no active OpenSpec change» — дословная строка валидатора). Порядок: коммитите каркас **до** `git config core.hooksPath …` (пункт 11 выше), либо — для репозитория, где хук уже активен — заведите bootstrap-change (`/openspec-propose add-ovd-scaffold`: `targets.txt` = файлы каркаса; каркас дельт спеков не несёт, поэтому `skip_specs: true` — валидатор по этому флагу пропускает проверку `review.xml`, держать его в `NEEDS_REVISION` не нужно) и коммитьте через гейт. Обход `--no-verify` запрещён тем же правилом, что и в рабочих маршрутах.

> Имя файла хука задаёт Git: `scripts/ovd/hooks/pre-commit` всегда называется `pre-commit`, без префикса `ovd-`.

12. **Опция для CI (`HIDDEN_TESTS_DIR`):** вставляется в CI-job после основного прогона тестов (обычно отдельный шаг/скрипт в CI, а не в `pre-commit`). Блок fail-closed: отсутствующий каталог, пустая команда или провал скрытых тестов завершают запуск с `exit 1` — не полагайтесь на `bash -e` вызывающего скрипта.

```bash
if [ -n "${HIDDEN_TESTS_DIR:-}" ]; then
  if [ ! -d "${HIDDEN_TESTS_DIR}" ]; then
    echo "FAIL [hidden-tests]: HIDDEN_TESTS_DIR does not exist: ${HIDDEN_TESTS_DIR}"
    exit 1
  fi
  HIDDEN_CMD="${HIDDEN_TEST_CMD:-${TEST_CMD:-}}"
  if [ -z "${HIDDEN_CMD}" ]; then
    echo "FAIL [hidden-tests]: HIDDEN_TESTS_DIR is set but HIDDEN_TEST_CMD/TEST_CMD is empty"
    exit 1
  fi
  TEST_TRACE_FILE=test-trace-hidden.jsonl node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs "${HIDDEN_CMD} \"${HIDDEN_TESTS_DIR}\"" \
    || { echo "FAIL [hidden-tests]: hidden test run failed (see test-trace-hidden.jsonl)"; exit 1; }
fi

```

> **Оговорка:** `ovd-validate-review.mjs` и `ovd-check-ast-rules.mjs` читают рабочее дерево; `pre-commit` сверяет `targets.txt` с индексом git и коммитами ветки относительно `BASE` (в CI `BASE_REF` обязателен; локально `BASE` — коммит перед появлением `targets.txt` активного change, иначе merge-base с `origin/main`/`origin/master`/`main`/`master`, а при отсутствии того и другого — `HEAD` с предупреждением). Частичный стейджинг ловит блок 0 хука; если коммитите не всё изменённое в дереве, убедитесь, что файлы из `targets.txt` застейджены или уже закоммичены в ветке, иначе проверка выполнена для содержимого, отличного от коммитимого.

13. **Контракты вывода (для парсинга агентскими скриптами).** Исследования Anthropic и Amazon Science показывают: главная причина сбоев пакетного исполнения (Code Mode / PTC) — генерация скрипта «вслепую», по угаданным именам полей ответа [[45](08_istochniki.md#src-45), [46](08_istochniki.md#src-46), [49](08_istochniki.md#src-49)]. Ниже — стабильные контракты этого стека; правило 9 `AGENTS.md` обязывает агенты читать вывод только по ним. Контракты совпадают с фактическим поведением скриптов Шагов 7–8 (их менять не нужно):

| Источник | Контракт успеха | Контракт ошибки / провала |
| :--- | :--- | :--- |
| `ovd-check-proofs.mjs` (только CI; НЕ в `pre-commit`; формат директивы `INPUT.md` — `openspec/proofs/README.md`, п. 7) | `exit 0` (чисто или `openspec/proofs/` отсутствует / пуст) | `exit 1`; `FAIL [proof-stale <module>]: <relpath> changed (expected <old>, got <new>)`, `FAIL [proof-drift <module>]: <lean-toolchain\|semantics\|breeze-lean> …` (слепок не описывает закреплённое окружение доказательства), `WARN [proof-drift <module>]: registry key(s) missing …` (в `docs/third-party-skills.md` нет ожидаемого ключа — drift-проверка пропущена явно, а не молча), `FAIL [proof-audit <module>]` (нет артефакта/директивы, незаполненные обязательные атрибуты, запрещённый файл) |
| `ovd-validate-review.mjs`, `ovd-check-ast-rules.mjs`, `ovd-check-context-rot.mjs` (context-rot — всегда `exit 0`, только `WARN`; в хуке вызывается с `\|\| true`) | `exit 0`; **stderr** может содержать служебную строку `xmllint` (валидатор зовёт его с `stdio: 'inherit'` — «… validates» идёт в stderr, stdout при этом пуст), `WARN`-строки context-rot и `WARN [ast-rule <файл>]: …` (`ovd-check-ast-rules.mjs` в режиме `--warn`, который локально использует `pre-commit`, — дрейф помечен, но `exit 0`); решение — только по коду выхода | `exit 1`; в stdout/stderr строки формата `FAIL: <сообщение>` или `FAIL [<тег>]: <сообщение>` и `DRIFT [ast-rule <файл>]: <сообщение>`; context-rot — только `WARN [context-rot]: missing path "<путь>" referenced in <файл>` |
| `ovd-stop-gate.sh` (Stop-хук; п. 8) | `exit 0` — молча (нет активного change или гейты зелёные) | `exit 2` + в stderr одна строка `STOP-GATE: change '<id>' не завершён:<список меток>` (метки: `validate-review`, `unchecked-tasks`, `typecheck`, `residual`, `tests`); кап последовательных блоков — 8 (`QWEN_CODE_STOP_HOOK_BLOCK_CAP`, вне него хук не повторяется); отсутствие `tasks.md` у активного change — тоже `unchecked-tasks` (fail-closed) |
| `scripts/ovd/hooks/pre-commit` | `exit 0`; при активном change с `review.xml` в stderr печатается служебная строка xmllint (`… validates`); docs-only и пустой staged проходят без `review.xml` молча только при отсутствии кода в staged и отсутствии `tasks.md` у активного change (либо `skip_specs: true`); иначе валидатор требует `review.xml` при `hasTasks || hasStagedCode` (листинг валидатора — п. 4 выше) | `exit 1`; теги в stdout/stderr: `FAIL [base]` (нет `BASE_REF` в CI; не-коммит `BASE`; `WARN [base]` — HEAD как база), `FAIL [index]` (частичный стейджинг), `FAIL [change]` (2+ активных changes; `WARN [change]` — load-invalid исключён из авто-определения), `FAIL [targets.txt]` (нет списка / не покрыт), `FAIL [residual]`, `FAIL [typecheck]`, `FAIL [tests]` (`FAIL [hidden-tests]` — только если блок п. 12 добавлен в хук) — плюс строки вызываемых скриптов (`FAIL: …`, `DRIFT […]`, коды 0/1/≥2 `RESIDUAL_CMD`) |
| `ovd-run-tests-with-trace.mjs` | `exit 0`; `test-trace.jsonl` удалён | провал — ненулевой код выхода тестовой команды (скрипт пробрасывает его; `1`, если записи junit есть, но команда завершилась с `0`; `1` — если процесс убит сигналом вне обёртки, close code `null`: в trace пишется `exit_code: 1`, скрипт выходит с `1`), `124` (таймаут), `130`/`143` (SIGINT/SIGTERM), `127` (сам shell не запустился — spawn error). Провал фиксируется в `test-trace.jsonl` (см. ниже) |
| Cloudflare `security-audit` (`diff-review`, гейт `gate.cjs`) | `exit 0`; артефакты в переданном `OUT` (конвенция руководства — `.tmp/security-audit/`): `review-result.json` с полями `findings[].severity` ∈ `critical`, `high`, `medium`, `low`, `confidence` ∈ `high`, `medium`, `low`, `change` ∈ `introduced`, `reopened`, `exposed`; `review-comment.md`, SARIF | `1` — есть блокирующие находки; `2` — ревью **не выполнено** (отсутствует/битый вывод ревьюера — не путать с «чисто»); `3` — среди блокирующих находок ни одна не имеет `confidence: high` (нужен verdict-check: `confirmed`, `refuted`, `unclear`); `4` — diff-бюджет покрыт не полностью |
| Semgrep (`semgrep scan --config .semgrep/ --metrics=off --disable-version-check --error --json`, вывод в `.tmp/semgrep/`) | `exit 0` — чисто; JSON `results[]` с `check_id`, `path`, `start.line`, `extra.message`, `extra.severity`, `extra.fingerprint`; SARIF 2.1.0 | `exit 1` — находки при `--error`; `2` — фатальная ошибка (наблюдалось: несуществующий target; на 1.190.0 в «доковых» сценариях кодов `3/4/5` также воспроизводился `2`/`7` — см. спайк Раздела 7.3); `4/5/7/8` — правило/конфиг/язык (наблюдалось `7` для битого/отсутствующего YAML); `13` — API key; любой другой ненулевой — **fail-closed**, не «чисто» |
| OSV-Scanner (`osv-scanner scan source -r . --format json --output-file .tmp/osv/report.json`) | `exit 0` — чисто; JSON `results[].source.{path,type}`, `packages[].package.{name,version,ecosystem}`, `packages[].groups[].ids` (по образцу копии [113](08_istochniki.md#src-113); `purl`/`aliases`/`max_severity` копией не гарантированы); SARIF/SPDX/CycloneDX | `exit 1` — уязвимости; `127` — общая ошибка. Наблюдалось: ошибка записи `--output-file` при несозданном родительском каталоге — stderr `failed to create output file: open .tmp/osv/report.json: no such file or directory` (лечится `mkdir -p` из п. 15). Различать их по stderr, не по коду; `128` — пакеты не найдены (fail-closed по умолчанию; `--allow-no-lockfiles` — наблюдалось в CLI 2.8.0, в копиях док не описан — делает fail-open); `129–255` — зарезервированы; любой другой ненулевой — **fail-closed** |
| `openspec status --all --json` | JSON вида `{ "changes": [ { "changeName": "<id>", ... }, ... ] }` — корневое поле `changes`, элемент идентифицируется по `changeName` (см. `getStatusAll` в `ovd-validate-review.mjs`); флаг `--all` документирован в CLI-справке [[9](08_istochniki.md#src-9)] — и в примерах, и в таблице опций `status` («Report every active change, sorted by name») — и подтверждён локально на 2.4.1 и контрактом agent-contract §4.4 [[117](08_istochniki.md#src-117)] | `ENOENT` → CLI отсутствует; ненулевой `exit` при валидном stdout → load-invalid change: элемент `{ "changeName", "status": [diagnostics] }` без массива `artifacts`, конверт полный, sweep продолжается, exit 1 (agent-contract [[117](08_istochniki.md#src-117)] §4.4) — валидатор печатает `WARN: N change(s) failed to load …` и пропускает такие changes |
| `review.xml` | строгий формат `ovd-review.xsd`: корень `<review status="READY\|NEEDS_REVISION">`, `<requirement req_id="REQ-XXX" covered="true\|false\|n/a">` (`n/a` — только для REMOVED/RENAMED-дельт, READY не блокирует), `<finding severity="CRITICAL\|MAJOR\|MINOR">` вложенно в `<requirement>` (без лимита) или top-level после всех `<requirement>` и перед `<verdict>` (для конфликтов вне конкретного REQ; **не более 2 top-level** — XSD `maxOccurs="2"`, смежные дефекты группируются в один finding; валидатор дублирует кап и запрещает `READY` с нулём `<requirement>` вне `skip_specs`), `<verdict>` | `xmllint`/`ovd-validate-review.mjs` блокируют: `verdict=READY` при `CRITICAL` (в любой позиции)/`covered="false"`/`covered="n/a"` вне REMOVED/RENAMED-секций, рассинхрон `status`≠`<verdict>`, лишние/отсутствующие `REQ-XXX`, отсутствие `specs/` у change без `skip_specs: true` |

   Схема **`test-trace.jsonl`** (JSONL, по одному объекту в строке; создаётся только при провале, максимальные объёмы полей закреплены в скрипте):

```text
// запись на конкретный упавший тест (из JUnit XML):
{ "test_id": "<classname>::<name>", "status": "FAIL", "observed": "<сообщение>", "stack": "<до 1500 символов>", "timestamp": "<ISO8601>" }
// запись на провал без JUnit-детализации:
{ "test_id": "test-suite", "status": "FAIL", "exit_code": <int>, "timed_out": <bool>, "tail_stderr": "<до 1500 символов>", "tail_stdout": "<до 1500 символов>", "timestamp": "<ISO8601>" }
// exit_code всегда int: 124 — таймаут (дочерний убит SIGKILL, close code null нормализован в 124);
// 130/143 — прерывание по SIGINT/SIGTERM, тогда дополнительно поле "signal": "SIGINT"|"SIGTERM"

```

> Правила для генерируемых агентом скриптов: не читать поля, которых нет в контракте; молчаливый `exit 0` считать успехом без дополнительного «чтения глазами»; при `exit 1` разбирать только префиксы `FAIL `/`DRIFT `/`WARN `. Оценки объёма (`test-trace.jsonl` — единицы–десятки записей; `openspec status --all --json` — десятки изменений) служат сигналом: большой вывод фильтруется в скрипте, а не переносится в чат.

14. Создайте каталог Semgrep-правил **`.semgrep/`** — это конфигурация отдельного инструмента, к OpenSpec она отношения не имеет (воркфлоу может вызывать Semgrep, но его правила и конфиги живут вне `openspec/`). Сюда кладутся собственные YAML-правила и при необходимости готовые наборы от известных компаний (`gitlab-org/security-products/sast-rules`, `elttam/semgrep-rules`, таблица 7.3); правила из внешнего реестра Semgrep (`p/default`, `p/security-audit`) сюда не копируются, см. Раздел 7.3.

```bash
mkdir -p .semgrep
cat > .semgrep/README.md <<'EOF'
# Semgrep rules

Собственные YAML-правила проекта + при необходимости готовые наборы
(см. таблицу 7.3 раздела 7). Это конфиг Semgrep, не артефакт OpenSpec.
Запуск: `semgrep scan --config .semgrep/ --metrics=off --disable-version-check --error`.
Правила из реестра Semgrep (`p/default`, `p/security-audit`) сюда не копируются.
EOF
cat > .semgrep/no-eval.yml.example <<'EOF'
rules:
  - id: forbid-eval
    languages: [javascript, typescript]
    severity: ERROR
    message: "Do not call eval() on untrusted input"
    pattern: eval(...)
  - id: forbid-eval-py
    languages: [python]
    severity: ERROR
    message: "Do not call eval() on untrusted input"
    pattern: eval(...)
EOF
```

Скопируйте пример под проект (суффикс `.example` намеренный — тот же приём, что в `openspec/ast-rules/`: заготовка проходит гейт до появления реальных правил):

```bash
cp .semgrep/no-eval.yml.example .semgrep/no-eval.yml
```

> Пока в `.semgrep/` нет ни одного `*.yml`, команду Semgrep с этим `--config` не запускают: пустой набор правил означает «не проверено», а не «чисто».

15. **Опциональные SAST/SCA-проверки (кандидаты в жёсткий гейт, Раздел 7).** В проекте они пока не встроены; при подключении используйте fail-closed обёртки и вывод только в `.tmp/semgrep/` и `.tmp/osv/` (каталог `.tmp/` уже игнорируется). **`mkdir -p` обязателен:** OSV-Scanner не создаёт родительский каталог `--output-file` и падает с `exit 127` (`failed to create output file`), Semgrep каталог создаёт сам, но единый `mkdir` снимает вопрос:

```bash
mkdir -p .tmp/semgrep .tmp/osv

# Semgrep: локальные правила, staged/diff или весь проект; --error обязателен.
# rc-захват через ||: в CI-шеллах с set -e голый `cmd; rc=$?` умирает до разбора кода
rc=0
semgrep scan --error --config .semgrep/ --metrics=off --disable-version-check \
  --json --output .tmp/semgrep/report.json . || rc=$?
[ "$rc" -eq 0 ] || { echo "Semgrep: exit $rc (1 = findings, other = scanner failure)"; exit "$rc"; }

# OSV-Scanner: отдельный CI-job после установки зависимостей (rc-захват через || — см. комментарий выше)
rc=0
osv-scanner scan source -r . --format json --output-file .tmp/osv/report.json || rc=$?
[ "$rc" -eq 0 ] || { echo "OSV-Scanner: exit $rc (1 = findings, !=0/1 = scanner failure)"; exit "$rc"; }
```

Находки (`exit 1`) разбираются через `/ovd-fix-findings` как внешний сигнал Self-Debug; любой другой ненулевой код — ошибка сканера (блокировка и исправление команды/окружения), а не «чисто». Для приватных проектов: `osv-scanner` по умолчанию отправляет имена/версии пакетов в OSV.dev — это осознанный egress; офлайн-базы и `--offline` контур не использует; подробности и ограничения — [7.3–7.4](07_bezopasnost.md#73-локальный-sast-semgrep) и [7.7](07_bezopasnost.md#77-стыковка-с-openspec-и-гейтами).

### Шаг 9. Smoke-test на scratch-копии каркаса

Тестовые коммиты делают п.6 и п.8 (коммит архивации), и HEAD-как-существующий-коммит нужен уже с п.3 (`BASE_REF=HEAD` должен быть коммитом), а к п.6–п.8 без него локальная база (`git log … targets.txt`) неопределима и `git merge-base <текущая ветка> HEAD == HEAD` даёт «слепой» coverage. Выполняйте smoke-test в отдельном scratch-репозитории — `git init /tmp/ovd-smoke` + копия каркаса + базовый коммит `git add -A && git commit -m ovd-scaffold` **до** включения хука (`git config core.hooksPath` из п.11 выполняйте после базового коммита — см. «Первый коммит каркаса» в Шаге 8); либо в основном репозитории сразу после коммита каркаса. Выполните в корне (после проверки удалите `fixtures/`, `openspec/changes/smoke-test/`, `openspec/specs/smoke/` (дельты смержены в specs при п.8 — их тоже надо убрать), `src/smoke.ts`, `src/a.ts`, `src/b.ts`, `src/probe.ts`, `qa-explore/reports/smoke-p8.md`, каталог `openspec/changes/archive/*-smoke-test`, если возврат п.8 не выполнялся, и откатите тестовые коммиты, включая коммит архивации п.8; `/tmp/targets.bak` остаётся только если п.7 прервался до возврата):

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
node --check scripts/ovd/hooks/ovd-check-proofs.mjs
bash -n scripts/ovd/hooks/pre-commit
bash -n scripts/ovd/hooks/ovd-stop-gate.sh
bash -n scripts/ovd/ovd-run-apply-loop.sh
# context-rot может выдать WARN прямо после установки, если не создан реестр внешних навыков — лекарство:
# сам реестр (Шаг 5, внешние навыки, п.6), он уже создан к этому моменту;
# mkdir — для файла лога ниже: без каталога .tmp/ редирект в .tmp/context-rot.log упадёт с rc != 0:
mkdir -p .tmp
# вывод во временный файл, а не в пайп: падение самого node (rc != 0) должно валить smoke,
# тогда как WARN — нет (контекст Шага 8: context-rot всегда exit 0, только WARN)
node scripts/ovd/hooks/ovd-check-context-rot.mjs > .tmp/context-rot.log 2>&1
rc=$?
if [ "$rc" -ne 0 ]; then echo "FAIL: ovd-check-context-rot.mjs завершился с кодом $rc"; exit 1; fi
grep 'WARN \[context-rot\]' .tmp/context-rot.log \
  && { echo "FAIL: context-rot видит отсутствующие пути из AGENTS.md"; exit 1; } || echo "context-rot OK"
xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd fixtures/review.xml
# review-bad.xml схемно ВАЛИДЕН (verdict/covered допустимы) — негатив по смыслу, не по XSD:
xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd fixtures/review-bad.xml
# Негатив XSD: covered="yes" вне перечисления — ожидаем ненулевой выход:
! xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd fixtures/review-xsd-bad.xml 2>/dev/null && echo "XSD negative test OK" || { echo "FAIL: XSD приняла covered=\"yes\""; exit 1; }
ast-grep --version

```

Для проверки негативного сценария создайте временный `change` (`openspec new change smoke-test --schema intent-driven` — обязательный флаг: без него `.openspec.yaml` получится `spec-driven` и проверка review.xml не сработает; самопроверка гейтов, техтерминал вне чатового маршрута OpenSpec), добавьте `specs/smoke/spec.md` (с `REQ-001`, `#### Scenario:` и текстом требования — иначе п.8 не сможет прогнать `openspec archive`), `tasks.md`, `targets.txt` с единственной строкой `src/smoke.ts` (файл пока не создаём — он появится в п.5), копию `fixtures/review-bad.xml` как `review.xml` и `proposal.md` с заполненной таблицей `Impact Map` (строка `update` на файл, который упомянут в `tasks.md`, например `| Foo.bar | src/smoke.ts | def | update | Изменение сигнатуры |`), затем запустите `OPENSPEC_CHANGE=smoke-test node scripts/ovd/hooks/ovd-validate-review.mjs` — скрипт должен завершиться с кодом `1`.

**Негативные тесты `Impact Map`** — в том же change замените `review.xml` на копию `fixtures/review.xml` (`verdict=READY`, чтобы блокировала только карта) и проверьте оба отказа карты (далее — проверки `targets.txt` и расширенные регрессии валидатора):

1. **Пустая `Impact Map`:** оставьте в секции `## Impact Map` файла `proposal.md` только шапку и строки с файловыми ссылками-плейсхолдерами `<...>` (ни одной валидной строки `create`/`update`/`migrate`) — `OPENSPEC_CHANGE=smoke-test node scripts/ovd/hooks/ovd-validate-review.mjs` должен завершиться с кодом `1` и вывести `FAIL [smoke-test]: Impact Map in proposal.md has no valid create/update/migrate targets`.
2. **Пропуск узла в `tasks.md`:** добавьте в `Impact Map` строку `| Foo.bar | src/unlisted.ts | call-site | update | Adapt signature |`, не упоминая `src/unlisted.ts` в `tasks.md`, — скрипт должен завершиться с кодом `1` и вывести `FAIL [smoke-test]: Impact Map target "src/unlisted.ts" (create/update/migrate) is missing from tasks.md`. Уберите строку — иначе проверки 4–5 не вернут `exit 0`.
3. **Негативные тесты `targets.txt` + `RESIDUAL_CMD`:**
   * **Нетронутый файл из `targets.txt`:** staged-код обязателен (без него `pre-commit` пропускает проверку `targets.txt` через `has_staged_code`), а `src/smoke.ts` появится только в п.5 — создайте пробник: `mkdir -p src && echo 'export const probe = 1;' > src/probe.ts && git add src/probe.ts`. Добавьте `src/unmodified.ts` в `openspec/changes/smoke-test/targets.txt` (кроме уже лежащей там `src/smoke.ts` — обе строки незакрыты) и запустите `OPENSPEC_CHANGE=smoke-test BASE_REF=HEAD bash scripts/ovd/hooks/pre-commit` → должен вернуть `exit 1` с `FAIL [targets.txt]`.
   * **Остаточное старое вхождение:** выполняйте ПОСЛЕ предыдущей проверки. Сначала удалите `src/unmodified.ts` из `targets.txt` (иначе раньше сработает `FAIL [targets.txt]` — блоки в хуке идут по порядку) и застейджьте `src/smoke.ts`, чтобы coverage-блок пропускался: `echo 'export const smoke = true;' > src/smoke.ts && git add src/smoke.ts` (п.5 просто перезапишет файл). Затем задайте `RESIDUAL_CMD="rg -q 'REQ-001' openspec/changes/smoke-test"` и запустите `pre-commit` → должен вернуть `exit 1` с `FAIL [residual]`.
4. **Расширенные тесты валидатора (регрессии против тихого ослабления гейта):**
   * **Буквенный REQ-ID:** замените в `specs/smoke/spec.md` `REQ-001` на `REQ-AUTH-1` (в секции `## ADDED Requirements`) и в `review.xml` (`covered="true"`) → `OPENSPEC_CHANGE=smoke-test node scripts/ovd/hooks/ovd-validate-review.mjs` должен вернуть `exit 0` (грамматика XSD и валидатора совпадает).
   * **Отсутствие `specs/`:** временно переименуйте каталог (`mv openspec/changes/smoke-test/specs openspec/changes/smoke-test/specs.bak`) → `exit 1` с `specs/ directory is missing`; верните обратно.
   * **`n/a` на ADDED:** поставьте `covered="n/a"` на REQ из секции `## ADDED Requirements` при `verdict=READY` → `exit 1`; перенесите то же требование в секцию `## REMOVED Requirements` спека → `exit 0`.
   * **REQ-ID в пояснении не создаёт требования:** добавьте в `specs/smoke/spec.md` над первым `##` строку `See REQ-OLD for the legacy flow.`, оставив заголовок `### Requirement: REQ-AUTH-1 …` и `review.xml` только с `REQ-AUTH-1` → `OPENSPEC_CHANGE=smoke-test node scripts/ovd/hooks/ovd-validate-review.mjs` должен вернуть `exit 0` (валидатор читает ID только из заголовков требований). Если при этом убрать ID из заголовка, но оставить в тексте — ожидается `exit 1` с `mentions REQ-XXX only in prose`.
   * **Вторая секция `## Impact Map` не ускользает от гейта:** добавьте в `proposal.md` ещё одну секцию `## Impact Map` с строкой `| Baz.qux | src/hidden.ts | def | update | second table |`, не упоминая `src/hidden.ts` в `tasks.md` → `exit 1` с `Impact Map target "src/hidden.ts" … is missing from tasks.md` и `WARN [impact-map …]: 2 секции`. Уберите секцию — снова `exit 0`.
   * **`parent_epic` с отступом читается:** в `proposal.md` поставьте ` parent_epic: no-such-epic` (ведущий пробел) → `exit 1` с `parent_epic "no-such-epic" not found` (без пробела та же проверка уже работает — отступ не должен превращать её в no-op).

5. **Позитивный end-to-end `pre-commit`** (ловит ложные срабатывания, которые пропускают негативные проверки). Сначала полный возврат состояния п.4 — иначе последующие exit-0 проверки и `openspec archive` в п.8 невозможны: в `proposal.md` удалите вторую секцию `## Impact Map` и строку `parent_epic` (или поставьте `parent_epic: null`); в `specs/smoke/spec.md` верните `REQ-001` (из `REQ-AUTH-1`), верните секцию `## ADDED Requirements` (если переносили в `REMOVED`) и уберите строку `See REQ-OLD …`. Затем в том же change: `targets.txt` = одна строка `src/smoke.ts`, `specs/smoke/spec.md` с `### Requirement: REQ-001 …` и `#### Scenario:`, `tasks.md` с `- [x] 1.1 Touch src/smoke.ts` и упомянутым `src/smoke.ts`, `review.xml` = `fixtures/review.xml`, `proposal.md` со строкой Impact Map на `src/smoke.ts`. Затем:

```bash
mkdir -p src && echo 'export const smoke = true;' > src/smoke.ts
git add src/smoke.ts openspec/changes/smoke-test
OPENSPEC_CHANGE=smoke-test TYPECHECK_CMD=true TEST_CMD='true' \
  bash scripts/ovd/hooks/pre-commit && echo "pre-commit positive test OK"   # ожидаем exit 0
```

6. **Регрессия локальной базы (без `BASE_REF`)** — сценарий «план → код → правки», в том числе при коммитах прямо в основную ветку (где `git merge-base <ветка> HEAD == HEAD` и одна merge-base не помогает): создайте `src/a.ts` и `src/b.ts`, допишите оба в `targets.txt` (там уже лежит первая строка `src/smoke.ts`; в отсортированном представлении гейта третьей строкой останется `src/smoke.ts`; в `tasks.md`/Impact Map их упоминать не нужно — валидатор проверяет только обратное включение), затем закоммитьте change целиком с обоими target-файлами (`src/a.ts`, `src/b.ts`), затем измените только `src/a.ts` (например, добавьте экспорт) и застейджьте **без нового коммита** (`git add src/a.ts`) — staged-код обязателен, иначе гейт coverage вообще не выполнится. Запуск `pre-commit` без `BASE_REF` должен вернуть `exit 0` — уже закоммиченный `src/b.ts` считается покрытым, потому что `BASE` берётся как коммит перед появлением `targets.txt`. Проверьте, что база действительно не `HEAD`:

```bash
# Коммит идёт через установленный хук (core.hooksPath) — закрываем env-оверрайдами,
# иначе в scratch-репозитории без package.json провалятся npx tsc / npm test из project-checks.env:
git add -A && OPENSPEC_CHANGE=smoke-test TYPECHECK_CMD=true TEST_CMD=true git commit -m "smoke: change + a/b"
echo 'export const a2 = 2;' >> src/a.ts && git add src/a.ts   # staged-правка без нового коммита
OPENSPEC_CHANGE=smoke-test TYPECHECK_CMD=true TEST_CMD=true bash scripts/ovd/hooks/pre-commit   # ожидаем exit 0: b.ts покрыт локальной базой
PLAN=$(git log --diff-filter=A --format=%H -1 -- openspec/changes/smoke-test/targets.txt)
echo "BASE = $(git rev-parse --verify -q "${PLAN}^")"   # != HEAD (для root-коммита — hash пустого дерева через || git hash-object -t tree /dev/null)
BR=$(git symbolic-ref --short HEAD); echo "merge-base $BR HEAD = $(git merge-base "$BR" HEAD)"   # == HEAD при работе в текущей ветке
git reset -q -- src/a.ts && git checkout -q -- src/a.ts   # возврат: дальше — без staged-кода в индексе
```

7. **Fail-closed `targets.txt`:** уберите список целей и из рабочего дерева, и из индекса при активном change со staged-кодом:

```bash
mv openspec/changes/smoke-test/targets.txt /tmp/targets.bak
echo 'export const t = 1;' > src/gate-probe.ts   # обязателен: без staged-кода блок 2 не срабатывает
git add src/gate-probe.ts   # НЕ git add -A: в индекс только артефакт теста
OPENSPEC_CHANGE=smoke-test TYPECHECK_CMD=true TEST_CMD=true bash scripts/ovd/hooks/pre-commit   # ожидаем exit 1
git reset -q -- src/gate-probe.ts && rm -f src/gate-probe.ts
mv /tmp/targets.bak openspec/changes/smoke-test/targets.txt   # возврат состояния самопроверки
```

Ожидается `FAIL [targets.txt]: missing openspec/changes/<id>/targets.txt` — отсутствие списка целей не является пропуском гейта. Порядок важен: `git rm --cached` без удаления файла оставил бы его в рабочем дереве, и проверка прошла бы по coverage, а не по отсутствию; без staged-кода блок вообще не выполняется (план коммитится раньше кода). Возврат состояния — точечный `git reset -- <файл>`, а не `git reset --hard`: hard-сброс стёр бы все незакоммиченные правки каркаса.

8. **Проверки после архивации (выполнять последними):** артефакты change уже закоммичены (п.6), поэтому архивируйте и фиксируйте перенос — иначе `git mv` при возврате не найдёт source, а валидатор не увидит staged-кода:

   ```bash
   openspec archive smoke-test --yes   # --yes обязателен неинтерактивно: CLI спрашивает «Proceed with spec updates?» и падает без stdin
   # коммит архива идёт через хук: в индексе только openspec/-пути (не код) — хук проходит,
   # но TYPECHECK/TEST всё равно исполняются — снова оверрайд:
   git add -A openspec/changes openspec/specs && TYPECHECK_CMD=true TEST_CMD=true git commit -m "archive: smoke-test"
   mkdir -p qa-explore/reports   # каталога нет в каркасе — его создаёт /qa-check, здесь нужен явно
   # staged-код при отсутствии активного change → exit 1 (важно: именно НОВАЯ правка,
   # иначе после коммита в индексе пусто и гейт не срабатывает):
   echo 'export const p8 = 1;' >> src/smoke.ts && git add src/smoke.ts
   node scripts/ovd/hooks/ovd-validate-review.mjs   # ожидаем exit 1: staged code with no active OpenSpec change
   git reset -q -- src/smoke.ts && git checkout -q -- src/smoke.ts
   # evidence-файлы коммитятся и при пустом индексе кода → exit 0:
   echo '# smoke evidence' > qa-explore/reports/smoke-p8.md && git add qa-explore/reports/smoke-p8.md
   node scripts/ovd/hooks/ovd-validate-review.mjs   # ожидаем exit 0
   git reset -q -- qa-explore/reports/smoke-p8.md
   ```

   Если smoke-test нужен дальше — верните его из архива (после коммита архивации файл отслеживается, `git mv` работает): `git mv openspec/changes/archive/<YYYY-MM-DD>-smoke-test openspec/changes/smoke-test` — layout архива плоский, `archive/YYYY-MM-DD-<name>/` (см. Раздел 4; фактическое имя — по выводу `openspec archive`). Не забудьте откатить и коммит архивации (см. преамбулу).

→ [Раздел 3b: внедрение в существующий проект (браунфилд)](03b_vnedrenie_brownfield.md) · [Список используемых источников](08_istochniki.md)


