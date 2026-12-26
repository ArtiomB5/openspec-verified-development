# 5. Автономная реализация фичи: оркестрация Qwen Code

← [Содержание](../README.md#содержание)

В этом разделе — один проверенный контур автономной работы: **человек выполняет шаги 1–3 маршрута 4.2** (`/openspec-explore`, `/ovd-clarify`, `/openspec-propose`), после чего одна команда **`/openspec-feature <change-id>`** (workflow Qwen Code — не навык OpenSpec, конвейер как код `.qwen/workflows/openspec-feature.js`, §5.2–5.3) передаёт работу автономному конвейеру: review-gate → apply → verify → ревью кода → commit. Конвейер **останавливается перед архивацией** и возвращает отчёт; `/openspec-archive-change` запускает человек после осмотра коммита.

> **Когда контур оправдан.** Оркестрация ускоряет только задачи с готовыми `specs/` и жёсткими гейтами (`pre-commit`). По данным *HarnessTax* [[69](08_istochniki.md#src-69)], избыточная обвязка и субагенты способны кратно увеличивать стоимость (в Codex на Terminal-Bench 2.0 — в 3,0×) без статистически заметного прироста успешности. В контролируемой абляции harness (176 конфигураций, 4 модели) польза context management падает с 35,7 до 2,7 п.п. при росте окна 32k→128k на SWE-Bench, planning поднимает точность слабым моделям и в основном экономит стоимость сильным, а структурированные инструменты выигрывают только у моделей со слабым `bash` — компоненты подбирают под модель, задачу и бюджет, а не включают по умолчанию [[68](08_istochniki.md#src-68)]. Поэтому маршрут 4.1 (1–2 файла) проходит вручную без конвейера, а автономный контур включается с маршрута 4.2 (3+ модуля) и выше.

> **Принцип петель.** Все петли конвейера повторяются только по **внешнему детерминированному сигналу** — кодам выхода гейтов, тестам, `verdict` в `review.xml`, — и никогда по самооценке агента: без внешнего сигнала модели не способны надёжно исправлять собственные выводы [[25](08_istochniki.md#src-25), [26](08_istochniki.md#src-26)], а Self-Debug по внешнему сигналу измеримо улучшает починку [[24](08_istochniki.md#src-24)]. У каждой петли есть кап, после которого конвейер возвращает `status: BLOCKED` с причиной и подсказкой человеку — вместо бесконечного ретрая.

Контур собран из трёх документированных механизмов Qwen Code:

| Механизм | Роль в контуре | Источники |
| :--- | :--- | :--- |
| **Dynamic Workflows** (Workflow tool, `.qwen/workflows/<name>.js`) | детерминированный оркестратор: последовательность стадий, петли с капами, структурированные вердикты агентов (`schema`), восстановление после обрыва (`resumeFromRunId` [[75](08_istochniki.md#src-75)]) | [[42](08_istochniki.md#src-42), [75](08_istochniki.md#src-75)] |
| **Именованные субагенты** (`.qwen/agents/*.md`) | чистый контекст ревью и верификации (Goldfish Gate обеспечивается механизмом, а не дисциплиной); read-only через allow-list `tools:` (без write-инструментов; `run_shell_command` и `exec` — только read-only запросы и дампы в `.tmp/`, граница политики; `exec` — Code Mode sandbox) | [[11](08_istochniki.md#src-11), [40](08_istochniki.md#src-40)] |
| **Детерминированные гейты** ([Шаг 8](03a_vnedrenie_greenfield.md#шаг-8-скрипты-гейтов-xsd-схема-и-pre-commit-хук)) + `pre-commit` | единственный сигнал готовности для петель; последний жёсткий блок перед коммитом | [Шаг 8 guide/03a](03a_vnedrenie_greenfield.md#шаг-8-скрипты-гейтов-xsd-схема-и-pre-commit-хук) |

### 5.1. Подготовка: субагенты, разрешения, workspace

**Что делаем и почему:**

* Включаем Workflow tool и LSP. Обе настройки — **scope user/system/system-defaults: workspace-значения игнорируются клиентом намеренно** (защита от самоуправного расширения возможностей агентов проектом), поэтому в проекте их нет — включайте у себя [[52](08_istochniki.md#src-52), [74](08_istochniki.md#src-74)]:

```bash
# вариант A — переменные окружения перед запуском qwen
export QWEN_CODE_ENABLE_WORKFLOWS=1   # Workflow tool, панель /workflows, команда /openspec-feature
export QWEN_CODE_ENABLE_LSP=1         # инструмент lsp для субагента goldfish-reviewer (экспериментальный)
```

```jsonc
// вариант B — ~/.qwen/settings.json (нужен перезапуск)
{ "tools": { "workflowsEnabled": true, "lspEnabled": true } }

```

* Используем **именованный субагент `goldfish-reviewer`** (`.qwen/agents/goldfish-reviewer.md`, полный текст — п. 1 ниже): именованный субагент стартует **без истории диалога родителя** [[11](08_istochniki.md#src-11)] — это и есть Goldfish Gate (правило 4 `AGENTS.md`) как механизм. Ключевые решения в определении:

  * **read-only гарантия — allow-list `tools:` без write-инструментов** (`read_file`, `grep_search`, `glob`, `lsp`, `run_shell_command`, `exec` — Code Mode sandbox). `run_shell_command` и `exec` — **граница политики**: промпт разрешает только read-only `rg`/`ast-grep` (запись dump'ов в `.tmp/`); для жёсткой гарантии добавьте `permissions.deny` в настройках клиента. `approvalMode: plan` границей **не является**: док подтверждает, что разрешительный режим родителя (auto-edit/yolo) переопределяет режим субагента; обратное (при родительском plan субагент остаётся в plan) описано для случая **неявного** `approvalMode` — при явном поле этот путь документацией не зафиксирован, поэтому read-only достигают allow-list'ом `tools:` и `permissions.deny`, а не режимом [[11](08_istochniki.md#src-11)]. `review.xml` записывает отдельный агент-писец на стадии A (5.2).
  * `maxTurns: 30` — защита от разгона; `model: inherit`.
  * Имена тулов — диалект встроенных инструментов Qwen Code; **сверьте с вашей сборкой** через `/agents`: поведение при несовпадении имён в документации не описано (известно лишь, что некорректные значения полей молча отбрасываются при парсинге) — поэтому рассчитывать на деградацию нельзя, проверка обязательна. `lsp` — единый инструмент LSP-операций, доступен только при включённом LSP (env, настройка или флаг `--experimental-lsp`) [[74](08_istochniki.md#src-74)].

* Держим **fork-профиль `ro-research`** (`.qwen/fork-profiles/ro-research.md`) для ручного шага 1 (explore маршрута 4.2) при 3+ модулях: форк наследует префикс промпта родителя (Prompt Cache Sharing, 80%+ экономии токенов), ограничен списком `tools:`, `promptHint` ≤ 200 символов; форки не умеют worktree-изоляцию и не спавнят вложенных агентов [[11](08_istochniki.md#src-11)]. Read-only здесь — **выбор профиля** (`tools:`), а не свойство форков: по документации форк выполняет унаследованные тулы, гарантированно отключён только `ask_user_question`. Правила профиля: имя файла = `name` во frontmatter; только project-level; ≤64 KiB; без голого `*` в `tools:` (wildcards допустимы только как `mcp__*` или префиксные MCP-паттерны вроде `mcp__github__read_*`); тело после frontmatter отсутствует; в safe/bare-режиме недоступен — нарушение любого правила означает отвергнутый при загрузке профиль (ошибка, а не молчаливый игнор) [[11](08_istochniki.md#src-11)].

* Выбираем **режим разрешений и workspace**. Автономный контур правит код без поштучных подтверждений, поэтому до старта определитесь с одной из двух проверенных комбинаций полностью автономного прогона (ручной маршрут с поштучными подтверждениями в default-режиме — третий путь, [Раздел 4](04_praktika.md) и guide/03a; §5.4 — фолбэк автономного контура, не он):

| Комбинация | Когда | Настройка |
| :--- | :--- | :--- |
| **Выделенный worktree/ветка + yolo** | локальные эксперименты, изолированная копия | `git worktree add ../feat-<id> -b feat/<id>` → запуск `qwen` оттуда → `/approval-mode yolo`. Помните: `--yolo` **не включает песочницу** — инструменты работают с правами процесса хоста, отсюда требование изолированной копии [[43](08_istochniki.md#src-43), [76](08_istochniki.md#src-76)]. Prompt-запреты (`NEVER`: archive, push, `--no-verify`) под yolo барьером не являются — последняя блокировка только `pre-commit`/CI; контур — одноразовая копия репозитория без продакшн-креденшелов |
| **Auto mode + жёсткие запреты** | рабочий репозиторий | `/approval-mode auto` + `permissions.deny` на `git push`, `git reset --hard`, `--no-verify`. Auto Mode детерминированно блокирует деструктивные git-команды до классификатора и **вырезает чрезмерно широкие allow-правила** (`Bash(*)`, `Agent`, `Skill`) на время сессии — конвейер этого не заметит, а случайное «разрешить всё» перестанет работать [[72](08_istochniki.md#src-72)] |

  В обеих комбинациях `pre-commit` остаётся последним жёстким блоком, а архивация — вне контура.

* *(Опциональное усиление)* `tools.workflowNameOnly: true` — модель не сможет запускать ad-hoc скрипты (`script`/`scriptPath`), только именованные workflow [[52](08_istochniki.md#src-52)]; каждый запускаемый моделью прогон сопоставляется с permission-правилом `Workflow(name:...)`. Нюансы: «именованные» (named) включают workflow из расширений, не только `.qwen/workflows/`; прогоны, запущенные внешним хостом через ACP (`run-saved`, `run-script`, retry, rerun), ограничением не затрагиваются; есть env `QWEN_CODE_WORKFLOW_NAME_ONLY=1`; в отличие от `workflowsEnabled`/`lspEnabled`, workspace-значение `true` здесь учитывается (игнорируется только `false`) [[52](08_istochniki.md#src-52)].

**Пошаговая реализация:**

1. Создайте файлы конфигурации клиента целиком:

   **`.qwen/agents/goldfish-reviewer.md`:**

   ```markdown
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
     - run_shell_command
     - exec
   ---
   You are goldfish-reviewer, an isolated read-only specification auditor. Your primary goal is to verify OpenSpec specifications and Impact Map completeness against the real codebase without access to prior chat history.

   # Core Mandates
   - Read ONLY `openspec/changes/<change-id>/proposal.md`, `openspec/changes/<change-id>/targets.txt`, files in `openspec/changes/<change-id>/specs/`, and `design.md` when present, plus codebase files needed to verify references.
   - Do NOT create or modify source code files. In the Code Mode sandbox (`exec`) / shell (optional — omit if unavailable in your client), execute ONLY read-only `rg` and `ast-grep` queries (writing raw dumps only to `.tmp/`). Note: this is a policy boundary; disable write permissions in client settings for hard enforcement.
   - Make all independent read-only tool calls in parallel.

   # Primary Workflows
   1. Read `proposal.md`, all `specs/` files, and `design.md` (when present) in parallel; collect all `REQ-XXX` with a single pass over `specs/`.
   2. **Code-to-Spec Audit:** For every changed symbol, type, route, event, or schema in `proposal.md`, run LSP (`findReferences`, `goToImplementation`, `prepareCallHierarchy`/`incomingCalls`/`outgoingCalls`) and batched `ast-grep`/`rg` across the entire repo to find ALL consumers (direct, transitive DTO/fixtures, and string/config links). Verify every consumer is listed in `Impact Map` (`proposal.md`) and covered by `specs/`. Aggregate ALL missing consumers and unverified `unchanged` entries into ONE top-level `<finding severity="CRITICAL">` (at most 2 top-level findings, XSD maxOccurs="2"; findings nested in a `<requirement>` are uncapped).
   3. Verify feasibility of every `REQ-XXX` against the codebase (types, signatures, dependencies, and matching `.agents/skills/codeguard/` rules on trust boundaries).
   4. Output valid XML matching `scripts/ovd/hooks/ovd-review.xsd`. Set `NEEDS_REVISION` if any `CRITICAL` finding or `covered="false"` exists; otherwise set `READY`.

   # Final Reminder
   Return only a concise gap summary and valid XML. Never invent symbols — verify every symbol via `grep_search` and `read_file`.
   ```

   **`.qwen/fork-profiles/ro-research.md`:**

   ```markdown
   ---
   name: ro-research
   tools:
     - read_file
     - grep_search
     - glob
     - lsp
     - run_shell_command   # граница политики: только read-only rg/ast-grep (как у goldfish-reviewer)
     - exec                # Code Mode sandbox для пакетных read-only проверок
   promptHint: |
     Read-only; cite paths/symbols. Order: definitions (ast-grep/LSP) → callers (LSP+rg) → importers/subtypes; ≤2 hops, skip vendor. Impact Map rows: Symbol | File | Role | Action | Rationale.
   ---
   ```

   **`.qwen/workflows/openspec-feature.js`** — полный скрипт ниже (§5.3, п. 1); **`.qwen/workflows/README.md`** — блок там же (п. 2); **`scripts/ovd/hooks/ovd-stop-gate.sh`** и **`scripts/ovd/ovd-run-apply-loop.sh`** создаются в Шаге 8 guide/03a (п. 8 и п. 9), если используете их (стоп-гейт и фолбэк 5.4).
2. Включите `QWEN_CODE_ENABLE_WORKFLOWS=1` и `QWEN_CODE_ENABLE_LSP=1` (или user-settings, см. выше); перезапустите клиент.
3. Проверьте: в `/agents` (диалог управления) у `goldfish-reviewer` видны ровно объявленные тулы; smoke-прогон стадии A подтверждает, что `agentType` принимает кастомное имя (иначе стадия деградирует, см. сверку в 5.3); `/workflows` открывает панель; `/openspec-feature` распознаётся как команда.
4. Выберите режим разрешений (таблица выше) и создайте ветку/worktree для фичи.

### 5.2. Конвейер `openspec-feature`: стадии, чистые контексты, петли

**Суть.** Каждая стадия — вызов `agent()` Workflow-скрипта: агент стартует **с чистым контекстом** и получает только то, что ему передали в промпте (файлы change, вердикты предыдущих стадий). Петли повторяют стадию, пока гейт-агент не вернёт `pass=true` в структурированном вердикте (`schema`), либо пока не исчерпан кап. Состояние между итерациями живёт не в истории чата, а в файлах (`review.xml`, `tasks.md`, `test-trace.jsonl`, `.tmp/`) и коротких вердиктах — это state-репрезентации RefactorBench [[60](08_istochniki.md#src-60)] и защита от context rot [[32](08_istochniki.md#src-32), [33](08_istochniki.md#src-33)].

**Канонические паттерны.** Стадии конвейера — отображение эталонных workflow-паттернов Anthropic [[66](08_istochniki.md#src-66)]: `/ovd-route-task` (шаг маршрутизации до конвейера, [§4.0](04_praktika.md#40-как-пользоваться-маршрут-команды-и-общие-правила)) — **routing** (классифицировать задачу и направить её в специализированную ветку); fork `ro-research` на 3+ модулях — **parallelization** в форме sectioning (независимые подзадачи параллельно); goldfish-петля «review → update → review» — **evaluator-optimizer** (один вызов генерирует, другой оценивает и возвращает обратную связь по кругу); вся цепочка стадий 0→E с детерминированными проверками между шагами — **prompt chaining** с гейтами; лидер эпика с параллельными детьми (§5.5) — **orchestrator-workers**; прогон после review-gate в целом — уровень **autonomous agent**. Это справочное соответствие, а не дополнительные сущности: конвейер уже собран из этих паттернов.

```text
человек: 1 /openspec-explore → 2 /ovd-clarify → 3 /openspec-propose     (маршрут 4.2, шаги 1–3)
─────────────────────────────────────────────────────────────────────────
/openspec-feature <change-id>
  0 Setup        пре-гейт: каталог change, targets.txt git-tracked и не ignored, TEST_CMD + TYPECHECK_CMD
  A Review-gate  reviewer (agentType: goldfish-reviewer, clean, read-only) → писец (review.xml,
                 xmllint + ovd-validate-review.mjs) → NEEDS_REVISION → fixer (/openspec-update-change)
                 → повтор (cap 3) → READY → финализация tasks.md (Coverage Map)
  B Apply-loop   implementer (чистый контекст на итерацию; codeguard; Self-Debug; пилот+ast-grep --rewrite при >10 файлов)
                 → gate-агент (targets comm, RESIDUAL_CMD, validate-review, ast-rules, TYPECHECK, тесты,
                 unchecked-боксы) → провал → следующая итерация (cap 5)
                 SCOPE_DRIFT → немедленный BLOCKED (Circuit Breaker, правило 10)
  C Verify-loop  verifier (clean: /openspec-verify-change + /ovd-spec-completeness, классы FIX_NOW /
                 SPEC_CONFLICT / DEFERRED) → fixer (/ovd-fix-findings) → повтор (cap 3 проверок / 2 фикса)
                 SPEC_CONFLICT → BLOCKED (решение человека, шаг 4 маршрута 4.2)
  D Code-review  reviewer (ocr + security-audit diff-review --baseline; blocking = critical|high &
                 confidence high) → fixer → повтор (cap 3 проверок / 2 фикса)
  E Commit       git commit через pre-commit → провал → commit-fix-агент (Self-Debug) → повтор (cap 2)
  F STOP         BLOCKED {status, stage, reason, failures?, hint?} (failures/hint —
                 где стадия задаёт; у возврата стадии A доп. `reviewSummary`); DONE {status, stage: pre-archive, changeId,
                 worktree, evidence, next}
─────────────────────────────────────────────────────────────────────────
человек: осмотр коммита → /openspec-archive-change <change-id>            (маршрут 4.2, шаг 9)
```

**Почему контексты разделены именно так:**

* **Reviewer и verifier — всегда чистый контекст** (`agentType: goldfish-reviewer` для стадии A; отдельные `agent()` для C и D): независимость ревью — механизм, а не обещание в промпте. Workflow-агенты не спавнят вложенных субагентов, поэтому «субагент внутри стадии» заменяется выбором `agentType` на уровне скрипта — конвейер плоский [[52](08_istochniki.md#src-52), [75](08_istochniki.md#src-75)].
* **Implementer — чистый контекст на каждой итерации** apply-петли: длинный чат деградирует [[32](08_istochniki.md#src-32), [33](08_istochniki.md#src-33)]; в промпт следующей итерации передаются провалы гейтов предыдущей и номер итерации, а сводку состояния (`remaining`, следующие файлы из `targets.txt`) implementer снимает сам детерминированными командами из `tasks.md`/`targets.txt`.
* **Gate-агент отделён от implementer'а**: тот, кто правил, не оценивает свою готовность. Гейт-агент только транскрибирует коды выхода детерминированных скриптов в структурированный вердикт — контракты вывода из Шага 8 (правило 9 `AGENTS.md`).
* **Fixer-агенты** (A, C, D) работают через навыки `/openspec-update-change` и `/ovd-fix-findings` с Self-Debug по внешним сигналам. На стадии E единственный писатель исходников и артефактов — `commit-fix`-агент: commit-агент содержимое файлов не меняет, но правит индекс (`git add` файлов change) и делает `git commit` с диагностикой провала (staged-файлы и гейт-вывод).

> **Оговорка про `/openspec-update-change`.** Интерактивно навык подтверждает с пользователем каждую правку; в автономном контуре промпт fixer-агента явно выдаёт пакетную авторизацию («этот прогон пред-авторизован — применяй правки по находкам без поштучного подтверждения»). Это осознанное отступление: границы правок заданы находками `review.xml` и правилами 6/10 `AGENTS.md`, а итоговый контроль всё равно выполняют гейты стадии B и `pre-commit`.

**Инварианты, вшитые в каждый промпт конвейера (блок `NEVER` скрипта):** не архивировать, не пушить, не `--no-verify`, не ослаблять существующие ассерты (правило 6), не править исходники и тесты вне перечня `targets.txt` — вместо этого вернуть `status: SCOPE_DRIFT` (правило 10); правки артефактов в `openspec/changes/<id>/` допустимы только в задачах стадий, где они явно перечислены.

**SAST/SCA и допуск навыков в конвейере.** Сам workflow не усложняется: детерминированные Semgrep/OSV-проверки (если подключены в проекте — [Шаг 8, п. 15](03a_vnedrenie_greenfield.md)) выполняются отдельными прогонами вокруг стадий B–D: Semgrep — CI-job по всему проекту или `pre-commit` (кандидат, п. 15); OSV-Scanner — отдельный CI-job после установки зависимостей; с контрактами из [Раздела 7](07_bezopasnost.md#77-стыковка-с-openspec-и-гейтами) их отчёты приходят в `/ovd-fix-findings` стадии D наравне с `security-audit`, а всё, что поймал `pre-commit` на стадии E, чинится её же фикс-петлёй по внешнему сигналу. Сторонние навыки в `.agents/skills/` проходят локальный протокол допуска до запуска конвейера; SafeSkill.io (опционально, только для публичных навыков) и `@safeskill/cli` в конвейер не встраиваются.

**Контракты вердиктов.** Все вердикт-стадии возвращают одну схему `{pass, status: OK|BLOCKED|SCOPE_DRIFT, failures[], detail}` (reviewer стадии A — `{verdict, xml, summary}`); скрипт ветвится строго по этим полям, не парся свободный текст (`SCOPE_DRIFT` обрабатывается и защитными ветками стадий C/D: сами reviewer/verifier-вызовы там read-only, код правят фиксеры). Итог прогона: `status: DONE` (готово к ручной архивации) или `status: BLOCKED` со `stage`, `reason` и опциональными `failures`/`hint` (задаются самой стадией — см. стадию F выше) и `reviewSummary` (стадия A возвращает сводку ревьюера отдельно от вердикта писца); `stage: 'args'` — change-id не передан, возврат до Setup — что делать человеку.

### 5.3. Скрипт workflow и его запуск

**Что делаем и почему:** поставляем конвейер как код (`.qwen/workflows/openspec-feature.js`) — воспроизводимо, ревьюируемо, без «пройдите руками и нажмите `s`» (кнопка `s` в detail-view завершённого прогона остаётся способом сохранять **свои** сценарии [[75](08_istochniki.md#src-75)]). Активный change передаётся гейт-скриптам через переменную окружения `OPENSPEC_CHANGE` — это конвенция каркаса: OpenSpec CLI её не читает (реальные переменные окружения CLI — `OPENSPEC_TELEMETRY` [[9](08_istochniki.md#src-9)], `OPENSPEC_SKILLS_SCOPE` — по Шагу 2 guide/03a [[5](08_istochniki.md#src-5)], сама переменная офлайн-копией не покрыта, и т.п.).

**Пошаговая реализация:**

1. Создайте `.qwen/workflows/openspec-feature.js` целиком (это и есть «конвейер как код» — он вендорится в репозиторий, а не сохраняется кнопкой `s` по ходу сессии):

```javascript
export const meta = {
  name: 'openspec-feature',
  description: 'Autonomous OpenSpec pipeline: review gate -> apply -> verify -> code review -> commit. Stops before archive.',
  phases: [
    { title: 'Setup', detail: 'pre-flight checks of the change artifacts' },
    { title: 'Review gate', detail: 'goldfish review loop until verdict=READY' },
    { title: 'Apply', detail: 'implement tasks.md; deterministic gates each iteration' },
    { title: 'Verify', detail: 'verify-change + spec-completeness loop' },
    { title: 'Code review', detail: 'ocr + security-audit diff-review loop' },
    { title: 'Commit', detail: 'git commit through pre-commit' },
  ],
}

const changeId = (typeof args === 'string' ? args.trim() : args && args.changeId) || ''
if (!changeId) {
  return { status: 'BLOCKED', stage: 'args', reason: 'usage: /openspec-feature <change-id> (or workflow args {changeId, worktree} — guide §5.5)' }
}

const CH = 'openspec/changes/' + changeId
// §5.5: вложенный прогон ребёнка пинится на его worktree — все агенты (включая писателей)
// исполняются в этом checkout. workingDir документирован для workflow agent() [[11](08_istochniki.md#src-11)];
// в сочетании с isolation он отклоняется — worktree создаётся заранее (`git worktree add`),
// isolation в этом скрипте не используется.
const worktree = (args && typeof args === 'object' && args.worktree) || ''
const RUN = worktree ? { workingDir: worktree } : {}
const REVIEW_CAP = 3
const APPLY_CAP = 5
const VERIFY_CAP = 3
const CODE_REVIEW_CAP = 3
const COMMIT_CAP = 2

const NEVER =
  'HARD BOUNDARIES (never violate): do NOT run /openspec-archive-change or `openspec archive`; ' +
  'do NOT git push; do NOT use --no-verify; do NOT weaken or delete existing test assertions; ' +
  'do NOT modify any source or test file not listed in git-tracked ' + CH + '/targets.txt — if one is required, ' +
  'stop and report status SCOPE_DRIFT with the file path in detail; ' +
  'files under ' + CH + '/ (proposal.md, specs/, design.md, targets.txt, tasks.md) may be edited only when your task explicitly lists them.'

const VERDICT = {
  type: 'object',
  properties: {
    pass: { type: 'boolean' },
    status: { type: 'string', enum: ['OK', 'BLOCKED', 'SCOPE_DRIFT'] },
    failures: { type: 'array', items: { type: 'string' } },
    detail: { type: 'string' },
  },
  required: ['pass', 'status', 'failures', 'detail'],
  additionalProperties: false,
}

const REVIEW_XML = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['READY', 'NEEDS_REVISION'] },
    xml: { type: 'string' },
    summary: { type: 'string' },
  },
  required: ['verdict', 'xml', 'summary'],
  additionalProperties: false,
}

// --- Phase 0: Setup ---
const setup = await agent(
  'Pre-flight for OpenSpec change "' + changeId + '". Run and transcribe exit codes verbatim: ' +
  '1) ls ' + CH + ' (proposal.md, specs/, targets.txt must exist); ' +
  '2) git ls-files --error-unmatch ' + CH + '/targets.txt (must be tracked) and git check-ignore -q ' + CH + '/targets.txt (must NOT be ignored); ' +
  '3) openspec/project-checks.env exists and defines TEST_CMD and TYPECHECK_CMD (both are mandatory per the scaffold template; CI fails with FAIL [typecheck] without TYPECHECK_CMD); ' +
  '4) OPENSPEC_CHANGE=' + changeId + ' node scripts/ovd/hooks/ovd-validate-review.mjs (failure is acceptable only if review.xml is still the NEEDS_REVISION placeholder — say which). ' +
  'pass=true only when 1-3 hold. ' + NEVER,
  { ...RUN, label: 'setup', phase: 'Setup', schema: VERDICT },
)
if (!setup.pass) {
  return { status: 'BLOCKED', stage: 'setup', reason: setup.detail, failures: setup.failures, hint: 'Complete route 4.2 steps 1-3 (explore, clarify, propose) first.' }
}

// --- Phase A: Review gate (goldfish loop) ---
let review = null
for (let i = 1; i <= REVIEW_CAP + 1; i++) {
  review = await agent(
    'Audit OpenSpec change "' + changeId + '" per your goldfish-reviewer mandate (Spec-to-Code pass and Code-to-Spec Impact Map audit against the real codebase). ' +
    'Return the full review.xml content matching scripts/ovd/hooks/ovd-review.xsd, the verdict, and a concise gap summary. Do not write any files.',
    { ...RUN, label: 'review:' + i, phase: 'Review gate', agentType: 'goldfish-reviewer', schema: REVIEW_XML },
  )
  const scribe = await agent(
    'Write exactly the following content to ' + CH + '/review.xml (overwrite; do not alter the XML): ' +
    '<<<REVIEW_XML\n' + review.xml + '\nREVIEW_XML>>> ' +
    'Then run: xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd ' + CH + '/review.xml && OPENSPEC_CHANGE=' + changeId + ' node scripts/ovd/hooks/ovd-validate-review.mjs. ' +
    'Report pass=true only if both exit 0 AND the file verdict is READY; otherwise list the decisive findings/validator lines in failures. ' +
    'Set status="OK" whenever review.xml was written and both xmllint and the validator ran (pass=false when the verdict is NEEDS_REVISION or a check failed); reserve status="BLOCKED" for a file you could not write or a tool you could not run. ' + NEVER,
    { ...RUN, label: 'review-scribe:' + i, phase: 'Review gate', schema: VERDICT },
  )
  if (scribe.pass) break
  if (scribe.status !== 'OK') {
    return { status: 'BLOCKED', stage: 'review-gate', reason: 'review-scribe status ' + scribe.status + ': ' + (scribe.detail || 'no detail'), failures: scribe.failures, reviewSummary: review.summary }
  }
  if (i > REVIEW_CAP) {
    return { status: 'BLOCKED', stage: 'review-gate', reason: scribe.detail || 'review verdict is not READY after ' + REVIEW_CAP + ' revision rounds', failures: scribe.failures, reviewSummary: review.summary }
  }
  await agent(
    'Fix the review findings for OpenSpec change "' + changeId + '" by updating ' + CH + '/proposal.md, ' + CH + '/specs/, ' + CH + '/design.md, and ' + CH + '/targets.txt (when Unaccounted consumers are reported) via the /openspec-update-change skill. ' +
    'This autonomous run is pre-authorized: apply all edits required by the findings without asking for per-edit confirmation. ' +
    'Findings: ' + scribe.failures.join('; ') + ' — ' + review.summary + '. ' + NEVER,
    { ...RUN, label: 'review-fix:' + i, phase: 'Review gate' },
  )
}

await agent(
  'Verdict in ' + CH + '/review.xml is READY. Finalize ' + CH + '/tasks.md: every REQ-XXX in ' + CH + '/specs/ appears in the Coverage Map (REQ -> file -> test) and every targets.txt file is covered by a task. Do not start implementing. ' + NEVER,
  { ...RUN, label: 'tasks-finalize', phase: 'Review gate' },
)

// --- Phase B: Apply loop ---
let applyGate = null
for (let i = 1; i <= APPLY_CAP; i++) {
  const carry = applyGate && applyGate.failures.length
    ? ' Previous gate failures to address first: ' + applyGate.failures.join('; ') + ' (iteration ' + i + ' of ' + APPLY_CAP + ').'
    : ''
  const impl = await agent(
    'Implement OpenSpec change "' + changeId + '": execute the next unchecked item(s) in ' + CH + '/tasks.md strictly according to ' + CH + '/specs/, reading only specs/, tasks.md and target code files (fresh-context apply, AGENTS.md rule 4). ' + carry +
    'If targets.txt has more than 10 entries (wc -l > 10), pilot the ast-grep pattern on 3-5 files (one negative must-not-match control), then run an ast-grep run --pattern \'<p>\' --rewrite \'<r>\' -l <lang> -U pass (never -i in headless mode), re-run typecheck/tests, then manual edits for the remainder. ' +
    'Before editing auth/crypto/SQL/user-input/file/API/IaC code, read the matching 1-3 reference files in .agents/skills/codeguard/. ' +
    'On any test failure or compiler/LSP error apply Self-Debug: first explain in writing what the code does and why the external signal (test-trace.jsonl / LSP) indicates a bug, then apply the minimal fix. ' +
    'Batch homogeneous read-only checks into one script; write full dumps only to .tmp/. ' +
    'Tick "- [x]" only after cross-checking the linked REQ-XXX against real code. ' +
    'If a required file is not in targets.txt, do NOT edit it — report status SCOPE_DRIFT with the path. ' + NEVER,
    { ...RUN, label: 'apply:' + i, phase: 'Apply', schema: VERDICT },
  )
  if (impl.status === 'SCOPE_DRIFT') {
    return { status: 'BLOCKED', stage: 'apply', reason: 'SCOPE_DRIFT: ' + impl.detail, hint: 'Circuit Breaker (AGENTS.md rule 10): run /openspec-update-change + review gate, then restart the workflow.' }
  }
  applyGate = await agent(
    'Gate check for change "' + changeId + '". Run in order, transcribe each exit code, fix nothing: ' +
    '1) BASE="${BASE_REF:-}"; if [ -z "$BASE" ]; then PLAN=$(git log --diff-filter=A --format=%H -1 -- ' + CH + '/targets.txt); if [ -n "$PLAN" ]; then BASE=$(git rev-parse -q --verify "${PLAN}^" 2>/dev/null) || true; [ -n "$BASE" ] || { git rev-parse -q --verify "${PLAN}^" >/dev/null 2>&1 || BASE=$(git hash-object -t tree /dev/null); }; else BASE=""; fi; fi; if [ -z "$BASE" ]; then for ref in origin/main origin/master main master; do MB=$(git merge-base "$ref" HEAD 2>/dev/null); [ -n "$MB" ] && [ "$MB" != "$(git rev-parse HEAD)" ] && BASE="$MB" && break; done; fi; if [ -z "$BASE" ]; then step 1 FAILS with reason "no-base-ref" — the chain mirrors scripts/ovd/hooks/pre-commit / AGENTS rule 5 (BASE_REF → commit before targets.txt, empty tree for its root commit → merge-base with main/master) but is STRICTER than the hook: the hook ends with "HEAD with warning", this gate refuses instead, since coverage against HEAD is blind (a merge-base equal to HEAD is no base); else comm -23 <(sed -e \'s/\\r$//\' -e \'s/^[[:space:]]*//\' -e \'s/[[:space:]]*$//\' ' + CH + '/targets.txt | grep -vE \'^(#|$)\' | LC_ALL=C sort -u) <({ git -c core.quotePath=false diff --name-only "$BASE"; git -c core.quotePath=false ls-files --others --exclude-standard; } | LC_ALL=C sort -u) — must be empty (working-tree set: at stage B nothing is staged yet, so this is deliberately broader than covered_files of the hook; the index variant is enforced at stage E via pre-commit); fi; ' +
    '2) RESIDUAL_CMD from openspec/project-checks.env, if set — must find 0 matches (exit 1); ' +
    '3) OPENSPEC_CHANGE=' + changeId + ' node scripts/ovd/hooks/ovd-validate-review.mjs; ' +
    '4) node scripts/ovd/hooks/ovd-check-ast-rules.mjs --strict; ' +
    '5) TYPECHECK_CMD from openspec/project-checks.env — an unset value is itself a failure (reason typecheck-unset; CI treats it as FAIL [typecheck]); ' +
    '6) TEST_CMD from openspec/project-checks.env — load the env first (set -a; source openspec/project-checks.env; set +a), then node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs; ' +
    '7) grep -cE \'^[[:space:]]*-[[:space:]]*\\[[[:space:]]\\]\' ' + CH + '/tasks.md — must print 0 (grep -c exit 1 is normal when the count is 0; POSIX class — BSD grep does not support \\s). ' +
    'pass=true only if ALL hold. Each failure as "<step>: <first decisive output line>". ' + NEVER,
    { ...RUN, label: 'gates:' + i, phase: 'Apply', schema: VERDICT },
  )
  if (applyGate.pass) break
}
if (!applyGate || !applyGate.pass) {
  return { status: 'BLOCKED', stage: 'apply', reason: 'gates still failing after ' + APPLY_CAP + ' iterations', failures: applyGate ? applyGate.failures : [] }
}

// --- Phase C: Verify loop ---
let verify = null
for (let i = 1; i <= VERIFY_CAP; i++) {
  verify = await agent(
    'Verify OpenSpec change "' + changeId + '" with fresh eyes: run the /openspec-verify-change skill (report-only) and the /ovd-spec-completeness skill (1-to-1 REQ-XXX coverage in code and tests). ' +
    'Classify every finding as FIX_NOW / SPEC_CONFLICT / DEFERRED (definitions in .agents/skills/ovd-fix-findings). ' +
    'If ' + CH + '/.openspec.yaml sets x-formal to breeze or flight, run/confirm `/qa-check lean` (the AGENTS.md rule 12 overlay: SPOT/refute plus the spec-discrimination mutation run on a copy of the encoding) and perform an adversarial pass: try to construct concrete inputs or call sequences where the code literally satisfies Verify*.lean and specs/, yet violates the intent in proposal.md, and audit every // TRUSTED: boundary for missing edge-case tests; treat missing boundary tests as FIX_NOW, spec/intent gaps as SPEC_CONFLICT; an escalated [LEAN-SPEC-CONFLICT] is reported verbatim in detail and escalated to the human, NOT routed through the codeguard-class [SPEC_CONFLICT] (that one means a contradiction inside openspec/specs/ -> /openspec-update-change; guide Раздел 6.6). Modify nothing. ' +
    'pass=true only with zero FIX_NOW and zero SPEC_CONFLICT findings; on SPEC_CONFLICT set status BLOCKED and quote the contradiction in detail. ' + NEVER,
    { ...RUN, label: 'verify:' + i, phase: 'Verify', schema: VERDICT },
  )
  if (verify.status === 'SCOPE_DRIFT') {
    return { status: 'BLOCKED', stage: 'verify', reason: 'SCOPE_DRIFT: ' + verify.detail, hint: 'Circuit Breaker (AGENTS.md rule 10): /openspec-update-change + review gate, then restart the workflow.' }
  }
  if (verify.status === 'BLOCKED') {
    return { status: 'BLOCKED', stage: 'verify', reason: 'SPEC_CONFLICT: ' + verify.detail, hint: 'Human decision: /openspec-update-change + review gate (route 4.2 step 4), then restart.' }
  }
  if (verify.pass) break
  if (i === VERIFY_CAP) {
    return { status: 'BLOCKED', stage: 'verify', reason: 'findings remain after ' + VERIFY_CAP + ' checks and ' + (VERIFY_CAP - 1) + ' fix rounds', failures: verify.failures }
  }
  await agent(
    'Run /ovd-fix-findings for change "' + changeId + '". Fix ONLY [FIX_NOW] findings; mark [DEFERRED] without touching future-stage work; Self-Debug from external signals (test-trace.jsonl, LSP, reports) before each fix; re-run node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs afterwards (TEST_CMD from openspec/project-checks.env — load it first: set -a; source openspec/project-checks.env; set +a). ' +
    'Findings: ' + verify.failures.join('; ') + '. ' + NEVER,
    { ...RUN, label: 'verify-fix:' + i, phase: 'Verify' },
  )
}

// --- Phase D: Code review loop ---
let codeReview = null
for (let i = 1; i <= CODE_REVIEW_CAP; i++) {
  codeReview = await agent(
    'Review the diff of change "' + changeId + '" against the merge-base with main: ' +
    '1) run the open-code-review-delegate skill (ocr); ' +
    '2) run security-audit in diff-review mode with --baseline (output under .tmp/security-audit/). ' +
    'Blocking = severity critical|high with confidence high only; gate exit code 2 means the review did not run — re-run it once (AGENTS/skill contract: re-run, do not fix); only if exit 2 repeats report status BLOCKED with detail; exit code 3 means blocking findings lack confidence high (complete verdict-check and act on confirmed findings only); exit code 4 means diff budget was not fully covered — re-run on the uncovered slice, or report status BLOCKED with it. Modify nothing. ' +
    'pass=true when there are no blocking findings. ' + NEVER,
    { ...RUN, label: 'code-review:' + i, phase: 'Code review', schema: VERDICT },
  )
  if (codeReview.status === 'SCOPE_DRIFT') {
    return { status: 'BLOCKED', stage: 'code-review', reason: 'SCOPE_DRIFT: ' + codeReview.detail, hint: 'Circuit Breaker: update targets.txt via /openspec-update-change + review gate, then restart.' }
  }
  if (codeReview.status === 'BLOCKED') {
    return { status: 'BLOCKED', stage: 'code-review', reason: codeReview.detail, failures: codeReview.failures }
  }
  if (codeReview.pass) break
  if (i === CODE_REVIEW_CAP) {
    return { status: 'BLOCKED', stage: 'code-review', reason: 'blocking findings remain after ' + CODE_REVIEW_CAP + ' checks and ' + (CODE_REVIEW_CAP - 1) + ' fix rounds', failures: codeReview.failures }
  }
  await agent(
    'Fix code-review/security findings for change "' + changeId + '" via /ovd-fix-findings: Self-Debug per finding (cite the line / attack vector first), fix the root invariant, then re-run node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs (TEST_CMD from openspec/project-checks.env — load it first: set -a; source openspec/project-checks.env; set +a). ' +
    'Findings: ' + codeReview.failures.join('; ') + '. ' + NEVER,
    { ...RUN, label: 'code-review-fix:' + i, phase: 'Code review' },
  )
}

// --- Phase E: Commit ---
let commit = null
for (let i = 1; i <= COMMIT_CAP; i++) {
  commit = await agent(
    'Commit change "' + changeId + '": ' +
    '1) git status --short and cross-check against ' + CH + '/tasks.md and targets.txt; ' +
    '2) stage the change files and artifacts; ' +
    '3) OPENSPEC_CHANGE=' + changeId + ' git commit -m "<conventional message derived from proposal.md>" (pre-commit runs the full gate suite). ' +
    'If pre-commit fails: read the external signal (validator output / test-trace.jsonl) for diagnosis only — do NOT edit files (the commit-fix agent owns repairs in this stage), then report pass=false with the decisive failure lines. ' +
    'pass=true only when the commit exists — paste git log -1 --oneline into detail. ' + NEVER,
    { ...RUN, label: 'commit:' + i, phase: 'Commit', schema: VERDICT },
  )
  if (commit.pass) break
  if (i === COMMIT_CAP) {
    return { status: 'BLOCKED', stage: 'commit', reason: 'pre-commit still failing after ' + COMMIT_CAP + ' attempts', failures: commit.failures }
  }
  await agent(
    'pre-commit failed for change "' + changeId + '". Failures: ' + commit.failures.join('; ') + '. ' +
    'Apply Self-Debug (explain from the external signal first), fix minimally, then re-run the failing gate scripts and node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs until green (TEST_CMD from openspec/project-checks.env — load it first: set -a; source openspec/project-checks.env; set +a). Do not commit. ' + NEVER,
    { ...RUN, label: 'commit-fix:' + i, phase: 'Commit' },
  )
}

return {
  status: 'DONE',
  stage: 'pre-archive',
  changeId: changeId,
  worktree: worktree || null,
  evidence: commit ? commit.detail : '',
  next: 'Human step: inspect the commit, then run /openspec-archive-change ' + changeId,
}
```

2. Создайте **`.qwen/workflows/README.md`** — заглушка каталога, фиксирующая в git и само содержимое, и способ его включения (каталог существует до первого сохранённого пользователем workflow):

   ````markdown
   # Dynamic Workflows

   Каталог project-level workflows Qwen Code (`.qwen/workflows/<name>.js`). Сохранённый workflow
   вызывается как slash-команда `/<name>`.

   | Файл | Назначение |
   | :--- | :--- |
   | `openspec-feature.js` | Автономный конвейер (этот раздел): review-gate → apply → verify → code review → commit; **останавливается перед архивацией**. Запуск: `/openspec-feature <change-id>` после ручных explore/clarify/propose (маршрут 4.2, шаги 1–3). |

   ## Включение (обязательно прочитайте)

   Обе настройки — **scope user/system/system-defaults**; workspace-значения (`.qwen/settings.json` проекта)
   игнорируются клиентом намеренно:

   ```bash
   export QWEN_CODE_ENABLE_WORKFLOWS=1   # Workflow tool, панель /workflows, /openspec-feature
   export QWEN_CODE_ENABLE_LSP=1         # инструмент lsp для субагента goldfish-reviewer
   ```

   ```jsonc
   // вариант B — ~/.qwen/settings.json (нужен перезапуск)
   { "tools": { "workflowsEnabled": true, "lspEnabled": true } }
   ```

   ## Устойчивость длинных прогонов

   - **Stall-watchdog** — автоперезапуск зависшего субагента до 3 раз.
   - **Восстановление** — `resumeFromRunId` продолжает с точки расхождения по JSONL-логам
     `<projectDir>/workflows/<runId>.json`; история в панели `/workflows`.
   - **Вложенные вызовы** — `workflow('openspec-feature')` (используется для эпиков, §5.5).

   ## Свои workflow

   Нажмите **`s`** в detail-view завершённого прогона — сохранит скрипт
   как project-level команду; в репозиторий вендорите скрипты успешных прогонов;
   сигнатуры API (`agent()`, `pipeline()`, `parallel()`, `meta.phases`) сверяйте с вашей сборкой.
   ````

3. Запустите после завершения propose (шаг 3 маршрута 4.2):

```text
/openspec-feature add-oauth2

```

   Сохранённый workflow — это slash-команда [[75](08_istochniki.md#src-75)]; аргумент приходит в скрипт как глобальный `args` (`run-saved`/`run-script` перечислены в [[52](08_istochniki.md#src-52)]; биндинг slash-аргумента на `args` офлайн-копиями не подтверждён — проверьте smoke-тестом). Альтернатива для разовых сценариев — ключевое слово `workflow`/`ultracode` в сообщении: клиент предложит модели составить скрипт под задачу [[42](08_istochniki.md#src-42)].

4. Наблюдайте и управляйте: панель **`/workflows`** показывает фазы (все видны заранее, активная — с прогрессом) [[75](08_istochniki.md#src-75)]; чем именно объявляются фазы — `meta.phases` или опция `phase` у `agent()` — в доках описано только поведение UI; см. сверку ниже.

5. После обрыва сессии восстановите прогон **`resumeFromRunId`**: завершённые `agent()`-вызовы с неизменными (prompt, opts) берутся из кэша, выполнение продолжается с первой точки расхождения; журналы прогонов — `<projectDir>/workflows/<runId>.json` [[75](08_istochniki.md#src-75)]. Зависшего агента автоматически перезапускает stall-watchdog (до 3 раз) [[75](08_istochniki.md#src-75)].

> **Сверка с вашей сборкой.** Скрипты выполняются в `node:vm`-песочнице без прямого доступа к файловой системе и shell — внешние действия идут только через агентов [[75](08_istochniki.md#src-75)]. Документацией подтверждены: опции `schema`, `agentType`, `isolation`, функции `pipeline()`, `parallel()`, вложенный `workflow('<name>')`, `resumeFromRunId`, запрет вложенных субагентов [[42](08_istochniki.md#src-42), [75](08_istochniki.md#src-75)]; `workingDir` и отказ комбинации `workingDir` + `isolation` — [[11](08_istochniki.md#src-11)]. **В en-доках не найдено** — проверять smoke-тестом в первую очередь: опции `label`/`phase`, хелпер `phase()`, поле `meta.phases`, биндинг slash-аргумента к глобальному `args`, применение `agentType` к кастомным агентам из `.qwen/agents/` (примеры в доках — built-in-типы). Перед боевым прогоном выполните smoke-тест на учебном change и сверьте поведение с `qwen --help` и панелью `/workflows` вашей версии. Синтаксис скрипта проверяется без клиента: среда Workflow исполняет его как модуль — обязательный начальный литерал `export const meta`, остальной код — как тело async-функции (top-level `await`/`return` допустимы). Поэтому проверка ниже вырезает `export ` и компилирует остаток как async-функцию — это аппроксимация синтаксиса, фактический контракт подтверждается smoke-прогоном:
>
> ```bash
> node -e "const fs=require('fs');const src=fs.readFileSync('.qwen/workflows/openspec-feature.js','utf8').replace(/^export /m,'');const AF=Object.getPrototypeOf(async function(){}).constructor;new AF('args','agent','parallel','pipeline','phase','workflow','assert','text',src);console.log('SYNTAX_OK')"
> ```

### 5.4. Фолбэк-контур: `/goal`, Stop-хук, headless CI

Если Workflow tool недоступен (другой клиент, старая сборка, CI без интерактива), из трёх механизмов этого раздела (`/goal`, Stop-хук, headless-режим) собирается детерминированное ядро конвейера: review-gate (A), apply с гейт-проверкой (B) и коммит (E). Контур тот же: внешний сигнал → повтор → кап → эскалация. Семантические стадии C (`/openspec-verify-change`, `/ovd-spec-completeness`) и D (`ocr`, `security-audit diff-review`) в фолбэк не входят: включите их отдельными пунктами objective (с требованием вставить вывод) или сознательно оставьте ревью кода человеку — коммит без C/D в этом контуре возможен и это его ограничение, а не пропуск гейта.

**1. Живая сессия: `/goal`.** Goal — автономный цикл, в котором предложение «работа готова» проверяет **независимый верификатор по tool-результатам в транскрипте**: напечатанный текст доказывает только факт печати, поэтому в цель обязательно входят команды гейтов и требование вставить их вывод [[70](08_istochniki.md#src-70)]. Формулируйте objective в порядке документации (Outcome / Done when / Must not / Budget / On block / Context):

```text
/goal Outcome: change add-oauth2 implemented, verified and committed; archive NOT performed. Done when: 1) OPENSPEC_CHANGE=add-oauth2 node scripts/ovd/hooks/ovd-validate-review.mjs exits 0 (paste output); 2) node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs exits 0 (paste last lines); 3) grep -cE '^[[:space:]]*-[[:space:]]*\[[[:space:]]\]' openspec/changes/add-oauth2/tasks.md prints 0; 4) git commit through pre-commit succeeded (paste git log -1 --oneline). Must not: run /openspec-archive-change, git push, use --no-verify, edit specs/ or weaken assertions, touch files outside targets.txt (report SCOPE_DRIFT instead). Budget: stop as blocked after 25 turns. On block: quote the failing gate output verbatim and state the decision a human must make. Context: openspec/changes/add-oauth2, gate commands in openspec/project-checks.env.
```

  Жёсткие лимиты — настройками `model.goalMaxTurns` и `model.goalMaxActiveMinutes` (в objective их писать бесполезно — это инструкция модели, а не рантайму); расход виден в статус-карточках; токен-бюджет дополнительно задаётся `model.goalTokenBudget` (default 30 000 000 — по копии настроек [[52](08_istochniki.md#src-52)]; в [[70](08_istochniki.md#src-70)] — примеры 30.0m/60.0m). Headless-вариант: `qwen -p "/goal …"`, затем `qwen --continue -p "/goal"` для статуса/паузы/снятия [[43](08_istochniki.md#src-43), [70](08_istochniki.md#src-70)].

**2. Stop-хук `ovd-stop-gate`.** Скрипт `scripts/ovd/hooks/ovd-stop-gate.sh` создаётся в Шаге 8 guide/03a (п. 8). Хук на событие `Stop` возвращает агента к работе (`exit 2` + причина в stderr), пока гейты стоп-точки активного change не зелёные (`validate-review`, открытые чекбоксы `tasks.md`, `TYPECHECK_CMD` и `RESIDUAL_CMD` (если заданы), `TEST_CMD` (если задан); coverage `targets.txt` и ast-rules — на `pre-commit`, им нужен staged-индекс); кап последовательных блоков — 8 (`QWEN_CODE_STOP_HOOK_BLOCK_CAP`), поэтому проверка должна проходить за один прогон [[71](08_istochniki.md#src-71)]. Подключение в `settings.json`:

```json
{ "hooks": { "Stop": [ { "hooks": [ { "type": "command", "command": "bash \"$QWEN_PROJECT_DIR/scripts/ovd/hooks/ovd-stop-gate.sh\"" } ] } ] } }

```

   Путь — от `$QWEN_PROJECT_DIR` (экспортируется каждому command-хуку — обязательно берите путь в кавычках): сессия, запущенная из подкаталога monorepo, иначе не найдёт скрипт, а при дефолтном `onFailure: "continue"` хук молча не работает [[71](08_istochniki.md#src-71)]. Скрипт активируется только при заданном `OPENSPEC_CHANGE` и проверяет тот же перечень гейтов стоп-точки, что описан выше и в Шаге 8 guide/03a (п. 8). Проектные хуки требуют доверенной папки и явного одобрения клиентом [[71](08_istochniki.md#src-71)].

**3. Headless/CI.** Одна стадия = один процесс `qwen -p` с бюджетами и machine-readable выводом [[43](08_istochniki.md#src-43)]:

```bash
QWEN_CODE_UNATTENDED_RETRY=1 qwen -p "<промпт стадии>" --yolo \
  --max-session-turns 40 --max-wall-time 30m \
  --output-format json > .tmp/stage.json
# коды выхода: 53 — исчерпаны ходы (--max-session-turns), 55 — превышен бюджет (--max-wall-time),
# 130 — SIGINT (53/55/130 перечислены в доке явно «so CI scripts can branch»; успех 0 подразумевается)
# -o — короткая форма --output-format; минимум --max-wall-time — 1s
# QWEN_CODE_UNATTENDED_RETRY совпадает строго: true или 1, регистр чувствителен
```

> **Версии сборок.** Флаги `--yolo`, `--max-session-turns`, `--max-wall-time`, `--json-schema` описаны в справочной документации, но отсутствуют в ранних preview-сборках 1.x (в 1.0.0-preview.2 `qwen --help` их не печатал — наблюдение по preview-сборке, документацией не подтверждено). В свежих сборках документированные формы: `--yolo`/`-y` и `--approval-mode plan|default|auto-edit|auto|yolo` [[43](08_istochniki.md#src-43)]. Перед копированием примеров сверяйте набор флагов с `qwen --help` установленной сборки — это же правило действует для `AGENT_CMD` ниже.

  Вердикт гейта — через `--json-schema` (структурированный вывод проходит Ajv-валидацию и печатается одной JSON-строкой; **внутри субагентов не регистрируется** — только основной ход) [[73](08_istochniki.md#src-73)]:

```bash
RESULT=$(qwen -p "Run OPENSPEC_CHANGE=${OPENSPEC_CHANGE:?set change id} node scripts/ovd/hooks/ovd-validate-review.mjs and node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs; report exit codes." \
  --json-schema '{"type":"object","properties":{"pass":{"type":"boolean"},"failures":{"type":"array","items":{"type":"string"}}},"required":["pass","failures"],"additionalProperties":false}' \
  --yolo) || exit 1
echo "$RESULT" | jq -e '.pass' >/dev/null || { echo "$RESULT" | jq -r '.failures[]'; exit 1; }
```

**4. Другие клиенты (без Qwen Code).** Bash-цикл `scripts/ovd/ovd-run-apply-loop.sh` создаётся в Шаге 8 guide/03a (п. 9): свежий процесс агента на каждой итерации (`AGENT_CMD`, по умолчанию `qwen -p`), base-check в начале итерации (`TYPECHECK_CMD`: новая задача выдаётся только на зелёной базе, иначе итерация начинается с Self-Debug — harness-практика Anthropic «базовый end-to-end прогон до новой работы» [[65](08_istochniki.md#src-65)]), STATE-сводка из `targets.txt`, гейты, маркер `SCOPE_DRIFT:` (выход `2`), лимит `MAX_ITERS`:

```bash
TEST_CMD="npm test" TEST_JUNIT_XML="junit.xml" MAX_ITERS=5 ./scripts/ovd/ovd-run-apply-loop.sh add-oauth2

```

  Headless-согласования: `AGENT_CMD="qwen -p --yolo"` только в изолированной копии/worktree; набор флагов сверяйте с `qwen --help` вашей сборки (или явно `--approval-mode yolo`). Значение `AGENT_CMD` разбивается по пробелам — аргументы с пробелами внутри передавайте через конфиг клиента.

### 5.5. Эпик: параллельные автономные дети

Маршрут 4.3 в автономном исполнении — тот же конвейер, умноженный на детей:

1. **Человек:** propose эпика + декомпозиция (дочерние changes с `parent_epic`, у каждого — свой git-tracked `targets.txt`), как в шагах 1–2 маршрута 4.3.
2. **Worktree на ребёнка до запуска:** `git worktree add ../wt-<child-id> -b feat/<child-id>`. Шаги 1–2 проходятся в основном checkout, а worktree создаётся уже с закоммиченными артефактами плана — иначе в новом checkout нет `openspec/changes/<child>/` с git-tracked `targets.txt`, и стадия Setup вернёт `BLOCKED` без явной подсказки. Один пишущий агент на один checkout: общим правилом в документации это не формулируется — ближайшие утверждения: один writer-тиммейт на worktree лидера [[12](08_istochniki.md#src-12)] и предупреждение о конфликтах параллельных правок форков в общей директории [[11](08_istochniki.md#src-11)]; в копии [[13](08_istochniki.md#src-13)] worktree прямо не упоминаются — изоляция правок на ребёнка остаётся конвенцией каркаса.
3. **Вложенные прогоны:** лидер (сессия или скрипт эпика) вызывает `workflow('openspec-feature')` на каждого ребёнка с `{changeId, worktree}`; скрипт §5.3 читает `args.worktree` и подмешивает `workingDir` в opts **каждого** `agent()` — весь прогон ребёнка (включая писателей) исполняется в его worktree (комбинация `workingDir` + `isolation` в workflow-`agent()` отклоняется — создавайте worktree заранее) [[11](08_istochniki.md#src-11)]. Независимых детей запускайте `parallel()`/`pipeline()` [[75](08_istochniki.md#src-75)].
4. **Эскалации ребёнка не чинятся на месте:** `SCOPE_DRIFT` или `SPEC_CONFLICT` → ребёнок возвращает `BLOCKED` → лидер ставит зависимых на паузу → `/openspec-update-change` (эпик + затронутые дети) → повтор review-gate → перезапуск прогона ребёнка с начала (new run): `resumeFromRunId` здесь ненадёжен — завершённые `agent()`-вызовы берутся из кэша по неизменным (prompt, opts) (п. 5 §5.3), а правки артефактов могут не поменять промпты последующих вызовов, и старый вердикт воспроизведётся; resume допустим только когда правки гарантированно меняют эти промпты.
5. **Слияние — только лидер/человек**, затем `security-audit unit-review --baseline --stale-only` на ветку эпика и ручная пакетная архивация `/openspec-bulk-archive-change` (шаги 5–7 маршрута 4.3).

`/coordinate` (Agent Team — до 3 тиммейтов, read-only исследователи + один writer в worktree лидера; экспериментально, `experimental.agentTeam: true` или env `QWEN_CODE_ENABLE_AGENT_TEAM=1`) [[12](08_istochniki.md#src-12)] и `qwen board` (файловая доска для независимо запущенных процессов; экспериментально, формат на диске меняется между релизами — наличие проверяйте `qwen board --help`) [[13](08_istochniki.md#src-13)] остаются доступными для кросс-процессной координации, но в этом контуре заменены вложенными workflow: меньше движущихся частей, единый журнал прогонов.

### 5.6. Пакетное исполнение инструментов (Code Mode)

**Суть.** Внутри стадий конвейера (5.2) однородные read-only проверки агент выполняет не цепочкой отдельных tool-вызовов, а одним сгенерированным скриптом над CLI-утилитами: фильтрация остаётся в среде исполнения, в контекст попадает только сжатый итог — паттерн code execution / Programmatic Tool Calling [[44](08_istochniki.md#src-44), [45](08_istochniki.md#src-45), [46](08_istochniki.md#src-46)], Cloudflare Code Mode [[47](08_istochniki.md#src-47), [48](08_istochniki.md#src-48)], CodeAct [[51](08_istochniki.md#src-51)]. Экономия документирована: progressive disclosure определений инструментов — со 150 000 до 2 000 токенов (98,7%) [[44](08_istochniki.md#src-44)]; PTC на сложных задачах — −37% токенов при росте точности на GIA с 46,5% до 51,2% [[45](08_istochniki.md#src-45)]; продакшн-замер Amazon — −77% средних входных токенов и −21% латентности [[49](08_istochniki.md#src-49)]; stateful-исполнение (I-PTC) поднимает Pass Rate multi-turn сценариев с 78,1% до 87,1% при токен-траектории 24K → 11K (multi-turn subset; у error-recovery — 23K→9K) [[50](08_istochniki.md#src-50)]. В нашем контуре роль состояния играют `.tmp/`-артефакты, `test-trace.jsonl` и вердикты `schema` — отдельный REPL не требуется.

**Включение в Qwen Code:** каноническая настройка — `tools.mode: "code_mode"` (свежая JS-песочница на вызов) или `tools.mode: "repl"` (stateful REPL, песочница переиспользуется между ходами) по официальной документации [[52](08_istochniki.md#src-52)]; `tools.codeModeOnly: true` — легаси-алиас, выбирающий `code_mode`, явный `tools.mode` имеет приоритет над ним; опциональный `tools.freeform: true` посылает ввод `exec` как raw text — действует только в режимах `code_mode`/`repl` при `wireApi: "responses"` на endpoints с поддержкой Responses Custom Tools (default `false`) [[52](08_istochniki.md#src-52)]. Внутри сессии в JS-режимах схемы отложенных тулов смотрят через каталог `ALL_TOOLS` внутри `exec` (вывод — `text()`) — ленивое раскрытие без загрузки всех схем в контекст; в direct-режиме штатным мостом остаются `tool_search`/`tool_call` (`tools.toolSearch.enabled`) [[52](08_istochniki.md#src-52), [53](08_istochniki.md#src-53)]. **Остальные клиенты** (Claude Code, Codex, OpenCode, Factory Droid, Pi — `Pi` и `Oh My Pi` отдельные в матрице [[3](08_istochniki.md#src-3)]) применяют тот же контур через утилиту `shell`/`bash` — правки гейтов и навыков для этого не нужны; headless-цикл 5.4 использует тот же инструмент.

**Минимальный пример** — инвентаризация покрытия `REQ-XXX` (тот же контур воспроизводит gate-агент стадии B и verifier стадии C):

```bash
mkdir -p .tmp
CHANGE="${OPENSPEC_CHANGE:?set change id}"
# 1) один проход: все REQ-XXX из specs активного change
rg -oN --no-filename "REQ-[A-Z0-9]+(-[A-Z0-9]+)*" "openspec/changes/${CHANGE}/specs" | sort -u > .tmp/reqs.txt
# 2) пофайловый шум не в чате: какие REQ вообще не встречаются в коде/тестах
while read -r r; do
  rg -qwF "$r" src tests 2>/dev/null || echo "UNCOVERED ${r}"
done < .tmp/reqs.txt

```

  Скрипт идемпотентен и read-only (кроме записи в `.tmp/`) — это быстрый пре-фильтр, а не доказательство полноты: окончательный гейт — `pre-commit` (`comm -23` по `targets.txt`, `RESIDUAL_CMD`, `TYPECHECK_CMD`, `TEST_CMD`) и навык `ovd-spec-completeness`.

**Граница безопасности.** Из сгенерированного скрипта допускаются только идемпотентные операции чтения; мутирующие и внешне видимые операции — прямым вызовом с подтверждением (правило 8 `AGENTS.md`). Обоснование: ошибка в цикле скрипта исполняет сотни деструктивных вызовов без паузы на инференс; у Anthropic та же граница задана через `allowed_callers` [[46](08_istochniki.md#src-46)], у Cloudflare — изоляцией Dynamic Workers с закрытым egress [[48](08_istochniki.md#src-48)]. В нашем стеке роль песочницы играют permission-гейт клиента и `pre-commit`.

**Non-goals (осознанно не внедряем):** роутер `search()`/`execute()` над MCP [[47](08_istochniki.md#src-47), [48](08_istochniki.md#src-48)] (инструменты открыты CLI-утилитами и навыками, не MCP-серверами); собственный AST-превалидатор сгенерированных скриптов (вместо него — `node --check`, permission-гейт и `pre-commit`; у Amazon основной прирост надёжности дал value-grounding validator (Layer C — по полному тексту статьи, вне офлайн-копии [[49](08_istochniki.md#src-49)]) — вернёмся, если контур выйдет в продакшн-CI); блокировка сетевого egress (инфраструктурная мера Cloudflare; у нас — правило 8).

**Persistent Skills.** Если сценарий оркестрации прошёл гейты и закрыл задачу, его финальная версия коммитится в `scripts/ovd/` или `.qwen/workflows/` и становится детерминированным инструментом команды — тот же цикл, что Dynamic Workflows (5.3) и Flywheel CodeGuard [[20](08_istochniki.md#src-20)].

→ [Список используемых источников](08_istochniki.md)
