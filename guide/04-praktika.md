# 4. Практическое использование: фичи и багфиксы по масштабу задач

← [Содержание](README.md)

OpenSpec 2.4.1 управляет разработкой через **навыки (skills)** — workflow-инструкции, которые агент читает и исполняет в чате IDE/CLI. Документированный цикл каждого изменения — пять шагов \[[1]\]: **Explore** (продумать идею) → **Propose** (агент готовит план) → **Review** (вы правите план, пока нет кода) → **Apply** (агент строит по плану, желательно в свежей сессии) → **Archive** (спецификации пополняются тем, что реально построено).

Точки входа и контракты навыков (полная таблица — в Reference/Skills \[[2]\]):

* `/openspec` — **роутер**, единая входная точка для любого запроса OpenSpec: проверяет состояние проекта и сам передаёт работу нужному навыку (устанавливается с любым профилем) \[[1]\].

* `/openspec-explore` — режим исследования: агент изучает кодовую базу (у нас — через LSP), задаёт вопросы, сравнивает варианты; код не пишется, артефакты — только по просьбе зафиксировать решения.

* `/openspec-propose` — создаёт `openspec/changes/<name>/` и все артефакты схемы по графу `requires` (spec-driven: `proposal.md`, дельта-спеки `specs/`, условный `design.md`, `tasks.md`; intent-driven — плюс `review.xml`); останавливается на плане, код не пишет.

* `/openspec-update-change` — правит уже существующие артефакты change, сохраняя их согласованность (без аргумента прогоняет coherence-ревизию); каждую правку пишет только после вашего подтверждения, по одному артефакту за раз.

* `/openspec-apply-change` — реализует `tasks.md` до готовности или блокера, отмечает чекбоксы `- [x]`, отчитывается N/M; при завершении предлагает архивацию; действия `lifecycle:` доходят агенту через `openspec instructions apply --change <id> --json` (без `--change` команда падает при неоднозначном/отсутствующем активном change).

* `/openspec-sync-specs` — мержит дельты спеков change в `openspec/specs/` **без** архивации (change остаётся активным).

* `/openspec-verify-change` (optional) — проверка реализации против артефактов **в режиме отчёта**: scorecard Completeness / Correctness / Coherence + находки CRITICAL / WARNING / SUGGESTION с рекомендациями и оценкой готовности к архивации; ничего не меняет. Документация рекомендует прогонять verify в свежей сессии ради независимости — это ровно наш Goldfish Gate.

* `/openspec-archive-change` / `/openspec-bulk-archive-change` (optional) — предупреждают о незавершённых артефактах/задачах, с вашего согласия сначала синхронизируют дельты (через `/openspec-sync-specs`), затем переносят папку change в `openspec/changes/archive/YYYY-MM-DD-<name>/`; bulk берёт несколько changes сразу: пересечения по одной спеке синхронятся oldest-first только когда оба changes реализованы, при частичной реализации — синхронится только реализованный, иначе пропуск с предупреждением.

*(В Codex навыки вызываются с префиксом `$openspec-*`, в Kimi Code — `/skill:openspec-*`, в Qwen Code / Gemini CLI / OpenCode / Claude Code и большинстве других — `/openspec-*` \[[3]\].)*

> **Сгенерированные навыки `openspec-*` каркас не редактирует** (они закреплены как немодифицированный вывод генератора 2.4.1 — см. `docs/third-party-skills.md`). Отсюда две известные шероховатости, обе безопасны: таблица роутера `/openspec` упоминает неустановленные optional-workflow навыки (`openspec-new-change`, `openspec-continue-change`, `openspec-ff-change`, `openspec-onboard`) — при попадании на такую строку роутер останавливается и предлагает включить их через `openspec config profile` + `openspec update`; frontmatter `allowed-tools: Bash(openspec:*)` не покрывает `mkdir`/`mv`/`git status`, которые выполняют archive/apply — это имеет значение только для клиентов со строгим allow-list тулов (например, Claude Code), где такие команды надо добавить в permissions-конфиг клиента.

