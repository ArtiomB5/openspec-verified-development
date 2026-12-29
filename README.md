![OpenSpec-Verified Development](logo.svg)

# OpenSpec-Verified Development

Открытое руководство по верифицированной разработке с AI-агентами на базе **OpenSpec 2.4.1**: как собрать из спецификаций, независимого ревью и детерминированных проверок один управляемый цикл — от идеи до архивации.

**Навигация:** [Почему OpenSpec](#почему-openspec-и-как-мы-его-собираем) · [Границы ответственности](#границы-ответственности-openspec) · [Содержание](#содержание)

## Принципы

1. **Полная открытость.** Только открытые спецификации, открытые научные и инженерные источники (arXiv, официальная документация, инженерные разборы — с фиксацией класса подтверждения A/B/C/Инж.) и open-source инструменты: `OpenSpec 2.4.1`, `Qwen Code`, `Gemini CLI`, `OpenCode`, `ripgrep`, `ast-grep`, `libxml2`, `CodeGuard`, `open-code-review`, `security-audit`, `Playwright CLI`, `code-proof` (опционально, вне базовых гейтов), `Semgrep CE`, `OSV-Scanner` — без проприетарных решений и закрытых зависимостей. Единственное явное исключение — опциональный облачный **SafeSkill.io** для проверки публичных и некорпоративных навыков (раздел 4): он не входит в открытый контур, не встраивается в гейты и запрещён для приватного кода.

2. **Надёжность, простота и предсказуемость.** Минимум движущихся частей, детерминированные локальные гейты (`xmllint`, `ast-grep`, `node`, Stop-хук контура), единый понятный цикл от постановки задачи до архивации и воспроизводимое поведение агентов на любом масштабе задач.

## Область применения

**Что покрывает руководство:** OpenSpec 2.4.1 (npm-дистрибутив — минимально Node.js ≥ 22.20.0; standalone/brew/Nix везут свой рантайм), локальные навыки `.agents/skills/`, структурные AST-проверки `ast-grep`, Git `pre-commit`-хуки, Language Server Protocol (LSP) и оркестрацию агентов (включая Qwen Code).

**Совместимые AI-клиенты** с открытыми стандартами (`AGENTS.md`, `.agents/skills/`, MCP, LSP): Qwen Code, Gemini CLI, OpenCode, Claude Code, Codex, Cursor, Oh My Pi, Crush, Kiro, Kimi Code, Kilo Code, Continue и др. (30+ клиентов OpenSpec) [[3](guide/08_istochniki.md#src-3)].

**Как исполняются инструменты.** Базовый контур работает в любом клиенте из списка: он опирается на shell-утилиты (`rg`, `node`, `git`, `openspec`) и навыки из `.agents/skills/`. Для пакетного исполнения инструментов (Code Mode, раздел 7.6) рекомендуем клиенты с нативным Code Mode (Qwen Code [[52](guide/08_istochniki.md#src-52), [53](guide/08_istochniki.md#src-53)]) или с агентным циклом и запуском shell-скриптов (Claude Code, Codex, OpenCode, Factory Droid, Pi; `Pi` и `Oh My Pi` — отдельные клиенты в матрице [[3](guide/08_istochniki.md#src-3)]): тот же контур выполняется через утилиту `shell`/`bash` без изменения гейтов.

## Почему OpenSpec и как мы его собираем

OpenSpec выбран как открытый каркас процесса: он хранит изменение как набор артефактов (`proposal.md`, `specs/`, `design.md`, `review.xml` (артефакт нашей схемы `intent-driven`, в поставку OpenSpec не входит), `tasks.md`), связывает их графом `requires`, отдаёт агенту инструкции и при архивации синхронизирует спецификации с кодом. Каркас не зависит от конкретного AI-клиента и не требует проприетарной платформы.

Но в базовом виде OpenSpec — советчик, а не гарант: он не блокирует коммит с непроверенным `review.xml`, не запускает проверку типов и тесты, не ловит расхождение спецификаций и кода. Поэтому мы не форкаем ядро и не строим рядом второй процесс, а собираем систему из двух частей: **ядро OpenSpec** отвечает за структуру и историю, а **наши детали** подключаются штатными механизмами кастомизации — форк схемы `intent-driven` и шаблоны, `config.yaml` с top-level `context`/`rules` и `operations.<phase>.guidance` (`apply`/`archive`), профили и `lifecycle`-действия, навыки `ovd-*`, жёсткий контур гейтов (Stop-хук и стадии конвейера, индикаторный `pre-commit`).

В результате получается один цикл `explore → propose → review → apply → verify → archive`: агент ведёт шаги, а детерминированные проверки не дают контуру объявить готовность при плохом коде; коммит — действие человека после зелёного контура.

![Сборка системы: ядро OpenSpec и наши детали](guide/assets/openspec-assembly.svg)

*Рис. 1. Ядро OpenSpec не переписывается: наша схема, конфиг, навыки и гейты подключаются к нему штатными механизмами и дают единый цикл разработки.*

![Конвейер OVD: шаги OpenSpec, verify и жёсткие гейты](guide/assets/ovd-pipeline.svg)

*Рис. 2. Итоговый цикл и точки, где работают гейты: `verdict=READY` перед `apply`, свежая сессия, `verify` и стоп-гейт контура перед коммитом человека и архивом.*

Цикл, команды и общие правила работы — [раздел 6.0](guide/06_praktika.md#60-как-пользоваться-маршрут-команды-и-общие-правила); карта «механизм кастомизации ↔ где настроен» — в [guide/05a](guide/05a_vnedrenie_greenfield.md#механизмы-кастомизации-openspec).

## Границы ответственности OpenSpec

Перед внедрением важно понимать, что OpenSpec 2.4.1 обеспечивает автоматически, что работает как рекомендация для агента, а что требует принудительной блокировки на уровне Git и CI.

![Слои ответственности OpenSpec: нативно, advisory, жёсткий гейт](guide/assets/openspec-boundaries.svg)

*Рис. 3. Что OpenSpec гарантирует сам, что остаётся подсказкой агенту и что мы закрываем жёсткими гейтами.*

| Уровень | Механизмы | Что гарантирует | Ограничения | 
| ----- | ----- | ----- | ----- | 
| **Нативно в OpenSpec** | `schema.yaml`, `config.yaml`, `.openspec.yaml` (метаданные change: `schema`, `skip_specs`, `retire_capabilities`, `x-*` ключи) [[56](guide/08_istochniki.md#src-56)], `openspec config profile`, `openspec update`, `openspec validate` (`--all` проверяет и блок `lifecycle:`), `openspec archive`, `openspec instructions`, `openspec lifecycle actions`, `openspec view` / `list` / `show` | Структурированное хранение артефактов по графу `requires` и генерация инструкций для агента, слияние дельт в `openspec/specs/` (CLI-мердж в 2.4.1 — maintenance mode: установленная сборка печатает это в `openspec archive --help` (проверено на 2.4.1, Homebrew; в исходниках текст — `src/cli/index.ts`, вне офлайн-покрытия, issue #2033); та же формулировка — в офлайн-копии CLI-справки [[9](guide/08_istochniki.md#src-9)], секция `openspec archive`) | `requires` проверяет только **наличие файла**, но не его содержимое (например, не читает `verdict` в `review.xml`); условные артефакты (например `design.md`) статус CLI не вычисляет — их пропускает агент по полю `instruction` | 
| **Advisory для агента** | Цепочка `requires`, `operations.<phase>.guidance` (только `apply` / `archive`), `lifecycle.actions` + `triggers` с `mode` (`auto` / `suggest`) на 6 встроенных хуков (`change.create/apply/archive.before/completed`) и кастомные `custom.*` [[6](guide/08_istochniki.md#src-6)] | Передаёт агенту подсказки, чек-листы и действия: `openspec instructions … --json` возвращает блок `lifecycle` для skills; `openspec lifecycle actions` — инспекция без исполнения | Не блокирует выполнение; прямые CLI-команды (`openspec new change`, `openspec archive`) **не запускают** `lifecycle.actions`; невалидный блок `lifecycle:` не загружает ни одного действия (строго валидируется) | 
| **Жёсткий гейт (контур воркфлоу и CI)** | Stop-хук `ovd-stop-gate.sh` (не отпускает агента: `task-state` — строгий режим валидатора: review.xml/specs + `ready:true`, открытые чекбоксы `tasks.md`, `TYPECHECK_CMD`, `RESIDUAL_CMD`, `TEST_CMD`), гейтовые стадии конвейера `/openspec-feature` и apply-loop (coverage `targets.txt` против рабочего дерева + untracked от `BASE` в обе стороны — `targets ⊆ изменённое` и `изменённое ⊆ targets`, плюс неизменность самого `targets.txt` после начала apply (`scope-drift` / `targets-edited`): `BASE_REF` либо коммит перед появлением `targets.txt` (empty tree, если он корневой), иначе merge-base с основной веткой; `ovd-resolve-base.sh` — единственный резолвер), `ovd-validate-review.mjs` + `ovd-review.xsd`, `ovd-check-ast-rules.mjs` (`--strict` на стадии B; вкл. негативные правила — конвенция `forbid-*.yml` / комментарий `# max_matches: 0`), `ovd-run-tests-with-trace.mjs`; отдельно `ovd-check-context-rot.mjs` — advisory (штатно только `WARN`; `FAIL` и `exit 1` бывают лишь при запуске не из корня репозитория — так же, как у остальных гейтов, включая `ovd-check-proofs.mjs`, который живёт отдельным CI-джобом); CI-джобы `security.yml` (Semgrep/OSV/`proof-audit`) | Блокирует **конвейер и выход агента из стоп-точки** при нетронутых файлах из `targets.txt`, остаточных старых вызовах, ошибках типов/компиляции, падении тестов, устаревших/отсутствующих квитанциях и рассогласовании классов задач (`task-state`), `verdict != READY`, непокрытых `REQ-XXX`, `covered=\"n/a\"` на ADDED/MODIFIED-требованиях, отсутствии `specs/` у intent-driven, **отсутствии `targets.txt` (fail-closed) и поломке AST-привязок**. Коммит и архивация — вне контура: их делает человек после зелёного сигнала готовности | Коммит не блокируется ни одним хуком: `pre-commit` — индикатор (всегда `exit 0`, печатает `NOTE [pre-commit]` о незавершённом цикле), поэтому воркфлоу не включает commit-стадию. Следствия: обходить нечего (`--no-verify` теряет смысл), но и красный коммит не удержит хук — контроль держат Stop-хук и стадии конвейера (git-флагами не отключаются). Без `openspec` в PATH авто-определение активного change деградирует (`OPENSPEC_CHANGE` работает), а `ovd-validate-review.mjs` без `openspec` падает fail-closed — CLI обязан быть в PATH; load-invalid change исключается из авто-определения с `WARN`. При 2+ активных changes валидатор не выбирает сам — экспортируйте `OPENSPEC_CHANGE=<id>` в соответствующем процессе/job, иначе чужой `NEEDS_REVISION` попадёт в ваш контур. Валидатор считает не-кодом `docs/`, `qa-explore/reports/` (QA-отчёты коммитятся как evidence, §3.7), `README.md`, `THREAT-MODEL.md`, `LICENSE`, `.github/`, `.semgrep/` и каталоги агент-конфигураций (тот же `NONCODE_RE` в `pre-commit`); код для гейта — прежде всего `scripts/ovd/`; `AGENTS.md`, `.gitignore`, `openspec/**` (включая `project-checks.env`) по `isNonCodeFile` валидатора — не-код: правка только их не требует `review.xml` (кроме случая, когда у активного change есть `tasks.md`; `skip_specs: true` в `.openspec.yaml` снимает требование полностью), поэтому эти пути защищайте `CODEOWNERS` и ревью в CI |

## Содержание

Руководство разбито на главы в каталоге [`guide/`](guide/) — каждую можно читать отдельно, но удобнее идти по порядку:

* [1. Какие инструменты мы применяем и почему](guide/01_instrumenty.md)

* [2. Матрица: 21 проблема и 21 решение](guide/02_matrica_problem.md)

* [3. `/qa-check`: браузерная проверка багов и формальная верификация](guide/03_qa_check.md)

* [4. Безопасность: входной контроль навыков, SAST/SCA и глубокий аудит](guide/04_bezopasnost.md)

* [5a. Пошаговое внедрение в новый проект (гринфилд)](guide/05a_vnedrenie_greenfield.md) — Шаги 1–9

* [5b. Внедрение в существующий проект (браунфилд)](guide/05b_vnedrenie_brownfield.md) — дельта к Шагам 1–9: инвентаризация, волновое подключение гейтов, легаси-миграции, baseline безопасности

* [6. Практическое использование: реализация фич по масштабу задач](guide/06_praktika.md)

  * [6.0. Как пользоваться: маршрут, команды и общие правила](guide/06_praktika.md#60-как-пользоваться-маршрут-команды-и-общие-правила)

  * [6.1. Реализация небольшой задачи (1–2 файла)](guide/06_praktika.md#61-реализация-небольшой-задачи-12-файла)

  * [6.2. Реализация средней задачи (3+ модуля)](guide/06_praktika.md#62-реализация-средней-задачи-3-модуля)

  * [6.3. Реализация крупной задачи (эпик)](guide/06_praktika.md#63-реализация-крупной-задачи-эпик)

* [7. Автономная реализация фичи: оркестрация Qwen Code](guide/07_orkestraciya.md)

  * [7.1. Подготовка: субагенты, разрешения, workspace](guide/07_orkestraciya.md#71-подготовка-субагенты-разрешения-workspace)

  * [7.2. Конвейер `openspec-feature`: стадии, чистые контексты, петли](guide/07_orkestraciya.md#72-конвейер-openspec-feature-стадии-чистые-контексты-петли)

  * [7.3. Скрипт workflow и его запуск](guide/07_orkestraciya.md#73-скрипт-workflow-и-его-запуск)

  * [7.4. Фолбэк-контур: `/goal`, Stop-хук, headless CI](guide/07_orkestraciya.md#74-фолбэк-контур-goal-stop-хук-headless-ci)

  * [7.5. Эпик: параллельные автономные дети](guide/07_orkestraciya.md#75-эпик-параллельные-автономные-дети)

  * [7.6. Пакетное исполнение инструментов (Code Mode)](guide/07_orkestraciya.md#76-пакетное-исполнение-инструментов-code-mode)

* [8. Список используемых источников](guide/08_istochniki.md) — офлайн-копии в [`sources/`](sources/README.md)

Краткий индекс глав также лежит в [GUIDE.md](GUIDE.md).
