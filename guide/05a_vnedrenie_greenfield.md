# 5a. Пошаговое внедрение в новый проект (гринфилд)

← [Содержание](../README.md#содержание)

> Глава описывает полный путь с нуля. Для **существующего** проекта артефакты создаются этим же порядком Шагов 1–9, а порядок подключения гейтов и работа с легаси — дельта в [разделе 5b](05b_vnedrenie_brownfield.md).

### Итоговая карта файлов в репозитории

```text
.
├── AGENTS.md                        # Правила для агентов (<= 200 строк)
├── QWEN.md -> AGENTS.md             # Симлинк для Qwen Code (Windows: копия)
├── THREAT-MODEL.md                  # Модель угроз для Cloudflare security-audit
├── README.md                        # Краткий обзор проекта (пишется вручную, каркасом не генерируется)
├── docs/                            # Полное руководство и происхождение внешних навыков
│   └── third-party-skills.md          # Реестр: апстрим, закреплённый коммит, лицензия, дата допуска (Шаг 5, внешние навыки, п.6)
├── .gitignore                       # Норматив ignore-правил — сам файл (Шаг 8, п. 2); targets.txt не исключать!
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
├── .qwen/                           # (Раздел 7: автономная реализация в Qwen Code)
│   ├── settings.json              # Подключение Stop-хука (Шаг 8, п.8)
│   ├── agents/goldfish-reviewer.md  # Read-only субагент для ревью спеков
│   ├── fork-profiles/ro-research.md # Read-only профиль для fork-исследований
│   ├── skills/                      # Симлинки openspec*/ (openspec update)
│   └── workflows/                   # Dynamic Workflows: openspec-feature.js — автономный конвейер (Раздел 7.3), README.md — включение
├── .claude/skills/                  # Симлинки openspec*/ (openspec update)
├── .code-proof/                     # Артефакты `/qa-check lean` (ignored; breeze/<run>/, flight/ — единый проект; replay.* живут только здесь)
├── .semgrep/                        # Semgrep-правила: свои YAML + README (+ *.example) — Шаг 8, п.14. Конфиг Semgrep живёт ВНЕ openspec/
├── .github/workflows/security.yml   # CI-джобы semgrep/osv-scanner/proof-audit (Раздел 4; proof-audit вызывает скрипт Шага 8, п. 7)
├── osv-scanner.toml.example         # Шаблон триажа OSV (Раздел 4)
├── openspec/
│   ├── config.yaml                  # Конфиг, rules и lifecycle.actions
│   ├── project-checks.env.example   # Шаблон обязательных TYPECHECK_CMD и TEST_CMD для pre-commit/CI
│   ├── project-checks.env             # Рабочая копия (коммитится; секреты сюда не пишут) — Шаг 8, п.10
│   ├── ast-rules/                   # Структурные AST-правила (+ негативные правила миграций)
│   ├── schemas/intent-driven/       # Схема фич + templates/ (proposal, spec, design, review.xml, tasks)
│   ├── proofs/                      # Git-tracked слепки доказательств `x-formal: breeze|flight` (норматив состава и директив — README каталога, Шаг 8, п. 7)
│   ├── specs/                       # Спецификации системы (после archive)
│   ├── changes/                     # Активные изменения (в каждом: targets.txt — список файлов, 1 строка = 1 путь)
│   └── changes/archive/             # Архив завершённых изменений
└── scripts/ovd/
    ├── ovd-run-apply-loop.sh             # Fallback-цикл apply для клиентов без Workflow tool (Раздел 7.4)
    └── hooks/
        ├── ovd-review.xsd                # XSD-схема для review.xml
        ├── ovd-validate-review.mjs       # Проверка review.xml и REQ-XXX
        ├── ovd-check-ast-rules.mjs       # Проверка AST-правил и негативных правил (конвенция forbid-*.{yml,yaml} / # max_matches: 0)
        ├── ovd-check-context-rot.mjs     # Аудит путей в AGENTS/CLAUDE/QWEN.md
        ├── ovd-check-proofs.mjs          # CI-проверка свежести openspec/proofs/ (не в pre-commit)
        ├── ovd-run-tests-with-trace.mjs  # Запуск тестов с таймаутом и трассой
        ├── ovd-load-env.sh               # Общий загрузчик project-checks.env (env=дефолты, окружение не перезатирается); его source-ят stop-gate / apply-loop / pre-commit
        ├── ovd-resolve-base.sh           # Единый резолвер BASE/START_REF; нормативная цепочка приоритета живёт только здесь, её зовут pre-commit / apply-loop / workflow (фаза B)
        ├── ovd-stop-gate.sh              # Stop-хук Qwen Code: не отпускает агента, пока гейты не зелёные (Раздел 7.4)
        └── pre-commit                    # Git-хук (имя задано Git)

```

> Артефакты каркаса из дерева выше лежат в этом руководстве как обычные файлы в каталоге [`guide/05/`](05/) — он зеркалит пути проекта (включая скрытые `.agents/`, `.qwen/`, `.semgrep/`). В Шагах 3–8 ниже вместо полных листингов даны ссылки на эти файлы; команды установки, подключения и пояснения остаются в тексте.

> Примечание (где что создаётся): `AGENTS.md`/`QWEN.md` и внешние навыки — Шаг 5–6; `ovd-*` и `qa-check` навыки — Шаг 5; схема, шаблоны и `config.yaml` — Шаг 4 и Шаг 3; скрипты гейтов (`ovd-check-ast-rules.mjs` — Шаг 7, п.3, остальные — Шаг 8), `pre-commit`, `ovd-stop-gate.sh`, `ovd-run-apply-loop.sh`, `openspec/proofs/` и `project-checks.env` — Шаг 8; `.qwen/agents/goldfish-reviewer.md`, `.qwen/fork-profiles/ro-research.md`, `.qwen/workflows/*` — Раздел 7, `.qwen/settings.json` — Шаг 8, п.8. Артефакты CI безопасности (`.github/workflows/security.yml`, `osv-scanner.toml.example`) подключаются [Разделом 4](04_bezopasnost.md) — вне Шагов 1–9 этой главы; job `proof-audit` вызывает скрипт Шага 8, п. 7. Файлы `README.md`-заглушки (`openspec/specs/`, `openspec/changes/` — Шаг 8, п.1; `openspec/ast-rules/` — Шаг 7, п.1; `openspec/proofs/` — Шаг 8, п.7; `.semgrep/` — Шаг 8, п.14; `.qwen/workflows/` — Раздел 7.3) фиксируют наличие каталогов в git. Нормативы содержимого файлов каркаса не пересказываются в главах: состав слепков доказательств и формат директивы `INPUT.md` заданы в `openspec/proofs/README.md` (Шаг 8, п. 7), полный набор ignore-правил (артефакты тестов и сборки, `baseline.json` и отчёты `security-audit`, QA/Lean-артефакты, scratchpad `.tmp/`) — в файле каркаса `.gitignore` (Шаг 8, п. 2; см. также правила 7–8 и 11–12 в `AGENTS.md` — Security Gate, Batched Read-Only Execution, Browser-First QA Evidence, Selective Formal Proofs — и Раздел 7.6), требования к файлу fork-профиля — в комментариях `.qwen/fork-profiles/ro-research.md`.

### Механизмы кастомизации OpenSpec

Каркас не переписывает OpenSpec и не строит рядом второй процесс: всё, что отличает наш цикл от апстримного (quickstart-цикл апстрима — пять шагов [[1](08_istochniki.md#src-1)], см. также раздел 6; «девять шагов» — нумерация Шагов 1–9 этой главы; гейт `verdict=READY`, `Impact Map`, Coverage Map, `targets.txt`), подключено штатными механизмами кастомизации [[4](08_istochniki.md#src-4)]. Таблица ниже — карта «механизм ↔ где настроен в этой главе»; как это выглядит в работе, описано в [разделе 6](06_praktika.md).

| Механизм (docs) | Что кастомизирует | Где настроен в этой главе |
| :--- | :--- | :--- |
| **Profiles** (`openspec config profile`) | какие workflow установлены | Шаг 2: шесть core-навыков + роутер; дополнительно включаем optional `verify` и `bulk-archive` |
| **Schemas** (`openspec schema fork`) | артефакты, порядок, шаблоны | Шаг 2: форк `intent-driven`; Шаг 4: доработка `schema.yaml` и шаблонов — условный `design.md` (как в spec-driven) + наш артефакт `review.xml` между `specs`/`design` и `tasks`; шаблоны с `parent_epic`, REQ-XXX, Coverage Map |
| **`config.yaml: context`** | инструкции в каждый запуск workflow | Шаг 3: LSP-first, REQ-XXX, Test Integrity, Self-Debug |
| **`config.yaml: rules.<artifact-id>`** | как писать конкретный артефакт | Шаг 3 (`rules`): `proposal` (`parent_epic`), `specs` (codeguard, дельта-формат), `design` (условность), `review` (XSD), `tasks` (Coverage Map) |
| **`config.yaml: operations.apply/archive.guidance`** | поведение агента во время apply/archive | Шаг 3: codeguard перед правкой, сверка `git status`, после задач — `/openspec-verify-change` + `ocr` + `security-audit diff-review`; bulk-archive — эпики, `skip_specs` — изменения без дельт спеков |
| **`lifecycle:` actions + triggers** | дискретные шаги на контрольных точках (6 встроенных хуков + кастомные `custom.*`, modes `auto`/`suggest`) | Шаг 3: `verify-review-ready` @ `change.apply.before`, `check-untracked-edits` @ `change.archive.before` |
| **Presets** (`openspec preset`, config `presets:`) | перенос сетапа между проектами | Опция, примечание к Шагу 2: публикация `schemas/` как preset-коллекции вместо копирования |

Навыки `ovd-clarify`, `ovd-goldfish-review`, `ovd-blind-regeneration`, `ovd-fix-findings`, `ovd-spec-completeness`, `ovd-route-task`, а также внешние `codeguard`, `security-audit`, `open-code-review-delegate` лежат в `.agents/skills/` (Шаг 5) и вызываются **как отдельные шаги**: в `config.yaml` часть из них названа в `context`/`rules`/`operations.*.guidance` (строки 3–5 таблицы), остальные — по `AGENTS.md`, автономным конвейером `/openspec-feature` (workflow Qwen Code, не навык OpenSpec; [Раздел 7.2–7.5](07_orkestraciya.md)) или вручную по маршрутам [Раздела 6](06_praktika.md).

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

> **Playwright CLI и Lean (для `/qa-check` и `/qa-check lean`, Раздел 3).** По умолчанию Playwright CLI работает headless; с токеном `headed` навык открывает **системный Google Chrome** в видимом окне (`--browser=chrome --headed`) [[81](08_istochniki.md#src-81), [82](08_istochniki.md#src-82)]. Для формальной верификации `code-proof` нужны `elan` (Lean 4), `bash`, `python3 ≥ 3.11`, `git`, `jq` (апстрим перечисляет `jq` среди требований для всех lane — `prerequisites.json: required: true`; в нашем контуре фактические потребители — скрипты `flight`: `scripts/cdb-oracle-pin.sh` и `WARN`-проба в `preflight.sh`; для lane `flight` — дополнительно `uv`, `go` (это требования контура руководства, а не апстрима: в пинах `prerequisites.json` у `go` стоит `required: false`, а `uv` там отсутствует вовсе)); установка `elan`:
> ```bash
> curl https://elan.lean-lang.org/elan-init.sh -sSf | sh   # URL из prerequisites.json снапшота (Раздел 3.1); разовое обращение к доверенному установочному скрипту — при строгих политиках сначала скачать, сверить контрольную сумму, затем выполнить
> ```
> Для первого `flight` нужна сеть (Lake скачивает зависимости); `breeze` офлайн после установки Lean. `flight` поверх того требует **Linux с рабочей systemd user session и делегированными cgroup v2** (`memguard.sh --probe`, иначе `preflight.sh --lane flight` даёт STOP и `PREFLIGHT OK` не появится — на macOS доступен только `breeze`), `uv` либо иначе закреплённая сборка Python для reference-оракула (само отсутствие `uv` — не STOP: preflight ищет закрепление через PATH и uv-инсталлы, а STOP даёт, когда закреплённая сборка не найдена ни там, ни там; см. также §3.1), `go` для pin-tools шага 6 (в `prerequisites.json` — `required: false`; как и `uv`, это requirement flight-контура руководства, а не апстрима) и reference-оракул языка (для C/C++ — бинарь `clang` по умолчанию берётся из PATH, а закрепляется его версия через `compile_commands.json`/`oracle.toml` — вывод `cdb-oracle-pin.sh`); `cert` не используется вовсе. Навыки `qa-check`, `playwright-cli` и `code-proof` ставятся на Шаге 5.

> **SAST/SCA и входной контроль навыков (Раздел 4).** Проверено 2026-12-21: `semgrep 1.190.0` (LGPL-2.1-only), `osv-scanner 2.8.0` (Apache-2.0). Установка:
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
> Semgrep запускается **только по локальным YAML-правилам** (`--config .semgrep/`, `--metrics=off`, `--disable-version-check`): свои правила или готовые наборы (`gitlab-org/security-products/sast-rules`, `elttam/semgrep-rules`) — см. раздел [4.3](04_bezopasnost.md#43-локальный-sast-semgrep). Правила из реестра Semgrep не вендорятся [[109](08_istochniki.md#src-109)]; `.semgrep/` — конфиг самого Semgrep, не артефакт OpenSpec. Используется только локальный **Semgrep CE** (intraprocedural SAST внутри одной функции и локальные regex/pattern-правила); опционально подключается встроенный локальный `semgrep mcp` без аккаунта и токена (см. раздел [4.3](04_bezopasnost.md#43-локальный-sast-semgrep)). OSV-Scanner по умолчанию отправляет имена/версии пакетов в OSV.dev — в приватных проектах это осознанный egress. `@safeskill/cli` — опциональный внешний инструмент (не навык проекта), только для публичных/некорпоративных навыков; для приватного кода — локальный протокол допуска (Шаг 5, Раздел 4).

> **Официальные способы установки OpenSpec** [[54](08_istochniki.md#src-54)]: помимо npm есть standalone-бинарник без Node.js (`curl -fsSL https://openspec.dev/cli/install.sh | sh` на macOS/Linux, `irm https://openspec.dev/cli/install.ps1 | iex` на Windows), Homebrew (`brew install openspec`) и Nix (`nix profile add github:Fission-AI/OpenSpec`). В гайде фиксируем npm-версию `2.4.1` ради воспроизводимости. `openspec update` проверяет новую версию CLI и обновляет установленные навыки (навыки сами по себе не обновляются); для standalone также есть `openspec install` — перевод с npm на standalone без переинициализации проектов.

2. Установите **`ripgrep`**, **`xmllint`**, **`ast-grep`** и **`jq`** (`jq` ставится попутно: апстрим `code-proof` требует его для всех lane (`prerequisites.json: required: true`, README «all lanes»), скрипты навыка читают им JSON (`preflight.sh` пробивает его как `WARN`, `scripts/cdb-oracle-pin.sh` — обязательный потребитель, Linux/`flight`); собственные гейты каркаса (pre-commit/хуки) его не используют, но он нужен в CI-примерах фолбэк-контура — разбор вердикта гейта через `jq` (см. Раздел 7.4); flight на macOS недоступен):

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

> Дальнейшие отличия внедрения в существующий проект (инвентаризация, волновое подключение гейтов, легаси-миграции, baseline) — [раздел 5b](05b_vnedrenie_brownfield.md).

> **Перенос сетапа между проектами:** каталоги `openspec/schemas/` с готовым `intent-driven` можно публиковать как **preset-коллекцию** (репозиторий с `schemas/` и `presets/`, подключение `openspec preset add <name> <repo>` — git-ссылка в поле `presets:` конфига пинуется `sha`, актуализация `openspec preset update`) [[9](08_istochniki.md#src-9)] — тогда новые проекты получают тот же набор схем и артефактов одной ссылкой вместо ручного копирования каркаса.

### Шаг 3. Настройка `openspec/config.yaml`

Замените содержимое `openspec/config.yaml` целиком [[5](08_istochniki.md#src-5)] — файл лежит в каркасе: [openspec/config.yaml](05/openspec/config.yaml). Состав: `schema: intent-driven`, `skillsScope: project`, шесть мандатов `context`, `rules` по всем артефактам схемы (`proposal`/`specs`/`design`/`review`/`tasks`), `operations.apply`/`operations.archive` guidance и `lifecycle` с действиями `verify-review-ready` (триггер `change.apply.before`, mode `auto`) и `check-untracked-edits` (триггер `change.archive.before`, mode `suggest`).

> **YAML-нюанс:** значения, содержащие `: `, берите в двойные кавычки (см. `rules.proposal`, `rules.review` — правило `covered='n/a'` с `"- FROM:"`/`"- TO:"` — и `operations.apply.guidance`). Без кавычек YAML прочитает их как вложенные ключи, и невалидные поля будут проигнорированы — правило `proposal` и `guidance` для `apply` до агента не дойдут; невалидные поля не валят команду и отбрасываются с предупреждением [[5](08_istochniki.md#src-5)] (канал — `console.warn` при разборе конфига любой командой, файл — `src/core/project-config.ts` — детали по исходникам апстрима, офлайн-копией не покрыты; в установленной сборке 2.4.1 соответствующий код — `dist/core/project-config.js`, проверено локально; жёсткого отказа нет), а потребляются эти поля через `openspec instructions`, не через сам `openspec update`.

> **Перенос зависимости вперёд:** плейсхолдер `BASE=$(bash scripts/ovd/hooks/ovd-resolve-base.sh <change-id>)` (здесь, в шаблоне `tasks.md` п. 4.6, в правиле 5 `AGENTS.md` Шага 6 и в навыке `ovd-spec-completeness`) ссылается на резолвер, который создаётся только на Шаге 8, — строку оставляем как есть; фактический `BASE` резолвит `ovd-resolve-base.sh` (единственный норматив цепочки приоритета), а не `pre-commit` инлайн; порядок шагов менять не нужно (та же оговорка — в примечании к Шагу 5 про скрипты навыков).

### Шаг 4. Настройка схемы `intent-driven` и шаблонов

Схемы и артефакты настраиваются штатными средствами кастомизации OpenSpec [[4](08_istochniki.md#src-4)].

#### 4.1. Файл `openspec/schemas/intent-driven/schema.yaml`

Файл целиком: [schema.yaml](05/openspec/schemas/intent-driven/schema.yaml). Граф: `proposal → {specs, design} → review → tasks` (`specs` и `design` ветвятся от `proposal`, `review` требует только `[specs]`), `apply.requires: [tasks]`; `review` генерирует `review.xml` по шаблону п. 4.5 и гейтится XSD; условность `design` задана его полем `instruction`.

`design` повторяет семантику встроенной схемы `spec-driven` [[57](08_istochniki.md#src-57)]: артефакт объявлен в графе (`requires: [proposal]`), но **условный** и в `review.requires: [specs]` не входит — иначе у change, пропустивших `design`, `review` оставался бы `blocked`, а `isPlanningComplete` — `false` (CLI не блокирует напрямую, проверено локально на 2.4.1; условность зафиксирована и в правиле `design` `config.yaml`). Его `instruction` помечает его опциональным («create only if…»), и навыки `propose`/`ff` пропускают его, объявив пользователю: зависимости — enablers, not gates (почти дословно из инструкции навыка `propose` — `skills/openspec-propose/SKILL.md` в исходниках OpenSpec, офлайн-копией не покрыто). Статус `skipped` CLI резервирует за `skip_specs` (для `specs`), поэтому пропуск `design` — решение агента по `instruction`, а не состояние в графе.

**Важное различие для `specs/`** [[56](08_istochniki.md#src-56)]: навык `/openspec-archive-change` перед переносом в архив сначала синхронизирует дельта-спецификации в `openspec/specs/` (через `/openspec-sync-specs`; CLI-мердж `openspec archive` — maintenance mode [[9](08_istochniki.md#src-9)]). Отсюда три маршрута архивации:

* **Дельта-формат** (`## ADDED/MODIFIED/REMOVED/RENAMED Requirements`, `### Requirement:`, `#### Scenario:`) — штатный путь: `/openspec-archive-change` валидирует и смержит дельты в `openspec/specs/<capability>/spec.md`.
* **Change без дельт вовсе** (рефакторинг, tooling, docs) — задайте **`skip_specs: true`** в `openspec/changes/<id>/.openspec.yaml`: `openspec validate` принимает ноль дельт, а артефакты, генерирующие `specs/`, считаются выполненными (в `openspec status`/`view` артефакт помечается `skipped` — проверено локально на 2.4.1; копией не покрыто). Поле нельзя задавать, если файлы в `specs/` уже есть — это ошибка валидации.
* **Свободные REQ-XXX без `#### Scenario:`** в существующих `specs/` (наследие до дельта-формата) — `skip_specs` недоступен (файлы есть), поэтому остаётся CLI-обход `openspec archive <id> --skip-specs --no-validate` (в CLI-справке `--no-validate` описан как «Skip validation. Archive asks you to confirm first, and -y answers it», а в выводе `archive` помечен «not recommended»); надёжнее мигрировать такие файлы в дельта-формат.

Если REMOVED-дельта опустошает capability, удаление главного спека при архивации требует `retire_capabilities: true` в том же `.openspec.yaml` (удаление восстанавливаемо только из git — это осознанно оставлено автору change).

#### 4.2. Шаблон `openspec/schemas/intent-driven/templates/proposal.md`

Замените стандартный шаблон OpenSpec целиком: `parent_epic` в первой строке, замысел, обязательная таблица `Impact Map` со всеми найденными потребителями (заполняется трёхслойным поиском до генерации `tasks.md`), явные границы и раздел о целостности тестов.

Шаблон целиком: [templates/proposal.md](05/openspec/schemas/intent-driven/templates/proposal.md).

#### 4.3. Шаблон `openspec/schemas/intent-driven/templates/spec.md`

Дельта-спецификация с `REQ-XXX` и `#### Scenario:` — навык `/openspec-archive-change` смержит её в `openspec/specs/<capability>/spec.md` (CLI-мердж — maintenance mode, см. примечание к Шагу 4.1; формулировка — в `openspec archive --help` установленной сборки и в CLI-справке [[9](08_istochniki.md#src-9)], issue #2033). Перед `openspec validate` удалите неиспользуемые секции-примеры `## MODIFIED/REMOVED Requirements` (шаблон содержит только их; `## RENAMED Requirements` при необходимости добавьте сами): CLI парсит заголовки даже внутри HTML-комментариев.

Шаблон целиком: [templates/spec.md](05/openspec/schemas/intent-driven/templates/spec.md).

#### 4.4. Шаблон `openspec/schemas/intent-driven/templates/design.md`

Создайте файл целиком; структура повторяет встроенный шаблон `spec-driven` [[57](08_istochniki.md#src-57)] с двумя надстройками — отсылка к `codeguard` для решений на границах доверия и явное условие пропуска (ALIGN с полем `instruction` из Шага 4.1).

Шаблон целиком: [templates/design.md](05/openspec/schemas/intent-driven/templates/design.md).

#### 4.5. Шаблон `openspec/schemas/intent-driven/templates/review.xml`

Шаблон целиком: [templates/review.xml](05/openspec/schemas/intent-driven/templates/review.xml).

#### 4.6. Шаблон `openspec/schemas/intent-driven/templates/tasks.md`

Замените стандартный шаблон и оставьте «Coverage Map» в самом конце файла:

Шаблон целиком: [templates/tasks.md](05/openspec/schemas/intent-driven/templates/tasks.md) — Implementation, Merge-Readiness Verification, затем Coverage Map & Verification Receipt.


#### 4.7. Проверка схем

Команды выполняются из корня проекта — каталога, содержащего `openspec/`; в OpenSpec 2.4.1 группа `openspec schema` помечена как экспериментальная.

```bash
openspec schema validate intent-driven

```

### Шаг 5. Установка локальных навыков в `.agents/skills/`

Создайте локальные навыки проекта в `.agents/skills/<имя-навыка>/SKILL.md` (его читают клиенты из списка Supported Tools — Qwen Code, Gemini CLI, OpenCode, Claude Code, Codex и др.) [[3](08_istochniki.md#src-3)]: 6 базовых `ovd-*` и `qa-check`. Собственные навыки проекта используют префикс `ovd-` (openspec-verified development — имя руководства) — он отделяет их от генерируемых `openspec-*` и сторонних (`codeguard`, `security-audit`, `open-code-review-delegate`, `playwright-cli`, `code-proof`). Единственное имя с префиксом `openspec-` вне этого пространства — `/openspec-feature`: это не навык, а workflow Qwen Code в `.qwen/workflows/` (Раздел 7), поэтому `openspec update` его не перезаписывает; при коллизии с будущей поставкой апстрима переименуйте в `ovd-feature`. Документированное исключение из префикса — `qa-check` (команда `/qa-check` задана интерфейсом навыка) и его режимы `/qa-check lean` и `/qa-check headed`; это явно оговорено в Разделе 3. Навыки ссылаются на скрипты из `scripts/ovd/hooks/` — эти файлы появятся на Шагах 7–8 (`ovd-check-ast-rules.mjs` — Шаг 7, п.3, остальные — Шаг 8); порядок шагов менять не нужно.

1. **`.agents/skills/ovd-clarify/SKILL.md`**

Файл целиком: [ovd-clarify/SKILL.md](05/.agents/skills/ovd-clarify/SKILL.md).

2. **`.agents/skills/ovd-goldfish-review/SKILL.md`**

Файл целиком: [ovd-goldfish-review/SKILL.md](05/.agents/skills/ovd-goldfish-review/SKILL.md).

3. **`.agents/skills/ovd-spec-completeness/SKILL.md`**

Файл целиком: [ovd-spec-completeness/SKILL.md](05/.agents/skills/ovd-spec-completeness/SKILL.md).

4. **`.agents/skills/ovd-blind-regeneration/SKILL.md`**

Файл целиком: [ovd-blind-regeneration/SKILL.md](05/.agents/skills/ovd-blind-regeneration/SKILL.md).

5. **`.agents/skills/ovd-fix-findings/SKILL.md`**

Файл целиком: [ovd-fix-findings/SKILL.md](05/.agents/skills/ovd-fix-findings/SKILL.md).

6. **`.agents/skills/ovd-route-task/SKILL.md`** — роутер задачи по масштабу; для средних и крупных задач направляет в автономный конвейер `/openspec-feature` (Раздел 7), для 1–2 файлов — в ручной маршрут §6.1 (Раздел 6):

Файл целиком: [ovd-route-task/SKILL.md](05/.agents/skills/ovd-route-task/SKILL.md).

7. **`.agents/skills/qa-check/SKILL.md`** — браузер-first QA-навык `/qa-check` (advisory; необязательные ведущие токены `headed` и `lean`, второй подключает `code-proof`). Его полный разбор — в [Разделе 3](03_qa_check.md): интерфейс `/qa-check [lean] [headed] <текст>`, вывод `id`/`url`/`role`/`mode`, браузерная фаза — headless по умолчанию, реальный системный Chrome (`--browser=chrome --headed`) с токеном `headed`, — вердикт до чтения кода, отчёт SBTM/PROOF в `qa-explore/reports/` и отдельный формальный блок `code-proof` (`breeze`/`flight`) для `lean`.

Файл целиком: [qa-check/SKILL.md](05/.agents/skills/qa-check/SKILL.md).

#### Внешние навыки и инструменты (`CodeGuard`, `ocr`, `security-audit`, `playwright-cli`, `code-proof`)

Все команды ниже выполняйте **из корня проекта** (относительные пути `.agents/skills/...` иначе уйдут не туда); фиксированные пути `/tmp/<name>` — одноразовые копии, при параллельных установках на общей машине замените их на `mktemp -d`.

> **Почему `fetch --depth 1 origin <SHA>`, а не `clone --depth 1`:** shallow-клон без checkout берёт текущий HEAD ветки, то есть проверяемый в реестре коммит не фиксируется (проверено: `clone` даёт другой SHA). Fetch по полному SHA работает на GitHub (проверено на всех четырёх пинах, включая коммит `security-audit`, который уже не является HEAD ветки) и качает только нужный коммит. Если апстрим garbage-collect’ит объект и fetch по SHA падает (`couldn't find remote ref`) — это сигнал о допуске: сверьтесь с `sources/repositories.md`, выберите доступный тег/коммит, перечитайте навык и обновите запись в реестре, а не молча ставьте HEAD. Требуется Git ≥ 2.5 (проверено локально; офлайн-копией не покрыто); короткое сокращение в `fetch` не работает — только полный 40-символьный SHA.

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

* Сгенерируйте в корне проекта `THREAT-MODEL.md` (командой агенту `write a threat model file for this repository`) и проверьте его вручную — файл фиксирует реальных атакующих и границы доверия [[22](08_istochniki.md#src-22)]. Обязателен формат шаблона навыка (маркер `<!-- threat-model-format: 1 -->` под заголовком — требование шаблона: парсер поверхностей `paths:` сам маркер не читает): разделы `## System`, `## Principals`, `## Assets`, `## Wanted`, `## Not wanted`, `## Validation`, `## Surfaces`, `## Global invariants`, где каждая поверхность — заголовок `### S1 <name>` со строкой `- paths: <glob>` — только по ним `diff-review` сопоставляет изменённые файлы с поверхностями (иначе все файлы попадают «unmapped», и surface-логика молча не работает); каждая `Wanted`-запись указывает на поверхность, каждый инвариант — на место enforcement. Скелет в правильном формате — в файле каркаса по ссылке ниже; скопируйте его в корень проекта и замените placeholder'ы фактическими данными проекта. (Утверждения о формате парсера — маркер, `### S<n>`, `paths:`, лимит ≤250 строк — сверены по файлам пина `8304034d`; в `sources/` офлайн-копий самого навыка нет.)

Скелет целиком: [THREAT-MODEL.md](05/THREAT-MODEL.md).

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

5. **`code-proof` (Lean 4, lane `breeze` и `flight`)** — внешний навык для `/qa-check lean`; фиксируйте коммит и не коммитьте тяжёлые каталоги сборки (норматив ignore-правил — файл каркаса `.gitignore`, Шаг 8, п. 2):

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

> Каталоги внешних навыков не редактируются; версии, коммиты и происхождение — в `docs/third-party-skills.md` (создаётся в п. 6 ниже) и `sources/repositories.md`. В `code-proof` три lane (`breeze`, `flight`, `cert`); каркас использует только `breeze` и `flight`: `cert` требует Linux x86_64 и каталога `proofcert/`, а его утверждения (отсутствие UB в `Csem`) не замещаются более узкими lane. Ограничение зафиксировано в Разделе 3.

6. Создайте **`docs/third-party-skills.md`** — реестр происхождения, коммитов и лицензий внешних навыков. Он обязателен: протокол допуска (ниже) и правило 7 `AGENTS.md` требуют фиксировать коммит/версию, а `ovd-check-context-rot.mjs` иначе выдаёт `WARN [context-rot]: missing path "docs/third-party-skills.md" referenced in AGENTS.md`.

Шаблон реестра целиком: [docs/third-party-skills.md](05/docs/third-party-skills.md).

Заполните `<дата>` и при допуске нового навыка добавляйте строку (плюс `SHA-256`/`permalink` вердикта SafeSkill, если прогон делался).

7. Обновите генерируемые навыки и симлинки OpenSpec (сторонние и `ovd-*` навыки клиенты читают напрямую из `.agents/skills/`, `openspec update` их не регистрирует):

```bash
openspec update

```

#### Допуск сторонних навыков и SafeSkill (опционально, Раздел 4)

Любой новый сторонний навык перед добавлением в `.agents/skills/` проходит допуск (подробно — [4.2](04_bezopasnost.md#42-входной-контроль-навыков-safeskillio-и-локальный-протокол)):

1. Зафиксировать происхождение: репозиторий/источник, коммит или версию, дату, SHA-256; запись — в `docs/third-party-skills.md`.
2. Прочитать `SKILL.md` и **все** файлы навыка: скрипты, бинарники, referenced-документы, манифесты.
3. Проверить сетевые вызовы (`curl`/`wget`/fetch), чтение `.env`, `~/.ssh`, `~/.aws`, переменных окружения, `eval`/shell/`child_process`, установку пакетов.
4. Для **публичных/некорпоративных** навыков — опционально прогнать через SafeSkill.io (веб/API; `@safeskill/cli` — установщик/менеджер, сканирование им не документировано) и приложить `sha256`/`permalink`/вердикт; для **приватного кода** загрузка в облако запрещена. SafeSkill.io — единственное явное исключение из принципа 1 (раздел 4).
5. При обновлении — сравнить diff с допущенной версией и проверить новые файлы/сетевые адреса.
6. Записать решение о допуске; **никакой автоустановки** по ссылке или имени пакета — только фиксированный коммит/версия после проверки.
7. Обновлять регламентно: раз в квартал или при новой версии — повторная загрузка, сверка коммита/diff, новая запись (полный протокол — [4.2](04_bezopasnost.md#42-входной-контроль-навыков-safeskillio-и-локальный-протокол)).

Semgrep и OSV-Scanner — **не навыки**, а локальные CLI-инструменты из Шага 1: Semgrep-правила проекта держите в `.semgrep/` (это конфиг самого Semgrep, вне `openspec/`), а `osv-scanner.toml` — рядом с lock-файлом или в `--config`. `@safeskill/cli` не становится навыком проекта.

### Шаг 6. Создание `AGENTS.md` / `QWEN.md` и регламент аудита

Создайте файл `AGENTS.md` в корне репозитория (не более 200 строк); его полное содержимое — в файле каркаса по ссылке ниже (файл начинается с H2-раздела `## Engineering & OpenSpec Rules`, отдельный H1 не требуется). Для Qwen Code добавьте `QWEN.md` **симлинком** на тот же файл, чтобы правила не разъезжались:

```bash
ln -s AGENTS.md QWEN.md
```

*(На Windows без Developer Mode симлинк недоступен — создайте копию `cp AGENTS.md QWEN.md` и сверяйте оба файла в недельном аудите. `ovd-check-context-rot.mjs` читает оба имени.)*

Полное содержимое: [AGENTS.md](05/AGENTS.md) — 12 нумерованных правил (Deterministic `targets.txt` First … Selective Formal Proofs).

**Регламент аудита `AGENTS.md` / `QWEN.md` *(раз в неделю или после каждого спринта)*:**

* Проверить размер файла (не более 200 строк).

* Удалить устаревшие инструкции и битые пути к файлам (дополнительно к `ovd-check-context-rot.mjs`).

* Перенести редкие инструкции (деплой, специфические миграции) в отдельные навыки `.agents/skills/<name>/SKILL.md`.

### Шаг 7. Настройка структурных AST-привязок (`ast-grep`)

> **Граница с Semgrep (Раздел 4).** `openspec/ast-rules/*.yml` — это привязки **спек-код**: позитивные/негативные проверки существования символов и дрейфа `REQ-XXX` (обрабатываются `ovd-check-ast-rules.mjs`). `.semgrep/*.yml` — **паттерны безопасности** Semgrep (taint/sink, запрещённые API, секреты), запускаемые отдельно (`semgrep scan --config .semgrep/ --error --metrics=off --disable-version-check`). Не смешивайте каталоги и не заменяйте ast-привязки Semgrep-правилами: у них разные контракты и коды возврата.

1. Создайте **`openspec/ast-rules/README.md`** (каталог существует до первого правила; `*.example` намеренно не сканируются `ovd-check-ast-rules.mjs`, который читает только `*.yml`/`*.yaml`):

Файл целиком: [openspec/ast-rules/README.md](05/openspec/ast-rules/README.md).

2. Создайте шаблон правила `openspec/ast-rules/auth-service.yml.example` *(создавайте под реальные критичные символы проекта; обязательно указывайте `files:` и `severity: hint`)*:

Заготовка целиком: [auth-service.yml.example](05/openspec/ast-rules/auth-service.yml.example).

`field: name` фиксирует семантику якоря — совпадение только по имени класса: без `field` матчинг зависит от формы дерева грамматики (например, с `stopBy: end` правило ловило бы и `class X extends/implements AuthService`, где `AuthService` — не имя). Суффикс `.example` намеренный: `ovd-check-ast-rules.mjs` читает только `*.yml` / `*.yaml`, поэтому заготовка проходит гейты до появления реального кода. Скопируйте шаблон под свой проект, замените `files:` и `regex` — и активируйте копированием в `*.yml` только когда символ уже есть в коде: раньше позитивное правило с нулём совпадений даст `DRIFT`/`exit 1` в CI:

```bash
cp openspec/ast-rules/auth-service.yml.example openspec/ast-rules/auth-service.yml

```

Для контроля завершённости миграций создайте **негативное правило** — «запрещённый паттерн не должен остаться в коде». Негативность объявляется **конвенцией гайда**, а не полем ast-grep: именем файла `forbid-*.{yml,yaml}` ИЛИ строкой-комментарием `# max_matches: 0` (в rule-schema ast-grep поля `max_matches` нет — как YAML-ключ оно отклоняется/игнорируется):

Пример целиком: [forbid-legacy-verify-token.yml.example](05/openspec/ast-rules/forbid-legacy-verify-token.yml.example).

Pattern-форма покрывает и прямые вызовы, и методные: `has: {kind: identifier}` без `field: function` видел бы только прямых детей `call_expression` и пропускал `svc.verifyToken()` — «миграция завершена» оказалась бы ложью. Позитивное правило с нулём совпадений = дрейф привязки (символ переименован/удалён); негативное правило с ненулевым числом совпадений = миграция не завершена. Локально оба случая печатают `WARN`, в CI (`--strict`) — `DRIFT` и `exit 1`.

3. Создайте скрипт `scripts/ovd/hooks/ovd-check-ast-rules.mjs`:

Скрипт целиком: [ovd-check-ast-rules.mjs](05/scripts/ovd/hooks/ovd-check-ast-rules.mjs).

### Шаг 8. Скрипты гейтов, XSD-схема и `pre-commit` хук

1. Создайте README-заглушки каталогов, которые должны попасть в git до появления первого содержимого (`openspec/specs/` и `openspec/changes/` заполняются позже — specs после archive, changes после первого propose):

* [`openspec/specs/README.md`](05/openspec/specs/README.md)

* [`openspec/changes/README.md`](05/openspec/changes/README.md)

2. Добавьте в `.gitignore`:

Готовый файл: [.gitignore](05/.gitignore) — скопируйте его в корень проекта (в браунфилде — объедините с существующим, порядок правил п. 7–8 и 11–12 из `AGENTS.md` сохраняйте).

3. Создайте **`scripts/ovd/hooks/ovd-review.xsd`**:

Схема целиком: [ovd-review.xsd](05/scripts/ovd/hooks/ovd-review.xsd).

4. Создайте **`scripts/ovd/hooks/ovd-validate-review.mjs`**:

Скрипт целиком: [ovd-validate-review.mjs](05/scripts/ovd/hooks/ovd-validate-review.mjs). Логика: выбор целевых changes (`OPENSPEC_CHANGE` → staged-артефакты change → единственный активный; 2+ при staged-коде — FAIL; в CI при пустом индексе — только changes, которых касается дифф ветки от `BASE_REF`/merge-base, а код в диффе без явного выбора — FAIL), fail-closed на staged-коде без активного change, проверка `parent_epic` (активный change или архив с датой), Impact Map (ровно 5 колонок; каждая create/update/migrate-цель обязана упоминаться в `tasks.md`), exemption `skip_specs: true`, XSD-валидация `review.xml` через `xmllint`, сверка `status`/`<verdict>`, запрет READY при CRITICAL/`covered="false"`/`covered="n/a"` вне REMOVED/RENAMED-`FROM`, двусторонняя сверка REQ-XXX со `specs/`.

5. Создайте **`scripts/ovd/hooks/ovd-run-tests-with-trace.mjs`** *(переменная `TEST_JUNIT_XML` опциональна)*:

Скрипт целиком: [ovd-run-tests-with-trace.mjs](05/scripts/ovd/hooks/ovd-run-tests-with-trace.mjs).

6. Создайте **`scripts/ovd/hooks/ovd-check-context-rot.mjs`**:

Скрипт целиком: [ovd-check-context-rot.mjs](05/scripts/ovd/hooks/ovd-check-context-rot.mjs).

7. Создайте **`scripts/ovd/hooks/ovd-check-proofs.mjs`** (гейт свежести `openspec/proofs/`; запуск — отдельным job `proof-audit` в `.github/workflows/security.yml` (Раздел 4; контекст — Раздел 3.8), при отладке допустим ручной запуск; в `pre-commit` НЕ вызывается — аудит слоёв доказательств относится к CI, а не к индексту git) и каталог `openspec/proofs/` с README-заглушкой:

Текст заглушки: [openspec/proofs/README.md](05/openspec/proofs/README.md).

Скрипт целиком: [ovd-check-proofs.mjs](05/scripts/ovd/hooks/ovd-check-proofs.mjs).

8. Создайте **`scripts/ovd/hooks/ovd-stop-gate.sh`** (Stop-хук Qwen Code, Раздел 7.4) — не отпускает агента, пока гейты стоп-точки не зелёные: `validate-review`, открытые чекбоксы `tasks.md`, `TYPECHECK_CMD`, `RESIDUAL_CMD`, `TEST_CMD`. Coverage `targets.txt` и ast-rules остаются на `pre-commit` — они зависят от staged-состояния индекса, которого в стоп-точке может не быть. Change-id хук берёт из `OPENSPEC_CHANGE` (ручной запуск, apply-loop), иначе из маркера `.tmp/active-change` (его пишет `ovd-run-apply-loop.sh`; окружение Stop-хука интерактивной сессии `OPENSPEC_CHANGE` не обязано содержать), иначе — если активный change ровно один.

Сначала создайте общий загрузчик env-файла **`scripts/ovd/hooks/ovd-load-env.sh`** — его подключают через `source` все три гейт-скрипта (`ovd-stop-gate.sh`, `ovd-run-apply-loop.sh`, `pre-commit`), поэтому env-контракт реализован в одном месте и больше не дублируется:

Файл целиком: [ovd-load-env.sh](05/scripts/ovd/hooks/ovd-load-env.sh).

Теперь Stop-хук **`scripts/ovd/hooks/ovd-stop-gate.sh`**:

Файл целиком: [ovd-stop-gate.sh](05/scripts/ovd/hooks/ovd-stop-gate.sh).

Подключение хука задано единственным местом — файлом каркаса **`.qwen/settings.json`** (блок `hooks.Stop`; если в проекте уже есть `settings.json`, перенесите в него этот блок):

Файл целиком: [.qwen/settings.json](05/.qwen/settings.json).

9. Сначала создайте единый резолвер базы сравнения **`scripts/ovd/hooks/ovd-resolve-base.sh`** — единственный норматив цепочки приоритета; его зовут `pre-commit` (блок 1b), apply-loop (ниже) и workflow-фаза B (`--strict` — никогда не отдавать `HEAD` базой). Цепочка: `BASE_REF` → коммит перед появлением `targets.txt` активного change (его root-коммит → empty tree) → merge-base с `origin/main`/`origin/master`/`main`/`master` → `HEAD` с предупреждением; до первого коммита — empty tree:

Файл целиком: [ovd-resolve-base.sh](05/scripts/ovd/hooks/ovd-resolve-base.sh).

Затем создайте **`scripts/ovd/ovd-run-apply-loop.sh`** (fallback-цикл apply для клиентов без Workflow tool, Раздел 7.4). База сравнения `START_REF` вычисляется тем же резолвером, что и `BASE` в `pre-commit`, иначе коммиты агента внутри итерации сбросят прогресс по `targets.txt`; loop также пишет маркер `.tmp/active-change` для Stop-хука (п. 8):

Скрипт целиком: [ovd-run-apply-loop.sh](05/scripts/ovd/ovd-run-apply-loop.sh).

10. Создайте шаблон **`openspec/project-checks.env.example`** (Итоговая карта файлов — начало этого раздела; `pre-commit` и CI читают его копию `openspec/project-checks.env`) и скопируйте его под свой проект:

Шаблон целиком: [project-checks.env.example](05/openspec/project-checks.env.example).

```bash
cp openspec/project-checks.env.example openspec/project-checks.env
```

11. Создайте **`scripts/ovd/hooks/pre-commit`** и подключите его к Git:

Хук целиком: [pre-commit](05/scripts/ovd/hooks/pre-commit). Блоки по порядку: 0 — частичный стейджинг; 1 — определение активного change; 1b — резолвинг `BASE` через `ovd-resolve-base.sh` (единственный норматив приоритета; тот же вызов у apply-loop и workflow); 2 — coverage `targets.txt` по индексу и коммитам относительно `BASE`; 3 — `RESIDUAL_CMD`; 4 — лёгкие гейты OpenSpec (`validate-review`, `ast-rules --warn/--strict`, `context-rot`); 5 — `TYPECHECK_CMD`; 6 — `TEST_CMD`.

Выполните в корне проекта:

```bash
chmod +x scripts/ovd/hooks/pre-commit scripts/ovd/ovd-run-apply-loop.sh
git config core.hooksPath scripts/ovd/hooks
```

`core.hooksPath` работает на всех ОС и не зависит от симлинков — этот вариант зафиксирован в руководстве. Альтернатива — симлинк `ln -sf ../../scripts/ovd/hooks/pre-commit .git/hooks/pre-commit` (на Windows без Developer Mode скопируйте файл: `cp scripts/ovd/hooks/pre-commit .git/hooks/pre-commit`). Опциональный diff-блок Semgrep для этого же хука приведён в [Разделе 4.7](04_bezopasnost.md#47-стыковка-с-openspec-и-гейтами) (файл `.pre-commit-config.yaml` при включённом `core.hooksPath` не используется).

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
| `ovd-check-proofs.mjs` (только CI; НЕ в `pre-commit`; формат директивы `INPUT.md` — `openspec/proofs/README.md`, п. 7) | `exit 0` (чисто или `openspec/proofs/` отсутствует / пуст) | `exit 1`; `FAIL [proof-stale <module>]: <relpath> changed (expected <old>, got <new>)`, `FAIL [proof-drift <module>]: <lean-toolchain\|semantics\|breeze-lean> …` (слепок не описывает закреплённое окружение доказательства), `WARN [proof-drift <module>]: registry key(s) missing …` (в `docs/third-party-skills.md` нет ожидаемого ключа — drift-проверка пропущена явно, а не молча), `FAIL [proof-audit <module>]` (нет артефакта/директивы, незаполненные обязательные атрибуты, запрещённый файл, `INPUT.md frozen=… does not match the latest frozen hash in LEDGER*.md (…)`, `no "frozen: <hash>" line under "## Frozen" …`), плюс `FAIL: run ovd-check-proofs.mjs from the repository root` при запуске не из корня |
| `ovd-validate-review.mjs`, `ovd-check-ast-rules.mjs`, `ovd-check-context-rot.mjs` (context-rot штатно — advisory: `exit 0` и только `WARN`, в хуке вызывается с `\|\| true`; `FAIL`/`exit 1` у него один случай — запуск не из корня репозитория) | `exit 0`; **stderr** может содержать служебную строку `xmllint` (валидатор зовёт его с `stdio: 'inherit'` — «… validates» идёт в stderr, stdout при этом пуст), `WARN`-строки context-rot и `WARN [ast-rule <файл>]: …` (`ovd-check-ast-rules.mjs` в режиме `--warn`, который локально использует `pre-commit`, — дрейф помечен, но `exit 0`); решение — только по коду выхода | `exit 1`; в stdout/stderr строки формата `FAIL: <сообщение>` (в т.ч. `FAIL: run <script> from the repository root` — общий guard всех трёх скриптов и `ovd-check-proofs.mjs`) или `FAIL [<тег>]: <сообщение>` и `DRIFT [ast-rule <файл>]: <сообщение>`; context-rot в штатном режиме — только `WARN [context-rot]: missing path "<путь>" referenced in <файл>` |
| `ovd-stop-gate.sh` (Stop-хук; п. 8) | `exit 0` — молча (нет активного change или гейты зелёные) | `exit 2` + в stderr одна строка `STOP-GATE: change '<id>' не завершён:<список меток>` (метки: `validate-review`, `unchecked-tasks`, `typecheck`, `residual`, `tests`); вывод провалившихся шагов (хвост 15 строк на метку) пишется в `.tmp/stop-gate.log` для Self-Debug; кап последовательных блоков — 8 (`QWEN_CODE_STOP_HOOK_BLOCK_CAP`, вне него хук не повторяется); отсутствие `tasks.md` у активного change — тоже `unchecked-tasks` (fail-closed) |
| `scripts/ovd/hooks/pre-commit` | `exit 0`; при активном change с `review.xml` в stderr печатается служебная строка xmllint (`… validates`); docs-only и пустой staged проходят без `review.xml` молча только при отсутствии кода в staged и отсутствии `tasks.md` у активного change (либо `skip_specs: true`); иначе валидатор требует `review.xml` при `hasTasks || hasStagedCode` (код валидатора — [ovd-validate-review.mjs](05/scripts/ovd/hooks/ovd-validate-review.mjs)) | `exit 1`; теги в stdout/stderr: `FAIL [base]` (нет `BASE_REF` в CI; не-коммит `BASE`; `WARN [base]` — HEAD как база), `FAIL [index]` (частичный стейджинг), `FAIL [change]` (2+ активных changes; `WARN [change]` — load-invalid исключён из авто-определения), `FAIL [targets.txt]` (нет списка / не покрыт), `FAIL [residual]`, `FAIL [typecheck]`, `FAIL [tests]` (`FAIL [hidden-tests]` — только если блок п. 12 добавлен в хук) — плюс строки вызываемых скриптов (`FAIL: …`, `DRIFT […]`, коды 0/1/≥2 `RESIDUAL_CMD`) |
| `ovd-run-tests-with-trace.mjs` | `exit 0`; `test-trace.jsonl` удалён | провал — ненулевой код выхода тестовой команды (скрипт пробрасывает его; `1`, если записи junit есть, но команда завершилась с `0`; `1` — если процесс убит сигналом вне обёртки, close code `null`: в trace пишется `exit_code: 1`, скрипт выходит с `1`), `124` (таймаут), `130`/`143` (SIGINT/SIGTERM), `127` (сам shell не запустился — spawn error). Провал фиксируется в `test-trace.jsonl` (см. ниже) |
| Cloudflare `security-audit` (`diff-review`, гейт `gate.cjs`) | `exit 0`; артефакты в переданном `OUT` (конвенция руководства — `.tmp/security-audit/`): `review-result.json` с полями `findings[].severity` ∈ `critical`, `high`, `medium`, `low`, `confidence` ∈ `high`, `medium`, `low`, `change` ∈ `introduced`, `reopened`, `exposed`; `review-comment.md`, SARIF | `1` — есть блокирующие находки; `2` — ревью **не выполнено** (отсутствует/битый вывод ревьюера — не путать с «чисто»); `3` — среди блокирующих находок ни одна не имеет `confidence: high` (нужен verdict-check: `confirmed`, `refuted`, `unclear`); `4` — diff-бюджет покрыт не полностью |
| Semgrep (`semgrep scan --config .semgrep/ --metrics=off --disable-version-check --error --json`, вывод в `.tmp/semgrep/`) | `exit 0` — чисто; JSON `results[]` с `check_id`, `path`, `start.line`, `extra.message`, `extra.severity`, `extra.fingerprint`; SARIF 2.1.0 | `exit 1` — находки при `--error`; `2` — фатальная ошибка (наблюдалось: несуществующий target; на 1.190.0 в «доковых» сценариях кодов `3/4/5` также воспроизводился `2`/`7` — см. спайк Раздела 4.3); `4/5/7/8` — правило/конфиг/язык (наблюдалось `7` для битого/отсутствующего YAML); `13` — API key; любой другой ненулевой — **fail-closed**, не «чисто» |
| OSV-Scanner (`osv-scanner scan source -r . --format json --output-file .tmp/osv/report.json`) | `exit 0` — чисто; JSON `results[].source.{path,type}`, `packages[].package.{name,version,ecosystem}`, `packages[].groups[].ids` (по образцу копии [113](08_istochniki.md#src-113); `purl`/`aliases`/`max_severity` копией не гарантированы); SARIF/SPDX/CycloneDX | `exit 1` — уязвимости; `127` — общая ошибка. Наблюдалось: ошибка записи `--output-file` при несозданном родительском каталоге — stderr `failed to create output file: open .tmp/osv/report.json: no such file or directory` (лечится `mkdir -p` из п. 15). Различать их по stderr, не по коду; `128` — пакеты не найдены (fail-closed по умолчанию; `--allow-no-lockfiles` — наблюдалось в CLI 2.8.0, в копиях док не описан — делает fail-open); `129–255` — зарезервированы; любой другой ненулевой — **fail-closed** |
| `openspec status --all --json` | JSON вида `{ "changes": [ { "changeName": "<id>", ... }, ... ] }` — корневое поле `changes`, элемент идентифицируется по `changeName` (см. `getStatusAll` в `ovd-validate-review.mjs`); флаг `--all` документирован в CLI-справке [[9](08_istochniki.md#src-9)] — и в примерах, и в таблице опций `status` («Report every active change, sorted by name») — и подтверждён локально на 2.4.1 и контрактом agent-contract §4.4 [[117](08_istochniki.md#src-117)] | `ENOENT` → CLI отсутствует; ненулевой `exit` при валидном stdout → load-invalid change: элемент `{ "changeName", "status": [diagnostics] }` без массива `artifacts`, конверт полный, sweep продолжается, exit 1 (agent-contract [[117](08_istochniki.md#src-117)] §4.4) — валидатор печатает `WARN: N change(s) failed to load …` и пропускает такие changes |
| `review.xml` | строгий формат `ovd-review.xsd`: корень `<review status="READY\|NEEDS_REVISION">`, `<requirement req_id="REQ-XXX" covered="true\|false\|n/a">` (`n/a` — только для REMOVED и `- FROM:`-строк RENAMED (старое имя), READY не блокирует; `- TO:` — новое имя — требует `true`/`false`), `<finding severity="CRITICAL\|MAJOR\|MINOR">` вложенно в `<requirement>` (без лимита) или top-level после всех `<requirement>` и перед `<verdict>` (для конфликтов вне конкретного REQ; **не более 2 top-level** — XSD `maxOccurs="2"`, смежные дефекты группируются в один finding; валидатор дублирует кап и запрещает `READY` с нулём `<requirement>` вне `skip_specs`), `<verdict>` | `xmllint`/`ovd-validate-review.mjs` блокируют: `verdict=READY` при `CRITICAL` (в любой позиции)/`covered="false"`/`covered="n/a"` вне REMOVED/RENAMED-секций, рассинхрон `status`≠`<verdict>`, лишние/отсутствующие `REQ-XXX`, отсутствие `specs/` у change без `skip_specs: true` |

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

14. Создайте каталог Semgrep-правил **`.semgrep/`** — это конфигурация отдельного инструмента, к OpenSpec она отношения не имеет (воркфлоу может вызывать Semgrep, но его правила и конфиги живут вне `openspec/`). Сюда кладутся собственные YAML-правила и при необходимости готовые наборы от известных компаний (`gitlab-org/security-products/sast-rules`, `elttam/semgrep-rules`, таблица 4.3); правила из внешнего реестра Semgrep (`p/default`, `p/security-audit`) сюда не копируются, см. Раздел 4.3.

Готовые файлы: [.semgrep/README.md](05/.semgrep/README.md) и [.semgrep/no-eval.yml.example](05/.semgrep/no-eval.yml.example) — `mkdir -p .semgrep` и скопируйте их туда.

Скопируйте пример под проект (суффикс `.example` намеренный — тот же приём, что в `openspec/ast-rules/`: заготовка проходит гейт до появления реальных правил):

```bash
cp .semgrep/no-eval.yml.example .semgrep/no-eval.yml
```

> Пока в `.semgrep/` нет ни одного `*.yml`, команду Semgrep с этим `--config` не запускают: пустой набор правил означает «не проверено», а не «чисто».

15. **Опциональные SAST/SCA-проверки (кандидаты в жёсткий гейт, Раздел 4).** В проекте они пока не встроены; при подключении используйте fail-closed обёртки и вывод только в `.tmp/semgrep/` и `.tmp/osv/` (каталог `.tmp/` уже игнорируется). **`mkdir -p` обязателен:** OSV-Scanner не создаёт родительский каталог `--output-file` и падает с `exit 127` (`failed to create output file`), Semgrep каталог создаёт сам, но единый `mkdir` снимает вопрос:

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

Находки (`exit 1`) разбираются через `/ovd-fix-findings` как внешний сигнал Self-Debug; любой другой ненулевой код — ошибка сканера (блокировка и исправление команды/окружения), а не «чисто». Для приватных проектов: `osv-scanner` по умолчанию отправляет имена/версии пакетов в OSV.dev — это осознанный egress; офлайн-базы и `--offline` контур не использует; подробности и ограничения — [4.3–4.4](04_bezopasnost.md#43-локальный-sast-semgrep) и [4.7](04_bezopasnost.md#47-стыковка-с-openspec-и-гейтами).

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
bash -n scripts/ovd/hooks/ovd-load-env.sh
bash -n scripts/ovd/hooks/ovd-resolve-base.sh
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
   * **Остаточное старое вхождение:** выполняйте ПОСЛЕ предыдущей проверки. Сначала удалите `src/unmodified.ts` из `targets.txt` (иначе раньше сработает `FAIL [targets.txt]` — блоки в хуке идут по порядку) и застейджьте `src/smoke.ts`, чтобы coverage-блок **прошёл** (единственная оставшаяся цель застейджена — `MISSING` пуст; блок не пропускается, он выполняется и зелёный): `echo 'export const smoke = true;' > src/smoke.ts && git add src/smoke.ts` (п.5 просто перезапишет файл). Затем `OPENSPEC_CHANGE=smoke-test BASE_REF=HEAD RESIDUAL_CMD="rg -q 'REQ-001' openspec/changes/smoke-test" TYPECHECK_CMD=true TEST_CMD=true bash scripts/ovd/hooks/pre-commit` → должен вернуть `exit 1` с `FAIL [residual]`. По завершении п.3 снимите пробник, иначе он останется в индексе и попадёт в коммит п.6 (`git add -A`) мимо `targets.txt` — и сломает позитивный `exit 0` п.5: `git reset -q -- src/probe.ts && rm -f src/probe.ts`.
4. **Расширенные тесты валидатора (регрессии против тихого ослабления гейта):**
   * **Буквенный REQ-ID:** замените в `specs/smoke/spec.md` `REQ-001` на `REQ-AUTH-1` (в секции `## ADDED Requirements`) и в `review.xml` (`covered="true"`) → `OPENSPEC_CHANGE=smoke-test node scripts/ovd/hooks/ovd-validate-review.mjs` должен вернуть `exit 0` (грамматика XSD и валидатора совпадает).
   * **Отсутствие `specs/`:** временно переименуйте каталог (`mv openspec/changes/smoke-test/specs openspec/changes/smoke-test/specs.bak`) → `exit 1` с `specs/ directory is missing`; верните обратно.
   * **`n/a` на ADDED:** поставьте `covered="n/a"` на REQ из секции `## ADDED Requirements` при `verdict=READY` → `exit 1`; перенесите то же требование в секцию `## REMOVED Requirements` спека → `exit 0`.
   * **`n/a` на RENAMED — только `- FROM:`:** в `specs/smoke/spec.md` заведите `## RENAMED Requirements` с парой `- FROM: ### Requirement: REQ-001 …` / `- TO: ### Requirement: REQ-002 …`, в `review.xml` оба с `covered="n/a"` → `exit 1` на `REQ-002` (новое имя — живое обязательство). Поставьте `REQ-002` `covered="true"` (REQ-001 остаётся `n/a`) → `exit 0`.
   * **REQ-ID в пояснении не создаёт требования:** добавьте в `specs/smoke/spec.md` над первым `##` строку `See REQ-OLD for the legacy flow.`, оставив заголовок `### Requirement: REQ-AUTH-1 …` и `review.xml` только с `REQ-AUTH-1` → `OPENSPEC_CHANGE=smoke-test node scripts/ovd/hooks/ovd-validate-review.mjs` должен вернуть `exit 0` (валидатор читает ID только из заголовков требований). Если при этом убрать ID из заголовка, но оставить в тексте — тоже `exit 1`, но по другой строке: `маркер "### Requirement:" обязан нести REQ-XXX сразу после себя` (заголовок есть, а объявляемого ID в нём нет). Сама строка `mentions REQ-XXX only in prose` печатается, когда заголовков требования в файле нет вовсе.
   * **Вторая секция `## Impact Map` не ускользает от гейта:** добавьте в `proposal.md` ещё одну секцию `## Impact Map` с строкой `| Baz.qux | src/hidden.ts | def | update | second table |`, не упоминая `src/hidden.ts` в `tasks.md` → `exit 1` с `Impact Map target "src/hidden.ts" … is missing from tasks.md` и `WARN [impact-map …]: 2 секции`. Уберите секцию — снова `exit 0`.
   * **`parent_epic` с отступом читается:** в `proposal.md` поставьте ` parent_epic: no-such-epic` (ведущий пробел) → `exit 1` с `parent_epic "no-such-epic" not found` (без пробела та же проверка уже работает — отступ не должен превращать её в no-op).
   * **`parent_epic` из fenced-примера не читается:** обнулите шапку (`parent_epic: null`) и добавьте в конец `proposal.md` блок ```` ```yaml ```` со строкой `parent_epic: example-nonexistent-epic` → `exit 0` (пример в code block — не значение поля; без вырезания fenced-блоков это дало бы ложный `FAIL … not found`).
   * **Второй REQ-ID в заголовке — упоминание, не требование:** в `specs/smoke/spec.md` заголовок `### Requirement: REQ-002 Supersedes REQ-001`, в `review.xml` только `REQ-002` → `exit 0`. Если же ID стоит НЕ сразу после маркера (`### Requirement: Sample REQ-001`) → `exit 1` с `маркер "### Requirement:" обязан нести REQ-XXX сразу после себя` — заголовок без ID на канонической позиции не должен тихо выпадать из гейта (а `mentions REQ-XXX only in prose` печатается, когда ни одного заголовка требования нет вовсе — см. буллет про `REQ-OLD` выше).
   * **Лишняя колонка в `Impact Map`:** строка с шестью колонками (`| Foo.bar | src/smoke.ts | def | update | x | y |`) → `exit 1` с `Impact Map row has 6 columns (exactly 5 required: …)`: «strictly 5 columns» из `config.yaml` гейтится в обе стороны, иначе шестая колонка смещала бы `Action` и узел выпадал из проверки.
   * **Комментарий и fenced-блок в `tasks.md` цель не закрывают:** строку `| Foo.bar | src/unlisted.ts | call-site | update | x |` из `Impact Map` упомяните в `tasks.md` **только** как `<!-- TODO: src/unlisted.ts -->` → `exit 1` с `Impact Map target "src/unlisted.ts" … is missing from tasks.md`; то же для упоминания внутри ```` ```text ````-блока. Без вырезания комментариев закомментированная задача давала бы ложный `PASS`. Верните упоминание обычным текстом → `exit 0`.
   * **Гейты требуют корень репозитория:** из подкаталога (`mkdir -p .tmp/sub && cd .tmp/sub`) запустите `node ../../scripts/ovd/hooks/ovd-check-proofs.mjs` и `node ../../scripts/ovd/hooks/ovd-check-context-rot.mjs` → оба `exit 1` с `FAIL: run … from the repository root` (без guard относительные `openspec/proofs`, `AGENTS.md` не находятся и скрипт молча даёт `exit 0` — ложный зелёный результат в CI). Вернитесь в корень.
   * **`frozen` сверяется с ledger:** `mkdir -p openspec/proofs/smoke && printf '## Frozen\nfrozen: deadbeef\n' > openspec/proofs/smoke/LEDGER.md && echo 'export const a = 1;' > src/proof-target.ts && echo '# r' > openspec/proofs/smoke/REPORT.md && echo 'x' > openspec/proofs/smoke/Verify.lean`, затем директива с хешем, посчитанным тем же crypto, что и гейт: `printf '<!-- ovd-proof: source=src/proof-target.ts sha256=%s lane=breeze semantics=wp toolchain=v4.35.0 pins=x frozen=COMPLETELY_WRONG -->\n' "$(node -e 'const c=require("crypto"),f=require("fs");process.stdout.write(c.createHash("sha256").update(f.readFileSync("src/proof-target.ts")).digest("hex"))')" > openspec/proofs/smoke/INPUT.md` → `node scripts/ovd/hooks/ovd-check-proofs.mjs` обязан вернуть `exit 1` со строкой `INPUT.md frozen=COMPLETELY_WRONG does not match the latest frozen hash in LEDGER.md (deadbeef)`; перезапишите `INPUT.md` с `frozen=deadbeef` (команда выше, только с другим значением) → `exit 0`. Удалите `openspec/proofs/smoke` и `src/proof-target.ts`.
   * **Маркер негативного правила с хвостовым комментарием:** `mkdir -p openspec/ast-rules && printf '# max_matches: 0 # legacy, until the last caller moves\nid: smoke-negative\nlanguage: typescript\nseverity: hint\nmessage: "x"\nfiles:\n  - "src/**"\nrule:\n  pattern: legacyCall($$$)\n' > openspec/ast-rules/smoke-negative.yml && printf 'export const x = legacyCall(1);\n' > src/neg.ts` → `node scripts/ovd/hooks/ovd-check-ast-rules.mjs --strict` обязан вернуть `exit 1` с `DRIFT [ast-rule smoke-negative.yml]: forbidden pattern still has 1 occurrence(s)` (без `(?:#[^\n]*)?` в регулярке правило считалось бы позитивным и дал `exit 0`). Удалите и правило, и `src/neg.ts`.

5. **Позитивный end-to-end `pre-commit`** (ловит ложные срабатывания, которые пропускают негативные проверки). Сначала полный возврат состояния п.4 — в том числе `rm -rf openspec/proofs/smoke openspec/ast-rules/smoke-negative.yml src/proof-target.ts src/neg.ts .tmp/sub` (иначе `ovd-check-proofs.mjs`, `ovd-check-ast-rules.mjs --strict` и `openspec archive` в п.8 поедят тестовые артефакты) — иначе последующие exit-0 проверки и архивация в п.8 невозможны: в `proposal.md` удалите вторую секцию `## Impact Map` и строку `parent_epic` (или поставьте `parent_epic: null`); в `specs/smoke/spec.md` верните `REQ-001` (из `REQ-AUTH-1`), верните секцию `## ADDED Requirements` (если переносили в `REMOVED`) и уберите строку `See REQ-OLD …`. Затем в том же change: `targets.txt` = одна строка `src/smoke.ts`, `specs/smoke/spec.md` с `### Requirement: REQ-001 …` и `#### Scenario:`, `tasks.md` с `- [x] 1.1 Touch src/smoke.ts` и упомянутым `src/smoke.ts`, `review.xml` = `fixtures/review.xml`, `proposal.md` со строкой Impact Map на `src/smoke.ts`. Затем:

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

7. **Fail-closed `targets.txt`:** уберите список целей из рабочего дерева при активном change со staged-кодом (в индексе и HEAD файл остаётся — блок 2 проверяет именно `[ ! -f "$TARGETS_FILE" ]`, то есть отсутствие файла на диске):

```bash
mv openspec/changes/smoke-test/targets.txt /tmp/targets.bak
echo 'export const t = 1;' > src/gate-probe.ts   # обязателен: без staged-кода блок 2 не срабатывает
git add src/gate-probe.ts   # НЕ git add -A: в индекс только артефакт теста
OPENSPEC_CHANGE=smoke-test TYPECHECK_CMD=true TEST_CMD=true bash scripts/ovd/hooks/pre-commit   # ожидаем exit 1
git reset -q -- src/gate-probe.ts && rm -f src/gate-probe.ts
mv /tmp/targets.bak openspec/changes/smoke-test/targets.txt   # возврат состояния самопроверки
```

Ожидается `FAIL [targets.txt]: missing openspec/changes/<id>/targets.txt` — отсутствие списка целей не является пропуском гейта. Порядок важен: `git rm --cached` без удаления файла оставил бы его в рабочем дереве, и проверка прошла бы по coverage, а не по отсутствию; без staged-кода блок вообще не выполняется (план коммитится раньше кода). Возврат — тот же `mv` обратно (индекс мы не трогали, так что staged-изменений по `targets.txt` не остаётся). Возврат состояния — точечный `git reset -- <файл>`, а не `git reset --hard`: hard-сброс стёр бы все незакоммиченные правки каркаса.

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

   Если smoke-test нужен дальше — верните его из архива (после коммита архивации файл отслеживается, `git mv` работает): `git mv openspec/changes/archive/<YYYY-MM-DD>-smoke-test openspec/changes/smoke-test` — layout архива плоский, `archive/YYYY-MM-DD-<name>/` (см. Раздел 6; фактическое имя — по выводу `openspec archive`). Не забудьте откатить и коммит архивации (см. преамбулу).

→ [Раздел 5b: внедрение в существующий проект (браунфилд)](05b_vnedrenie_brownfield.md) · [Список используемых источников](08_istochniki.md)