### 4.0. Как наши шаги встраиваются в OpenSpec

Навыки `ovd-*`, гейты и внешние инструменты **не заменяют** шаги OpenSpec — они подключаются штатными механизмами кастомизации \[[4]\]:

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

**`Impact Map` обязателен во всех сценариях с правками кода до `apply`** (4.1А, 4.1Б/`quick-fix`, 4.2, 4.3; исключение — чисто doc/tooling changes с `skip_specs: true`): таблица в `proposal.md` заполняется трёхслойным поиском потребителей (правило 1 `AGENTS.md`) до генерации `tasks.md`. Если при построении `Impact Map` обнаруживаются внешние потребители в других модулях — задача переводится из 4.1А в 4.2А (или 4.3А) **до генерации `tasks.md`**. Механически полноту и трассировку карты (`update`/`migrate`-строки ↔ `tasks.md`) проверяет `ovd-validate-review.mjs` (Шаг 8).

Между шагом 4 и коммитом — обязательная контрольная цепочка: `/openspec-verify-change` (отчёт, ничего не меняет) → при находках `/ovd-fix-findings` → `/open-code-review-delegate` → `security-audit diff-review` (средние/крупные и security-правки) → коммит через `pre-commit`. Архивация — только после зелёного коммита.

### Общая схема маршрутизации

Два параметра определяют маршрут: **(1) сколько модулей и меняется ли публичный контракт**, и **(2) число строк в `openspec/changes/<id>/targets.txt`**. Если `wc -l targets.txt > 10` (даже для `quick-fix` или 4.1А), агент сначала применяет **`ast-grep --rewrite`** одним проходом и дорабатывает вручную только оставшиеся файлы из `comm -23`. Ответ выбирает строку таблицы; каждый сценарий ниже — это пошаговый воркфлоу с явными петлями «если провалились → вернуться на шаг N» (там же указаны все вызовы):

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

```text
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

```bash
OPENSPEC_CHANGE=small-tweak TEST_CMD="npm test" git commit -m "feat: small tweak"

```

Если гейт заблокировал — флаг `--no-verify` запрещён: агент читает внешний сигнал (`test-trace.jsonl` / `ovd-validate-review.mjs` / `ovd-check-ast-rules.mjs`), делает Self-Debug, исправляет и **повторяет шаг 4**.

**Шаг 5. Архивация.** Наберите `/openspec-archive-change small-tweak`: навык сверит незакрытые задачи, синхронизирует дельта-спеки в `openspec/specs/` и перенесёт папку в `openspec/changes/archive/YYYY-MM-DD-small-tweak/`. CLI `openspec archive small-tweak` допустим (merge — maintenance mode); обход `--skip-specs --no-validate` нужен только наследственным свободным REQ-спекам без `#### Scenario:` (примечание к Шагу 4.1).

#### Сценарий Б: Исправление небольшого бага

Кратко (номера шагов — подробно ниже):

```text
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

```bash
openspec new change fix-token-bug --schema quick-fix

