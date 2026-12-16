# OpenSpec-Verified Development

**Принципы руководства:**

1. **Полная открытость:** только открытые спецификации, открытые научные источники (arXiv) и open-source инструменты (`OpenSpec 2.4.1`, `Qwen Code`, `Gemini CLI`, `OpenCode`, `ripgrep`, `ast-grep`, `libxml2`, `CodeGuard`, `open-code-review`, `security-audit`) — без проприетарных решений и закрытых зависимостей.

2. **Надёжность, простота и предсказуемость:** минимум движущихся частей, детерминированные локальные гейты (`xmllint`, `ast-grep`, `node`, Git `pre-commit`), единый понятный цикл от постановки задачи до архивации и воспроизводимое поведение агентов на любом масштабе задач.

**Область применения:** OpenSpec 2.4.1 (верифицировано на Node.js 26.13.0; минимально ≥ 22.20.0), локальные навыки `.agents/skills/`, структурные AST-проверки `ast-grep`, Git `pre-commit` хуки, Language Server Protocol (LSP) и оркестрация агентов (включая Qwen Code).

**Совместимые AI-клиенты с открытыми стандартами (`AGENTS.md`, `.agents/skills/`, MCP, LSP):** Qwen Code, Gemini CLI, OpenCode, Claude Code, Codex, Cursor, Oh My Pi, Crush, Kiro, Kimi Code, Kilo Code, Continue и др. (20+ клиентов OpenSpec) \[[3](#src-3)\].

**Ориентир по исполнению инструментов:** весь пайплайн гайда работает в любом клиенте из списка — базовый контур использует shell-утилиты (`rg`, `node`, `git`, `openspec`) и навыки из `.agents/skills/`. Для пакетного исполнения инструментов (Code Mode, раздел 5.6) рекомендуем клиенты с нативным инструментом Code Mode (Qwen Code \[[52](#src-52), [53](#src-53)\]) или с агентным циклом и исполнением shell-скриптов (Claude Code, Codex CLI, OpenCode, Factory Droid, Pi) — в них тот же контур выполняется через утилиту `shell`/`bash` без изменения гейтов.

## Содержание

* [Границы ответственности OpenSpec](#границы-ответственности-openspec)

* [1. Какие инструменты мы применяем и почему](#1-какие-инструменты-мы-применяем-и-почему)

* [2. Матрица 16 проблем и решений](#2-матрица-16-проблем-и-решений)

* [3. Пошаговое внедрение в проект](#3-пошаговое-внедрение-в-проект)

* [4. Практическое использование: фичи и багфиксы по масштабу задач](#4-практическое-использование-фичи-и-багфиксы-по-масштабу-задач)

  * [4.0. Как наши шаги встраиваются в OpenSpec](#40-как-наши-шаги-встраиваются-в-openspec)

  * [4.1. Реализация небольшой задачи (1–2 файла)](#41-реализация-небольшой-задачи-12-файла)

  * [4.2. Реализация средней задачи (3+ модуля)](#42-реализация-средней-задачи-3-модуля)

  * [4.3. Реализация крупной задачи (эпик)](#43-реализация-крупной-задачи-эпик)

* [5. Продвинутая оркестрация и инструменты Qwen Code](#5-продвинутая-оркестрация-и-инструменты-qwen-code)

  * [5.1. Субагенты и Fork-субагенты](#51-субагенты-и-fork-субагенты)

  * [5.2. Мультиагентная координация: Agent Team vs Agent Swarm](#52-мультиагентная-координация-agent-team-vs-agent-swarm)

  * [5.3. Agent Board](#53-agent-board)

  * [5.4. Dynamic Workflows](#54-dynamic-workflows)

  * [5.5. Целевой цикл и автовыбор маршрута](#55-целевой-цикл-и-автовыбор-маршрута)

  * [5.6. Пакетное исполнение инструментов (Code Mode)](#56-пакетное-исполнение-инструментов-code-mode)

* [6. Список используемых источников](#6-список-используемых-источников)

## Границы ответственности OpenSpec

Перед внедрением важно понимать, что OpenSpec 2.4.1 обеспечивает автоматически, что работает как рекомендация для агента, а что требует принудительной блокировки на уровне Git и CI:

| Уровень | Механизмы | Что гарантирует | Ограничения | 
| ----- | ----- | ----- | ----- | 
| **Нативно в OpenSpec** | `schema.yaml`, `config.yaml`, `.openspec.yaml` (метаданные change: `schema`, `skip_specs`, `retire_capabilities`, `x-*` ключи) \[[56](#src-56)\], `openspec config profile`, `openspec update`, `openspec validate` (`--all` проверяет и блок `lifecycle:`), `openspec archive`, `openspec instructions`, `openspec lifecycle actions`, `openspec view` / `list` / `show` | Структурированное хранение артефактов по графу `requires` и генерация инструкций для агента, слияние дельт в `openspec/specs/` (CLI-мердж в 2.4.1 — maintenance mode: `openspec archive` печатает предупреждение с рекомендацией навыка архивации) | `requires` проверяет только **наличие файла**, но не его содержимое (например, не читает `verdict` в `review.xml`); условные артефакты (например `design.md`) статус CLI не вычисляет — их пропускает агент по полю `instruction` | 
| **Advisory для агента** | Цепочка `requires`, `operations.<phase>.guidance` (только `apply` / `archive`), `lifecycle.actions` + `triggers` с `mode` (`auto` / `suggest`) на 6 встроенных хуков (`change.create/apply/archive.before/completed`) и кастомные `custom.*` \[[6](#src-6)\] | Передаёт агенту подсказки, чек-листы и действия: `openspec instructions … --json` возвращает блок `lifecycle` для skills; `openspec lifecycle actions` — инспекция без исполнения | Не блокирует выполнение; прямые CLI-команды (`openspec new change`, `openspec archive`) **не запускают** `lifecycle.actions`; невалидный блок `lifecycle:` не загружает ни одного действия (строго валидируется) | 
| **Жёсткий гейт (`pre-commit` и CI)** | `ovd-validate-review.mjs` + `ovd-review.xsd`, `ovd-check-ast-rules.mjs`, `ovd-run-tests-with-trace.mjs`, `ovd-check-context-rot.mjs` | Блокирует коммит при `verdict != READY`, `CRITICAL`-ошибках, непокрытых `REQ-XXX`, поломке AST-привязок и падении тестов | Локальный `pre-commit` можно обойти флагом `--no-verify` — для командной работы те же скрипты обязательно запускаются в CI. Два следствия: гейт требует `openspec` и `git` в PATH и при их отсутствии уходит fail-closed (`exit 1`) даже на docs-only коммите; в CI при пустом индексе `ovd-validate-review.mjs` проверяет **все** активные changes — для параллельных changes экспортируйте `OPENSPEC_CHANGE=<id>` в соответствующем job, иначе один `NEEDS_REVISION` блокирует CI несвязанных коммитов | 

## 1. Какие инструменты мы применяем и почему

Агенты ошибаются по двум причинам: у них нет точной карты кодовой базы и они не получают жёсткой обратной связи до коммита. Вместо тяжёлых закрытых платформ мы собираем простой, модульный стек из открытых утилит, где каждый инструмент решает ровно одну задачу.

**Что делаем и почему:**

* **LSP (Language Server Protocol) в клиенте** — даёт агенту переход к определению, поиск всех ссылок по типам и мгновенную диагностику компилятора/линтера. Это избавляет от галлюцинаций в незнакомом коде и даёт внешний сигнал об ошибках ещё до запуска тестов.

* **OpenSpec 2.4.1** \[[1](#src-1), [10](#src-10)\] — удерживает структуру изменений (`proposal.md` → `specs/` → `design.md` (условно) → `review.xml` → `tasks.md`) и синхронизирует спецификации при архивации, не позволяя агенту терять изначальный замысел.

* **`/ovd-clarify`** — локальный навык, который заставляет агента задать 2–5 коротких вопросов (`a/b/c`) до написания спецификаций, если задача неоднозначна.

* **`ripgrep` (`rg`)** \[[15](#src-15)\] — сверхбыстрый текстовый поиск с учётом `.gitignore` для трассировки требований `REQ-XXX`, конфигов и логов.

* **`xmllint` (`libxml2`)** — детерминированная проверка `review.xml` по строгой XSD-схеме: агент не сможет «уговорить» сам себя пропустить задачу с критическими недочётами.

* **`ast-grep`** \[[16](#src-16)\] — структурный поиск по синтаксическому дереву (AST). В отличие от текстовых комментариев, AST-правила в `openspec/ast-rules/*.yml` проверяют, что ключевые классы и функции из спецификаций действительно существуют в коде.

* **`ocr` (Open CodeReview в Delegation Mode)** \[[21](#src-21)\] — детерминированный подбор изменённых файлов и правил (NPE, SQLi, XSS, гонки) для построчного ревью силами вашего текущего агента без отдельного API-ключа; машинно-читаемый вывод (`--format json`) требует `ocr` ≥ 1.9.0.

* **CoSAI `CodeGuard` (`skills/codeguard/`)** \[[17](#src-17), [18](#src-18)\] — **превентивный слой ДО и ВО ВРЕМЯ генерации кода**. В эксперименте Cisco на 2 717 промптах принудительная сверка с правилами до написания кода снизила долю уязвимостей на этапе генерации на **36,4%** \[[19](#src-19)\]. (Скилл `security-review` из репозитория CoSAI не используем — его полностью перекрывает Cloudflare.)

* **Cloudflare `security-audit`** \[[22](#src-22), [23](#src-23)\] — **детективный аудит ПОСЛЕ написания кода**. Работает в двух режимах: быстрый **`diff-review`** (1 агент, 1 проход на ветку/PR с учётом `THREAT-MODEL.md` и `baseline.json`) и глубокий **`unit-review`** (периодический аудит или закрытие эпика в CI).

* **Пакетное исполнение инструментов (Code Mode)** \[[44](#src-44), [47](#src-47), [51](#src-51)\] — однородные read-only проверки агент выполняет не цепочкой отдельных tool-вызовов, а одним сгенерированным скриптом над CLI-утилитами: фильтрование остаётся в песочнице, в контекст попадает только сжатый итог (паттерн Anthropic: 150 000 → 2 000 токенов \[[44](#src-44)\]). Детали и настройки — раздел 5.6.

| Инструмент | Роль в пайплайне | Кто и когда вызывает | 
| ----- | ----- | ----- | 
| **LSP клиента** | Навигация по символам и ссылкам; внешний сигнал диагностики типов/линтера | Агент на этапах `explore`, `/ovd-clarify`, `apply`, `quick-fix` | 
| **OpenSpec 2.4.1** | Управление жизненным циклом (`explore`, `propose`, `update`, `sync`, `apply`, `verify`, `archive`) через навыки и роутер `/openspec` (Раздел 4) | Разработчик и агент | 
| **`/ovd-clarify`** | Снятие неоднозначностей до генерации `specs/` | Агент на средних и крупных задачах | 
| **`ripgrep` (`rg`)** | Поиск `REQ-XXX`, строк и конфигов | Агент при трассировке требований и отладке | 
| **`xmllint`** | Валидация `review.xml` по `ovd-review.xsd` | `pre-commit` и CI через `ovd-validate-review.mjs` | 
| **`ast-grep`** | Проверка структурных привязок `openspec/ast-rules/*.yml` | Агент при рефакторинге и `pre-commit` / CI (`ovd-check-ast-rules.mjs`) | 
| **`ocr` (Delegation Mode)** | Детерминированный выбор diff и правил для построчного code review | Агент перед коммитом / PR (`/open-code-review-delegate`) | 
| **CoSAI `CodeGuard`** | Превентивная сверка с безопасными паттернами **до и во время** кода | Агент явно на этапах `specs`, `ovd-goldfish-review` и `apply` для критичных модулей | 
| **Cloudflare `security-audit`** | Пост-фактум аудит: `diff-review` (ветка/PR) и `unit-review` (эпик/CI) | Агент в финале `apply` (`diff-review`) и CI / перед релизом (`unit-review`) | 
| **Пакетное исполнение (Code Mode)** | Один скрипт на множество однородных read-вызовов; фильтрование в песочнице, в контекст — только итог | Агент на этапах `explore`, верификации и массовых сверок (Раздел 5.6) | 

> **Важно про `ast-grep` на Linux:** бинарник `sg` на Linux конфликтует со стандартной утилитой `sg` из пакета `shadow-utils`. В скриптах и командах всегда используйте полное имя `ast-grep`.

## 2. Матрица 16 проблем и решений

Каждое решение в руководстве классифицировано по уровню подтверждения: **A** — рецензируемое исследование (ведущая конференция/журнал); **B** — эмпирическое исследование или открытый бенчмарк; **C** — предварительные наблюдения (препринт или технический отчёт без рецензирования); **Инж.** — инженерная практика без отдельной научной оценки.

| № | Проблема | Решение в архитектуре | Источник | Класс | 
| ----- | ----- | ----- | ----- | ----- | 
| 1 | Потеря первоначального замысла (Intent Drift) | Схема `intent-driven`: обязательный `proposal.md` + `specs/` с `REQ-XXX` до генерации задач; спецификации фиксируют намерение, а не код | OpenSpec `schema.yaml` \[[7](#src-7)\] + CMU SDD Study \[[29](#src-29)\] | **B** | 
| 2 | Смещение внимания агента в длинном диалоге (Goldfish Effect) | Изоляция фаз: после `/ovd-clarify` и `review.xml` реализация начинается в **новой сессии** (или чистом субагенте) с чтением только `tasks.md` и `specs/` | Google Research \[[40](#src-40)\] + Chroma Context Rot \[[33](#src-33)\] | **C** | 
| 3 | Галлюцинации и неверные допущения в незнакомом коде | Поиск символов и ссылок через **LSP** + избирательные вопросы `a/b/c` в `/ovd-clarify` только при неоднозначности | `Ask or Assume?` \[[28](#src-28)\] + `AfterVibe` \[[37](#src-37)\] | **A / C** | 
| 4 | Неполное ревью перед кодом и снижение качества рассуждений из-за жёстких форматов | Агент сначала **свободно анализирует** пробелы (`<finding>`), а строгий формат XML/XSD (`review.xml`) используется только для контракта `verdict` | `Let Me Speak Freely?` \[[27](#src-27)\] | **A** | 
| 5 | Ложное прохождение ревью при критических ошибках | Строгая XSD-схема `ovd-review.xsd` + `ovd-validate-review.mjs` (запрет `verdict=READY` при `CRITICAL`, `covered="false"` и рассинхроне `REQ-XXX`) | Инженерная реализация гейта | **Инж.** | 
| 6 | Тихое расхождение спецификаций и кода (Spec Drift) | Структурные AST-привязки в `openspec/ast-rules/*.yml` с фильтром `files:` и проверкой в `pre-commit` (`ovd-check-ast-rules.mjs`) | Структурные AST-привязки \[[41](#src-41)\] | **C** | 
| 7 | Устаревшая и раздутая документация в `AGENTS.md` / `QWEN.md` | Лимит `AGENTS.md` ≤ 200 строк + вынос редких правил в навыки + `ovd-check-context-rot.mjs` + аудит **раз в неделю или после каждого спринта** | `Configuration Smells` \[[31](#src-31)\] + `Context Rot` \[[32](#src-32)\] + `Lessons Outlive Their Failures` \[[36](#src-36)\] | **B / C** | 
| 8 | Поломка смежных модулей при правках (Ripple Effects) | Трёхслойный поиск потребителей перед `proposal.md` (прямые LSP-ссылки/реализации + транзитивные DTO/модели/фикстуры + неявные строковые/схемные связи через `ast-grep`/`rg`), обязательная таблица `Impact Map` в `proposal.md`, двусторонний Code-to-Spec аудит в `review` и **Circuit Breaker** во время `apply` (немедленная остановка при обнаружении неучтённого узла) | `TDAD` \[[34](#src-34)\] | **C** | 
| 9 | Слепая починка кода, интринсик-повторы и зависание тестов | Обёртка `ovd-run-tests-with-trace.mjs` (таймаут + `killTree` + компактный `test-trace.jsonl`) и правило **Self-Debug**: перед правкой агент письменно объясняет код и причину сбоя строго по внешнему сигналу (тест, компилятор, LSP), без интринсик-повторов | Google Self-Debug \[[24](#src-24)\] + \[[25](#src-25)\] + \[[26](#src-26)\] + \[[38](#src-38)\] | **A / C** | 
| 10 | Хаос при параллельной работе над несколькими фичами | Определение активного change через `openspec status --all --json`, `OPENSPEC_CHANGE`, staged-файлы, а также `git worktree` и `Agent Board` | OpenSpec CLI \[[9](#src-9)\] + инженерный скрипт | **Инж.** | 
| 11 | Незадекларированные правки агента и потеря связности в эпиках | Поле `parent_epic` в `proposal.md` + сверка `git status --short` со списком файлов в `tasks.md` | `Gated Spec-Driven Workflow` \[[35](#src-35)\] | **C** | 
| 12 | «Подгонка» кода под падающие тесты (Reward Hacking) | Запрет менять существующие `assert`'ы без обновления `proposal.md` + опциональный прогон скрытых тестов (`HIDDEN_TESTS_DIR`) в CI | Инженерное правило + CI-практика | **Инж.** | 
| 13 | Отсутствие воспроизводимости проверок агента | Фиксация результатов проверок в `review.xml`, `test-trace*.jsonl` и JSONL-логах `Dynamic Workflows` | `TrajAudit` \[[39](#src-39)\] | **C** | 
| 14 | Замедление мелких багфиксов лишней бюрократией | Облегчённая схема `quick-fix`: пропускает `review.xml`, но требует `fail-to-pass` регрессионный тест до правки и LSP-проверку — на уровне шаблона `tasks.md` и навыков; из review-гейта (проверка `review.xml`/`verdict`) схема исключена полностью, тесты проверяются только при заданном `TEST_CMD`; для `quick-fix` гейт `ovd-validate-review.mjs` оставляет только сверку `Impact Map` ↔ `tasks.md` | `TDD-Bench Verified` \[[30](#src-30)\] | **B** | 
| 15 | Дрейф промптов и потеря инструкций на open-моделях (Qwen3.x) | Использование нативного диалекта промптов (`# Core Mandates` → `# Primary Workflows` → `# Final Reminder`), `enable_thinking: true` и отсутствие требований на лишние комментарии | `qwen-native-agents` \[[14](#src-14)\] | **B** | 
| 16 | Контекст раздувается сырым выводом инструментов и проверок (листинги, логи, трейсы) | Пакетное read-only исполнение: однородные проверки — одним сгенерированным скриптом, полный дамп в scratchpad-каталог, в ответ только расхождения; форматы вывода гейт-скриптов зафиксированы как контракты (Шаг 8) | Anthropic \[[44](#src-44), [45](#src-45)\] + Cloudflare \[[47](#src-47)\] + I-PTC \[[50](#src-50)\] | **Инж. / C** | 

> **Почему Self-Debug работает только с внешним сигналом:** исследование Google *Teaching Large Language Models to Self-Debug* \[[24](#src-24)\] показало прирост точности от 2–3 п.п. (Spider) до 9 п.п. на самых сложных задачах и до 12 п.п. (TransCoder, MBPP) — на уровне систем, генерирующих в 10 раз больше кандидатов. Однако сопутствующие работы \[[25](#src-25), [26](#src-26)\] доказали критическое условие: **объяснение («метод резиновой уточки») обязано опираться на внешний сигнал** (трейс упавшего теста, ошибку компилятора или диагностику LSP). Просьба «подумай ещё раз» без нового внешнего фидбека (intrinsic self-correction) последовательно ухудшает точность.

## 3. Пошаговое внедрение в проект

### Итоговая карта файлов в репозитории

```
.
├── AGENTS.md                        # Правила для агентов (<= 200 строк)
├── QWEN.md -> AGENTS.md             # Симлинк для Qwen Code (Windows: копия)
├── THREAT-MODEL.md                  # Модель угроз для Cloudflare security-audit
├── README.md                        # Краткий обзор каркаса
├── docs/                            # Полное руководство и происхождение внешних навыков
├── .gitignore                       # Исключение test-trace*.jsonl, junit.xml, baseline.json, .tmp/
├── .agents/skills/
│   ├── .openspec-target            # Маркер скоупа навыков (создаёт openspec; не редактировать)
│   ├── ovd-clarify/                 # Навык уточнения требований
│   ├── ovd-goldfish-review/         # Навык изолированного ревью
│   ├── ovd-spec-completeness/       # Навык сверки покрытия REQ-XXX
│   ├── ovd-blind-regeneration/      # Навык проверки полноты specs/
│   ├── ovd-fix-findings/            # Автоисправление недоделок после verify
│   ├── codeguard/                   # Правила безопасного кода (CoSAI)
│   ├── security-audit/              # Аудит безопасности (Cloudflare)
│   ├── open-code-review-delegate/   # Навык построчного ревью (ocr)
│   ├── ovd-route-task/              # Автовыбор сценария (Раздел 5.5)
│   └── openspec*/                   # Генерируемые навыки OpenSpec: entry openspec + 8 openspec-* (openspec update)
├── .qwen/                           # (опц., Раздел 5: Qwen Code оркестрация)
│   ├── agents/goldfish-reviewer.md  # Read-only субагент для ревью спеков
│   ├── fork-profiles/ro-research.md # Read-only профиль для fork-исследований
│   ├── skills/                      # Симлинки openspec*/ (openspec update)
│   └── workflows/                   # Сохранённые Dynamic Workflows (<name>.js; пусто до первого сохранения, README.md — инструкция)
├── .claude/skills/                  # Симлинки openspec*/ (openspec update)
├── openspec/
│   ├── config.yaml                  # Конфиг, rules и lifecycle.actions
│   ├── ast-rules/                   # Структурные AST-правила (+ auth-service.yml.example)
│   ├── schemas/intent-driven/       # Схема фич + templates/ (proposal, spec, design, review.xml, tasks)
│   ├── schemas/quick-fix/           # Схема багфиксов + templates/
│   ├── specs/                       # Спецификации системы (после archive)
│   ├── changes/                     # Активные изменения (changes)
│   └── changes/archive/             # Архив завершённых изменений
└── scripts/ovd/
    ├── ovd-run-apply-loop.sh             # Целевой цикл apply (Раздел 5)
    └── hooks/
        ├── ovd-review.xsd                # XSD-схема для review.xml
        ├── ovd-validate-review.mjs       # Проверка review.xml и REQ-XXX
        ├── ovd-check-ast-rules.mjs       # Проверка AST-правил (ast-grep)
        ├── ovd-check-context-rot.mjs     # Аудит путей в AGENTS/CLAUDE/QWEN.md
        ├── ovd-run-tests-with-trace.mjs  # Запуск тестов с таймаутом и трассой
        └── pre-commit                    # Git-хук (имя задано Git)

```

> Примечание: файлы `README.md`-заглушки (`openspec/specs/`, `openspec/changes/`, `openspec/ast-rules/`, `.qwen/workflows/`) фиксируют presence в git; `.gitignore` дополнительно исключает артефакты сборки и scratchpad-каталог `.tmp/` (`node_modules/`, `dist/`, `coverage/`, `.DS_Store`, `.tmp/`), `baseline.json` и типовые отчёты `security-audit` в корне репозитория — см. правила 8–9 в `AGENTS.md` и Раздел 5.6.

### Шаг 1. Установка базовых CLI-утилит

1. Установите **Node.js ≥ 22.20.0**, **OpenSpec 2.4.1** и **Open CodeReview**:

```
node -v   # must be >= v22.20.0
npm install -g @fission-ai/openspec@2.4.1
openspec --version
npm install -g @alibaba-group/open-code-review
ocr --version   # requires Git >= 2.41

```

> **Официальные способы установки OpenSpec** \[[54](#src-54)\]: помимо npm есть standalone-бинарник без Node.js (`curl -fsSL https://openspec.dev/cli/install.sh | sh` на macOS/Linux, `irm https://openspec.dev/cli/install.ps1 | iex` на Windows), Homebrew (`brew install openspec`) и Nix (`nix profile add github:Fission-AI/OpenSpec`). В гайде фиксируем npm-версию `2.4.1` ради воспроизводимости. `openspec update` проверяет новую версию CLI и обновляет установленные навыки (навыки сами по себе не обновляются); для standalone также есть `openspec install` — перевод с npm на standalone без переинициализации проектов.

2. Установите **`ripgrep`**, **`xmllint`** и **`ast-grep`**:

* **macOS (Homebrew):**

```
brew install ripgrep libxml2 ast-grep

```

* **Ubuntu / Debian:**

```
sudo apt-get update && sudo apt-get install -y ripgrep libxml2-utils
npm install -g @ast-grep/cli

```

* **Windows (PowerShell):**

```
winget install BurntSushi.ripgrep.MSVC
# xmllint: choco install xsltproc (includes xmllint) or in MSYS2: pacman -S libxml2
npm install -g @ast-grep/cli

```

> **Примечание для Windows (симлинки):** `openspec update` создаёт симлинки для навыков. Перед инициализацией включите в Windows **Developer Mode** и выполните `git config --global core.symlinks true`, иначе OpenSpec переключится на копирование файлов.

### Шаг 2. Инициализация OpenSpec и создание схем

#### Вариант А: Новый проект (Greenfield)

```
openspec init --scope project --tools qwen,claude
openspec config profile

```

`openspec init` \[[55](#src-55)\] создаёт `openspec/` (`config.yaml`, `specs/`, `changes/archive/`) и устанавливает навыки. С 2.1 по умолчанию используется **глобальный** scope (навыки в `~/.agents/skills/` на всю машину), поэтому `--scope project` здесь сознательный: навыки коммитятся в репозиторий рядом с кодом (маркер скоупа `.agents/skills/.openspec-target` \[[54](#src-54)\], запись `skillsScope: project` в `config.yaml` \[[5](#src-5)\]); альтернативы — флаг `--scope global` и переменная `OPENSPEC_SKILLS_SCOPE`. Флаг `--tools <id,…>` пропускает интерактивный выбор клиентов (список id — на странице Supported Tools \[[3](#src-3)\]); `--profile core|custom` переопределяет глобальный профиль для этого запуска.

В интерактивном меню `openspec config profile` \[[8](#src-8)\] показаны все **12 workflow**: 6 встроенных по умолчанию (`explore`, `propose`, `apply`, `update`, `sync`, `archive`) и 6 опциональных (`new`, `continue`, `ff`, `verify`, `bulk-archive`, `onboard`); роутер-навык `openspec` ставится с любым профилем. **Включите** `verify` (`openspec-verify-change`) и `bulk-archive` (`openspec-bulk-archive-change`) — в гайде они участвуют в пайплайне, но в core не входят. Невзаимодействующие формы: `openspec config profile core` (сброс к базовым шести) и `openspec config profile custom` (сохранённый набор). Затем синхронизируйте навыки и создайте схемы:

```
openspec update
openspec schema fork spec-driven intent-driven
openspec schema init quick-fix --description "Fast bugfix workflow with regression test and LSP checks" --artifacts proposal,tasks

```

#### Вариант Б: Существующий проект на OpenSpec 2.4.1 (Brownfield)

1. Завершите или заархивируйте текущие changes (`openspec archive <id>`).

2. Включите `verify` и `bulk-archive` через `openspec config profile` и выполните `openspec update`.

3. Создайте форк базовой схемы и схему `quick-fix`:

```
openspec schema fork spec-driven intent-driven
openspec schema init quick-fix --description "Fast bugfix workflow with regression test and LSP checks" --artifacts proposal,tasks

```

> **Важно:** `openspec schema fork` **не обновляет** `openspec/config.yaml` автоматически — схему по умолчанию мы пропишем вручную на следующем шаге.

> **Перенос сетапа между проектами:** каталоги `openspec/schemas/` с готовыми `intent-driven` / `quick-fix` можно публиковать как **preset-коллекцию** (репозиторий с `schemas/` и `presets/`, подключение `openspec preset` и полем `presets:` в `config.yaml`) \[[9](#src-9)\] — тогда новые проекты получают тот же набор схем и артефактов одной ссылкой вместо ручного копирования каркаса.

### Шаг 3. Настройка `openspec/config.yaml`

Замените содержимое `openspec/config.yaml` целиком \[[5](#src-5)\]:

```
schema: intent-driven
skillsScope: project

context: |
  This project uses an open-source, LSP-oriented OpenSpec + /ovd-clarify workflow.
  1. Before editing code, use LSP (Go to Definition, Find All References, Diagnostics).
  2. Every requirement in specs/ MUST have a unique ID such as REQ-001, REQ-002.
  3. Do NOT modify or weaken existing test assertions without explicit justification in proposal.md.
  4. Use `rg` (`grep_search`) for REQ-ID text search and `ast-grep` for structural code search.
  5. Self-Debug Rule: when a test fails or a compiler/LSP error occurs, first explain in writing what the code currently does and why the external signal (`test-trace.jsonl`, compiler error, or LSP diagnostic) indicates a mismatch. Never retry blindly without a new external signal.

rules:
  proposal:
    - "Specify `parent_epic: <id|null>` at the top of the document."
    - "Build the `Impact Map` table via exhaustive 3-layer repo search: (1) LSP (`Find All References`, `Implementations`, `Type Hierarchy`), (2) transitive DTO/model/fixture consumers, and (3) batched `rg`/`ast-grep` for string keys, routes, events, DI tokens, SQL, and configs."
    - "Record EVERY consumer of every changed symbol/contract in `Impact Map` with an explicit action (`update`, `migrate`, or `unchanged` with concrete rationale)."
  specs:
    - Write verifiable requirements with REQ-XXX identifiers.
    - When designing auth, crypto, SQL/DB, user input, file handling, APIs, or IaC, check the matching domain rules in `.agents/skills/codeguard/` before finalizing specs.
    - For auto-merge into openspec/specs/ on archive, format specs/<capability>/spec.md as delta specs (## ADDED/MODIFIED/REMOVED/RENAMED Requirements + #### Scenario:).
  design:
    - "Conditional artifact: create design.md only for cross-cutting changes (3+ modules), new external dependencies or data-model changes, security/performance/migration complexity, or unresolved technical ambiguity; skip it otherwise and say so."
    - "Reconcile design decisions against the full `Impact Map` from proposal.md; if repo-wide dependency discovery reveals broader coupling than assumed, update design.md to cover all affected boundaries."
    - Record decisions with rationale and alternatives; for trust-boundary decisions (auth, crypto, SQL/DB, input, files, API, IaC) cite the matching `.agents/skills/codeguard/` rule.
  review:
    - "Perform a two-way audit: (1) Spec-to-Code (verify every REQ-XXX against code/LSP) and (2) Code-to-Spec Audit (for every changed symbol/contract in proposal.md, independently run LSP references + batched rg/ast-grep across the entire repo to verify every consumer is accounted for in specs/ and Impact Map)."
    - "If ANY consumer of a changed contract exists in the repo and is missing from specs/ and Impact Map (or marked `unchanged` without valid proof), emit `<finding severity=\"CRITICAL\">Unaccounted consumer: <file>:<symbol></finding>` and set `verdict=NEEDS_REVISION`."
    - Cover every REQ-XXX from specs/ with a corresponding <requirement> element.
    - For REMOVED/RENAMED delta requirements (no implementation obligation) use covered='n/a'; unlike covered='false' it never blocks verdict=READY.
    - Record defects not tied to a single requirement (design-vs-specs conflicts, missing consumers, underspecified cross-cutting contracts) as top-level <finding severity="..."> elements before <verdict>.
    - Ensure `status` and `<verdict>` match (READY or NEEDS_REVISION).
  tasks:
    - "Break work into tasks sized at one module/contract boundary (not one import, not several modules); every task must be verifiable by tests and LSP diagnostics."
    - "Ensure every `update` and `migrate` row from proposal.md `Impact Map` is explicitly mapped to a task and a row in the Coverage Map."
    - "Within a task, identical read-only checks SHOULD run as one batch script instead of separate tool calls (see AGENTS.md rule 8)."
    - For medium and large tasks, append a "Coverage Map" table (REQ-XXX -> Code File -> Test) at the end.

operations:
  apply:
    guidance:
      - Before implementation, verify that review.xml exists and has verdict=READY (skip for quick-fix).
      - "Circuit Breaker on Unaccounted Scope: if during apply you discover ANY file, consumer, or contract dependency that must be changed but is NOT listed in `specs/` and `tasks.md` (`Impact Map`), STOP `apply` immediately. Do NOT expand the plan mid-apply or edit unlisted files; return to `/openspec-update-change` + `/ovd-goldfish-review` to re-run full impact analysis."
      - Before writing or editing security-relevant code (auth, crypto, SQL/DB, user input, files, API, IaC), explicitly read ONLY the matching domain reference file(s) in `.agents/skills/codeguard/` — usually one, some domains span 2-3 (SQL/DB -> input-validation-injection.md + data-storage.md). Do NOT load all CodeGuard rules at once.
      - After each task block, compare `git status --short` against the files listed in tasks.md to prevent untracked edits.
      - "On any test failure or LSP diagnostic error, apply Self-Debug: (1) cite the external signal (`test-trace.jsonl` / LSP), (2) explain the current code behavior and root cause, (3) apply the minimal fix."
      - If a key symbol signature or location changes, update the matching rule in openspec/ast-rules/*.yml.
      - Before checking off `- [x]` in tasks.md, verify EVERY linked REQ-XXX from specs/ against the actual code (LSP + `read_file`).
      - After all tasks and tests pass, run `/openspec-verify-change`, `/open-code-review-delegate`, and (for medium/large or security-critical changes) Cloudflare `security-audit` in `diff-review` mode once against `main` with `--baseline`.
  archive:
    guidance:
      - Use `/openspec-bulk-archive-change` for epics with child changes.
      - "Prefer the archive skills: they sync delta specs into `openspec/specs/` first (the CLI's deterministic merge is in maintenance mode). For a change without spec deltas (quick-fix, refactor, tooling, docs) set `skip_specs: true` in `openspec/changes/<id>/.openspec.yaml` before archiving (for `quick-fix` created via `openspec new change` the CLI writes it automatically); never set it while files exist under the change's `specs/`."

lifecycle:
  actions:
    verify-review-ready:
      title: Verify review.xml is READY before apply
      instructions: |
        Confirm that review.xml exists for the active change and has verdict=READY
        (skip this check for the quick-fix schema). If verdict=NEEDS_REVISION, stop and report.
    check-untracked-edits:
      title: Compare modified files before archive
      instructions: |
        Run `git status --short` and verify all modified files match tasks.md.
        If the change has no spec deltas (empty specs/, quick-fix, tooling), set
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

### Шаг 4. Настройка схем `intent-driven`, `quick-fix` и шаблонов

Схемы и артефакты настраиваются штатными средствами кастомизации OpenSpec \[[4](#src-4)\].

#### 4.1. Файл `openspec/schemas/intent-driven/schema.yaml`

```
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

`design` повторяет семантику встроенной схемы `spec-driven` \[[57](#src-57)\]: артефакт объявлен в графе (`review` требует `[specs, design]`), но **условный** — его `instruction` помечает его опциональным («create only if…»), и навыки `propose`/`ff` пропускают его, объявив пользователю; «Dependencies are enablers, not gates» — если `review` остаётся `blocked` только из-за пропущенного `design`, навыки пишут его всё равно. Статус `skipped` CLI резервирует за `skip_specs` (для `specs`), поэтому пропуск `design` — решение агента по `instruction`, а не состояние в графе.

**Важное различие для `specs/`** \[[56](#src-56)\): навык `/openspec-archive-change` перед переносом в архив сначала синхронизирует дельта-спецификации в `openspec/specs/` (через `/openspec-sync-specs`; CLI-мердж `openspec archive` — maintenance mode). Отсюда три маршрута архивации:

* **Дельта-формат** (`## ADDED/MODIFIED/REMOVED/RENAMED Requirements`, `### Requirement:`, `#### Scenario:`) — штатный путь: `/openspec-archive-change` валидирует и смержит дельты в `openspec/specs/<capability>/spec.md`.
* **Change без дельт вовсе** (рефакторинг, tooling, docs, `quick-fix`) — задайте **`skip_specs: true`** в `openspec/changes/<id>/.openspec.yaml` (для `quick-fix`, созданного через `openspec new change`, CLI проставляет поле сам): `openspec validate` принимает ноль дельт, а артефакты, генерирующие `specs/`, считаются выполненными (в `openspec status`/`view` артефакт помечается `skipped`). Поле нельзя задавать, если файлы в `specs/` уже есть — это ошибка валидации.
* **Свободные REQ-XXX без `#### Scenario:`** в существующих `specs/` (наследие до дельта-формата) — `skip_specs` недоступен (файлы есть), поэтому остаётся CLI-обход `openspec archive <id> --skip-specs --no-validate` (`--no-validate` помечен в CLI-справке как «not recommended, requires confirmation»); надёжнее мигрировать такие файлы в дельта-формат.

Если REMOVED-дельта опустошает capability, удаление главного спека при архивации требует `retire_capabilities: true` в том же `.openspec.yaml` (удаление восстанавливаемо только из git — это осознано оставлено автору change).

#### 4.2. Шаблон `openspec/schemas/intent-driven/templates/proposal.md`

Замените стандартный шаблон OpenSpec целиком: `parent_epic` в первой строке, замысел, обязательная таблица `Impact Map` со всеми найденными потребителями (заполняется трёхслойным поиском до генерации `tasks.md`), явные границы и раздел о целостности тестов.

```
parent_epic: null

# Change: <short title>

## Why

<Problem statement, user impact, and the intent this change must preserve.>

## What Changes

- <Behavioral change 1>
- <Behavioral change 2>

## Impact Map (Contract Consumers & Call-Sites)

<!-- Build via exhaustive 3-layer repo traversal:
1) LSP: Find All References, Implementations, Type Hierarchy
2) Transitive data flow: DTO/model fields, mappers, serializers, test fixtures
3) Implicit/string links via batched rg / ast-grep: routes, events, DI tokens, SQL, configs
Every consumer of every changed symbol/contract MUST appear below. -->

| Target Symbol / Contract | Consumer File / Location | Role (`def` / `call-site` / `impl` / `dto` / `schema` / `test` / `config`) | Action (`update` / `migrate` / `unchanged`) | Required Change or Rationale (if `unchanged`) |
| :--- | :--- | :--- | :--- | :--- |
| `<Module.method>` | `src/...` | `def` | `update` | <Exact signature or behavior change> |
| `<Module.method>` | `src/...` | `call-site` | `update` | <How caller adapts> |
| `<Module.method>` | `src/...` | `call-site` | `unchanged` | <Why existing call remains valid> |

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

Дельта-спецификация с `REQ-XXX` и `#### Scenario:` — навык `/openspec-archive-change` смержит её в `openspec/specs/<capability>/spec.md` (CLI-мердж — maintenance mode, см. примечание к Шагу 4.1 и `openspec archive --help`).

```
# Spec: <capability>

Every requirement MUST carry a unique `REQ-XXX` identifier. Use the delta format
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
### Requirement: REQ-00N <short title>
<Full updated requirement text.>
-->

## REMOVED Requirements

<!--
### Requirement: REQ-00N <short title>
**Reason**: <why it is removed>
-->

```

#### 4.4. Шаблон `openspec/schemas/intent-driven/templates/design.md`

Создайте файл целиком; структура повторяет встроенный шаблон `spec-driven` \[[57](#src-57)\] с двумя надстройками — отсылка к `codeguard` для решений на границах доверия и явное условие пропуска (ALIGN с полем `instruction` из Шага 4.1).

```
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

## Open Questions

<!-- Only genuinely deferrable unknowns - if a question would change specs/, the approach,
or the task breakdown, resolve it with the user now. Omit this section if none. -->

```

#### 4.5. Шаблон `openspec/schemas/intent-driven/templates/review.xml`

```
<review status="NEEDS_REVISION">
  <requirement req_id="REQ-001" covered="false">
    <finding severity="MAJOR">Describe the specification gap or conflict.</finding>
  </requirement>
  <requirement req_id="REQ-002" covered="true"/>
  <!-- REMOVED/RENAMED-дели (нет обязательства реализации): covered="n/a" — READY не блокирует.
       Конфликты вне конкретного REQ (design vs specs, недоопределённые сквозные контракты):
       top-level <finding severity="MAJOR">...</finding> перед <verdict>. -->
  <verdict>NEEDS_REVISION</verdict>
</review>

```

#### 4.6. Шаблон `openspec/schemas/intent-driven/templates/tasks.md`

Замените стандартный шаблон и оставьте «Coverage Map» в самом конце файла:

```
## 1. Implementation

- [ ] 1.1 <Implement one vertical slice at module/contract scope per `specs/` (single-file slice is fine); batch its read-only checks into one script.>
- [ ] 1.2 <Add or extend tests covering the new behavior.>

## 2. Verification

- [ ] 2.1 Verify LSP diagnostics are clean for every touched symbol.
- [ ] 2.2 Run `scripts/ovd/hooks/ovd-run-tests-with-trace.mjs` and apply Self-Debug on any failure.
- [ ] 2.3 Compare `git status --short` against the files listed here.

## Coverage Map (REQ -> Code -> Test)

| REQ-ID | Code File | Test | Status |
| :--- | :--- | :--- | :--- |
| REQ-001 | `src/...` | `tests/...` | `[ ]` |

```

#### 4.7. Схема и шаблоны для `quick-fix`

Схема сознательно не содержит артефакта `specs` — `openspec new change <id> --schema quick-fix` автоматически пишет поле **`skip_specs: true`** в `openspec/changes/<id>/.openspec.yaml` \[[56](#src-56)\], чтобы `openspec validate` и архивация проходили без дельт (детали — примечание к Шагу 4.1 и раздел 4.1Б); при создании change вручную проверьте наличие поля.

1. Замените сгенерированный `openspec/schemas/quick-fix/schema.yaml` целиком: у `tasks` появляется зависимость `requires: [proposal]`, а описания артефактов отражают цикл багфикса.

```
name: quick-fix
version: 1
description: Fast bugfix workflow with regression test and LSP checks

artifacts:
  - id: proposal
    generates: proposal.md
    description: Symptom, external signal, affected symbol, root cause, and Impact Map
    template: proposal.md
    requires: []

  - id: tasks
    generates: tasks.md
    description: Fail-to-pass regression test, Self-Debug, and minimal fix
    template: tasks.md
    requires: [proposal]

apply:
  requires: [tasks]
  tracks: tasks.md

```

2. Замените содержимое обоих файлов в `openspec/schemas/quick-fix/templates/` целиком:

* `openspec/schemas/quick-fix/templates/proposal.md`:

```
parent_epic: null

# Bugfix: <short title>

## Symptom & External Signal
Describe the observed behavior, expected behavior, and exact external signal (test trace, compiler error, or LSP diagnostic).

## Affected Symbol & Root Cause
- Target symbol (via LSP): `<Module.method / functionName>`
- Root cause (Self-Debug): <what the current code does and why the external signal indicates a bug>

## Impact Map (Contract Consumers & Call-Sites)

<!-- Build via exhaustive 3-layer repo traversal:
1) LSP: Find All References, Implementations, Type Hierarchy
2) Transitive data flow: DTO/model fields, mappers, serializers, test fixtures
3) Implicit/string links via batched rg / ast-grep: routes, events, DI tokens, SQL, configs
Every consumer of every changed symbol/contract MUST appear below. -->

| Target Symbol / Contract | Consumer File / Location | Role (`def` / `call-site` / `impl` / `dto` / `schema` / `test` / `config`) | Action (`update` / `migrate` / `unchanged`) | Required Change or Rationale (if `unchanged`) |
| :--- | :--- | :--- | :--- | :--- |
| `<Module.method>` | `src/...` | `def` | `update` | <Exact signature or behavior change> |
| `<Module.method>` | `src/...` | `call-site` | `update` | <How caller adapts> |
| `<Module.method>` | `src/...` | `call-site` | `unchanged` | <Why existing call remains valid> |

```

* `openspec/schemas/quick-fix/templates/tasks.md`:

```
## Tasks

- [ ] 1. Add a failing regression test (`fail-to-pass`) reproducing the bug (do NOT modify existing assertions) and capture the external failure signal.
- [ ] 2. Self-Debug: explain in writing what the target code does and why the external signal (`test-trace.jsonl` / LSP diagnostic) diverges from expectations, then apply the minimal fix.
- [ ] 3. Check all symbol references via LSP, verify zero diagnostics, and run the test suite.

```

#### 4.8. Проверка схем

Команды выполняются из корня проекта — каталога, содержащего `openspec/` (в каркасе это `template/`); в OpenSpec 2.4.1 группа `openspec schema` помечена как экспериментальная.

```
openspec schema validate intent-driven
openspec schema validate quick-fix

```

### Шаг 5. Установка локальных навыков в `.agents/skills/`

Создайте 5 базовых локальных навыков проекта в `.agents/skills/<имя-навыка>/SKILL.md` (читаются Qwen Code, Gemini CLI, OpenCode, Claude Code и Codex) \[[2](#src-2)\]. Ещё один — `ovd-route-task` (Раздел 5.5) — добавим ниже. Собственные навыки проекта используют префикс `ovd-` (openspec-verified development — имя руководства) — он отделяет их от генерируемых `openspec-*` и сторонних (`codeguard`, `security-audit`, `open-code-review-delegate`). Навыки ссылаются на скрипты из `scripts/ovd/hooks/` — эти файлы появятся на Шаге 8; порядок шагов менять не нужно.

1. **`.agents/skills/ovd-clarify/SKILL.md`**

```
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
1. Run an exhaustive 3-layer impact discovery across the entire repo in parallel: (a) LSP (`Find All References`, `Implementations`, `Type Hierarchy`), (b) transitive DTO/model/test-fixture usages, and (c) batched `rg` / `ast-grep` for string keys, routes, events, DI tokens, SQL, and configs. Dump full consumer inventory to `.tmp/clarify-impact.txt`.
2. Present a concise summary of discovered affected layers/consumers and formulate 2-5 multiple-choice questions (`a/b/c`). Question 1 MUST address contract compatibility across discovered consumers (e.g., `1a` preserve backward compatibility via adapter/default arguments vs `1b` update all discovered call-sites directly).
3. Stop and wait for the user's compact reply (e.g., `1a 2c 3b`), then record the decisions in `proposal.md` (`Impact Map`) and `specs/`.

# Final Reminder
Keep output brief and actionable. Never guess hidden contracts — ask first.

```

2. **`.agents/skills/ovd-goldfish-review/SKILL.md`**

```
---
name: ovd-goldfish-review
description: Isolated specification review generating review.xml validated against scripts/ovd/hooks/ovd-review.xsd.
---
# Core Mandates
- Read ONLY `proposal.md`, `specs/**/*.md`, and `design.md` (when present) of the active change (ignore prior conversation history).
- Do NOT modify source code; edit only `review.xml`.
- Analyze feasibility freely via LSP first, then produce strict XML.
- Make all independent read-only checks (reading `specs/`, LSP queries) in parallel.

# Primary Workflows
1. **Spec-to-Code Pass:** List all `specs/` files, extract every `REQ-XXX` in one batched grep pass, and verify referenced symbols, types, and dependencies in parallel via LSP. If `design.md` exists, check that its decisions match `specs/` and log a top-level `<finding>` on any contradiction.
2. **Code-to-Spec Audit (Impact Map Completeness):** Extract every changed symbol, type, route, event, or schema from `proposal.md`. Run a batched read-only pass (LSP References/Implementations + `ast-grep`/`rg` across the entire repo; write full dump to `.tmp/impact-audit.txt`) to find ALL consumers (direct, transitive DTO/fixtures, and string/config links). Compare against `proposal.md` (`Impact Map`) and `specs/`. Any unaccounted consumer or unproven `unchanged` entry MUST be logged as `<finding severity="CRITICAL">Unaccounted consumer: <path> (<symbol>)</finding>`.
3. Write `openspec/changes/<change-id>/review.xml`: map every `REQ-XXX` to `<requirement req_id="REQ-XXX" covered="true|false|n/a">`; use `covered="n/a"` for REMOVED/RENAMED delta requirements.
4. Set `status="NEEDS_REVISION"` and `<verdict>NEEDS_REVISION</verdict>` if any `<finding severity="CRITICAL">` or `covered="false"` exists; otherwise set `READY`.
5. Validate immediately: `xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd openspec/changes/<change-id>/review.xml` — fix schema errors and re-run until it validates.

# Final Reminder
Every `REQ-XXX` in `specs/` MUST appear in `review.xml` without omissions. Keep findings concise and factual.

```

3. **`.agents/skills/ovd-spec-completeness/SKILL.md`**

```
---
name: ovd-spec-completeness
description: 1-to-1 verification of REQ-XXX coverage in code and tests before commit.
---
# Core Mandates
- Never mark a requirement covered without directly inspecting the code and test via LSP / `read_file`.
- Do NOT modify or weaken existing test assertions.
- Make independent file reads in parallel; update `tasks.md` sequentially after checks complete.

# Primary Workflows
1. Run `openspec status --change "<id>" --json` and extract all `REQ-XXX` from `specs/` using `grep_search` (or `rg "REQ-\d+"`).
2. Verify each `REQ-XXX` against actual implementation code and tests (including edge cases and DB schemas). Run these homogeneous read-only checks as ONE generated batch script; write the full inventory dump to the scratchpad directory `.tmp/` (git-ignored) and report only uncovered or mismatched `REQ-XXX` in the reply.
3. Update the "Coverage Map" table in `tasks.md` and compare changed files against `git status --short`.

# Final Reminder
If any implementation gap is found, list the uncovered `REQ-XXX` explicitly and block the commit. Never claim full coverage without reading the actual files.

```

4. **`.agents/skills/ovd-blind-regeneration/SKILL.md`**

```
---
name: ovd-blind-regeneration
description: Verify that specs/ are self-contained enough for implementation in a fresh session without prior chat.
---
# Core Mandates
- Read ONLY `specs/**/*.md` and `tasks.md` without prior discussion history.
- Do NOT write code — only detect underspecified contracts via LSP.
- Make independent reads of `specs/` files in parallel.

# Primary Workflows
1. Reconstruct all input/output types, error formats, timeouts, and DB constraints from `specs/`.
2. **Localization Completeness Check:** Verify that for every `REQ-XXX`, `specs/` and `tasks.md` explicitly enumerate ALL target files, modules, and call-sites where changes must be applied. If an implementer in a fresh session would have to search the repository to discover "where else this symbol/contract is used", log `<finding severity="CRITICAL">Underspecified target locations for <REQ-XXX>: implementer would need repo-wide discovery</finding>` in `openspec/changes/<change-id>/review.xml`.
3. If implementation would require guessing any contract or target location, add `<finding severity="MAJOR|CRITICAL">` to `openspec/changes/<change-id>/review.xml`: nested in the affected `<requirement>` when tied to one REQ, top-level (before `<verdict>`) when cross-cutting.

# Final Reminder
Never invent missing contracts on behalf of the spec author — every ambiguity must be logged in `review.xml`.

```

5. **`.agents/skills/ovd-fix-findings/SKILL.md`**

```
---
name: ovd-fix-findings
description: Triage /openspec-verify-change, ocr, and security-audit findings: autonomously fix current-change defects using Self-Debug on external signals, leaving future tasks untouched.
---
# Core Mandates
- Strictly separate findings into: (A) current-change implementation/security defects and (B) future-stage work (prod rollout, E2E staging, sibling features).
- NEVER edit code or create stubs for group (B) — mark them `[DEFERRED]`.
- Self-Debug: before fixing any defect, explain in writing what the code does and why the external signal (`test-trace.jsonl`, LSP diagnostic, verify, `ocr`, or `security-audit` report) indicates a failure. Never edit blindly.
- Do NOT modify existing test assertions to fit broken code.
- Comments: default to none — do not add unnecessary comments during fixes.
- Batch the read-only inspection: gather reports and files via one generated script pass; apply fixes as direct, individually confirmed edits, never inside a script loop.

# Primary Workflows
1. Read `proposal.md`, `specs/**/*.md`, `tasks.md`, `test-trace.jsonl` (if present), and the verification / `ocr` / `security-audit` (`diff-review` artifacts in `$OUT` — skeleton convention `.tmp/security-audit/`: `review-result.json`, `review-comment.md`) report in one batched read-only pass (full inventory in the `.tmp/` scratchpad, not in chat), and run `openspec status --change "<change-id>" --json`.
2. Classify each finding (for `security-audit` diff-review, read `findings[]` of `review-result.json`: prioritize `severity: critical|high` with `confidence: high`; gate exit `2` means the review did not run — re-run it, do not fix; gate exit `3` — first complete the verdict check and act on `confirmed` findings only):
   - `[FIX_NOW]`: code/migration/test violates a `REQ-XXX` in current `specs/`, a task in `tasks.md`, or a code-review/security rule.
   - `[SPEC_CONFLICT]`: contradiction within `specs/` itself (requires `/openspec-update-change`, do not patch code blindly).
   - `[DEFERRED]`: requires prod environment, E2E staging, or belongs to future changes.
3. Sequentially for each `[FIX_NOW]`: write a brief Self-Debug explanation from the external signal -> fix the root invariant -> check LSP diagnostics and run `scripts/ovd/hooks/ovd-run-tests-with-trace.mjs`.
4. Update checkboxes and the "Coverage Map" in `tasks.md`, then re-run `/openspec-verify-change <change-id>` (and `ocr` / `security-audit` `diff-review` if they triggered the fix).

# Final Reminder
Confirm zero `[DEFERRED]` items were touched and all `[FIX_NOW]` items pass tests. Escalate to the user ONLY on `[SPEC_CONFLICT]`. Report outcomes faithfully.

```

#### Внешние открытые инструменты безопасности и ревью (`CodeGuard`, `ocr`, `security-audit`)

Все команды ниже выполняйте **из корня проекта** (относительные пути `.agents/skills/...` иначе уйдут не туда); фиксированные пути `/tmp/<name>` — одноразовые копии, при параллельных установках на общей машине замените их на `mktemp -d`.

1. **CoSAI Project CodeGuard (только превентивные правила `skills/codeguard/`):**

```
git clone --depth 1 https://github.com/cosai-oasis/project-codeguard.git /tmp/project-codeguard
rm -rf .agents/skills/codeguard
cp -r /tmp/project-codeguard/skills/codeguard .agents/skills/codeguard
rm -rf /tmp/project-codeguard

```

2. **Open CodeReview (`ocr`) в Delegation Mode:** (CLI ставится на Шаге 1; для `--format json` нужен `ocr` ≥ 1.9.0, для самого `ocr` — Git ≥ 2.41):

```
git clone --depth 1 https://github.com/alibaba/open-code-review.git /tmp/open-code-review
rm -rf .agents/skills/open-code-review-delegate
cp -r /tmp/open-code-review/skills/open-code-review-delegate .agents/skills/open-code-review-delegate
rm -rf /tmp/open-code-review

```

> Формат slash-команды `/open-code-review:delegate-review` появляется только при установке плагина `ocr` (Claude Code `/plugin marketplace add alibaba/open-code-review`; Copilot CLI `/plugins install ...`); в гайде и каркасе используется переносимый вариант — навык `open-code-review-delegate`, который читают все клиенты из `.agents/skills/`.

3. **Cloudflare `security-audit` (`diff-review` + `unit-review`):**

```
git clone --depth 1 https://github.com/cloudflare/security-audit-skill.git /tmp/security-audit-skill
mkdir -p .agents/skills
rm -rf .agents/skills/security-audit && cp -rL /tmp/security-audit-skill/skills/security-audit .agents/skills/security-audit
rm -rf /tmp/security-audit-skill

```

После установки выполните два разовых шага для точного `diff-review` без шума:

* Сгенерируйте в корне проекта `THREAT-MODEL.md` (командой агенту `write a threat model file for this repository`) и проверьте его вручную — файл фиксирует реальных атакующих и границы доверия \[[22](#src-22)\). Обязателен формат навыка: разделы `## System`, `## Principals`, `## Assets`, `## Wanted`, `## Not wanted`, `## Validation`, `## Surfaces`, где каждая поверхность — заголовок `### S1 <name>` со строкой `- paths: \`<glob>\`` — только по ним `diff-review` сопоставляет изменённые файлы с поверхностями (иначе все файлы попадают «unmapped», и surface-логика молча не работает). Скелет в правильном формате уже лежит в каркасе.

* Запустите первичный `unit-review` (в изолированном контейнере или CI), чтобы получить `baseline.json` — далее `diff-review` будет отсекать уже известные дефекты и не заблокирует текущие задачи. Храните `baseline.json` и отчёты аудита в приватном хранилище/артефактах CI, а не в публичном Git; при размещении внутри репозитория выводите артефакты аудитов в игнорируемый scratchpad (например, `OUT=.tmp/security-audit/`) — корневые копии имён отчётов (`findings.json`, `review-result.json`, `*.sarif` и др.) также исключены в `.gitignore` (Шаг 8).

* *(Опционально для CI — цикл Cisco Flywheel \[[20](#src-20)\]:)* если `diff-review` или `unit-review` выявил повторяющуюся архитектурную уязвимость вашего проекта, оформите её как локальное правило (антипаттерн + безопасный паттерн + тест) в `.agents/skills/codeguard/` и проверьте как обычный PR.

4. Обновите генерируемые навыки и симлинки OpenSpec (сторонние и `ovd-*` навыки клиенты читают напрямую из `.agents/skills/`, `openspec update` их не регистрирует):

```
openspec update

```

### Шаг 6. Создание `AGENTS.md` / `QWEN.md` и регламент аудита

Создайте файл `AGENTS.md` в корне репозитория (не более 200 строк). Для Qwen Code добавьте `QWEN.md` **симлинком** на тот же файл, чтобы правила не разъезжались:

```
ln -s AGENTS.md QWEN.md
```

*(На Windows без Developer Mode симлинк недоступен — создайте копию `cp AGENTS.md QWEN.md` и сверяйте оба файла в недельном аудите. `ovd-check-context-rot.mjs` читает оба имени.)*

```
## Engineering & OpenSpec Rules

1. **LSP & 3-Layer Impact Discovery First:** Before modifying code or finalizing `proposal.md` (across ALL workflows, including 1–2 file features and `quick-fix`), trace all consumers across 3 layers: (1) LSP (`Go to Definition`, `Find All References`, `Implementations`, `Type Hierarchy`), (2) transitive DTO/model/fixture usages, and (3) batched `rg` / `ast-grep` for string keys, routes, events, DI tokens, SQL, and configs. Record every consumer in `proposal.md` `Impact Map`.
2. **Search & AST:** Use `rg` (`grep_search`) for `REQ-XXX` and config lookups; use `ast-grep` for structural code search.
3. **Self-Debug on External Signals:** On any test failure or compiler/LSP error, first explain in writing what the code does and why the external signal (`test-trace.jsonl` / LSP) indicates a bug, then apply the minimal fix. Never retry blindly without a new external signal.
4. **Context Isolation (Goldfish Gate):** After `/ovd-clarify` and `verdict=READY` in `review.xml`, start the `apply` phase in a fresh session (or isolated subagent) reading only `specs/`, `tasks.md`, and target code files. For 1–2-file changes (guide §4.1A) the fresh session may be skipped: the author fills `review.xml` with `verdict=READY`, while the mechanical gate (`xmllint` + `ovd-validate-review.mjs`) stays mandatory.
5. **File Inventory:** After each task block, compare `git status --short` against files listed in `tasks.md`.
6. **Test Integrity:** Never rewrite existing assertions to pass broken code; if behavior intentionally changes, update `proposal.md` and `specs/` first.
7. **Security Gate:** Before editing auth, crypto, SQL/DB, user input, file handling, API, or IaC code, read the matching reference file(s) (1-3, not the whole skill) in `.agents/skills/codeguard/`. After tasks and tests pass on security-relevant or medium/large changes, run `security-audit` in `diff-review` mode.
8. **Batched Read-Only Execution:** Run homogeneous read-only checks (REQ tracing, file inventory, spec-vs-code diff) as one generated script over CLI utilities; write full dumps to the scratchpad directory `.tmp/` (git-ignored) and print only discrepancies (target: 20 lines or fewer). Mutating and externally visible operations go through direct, individually confirmed calls — never inside a generated script loop.
9. **Tool Output Contracts:** Parse tool and gate-script output strictly by the documented contracts (guide Step 8, "Output contracts" block); never guess field names, and never interpolate raw external text (tickets, logs, user input) into generated code — pass it via files or quoted argv.
10. **Circuit Breaker on Unaccounted Scope:** During `apply`, if you discover ANY file or contract consumer requiring changes that is NOT listed in `proposal.md` (`Impact Map`) and `tasks.md`, STOP `apply` immediately without editing unlisted files and escalate to `/openspec-update-change` + `/ovd-goldfish-review`.

```

**Регламент аудита `AGENTS.md` / `QWEN.md` *(раз в неделю или после каждого спринта)*:**

* Проверить размер файла (не более 200 строк).

* Удалить устаревшие инструкции и битые пути к файлам (дополнительно к `ovd-check-context-rot.mjs`).

* Перенести редкие инструкции (деплой, специфические миграции) в отдельные навыки `.agents/skills/<name>/SKILL.md`.

### Шаг 7. Настройка структурных AST-привязок (`ast-grep`)

1. Создайте шаблон правила `openspec/ast-rules/auth-service.yml.example` *(создавайте под реальные критичные символы проекта; обязательно указывайте `files:` и `severity: hint`)*:

```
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

```
cp openspec/ast-rules/auth-service.yml.example openspec/ast-rules/auth-service.yml

```

2. Создайте скрипт `scripts/ovd/hooks/ovd-check-ast-rules.mjs`:

```
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const rulesDir = 'openspec/ast-rules';
if (!fs.existsSync(rulesDir)) process.exit(0);

const files = fs.readdirSync(rulesDir).filter(f => f.endsWith('.yml') || f.endsWith('.yaml'));
for (const file of files) {
  const rulePath = path.join(rulesDir, file);
  const severities = [...fs.readFileSync(rulePath, 'utf8').matchAll(/^\s*severity:\s*([A-Za-z_]+)\s*$/gm)].map(m => m[1].toLowerCase());
  if (severities.some(s => s !== 'hint')) {
    console.error(`FAIL [ast-rule ${file}]: only severity: hint is allowed (error/warning make ast-grep exit non-zero on matches); found: ${severities.join(', ')}`);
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
  if (matches.length === 0) {
    console.error(`DRIFT [ast-rule ${file}]: rule matched 0 symbols in code (check symbol or files: filter)`);
    process.exit(1);
  }
}

```

### Шаг 8. Скрипты гейтов, XSD-схема и `pre-commit` хук

1. Добавьте в `.gitignore`:

```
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

```

2. Создайте **`scripts/ovd/hooks/ovd-review.xsd`**:

```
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
                  <xs:pattern value="REQ-[0-9]+"/>
                </xs:restriction>
              </xs:simpleType>
            </xs:attribute>
            <xs:attribute name="covered" type="CoveredType" use="required"/>
          </xs:complexType>
        </xs:element>
        <xs:element name="finding" type="FindingType" minOccurs="0" maxOccurs="unbounded"/>
        <xs:element name="verdict" type="VerdictType"/>
      </xs:sequence>
      <xs:attribute name="status" type="VerdictType" use="required"/>
    </xs:complexType>
  </xs:element>
</xs:schema>

```

3. Создайте **`scripts/ovd/hooks/ovd-validate-review.mjs`**:

```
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

function getStatusAll() {
  try {
    const raw = execFileSync('openspec', ['status', '--all', '--json'], {
      encoding: 'utf8',
      shell: process.platform === 'win32'
    });
    return JSON.parse(raw).changes || [];
  } catch (e) {
    console.error(`FAIL: unable to run "openspec status --all --json": ${e.message}`);
    process.exit(1);
  }
}

function isNonCodeFile(filePath) {
  return (
    filePath.startsWith('openspec/') ||
    filePath.startsWith('.agents/') ||
    filePath.startsWith('.qwen/') ||
    filePath.startsWith('.claude/') ||
    filePath.startsWith('.cursor/') ||
    filePath.startsWith('scripts/ovd/') ||
    ['AGENTS.md', 'CLAUDE.md', 'QWEN.md', '.gitignore'].includes(filePath)
  );
}

if (!fs.existsSync('openspec') && !fs.existsSync('.git')) {
  console.error('FAIL: run ovd-validate-review.mjs from the repository root');
  process.exit(1);
}

const changesDir = 'openspec/changes';
if (!fs.existsSync(changesDir)) process.exit(0);

const activeStatuses = getStatusAll();
if (activeStatuses.length === 0) process.exit(0);

const statusByName = new Map(activeStatuses.map(c => [c.changeName, c]));
const activeChanges = [...statusByName.keys()];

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

  // Verify Impact Map completeness and traceability (applies to all schemas, including quick-fix)
  const tasksPath = path.join(dir, 'tasks.md');
  if (fs.existsSync(propPath) && fs.existsSync(tasksPath)) {
    const propText = fs.readFileSync(propPath, 'utf8');
    const impactSection = propText.match(/## Impact Map[^\n]*\n([\s\S]*?)(?:\n## |$)/)?.[1] || '';
    const requiredFiles = new Set();

    for (const line of impactSection.split('\n')) {
      if (!line.trim().startsWith('|') || line.includes(':---')) continue;
      const cols = line.split('|').map(c => c.trim()).filter(Boolean);
      // Columns: [Target Symbol, Consumer File/Location, Role, Action, Rationale]
      if (cols.length >= 4 && /^(update|migrate)$/i.test(cols[3])) {
        const fileRef = cols[1].replace(/^`|`$/g, '').split(':')[0].trim();
        if (fileRef && !fileRef.startsWith('<')) requiredFiles.add(fileRef);
      }
    }

    // Changes with `skip_specs: true` (docs/tooling-only) are exempt from the non-empty-map
    // requirement; for quick-fix a code change is mandatory, so the exemption never applies.
    const osYamlPath = path.join(dir, '.openspec.yaml');
    const skipSpecs = statusObj.schemaName !== 'quick-fix' && fs.existsSync(osYamlPath) &&
      /^skip_specs:\s*true\s*$/m.test(fs.readFileSync(osYamlPath, 'utf8'));

    if (requiredFiles.size === 0 && !skipSpecs) {
      console.error(`FAIL [${entry}]: Impact Map in proposal.md has no valid update/migrate targets`);
      process.exit(1);
    }

    const tasksText = fs.readFileSync(tasksPath, 'utf8');
    for (const reqFile of requiredFiles) {
      if (!tasksText.includes(reqFile)) {
        console.error(`FAIL [${entry}]: Impact Map target "${reqFile}" (update/migrate) is missing from tasks.md`);
        process.exit(1);
      }
    }
  }

  if (statusObj.schemaName === 'quick-fix') continue;

  const tasksArt = (statusObj.artifacts || []).find(a => a.id === 'tasks');
  const hasTasks = tasksArt ? tasksArt.status === 'done' : fs.existsSync(path.join(dir, 'tasks.md'));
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
  if (verdict === 'READY' && reqTags.some(attrs => /\bcovered=["'](false|0)["']/.test(attrs))) {
    console.error(`FAIL [${entry}]: verdict=READY is invalid when uncovered requirements exist (covered="false")`);
    process.exit(1);
  }

  const xmlReqIds = new Set(
    reqTags.map(attrs => attrs.match(/\breq_id=["'](REQ-\d+)["']/)?.[1]).filter(Boolean)
  );

  const specReqs = new Set();
  const specsDir = path.join(dir, 'specs');
  if (fs.existsSync(specsDir)) {
    for (const f of listMarkdownFiles(specsDir)) {
      for (const m of fs.readFileSync(f, 'utf8').matchAll(/\b(REQ-\d+)\b/g)) {
        specReqs.add(m[1]);
        if (!xmlReqIds.has(m[1])) {
          console.error(`FAIL [${entry}]: ${m[1]} from specs/ is not covered by <requirement> in review.xml`);
          process.exit(1);
        }
      }
    }
  }

  for (const id of xmlReqIds) {
    if (!specReqs.has(id)) {
      console.error(`FAIL [${entry}]: stale req_id="${id}" in review.xml not found in specs/`);
      process.exit(1);
    }
  }
}

```

4. Создайте **`scripts/ovd/hooks/ovd-run-tests-with-trace.mjs`** *(переменная `TEST_JUNIT_XML` опциональна)*:

```
import fs from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';

const cmd = process.argv[2] || process.env.TEST_CMD;
if (!cmd) {
  console.error('FAIL: set TEST_CMD (e.g., TEST_CMD="npm test")');
  process.exit(1);
}

const rawSec = Number(process.env.TEST_TIMEOUT_SEC);
const timeoutMs = (Number.isFinite(rawSec) && rawSec > 0 ? rawSec : 300) * 1000;
const junitPath = process.env.TEST_JUNIT_XML || '';
const traceFile = process.env.TEST_TRACE_FILE || 'test-trace.jsonl';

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

child.stdout.on('data', d => {
  process.stdout.write(d);
  stdout = (stdout + d).slice(-8000);
});
child.stderr.on('data', d => {
  process.stderr.write(d);
  stderr = (stderr + d).slice(-8000);
});

const timer = setTimeout(() => {
  timedOut = true;
  killTree(child.pid);
}, timeoutMs);

const onSignal = sig => {
  killTree(child.pid);
  process.exit(sig === 'SIGINT' ? 130 : 143);
};
process.once('SIGINT', onSignal);
process.once('SIGTERM', onSignal);

child.on('close', code => {
  clearTimeout(timer);
  const records = [];
  const ts = new Date().toISOString();

  if (junitPath && fs.existsSync(junitPath)) {
    const xml = fs.readFileSync(junitPath, 'utf8');
    for (const m of xml.matchAll(/<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)) {
      const body = m[2];
      if (!body) continue;

      const attrs = m[1];
      const name = attrs.match(/\bname=["']([^"']+)["']/)?.[1] || 'unknown';
      const classname = attrs.match(/\bclassname=["']([^"']+)["']/)?.[1] || '';
      const testId = classname ? `${classname}::${name}` : name;

      const fail = body.match(/<(failure|error)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/);
      if (fail) {
        const failAttrs = fail[2] || '';
        const failBody = (fail[3] || '').trim().replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1').trim();
        const msg = failAttrs.match(/\bmessage=["']([^"']*)["']/)?.[1]
          || failBody.split('\n')[0]
          || fail[1];
        records.push(JSON.stringify({
          test_id: testId,
          status: 'FAIL',
          observed: msg,
          stack: failBody.slice(0, 1500),
          timestamp: ts
        }));
      }
    }
  }

  if (code !== 0 && records.length === 0) {
    records.push(JSON.stringify({
      test_id: 'test-suite',
      status: 'FAIL',
      exit_code: code,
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

```
import fs from 'node:fs';
import path from 'node:path';

const ignoredPrefixes = ['specs/', '.tmp/'];

for (const file of ['AGENTS.md', 'CLAUDE.md', 'QWEN.md']) {
  if (!fs.existsSync(file)) continue;
  const text = fs.readFileSync(file, 'utf8');
  for (const m of text.matchAll(/`([^`\n]+)`/g)) {
    const ref = m[1].trim();
    if (!ref || ref.startsWith('http') || ref.startsWith('/') || ref.includes('*') || ref.includes('<') || ref.includes(' ')) continue;
    if (!ref.includes('/') || ['a/b/c', 'true/false'].includes(ref)) continue;
    if (ignoredPrefixes.some(p => ref === p || ref.startsWith(p))) continue;
    if (!fs.existsSync(path.normalize(ref))) {
      console.warn(`WARN [context-rot]: missing path "${ref}" referenced in ${file}`);
    }
  }
}

```

6. Создайте **`scripts/ovd/hooks/pre-commit`** и подключите его к Git:

```
#!/usr/bin/env bash
set -euo pipefail

node scripts/ovd/hooks/ovd-validate-review.mjs
node scripts/ovd/hooks/ovd-check-ast-rules.mjs
node scripts/ovd/hooks/ovd-check-context-rot.mjs || true

if [ -n "${TEST_CMD:-}" ]; then
  node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs
fi

```

Выполните в корне проекта:

```
chmod +x scripts/ovd/hooks/pre-commit
git config core.hooksPath scripts/ovd/hooks

```

`core.hooksPath` работает на всех ОС и не зависит от симлинков — этот вариант зафиксирован в каркасе. Альтернатива — симлинк `ln -sf ../../scripts/ovd/hooks/pre-commit .git/hooks/pre-commit` (на Windows без Developer Mode скопируйте файл: `cp scripts/ovd/hooks/pre-commit .git/hooks/pre-commit`).

> Имя файла хука задаёт Git: `scripts/ovd/hooks/pre-commit` всегда называется `pre-commit`, без префикса `ovd-`.

7. **Опция для CI (`HIDDEN_TESTS_DIR`):**

```
if [ -n "${HIDDEN_TESTS_DIR:-}" ] && [ -d "${HIDDEN_TESTS_DIR}" ]; then
  HIDDEN_CMD="${HIDDEN_TEST_CMD:-${TEST_CMD:-}}"
  if [ -n "${HIDDEN_CMD}" ]; then
    TEST_TRACE_FILE=test-trace-hidden.jsonl node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs "${HIDDEN_CMD} \"${HIDDEN_TESTS_DIR}\""
  fi
fi

```

> **Оговорка:** гейты Шага 8 читают рабочее дерево, а не индекс git. Если вы коммитите не всё изменённое в дереве, убедитесь, что дерево и индекс совпадают (`git diff` пуст), иначе проверка выполнена для содержимого, отличного от коммитимого.

8. **Контракты вывода (для парсинга агентскими скриптами).** Исследования Anthropic и Amazon Science показывают: главная причина сбоев пакетного исполнения (Code Mode / PTC) — генерация скрипта «вслепую», по угаданным именам полей ответа \[[45](#src-45), [46](#src-46), [49](#src-49)\). Ниже — стабильные контракты этого стека; правило 9 `AGENTS.md` обязывает агенты читать вывод только по ним. Контракты совпадают с фактическим поведением скриптов Шага 8 (их менять не нужно):

| Источник | Контракт успеха | Контракт ошибки / провала |
| :--- | :--- | :--- |
| `ovd-validate-review.mjs`, `ovd-check-ast-rules.mjs`, `ovd-check-context-rot.mjs` | `exit 0`, stdout пустой (context-rot может печатать `WARN`-строки) | `exit 1`; в stdout/stderr строки формата `FAIL [<тег>]: <сообщение>` и `DRIFT [ast-rule <файл>]: <сообщение>`; context-rot — только `WARN [context-rot]: missing path "<путь>"` |
| `ovd-run-tests-with-trace.mjs` | `exit 0`; `test-trace.jsonl` удалён | провал — ненулевой код выхода тестовой команды (скрипт пробрасывает его; `1`, если записи junit есть, но команда завершилась с `0`), `124` (таймаут), `130`/`143` (SIGINT/SIGTERM). Провал фиксится в `test-trace.jsonl` (см. ниже) |
| Cloudflare `security-audit` (`diff-review`, гейт `gate.cjs`) | `exit 0`; артефакты в переданном `OUT` (конвенция каркаса — `.tmp/security-audit/`): `review-result.json` с полями `findings[].severity` ∈ `critical|high|medium|low`, `confidence` ∈ `high|medium|low`, `change` ∈ `introduced|reopened|exposed`; `review-comment.md`, SARIF | `1` — есть блокирующие находки; `2` — ревью **не выполнено** (отсутствует/битый вывод ревьюера — не путать с «чисто»); `3` — блокирующие находки ни одна не имеет `confidence: high` (нужен verdict-check: `confirmed|refuted|unclear`); `4` — diff-бюджет покрыт не полностью |
| `openspec status --all --json` | JSON вида `{ "changes": [ { "changeName": "<id>", ... }, ... ] }` — корневое поле `changes`, элемент идентифицируется по `changeName` (см. `getStatusAll` в `ovd-validate-review.mjs`) | ненулевой `exit` → отсутствие/поломка OpenSpec CLI |
| `review.xml` | строгий формат `ovd-review.xsd`: корень `<review status="READY|NEEDS_REVISION">`, `<requirement req_id="REQ-XXX" covered="true|false|n/a">` (`n/a` — для REMOVED/RENAMED-дельт, READY не блокирует), `<finding severity="CRITICAL|MAJOR|MINOR">` вложенно в `<requirement>` или top-level перед `<verdict>` (для конфликтов вне конкретного REQ), `<verdict>` | `xmllint`/`ovd-validate-review.mjs` блокируют: `verdict=READY` при `CRITICAL` (в любой позиции)/`covered="false"`, рассинхрон `status`≠`<verdict>`, лишние/отсутствующие `REQ-XXX` |

   Схема **`test-trace.jsonl`** (JSONL, по одному объекту в строке; создаётся только при провале, максимальные объемы полей закреплены в скрипте):

```
// запись на конкретный упавший тест (из JUnit XML):
{ "test_id": "<classname>::<name>", "status": "FAIL", "observed": "<сообщение>", "stack": "<до 1500 символов>", "timestamp": "<ISO8601>" }
// запись на провал без JUnit-детализации:
{ "test_id": "test-suite", "status": "FAIL", "exit_code": <int>, "timed_out": <bool>, "tail_stderr": "<до 1500 символов>", "tail_stdout": "<до 1500 символов>", "timestamp": "<ISO8601>" }

```

> Правила для генерируемых агентом скриптов: не читать поля, которых нет в контракте; молчаливый `exit 0` считать успехом без дополнительного «чтения глазами»; при `exit 1` разбирать только префиксы `FAIL `/`DRIFT `/`WARN `. Оценки объёма (`test-trace.jsonl` — единицы–десятки записей; `openspec status --all --json` — десятки изменений) служат сигналом: большой вывод фильтруется в скрипте, а не переносится в чат.

### Шаг 9. Smoke-test перед первым коммитом

Выполните в корне репозитория (после проверки удалите `fixtures/` и `openspec/changes/smoke-test/`):

```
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

node --check scripts/ovd/hooks/ovd-validate-review.mjs
node --check scripts/ovd/hooks/ovd-check-ast-rules.mjs
node --check scripts/ovd/hooks/ovd-run-tests-with-trace.mjs
node --check scripts/ovd/hooks/ovd-check-context-rot.mjs
bash -n scripts/ovd/hooks/pre-commit
xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd fixtures/review.xml
xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd fixtures/review-bad.xml
ast-grep --version

```

Для проверки негативного сценария создайте временный `change` (`openspec new change smoke-test`), добавьте `specs/smoke/spec.md` (с `REQ-001`), `tasks.md`, копию `fixtures/review-bad.xml` как `review.xml` и `proposal.md` с заполненной таблицей `Impact Map` (строка `update` на файл, который упомянут в `tasks.md`, например `| Foo.bar | src/smoke.ts | def | update | Изменение сигнатуры |`), затем запустите `OPENSPEC_CHANGE=smoke-test node scripts/ovd/hooks/ovd-validate-review.mjs` — скрипт должен завершиться с кодом `1`.

**Негативные тесты `Impact Map`** — в том же change замените `review.xml` на копию `fixtures/review.xml` (`verdict=READY`, чтобы блокировала только карта) и проверьте оба отказа:

1. **Пустая `Impact Map`:** оставьте в секции `## Impact Map` файла `proposal.md` только шапку и строки с файловыми ссылками-плейсхолдерами `<...>` (ни одной валидной строки `update`/`migrate`) — `OPENSPEC_CHANGE=smoke-test node scripts/ovd/hooks/ovd-validate-review.mjs` должен завершиться с кодом `1` и вывести `FAIL [smoke-test]: Impact Map in proposal.md has no valid update/migrate targets`.
2. **Пропуск узла в `tasks.md`:** добавьте в `Impact Map` строку `| Foo.bar | src/unlisted.ts | call-site | update | Adapt signature |`, не упоминая `src/unlisted.ts` в `tasks.md`, — скрипт должен завершиться с кодом `1` и вывести `FAIL [smoke-test]: Impact Map target "src/unlisted.ts" (update/migrate) is missing from tasks.md`.

## 4. Практическое использование: фичи и багфиксы по масштабу задач

OpenSpec 2.4.1 управляет разработкой через **навыки (skills)** — workflow-инструкции, которые агент читает и исполняет в чате IDE/CLI. Документированный цикл каждого изменения — пять шагов \[[1](#src-1)\]: **Explore** (продумать идею) → **Propose** (агент готовит план) → **Review** (вы правите план, пока нет кода) → **Apply** (агент строит по плану, желательно в свежей сессии) → **Archive** (спецификации пополняются тем, что реально построено).

Точки входа и контракты навыков (полная таблица — в Reference/Skills \[[2](#src-2)\]):

* `/openspec` — **роутер**, единая входная точка для любого запроса OpenSpec: проверяет состояние проекта и сам передаёт работу нужному навыку (устанавливается с любым профилем) \[[1](#src-1)\].

* `/openspec-explore` — режим исследования: агент изучает кодовую базу (у нас — через LSP), задаёт вопросы, сравнивает варианты; код не пишется, артефакты — только по просьбе зафиксировать решения.

* `/openspec-propose` — создаёт `openspec/changes/<name>/` и все артефакты схемы по графу `requires` (spec-driven: `proposal.md`, дельта-спеки `specs/`, условный `design.md`, `tasks.md`; intent-driven — плюс `review.xml`); останавливается на плане, код не пишет.

* `/openspec-update-change` — правит уже существующие артефакты change, сохраняя их согласованность (без аргумента прогоняет coherence-ревизию); каждую правку пишет только после вашего подтверждения, по одному артефакту за раз.

* `/openspec-apply-change` — реализует `tasks.md` до готовности или блокера, отмечает чекбоксы `- [x]`, отчитывается N/M; при завершении предлагает архивацию; действия `lifecycle:` доходят агенту через `openspec instructions apply --json`.

* `/openspec-sync-specs` — мержит дельты спеков change в `openspec/specs/` **без** архивации (change остаётся активным).

* `/openspec-verify-change` (optional) — проверка реализации против артефактов **в режиме отчёта**: scorecard Completeness / Correctness / Coherence + находки CRITICAL / WARNING / SUGGESTION с рекомендациями и оценкой готовности к архивации; ничего не меняет. Документация рекомендует прогонять verify в свежей сессии ради независимости — это ровно наш Goldfish Gate.

* `/openspec-archive-change` / `/openspec-bulk-archive-change` (optional) — предупреждают о незавершённых артефактах/задачах, с вашего согласия сначала синхронизируют дельты (через `/openspec-sync-specs`), затем переносят папку change в `openspec/changes/archive/YYYY-MM-DD-<name>/`; bulk берёт несколько changes сразу: пересечения по одной спеке синхронятся oldest-first только когда оба changes реализованы, при частичной реализации — синхронится только реализованный, иначе пропуск с предупреждением.

*(В Codex навыки вызываются с префиксом `$openspec-*`, в Kimi Code — `/skill:openspec-*`, в Qwen Code / Gemini CLI / OpenCode / Claude Code и большинстве других — `/openspec-*` \[[3](#src-3)\].)*

> **Сгенерированные навыки `openspec-*` каркас не редактирует** (они закрелены как немодифицированный вывод генератора 2.4.1 — см. `docs/third-party-skills.md`). Отсюда две известные шероховатости, обе безопасны: таблица роутера `/openspec` упоминает неустановленные optional-workflow навыки (`openspec-new-change`, `openspec-continue-change`, `openspec-ff-change`, `openspec-onboard`) — при попадании на такую строку роутер останавливается и предлагает включить их через `openspec config profile` + `openspec update`; frontmatter `allowed-tools: Bash(openspec:*)` не покрывает `mkdir`/`mv`/`git status`, которые выполняют archive/apply — это имеет значение только для клиентов со строгим allow-list тулов (например, Claude Code), где такие команды надо добавить в permissions-конфиг клиента.

### 4.0. Как наши шаги встраиваются в OpenSpec

Навыки `ovd-*`, гейты и внешние инструменты **не заменяют** шаги OpenSpec — они подключаются штатными механизмами кастомизации \[[4](#src-4)\]:

| Механизм (docs) | Что кастомизирует | Наши шаги в этом гайде |
| :--- | :--- | :--- |
| **Profiles** (`openspec config profile`) | какие workflow установлены | core-шестёрка + роутер; включаем optional `verify` и `bulk-archive` (Шаг 2) |
| **Schemas** (`openspec schema fork`) | артефакты, порядок, шаблоны | форк `intent-driven`: условный `design.md` как в spec-driven + наш артефакт `review.xml` между `specs`/`design` и `tasks`; шаблоны с `parent_epic`, REQ-XXX, Coverage Map (Шаг 4) |
| **`config.yaml: context`** | инструкции в каждый запуск workflow | LSP-first, REQ-XXX, Test Integrity, Self-Debug (Шаг 3) |
| **`config.yaml: rules.<artifact-id>`** | как писать конкретный артефакт | `proposal` (parent_epic), `specs` (codeguard, delta-формат), `design` (условность), `review` (XSD), `tasks` (Coverage Map) |
| **`config.yaml: operations.apply/archive.guidance`** | поведение агента во время apply/archive | codeguard перед правкой, `git status`-сверка, `/openspec-verify-change` + `ocr` + `diff-review` после задач, bulk-archive для эпиков, `skip_specs` |
| **`lifecycle:` actions + triggers** | дискретные шаги на контрольных точках (6 встроенных хуков + кастомные `custom.*`, modes `auto`/`suggest`) | `verify-review-ready` @ `change.apply.before`, `check-untracked-edits` @ `change.archive.before` |
| **Presets** (`openspec preset`, config `presets:`) | перенос сетапа между проектами | публикация `schemas/` каркаса как preset-коллекции вместо копирования (опция, Шага 2 примечание) |

Навыки `ovd-clarify`, `ovd-goldfish-review`, `ovd-fix-findings`, `codeguard`, `security-audit`, `open-code-review-delegate` живут в `.agents/skills/` как отдельные шаги: на них **ссылаются** `rules`, `guidance` и `lifecycle.actions` (механизмы 4–6), а порядок их вызова фиксируют Dynamic Workflows (Раздел 5.4). Ограничение из «Границ ответственности»: lifecycle — advisory (агент получает их через `openspec instructions`), поэтому жёсткие блоки остаются на `pre-commit`/CI.

Итоговый цикл — пять документных шагов OpenSpec; вызывается любой из них простым текстом в чате (при неопределённости — роутер `/openspec`, который сам разберётся и передаст работу нужному навыку). Колонка «наши дополнения» — то, чем мы расширяем документный шаг:

| Шаг OpenSpec | Что делает навык по умолчанию | Наши дополнения |
| :--- | :--- | :--- |
| **1. Explore** | `/openspec-explore` — исследует кодовую базу (у нас через LSP), задаёт вопросы, сравнивает варианты; код не трогает | `+ /ovd-clarify` (2–5 вопросов `a/b/c`), `+` fork `ro-research` / `/coordinate` на 3+ модулях |
| **2. Propose** | `/openspec-propose` — пишет план в `openspec/changes/<id>/` и останавливается на плане | артефакты по **нашей** схеме `intent-driven`: `proposal.md` (с обязательной таблицей `Impact Map` из трёхслойного поиска потребителей) → `specs/` (REQ-XXX) → `design.md` (условно) → `review.xml` → `tasks.md` |
| **3. Review** | вы читаете план; правки агент вносит через `/openspec-update-change` (каждую — после подтверждения) | `+ /ovd-goldfish-review` — независимое ревью с `review.xml`; **гейт: без `verdict=READY` к шагу 4 не идём** |
| **4. Apply** | `/openspec-apply-change` — реализует `tasks.md`, отмечает чекбоксы, отчитывается N/M, при завершении предлагает archive | `+` свежая сессия (Goldfish Gate = рекомендация самих доков), `+ codeguard` перед границами доверия, `+` Self-Debug по `test-trace.jsonl`, `+` сверка REQ перед каждым `- [x]`, `+` **Circuit Breaker**: остановка при неучтённом в `Impact Map` потребителе |
| **5. Archive** | `/openspec-archive-change` — сначала синхронизирует дельты в `openspec/specs/` (через `/openspec-sync-specs`), потом переносит папку в `changes/archive/YYYY-MM-DD-<id>/` | `+ /openspec-bulk-archive-change` для эпиков, `+ skip_specs: true` для changes без дельт, `+ unit-review` перед закрытием эпика |

**`Impact Map` обязателен во всех сценариях до `apply`** (4.1А, 4.1Б/`quick-fix`, 4.2, 4.3): таблица в `proposal.md` заполняется трёхслойным поиском потребителей (правило 1 `AGENTS.md`) до генерации `tasks.md`. Если при построении `Impact Map` обнаруживаются внешние потребители в других модулях — задача переводится из 4.1А в 4.2А (или 4.3А) **до генерации `tasks.md`**. Механически полноту и трассировку карты (`update`/`migrate`-строки ↔ `tasks.md`) проверяет `ovd-validate-review.mjs` (Шаг 8).

Между шагом 4 и коммитом — обязательная контрольная цепочка: `/openspec-verify-change` (отчёт, ничего не меняет) → при находках `/ovd-fix-findings` → `/open-code-review-delegate` → `security-audit diff-review` (средние/крупные и security-правки) → коммит через `pre-commit`. Архивация — только после зелёного коммита.

### Общая схема маршрутизации

Один вопрос определяет маршрут: **сколько модулей затрагивает правка и меняется ли публичный контракт?** Ответ выбирает строку таблицы; каждый сценарий ниже — это пошаговый воркфлоу с явными петлями «если провалились → вернуться на шаг N» (там же указаны все вызовы):

| Ситуация | Куда идти | Схема | Особенность маршрута |
| :--- | :--- | :--- | :--- |
| Фича в 1–2 файлах, контракт очевиден | **4.1А** | `intent-driven` | Goldfish-гейт ослаблен: `review.xml` заполняет автор, смена сессии не требуется; `Impact Map` обязателен — внешние потребители в других модулях переводят задачу в 4.2А/4.3А |
| Баг в 1–2 файлах, контракт не меняется | **4.1Б** | `quick-fix` | Нет `specs/` и `review.xml`; вместо них — `skip_specs: true` и fail-to-pass-тест сначала; `Impact Map` в `proposal.md` обязателен и для `quick-fix` |
| Фича на 3+ модуля / непонятные контракты | **4.2А** | `intent-driven` | Полный цикл: clarify → `design.md` → ревью-гейт READY → apply в новой сессии → verify → ocr + diff-review |
| Баг на 3+ модуля, контракт **не** меняется | **4.2Б**, маршрут 4.1Б | `quick-fix` | Как 4.1Б, но интеграционный fail-to-pass и расследование через `/coordinate` |
| Баг на 3+ модуля, контракт **меняется** | **4.2Б**, маршрут 4.2А | `intent-driven` | Как 4.2А: смена контракта = архитектурное решение, `design.md` обязателен |
| Эпик: несколько независимых changes | **4.3А** | `intent-driven` + дочерние по scale | Декомпозиция с `parent_epic`, параллельные worktree-воркеры по 4.2А, финальный `unit-review`, `bulk-archive` |
| Системный баг через весь стек | **4.3Б** | смешанная | Эпик-багфикс: послойная декомпозиция (quick-fix / intent-driven), при провале слоя перепроверяется весь эпик |
| Не знаете, что выбрать | `/openspec` (роутер) или `/ovd-route-task` | — | Роутер спросит недостающее и сам поведёт по нужному навыку |

### 4.1. Реализация небольшой задачи (1–2 файла)

Подходит, когда изменения локализованы, публичные контракты очевидны и не требуют межмодульной координации.

#### Сценарий А: Новая небольшая фича

Воркфлоу — пять шагов по порядку. Кратко:

```
1 /openspec-propose small-tweak        → план (артефакты в openspec/changes/small-tweak/)
2 /openspec-apply-change small-tweak   → код по tasks.md
3 /openspec-verify-change small-tweak  → отчёт; находки → /ovd-fix-findings → шаг 3
4 git commit (через pre-commit гейты)  → блокировка при провале; фикс → шаг 4
5 /openspec-archive-change small-tweak → sync спеков + перенос в archive/
```

**Шаг 1. План.** Наберите `/openspec-propose small-tweak` и опишите задачу (при неопределённости можно набрать `/openspec` — роутер сам вызовет propose). Агент выполнит трёхслойный поиск потребителей (правило 1 `AGENTS.md`) и создаст в `openspec/changes/small-tweak/`: `proposal.md` (`parent_epic: null`) с заполненной таблицей `Impact Map`, `specs/` с `REQ-001`, `tasks.md`; условный `design.md` пропустит и скажет об этом (правка не кросс-модульная); `review.xml` заполнит сразу с `verdict=READY`. Если `Impact Map` показал внешних потребителей в других модулях, задача переводится в 4.2А (или 4.3А) до генерации `tasks.md`. В этом сценарии уточнение `/ovd-clarify` и смена сессии (Goldfish Gate) пропускаются — правило 4 `AGENTS.md`; но механический гейт обязателен: `review.xml` должен проходить `xmllint` по `ovd-review.xsd` и `ovd-validate-review.mjs`.

**Шаг 2. Код.** Наберите `/openspec-apply-change small-tweak` в той же сессии. Агент идёт по чекбоксам `tasks.md`: вносит правки, пишет тест, смотрит диагностику LSP, отмечает `- [x]`. Правила: если правка касается границ доверия (auth, ввод, SQL, файлы, криптография, IaC) — агент сначала читает 1 релевантный файл из `.agents/skills/codeguard/` (для тривиальных UI/конфиг-правок — пропускается); при падении теста — **Self-Debug**: сначала письменное объяснение по `test-trace.jsonl`/LSP, потом фикс.

**Шаг 3. Верификация.** Наберите `/openspec-verify-change small-tweak` — агент сверит реализацию с планом и выдаст отчёт (Completeness / Correctness / Coherence + находки), ничего не меняя. Дальше:
* отчёт чистый → шаг 4;
* есть CRITICAL → `/ovd-fix-findings small-tweak` (агент чинит только относящееся к текущему change) → **вернитесь на шаг 3**;
* затронуты границы доверия → дополнительно прогоните `security-audit` в режиме `diff-review`.

**Шаг 4. Коммит.** Сверьте `git status --short` со списком файлов из `tasks.md` и коммитьте через `pre-commit` гейты:

```
TEST_CMD="npm test" git commit -m "feat: small tweak"

```

Если гейт заблокировал — флаг `--no-verify` запрещён: агент читает внешний сигнал (`test-trace.jsonl` / `ovd-validate-review.mjs` / `ovd-check-ast-rules.mjs`), делает Self-Debug, исправляет и **повторяет шаг 4**.

**Шаг 5. Архивация.** Наберите `/openspec-archive-change small-tweak`: навык сверит незакрытые задачи, синхронизирует дельта-спеки в `openspec/specs/` и перенесёт папку в `openspec/changes/archive/YYYY-MM-DD-small-tweak/`. CLI `openspec archive small-tweak` допустим (merge — maintenance mode); обход `--skip-specs --no-validate` нужен только наследственным свободным REQ-спекам без `#### Scenario:` (примечание к Шагу 4.1).

#### Сценарий Б: Исправление небольшого бага

Кратко (номера шагов — подробно ниже):

```
1 /openspec-explore <баг>                → найдено место бага через LSP, код не тронут
2 openspec new change <id> --schema quick-fix  (skip_specs: true проставится сам)
3 заполнить proposal.md (+ Impact Map) + tasks.md → план: сначала тест, потом фикс
4 /openspec-apply-change <id>            → 4a fail-to-pass тест → 4b Self-Debug+фикс → 4c проверки
5 /open-code-review-delegate             → находки → /ovd-fix-findings → повтор 4c
6 git commit                             → провал гейта → Self-Debug → повтор 6
7 /openspec-archive-change <id>          → перенос в archive/ (дельт нет — skip_specs)
```

**Шаг 1. Локализация.** Наберите `/openspec-explore <описание бага>`: агент через LSP (Go to Definition + Find All References) находит проблемный символ и всех его вызывающих. Код на этом шаге не меняется.

**Шаг 2. Пустой change со схемой `quick-fix`.** В терминале:

```
openspec new change fix-token-bug --schema quick-fix

```

В `openspec/changes/fix-token-bug/.openspec.yaml` запишется `schema: quick-fix` — по нему гейт `ovd-validate-review.mjs` не требует `review.xml` — и **`skip_specs: true`** \[[56](#src-56)\]: при создании через `openspec new change` CLI пишет это поле сам для схемы без спеков (при ручном создании проверьте наличие). В схеме `quick-fix` нет спеков, это штатное объявление «change без дельт» — валидация и архивация пройдут без обходных флагов.

**Шаг 3. План.** Дайте агенту заполнить артефакты (можно одной `/openspec-propose` со схемой `quick-fix`): `proposal.md` — симптом, точный внешний сигнал (упавший тест / ошибка компилятора / LSP-диагностика), целевой символ, root-cause и `Impact Map` — все потребители целевого символа, найденные трёхслойным поиском (`quick-fix` не исключение: правка кода обязательна, поэтому гейт Шага 8 требует непустую карту и присутствие каждого `update`/`migrate` файла в `tasks.md`); `tasks.md` — шаги 4a–4c.

**Шаг 4. Фикс.** Наберите `/openspec-apply-change fix-token-bug`. Агент делает строго по порядку:
* **4a.** Сначала пишет **падающий** регрессионный тест (старые `assert`'ы не трогает) и фиксирует сигнал падения в `test-trace.jsonl`.
* **4b.** Self-Debug: письменно объясняет, что делает текущий код и почему внешний сигнал указывает на баг (если баг security-связанный — читает 1 релевантное правило `codeguard`), затем вносит **минимальный** фикс.
* **4c.** Проверяет все ссылки символа через LSP и диагностику, прогоняет тесты; при security-фиксе — ещё `security-audit diff-review`.

**Шаг 5. Ревью кода.** Наберите `/open-code-review-delegate` (построчное ревью дифа силами текущего агента). Есть замечания → `/ovd-fix-findings` исправляет их по внешнему сигналу → **вернитесь на 4c** (перезапуск тестов и `ocr`) до чистого прохода.

**Шаг 6. Коммит.**

```
OPENSPEC_CHANGE=fix-token-bug TEST_CMD="npm test" git commit -m "fix(auth): handle expired token"

```

Если регрессионный тест падает или `pre-commit` блокирует — читаем свежий `test-trace.jsonl`, повторяем Self-Debug по новому сигналу (не ослабляя `assert`'ы), корректируем фикс и **повторяем шаг 6**.

**Шаг 7. Архивация.** Наберите `/openspec-archive-change fix-token-bug`: благодаря `skip_specs: true` проходит без дельт и без флагов; папка окажется в `openspec/changes/archive/YYYY-MM-DD-fix-token-bug/`.

### 4.2. Реализация средней задачи (3+ модуля)

#### Сценарий А: Новая средняя фича

Кратко — девять шагов (стрелки попетли — куда возвращаться при провале):

```
1 /openspec-explore            → изучение модулей (код не тронут)
2 /ovd-clarify                 → ваши ответы 1a 2c 3b
3 /openspec-propose <id>       → proposal.md, specs/, design.md (здесь обязателен)
4 /ovd-goldfish-review         → review.xml; NEEDS_REVISION → /openspec-update-change → шаг 4
                               → READY → агент дозаполняет tasks.md (Coverage Map)
5 (новая сессия) /openspec-apply-change <id>   → код по tasks.md
                               → неучтённый потребитель (Circuit Breaker) → шаг 4
6 /openspec-verify-change <id> → находки → /ovd-fix-findings → шаг 6
                               → [SPEC_CONFLICT] → шаг 4
7 /open-code-review-delegate + security-audit diff-review --baseline
                               → находки → /ovd-fix-findings → перепрогон тестов → шаг 7
8 git commit                   → провал гейта → Self-Debug → шаг 8
9 /openspec-archive-change <id> → sync дельт + archive/YYYY-MM-DD-<id>/
```

**Шаг 1. Исследование.** Наберите `/openspec-explore <тема>`: агент изучает затронутые модули через LSP. При 3+ модулях он делает это параллельными **fork-субагентами** с профилем `ro-research` (Раздел 5.1) — это экономия токенов на общем префиксе промпта, вас не касается.

**Шаг 2. Уточнение.** Наберите `/ovd-clarify`. Агент задаст 2–5 вопросов с вариантами (контракты, edge-кейсы, миграции, обработка ошибок); вы отвечаете кратко, например `1a 2c 3b`. Решения попадут в `proposal.md` и `specs/`.

**Шаг 3. План.** Наберите `/openspec-propose <id>`. Агент создаёт `openspec/changes/<id>/`: `proposal.md` (`parent_epic: null`), `specs/**/*.md` с `REQ-001..REQ-00N` (при auth/БД/API/криптографии — сверка контрактов с релевантным доменом `codeguard`), и **`design.md`** — для средней задачи условие условного артефакта («кросс-модульная правка 3+») выполнено, поэтому он создаётся: решения с альтернативами, риски `[Risk] -> Mitigation`, план миграции. `tasks.md` на этом шаге не финализируем (см. шаг 4). Штатный `/openspec-propose` пишет весь transitive closure `requires` за один проход — `tasks.md` и placeholder `review.xml` (`NEEDS_REVISION` по шаблону) появятся сразу; это не противоречит порядку: финализация `tasks.md` — Coverage Map после `READY` (шаг 4), а `verdict` до ревью не трогаем, коммит-гейт его и заблокирует.

**Шаг 4. Независимое ревью плана — Goldfish-гейт.** Наберите `/ovd-goldfish-review`. Что происходит: агент перечитывает `proposal.md`, `specs/`, `design.md` «чистым взглядом» (без истории диалога propose), сверяет символы и контракты через LSP и заполняет `review.xml`: покрытие каждого `REQ-XXX` + `verdict`.

   * Что вызывать решается так: **обычно — навык `/ovd-goldfish-review`** (работает в любом клиенте). Изолированный read-only субагент `goldfish-reviewer` (Раздел 5.1) — это тот же навык, но запущенный в чистом контексте автоматически; так он стоит в workflow Раздела 5.4 и так удобнее на эпиках. Ручной прогон в живом чате = навык.
   * `/ovd-blind-regeneration` — **не замена goldfish, а ужесточение**: после goldfish, только для сложных API. Проверяет самодостаточность спеков (можно ли реализовать в новой сессии, не додумывая контракты), дописывает пробелы как `<finding>` в тот же `review.xml` → после него goldfish-цикл повторяется.
   * **Если `verdict=NEEDS_REVISION`:** вызовите `/openspec-update-change <id>` с текстом «Fix findings from review.xml» — агент исправит `proposal.md`, `specs/`, `design.md` (каждую правку подтверждает) → **повторите шаг 4**. Цикл до `READY`.
   * **После `READY`** агент формирует `tasks.md` с «Coverage Map» (REQ → файл → тест).

**Шаг 5. Код в чистой сессии.** Откройте **новую чистую сессию** и наберите `/openspec-apply-change <id>` — в контексте должны быть только `specs/`, `tasks.md` и код (это и Goldfish Gate, и прямая рекомендация доков для apply). Агент идёт по чекбоксам: перед критичным модулем читает только нужный домен `codeguard`; при падении тестов — Self-Debug по `test-trace.jsonl`/LSP; при изменении сигнатур — правит `openspec/ast-rules/*.yml`; `- [x]` ставит только после сверки каждого связанного REQ с реальным кодом.

   **Circuit Breaker.** При обнаружении первого же неучтённого потребителя изменённого контракта (отсутствует в `Impact Map` `proposal.md`, `specs/` и `tasks.md`) агент немедленно останавливает `apply`, не правит неучтённые файлы и не расширяет план на ходу, а возвращает change в `/openspec-update-change` (полный пересбор `Impact Map`) → повторный `/ovd-goldfish-review` до нового `verdict=READY` → **шаг 5**. В автономном цикле Раздела 5.5 та же остановка фиксируется маркером `SCOPE_DRIFT:` (выход цикла с кодом `2`).

   Вместо ручной работы — терминальный цикл `TEST_CMD="npm test" ./scripts/ovd/ovd-run-apply-loop.sh <id>` (Раздел 5.5).

**Шаг 6. Верификация реализации.** Наберите `/openspec-verify-change <id>` (отчёт: Completeness / Correctness / Coherence, ничего не меняет) и `/ovd-spec-completeness` (жёсткая сверка каждый REQ ↔ код/тесты).
   * Находки → `/ovd-fix-findings <id>`: чинит только `[FIX_NOW]` (текущий change), `[DEFERRED]` помечает как будущее, код будущих этапов не трогает → **вернитесь на шаг 6**.
   * `[SPEC_CONFLICT]` (противоречие в самих спеках) → код дальше не правим → **шаг 4** (`/openspec-update-change` + перепрочитать ревью до READY).

**Шаг 7. Ревью кода.** Наберите `/open-code-review-delegate` (построчное ревью дифа) и обязательный для средней задачи Cloudflare `security-audit` в режиме **`diff-review`** против `main` с `--baseline`. Находки → `/ovd-fix-findings` (Self-Debug по строке/вектору атаки; приоритет — `severity: critical|high` при `confidence: high`; при `change: exposed|reopened` — сверяться с baseline) → перепрогон `ovd-run-tests-with-trace.mjs` → **повтор шага 7** до чистого. Коды выхода гейта — по контракту Шага 8.8 (выход `2` означает «ревью не выполнено» — перезапуск, а не фикса).

**Шаг 8. Коммит.** Сверка `git status --short` ↔ файлы из `tasks.md`, затем:

```
OPENSPEC_CHANGE=add-oauth2 TEST_CMD="npm test" git commit -m "feat(auth): add OAuth2"

```

Провал `pre-commit` — по внешнему сигналу, Self-Debug, повтор шага 8 (`--no-verify` запрещён).

**Шаг 9. Архивация.** Наберите `/openspec-archive-change add-oauth2`: навык синхронизирует дельты `specs/` в `openspec/specs/` и перенесёт change в `archive/YYYY-MM-DD-add-oauth2/`.

#### Сценарий Б: Исправление сложного / межмодульного бага

Когда баг затрагивает 3+ модуля (гонка состояний, рассинхрон кэша и БД, ошибка контракта между сервисами). Кратко:

```
1 /openspec-explore + /coordinate investigate <баг>   → root cause + точки проявления в Impact Map (только чтение)
2 выбор схемы: контракт не меняется  → сценарий 4.1Б (quick-fix + skip_specs)
               контракт меняется     → сценарий 4.2А полностью (с design.md)
3 воспроизведение: интеграционный fail-to-pass тест + Self-Debug + минимальный фикс
4 верификация и ревью: цикл провалов (см. ниже)
5 git commit (OPENSPEC_CHANGE=<id>) → /openspec-archive-change <id>
```

**Шаг 1. Расследование.** Наберите `/openspec-explore` и `/coordinate investigate <описание бага>` (Agent Team) или запустите параллельных fork-субагентов `ro-research`: логи, схема БД и ссылки LSP проверяются одновременно, файлы никто не правит. Все найденные точки проявления бага выгружаются напрямую в таблицу `Impact Map` файла `proposal.md` (созданного на шаге 2/3 change): `/coordinate` и профиль `ro-research` возвращают результаты строками `Symbol | File | Role | Action | Rationale` (Раздел 5.1), карта не пересобирается вручную по памяти.

**Шаг 2. Выбор схемы по итогу расследования:**
* фикс **не меняет** публичный контракт → идём по сценарию 4.1Б (`quick-fix` + `skip_specs: true`), но с интеграционным тестом вместо юнит-регрессии;
* фикс **меняет** API, схему БД или требования в `openspec/specs/` → идём по сценарию 4.2А полностью: `design.md` обязателен (изменение контракта — архитектурное решение), полный `ovd-goldfish-review` с гейтом READY.

**Шаг 3. Воспроизведение и фикс.** Агент пишет интеграционный `fail-to-pass` тест, фиксирует `test-trace.jsonl`, делает **Self-Debug-объяснение** цепочки вызовов по трейсу и вносит исправления (шаги 4a–4c сценария 4.1Б).

**Шаг 4. Циклы при провалах:**
* `NEEDS_REVISION` (для 4.2А-маршрута) → `/openspec-update-change` → перепрочитать `ovd-goldfish-review` до READY;
* провал `/openspec-verify-change`, `ocr` или `security-audit` → `/ovd-fix-findings` чинит через Self-Debug → повтор интеграционного теста, `ocr` и соответствующего шага 4.2А.

**Шаг 5. Коммит и архивация.** Коммит с `OPENSPEC_CHANGE=<id>` (шаг 8 из 4.2А или шаг 6 из 4.1Б), архивация — шагом 9 из 4.2А или шагом 7 из 4.1Б соответственно.

### 4.3. Реализация крупной задачи (эпик)

#### Сценарий А: Новый крупный эпик

Кратко:

```
1 /openspec-propose epic-billing        → proposal.md (границы) + design.md (архитектура эпика)
2 декомпозиция: billing-db / billing-api / billing-webhooks, в каждом parent_epic: epic-billing
3 каждый дочерний change = полный сценарий 4.2А, параллельно в git worktree (субагенты/Team/Board)
   локальный дефект      → /ovd-fix-findings в воркере → повтор проверок воркера
   [SPEC_CONFLICT] между модулями → пауза зависимых воркеров → шаг 4
4 /openspec-update-change (эпик + затронутые дети) → ovd-goldfish-review до READY → возврат шага 3
5 security-audit unit-review --baseline --stale-only на ветку эпика
6 git commit каждого ребёнка (OPENSPEC_CHANGE=<child-id>) → /openspec-bulk-archive-change
```

**Шаг 1. Родительский эпик.** Наберите `/openspec-propose epic-billing`: в `proposal.md` — общая архитектура и границы (`parent_epic: null`), в `design.md` — сквозные технические решения эпика (для кросс-слойной правки условие условного артефакта заведомо выполнено). Если эпик меняет сервисы, роли или внешние интеграции — обновляется `THREAT-MODEL.md`.

**Шаг 2. Декомпозиция.** Создаются независимые дочерние changes (`billing-db`, `billing-api`, `billing-webhooks`; `openspec new change <id>` — или навык `/openspec-new-change`, если включить optional workflow `new` через `openspec config profile`, см. Шаг 2). В `proposal.md` каждого — `parent_epic: epic-billing`; гейт `ovd-validate-review.mjs` проверяет, что родитель существует.

**Шаг 3. Исполнение дочерних changes.** Каждый дочерний change проходит **полный цикл 4.2А, шаги 1–9** (включая `codeguard` и `diff-review` на каждый дочерний PR). Для параллельной работы — отдельные `git worktree` + субагенты, **Agent Team** (`/coordinate`) или **Agent Board** (Раздел 5); пишущему агенту — только свой worktree.
* *Локальный дефект `[FIX_NOW]` в дочернем* — воркер сам чинит через `/ovd-fix-findings` с `OPENSPEC_CHANGE=<child-id>` и перепрогоняет свои проверки; эпик этого не замечает.
* *Эпик не архивируется, пока не закрыты все дочерние ветки.*

**Шаг 4. Конфликт контрактов между дочерними модулями (`[SPEC_CONFLICT]`).** Зависимые воркеры ставятся на паузу → `/openspec-update-change` правит `proposal.md` / `specs/` / `design.md` родительского эпика и затронутых детей → `ovd-goldfish-review` до `READY` → **возврат на шаг 3** (возобновление apply).

**Шаг 5. Финальный аудит эпика.** На ветку эпика запускается инкрементальный Cloudflare `unit-review` (`--baseline --stale-only` — \~16–20% стоимости полного прогона \[[22](#src-22)\]): ищем межмодульные уязвимости (`cross-unit`, `entry-point`), которых не видит пофайловое ревью детей.

**Шаг 6. Пакетная архивация.** Дочерние changes коммитятся с `OPENSPEC_CHANGE=<child-id>`, затем `/openspec-bulk-archive-change`: навык показывает активные changes, вы выбираете (или «all»), он сверяет пересечения дельт по одной спеке и синхронизирует реализованные дельты (oldest-first — когда оба пересекшихся changes реализованы; при частичной реализации синхронится только реализованный, иначе пропуск с предупреждением) \[[2](#src-2)\], после чего переносит все выбранные в `archive/`.

#### Сценарий Б: Исправление системного / архитектурного бага

Для масштабных сбоев по всему стеку (сквозная уязвимость авторизации, массовая утечка памяти, деградация контракта во всех сервисах). Кратко:

```
1 /openspec-propose epic-fix-auth-leak   → инвариант в proposal.md + design.md
2 /coordinate investigate …              → все точки проявления бага (read-only)
3 декомпозиция по слоям: локальные фиксы → quick-fix (+skip_specs),
  смена контрактов → intent-driven (+design.md); у детей parent_epic: epic-fix-auth-leak
4 каждый ребёнок = свой сценарий 4.1Б / 4.2А; первый шаг ребёнка — fail-to-pass + Self-Debug
5 провал слоя → /ovd-fix-findings → перепроверка ВСЕГО эпика (смежные слои!) → шаг 5
6 pre-commit всех детей + HIDDEN_TESTS_DIR в CI → /openspec-bulk-archive-change
```

**Шаг 1. Эпик-багфикс.** `/openspec-propose epic-fix-auth-leak` (`intent-driven`): в `proposal.md` — целевой инвариант безопасности/производительности, в `design.md` — архитектурные решения по его восстановлению.

**Шаг 2. Кросс-слойное расследование.** `/coordinate` (Agent Team: исследователи Backend, DB, Tests) через общую доску задач находит **все** точки проявления бага; файлы не редактируются.

**Шаг 3. Декомпозиция на дочерние фиксы.** Исправление разбивается по слоям, в каждом дочернем `proposal.md` — `parent_epic: epic-fix-auth-leak`. Схема ребёнка: локальный фикс → `quick-fix` (с `skip_specs: true`); смена контракта → `intent-driven` (с `design.md`). Первым шагом каждого ребёнка — воспроизводящий `fail-to-pass` тест + **Self-Debug** по внешнему сигналу.

**Шаг 4. Исполнение.** Каждый ребёнок проходит свой сценарий (4.1Б или 4.2А, шаги там же).

**Шаг 5. Цикл при провалах.** Провал `/openspec-verify-change`, `ocr` или `security-audit` в **любом** слое: `/ovd-fix-findings` (Self-Debug по трейсу/отчёту) → обновление регрессионного теста → перепроверка **по всему эпику**, а не только упавшего слоя — иначе регрессия приедет к смежникам.

**Шаг 6. Закрытие.** После зелёных `pre-commit` всех детей и прогона `HIDDEN_TESTS_DIR` в CI — `/openspec-bulk-archive-change` (архивирует весь пакет разом).

## 5. Продвинутая оркестрация и инструменты Qwen Code

Ниже собраны открытые инструменты оркестрации поверх базового стека. Каждый подраздел структурирован последовательно: суть инструмента → что делаем и почему → пошаговая настройка.

> **Главное условие:** оркестрация ускоряет только задачи с готовыми `specs/` и жёсткими гейтами (`pre-commit`). Без чётких требований мультиагентность лишь быстрее плодит ошибки.

### 5.1. Субагенты и Fork-субагенты

В Qwen Code есть два механизма делегирования: **именованные субагенты** (`.qwen/agents/<name>.md`) и **Fork-субагенты** (`subagent_type: "fork"` с профилями `.qwen/fork-profiles/<name>.md`). Обычный субагент стартует с чистым контекстом и своей ролью; Fork-субагент наследует историю родителя (или последние `fork_turns` ходов) и его системный промпт.

**Что делаем и почему:**

* **Именованный субагент `goldfish-reviewer`** автоматизирует Goldfish Gate (Раздел 4.2): он проверяет `specs/` в чистом read-only контексте без ручного переключения чатов \[[11](#src-11)\].

* **Fork-субагенты с профилем `ro-research`** используем при исследовании 3+ модулей на этапе `/ovd-clarify`: они делят с родителем точный API-префикс (**Prompt Cache Sharing**), что даёт **80%+ экономии токенов** при параллельном поиске. При этом Fork-субагенты делят рабочую директорию родителя и не умеют спавнить вложенных агентов — поэтому ограничиваем их строго read-only инструментами.

**Пошаговая реализация:**

1. Создайте `.qwen/agents/goldfish-reviewer.md` (совместим и с `.claude/agents/`):

```
---
name: goldfish-reviewer
description: Isolated read-only OpenSpec reviewer. Performs Spec-to-Code and Code-to-Spec Impact Map audits against the codebase and returns XML for review.xml.
model: inherit
approvalMode: plan
maxTurns: 30
tools:
  - read_file
  - grep_search
  - glob
  - lsp
  - code_mode
---
You are goldfish-reviewer, an isolated read-only specification auditor. Your primary goal is to verify OpenSpec specifications and Impact Map completeness against the real codebase without access to prior chat history.

# Core Mandates
- Read ONLY `openspec/changes/<change-id>/proposal.md`, files in `openspec/changes/<change-id>/specs/`, and `design.md` when present, plus codebase files needed to verify references.
- Do NOT create or modify source code files. In `code_mode` / shell, execute ONLY read-only `rg` and `ast-grep` queries (writing raw dumps only to `.tmp/`).
- Make all independent read-only tool calls in parallel.

# Primary Workflows
1. Read `proposal.md`, all `specs/` files, and `design.md` (when present) in parallel; collect all `REQ-XXX` with a single pass over `specs/`.
2. **Code-to-Spec Audit:** For every changed symbol, type, route, event, or schema in `proposal.md`, run LSP (`Find All References`, `Implementations`, `Type Hierarchy`) and batched `ast-grep`/`rg` across the entire repo to find ALL consumers (direct, transitive DTO/fixtures, and string/config links). Verify every consumer is listed in `Impact Map` (`proposal.md`) and covered by `specs/`. Log any missing consumer or unverified `unchanged` entry as `<finding severity="CRITICAL">`.
3. Verify feasibility of every `REQ-XXX` against the codebase (types, signatures, dependencies, and matching `.agents/skills/codeguard/` rules on trust boundaries).
4. Output valid XML matching `scripts/ovd/hooks/ovd-review.xsd`. Set `NEEDS_REVISION` if any `CRITICAL` finding or `covered="false"` exists; otherwise set `READY`.

# Final Reminder
Return only a concise gap summary and valid XML. Never invent symbols — verify every symbol via `grep_search` and `read_file`.

```

> **Сверьте имена инструментов с вашей версией клиента.** Список `tools:` (`read_file`, `grep_search`, `glob`, `lsp`, `code_mode`) отражает диалект встроенных тулов Qwen Code; при несовпадении имён субагент/профиль получает пустой или неполный набор тулов и ревью деградирует до догадок. Перед боевым прогоном убедитесь, что `/agents` в живой сессии показывает `goldfish-reviewer` с рабочими read-only вызовами (для профилей форков — аналогично), при необходимости подставьте имена тулов текущей сборки.

2. Создайте read-only профиль для Fork-субагентов `.qwen/fork-profiles/ro-research.md`:

```
---
name: ro-research
tools:
  - read_file
  - grep_search
  - glob
  - lsp
promptHint: |
  Work strictly read-only. Make independent searches in parallel and cite exact file paths and symbols.
  When investigating bugs or features (including the §4.2Б scenario), return every discovered manifestation
  point as Impact Map table rows for proposal.md: `Symbol | File | Role | Action | Rationale`
  (Role: def/call-site/impl/dto/schema/test/config; Action: update/migrate/unchanged).
---

```

3. **Запуск в чате:**

   * Для ревью спеков: `Run the goldfish-reviewer subagent for change add-oauth2. Save the returned XML to openspec/changes/add-oauth2/review.xml and validate it with xmllint.`

   * Для параллельного исследования 3 модулей: `Fork 3 parallel subagents using fork_profile "ro-research" to inspect auth, billing, and notifications modules.`

   * Если фоновый субагент остановился на полпути, используйте `list_agents` и `send_message` с его `task_id` для продолжения работы без потери контекста.

### 5.2. Мультиагентная координация: Agent Team vs Agent Swarm

Когда одного агента недостаточно, Qwen Code документирует экспериментальный **Agent Team** (`/coordinate`) \[[12](#src-12)\]; **Agent Swarm** — общее обозначение паттерна массового параллелизма, не описанное в источнике [12] и не доступное в текущих версиях Qwen Code.

| Критерий | Agent Team (`/coordinate`) | Agent Swarm *(вне источника [12]; общий паттерн)* | 
| ----- | ----- | ----- | 
| **Цель** | Совместная работа: разные аспекты одной сложной задачи | Пакетный параллелизм: массовые однотипные операции | 
| **Агенты** | Тиммейты с назначенными ролями (до 3 потоков) | Эфемерные воркеры, создаются на лету и удаляются после завершения | 
| **Коммуникация** | Прямой обмен сообщениями peer-to-peer и общий список задач | Односторонняя: результаты агрегируются родителем | 
| **Изоляция** | Read-only исследователи + максимум 1 writer в `git worktree` лидера | Лёгкий эфемерный контекст на каждого воркера | 
| **Результат** | Синтез решений с разных точек зрения | Агрегированный результат параллельной обработки (map-reduce) | 
| **Лучше всего для** | Расследование сложных багов, кросс-слойная работа, ревью | Массовые миграции, пакетная генерация тестов, аудит десятков файлов | 

**Что делаем и почему:**

* Используем **Agent Team (`/coordinate`)** в средних и крупных задачах (Разделы 4.2 и 4.3) для совместного расследования багов по слоям (Backend + DB + Tests): исследователи работают строго в read-only, а правки вносит максимум один writer в изолированном `git worktree`, что исключает конфликты записи.

* Для параллельной реализации 2+ независимых дочерних changes в эпике запускаем отдельных субагентов с `isolation: worktree`.

**Пошаговая реализация:**

1. Включите Agent Team в настройках Qwen Code (`experimental.agentTeam: true`) или через переменную окружения:

```
export QWEN_CODE_ENABLE_AGENT_TEAM=1

```

2. Запустите команду для расследования сложного бага или кросс-слойного анализа:

```
/coordinate investigate the authentication regression across Redis sessions and PostgreSQL and propose the minimal fix

```

3. Для параллельной реализации двух независимых дочерних changes в эпике используйте `worktree`-изоляцию:

```
Launch two parallel subagents with git worktree isolation (isolation: worktree):
1. Agent 1 handles change `billing-api`: read `openspec/changes/billing-api/specs/` and `tasks.md`, implement and run tests with `OPENSPEC_CHANGE=billing-api`.
2. Agent 2 handles change `billing-webhooks`: read `openspec/changes/billing-webhooks/specs/` and `tasks.md`, implement and run tests with `OPENSPEC_CHANGE=billing-webhooks`.
Show the diff of both branches before merging.

```

### 5.3. Agent Board

**Agent Board** (`~/.qwen/boards/`) — это открытый файловый механизм координации для независимо запущенных агентов на одной машине \[[13](#src-13)\]. В отличие от Agent Team, доска **не запускает, не будит и не контролирует** процессы: каждый агент сам читает и обновляет задачи через CLI `qwen board`. Перед использованием проверьте наличие команды в вашей сборке (`qwen board --help`): в некоторых версиях (например, qwen 1.0.0-preview.2) её ещё нет — в этом случае используйте Agent Team (Раздел 5.2) или обновите CLI.

**Что делаем и почему:**

* Применяем Agent Board в **крупных эпиках** (Раздел 4.3), когда запущены независимые терминальные сессии (в том числе из разных CLI-клиентов — например, Qwen Code + Gemini CLI + Codex) в отдельных `git worktree` и нужно передавать задачи или задавать блокирующие вопросы по контракту без тяжёлого оркестратора.

* Важное ограничение: несколько агентов не должны писать в один и тот же рабочий каталог Git — каждому пишущему агенту нужен свой `git worktree`.

**Пошаговая реализация:**

1. Создайте задачу на доске эпика (актор задаётся через `--as`, предлагаемый исполнитель — `--owner`):

```
qwen board task "Verify /api/orders response schema" --board epic-orders --as api --owner web

```

2. Второй агент просматривает доску (в том числе в JSON без ANSI) и забирает задачу в работу (статус `in_progress` блокирует перехват):

```
qwen board show --board epic-orders --as web --json
qwen board claim <task-id> --board epic-orders --as web
qwen board done <task-id> --board epic-orders --as web --note "status field is numeric"

```

3. Для блокирующего вопроса с ожиданием ответа используйте `--wait` (`exit 0` — ответ получен, `2` — отказ, `3` — истёк TTL, `4` — закончился локальный таймаут):

```
qwen board ask web "Does the client parse status as string?" --board epic-orders --as api --wait --timeout 120 --ttl 300
qwen board answer <ask-id> "No, strictly as number" --board epic-orders --as web

```

4. Периодически очищайте закрытые записи старше 7 дней:

```
qwen board prune --board epic-orders --as human --older-than 7

```

### 5.4. Dynamic Workflows

**Dynamic Workflows** в Qwen Code позволяют превратить любой успешно пройденный многошаговый сценарий в переиспользуемую slash-команду: после завершения работы нажмите `s`, и сценарий сохранится как `.qwen/workflows/<name>.js` (на уровне проекта или глобально) \[[42](#src-42)\]. Требуется `tools.workflowsEnabled` или `QWEN_CODE_ENABLE_WORKFLOWS=1` \[[42](#src-42)\]; механика сохранения по клавише `s`, stall-watchdog (до трёх перезапусков) и `resumeFromRunId` в публичной документации не описана — это детали текущей реализации, сверяйте их с `qwen --help`, панелью `/workflows` и каталогом `<projectDir>/workflows/` установленной версии.

**Что делаем и почему:**

* Каждый сценарий раздела 4 уже записан как пошаговый воркфлоу («кратко» + шаги со стрелками возврата). Мы один раз проходим его руками, сохраняем клавишей `s` — и далее весь маршрут запускается одной командой. Соответствие:

  | Команда workflow | Кейс | Шаги |
  | :--- | :--- | :--- |
  | `/openspec-quick-feature` | 4.1А, фича 1–2 файла | propose → apply → verify (цикл fix-findings) → commit → archive — см. «Сценарий А» §4.1 |
  | `/openspec-bugfix` | 4.1Б, баг 1–2 файла; база 4.2Б | explore → new change (quick-fix + skip_specs) → apply (fail-to-pass → Self-Debug → фикс) → ocr → commit → archive — см. «Сценарий Б» §4.1 |
  | `/openspec-feature` | 4.2А; дети в 4.3 | explore + clarify → propose (+design) → goldfish-ревью до READY (фаза идёт через изолированного субагента `goldfish-reviewer`) → apply в новой сессии → verify (цикл fix-findings) → ocr + diff-review → commit → archive — см. §4.2 «Сценарий А» |
  | `/openspec-epic` | 4.3А/Б | propose эпика (+design) → декомпозиция (parent_epic) → параллельные воркеры = вложенные прогоны `workflow('openspec-feature')` в worktree → unit-review → bulk-archive — см. §4.3 |

* Встроенный **agent stall watchdog** (автоперезапуск зависших субагентов до 3 раз), вложенные вызовы (`workflow('verify-and-fix')`) и восстановление **`resumeFromRunId`** (повтор с точки расхождения по JSONL-логам из `<projectDir>/workflows/<runId>.json` и панели `/workflows`) делают длинные прогоны устойчивыми к обрывам сессии.

**Пошаговая реализация:**

1. Проведите одну типовую среднюю фичу (Раздел 4.2) от начала до конца в Qwen Code.

2. Сразу после завершения нажмите клавишу **`s`**, выберите область видимости **project-level** (`.qwen/workflows/openspec-feature.js`) и сохраните команду.

3. Повторите прогон для остальных кейсов и сохраните их как `/openspec-quick-feature`, `/openspec-bugfix`, `/openspec-epic` — набор из четырёх workflow покрывает все маршруты раздела 4.

4. При следующем запуске вызывайте нужный `/openspec-*` workflow напрямую; историю запусков смотрите в панели `/workflows`, а при прерывании внутри сессии используйте `resumeFromRunId` для продолжения с кэшированного префикса.

### 5.5. Целевой цикл и автовыбор маршрута

Для автономного закрытия задач по `tasks.md` после получения `verdict=READY` используется ограниченный bash-цикл `ovd-run-apply-loop.sh`, а для быстрого выбора нужного сценария (Разделы 4.1–4.3) — навык `/ovd-route-task`.

**Что делаем и почему:**

* `ovd-run-apply-loop.sh` запускает агента в свежем процессе на каждой итерации (исключая деградацию длинного чата), прогоняет `ovd-validate-review.mjs`, `ovd-check-ast-rules.mjs` и `ovd-run-tests-with-trace.mjs`, а при падении тестов передаёт `test-trace.jsonl` с требованием **Self-Debug** \[[24](#src-24)\]. Лимит `MAX_ITERS` предотвращает бесконечные циклы. Провал гейтов или ненулевой выход агентского CLI внутри итерации **не** прерывает цикл — печатается сообщение, следующая итерация продолжает работу в свежем процессе. Единственное исключение — **Circuit Breaker**: вывод агента каждой итерации пишется в `.tmp/apply-iter-<N>.log`, и при маркере `SCOPE_DRIFT:` (обнаружен неучтённый потребитель контракта) цикл немедленно завершается с кодом `2`, не запуская заведомо бесполезные итерации; возобновление — только после `/openspec-update-change` и `/ovd-goldfish-review`. `SUCCESS` достигается только когда оба гейта, тесты и все чекбоксы `tasks.md` зелёные. Предпроверка до цикла (`review.xml` verdict=READY, `tasks.md` существует) остаётся блокирующей.

* `/ovd-route-task` классифицирует входящую задачу по масштабу и типу (фича или баг) и сразу направляет в нужный пайплайн.

**Пошаговая реализация:**

1. Создайте `scripts/ovd/ovd-run-apply-loop.sh`:

```
#!/usr/bin/env bash
set -euo pipefail

CHANGE_ID="${1:?Specify change-id, e.g.: ./scripts/ovd/ovd-run-apply-loop.sh add-oauth2}"
: "${TEST_CMD:?Set TEST_CMD, e.g.: TEST_CMD=\"npm test\"}"
MAX_ITERS="${MAX_ITERS:-5}"
AGENT_CMD="${AGENT_CMD:-qwen -p}"
export OPENSPEC_CHANGE="$CHANGE_ID"
if [ ! -f "openspec/changes/${CHANGE_ID}/tasks.md" ]; then
  echo "FAIL: openspec/changes/${CHANGE_ID}/tasks.md not found — check the change-id."
  exit 1
fi

node scripts/ovd/hooks/ovd-validate-review.mjs

for i in $(seq 1 "$MAX_ITERS"); do
  echo "=== Iteration $i of $MAX_ITERS ($CHANGE_ID) ==="

  mkdir -p .tmp
  ITER_LOG=".tmp/apply-iter-${i}.log"

  if ! $AGENT_CMD "Execute the next unchecked item in openspec/changes/${CHANGE_ID}/tasks.md strictly according to specs/. CIRCUIT BREAKER: if implementing the task requires modifying ANY file or contract consumer not listed in tasks.md and proposal.md Impact Map, STOP immediately without editing unlisted files, print 'SCOPE_DRIFT: <file>' and exit non-zero. If test-trace.jsonl exists in the root, apply Self-Debug first: explain in writing what the code does and why the external signal (test-trace.jsonl / LSP) indicates an error, then fix the code without altering existing assertions. Update checkboxes in tasks.md after edits." >"$ITER_LOG" 2>&1; then
    cat "$ITER_LOG"
    if grep -q "SCOPE_DRIFT:" "$ITER_LOG"; then
      echo "ABORT: unaccounted scope detected during apply. Run /openspec-update-change and /ovd-goldfish-review before resuming."
      exit 2
    fi
    echo "agent CLI exited non-zero — continuing to the checks."
  else
    cat "$ITER_LOG"
    if grep -q "SCOPE_DRIFT:" "$ITER_LOG"; then
      echo "ABORT: unaccounted scope detected during apply. Run /openspec-update-change and /ovd-goldfish-review before resuming."
      exit 2
    fi
  fi

  GATES_OK=1
  node scripts/ovd/hooks/ovd-validate-review.mjs || { echo "validate-review gate failed — see FAIL lines above."; GATES_OK=0; }
  node scripts/ovd/hooks/ovd-check-ast-rules.mjs || { echo "ast-rules gate failed — see DRIFT/FAIL lines above."; GATES_OK=0; }

  if [ "$GATES_OK" = 1 ] && node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs && [ -f "openspec/changes/${CHANGE_ID}/tasks.md" ] && ! grep -qE '^\s*-\s*\[\s\]' "openspec/changes/${CHANGE_ID}/tasks.md"; then
    echo "SUCCESS: all tasks closed, tests and gates passed on iteration $i."
    exit 0
  fi

  echo "Tasks incomplete or tests failed — details in test-trace.jsonl, continuing to next iteration."
done

echo "STOP: reached MAX_ITERS=$MAX_ITERS. Inspect test-trace.jsonl and tasks.md."
exit 1

```

> **Headless-режим:** скрипты вызывают агент CLI через `AGENT_CMD` (по умолчанию `qwen -p`) и передают тексты промптов со slash-именами навыков \[[43](#src-43)\]. В неинтерактивном прогоне согласования отвечает некому: для целевого цикла `ovd-run-apply-loop.sh` задайте флаг автоaproval — по документации \[[43](#src-43)\] это `AGENT_CMD="qwen -p --yolo"` (эквивалентно `--approval-mode yolo`); в сборках без этих флагов (проверено на qwen 1.0.0-preview.2: `--yolo`/`--approval-mode` отсутствуют) используйте `AGENT_CMD="qwen -p --permission-mode bypass_permissions"` или `--dangerously-skip-permissions` — набор флагов зависит от версии, сверяйте `qwen --help`. Только в изолированной рабочей копии/воркtree, поскольку `pre-commit` остаётся единственным блоком перед коммитом; либо заранее настройте правила разрешений в конфигурации Qwen Code для инструментов правки и запуска тестов \[[43](#src-43)\]. Без этого согласование в цикле остаётся интерактивным — прогон делайте в живой сессии Qwen Code. Учтите (Раздел 5.6): задачи в `tasks.md` сформулированы пакетами уровня модуля, поэтому одна итерация цикла больше по объёму — при необходимости поднимите лимиты ходов/времени внутри `AGENT_CMD` (например, `--max-turns` или `--timeout` вашей версии CLI), не меняя `MAX_ITERS`.

2. Сделайте скрипт исполняемым и запустите после `verdict=READY`:

```
chmod +x scripts/ovd/ovd-run-apply-loop.sh
TEST_CMD="npm test" TEST_JUNIT_XML="junit.xml" MAX_ITERS=5 ./scripts/ovd/ovd-run-apply-loop.sh add-oauth2

```

3. Создайте `.agents/skills/ovd-route-task/SKILL.md` и выполните обновление навыков: `openspec update` (ovd-навыки подхватываются агентами из `.agents/skills/` автоматически):

```
---
name: ovd-route-task
description: Automatic routing to the right OpenSpec workflow (small, medium, or large; feature or bugfix).
---
# Core Mandates
- Do NOT modify code during classification.
- Make all independent read-only searches (LSP, `read_file`, `grep_search`, `glob`) in parallel.

# Primary Workflows
1. Assess task scale and type (feature vs bugfix) and route accordingly:
   - Small bug (1-2 files) -> `/openspec-explore` (locate via LSP) -> `openspec new change <id> --schema quick-fix` (the CLI writes `skip_specs: true` into its `.openspec.yaml`; verify when the change was created manually) -> `/openspec-apply-change` (`fail-to-pass` test -> Self-Debug -> fix -> LSP & test check) -> `/open-code-review-delegate` (findings -> `/ovd-fix-findings` -> re-check) -> `/openspec-archive-change`.
   - Small feature (1-2 files, unambiguous) -> `/openspec-propose` (`intent-driven`, `design.md` skipped) -> `review.xml` (author-filled, verdict=READY; mechanical gate mandatory) -> `/openspec-apply-change` -> `/openspec-verify-change` (findings -> `/ovd-fix-findings`) -> `security-audit diff-review` when trust boundaries are touched -> `/openspec-archive-change`.
   - Medium task (3+ modules or unclear contracts):
     - Feature -> `/openspec-explore` + `/ovd-clarify` (Fork `ro-research` for 3+ modules) -> `/openspec-propose` (with `design.md`) -> `goldfish-reviewer` (loop: NEEDS_REVISION -> `/openspec-update-change` -> re-review until `READY`) -> fresh session `/openspec-apply-change` -> `/openspec-verify-change` + `/ovd-spec-completeness` (`/ovd-fix-findings` on gaps) -> `/open-code-review-delegate` + `security-audit diff-review` against `main` with `--baseline` -> `/openspec-archive-change`.
     - Cross-module bug -> `/openspec-explore` + `/coordinate` or Fork `ro-research` to investigate -> contract unchanged: `quick-fix` route; contract changes: `intent-driven` with `design.md` -> integration `fail-to-pass` test + Self-Debug -> fix -> `ocr` -> archive.
   - Large task (epic / architectural bug) -> parent change (`intent-driven`, `design.md` mandatory) + child changes with `parent_epic` -> each child through the medium route in `worktree` / Agent Team / Agent Board -> `security-audit unit-review` (`--baseline --stale-only`) on the epic branch -> `/openspec-bulk-archive-change`.
2. Unsure about the route or the change state -> invoke the `/openspec` router skill and ask.

# Final Reminder
Never start editing code before completing the selected planning and review route.

```

### 5.6. Пакетное исполнение инструментов (Code Mode)

**Суть.** Вместо цепочки «tool-вызов → ход модели → сырой вывод в контекст» на каждую проверку агент пишет один исполняемый скрипт, который пакетно вызывает инструменты (CLI/тулы), фильтрует результат и печатает только сжатый итог. Anthropic называет это code execution / Programmatic Tool Calling (PTC) \[[44](#src-44), [45](#src-45), [46](#src-46)\], Cloudflare — Code Mode \[[47](#src-47), [48](#src-48)\], фундаментальная работа — CodeAct \[[51](#src-51)\], интерактивное stateful-исполнение — I-PTC \[[50](#src-50)\].

**Что делаем и почему:**

* **Экономия контекста и проходов инференса.** Anthropic: фильтрация в песочнице снижает расход со 150 000 до 2 000 токенов (98,7%) на типичной MCP-задаче \[[44](#src-44)\); PTC на сложных задачах — с 43 588 до 27 297 токенов (−37%) при сокращении числа API-раунд-трипов и росте точности на бенчмарке GIA с 46,5% до 51,2% \[[45](#src-45)\]. Amazon Science на продакшн-нагрузке 26 528 вызовов в 19 агентах: −77% входных токенов, −21% латентности, +5,6 п.п. доли отвеченных запросов \[[49](#src-49)\].
* **Надёжность.** Модели надёжнее пишут код под знакомые CLI, чем генерируют длинные цепочки сырых JSON-вызовов \[[47](#src-47), [51](#src-51)\); критическое условие — известные скрипту форматы вывода, поэтому контракты зафиксированы в Шаге 8 и обязательны правилом 9 `AGENTS.md`.
* **Состояние.** Сохранение промежуточных результатов (REPL-сессия, файлы-скретчпады) вместо повторного прогона сырых данных через контекст поднимает Pass Rate в многошаговых сценариях PTC-Bench с 78,1% до 87,1% (GPT-5.4) и с 69,0% до 77,1% (GPT-5.4 mini), сокращая токен-траекторию с 24K до 9–11K \[[50](#src-50)\). В нашем контуре роль состояния играют `.tmp/`-артефакты и `test-trace.jsonl` — отдельный REPL не требуется.
* **Граница безопасности.** Из сгенерированного скрипта допускаются только идемпотентные операции чтения; мутирующие и внешние операции — прявым вызовом с подтверждением (правило 8 `AGENTS.md`). Обоснование: ошибка в цикле скрипта исполняет сотни деструктивных вызовов без паузы на инференс; у Anthropic та же граница задана явно через `allowed_callers` \[[46](#src-46)\], у Cloudflare — изоляцией Dynamic Workers с закрытым сетевым egress \[[48](#src-48)\]. В нашем стеке роль песочницы выполняет permission-гейт клиента и `pre-commit`.

**Поддержка целевых клиентов (паттерн работает во всех шести, нативный Code Mode — не везде):**

| Клиент | Нативный Code Mode | Как реализуется контур в этом гайде |
| :--- | :--- | :--- |
| **Qwen Code** | Да: инструмент `code_mode` (`tools.codeModeOnly: true`) и stateful REPL (`tools.mode: "repl"`); обнаружение тулов внутри сессии через `ALL_TOOLS` в `exec` \[[52](#src-52), [53](#src-53)\] | Скрипт вызывает встроенные тулы напрямую; каждый вызов проходит обычные permissions/hooks клиента |
| **Claude Code** | Нет отдельного CLI-инструмента; PTC (`code_execution_20260120`, `allowed_callers`) — возможность API / Agent SDK \[[45](#src-45), [46](#src-46)\] | Пакетирование через Bash-скрипты; PTC уместен только если `AGENT_CMD` цикла 5.5 заменён на SDK-пайплайн |
| **Codex CLI** | Не требуется: исполнение shell-команд в агентном цикле — нативное поведение (паттерн CodeAct \[[51](#src-51)\]) | Пакетирование через shell |
| **OpenCode** | Нет; есть custom tools/плагины на TS — строить из них роутер не нужно | Пакетирование через shell |
| **Factory Droid** | Нет; shell + MCP | Пакетирование через shell |
| **Pi** | Нет; минимальное ядро + extensions на TS | Пакетирование через shell |

**Пошаговая реализация (общий контур для всех клиентов).**

1. Правило поведения уже зафиксировано в `AGENTS.md` (правила 8–9 Шага 6) и в навыках `ovd-goldfish-review`, `ovd-spec-completeness`, `ovd-fix-findings` (Шаг 5): однородные read-only проверки — одним скриптом; полный дамп — в `.tmp/`; в ответ — только расхождения.

2. Минимальный пример — инвентаризация покрытия `REQ-XXX` перед верификацией средней задачи (Раздел 4.2, шаг 5). Тот же контур агент воспроизводит в любом из шести клиентов (shell) или одним скриптом внутри Code Mode Qwen Code:

```
mkdir -p .tmp
CHANGE="${OPENSPEC_CHANGE:?set change id}"
# 1) один проход: все REQ-XXX из specs активного change
rg -oN --no-filename "REQ-[0-9]{3}" "openspec/changes/${CHANGE}/specs" | sort -u > .tmp/reqs.txt
# 2) пофайловый шум не в чате: какие REQ вообще не встречаются в коде/тестах
while read -r r; do
  rg -q "$r" src tests 2>/dev/null || echo "UNCOVERED ${r}"
done < .tmp/reqs.txt

```

   Скрипт идемпотентен и read-only (кроме записи в `.tmp/`). Семантическая сверка «реализован ли REQ по существу» остаётся за навыком `ovd-spec-completeness` и гейтами — пакетный скрипт лишь отсеивает очевидно отсутствующее и заменяет десятки отдельных поисков одним инференс-ходом.

3. **Qwen Code (нативный режим).** Включается настройками `tools.codeModeOnly: true` (режим `code_mode`) или `tools.mode: "repl"` (персистентный JS-REPL между ходами сессии) \[[52](#src-52)\). Внутри сессии сигнатуры и схемы недоступных сразу тулов смотрят через `ALL_TOOLS`/`exec` — это и есть файловое/ленивое раскрытие инструментов без загрузки всех схем в контекст \[[53](#src-53)\). Отказ пользователя в вызове из скрипта не ретраят; лимиты вызовов/вывода заданы клиентом. Для headless-циклов 5.5 ничего менять не нужно: `qwen -p` использует тот же инструмент.

4. **Claude Code / Codex / OpenCode / Factory Droid / Pi.** Применяют тот же контур через утилиту `shell`/`bash`: скрипт из п. 2 исполняется одной командой. Ничего в гейты, навыки и `config.yaml` для этого добавлять не требуется — правки Шагов 5–8 клиент-агностичны.

5. **Persistent Skills (переиспользование скриптов).** Если скрипт оркестрации прошёл гейты и закрыл задачу, его финальную версию коммитят в `scripts/ovd/` (или в каталог соответствующего навыка) и ссылаются из навыка/workflow — разовая генерация превращается в детерминированный утилитой команды инструмент. Это тот же цикл, что Dynamic Workflows (Раздел 5.4) и Flywheel CodeGuard \[[20](#src-20)\]; Anthropic описывает его как сохранение «навыков» написанного агентом кода \[[44](#src-44)\].

**Non-goals (осознанно НЕ внедряем).**

* **Роутер `search()`/`execute()` над MCP** \[[47](#src-47), [48](#src-48)\]: он решает проблему раздутых MCP-схем, которой в этом стеке нет — инструменты открыты CLI-утилитами и навыками, а не MCP-серверами. Если проект всё же подключит 5+ MCP-серверов, сначала выносите их за один фасад, схемы описывайте по образцу progressive disclosure \[[44](#src-44)\], и лишь затем возвращайтесь к роутеру.
* **Собственный пре-валидатор сгенерированных скриптов (AST):** трёхслойный валидатор Amazon \[[49](#src-49)\] нужен там, где сервис сам исполняет чужой код; у нас граница — permission-гейт клиента и `pre-commit`, а от синтаксических ошибок достаточно дешёвого слоя служит `node --check` (уже в smoke-test Шага 9).
* **Блокировка сетевого egress песочницы** (паттерн Dynamic Workers \[[48](#src-48)\]): инфраструктурная мера Cloudflare, неприменимая к машине разработчика; вместо неё действует правило 8 (никаких mutating/внешних вызовов из скриптов).
* **Отдельный REPL-сервер и хранилище состояний**: состояние уже живут в файлах каркаса (`review.xml`, `test-trace.jsonl`, `.tmp/`), чего достаточно по данным I-PTC \[[50](#src-50)\].

## 6. Список используемых источников

 1. <a id="src-1"></a>OpenSpec Quickstart — https://openspec.dev/docs/quickstart

 2. <a id="src-2"></a>OpenSpec Skills — https://openspec.dev/docs/skills

 3. <a id="src-3"></a>OpenSpec Supported Tools — https://openspec.dev/docs/supported-tools

 4. <a id="src-4"></a>OpenSpec Customize — https://openspec.dev/docs/customize

 5. <a id="src-5"></a>OpenSpec `config.yaml` — https://openspec.dev/docs/configuration/config-yaml

 6. <a id="src-6"></a>OpenSpec Lifecycle Actions — https://openspec.dev/docs/lifecycle-actions

 7. <a id="src-7"></a>OpenSpec `schema.yaml` — https://openspec.dev/docs/schemas/schema-yaml

 8. <a id="src-8"></a>OpenSpec Profiles — https://openspec.dev/docs/profiles

 9. <a id="src-9"></a>OpenSpec CLI — https://openspec.dev/docs/cli

10. <a id="src-10"></a>OpenSpec Changelog (v2.4.1) — https://openspec.dev/changelog/

11. <a id="src-11"></a>Subagents — Qwen Code Docs — https://qwenlm.github.io/qwen-code-docs/en/users/features/sub-agents/

12. <a id="src-12"></a>Multi-Agent Coordination — Qwen Code Docs — https://qwenlm.github.io/qwen-code-docs/en/users/features/multi-agent-coordination/

13. <a id="src-13"></a>Agent Board — Qwen Code Docs — https://qwenlm.github.io/qwen-code-docs/en/users/features/agent-board/

14. <a id="src-14"></a>`qwen-native-agents` — диалект и конвенции промптов Qwen3.x — https://github.com/vakovalskii/qwen-native-agents

15. <a id="src-15"></a>`ripgrep` — https://github.com/BurntSushi/ripgrep

16. <a id="src-16"></a>`ast-grep` — https://ast-grep.github.io/

17. <a id="src-17"></a>CoSAI Project CodeGuard — https://github.com/cosai-oasis/project-codeguard

18. <a id="src-18"></a>Project CodeGuard: Getting Started — https://project-codeguard.org/getting-started/

19. <a id="src-19"></a>Cisco Security Blog: *Can Security Rules Make AI Generated Code Safer?* (2,717 prompts) — https://community.cisco.com/t5/security-blogs/can-security-rules-make-ai-generated-code-safer/ba-p/5353605

20. <a id="src-20"></a>Cisco DevNet: *CodeGuard: Teaching your AI coding assistant to never write that bug again* (Flywheel) — https://blogs.cisco.com/cisco-devnet/codeguard-ai-coding-assistant-security-rules-part-3

21. <a id="src-21"></a>Alibaba Open CodeReview (`ocr`) — https://github.com/alibaba/open-code-review

22. <a id="src-22"></a>Cloudflare `security-audit-skill` — https://github.com/cloudflare/security-audit-skill

23. <a id="src-23"></a>Cloudflare Blog: *Open-sourcing the new security-audit skill* — https://blog.cloudflare.com/new-security-audit-skill/

24. <a id="src-24"></a>*Teaching Large Language Models to Self-Debug* (Google Research, ICLR 2024, класс A) — https://arxiv.org/abs/2304.05128

25. <a id="src-25"></a>*Large Language Models Cannot Self-Correct Reasoning Yet* (ICLR 2024, класс A) — https://arxiv.org/abs/2310.01798

26. <a id="src-26"></a>*When Can LLMs Actually Correct Their Own Mistakes? A Critical Survey of Self-Correction of LLMs* (TACL 2024, класс A) — https://arxiv.org/abs/2406.01297

27. <a id="src-27"></a>*Let Me Speak Freely? A Study on the Impact of Format Restrictions on Performance of Large Language Models* (EMNLP 2024 Industry Track, класс A) — https://arxiv.org/abs/2408.02442

28. <a id="src-28"></a>*Ask or Assume? Uncertainty-Aware Clarification-Seeking in Coding Agents* (EMNLP 2026 camera-ready, класс A) — https://arxiv.org/abs/2603.26233

29. <a id="src-29"></a>*Spec-Driven Development as Prescribed and as Practiced* (CMU/Google, класс B) — https://arxiv.org/abs/2608.25202

30. <a id="src-30"></a>*TDD-Bench Verified: Can LLMs Generate Tests for Issues Before They Get Resolved?* (IBM Research, класс B) — https://arxiv.org/abs/2412.02883

31. <a id="src-31"></a>*Configuration Smells in AGENTS.md Files* (IEEE SCAM 2026, класс B) — https://arxiv.org/abs/2606.15828

32. <a id="src-32"></a>*Context Rot in AI-Assisted Software Development* (класс C) — https://arxiv.org/abs/2606.09090

33. <a id="src-33"></a>*Context Rot: How Increasing Input Tokens Impacts LLM Performance* (Chroma Technical Report, 2025, класс C) — https://research.trychroma.com/context-rot

34. <a id="src-34"></a>*TDAD: Test-Driven Agentic Development* (класс C) — https://arxiv.org/abs/2603.17973

35. <a id="src-35"></a>*A Gated Spec-Driven Workflow* (класс C) — https://arxiv.org/abs/2611.05094

36. <a id="src-36"></a>*Lessons Outlive Their Failures* (класс C) — https://arxiv.org/abs/2610.32578

37. <a id="src-37"></a>*AfterVibe* (класс C) — https://arxiv.org/abs/2607.09900

38. <a id="src-38"></a>*Structured Feedback Improves Repair* (класс C) — https://arxiv.org/html/2607.14167v1

39. <a id="src-39"></a>*TrajAudit* (класс C) — https://arxiv.org/abs/2605.26563

40. <a id="src-40"></a>*Elephants, Goldfish, and the New Golden Age of Software Engineering* (Google Research, класс C) — https://research.google/pubs/elephants-goldfish-and-the-new-golden-age-of-software-engineering/

41. <a id="src-41"></a>*Anchoring specs to code with ast-grep* (M. Coles, 2026, класс C) — https://coles.codes/posts/anchoring-specs-to-code-with-ast-grep/

42. <a id="src-42"></a>Qwen Code — Command (Dynamic) Workflows: сохранённые workflow-скрипты — https://qwenlm.github.io/qwen-code-docs/en/users/common-workflow/
43. <a id="src-43"></a>Qwen Code — Headless Mode — https://qwenlm.github.io/qwen-code-docs/en/users/features/headless/
44. <a id="src-44"></a>Anthropic Engineering: *Code execution with MCP: Building more efficient agents* (ноябрь 2025, класс **Инж.**) — https://www.anthropic.com/engineering/code-execution-with-mcp
45. <a id="src-45"></a>Anthropic: *Introducing advanced tool use on the Claude Developer Platform* (ноябрь 2025, класс **Инж.**) — https://www.anthropic.com/engineering/advanced-tool-use
46. <a id="src-46"></a>Claude Platform Docs: *Programmatic tool calling* (класс **Инж.**, официальный референс API) — https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling
47. <a id="src-47"></a>Cloudflare Engineering: *Code Mode: the better way to use MCP* (сентябрь 2025, класс **Инж.**) — https://blog.cloudflare.com/code-mode/
48. <a id="src-48"></a>Cloudflare Engineering: *Code Mode: give agents an entire API in 1,000 tokens* (февраль 2026, класс **Инж.**) — https://blog.cloudflare.com/code-mode-mcp/
49. <a id="src-49"></a>Amazon Science: *Deploying programmatic tool calling with pre-execution validation for production agentic systems* (N. Nguyen, H. Habibzadeh, A. Magdy Eid; 2026, класс **B** — эмпирическое продакшн-исследование 26 528 вызовов) — https://www.amazon.science/publications/deploying-programmatic-tool-calling-with-pre-execution-validation-for-production-agentic-systems
50. <a id="src-50"></a>*I-PTC: Interactive Programmatic Tool Calling for Stateful Tool-Augmented Agents* (arXiv:2611.01446, ноябрь 2026, класс **C** — препринт) — https://arxiv.org/abs/2611.01446
51. <a id="src-51"></a>*Executable Code Actions Elicit Better LLM Agents* (CodeAct; ICML 2024, класс **A**) — https://arxiv.org/abs/2402.01030
52. <a id="src-52"></a>Qwen Code — Configuration/Settings: `tools.codeModeOnly`, `tools.mode: "repl"` (класс **Инж.**, официальная документация) — https://qwenlm.github.io/qwen-code-docs/en/users/configuration/settings/
53. <a id="src-53"></a>Qwen Code — дизайн-док *Discovering tools inside Code Mode* (`ALL_TOOLS`, каталог инструментов в сессии; класс **Инж.**) — https://github.com/QwenLM/qwen-code/blob/main/docs/design/code-mode-tool-catalog.md
54. <a id="src-54"></a>OpenSpec Installation (standalone/npm/Homebrew/Nix, `openspec update`, `.openspec-target`) — https://openspec.dev/docs/installation
55. <a id="src-55"></a>OpenSpec Set up your project (`openspec init`, scope global/project, состав `openspec/` и навыков) — https://openspec.dev/docs/setup
56. <a id="src-56"></a>OpenSpec Change metadata (`.openspec.yaml`: `schema`, `skip_specs`, `retire_capabilities`, `x-*`) — https://openspec.dev/docs/configuration/change-metadata
57. <a id="src-57"></a>OpenSpec Schema `spec-driven` (artifacts `proposal → specs → design → tasks`, условность `design.md`) — https://openspec.dev/docs/schemas/spec-driven
