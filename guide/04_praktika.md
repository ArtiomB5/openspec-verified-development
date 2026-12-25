# 4. Практическое использование: реализация фич по масштабу задач

← [Содержание](../README.md#содержание)

OpenSpec 2.4.1 управляет разработкой через **навыки (skills)** — workflow-инструкции, которые агент читает и исполняет в чате IDE/CLI. Документированный цикл каждого изменения — пять шагов [[1](08_istochniki.md#src-1)]: **Explore** (продумать идею) → **Propose** (агент готовит план) → **Review** (вы правите план, пока нет кода) → **Apply** (агент строит по плану, желательно в свежей сессии) → **Archive** (спецификации пополняются тем, что реально построено).

Точки входа и контракты навыков (полная таблица — в Reference/Skills [[2](08_istochniki.md#src-2)]):

* `/openspec` — **роутер**, единая входная точка для любого запроса OpenSpec: проверяет состояние проекта и сам передаёт работу нужному навыку (устанавливается с любым профилем, в котором есть хотя бы один workflow) [[1](08_istochniki.md#src-1)].

* `/openspec-explore` — режим исследования: агент изучает кодовую базу (у нас — через LSP), задаёт вопросы, сравнивает варианты; код не пишется, артефакты — только по просьбе зафиксировать решения.

* `/openspec-propose` — создаёт `openspec/changes/<name>/` и все артефакты схемы по графу `requires` (spec-driven: `proposal.md`, дельта-спеки `specs/`, условный `design.md`, `tasks.md`; intent-driven — плюс `review.xml`); останавливается на плане, код не пишет.

* `/openspec-update-change` — правит уже существующие артефакты change, сохраняя их согласованность (если не указать текст правки — прогоняет coherence-ревизию; имя change при этом можно передать); каждую правку пишет только после вашего подтверждения, по одному артефакту за раз.

* `/openspec-apply-change` — реализует `tasks.md` до готовности или блокера, отмечает чекбоксы `- [x]`, отчитывается N/M; при завершении предлагает архивацию; действия `lifecycle:` доходят до агента через `openspec instructions apply --change <id> --json` — команду выполняет сам агент внутри навыка, не вы (для `apply`/`archive` флаг `--change` обязателен: без него `openspec instructions` завершается кодом 1 [[9](08_istochniki.md#src-9)]).

* `/openspec-sync-specs` — мержит дельты спеков change в `openspec/specs/` **без** архивации (change остаётся активным).

* `/openspec-verify-change` (optional) — проверка реализации против артефактов **в режиме отчёта**: scorecard Completeness / Correctness / Coherence + находки CRITICAL / WARNING / SUGGESTION с рекомендациями и оценкой готовности к архивации; ничего не меняет. Прогон в свежей сессии ради независимости — тот же механизм изоляции контекста, что и Goldfish-гейт фазы `apply` (правило 4 `AGENTS.md`), применённый к верификации (опора — независимая верификация патчей RETRACE [[90](08_istochniki.md#src-90)]), и прямая рекомендация доков: для verify — «preferably in a fresh agent session when you want a more independent review» [[6](08_istochniki.md#src-6)], для apply — «Start a fresh chat session, since implementation goes better on a clean context window» [[1](08_istochniki.md#src-1)].

* `/openspec-archive-change` (core) и `/openspec-bulk-archive-change` (optional) — предупреждают о незавершённых артефактах/задачах, с вашего согласия сначала синхронизируют дельты (через `/openspec-sync-specs`; если он не установлен, archive смержит дельты сам), затем переносят папку change в `openspec/changes/archive/YYYY-MM-DD-<name>/` (имя, уже начинающееся с даты, остаётся без второго префикса); bulk берёт несколько changes сразу: при пересечении changes по одной спеке навык сверяется с кодовой базой и синхронизирует реализованные дельты oldest-first [[2](08_istochniki.md#src-2)].

*(В Codex навыки вызываются с префиксом `$openspec-*`, в Kimi Code — `/skill:openspec-*`, в Qwen Code / Gemini CLI / OpenCode / Claude Code и большинстве других — `/openspec-*` [[3](08_istochniki.md#src-3)].)*

> **Сгенерированные навыки `openspec-*` каркас не редактирует** (они закреплены как немодифицированный вывод генератора 2.4.1 — см. `docs/third-party-skills.md`). Отсюда две известные шероховатости — проверены по содержимому навыков, установленных `openspec` CLI 2.4.1 (после `openspec update` пере-сверяйте), обе безопасны: таблица роутера `/openspec` упоминает неустановленные optional-workflow навыки (`openspec-new-change`, `openspec-continue-change`, `openspec-ff-change`, `openspec-onboard`) — при попадании на такую строку роутер останавливается и предлагает включить их через `openspec config profile` + `openspec update`; frontmatter `allowed-tools: Bash(openspec:*)` не покрывает `mkdir`/`mv`, которые выполняют archive-навыки (`openspec-archive-change`, `openspec-bulk-archive-change`; в `openspec-apply-change` структурных shell-команд нет) — это имеет значение только для клиентов со строгим allow-list тулов (например, Claude Code), где такие команды надо добавить в permissions-конфиг клиента; сам Qwen Code поле `allowed-tools` не читает (ожидает `allowedTools` [[80](08_istochniki.md#src-80)]) — декларация в сгенерированных навыках для него молча игнорируется, контроль остаётся за permissions-настройками проекта.

### 4.0. Как наши шаги встраиваются в OpenSpec

Навыки `ovd-*`, гейты и внешние инструменты **не заменяют** шаги OpenSpec — они подключаются штатными механизмами кастомизации [[4](08_istochniki.md#src-4)] (зачем взято ядро и как собрана система — на рис. 1–2 в [README.md](../README.md#почему-openspec-и-как-мы-его-собираем)):

| Механизм (docs) | Что кастомизирует | Наши шаги в этом гайде |
| :--- | :--- | :--- |
| **Profiles** (`openspec config profile`) | какие workflow установлены | core-шестёрка + роутер; включаем optional `verify` и `bulk-archive` (Шаг 2) |
| **Schemas** (`openspec schema fork`) | артефакты, порядок, шаблоны | форк `intent-driven`: условный `design.md` как в spec-driven + наш артефакт `review.xml` между `specs`/`design` и `tasks`; шаблоны с `parent_epic`, REQ-XXX, Coverage Map (Шаг 4) |
| **`config.yaml: context`** | инструкции в каждый запуск workflow | LSP-first, REQ-XXX, Test Integrity, Self-Debug (Шаг 3) |
| **`config.yaml: rules.<artifact-id>`** | как писать конкретный артефакт | `proposal` (parent_epic), `specs` (codeguard, delta-формат), `design` (условность), `review` (XSD), `tasks` (Coverage Map) |
| **`config.yaml: operations.apply/archive.guidance`** | поведение агента во время apply/archive | codeguard перед правкой, `git status`-сверка, `/openspec-verify-change` + `ocr` + `diff-review` после задач, bulk-archive для эпиков, `skip_specs` |
| **`lifecycle:` actions + triggers** | дискретные шаги на контрольных точках (6 встроенных хуков + кастомные `custom.*`, modes `auto`/`suggest`) | `verify-review-ready` @ `change.apply.before`, `check-untracked-edits` @ `change.archive.before` |
| **Presets** (`openspec preset`, config `presets:`) | перенос сетапа между проектами | публикация `schemas/` каркаса как preset-коллекции вместо копирования (опция, см. примечание к Шагу 2) |

Навыки `ovd-clarify`, `ovd-goldfish-review`, `ovd-fix-findings`, `codeguard`, `security-audit`, `open-code-review-delegate` живут в `.agents/skills/` как отдельные шаги: на них **ссылаются** `rules`, `guidance` и `lifecycle.actions` (механизмы 4–6), а порядок их вызова фиксирует автономный конвейер `/openspec-feature` (workflow Qwen Code, не навык OpenSpec; Раздел 5.2–5.3). Ограничение из «Границ ответственности»: lifecycle — advisory (агент получает их через `openspec instructions`), поэтому жёсткие блоки остаются на `pre-commit`/CI.

Итоговый цикл — пять документных шагов OpenSpec (`verify` в их число не входит — это контрольная надстройка каркаса между Apply и коммитом); вызывается любой из них простым текстом в чате (при неопределённости — роутер `/openspec`, который сам разберётся и передаст работу нужному навыку). Колонка «наши дополнения» — то, чем мы расширяем документный шаг:

| Шаг OpenSpec | Что делает навык по умолчанию | Наши дополнения |
| :--- | :--- | :--- |
| **1. Explore** | `/openspec-explore` — исследует кодовую базу (у нас через LSP), задаёт вопросы, сравнивает варианты; код не трогает | `+ /ovd-clarify` (2–5 вопросов `a/b/c`), `+` fork `ro-research` / `/coordinate` на 3+ модулях |
| **2. Propose** | `/openspec-propose` — пишет план в `openspec/changes/<id>/` и останавливается на плане | артефакты по **нашей** схеме `intent-driven`: `proposal.md` (с обязательной таблицей `Impact Map` из трёхслойного поиска потребителей) → `specs/` (REQ-XXX) → `design.md` (условно) → `review.xml` → `tasks.md` |
| **3. Review** | вы читаете план; правки агент вносит через `/openspec-update-change` (каждую — после подтверждения) | `+ /ovd-goldfish-review` — независимое ревью с `review.xml`; **гейт: без `verdict=READY` к шагу 4 не идём** |
| **4. Apply** | `/openspec-apply-change` — реализует `tasks.md`, отмечает чекбоксы, отчитывается N/M, при завершении предлагает archive | `+` свежая сессия (Goldfish Gate; для apply — прямая рекомендация доков [[1](08_istochniki.md#src-1)]), `+ codeguard` перед границами доверия, `+` Self-Debug по `test-trace.jsonl`, `+` сверка REQ перед каждым `- [x]`, `+` **Circuit Breaker**: остановка при неучтённом в `Impact Map` потребителе |
| **5. Archive** | `/openspec-archive-change` — сначала синхронизирует дельты в `openspec/specs/` (через `/openspec-sync-specs`), потом переносит папку в `changes/archive/YYYY-MM-DD-<id>/` | `+ /openspec-bulk-archive-change` для эпиков, `+ skip_specs: true` для changes без дельт, `+ unit-review` перед закрытием эпика |

**`Impact Map` обязателен во всех сценариях с правками кода до `apply`** (4.1, 4.2, 4.3; исключение — changes со `skip_specs: true` (doc/tooling/refactor без дельт спеков; exemption привязан к флагу, а не к типу правок)): таблица в `proposal.md` заполняется трёхслойным поиском потребителей (правило 1 `AGENTS.md`: определения изменяемых символов → прямые ссылки и вызовы (LSP Find-All-References + `rg`) → импортёры, наследники и имплементаторы контрактов; не глубже 2 переходов от изменяемых символов, исключая stdlib/vendor/генерируемые файлы) до генерации `tasks.md`. Порядок слоёв и лимит глубины — не произвольные: абляция обхода графа у графового агента локализации стоит 2,2–5,5 п.п. точности [[58](08_istochniki.md#src-58)], а выборка k-hop-окрестностей из графа репозитория даёт +4–6 п.п. к локализации файлов, но рост глубины без сжатия промежуточных результатов снижает её вплоть до уровня ниже базовой [[59](08_istochniki.md#src-59)]. Если при построении `Impact Map` обнаруживаются внешние потребители в других модулях — задача переводится из 4.1 в 4.2 (или 4.3) **до генерации `tasks.md`**. Механически полноту и трассировку карты (`update`/`migrate`-строки ↔ `tasks.md`) проверяет `ovd-validate-review.mjs` (Шаг 8). Сами артефакты всегда заполняет агент по slash-команде (`/openspec-propose`, `/openspec-update-change`) — терминальный `openspec new change` и ручное редактирование `proposal.md`/`tasks.md` в рабочих сценариях не используются (это внутренности навыков; исключение — setup и гейты, см. таблицу механизмов выше).

Между шагом 4 (Apply) и коммитом — обязательная контрольная цепочка: `/openspec-verify-change` (отчёт, ничего не меняет) → при находках `/ovd-fix-findings` → `/open-code-review-delegate` → `security-audit diff-review` (средние/крупные и security-правки) → коммит через `pre-commit`. Архивация — только после зелёного коммита. Детерминированные SAST/SCA (Semgrep по локальным правилам и OSV-Scanner по зависимостям) — кандидаты в `pre-commit`/CI: если подключены в проекте, их находки идут тем же маршрутом `/ovd-fix-findings`, а любой код возврата, кроме `0`/`1`, — ошибка сканера (fail-closed); подробности — [Раздел 7](07_bezopasnost.md).

#### 4.0.1. Общая схема маршрутизации

Два параметра определяют маршрут: **(1) сколько модулей и меняется ли публичный контракт**, и **(2) число строк в `openspec/changes/<id>/targets.txt`**. Счётчик ведётся во всех маршрутах; в 4.1 (1–2 файла) условие `> 10` заведомо ложно и служит sanity-проверкой. Если `wc -l targets.txt > 10`, агент сначала пилотирует паттерн без правок на 3–5 репрезентативных файлах — обязательно включая один негативный контроль (файл, где совпадений быть не должно, иначе сверхгенерализация правила не видна) — затем применяет **`ast-grep --rewrite`** одним проходом, прогоняет `TYPECHECK_CMD` + тесты и дорабатывает вручную только оставшиеся файлы из `comm -23`. Пилот ловит два основных отказа сгенерированных правил — синтаксические артефакты YAML и слишком общие паттерны, а тайпчек с тестами после rewrite — некорректные правки: в замерах корректность результата (Exact Match 49–67% даже у сильной модели) заметно отстаёт от применимости правила [[62](08_istochniki.md#src-62)]. Экономия токенов у алгебраических AST-правок кратная (~3–11% размера кодовой базы против медианных 54–562% у текстовых правок в том же замере), но пока проверена лишь на одиночной синтетической задаче переименования — отсюда обязательная постпроверка, а не вера в полноту правки [[63](08_istochniki.md#src-63)]. Маршрут выбирается по строке таблицы; каждый сценарий ниже — это пошаговый воркфлоу с явными петлями «если провалились → вернуться на шаг N» (там же указаны все вызовы):

| Ситуация | Куда идти | Схема | Особенность маршрута |
| :--- | :--- | :--- | :--- |
| Задача в 1–2 файлах, контракт очевиден | **4.1** | `intent-driven` | Goldfish-гейт ослаблен: `review.xml` заполняет сессия-автор (агент propose) без независимого ревьюера, смена сессии не требуется; `Impact Map` обязателен — внешние потребители в других модулях переводят задачу в 4.2/4.3 |
| Задача на 3+ модуля / непонятные контракты | **4.2** | `intent-driven` | Полный цикл: clarify → `design.md` → ревью-гейт READY → apply в новой сессии → verify → ocr + diff-review |
| Эпик: несколько независимых changes | **4.3** | `intent-driven` + дочерние полным циклом 4.2 (шаги 1–8) | Декомпозиция с `parent_epic`, параллельные worktree-воркеры, слияние в ветку эпика, финальный `unit-review`, `bulk-archive` |
| Не знаете, что выбрать | `/openspec` (роутер) или `/ovd-route-task` | — | Роутер спросит недостающее и сам поведёт по нужному навыку |

##### Выбор `x-formal` (опциональный `code-proof`)

В каркасе по умолчанию принимается `x-formal: none` (CLI пишет в `.openspec.yaml` `created` и `schema` либо `preset`; для spec-less схем `skip_specs` проставляется автоматически при создании change, а `retire_capabilities` — декларация автора до архивации; произвольные `x-*` сохраняются [[56](08_istochniki.md#src-56)]; сверено по исходникам CLI OpenSpec 2.4.1 (сводная таблица `docs/commands.md` в апстрим-доках устарела — офлайн-копии нет); значение поля `x-formal` — конвенция правила 12 `AGENTS.md`). Включать `code-proof` (`x-formal: breeze`) допустимо **только по правилу трёх «ДА»**: (1) высокая цена ошибки (деньги, права, безопасность, порча данных), (2) правило формулируется как чёткий инвариант (не UX/текст), (3) примеры-тесты легко пропустят крайний вход.

| Значение `x-formal` | Когда применять |
| :--- | :--- |
| `none` | подавляющее большинство задач: UI, кнопки, вёрстка, простой CRUD, DTO, конфиги, а также бизнес-логика без денег/инвариантов из строки ниже (`code-proof` не запускать) |
| `breeze` | Деньги/скидки/баланс, auth/RBAC/ABAC, переходы статусов, лимиты/квоты, даты/парсеры, идемпотентность — только при всех 3 «ДА» |
| `flight` | Многомодульный биллинг/протоколы/блокировки — только по явному решению техлида |

Отдельных багфикс-маршрутов нет: **исправление бага идёт по той же маршрутизации по размеру**. Регрессия фиксируется **падающим fail-to-pass тестом до правки** на шаге apply любого маршрута (Self-Debug по внешнему сигналу); по оговорке `TDAD` [[34](08_istochniki.md#src-34)] такой порядок без явного списка затрагиваемых тестов повышает регрессии (6,08% → 9,94%), поэтому список тестов обязателен в `Impact Map` и `targets.txt`. `Impact Map` и `targets.txt` обязательны как обычно; если фикс меняет публичный контракт — это архитектурное решение, маршрут 4.2 с обязательным `design.md`. Change без дельт спеков (docs/tooling/рефакторинг) — общий механизм `skip_specs: true` (Шаг 4), а не отдельная схема.

### 4.1. Реализация небольшой задачи (1–2 файла)

Подходит, когда изменения локализованы, публичные контракты очевидны и не требуют межмодульной координации.

Воркфлоу — пять шагов по порядку. Кратко:

```text
1 /openspec-propose small-tweak        → план: targets.txt + артефакты в openspec/changes/small-tweak/
2 /openspec-apply-change small-tweak   → код по tasks.md
3 /openspec-verify-change small-tweak  → отчёт; находки → /ovd-fix-findings → шаг 3
4 git commit (через pre-commit гейты)  → блокировка при провале; фикс → шаг 4
5 /openspec-archive-change small-tweak → sync спеков + перенос в archive/
```

**Шаг 1. План.** Наберите `/openspec-propose small-tweak` и опишите задачу (при неопределённости можно набрать `/openspec` — роутер сам вызовет propose). Агент выполнит трёхслойный поиск потребителей (правило 1 `AGENTS.md`) и создаст в `openspec/changes/small-tweak/`: `targets.txt` (1–2 пути — без него commit-гейт заблокирует правку на шаге 4, см. правило 1 `AGENTS.md`), `proposal.md` (`parent_epic: null`) с заполненной таблицей `Impact Map`, `specs/` с `REQ-001`, `tasks.md`; условный `design.md` пропустит и скажет об этом (правка не кросс-модульная); `review.xml` заполнит сразу с `verdict=READY`. Если `Impact Map` показал внешних потребителей в других модулях, задача переводится в 4.2 (или 4.3) до генерации `tasks.md`. В этом сценарии уточнение `/ovd-clarify` и смена сессии (Goldfish Gate) пропускаются — правило 4 `AGENTS.md`; но механический гейт обязателен: `review.xml` должен проходить `xmllint` по `ovd-review.xsd` и `ovd-validate-review.mjs`.

**Шаг 2. Код.** Наберите `/openspec-apply-change small-tweak` в той же сессии. Агент идёт по чекбоксам `tasks.md`: вносит правки, пишет тест, смотрит диагностику LSP, отмечает `- [x]`. Если задача — исправление бага: первый чекбокс — **падающий fail-to-pass регресс** (существующие `assert`'ы не трогаем), сигнал падения фиксируется в `test-trace.jsonl`, фикс — только после него. Правила: если правка касается границ доверия (auth, ввод, SQL, файлы, криптография, IaC) — агент сначала читает 1–3 релевантных файла из `.agents/skills/codeguard/` (правило 7 `AGENTS.md`) (для тривиальных UI/конфиг-правок — пропускается); при падении теста — **Self-Debug**: сначала письменное объяснение по `test-trace.jsonl`/LSP, потом фикс.

**Шаг 3. Верификация.** Наберите `/openspec-verify-change small-tweak` — агент сверит реализацию с планом и выдаст отчёт (Completeness / Correctness / Coherence + находки), ничего не меняя. Дальше:
* отчёт чистый → шаг 4;
* есть CRITICAL → `/ovd-fix-findings small-tweak` (агент чинит только относящееся к текущему change) → **вернитесь на шаг 3**;
* затронуты границы доверия → дополнительно прогоните `security-audit` в режиме `diff-review`.
* если в проекте подключены Semgrep/OSV-Scanner — прогоните их по изменённым файлам/зависимостям (`semgrep scan --config openspec/semgrep-rules/ --error ...`, `osv-scanner scan source ...`); находки → `/ovd-fix-findings`, `exit != 0/1` — ошибка сканера (см. [Раздел 7](07_bezopasnost.md)).

**Шаг 4. Коммит.** Сверьте `git status --short` со списком файлов из `tasks.md` и коммитьте через `pre-commit` гейты:

```bash
OPENSPEC_CHANGE=small-tweak TEST_CMD="npm test" git commit -m "feat: small tweak"

```

Если гейт заблокировал — флаг `--no-verify` запрещён: агент читает внешний сигнал (`test-trace.jsonl` / `ovd-validate-review.mjs` / `ovd-check-ast-rules.mjs`), делает Self-Debug, исправляет и **повторяет шаг 4**.

**Шаг 5. Архивация.** Наберите `/openspec-archive-change small-tweak`: навык сверит незакрытые задачи, синхронизирует дельта-спеки в `openspec/specs/` и перенесёт папку в `openspec/changes/archive/YYYY-MM-DD-small-tweak/`. CLI `openspec archive small-tweak` допустим (merge — maintenance mode); обход `--skip-specs --no-validate` нужен только наследственным свободным REQ-спекам без `#### Scenario:` (примечание к Шагу 4.1).


### 4.2. Реализация средней задачи (3+ модуля)

> **Экономия внимания [[29](08_istochniki.md#src-29)]:** держите `specs/` краткими и проверяемыми — длинные сгенерированные спецификации становятся узким местом при ревью человеком.

Кратко — девять шагов (стрелки/петли — куда возвращаться при провале):

```text
1 /openspec-explore            → изучение модулей (код не тронут)
2 /ovd-clarify (схема intent-driven)    → агент сам создаёт change, пишет targets.txt
                               → ваши ответы 1a 2c 3b
3 /openspec-propose <id>       → proposal.md, specs/, design.md (здесь обязателен); targets.txt не перезаписывает
4 /ovd-goldfish-review         → review.xml; NEEDS_REVISION → /openspec-update-change → шаг 4
                               → READY → агент дозаполняет tasks.md (Coverage Map)
5 (новая сессия) /openspec-apply-change <id>   → код по tasks.md
                               → неучтённый потребитель (Circuit Breaker) → шаг 4
6 /openspec-verify-change + /ovd-spec-completeness
  (+ /qa-check lean при x-formal != none) → находки → /ovd-fix-findings → шаг 6
                               → [SPEC_CONFLICT] → шаг 4
7 /open-code-review-delegate + security-audit diff-review --baseline
                               → находки → /ovd-fix-findings → перепрогон тестов → шаг 7
8 git commit                   → провал гейта → Self-Debug → шаг 8
9 /openspec-archive-change <id> → sync дельт + archive/YYYY-MM-DD-<id>/
```

> **Автономный режим (Раздел 5).** Шаги 4–8 выполняются без вашего участия конвейером `/openspec-feature <id>` (Qwen Code Dynamic Workflow): вы вручную проходите шаги 1–3 (не забудьте `git add`/`git commit` для `targets.txt`, иначе Phase 0 `setup` вернёт `BLOCKED`), затем одна команда запускает review-gate → apply → verify → ревью кода → commit с петлями по внешним гейтам и останавливается перед архивацией (шаг 9 — всегда ваш). Ниже шаги 4–8 описаны так, как их выполняет конвейер — этот же текст служит маршрутом для ручного прогона и для клиентов без Workflow tool.

**Шаг 1. Исследование.** Наберите `/openspec-explore <тема>`: агент изучает затронутые модули через LSP. При 3+ модулях он делает это параллельными **fork-субагентами** с профилем `ro-research` (Раздел 5.1) — это экономия токенов на общем префиксе промпта, вас не касается.

**Шаг 2. Уточнение.** Наберите `/ovd-clarify` и укажите схему `intent-driven`: сам навык сначала создаёт change — агент вызывает `openspec new change <id> --schema intent-driven` (в терминал это вводить не нужно; каталог вручную через `mkdir` никогда не создаём — `.openspec.yaml` генерирует CLI), — затем пишет `targets.txt` в `openspec/changes/<id>/`: карта целей нужна ещё до propose, куда иначе писать некуда. Агент задаст 2–5 вопросов с вариантами (контракты, edge-кейсы, миграции, обработка ошибок); вы отвечаете кратко, например `1a 2c 3b`. Решения попадут в `proposal.md` и `specs/`.

**Шаг 3. План.** Наберите `/openspec-propose <id>`. Агент заполнит уже существующий `openspec/changes/<id>/` (создан на шаге 2): `proposal.md` (`parent_epic: null`), `specs/**/*.md` с `REQ-001..REQ-00N` (при auth/БД/API/криптографии — сверка контрактов с релевантным доменом `codeguard`), и **`design.md`** — для средней задачи критерий создания условного артефакта («кросс-модульная правка 3+») выполнен, поэтому он создаётся: решения с альтернативами, риски `[Risk] -> Mitigation`, план миграции. При `x-formal: breeze` в `.openspec.yaml` в `design.md` обязательны разделы `Proof Strategy`, `Trusted Boundary (TCB)` и `Explicitly Not Promised`. Существующий `targets.txt` навык не перезаписывает (это не артефакт схемы). `tasks.md` на этом шаге не финализируем (см. шаг 4). Штатный `/openspec-propose` пишет весь transitive closure `requires` за один проход — черновой `tasks.md` и placeholder `review.xml` (`NEEDS_REVISION` по шаблону) появятся сразу; это не противоречит правилам схемы (`rules.tasks`): до `verdict=READY` черновик `tasks.md` не финализируется и не применяется в apply, финализация чекбоксов и Coverage Map — после READY (шаг 4), `verdict` до ревью не трогаем, коммит-гейт его и заблокирует.

**Шаг 4. Независимое ревью плана — Goldfish-гейт.** Сначала убедитесь, что `openspec/changes/<id>/targets.txt` закоммичен в Git (не в `.tmp/`) и полон по `rg -l` / `TYPECHECK_CMD`. Затем наберите `/ovd-goldfish-review`. Что происходит: агент перечитывает `proposal.md`, `specs/`, `design.md` «чистым взглядом» (без истории диалога propose), сверяет символы и контракты через LSP и заполняет `review.xml`: покрытие каждого `REQ-XXX` + `verdict`.

   * Что вызывать решается так: **обычно — навык `/ovd-goldfish-review`** (работает в любом клиенте). Изолированный read-only субагент `goldfish-reviewer` (Раздел 5.1) — это тот же навык, но запущенный в чистом контексте автоматически; так он стоит в автономном конвейере `/openspec-feature` (Разделы 5.2–5.3) и так удобнее на эпиках. Ручной прогон в живом чате = навык.
   * `/ovd-blind-regeneration` — **не замена goldfish, а ужесточение**: после goldfish, только для сложных API. Проверяет самодостаточность спеков (можно ли реализовать в новой сессии, не додумывая контракты), дописывает пробелы как `<finding>` в тот же `review.xml` → после него goldfish-цикл повторяется.
   * **Если `verdict=NEEDS_REVISION`:** вызовите `/openspec-update-change <id>` с текстом «Fix findings from review.xml» — агент исправит `proposal.md`, `specs/`, `design.md` (каждую правку подтверждает) → **повторите шаг 4**. Цикл до `READY`.
   * **После `READY`** агент формирует `tasks.md` с 5-колоночной таблицей «Coverage Map & Verification Receipt» (`REQ-ID | Code File | Test / Proof | Assurance | Not checked / Assumption`).

**Шаг 5. Код в чистой сессии.** Откройте **новую чистую сессию** и наберите `/openspec-apply-change <id>` — в контексте должны быть только `specs/`, `tasks.md` и код (это и Goldfish Gate, и прямая рекомендация доков для apply). Агент идёт по чекбоксам: перед критичным модулем читает только нужный домен `codeguard`; при падении тестов — Self-Debug по `test-trace.jsonl`/LSP; если задача — исправление бага, первый чекбокс — падающий fail-to-pass регресс до правки; при изменении сигнатур — правит `openspec/ast-rules/*.yml`; `- [x]` ставит только после сверки каждого связанного REQ с реальным кодом.

   **Circuit Breaker.** При обнаружении первого же неучтённого потребителя изменённого контракта (отсутствует в `Impact Map` `proposal.md`, `specs/` и `tasks.md`) агент немедленно останавливает `apply`, не правит неучтённые файлы и не расширяет план на ходу, а возвращает change в `/openspec-update-change` (полный пересбор `Impact Map`) → повторный `/ovd-goldfish-review` до нового `verdict=READY` → **шаг 5**. В автономном конвейере (Раздел 5.2) та же остановка возвращается как `status: SCOPE_DRIFT` в структурированном вердикте агента (итог прогона — `BLOCKED` с подсказкой); в fallback-цикле `ovd-run-apply-loop.sh` (Раздел 5.4) — маркером `SCOPE_DRIFT:` с выходом `2`.

   Вместо ручной работы — автономный конвейер `/openspec-feature <id>` (Раздел 5); для клиентов без Workflow tool — терминальный fallback-цикл `TEST_CMD="npm test" ./scripts/ovd/ovd-run-apply-loop.sh <id>` (Раздел 5.4).

**Шаг 6. Верификация реализации.** Наберите `/openspec-verify-change <id>` (отчёт: Completeness / Correctness / Coherence, ничего не меняет) и `/ovd-spec-completeness` (жёсткая сверка каждого REQ ↔ код/тесты). При `x-formal != none` дополнительно прогоняется [`/qa-check lean`](06_qa_check.md) (включая `SPOT/refute` и `Mutation Check`).
   * Находки → `/ovd-fix-findings <id>`: чинит только `[FIX_NOW]` (текущий change), `[DEFERRED]` помечает как будущее, код будущих этапов не трогает → **вернитесь на шаг 6**.
   * `[SPEC_CONFLICT]` (противоречие в самих спеках) → код дальше не правим → **шаг 4** (`/openspec-update-change` + перепрочитать ревью до READY).

**Шаг 7. Ревью кода.** Наберите `/open-code-review-delegate` (построчное ревью дифа) и обязательный для средней задачи Cloudflare `security-audit` в режиме **`diff-review`** против `main` с `--baseline`. Если в проекте подключены Semgrep/OSV-Scanner, добавьте их детерминированные отчёты (`.tmp/semgrep/`, `.tmp/osv/`) как вход шага: они ловят типовые паттерны и известные CVE дешевле LLM-ревью ([Раздел 7](07_bezopasnost.md)). Такая многослойность — не избыточность: в продакшн-контуре Meta RADAR низкорисковые диффы проходят связку LLM-ревью и детерминированной валидации, а остальные уходят человеку; при наблюдательной оценке это дало revert rate 1/3 и PI rate 1/50 от неавтоматизированных диффов и сократило медианное время ревью на 35% [[64](08_istochniki.md#src-64)]. Находки → `/ovd-fix-findings` (Self-Debug по строке/вектору атаки; приоритет — `severity: critical|high` при `confidence: high`; при `change: exposed|reopened` — сверяться с baseline) → перепрогон `ovd-run-tests-with-trace.mjs` → **повтор шага 7** до чистого. Коды выхода гейта — по контракту Шага 8 (блок «Контракты вывода») (выход `2` означает «ревью не выполнено» — перезапуск, а не фикс).

**Шаг 8. Коммит.** Сверка `git status --short` ↔ файлы из `tasks.md`, затем:

```bash
OPENSPEC_CHANGE=add-oauth2 TEST_CMD="npm test" git commit -m "feat(auth): add OAuth2"

```

Провал `pre-commit` — по внешнему сигналу, Self-Debug, повтор шага 8 (`--no-verify` запрещён).

**Шаг 9. Архивация.** Наберите `/openspec-archive-change add-oauth2`: навык синхронизирует дельты `specs/` в `openspec/specs/` и перенесёт change в `archive/YYYY-MM-DD-add-oauth2/`.


### 4.3. Реализация крупной задачи (эпик)

Кратко:

```text
1 /openspec-propose epic-billing        → proposal.md (границы) + design.md (архитектура эпика)
2 декомпозиция: billing-db / billing-api / billing-webhooks, в каждом parent_epic: epic-billing
3 каждый дочерний change = полный цикл 4.2, шаги 1–8 (без archive), параллельно в git worktree (субагенты/Team/Board)
   локальный дефект      → /ovd-fix-findings в воркере → повтор проверок воркера
   [SPEC_CONFLICT] между модулями → пауза зависимых воркеров → шаг 4
4 /openspec-update-change (эпик + затронутые дети) → ovd-goldfish-review до READY → возврат шага 3
5 эпик к READY (/ovd-goldfish-review) + children-файлы в targets.txt эпика → слияние веток детей (только лидер/человек, merge-коммит под OPENSPEC_CHANGE=<эпик>)
6 security-audit unit-review --baseline --stale-only на собранную ветку эпика
7 /openspec-bulk-archive-change (дети + эпик)
```

**Шаг 1. Родительский эпик.** Наберите `/openspec-propose epic-billing`: в `proposal.md` — общая архитектура и границы (`parent_epic: null`), в `design.md` — сквозные технические решения эпика (для кросс-слойной правки критерий создания условного артефакта заведомо выполнен; `x-formal: flight` — только по явному решению техлида для критичного многомодульного ядра/протоколов, с обязательными `Proof Strategy`, `Trusted Boundary (TCB)` и `Explicitly Not Promised`). Если эпик меняет сервисы, роли или внешние интеграции — обновляется `THREAT-MODEL.md`.

**Шаг 2. Декомпозиция.** Дочерние changes (`billing-db`, `billing-api`, `billing-webhooks`) создаёт агент по чату: для каждого — `/openspec-propose <child-id>` (со схемой дочернего сценария), либо `/openspec-new-change <child-id>` из набора опциональных навыков (`new` включается в интерактивном меню `openspec config profile` — выбор не-core набора сохраняется на машине как профиль `custom`, навыки синхронизируются в проект `openspec update`, см. guide/03, Шаг 2 [[8](08_istochniki.md#src-8)]) — это один и тот же механизм: навыки внутри вызывают CLI. В `proposal.md` каждого — `parent_epic: epic-billing`; гейт `ovd-validate-review.mjs` проверяет, что родитель существует.

**Шаг 3. Исполнение дочерних changes.** Каждый дочерний change проходит **полный цикл 4.2, шаги 1–8** — до коммита включительно, но **без шага 9 (archive)**: архивация детей выполняется один раз на шаге 7 через `/openspec-bulk-archive-change`, отдельный `/openspec-archive-change` на ребёнка запускать не нужно (двойная архивация невозможна — change уже в `archive/`, а датировка и oldest-first сверка bulk-архивации будут смешаны). Цикл включает `codeguard` и `diff-review` на каждый дочерний PR. Для параллельной работы — отдельные `git worktree` + вложенные прогоны `/openspec-feature` на каждого ребёнка (Раздел 5.5); альтернативы — субагенты, **Agent Team** (`/coordinate`, экспериментально, за флагом `experimental.agentTeam` [[12](08_istochniki.md#src-12)]) или **Agent Board** (экспериментально, в части сборок отсутствует — сверяйте наличие `qwen board --help` [[13](08_istochniki.md#src-13)]); пишущему агенту — только свой worktree.
* *Локальный дефект `[FIX_NOW]` в дочернем* — воркер сам чинит через `/ovd-fix-findings` с `OPENSPEC_CHANGE=<child-id>` и перепрогоняет свои проверки; эпик этого не замечает.
* *Эпик не архивируется, пока не закрыты все дочерние ветки* — конвенция прогона, гейтами не блокируется (валидатор проверяет только существование родителя); контроль — за вашим выбором changes в `/openspec-bulk-archive-change`.

**Шаг 4. Конфликт контрактов между дочерними модулями (`[SPEC_CONFLICT]`).** Зависимые воркеры ставятся на паузу → `/openspec-update-change` правит `proposal.md` / `specs/` / `design.md` родительского эпика и затронутых детей → `ovd-goldfish-review` до `READY` → **возврат на шаг 3** (возобновление apply).

**Шаг 5. Готовность эпика и слияние детей в его ветку.** Сначала эпик доводится до `READY`: `/ovd-goldfish-review` по эпикам-артефактам. Это нужно из-за ветвления гейта: если у эпика есть дельты спеков, merge-коммит под `OPENSPEC_CHANGE=<эпик>` блокируется при `verdict != READY` (propose оставляет `NEEDS_REVISION`-плейсхолдер); если же эпик объявлен `skip_specs: true` (нет дельт — только границы/декорации), валидатор пропускает такую проверку целиком и READY не требуется. То есть READY нужен ровно для эпиков с дельтами; для spec-less эпика достаточно `skip_specs: true`. В `targets.txt` эпика допишите файлы детей — не обязательно для гейта (coverage проверяет включение targets ⊆ изменённое, обратное не блокируется), но нужно для трассировки слияния. Ветки детей сливает только лидер/человек (как в Разделе 5.5: `Слияние — только лидер/человек`): каждый ребёнок уже закоммичен в своём worktree на шаге 8 цикла 4.2 с `OPENSPEC_CHANGE=<child-id>`; слияние выполняйте через `git merge --no-ff --no-commit <child>` + `git commit` под `OPENSPEC_CHANGE=<эпик>` — `git merge` без `--no-commit` зовёт `pre-merge-commit` (которого в каркасе нет) и обшёл бы гейты, а отдельный `git commit` вызовёт `pre-commit` как на обычном коммите.

**Шаг 6. Финальный аудит эпика.** На собранную ветку эпика запускается инкрементальный Cloudflare `unit-review` (`--baseline --stale-only` — перечитывает только изменившееся, по оценке автора скилла — примерно пятая часть стоимости полного аудита [[23](08_istochniki.md#src-23)]; сам инструмент — [[22](08_istochniki.md#src-22)]): ищем межмодульные уязвимости (`cross-unit` — по копии блога [[23](08_istochniki.md#src-23)]; `entry-point` — по README апстрима [[22](08_istochniki.md#src-22)], офлайн-снапшота самого навыка в репозитории нет), которых не видит пофайловое ревью детей.

**Шаг 7. Пакетная архивация.** Дети уже закоммичены в своих ветках и слиты в ветку эпика (шаг 5); `/openspec-bulk-archive-change`: навык показывает активные changes, вы выбираете (или «all»), он сверяется с кодовой базой по пересекающимся спекам и синхронизирует реализованные дельты oldest-first [[2](08_istochniki.md#src-2)], после чего переносит все выбранные в `archive/` (имена уже датированных changes сохраняются как есть).


→ [Список используемых источников](08_istochniki.md)