```

В `openspec/changes/fix-token-bug/.openspec.yaml` запишется `schema: quick-fix` — по нему гейт `ovd-validate-review.mjs` не требует `review.xml` — и **`skip_specs: true`** \[[56]\]: при создании через `openspec new change` CLI пишет это поле сам для схемы без спеков (при ручном создании проверьте наличие). В схеме `quick-fix` нет спеков, это штатное объявление «change без дельт» — валидация и архивация пройдут без обходных флагов.

**Шаг 3. План.** Дайте агенту заполнить артефакты (можно одной `/openspec-propose` со схемой `quick-fix`): `proposal.md` — симптом, точный внешний сигнал (упавший тест / ошибка компилятора / LSP-диагностика), целевой символ, root-cause и `Impact Map` — все потребители целевого символа, найденные трёхслойным поиском (`quick-fix` не исключение: правка кода обязательна, поэтому гейт Шага 8 требует непустую карту и присутствие каждого `update`/`migrate` файла в `tasks.md`); `tasks.md` — секция Targets (перенести каждый файл из `targets.txt`/`Impact Map` — гейт сверяет их присутствие) и шаги 4a–4c.

> **Оговорка из `TDAD` \[[34]\]:** инструкция «сначала пиши тест, потом фикс» без явного списка затронутых тестов может повышать регрессии (*TDD Prompting Paradox*: 6,08% → 9,94%). Перед шагом 4 убедитесь, что `Impact Map` и `targets.txt` включают затрагиваемые тесты.

**Шаг 4. Фикс.** Наберите `/openspec-apply-change fix-token-bug`. Агент делает строго по порядку:
* **4a.** Сначала пишет **падающий** регрессионный тест (старые `assert`'ы не трогает) и фиксирует сигнал падения в `test-trace.jsonl`.
* **4b.** Self-Debug: письменно объясняет, что делает текущий код и почему внешний сигнал указывает на баг (если баг security-связанный — читает 1 релевантное правило `codeguard`), затем вносит **минимальный** фикс.
* **4c.** Проверяет все ссылки символа через LSP и диагностику, прогоняет тесты; при security-фиксе — ещё `security-audit diff-review`.

**Шаг 5. Ревью кода.** Наберите `/open-code-review-delegate` (построчное ревью дифа силами текущего агента). Есть замечания → `/ovd-fix-findings` исправляет их по внешнему сигналу → **вернитесь на 4c** (перезапуск тестов и `ocr`) до чистого прохода.

**Шаг 6. Коммит.**

```bash
OPENSPEC_CHANGE=fix-token-bug TEST_CMD="npm test" git commit -m "fix(auth): handle expired token"

```

Если регрессионный тест падает или `pre-commit` блокирует — читаем свежий `test-trace.jsonl`, повторяем Self-Debug по новому сигналу (не ослабляя `assert`'ы), корректируем фикс и **повторяем шаг 6**.

**Шаг 7. Архивация.** Наберите `/openspec-archive-change fix-token-bug`: благодаря `skip_specs: true` проходит без дельт и без флагов; папка окажется в `openspec/changes/archive/YYYY-MM-DD-fix-token-bug/`.

### 4.2. Реализация средней задачи (3+ модуля)

#### Сценарий А: Новая средняя фича

> **Экономия внимания \[[29]\]:** держите `specs/` краткими и проверяемыми — длинные сгенерированные спецификации становятся узким местом при ревью человеком.

Кратко — девять шагов (стрелки/петли — куда возвращаться при провале):

```text
1 /openspec-explore            → изучение модулей (код не тронут)
2 openspec new change <id> --schema intent-driven → каталог change создан (targets.txt есть куда писать)
  /ovd-clarify                 → targets.txt в каталоге change; ваши ответы 1a 2c 3b
3 /openspec-propose <id>       → proposal.md, specs/, design.md (здесь обязателен); targets.txt не перезаписывает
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

**Шаг 2. Уточнение.** Сначала создайте каталог change в терминале: `openspec new change <id> --schema intent-driven` — `/ovd-clarify` пишет `targets.txt` в `openspec/changes/<id>/`, которого до propose ещё нет (никогда не создавайте каталог вручную через `mkdir` — `.openspec.yaml` должен сгенерировать CLI). Затем наберите `/ovd-clarify`. Агент задаст 2–5 вопросов с вариантами (контракты, edge-кейсы, миграции, обработка ошибок); вы отвечаете кратко, например `1a 2c 3b`. Решения попадут в `proposal.md` и `specs/`.

