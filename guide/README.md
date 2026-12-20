# OpenSpec-Verified Development

**Принципы руководства:**

1. **Полная открытость:** только открытые спецификации, открытые научные источники (arXiv) и open-source инструменты (`OpenSpec 2.4.1`, `Qwen Code`, `Gemini CLI`, `OpenCode`, `ripgrep`, `ast-grep`, `libxml2`, `CodeGuard`, `open-code-review`, `security-audit`) — без проприетарных решений и закрытых зависимостей.

2. **Надёжность, простота и предсказуемость:** минимум движущихся частей, детерминированные локальные гейты (`xmllint`, `ast-grep`, `node`, Git `pre-commit`), единый понятный цикл от постановки задачи до архивации и воспроизводимое поведение агентов на любом масштабе задач.

**Область применения:** OpenSpec 2.4.1 (верифицировано на Node.js 26.13.0; минимально ≥ 22.20.0), локальные навыки `.agents/skills/`, структурные AST-проверки `ast-grep`, Git `pre-commit` хуки, Language Server Protocol (LSP) и оркестрация агентов (включая Qwen Code).

**Совместимые AI-клиенты с открытыми стандартами (`AGENTS.md`, `.agents/skills/`, MCP, LSP):** Qwen Code, Gemini CLI, OpenCode, Claude Code, Codex, Cursor, Oh My Pi, Crush, Kiro, Kimi Code, Kilo Code, Continue и др. (20+ клиентов OpenSpec) \[[3]\].

**Ориентир по исполнению инструментов:** весь пайплайн гайда работает в любом клиенте из списка — базовый контур использует shell-утилиты (`rg`, `node`, `git`, `openspec`) и навыки из `.agents/skills/`. Для пакетного исполнения инструментов (Code Mode, раздел 5.6) рекомендуем клиенты с нативным инструментом Code Mode (Qwen Code \[[52], [53]\]) или с агентным циклом и исполнением shell-скриптов (Claude Code, Codex CLI, OpenCode, Factory Droid, Pi) — в них тот же контур выполняется через утилиту `shell`/`bash` без изменения гейтов.

## Содержание

Руководство декомпозировано по разделам — каждый в своём файле:

* [Границы ответственности OpenSpec](#границы-ответственности-openspec) — здесь же

* [1. Какие инструменты мы применяем и почему](01-instrumenty.md)

* [2. Матрица 16 проблем и решений](02-matrica-problem.md)

* [3. Пошаговое внедрение в проект](03-vnedrenie.md) (Шаги 1–9)

* [4. Практическое использование: фичи и багфиксы по масштабу задач](04-praktika.md)

  * [4.0. Как наши шаги встраиваются в OpenSpec](04-praktika.md#40-как-наши-шаги-встраиваются-в-openspec)

  * [4.1. Реализация небольшой задачи (1–2 файла)](04-praktika.md#41-реализация-небольшой-задачи-12-файла)

  * [4.2. Реализация средней задачи (3+ модуля)](04-praktika.md#42-реализация-средней-задачи-3-модуля)

  * [4.3. Реализация крупной задачи (эпик)](04-praktika.md#43-реализация-крупной-задачи-эпик)

* [5. Продвинутая оркестрация и инструменты Qwen Code](05-orkestraciya.md)

  * [5.1. Субагенты и Fork-субагенты](05-orkestraciya.md#51-субагенты-и-fork-субагенты)

  * [5.2. Мультиагентная координация: Agent Team vs Agent Swarm](05-orkestraciya.md#52-мультиагентная-координация-agent-team-vs-agent-swarm)

  * [5.3. Agent Board](05-orkestraciya.md#53-agent-board)

  * [5.4. Dynamic Workflows](05-orkestraciya.md#54-dynamic-workflows)

  * [5.5. Целевой цикл и автовыбор маршрута](05-orkestraciya.md#55-целевой-цикл-и-автовыбор-маршрута)

  * [5.6. Пакетное исполнение инструментов (Code Mode)](05-orkestraciya.md#56-пакетное-исполнение-инструментов-code-mode)

* [6. Список используемых источников](06-istochniki.md)

## Границы ответственности OpenSpec

Перед внедрением важно понимать, что OpenSpec 2.4.1 обеспечивает автоматически, что работает как рекомендация для агента, а что требует принудительной блокировки на уровне Git и CI:

| Уровень | Механизмы | Что гарантирует | Ограничения | 
| ----- | ----- | ----- | ----- | 
| **Нативно в OpenSpec** | `schema.yaml`, `config.yaml`, `.openspec.yaml` (метаданные change: `schema`, `skip_specs`, `retire_capabilities`, `x-*` ключи) \[[56]\], `openspec config profile`, `openspec update`, `openspec validate` (`--all` проверяет и блок `lifecycle:`), `openspec archive`, `openspec instructions`, `openspec lifecycle actions`, `openspec view` / `list` / `show` | Структурированное хранение артефактов по графу `requires` и генерация инструкций для агента, слияние дельт в `openspec/specs/` (CLI-мердж в 2.4.1 — maintenance mode: рекомендация использовать навык архивации — в `openspec archive --help` и документации, рантайм её не печатает) | `requires` проверяет только **наличие файла**, но не его содержимое (например, не читает `verdict` в `review.xml`); условные артефакты (например `design.md`) статус CLI не вычисляет — их пропускает агент по полю `instruction` | 
| **Advisory для агента** | Цепочка `requires`, `operations.<phase>.guidance` (только `apply` / `archive`), `lifecycle.actions` + `triggers` с `mode` (`auto` / `suggest`) на 6 встроенных хуков (`change.create/apply/archive.before/completed`) и кастомные `custom.*` \[[6]\] | Передаёт агенту подсказки, чек-листы и действия: `openspec instructions … --json` возвращает блок `lifecycle` для skills; `openspec lifecycle actions` — инспекция без исполнения | Не блокирует выполнение; прямые CLI-команды (`openspec new change`, `openspec archive`) **не запускают** `lifecycle.actions`; невалидный блок `lifecycle:` не загружает ни одного действия (строго валидируется) | 
| **Жёсткий гейт (`pre-commit` и CI)** | `pre-commit` (покрытие `targets.txt` против индекса git + коммитов ветки относительно `BASE_REF` (обязателен в CI) + `RESIDUAL_CMD` + `TYPECHECK_CMD` + `TEST_CMD`), `ovd-validate-review.mjs` + `ovd-review.xsd`, `ovd-check-ast-rules.mjs` (вкл. негативные правила — конвенция `forbid-*.yml` / комментарий `# max_matches: 0`), `ovd-run-tests-with-trace.mjs`, `ovd-check-context-rot.mjs` | Блокирует коммит/мердж при нетронутых файлах из `targets.txt` (не застейджены и не закоммичены в ветке), остаточных старых вызовах, ошибках типов/компиляции, падении тестов, `verdict != READY`, непокрытых `REQ-XXX`, `covered="n/a"` на ADDED/MODIFIED-требованиях, отсутствии `specs/` у intent-driven и поломке AST-привязок | Локальный `pre-commit` можно обойти флагом `--no-verify` — для командной работы те же скрипты обязательно запускаются в CI. Следствия: гейт требует `openspec` и `git` в PATH и при их отсутствии уходит fail-closed (`exit 1`) даже на docs-only коммите; в CI при пустом индексе `ovd-validate-review.mjs` проверяет **все** активные changes — для параллельных changes экспортируйте `OPENSPEC_CHANGE=<id>` в соответствующем job, иначе один `NEEDS_REVISION` блокирует CI несвязанных коммитов. Валидатор считает не-кодом `docs/`, `README.md`, `THREAT-MODEL.md`, `LICENSE`, `.github/` и каталоги агент-конфигураций (docs-only коммит не требует `review.xml`, но staged-код без активного change блокируется); сами гейт-файлы (`scripts/ovd/`, `openspec/project-checks.env`, `.gitignore`, `AGENTS.md`) трактуются как код — дополнительно защитите их `CODEOWNERS` | 
