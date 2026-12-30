# 7. Автономная реализация фичи: оркестрация Qwen Code

← [Содержание](../README.md#содержание)

В этом разделе — один проверенный контур автономной работы: **человек выполняет шаги 1–3 маршрута 6.2** (`/openspec-explore`, `/ovd-clarify`, `/openspec-propose`), после чего одна команда **`/openspec-feature <change-id>`** (workflow Qwen Code — не навык OpenSpec, конвейер как код `.qwen/workflows/openspec-feature.js`, §7.2–7.3) передаёт работу автономному конвейеру: review-gate → apply → verify → ревью кода. Конвейер **останавливается перед коммитом и архивацией** и возвращает отчёт; `git commit` и `/openspec-archive-change` — шаги человека после осмотра диффа.

> **Когда контур оправдан.** Оркестрация ускоряет только задачи с готовыми `specs/` и жёсткими гейтами (Stop-хук и стадии конвейера). По данным *HarnessTax* [[69](08_istochniki.md#src-69)], избыточная обвязка и субагенты способны кратно увеличивать стоимость (в Codex на Terminal-Bench 2.0 — примерно втрое) без статистически заметного прироста успешности. В контролируемой абляции harness (176 конфигураций, 4 модели) польза context management падает с 35,7 до 2,7 п.п. при росте окна 32k→128k на SWE-Bench, planning поднимает точность слабым моделям и в основном экономит стоимость сильным, а структурированные инструменты выигрывают только у моделей со слабым `bash` — компоненты подбирают под модель, задачу и бюджет, а не включают по умолчанию [[68](08_istochniki.md#src-68)]. Поэтому маршрут 6.1 (1–2 файла) проходит вручную без конвейера, а автономный контур включается с маршрута 6.2 (3+ модуля) и выше.

> **Принцип петель.** Все петли конвейера повторяются только по **внешнему детерминированному сигналу** — кодам выхода гейтов, тестам, `verdict` в `review.xml`, — и никогда по самооценке агента: без внешнего сигнала модели не способны надёжно исправлять собственные выводы [[25](08_istochniki.md#src-25), [26](08_istochniki.md#src-26)], а Self-Debug по внешнему сигналу измеримо улучшает починку [[24](08_istochniki.md#src-24)]. У каждой петли есть кап, после которого конвейер возвращает `status: BLOCKED` с причиной и подсказкой человеку — вместо бесконечного ретрая.

Контур собран из трёх документированных механизмов Qwen Code:

| Механизм | Роль в контуре | Источники |
| :--- | :--- | :--- |
| **Dynamic Workflows** (Workflow tool, `.qwen/workflows/<name>.js`) | детерминированный оркестратор: последовательность стадий, петли с капами, структурированные вердикты агентов (`schema`), восстановление после обрыва (`resumeFromRunId` [[75](08_istochniki.md#src-75)]) | [[42](08_istochniki.md#src-42), [75](08_istochniki.md#src-75)] |
| **Именованные субагенты** (`.qwen/agents/*.md`) | чистый контекст ревью и верификации (Goldfish Gate обеспечивается механизмом, а не дисциплиной); read-only через allow-list `tools:` (без write-инструментов; `run_shell_command` и `exec` — только read-only запросы и дампы в `.tmp/`, граница политики; `exec` — Code Mode sandbox) | [[11](08_istochniki.md#src-11), [40](08_istochniki.md#src-40)] |
| **Детерминированные гейты** ([Шаг 8](05a_vnedrenie_greenfield.md#шаг-8-скрипты-гейтов-xsd-схема-и-pre-commit-хук)) | единственный сигнал готовности для петель; блокируют стадии конвейера и Stop-хук (`pre-commit` — только индикатор, не блок) | [Шаг 8 guide/05a](05a_vnedrenie_greenfield.md#шаг-8-скрипты-гейтов-xsd-схема-и-pre-commit-хук) |

### 7.1. Подготовка: субагенты, разрешения, workspace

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

  * **read-only гарантия — allow-list `tools:` без write-инструментов** (`read_file`, `grep_search`, `glob`, `lsp`, `run_shell_command`, `exec` — Code Mode sandbox). `run_shell_command` и `exec` — **граница политики**: промпт разрешает только read-only `rg`/`ast-grep` (запись dump'ов в `.tmp/`); для жёсткой гарантии добавьте `permissions.deny` в настройках клиента. `approvalMode: plan` границей **не является**: док подтверждает, что разрешительный режим родителя (auto-edit/yolo) переопределяет режим субагента; обратное (при родительском plan субагент остаётся в plan) описано для случая **неявного** `approvalMode` — при явном поле этот путь документацией не зафиксирован, поэтому read-only достигают allow-list'ом `tools:` и `permissions.deny`, а не режимом [[11](08_istochniki.md#src-11)]. `review.xml` записывает отдельный агент-писец на стадии A (7.2).
  * `maxTurns: 30` — защита от разгона; `model: inherit`.
  * Имена тулов — диалект встроенных инструментов Qwen Code; **сверьте с вашей сборкой** через `/agents`: поведение при несовпадении имён в документации не описано (известно лишь, что некорректные значения полей молча отбрасываются при парсинге) — поэтому рассчитывать на деградацию нельзя, проверка обязательна. `lsp` — единый инструмент LSP-операций, доступен только при включённом LSP (env, настройка или флаг `--experimental-lsp`) [[74](08_istochniki.md#src-74)].

* Держим **fork-профиль `ro-research`** (`.qwen/fork-profiles/ro-research.md`) для ручного шага 1 (explore маршрута 6.2) при 3+ модулях: форк наследует префикс промпта родителя (Prompt Cache Sharing, 80%+ экономии токенов), ограничен списком `tools:` из frontmatter; форки не умеют worktree-изоляцию и не спавнят вложенных агентов [[11](08_istochniki.md#src-11)]. Read-only здесь — **выбор профиля** (`tools:`), а не свойство форков: по документации форк выполняет унаследованные тулы, гарантированно отключён только `ask_user_question`. Требования к файлу профиля (совпадение `name` с именем файла, project-level, ≤64 KiB, `promptHint` ≤ 200 символов, wildcard-правила `tools:`, пустое тело, недоступность в safe/bare-режиме) нормативно зафиксированы комментариями в самом каркасном файле `.qwen/fork-profiles/ro-research.md` и здесь не пересказываются; нарушение любого из них означает отвергнутый при загрузке профиль (ошибка, а не молчаливый игнор) [[11](08_istochniki.md#src-11)].

* Выбираем **режим разрешений и workspace**. Автономный контур правит код без поштучных подтверждений, поэтому до старта определитесь с одной из двух проверенных комбинаций полностью автономного прогона (ручной маршрут с поштучными подтверждениями в default-режиме — третий путь, [Раздел 6](06_praktika.md) и guide/05a; §7.4 — фолбэк автономного контура, не он):

| Комбинация | Когда | Настройка |
| :--- | :--- | :--- |
| **Выделенный worktree/ветка + yolo** | локальные эксперименты, изолированная копия | `git worktree add ../feat-<id> -b feat/<id>` → запуск `qwen` оттуда → `/approval-mode yolo`. Помните: `--yolo` **не включает песочницу** — инструменты работают с правами процесса хоста, отсюда требование изолированной копии [[43](08_istochniki.md#src-43), [76](08_istochniki.md#src-76)]. Prompt-запреты (`NEVER`: archive, push, commit) под yolo барьером не являются — последние блокировки только гейтовые стадии конвейера и Stop-хук; контур — одноразовая копия репозитория без боевых учётных данных |
| **Auto mode + жёсткие запреты** | рабочий репозиторий | `/approval-mode auto` + `permissions.deny` на `git push`, `git reset --hard`, `--no-verify`. Auto Mode детерминированно блокирует деструктивные git-команды до классификатора и **вырезает чрезмерно широкие allow-правила** (`Bash(*)`, `Agent`, `Skill`) на время сессии — конвейер этого не заметит, а случайное «разрешить всё» перестанет работать [[72](08_istochniki.md#src-72)] |

  В обеих комбинациях последний жёсткий блок — гейтовые стадии конвейера и Stop-хук; коммит и архивация — вне контура.

* *(Опциональное усиление)* `tools.workflowNameOnly: true` — модель не сможет запускать ad-hoc скрипты (`script`/`scriptPath`), только именованные workflow [[52](08_istochniki.md#src-52)]; каждый запускаемый моделью прогон сопоставляется с permission-правилом `Workflow(name:...)`. Нюансы: «именованные» (named) включают workflow из расширений, не только `.qwen/workflows/`; прогоны, запущенные внешним хостом через ACP (`run-saved`, `run-script`, retry, rerun), ограничением не затрагиваются; есть env `QWEN_CODE_WORKFLOW_NAME_ONLY=1`; в отличие от `workflowsEnabled`/`lspEnabled`, workspace-значение `true` здесь учитывается (игнорируется только `false`) [[52](08_istochniki.md#src-52)].

**Пошаговая реализация:**

1. Создайте файлы конфигурации клиента целиком:

   **`.qwen/agents/goldfish-reviewer.md`:**

   Полный файл: [goldfish-reviewer.md](05/.qwen/agents/goldfish-reviewer.md).

   **`.qwen/fork-profiles/ro-research.md`:**

   Полный файл: [ro-research.md](05/.qwen/fork-profiles/ro-research.md).

   **`.qwen/workflows/openspec-feature.js`** — скрипт в каркасе, ссылка в §7.3 п. 1; **`.qwen/workflows/README.md`** — там же (п. 2); **`scripts/ovd/hooks/ovd-stop-gate.sh`** и **`scripts/ovd/ovd-run-apply-loop.sh`** создаются в Шаге 8 guide/05a (п. 8 и п. 9), если используете их (стоп-гейт и фолбэк 7.4).
2. Включите `QWEN_CODE_ENABLE_WORKFLOWS=1` и `QWEN_CODE_ENABLE_LSP=1` (или user-settings, см. выше); перезапустите клиент.
3. Проверьте: в `/agents` (диалог управления) у `goldfish-reviewer` видны ровно объявленные тулы; smoke-прогон стадии A подтверждает, что `agentType` принимает кастомное имя (иначе поведение не определено документацией — отвергнутый профиль или тихий откат на дефолт; см. сверку в 7.3); `/workflows` открывает панель; `/openspec-feature` распознаётся как команда.
4. Выберите режим разрешений (таблица выше) и создайте ветку/worktree для фичи.

### 7.2. Конвейер `openspec-feature`: стадии, чистые контексты, петли

**Суть.** Каждая стадия — вызов `agent()` Workflow-скрипта: агент стартует **с чистым контекстом** и получает только то, что ему передали в промпте (файлы change, вердикты предыдущих стадий). Петли повторяют стадию, пока гейт-агент не вернёт `pass=true` в структурированном вердикте (`schema`), либо пока не исчерпан кап. Состояние между итерациями живёт не в истории чата, а в файлах (`review.xml`, `tasks.md`, `test-trace.jsonl`, `.tmp/`) и коротких вердиктах — это state-репрезентации RefactorBench [[60](08_istochniki.md#src-60)] и защита от context rot [[32](08_istochniki.md#src-32), [33](08_istochniki.md#src-33)].

**Канонические паттерны.** Стадии конвейера — отображение эталонных workflow-паттернов Anthropic [[66](08_istochniki.md#src-66)]: `/ovd-route-task` (шаг маршрутизации до конвейера, [§6.0](06_praktika.md#60-как-пользоваться-маршрут-команды-и-общие-правила)) — **routing** (классифицировать задачу и направить её в специализированную ветку); fork `ro-research` на 3+ модулях — **parallelization** в форме sectioning (независимые подзадачи параллельно); goldfish-петля «review → update → review» — **evaluator-optimizer** (один вызов генерирует, другой оценивает и возвращает обратную связь по кругу); вся цепочка стадий 0→E с детерминированными проверками между шагами — **prompt chaining** с гейтами; лидер эпика с параллельными детьми (§7.5) — **orchestrator-workers**; прогон после review-gate в целом — уровень **autonomous agent**. Это справочное соответствие, а не дополнительные сущности: конвейер уже собран из этих паттернов.

```text
человек: 1 /openspec-explore → 2 /ovd-clarify → 3 /openspec-propose     (маршрут 6.2, шаги 1–3)
─────────────────────────────────────────────────────────────────────────
/openspec-feature <change-id>
  0 Setup        пре-гейт: каталог change, targets.txt git-tracked и не ignored, TEST_CMD + TYPECHECK_CMD
  A Review-gate  reviewer (agentType: goldfish-reviewer, clean, read-only) → писец (review.xml,
                 xmllint + ovd-validate-review.mjs) → NEEDS_REVISION → fixer (/openspec-update-change)
                 → повтор (cap 3) → READY → финализация tasks.md (Coverage Map)
  B Apply-loop   implementer (чистый контекст на итерацию; codeguard; Self-Debug; пилот+ast-grep --rewrite при >10 файлов)
                 → gate-агент (targets comm в обе стороны, RESIDUAL_CMD, task-state,
                 ast-rules --strict, TYPECHECK, тесты, unchecked-боксы; сравнение — рабочее
                 дерево + untracked от BASE; снимок области пишется на tasks-finalize)
                 → провал → следующая итерация (cap 5)
                 SCOPE_DRIFT → немедленный BLOCKED (Circuit Breaker, правило 10): маркер
                 имплементатора либо reasons стадии B — scope-drift / targets-edited /
                 scope-baseline-missing (последний fail-closed: снимка нет — гейт не «чисто»)
  C Verify-loop  verifier (clean: /openspec-verify-change + /ovd-spec-completeness + /qa-check lean
                 при x-formal != none (Раздел 3), классы FIX_NOW /
                 SPEC_CONFLICT / DEFERRED) → fixer (/ovd-fix-findings) → повтор (cap 3 проверок / 2 фикса)
                 SPEC_CONFLICT → BLOCKED (решение человека, шаг 4 маршрута 6.2)
  D Code-review  reviewer (ocr + security-audit diff-review --baseline; blocking = critical|high &
                 confidence high) → fixer → повтор (cap 3 проверок / 2 фикса)
  E STOP         BLOCKED {status, stage, reason, failures?, hint?} (failures/hint —
                 где стадия задаёт; у возврата стадии A доп. `reviewSummary`); DONE {status, stage: pre-commit, changeId,
                 worktree, evidence, next}
─────────────────────────────────────────────────────────────────────────
человек: осмотр диффа → git commit → /openspec-archive-change <change-id> (маршрут 6.2, шаг 8)
```

**Почему контексты разделены именно так:**

* **Reviewer и verifier — всегда чистый контекст** (`agentType: goldfish-reviewer` для стадии A; отдельные `agent()` для C и D): независимость ревью — механизм, а не обещание в промпте. Workflow-агенты не спавнят вложенных субагентов, поэтому «субагент внутри стадии» заменяется выбором `agentType` на уровне скрипта — конвейер плоский [[52](08_istochniki.md#src-52), [75](08_istochniki.md#src-75)].
* **Implementer — чистый контекст на каждой итерации** apply-петли: длинный чат деградирует [[32](08_istochniki.md#src-32), [33](08_istochniki.md#src-33)]; в промпт следующей итерации передаются провалы гейтов предыдущей и номер итерации, а сводку состояния (`remaining`, следующие файлы из `targets.txt`) implementer снимает сам детерминированными командами из `tasks.md`/`targets.txt`.
* **Gate-агент отделён от implementer'а**: тот, кто правил, не оценивает свою готовность. Гейт-агент только транскрибирует коды выхода детерминированных скриптов в структурированный вердикт — контракты вывода из Шага 8 (правило 9 `AGENTS.md`).
* **Fixer-агенты** (A, C, D) работают через навыки `/openspec-update-change` и `/ovd-fix-findings` с Self-Debug по внешним сигналам. Коммит — вне конвейера (стадия E отсутствует): после зелёной стадии D файлы не меняет ни один агент, `git add`/`git commit` выполняет человек.

> **Оговорка про `/openspec-update-change`.** Интерактивно навык подтверждает с пользователем каждую правку; в автономном контуре промпт fixer-агента явно выдаёт пакетную авторизацию («этот прогон пред-авторизован — применяй правки по находкам без поштучного подтверждения»). Это осознанное отступление: границы правок заданы находками `review.xml` и правилами 6/10 `AGENTS.md`, а итоговый контроль всё равно выполняют гейты стадии B и Stop-хук.

**Инварианты, вшитые в каждый промпт конвейера (блок `NEVER` скрипта):** не архивировать, не пушить, не коммитить (коммит — шаг человека), не ослаблять существующие ассерты (правило 6), не править исходники и тесты вне перечня `targets.txt` — вместо этого вернуть `status: SCOPE_DRIFT` (правило 10); правки артефактов в `openspec/changes/<id>/` допустимы только в задачах стадий, где они явно перечислены.

**SAST/SCA и допуск навыков в конвейере.** Сам workflow не усложняется: детерминированные Semgrep/OSV-проверки (если подключены в проекте — [Шаг 8, п. 15](05a_vnedrenie_greenfield.md)) выполняются отдельными прогонами вокруг стадий B–D: Semgrep — CI-job по всему проекту (кандидат, п. 15; в индикаторный `pre-commit` блок не вставляется); OSV-Scanner — отдельный CI-job после установки зависимостей; с контрактами из [Раздела 4](04_bezopasnost.md#47-стыковка-с-openspec-и-гейтами) их отчёты приходят в `/ovd-fix-findings` стадии D наравне с `security-audit` — всё, что поймано, чинится её же фикс-петлёй по внешнему сигналу. Сторонние навыки в `.agents/skills/` проходят локальный протокол допуска до запуска конвейера; SafeSkill.io (опционально, только для публичных навыков) и `@safeskill/cli` в конвейер не встраиваются.

**Контракты вердиктов.** Все вердикт-стадии возвращают одну схему `{pass, status: OK|BLOCKED|SCOPE_DRIFT, failures[], detail}` (reviewer стадии A — `{verdict, xml, summary}`); скрипт ветвится строго по этим полям, не парся свободный текст (`SCOPE_DRIFT` обрабатывается и защитными ветками стадий C/D: сами reviewer/verifier-вызовы там read-only, код правят фиксеры). Итог прогона: `status: DONE` (готово к ручному коммиту и архивации) или `status: BLOCKED` со `stage`, `reason` и опциональными `failures`/`hint` (задаются самой стадией — см. стадию E выше) и `reviewSummary` (стадия A возвращает сводку ревьюера отдельно от вердикта писца); `stage: 'args'` — change-id не передан, возврат до Setup — что делать человеку.

### 7.3. Скрипт workflow и его запуск

**Что делаем и почему:** поставляем конвейер как код (`.qwen/workflows/openspec-feature.js`) — воспроизводимо, ревьюируемо, без «пройдите руками и нажмите `s`» (кнопка `s` в detail-view завершённого прогона остаётся способом сохранять **свои** сценарии [[75](08_istochniki.md#src-75)]). Активный change передаётся гейт-скриптам через переменную окружения `OPENSPEC_CHANGE` — это конвенция каркаса: OpenSpec CLI её не читает (реальные переменные окружения CLI — `OPENSPEC_TELEMETRY` [[9](08_istochniki.md#src-9)], `OPENSPEC_SKILLS_SCOPE` — по Шагу 2 guide/05a [[5](08_istochniki.md#src-5)], сама переменная офлайн-копией не покрыта, и т.п.).

**Пошаговая реализация:**

1. Создайте `.qwen/workflows/openspec-feature.js` целиком (это и есть «конвейер как код» — он вендорится в репозиторий, а не сохраняется кнопкой `s` по ходу сессии):

Скрипт целиком: [openspec-feature.js](05/.qwen/workflows/openspec-feature.js).

2. Создайте **`.qwen/workflows/README.md`** — заглушка каталога, фиксирующая в git и само содержимое, и способ его включения (каталог существует до первого сохранённого пользователем workflow):

   Файл целиком: [workflows/README.md](05/.qwen/workflows/README.md).

3. Запустите после завершения propose (шаг 3 маршрута 6.2):

```text
/openspec-feature add-oauth2

```

   Сохранённый workflow — это slash-команда [[75](08_istochniki.md#src-75)]; аргумент приходит в скрипт как глобальный `args` (`run-saved`/`run-script` перечислены в [[52](08_istochniki.md#src-52)]; биндинг slash-аргумента на `args` офлайн-копиями не подтверждён — проверьте smoke-тестом). Альтернатива для разовых сценариев — ключевое слово `workflow`/`ultracode` в сообщении: клиент предложит модели составить скрипт под задачу [[42](08_istochniki.md#src-42)].

4. Наблюдайте и управляйте: панель **`/workflows`** показывает фазы (все видны заранее, активная — с прогрессом) [[75](08_istochniki.md#src-75)]; чем именно объявляются фазы — `meta.phases` или опция `phase` у `agent()` — в доках описано только поведение UI; см. сверку ниже.

5. После обрыва сессии восстановите прогон **`resumeFromRunId`**: завершённые `agent()`-вызовы с неизменными (prompt, opts) берутся из кэша, выполнение продолжается с первой точки расхождения; журналы прогонов — `<projectDir>/workflows/<runId>.json` (не путать с каталогом сохранённых скриптов `.qwen/workflows/`) [[75](08_istochniki.md#src-75)]. Зависшего агента автоматически перезапускает stall-watchdog (до 3 раз) [[75](08_istochniki.md#src-75)]. Восстановление — в той же живой сессии: при выходе процесса фоновый прогон убивается (`status: "killed"` — §7.4, оговорка про `-p`).

> **Сверка с вашей сборкой.** Скрипты выполняются в `node:vm`-песочнице без прямого доступа к файловой системе и shell — внешние действия идут только через агентов [[75](08_istochniki.md#src-75)]. Документацией подтверждены: опции `schema`, `agentType`, `isolation`, функции `pipeline()`, `parallel()`, вложенный `workflow('<name>')`, `resumeFromRunId`, запрет вложенных субагентов [[42](08_istochniki.md#src-42), [75](08_istochniki.md#src-75)]; `workingDir` и отказ комбинации `workingDir` + `isolation` — [[11](08_istochniki.md#src-11)]. **В en-доках не найдено** — проверять smoke-тестом в первую очередь: опции `label`/`phase`, хелпер `phase()`, поле `meta.phases`, биндинг slash-аргумента к глобальному `args`, применение `agentType` к кастомным агентам из `.qwen/agents/` (примеры в доках — built-in-типы). Перед боевым прогоном выполните smoke-тест на учебном change и сверьте поведение с `qwen --help` и панелью `/workflows` вашей версии. Синтаксис скрипта проверяется без клиента: среда Workflow исполняет его как модуль — обязательный начальный литерал `export const meta`, остальной код — как тело async-функции (top-level `await`/`return` допустимы). Поэтому проверка ниже вырезает `export ` и компилирует остаток как async-функцию — это аппроксимация синтаксиса, фактический контракт подтверждается smoke-прогоном:
>
> ```bash
> node -e "const fs=require('fs');const src=fs.readFileSync('.qwen/workflows/openspec-feature.js','utf8').replace(/^export /m,'');const AF=Object.getPrototypeOf(async function(){}).constructor;new AF('args','agent','parallel','pipeline','phase','workflow','assert','text',src);console.log('SYNTAX_OK')"
> ```

### 7.4. Фолбэк-контур: `/goal`, Stop-хук, headless CI

Если Workflow tool недоступен (другой клиент, старая сборка, CI без интерактива), из трёх механизмов этого раздела (`/goal`, Stop-хук, headless-режим) собирается детерминированное ядро конвейера: review-gate (A), apply с гейт-проверкой (B) и коммит (E). Контур тот же: внешний сигнал → повтор → кап → эскалация. Семантические стадии C (`/openspec-verify-change`, `/ovd-spec-completeness`) и D (`ocr`, `security-audit diff-review`) в фолбэк не входят: включите их отдельными пунктами objective (с требованием вставить вывод) или сознательно оставьте ревью кода человеку — коммит без C/D в этом контуре возможен и это его ограничение, а не пропуск гейта.

**1. Живая сессия: `/goal`.** Goal — автономный цикл, в котором предложение «работа готова» проверяет **независимый верификатор по tool-результатам в транскрипте**: напечатанный текст доказывает только факт печати, поэтому в цель обязательно входят команды гейтов и требование вставить их вывод [[70](08_istochniki.md#src-70)]. Формулируйте objective в порядке документации (Outcome / Done when / Must not / Budget / On block / Context):

```text
/goal Outcome: change add-oauth2 implemented and verified; commit and archive NOT performed. Done when: 1) OPENSPEC_CHANGE=add-oauth2 node scripts/ovd/hooks/ovd-validate-review.mjs --task-state exits 0 (paste output — строгий режим: open пуст, квитанции/классы целы); 2) node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs exits 0 (paste last lines); 3) awk '/^[[:space:]]*(```|~~~)/{f=!f;next} !f' openspec/changes/add-oauth2/tasks.md | grep -cE '^[[:space:]]*-[[:space:]]*\[[[:space:]]\]' prints 0 (fenced code blocks skipped, so a `- [ ]` example inside ``` cannot hang the gate). Must not: git commit, run /openspec-archive-change, git push, edit specs/ or weaken assertions, touch files outside targets.txt (report SCOPE_DRIFT instead). Budget: stop as blocked after 25 turns. On block: quote the failing gate output verbatim and state the decision a human must make. Context: openspec/changes/add-oauth2, gate commands in openspec/project-checks.env.
```

  Жёсткие лимиты — настройками `model.goalMaxTurns` и `model.goalMaxActiveMinutes` (в objective их писать бесполезно — это инструкция модели, а не рантайму); расход виден в статус-карточках; токен-бюджет дополнительно задаётся `model.goalTokenBudget` (default 30 000 000 — по копии настроек [[52](08_istochniki.md#src-52)]; в [[70](08_istochniki.md#src-70)] — примеры 30.0m/60.0m). Headless-вариант: `qwen -p "/goal …"`, затем `qwen --continue -p "/goal"` для статуса/паузы/снятия [[43](08_istochniki.md#src-43), [70](08_istochniki.md#src-70)].

**2. Stop-хук `ovd-stop-gate`.** Скрипт `scripts/ovd/hooks/ovd-stop-gate.sh` создаётся в Шаге 8 guide/05a (п. 8). Хук на событие `Stop` возвращает агента к работе (`exit 2` + причина в stderr), пока гейты стоп-точки активного change не зелёные (`task-state` — строгий режим валидатора: review.xml/specs + `ready:true` (закрытые чекбоксы, свежие квитанции, замороженные классы, целые ссылки), `TYPECHECK_CMD` и `RESIDUAL_CMD` (если заданы), `TEST_CMD` (если задан); coverage `targets.txt` (от `BASE`) и ast-rules `--strict` — на стадии B конвейера и в apply-loop); кап последовательных блоков — 8 (`QWEN_CODE_STOP_HOOK_BLOCK_CAP`) — это до восьми дополнительных попыток, а не бесконечный цикл: после капа ход завершается принудительно, поэтому цельтесь в зелёные гейты за минимальное число прогонов [[71](08_istochniki.md#src-71)]. Оговорка версии: в `qwen 1.0.0-preview.2` переменная капа в бинаре не найдена, и планово-красный гейт (сразу после propose — `NEEDS_REVISION`, открытые чекбоксы) зацикливает сессию практически бесконечно: в прогоне §6.3 plan-стадия висела 2,5 часа при готовых артефактах. Для headless это значит обязательный внешний `timeout` + проверку артефактов на диске (guide/06, §6.0). Подключение задаёт единственный нормативный файл — [.qwen/settings.json](05/.qwen/settings.json) каркаса (Шаг 8, п. 8 guide/05a), здесь не дублируется.

   Путь — от `$QWEN_PROJECT_DIR` (экспортируется каждому command-хуку — обязательно берите путь в кавычках): сессия, запущенная из подкаталога monorepo, иначе не найдёт скрипт, а при дефолтном `onFailure: "continue"` хук молча не работает [[71](08_istochniki.md#src-71)]. Скрипт активируется только при заданном `OPENSPEC_CHANGE` и проверяет тот же перечень гейтов стоп-точки, что описан выше и в Шаге 8 guide/05a (п. 8). Проектные хуки требуют доверенной папки и явного одобрения клиентом [[71](08_istochniki.md#src-71)].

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

   Проверено прогоном §6.3 на установленном `qwen 1.0.0-preview.2`: флаги `--yolo`,
   `--max-session-turns`, `--max-wall-time` в этом билде **отсутствуют** (`qwen --help` даёт только
   `--permission-mode bypass_permissions|dont_ask|auto` и `--dangerously-skip-permissions`) — битый
   флаг валит прогон на старте парсером аргументов. Жёсткий бюджет headless-шага в таком билде —
   только внешний `timeout <сек> qwen -p ...`; вердикт шага при этом — артефакты на диске (см.
   пункт «Пустой вывод headless-прогона» в guide/06 §6.0), а не `rc=0`+отчёт.

> **Конвейер `/openspec-feature` несовместим с `-p` (проверено прогоном guide/06 §6.2).** Workflow-тул запускает прогон как фоновую задачу сессии: модель отрапортовала «запущено» и завершила ход — процесс `qwen -p` вышел, и прогон умер вместе с ним (`status: "killed"`, `error: "Workflow aborted"` — стадия Setup не завершила первого агента). Конвейер требует персистентного хоста (интерактивная сессия; внешний host по ACP с `run-saved`). Автономный путь в headless/CI — этот фолбэк-контур: `ovd-run-apply-loop.sh` (фазы A–B) плюс отдельные `-p`-прогоны шагов C/D (`/openspec-verify-change`, `/ovd-spec-completeness`, `ocr`, `security-audit diff-review`); `resumeFromRunId` из §7.3 в мёртвом `-p` недоступен — ре-запуск стадии с нуля.

> **Версии сборок.** Флаги `--yolo`, `--max-session-turns`, `--max-wall-time`, `--json-schema` описаны в справочной документации, но отсутствуют в ранних preview-сборках 1.x (в 1.0.0-preview.2 `qwen --help` их не печатал — наблюдение по preview-сборке, документацией не подтверждено). В свежих сборках документированные формы: `--yolo`/`-y` и `--approval-mode plan|default|auto-edit|auto|yolo` [[43](08_istochniki.md#src-43)]. Перед копированием примеров сверяйте набор флагов с `qwen --help` установленной сборки — это же правило действует для `AGENT_CMD` ниже.

  Вердикт гейта — через `--json-schema` (структурированный вывод проходит Ajv-валидацию и печатается одной JSON-строкой; **внутри субагентов не регистрируется** — только основной ход) [[73](08_istochniki.md#src-73)]:

```bash
RESULT=$(qwen -p "Run OPENSPEC_CHANGE=${OPENSPEC_CHANGE:?set change id} node scripts/ovd/hooks/ovd-validate-review.mjs --task-state and node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs; report exit codes." \
  --json-schema '{"type":"object","properties":{"pass":{"type":"boolean"},"failures":{"type":"array","items":{"type":"string"}}},"required":["pass","failures"],"additionalProperties":false}' \
  --yolo) || exit 1
echo "$RESULT" | jq -e '.pass' >/dev/null || { echo "$RESULT" | jq -r '.failures[]'; exit 1; }
```

**4. Другие клиенты (без Qwen Code).** Bash-цикл `scripts/ovd/ovd-run-apply-loop.sh` создаётся в Шаге 8 guide/05a (п. 9): свежий процесс агента на каждой итерации (`AGENT_CMD`, по умолчанию `qwen -p`), base-check в начале итерации (`TYPECHECK_CMD`: новая задача выдаётся только на зелёной базе, иначе итерация начинается с Self-Debug — harness-практика Anthropic «базовый end-to-end прогон до новой работы» [[65](08_istochniki.md#src-65)]), STATE-сводка из `targets.txt`, гейты, лимит `MAX_ITERS`, и два независимых срабатывания Circuit Breaker с кодом выхода `2`: текстовый маркер `SCOPE_DRIFT:` (печатает агент) и `SCOPE_DRIFT (mechanical)` (цикл сам видит по git: изменены файлы вне `targets.txt` или переписан сам `targets.txt` после старта цикла — guide/05a, Шаг 8, п. 9):

```bash
TEST_CMD="npm test" TEST_JUNIT_XML="junit.xml" MAX_ITERS=5 ./scripts/ovd/ovd-run-apply-loop.sh add-oauth2

```

  Headless-согласования: `AGENT_CMD="qwen -p --yolo"` только в изолированной копии/worktree; набор флагов сверяйте с `qwen --help` вашей сборки (или явно `--approval-mode yolo`). Значение `AGENT_CMD` разбивается по пробелам — аргументы с пробелами внутри передавайте через конфиг клиента.

### 7.5. Эпик: параллельные автономные дети

Маршрут 6.3 в автономном исполнении — тот же конвейер, умноженный на детей:

1. **Человек:** propose эпика + декомпозиция (дочерние changes с `parent_epic`, у каждого — свой git-tracked `targets.txt`), как в шагах 1–2 маршрута 6.3.
2. **Worktree на ребёнка до запуска:** `git worktree add ../wt-<child-id> -b feat/<child-id>`. Шаги 1–2 проходятся в основном checkout, а worktree создаётся уже с закоммиченными артефактами плана — иначе в новом checkout нет `openspec/changes/<child>/` с git-tracked `targets.txt`, и стадия Setup вернёт `BLOCKED` без явной подсказки. Один пишущий агент на один checkout: общим правилом в документации это не формулируется — ближайшие утверждения: один writer-тиммейт на worktree лидера [[12](08_istochniki.md#src-12)] и предупреждение о конфликтах параллельных правок форков в общей директории [[11](08_istochniki.md#src-11)]; в копии [[13](08_istochniki.md#src-13)] worktree прямо не упоминаются — изоляция правок на ребёнка остаётся конвенцией каркаса.
3. **Вложенные прогоны:** лидер (сессия или скрипт эпика) вызывает `workflow('openspec-feature')` на каждого ребёнка с `{changeId, worktree}`; скрипт §7.3 читает `args.worktree` и подмешивает `workingDir` в opts **каждого** `agent()` — весь прогон ребёнка (включая писателей) исполняется в его worktree (комбинация `workingDir` + `isolation` в workflow-`agent()` отклоняется — создавайте worktree заранее) [[11](08_istochniki.md#src-11)]. Независимых детей запускайте `parallel()`/`pipeline()` [[75](08_istochniki.md#src-75)].
4. **Эскалации ребёнка не чинятся на месте:** `SCOPE_DRIFT` или `SPEC_CONFLICT` → ребёнок возвращает `BLOCKED` → лидер ставит зависимых на паузу → `/openspec-update-change` (эпик + затронутые дети) → повтор review-gate → перезапуск прогона ребёнка с начала (new run): `resumeFromRunId` здесь ненадёжен — завершённые `agent()`-вызовы берутся из кэша по неизменным (prompt, opts) (п. 5 §7.3), а правки артефактов могут не поменять промпты последующих вызовов, и старый вердикт воспроизведётся; resume допустим только когда правки гарантированно меняют эти промпты.
5. **Слияние — только лидер/человек**, затем `security-audit unit-review --baseline --stale-only` на ветку эпика и ручная пакетная архивация `/openspec-bulk-archive-change` (шаги 5–7 маршрута 6.3).

`/coordinate` (Agent Team — до 3 тиммейтов, read-only исследователи + один writer в worktree лидера; экспериментально, `experimental.agentTeam: true` или env `QWEN_CODE_ENABLE_AGENT_TEAM=1`) [[12](08_istochniki.md#src-12)] и `qwen board` (файловая доска для независимо запущенных процессов; экспериментально, формат на диске меняется между релизами — наличие проверяйте `qwen board --help`) [[13](08_istochniki.md#src-13)] остаются доступными для кросс-процессной координации, но в этом контуре заменены вложенными workflow: меньше движущихся частей, единый журнал прогонов.

### 7.6. Пакетное исполнение инструментов (Code Mode)

**Суть.** Внутри стадий конвейера (7.2) однородные read-only проверки агент выполняет не цепочкой отдельных tool-вызовов, а одним сгенерированным скриптом над CLI-утилитами: фильтрация остаётся в среде исполнения, в контекст попадает только сжатый итог — паттерн code execution / Programmatic Tool Calling [[44](08_istochniki.md#src-44), [45](08_istochniki.md#src-45), [46](08_istochniki.md#src-46)], Cloudflare Code Mode [[47](08_istochniki.md#src-47), [48](08_istochniki.md#src-48)], CodeAct [[51](08_istochniki.md#src-51)]. Экономия документирована: progressive disclosure определений инструментов — со 150 000 до 2 000 токенов (98,7%) [[44](08_istochniki.md#src-44)]; PTC на сложных задачах — −37% токенов при росте точности на GIA с 46,5% до 51,2% [[45](08_istochniki.md#src-45)]; продакшн-замер Amazon — −77% средних входных токенов и −21% латентности [[49](08_istochniki.md#src-49)]; stateful-исполнение (I-PTC) поднимает Pass Rate multi-turn сценариев с 78,1% до 87,1% при токен-траектории 24K → 11K (multi-turn subset; у error-recovery — 23K→9K) [[50](08_istochniki.md#src-50)]. В нашем контуре роль состояния играют `.tmp/`-артефакты, `test-trace.jsonl` и вердикты `schema` — отдельный REPL не требуется.

**Включение в Qwen Code:** каноническая настройка — `tools.mode: "code_mode"` (свежая JS-песочница на вызов) или `tools.mode: "repl"` (stateful REPL, песочница переиспользуется между ходами) по официальной документации [[52](08_istochniki.md#src-52)]; `tools.codeModeOnly: true` — легаси-алиас, выбирающий `code_mode`, явный `tools.mode` имеет приоритет над ним; опциональный `tools.freeform: true` посылает ввод `exec` как raw text — действует только в режимах `code_mode`/`repl` при `wireApi: "responses"` на endpoints с поддержкой Responses Custom Tools (default `false`) [[52](08_istochniki.md#src-52)]. Внутри сессии в JS-режимах схемы отложенных тулов смотрят через каталог `ALL_TOOLS` внутри `exec` (вывод — `text()`) — ленивое раскрытие без загрузки всех схем в контекст; в direct-режиме штатным мостом остаются `tool_search`/`tool_call` (`tools.toolSearch.enabled`) [[52](08_istochniki.md#src-52), [53](08_istochniki.md#src-53)]. **Остальные клиенты** (Claude Code, Codex, OpenCode, Factory Droid, Pi — `Pi` и `Oh My Pi` отдельные в матрице [[3](08_istochniki.md#src-3)]) применяют тот же контур через утилиту `shell`/`bash` — правки гейтов и навыков для этого не нужны; headless-цикл 7.4 использует тот же инструмент.

**Минимальный пример** — инвентаризация покрытия `REQ-XXX` (тот же контур воспроизводит gate-агент стадии B и verifier стадии C):

```bash
mkdir -p .tmp
CHANGE="${OPENSPEC_CHANGE:?set change id}"
# 1) один проход: активные REQ-XXX из specs — только из заголовков требований, как их читает
# ovd-validate-review.mjs. Голый rg по содержимому каталога ловил бы и прозу, и HTML-комментарии,
# и fenced-примеры, и второй ID в заголовке («REQ-002 Supersedes REQ-001»), и REMOVED/- FROM: —
# всё это дало бы ложные UNCOVERED. \K в регулярках ripgrep не поддерживается, поэтому awk.
find "openspec/changes/${CHANGE}/specs" -name '*.md' -print0 \
  | xargs -0 awk '
      /^##[[:space:]]/ { sec = toupper($0) }
      /^###[[:space:]]+Requirement:/ && sec !~ /REMOVED/ { if (match($0, /REQ-[A-Z0-9]+(-[A-Z0-9]+)*/)) print substr($0, RSTART, RLENGTH) }
      sec ~ /RENAMED/ && /^[[:space:]]*-[[:space:]]*TO:/ { if (match($0, /REQ-[A-Z0-9]+(-[A-Z0-9]+)*/)) print substr($0, RSTART, RLENGTH) }
    ' | sort -u > .tmp/reqs.txt
# Снятые с реализации ID (секция REMOVED и "- FROM:" дельт RENAMED) исключены намеренно:
# их код не должен содержать — требует покрытия в review.xml (covered="n/a") только гейт.
# 2) пофайловый шум не в чате: какие REQ вообще не встречаются в коде/тестах
while read -r r; do
  rg -qwF "$r" src tests 2>/dev/null || echo "UNCOVERED ${r}"
done < .tmp/reqs.txt

```

  Скрипт идемпотентен и read-only (кроме записи в `.tmp/`) — это быстрый пре-фильтр, а не доказательство полноты: окончательный гейт — стадии конвейера (`comm -23` по `targets.txt`, `RESIDUAL_CMD`, `TYPECHECK_CMD`, `TEST_CMD`), Stop-хук и навык `ovd-spec-completeness`; `pre-commit` только информирует.

**Граница безопасности.** Из сгенерированного скрипта допускаются только идемпотентные операции чтения; мутирующие и внешне видимые операции — прямым вызовом с подтверждением (правило 8 `AGENTS.md`). Обоснование: ошибка в цикле скрипта исполняет сотни деструктивных вызовов без паузы на инференс; у Anthropic та же граница задана через `allowed_callers` [[46](08_istochniki.md#src-46)], у Cloudflare — изоляцией Dynamic Workers с закрытым egress [[48](08_istochniki.md#src-48)]. В нашем стеке роль песочницы играют permission-гейт клиента и Stop-хук с гейтовыми стадиями.

**Non-goals (осознанно не внедряем):** роутер `search()`/`execute()` над MCP [[47](08_istochniki.md#src-47), [48](08_istochniki.md#src-48)] (инструменты открыты CLI-утилитами и навыками, не MCP-серверами); собственный AST-превалидатор сгенерированных скриптов (вместо него — `node --check`, permission-гейт и Stop-хук; у Amazon основной прирост надёжности дал value-grounding validator (Layer C — по полному тексту статьи, вне офлайн-копии [[49](08_istochniki.md#src-49)]) — вернёмся, если контур выйдет в продакшн-CI); блокировка сетевого egress (инфраструктурная мера Cloudflare; у нас — правило 8).

**Persistent Skills.** Если сценарий оркестрации прошёл гейты и закрыл задачу, его финальная версия коммитится в `scripts/ovd/` или `.qwen/workflows/` и становится детерминированным инструментом команды — тот же цикл, что Dynamic Workflows (7.3) и Flywheel CodeGuard [[20](08_istochniki.md#src-20)].

→ [Список используемых источников](08_istochniki.md)