**Шаг 3. План.** Наберите `/openspec-propose <id>`. Агент заполнит уже существующий `openspec/changes/<id>/` (создан на шаге 2): `proposal.md` (`parent_epic: null`), `specs/**/*.md` с `REQ-001..REQ-00N` (при auth/БД/API/криптографии — сверка контрактов с релевантным доменом `codeguard`), и **`design.md`** — для средней задачи условие условного артефакта («кросс-модульная правка 3+») выполнено, поэтому он создаётся: решения с альтернативами, риски `[Risk] -> Mitigation`, план миграции. Существующий `targets.txt` навык не перезаписывает (это не артефакт схемы). `tasks.md` на этом шаге не финализируем (см. шаг 4). Штатный `/openspec-propose` пишет весь transitive closure `requires` за один проход — `tasks.md` и placeholder `review.xml` (`NEEDS_REVISION` по шаблону) появятся сразу; это не противоречит порядку: финализация `tasks.md` — Coverage Map после `READY` (шаг 4), а `verdict` до ревью не трогаем, коммит-гейт его и заблокирует.

**Шаг 4. Независимое ревью плана — Goldfish-гейт.** Сначала убедитесь, что `openspec/changes/<id>/targets.txt` закоммичен в Git (не в `.tmp/`) и полон по `rg -l` / `TYPECHECK_CMD`. Затем наберите `/ovd-goldfish-review`. Что происходит: агент перечитывает `proposal.md`, `specs/`, `design.md` «чистым взглядом» (без истории диалога propose), сверяет символы и контракты через LSP и заполняет `review.xml`: покрытие каждого `REQ-XXX` + `verdict`.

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

**Шаг 7. Ревью кода.** Наберите `/open-code-review-delegate` (построчное ревью дифа) и обязательный для средней задачи Cloudflare `security-audit` в режиме **`diff-review`** против `main` с `--baseline`. Находки → `/ovd-fix-findings` (Self-Debug по строке/вектору атаки; приоритет — `severity: critical|high` при `confidence: high`; при `change: exposed|reopened` — сверяться с baseline) → перепрогон `ovd-run-tests-with-trace.mjs` → **повтор шага 7** до чистого. Коды выхода гейта — по контракту Шага 8 (блок «Контракты вывода») (выход `2` означает «ревью не выполнено» — перезапуск, а не фикс).

**Шаг 8. Коммит.** Сверка `git status --short` ↔ файлы из `tasks.md`, затем:

```bash
OPENSPEC_CHANGE=add-oauth2 TEST_CMD="npm test" git commit -m "feat(auth): add OAuth2"

```

Провал `pre-commit` — по внешнему сигналу, Self-Debug, повтор шага 8 (`--no-verify` запрещён).

**Шаг 9. Архивация.** Наберите `/openspec-archive-change add-oauth2`: навык синхронизирует дельты `specs/` в `openspec/specs/` и перенесёт change в `archive/YYYY-MM-DD-add-oauth2/`.

#### Сценарий Б: Исправление сложного / межмодульного бага

Когда баг затрагивает 3+ модуля (гонка состояний, рассинхрон кэша и БД, ошибка контракта между сервисами). Кратко:

```text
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

```text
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

**Шаг 5. Финальный аудит эпика.** На ветку эпика запускается инкрементальный Cloudflare `unit-review` (`--baseline --stale-only` — \~16–20% стоимости полного прогона \[[22]\]): ищем межмодульные уязвимости (`cross-unit`, `entry-point`), которых не видит пофайловое ревью детей.

**Шаг 6. Пакетная архивация.** Дочерние changes коммитятся с `OPENSPEC_CHANGE=<child-id>`, затем `/openspec-bulk-archive-change`: навык показывает активные changes, вы выбираете (или «all»), он сверяет пересечения дельт по одной спеке и синхронизирует реализованные дельты (oldest-first — когда оба пересекшихся changes реализованы; при частичной реализации синхронится только реализованный, иначе пропуск с предупреждением) \[[2]\], после чего переносит все выбранные в `archive/`.

#### Сценарий Б: Исправление системного / архитектурного бага

Для масштабных сбоев по всему стеку (сквозная уязвимость авторизации, массовая утечка памяти, деградация контракта во всех сервисах). Кратко:

```text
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

