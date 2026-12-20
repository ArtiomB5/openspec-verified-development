# 5. Продвинутая оркестрация и инструменты Qwen Code

← [Содержание](README.md)

Ниже собраны открытые инструменты оркестрации поверх базового стека. Каждый подраздел структурирован последовательно: суть инструмента → что делаем и почему → пошаговая настройка.

> **Главное условие:** оркестрация ускоряет только задачи с готовыми `specs/` и жёсткими гейтами (`pre-commit`). Без чётких требований мультиагентность лишь быстрее плодит ошибки. По данным *HarnessTax* \[[69]\], избыточная обвязка и субагенты способны кратно увеличивать стоимость (в Codex на Terminal-Bench 2.0 — в 3,0×) без статистически заметного прироста успешности, поэтому не включайте субагентов, Agent Team и Board на простых задачах.

### 5.1. Субагенты и Fork-субагенты

В Qwen Code есть два механизма делегирования: **именованные субагенты** (`.qwen/agents/<name>.md`) и **Fork-субагенты** (`subagent_type: "fork"` с профилями `.qwen/fork-profiles/<name>.md`). Обычный субагент стартует с чистым контекстом и своей ролью; Fork-субагент наследует историю родителя (или последние `fork_turns` ходов) и его системный промпт.

**Что делаем и почему:**

* **Именованный субагент `goldfish-reviewer`** автоматизирует Goldfish Gate (Раздел 4.2): он проверяет `specs/` в чистом read-only контексте без ручного переключения чатов \[[11]\].

* **Fork-субагенты с профилем `ro-research`** используем при исследовании 3+ модулей на этапе `/ovd-clarify`: они делят с родителем точный API-префикс (**Prompt Cache Sharing**), что даёт **80%+ экономии токенов** при параллельном поиске. При этом Fork-субагенты делят рабочую директорию родителя и не умеют спавнить вложенных агентов — поэтому ограничиваем их строго read-only инструментами.

**Пошаговая реализация:**

1. Создайте `.qwen/agents/goldfish-reviewer.md` (совместим и с `.claude/agents/`):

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
---
You are goldfish-reviewer, an isolated read-only specification auditor. Your primary goal is to verify OpenSpec specifications and Impact Map completeness against the real codebase without access to prior chat history.

# Core Mandates
- Read ONLY `openspec/changes/<change-id>/proposal.md`, `openspec/changes/<change-id>/targets.txt`, files in `openspec/changes/<change-id>/specs/`, and `design.md` when present, plus codebase files needed to verify references.
- Do NOT create or modify source code files. In the Code Mode sandbox (`exec`) / shell (optional — omit if unavailable in your client), execute ONLY read-only `rg` and `ast-grep` queries (writing raw dumps only to `.tmp/`). Note: this is a policy boundary; disable write permissions in client settings for hard enforcement.
- Make all independent read-only tool calls in parallel.

# Primary Workflows
1. Read `proposal.md`, all `specs/` files, and `design.md` (when present) in parallel; collect all `REQ-XXX` with a single pass over `specs/`.
2. **Code-to-Spec Audit:** For every changed symbol, type, route, event, or schema in `proposal.md`, run LSP (`Find All References`, `Implementations`, `Type Hierarchy`) and batched `ast-grep`/`rg` across the entire repo to find ALL consumers (direct, transitive DTO/fixtures, and string/config links). Verify every consumer is listed in `Impact Map` (`proposal.md`) and covered by `specs/`. Aggregate ALL missing consumers and unverified `unchanged` entries into ONE top-level `<finding severity="CRITICAL">` (at most 2 top-level findings per XSD; findings nested in a `<requirement>` are uncapped).
3. Verify feasibility of every `REQ-XXX` against the codebase (types, signatures, dependencies, and matching `.agents/skills/codeguard/` rules on trust boundaries).
4. Output valid XML matching `scripts/ovd/hooks/ovd-review.xsd`. Set `NEEDS_REVISION` if any `CRITICAL` finding or `covered="false"` exists; otherwise set `READY`.

# Final Reminder
Return only a concise gap summary and valid XML. Never invent symbols — verify every symbol via `grep_search` and `read_file`.
```

> **Сверьте имена инструментов с вашей версией клиента.** Список `tools:` (`read_file`, `grep_search`, `glob`, `lsp`) отражает диалект встроенных тулов Qwen Code (`code_mode` — не имя инструмента: Code Mode включается настройкой клиента, а его песочница называется `exec` \[[52], [53]\]; добавляйте `exec` в список, только если Code Mode включён и вам нужна пакетная проверка внутри ревью). При несовпадении имён субагент/профиль получает пустой или неполный набор тулов и ревью деградирует до догадок. Перед боевым прогоном убедитесь, что `/agents` в живой сессии показывает `goldfish-reviewer` с рабочими read-only вызовами (для профилей форков — аналогично), при необходимости подставьте имена тулов текущей сборки.
>
> **Внимание про `approvalMode: plan`:** если родительская сессия запущена в более разрешительном режиме (`yolo`/`auto-edit`), субагент наследует режим родителя несмотря на `approvalMode: plan` \[[11]\] — для жёсткой read-only-гарантии отключайте write-инструменты в настройках клиента, а не полагайтесь только на frontmatter.

2. Создайте read-only профиль для Fork-субагентов `.qwen/fork-profiles/ro-research.md`:

```markdown
---
name: ro-research
tools:
  - read_file
  - grep_search
  - glob
  - lsp
promptHint: |
  Work strictly read-only; run independent searches in parallel; cite exact paths/symbols. Return findings as Impact Map rows: Symbol | File | Role | Action | Rationale.
---

```

> **Лимит `promptHint` — 200 символов** \[[11]\] (здесь 167). Полные домены значений (`Role: def/call-site/impl/dto/schema/test/config`, `Action: create/update/migrate/unchanged`) передавайте в тексте самой задачи при запуске форка (см. §4.2Б), а не в хинте.

3. **Запуск в чате:**

   * Для ревью спеков: `Run the goldfish-reviewer subagent for change add-oauth2. Save the returned XML to openspec/changes/add-oauth2/review.xml and validate it with xmllint.`

   * Для параллельного исследования 3 модулей: `Fork 3 parallel subagents using fork_profile "ro-research" to inspect auth, billing, and notifications modules.`

   * Если фоновый субагент остановился на полпути, используйте `list_agents` и `send_message` с его `task_id` для продолжения работы без потери контекста.

### 5.2. Мультиагентная координация: Agent Team vs Agent Swarm

Когда одного агента недостаточно, Qwen Code документирует экспериментальный **Agent Team** (`/coordinate`) \[[12]\]. *(Примечание: «Agent Swarm» как отдельная фича в текущих версиях Qwen Code не поддерживается — ниже таблица даётся только как концептуальное сравнение с паттерном map-reduce.)*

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

```bash
export QWEN_CODE_ENABLE_AGENT_TEAM=1

```

2. Запустите команду для расследования сложного бага или кросс-слойного анализа:

```text
/coordinate investigate the authentication regression across Redis sessions and PostgreSQL and propose the minimal fix

```

3. Для параллельной реализации двух независимых дочерних changes в эпике используйте `worktree`-изоляцию:

```text
Launch two parallel subagents with git worktree isolation (isolation: worktree):
1. Agent 1 handles change `billing-api`: read `openspec/changes/billing-api/specs/` and `tasks.md`, implement and run tests with `OPENSPEC_CHANGE=billing-api`.
2. Agent 2 handles change `billing-webhooks`: read `openspec/changes/billing-webhooks/specs/` and `tasks.md`, implement and run tests with `OPENSPEC_CHANGE=billing-webhooks`.
Show the diff of both branches before merging.

```

### 5.3. Agent Board

**Agent Board** (`~/.qwen/boards/`) — это открытый файловый механизм координации для независимо запущенных агентов на одной машине \[[13]\]. В отличие от Agent Team, доска **не запускает, не будит и не контролирует** процессы: каждый агент сам читает и обновляет задачи через CLI `qwen board`. Перед использованием проверьте наличие команды в вашей сборке (`qwen board --help`): в некоторых версиях (например, qwen 1.0.0-preview.2) её ещё нет — в этом случае используйте Agent Team (Раздел 5.2) или обновите CLI.

**Что делаем и почему:**

* Применяем Agent Board в **крупных эпиках** (Раздел 4.3), когда запущены независимые терминальные сессии (в том числе из разных CLI-клиентов — например, Qwen Code + Gemini CLI + Codex) в отдельных `git worktree` и нужно передавать задачи или задавать блокирующие вопросы по контракту без тяжёлого оркестратора.

* Важное ограничение: несколько агентов не должны писать в один и тот же рабочий каталог Git — каждому пишущему агенту нужен свой `git worktree`.

**Пошаговая реализация:**

1. Создайте задачу на доске эпика (актор задаётся через `--as`, предлагаемый исполнитель — `--owner`):

```bash
qwen board task "Verify /api/orders response schema" --board epic-orders --as api --owner web

```

2. Второй агент просматривает доску (в том числе в JSON без ANSI) и забирает задачу в работу (статус `in_progress` блокирует перехват):

```bash
qwen board show --board epic-orders --as web --json
qwen board claim <task-id> --board epic-orders --as web
qwen board done <task-id> --board epic-orders --as web --note "status field is numeric"

```

3. Для блокирующего вопроса с ожиданием ответа используйте `--wait` (`exit 0` — ответ получен, `2` — отказ, `3` — истёк TTL, `4` — закончился локальный таймаут):

```bash
qwen board ask web "Does the client parse status as string?" --board epic-orders --as api --wait --timeout 120 --ttl 300
qwen board answer <ask-id> "No, strictly as number" --board epic-orders --as web
qwen board decline <ask-id> "not my area" --board epic-orders --as web   # отказ: --wait у спрашивающего вернёт exit 2

```

4. Периодически очищайте закрытые записи старше 7 дней:

```bash
qwen board prune --board epic-orders --as human --older-than 7

```

### 5.4. Dynamic Workflows

**Dynamic Workflows** в Qwen Code позволяют превратить любой успешно пройденный многошаговый сценарий в переиспользуемую slash-команду: после завершения работы нажмите `s`, и сценарий сохранится как `.qwen/workflows/<name>.js` (на уровне проекта или глобально) \[[42]\]. Требуется `tools.workflowsEnabled` или `QWEN_CODE_ENABLE_WORKFLOWS=1` \[[42]\]; механика сохранения по клавише `s`, stall-watchdog (до трёх перезапусков) и `resumeFromRunId` в публичной документации не описана — это детали текущей реализации, сверяйте их с `qwen --help`, панелью `/workflows` и каталогом `<projectDir>/workflows/` установленной версии.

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

* `ovd-run-apply-loop.sh` запускает агента в свежем процессе на каждой итерации (исключая деградацию длинного чата), прогоняет `ovd-validate-review.mjs`, `ovd-check-ast-rules.mjs` и `ovd-run-tests-with-trace.mjs`, а при падении тестов передаёт `test-trace.jsonl` с требованием **Self-Debug** \[[24]\]. Лимит `MAX_ITERS` предотвращает бесконечные циклы. Провал гейтов или ненулевой выход агентского CLI внутри итерации **не** прерывает цикл — печатается сообщение, следующая итерация продолжает работу в свежем процессе. Единственное исключение — **Circuit Breaker**: вывод агента каждой итерации пишется в `.tmp/apply-iter-<N>.log`, и при маркере `SCOPE_DRIFT:` (обнаружен неучтённый потребитель контракта) цикл немедленно завершается с кодом `2`, не запуская заведомо бесполезные итерации; возобновление — только после `/openspec-update-change` и `/ovd-goldfish-review`. `SUCCESS` достигается только когда оба гейта, тесты и все чекбоксы `tasks.md` зелёные. Предпроверка до цикла (`review.xml` verdict=READY, `tasks.md` существует) остаётся блокирующей.

* `/ovd-route-task` классифицирует входящую задачу по масштабу и типу (фича или баг) и сразу направляет в нужный пайплайн.

**Пошаговая реализация:**

1. Создайте `scripts/ovd/ovd-run-apply-loop.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

CHANGE_ID="${1:?Specify change-id, e.g.: ./scripts/ovd/ovd-run-apply-loop.sh add-oauth2}"
MAX_ITERS="${MAX_ITERS:-5}"
AGENT_CMD="${AGENT_CMD:-qwen -p}"
export OPENSPEC_CHANGE="$CHANGE_ID"
if [ ! -f "openspec/changes/${CHANGE_ID}/tasks.md" ]; then
  echo "FAIL: openspec/changes/${CHANGE_ID}/tasks.md not found — check the change-id."
  exit 1
fi

if [ -f "openspec/project-checks.env" ]; then
  # shellcheck disable=SC1091
  set -a; source "openspec/project-checks.env"; set +a   # экспорт обязателен: node-гейты читают TEST_CMD из окружения
fi
# TEST_CMD может задаваться в project-checks.env — требуем его ПОСЛЕ загрузки env-файла
: "${TEST_CMD:?Set TEST_CMD (env or openspec/project-checks.env), e.g.: TEST_CMD=\"npm test\"}"

# База сравнения фиксируется ДО цикла: промежуточные git-commit агента внутри итерации
# не сбрасывают прогресс по targets.txt (иначе git diff HEAD пустел бы и цикл зацикливался)
START_REF="${BASE_REF:-$(git rev-parse HEAD 2>/dev/null || git hash-object -t tree /dev/null)}"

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
  {
    git diff --name-only "$START_REF"
    git ls-files --others --exclude-standard
  } | norm_lines
}
remaining_targets() { comm -23 <(norm_lines < "$TARGETS_FILE") <(changed_files); }

# AGENT_CMD разбивается по пробелам: аргументы с пробелами внутри кавычек
# (например --system-prompt "Be terse") НЕ поддерживаются — передавайте их
# через конфиг клиента или настройте правила разрешений заранее (Headless-примечание ниже)
read -r -a AGENT_ARGV <<< "$AGENT_CMD"

for i in $(seq 1 "$MAX_ITERS"); do
  echo "=== Iteration $i of $MAX_ITERS ($CHANGE_ID) ==="

  mkdir -p .tmp
  ITER_LOG=".tmp/apply-iter-${i}.log"

  # Компактная сводка состояния: остаток по targets.txt (идея state-репрезентаций
  # RefactorBench [60]: агенту передаётся сводное состояние изменения, а не сырой диффт).
  # sed -n '1,10p' вместо head: head закрывает пайп и при pipefail роняет скрипт (SIGPIPE)
  REMAINING=$(remaining_targets | sed -n '1,10p' | tr '\n' ' ')
  REM_COUNT=$(remaining_targets | wc -l | tr -d ' ')
  TOTAL_COUNT=$(norm_lines < "$TARGETS_FILE" | wc -l | tr -d ' ')
  echo "STATE: remaining=${REM_COUNT}/${TOTAL_COUNT} next=[${REMAINING}]"

  PROMPT="CURRENT STATE (from git-tracked ${TARGETS_FILE}): remaining=${REM_COUNT}/${TOTAL_COUNT}, next files: ${REMAINING}. If total > 10 and untouched, run ast-grep run --rewrite with -U (non-interactive) first. Execute the next unchecked item in openspec/changes/${CHANGE_ID}/tasks.md strictly according to specs/. CIRCUIT BREAKER: if implementing requires modifying ANY file not listed in ${TARGETS_FILE}, STOP immediately, print a line starting with 'SCOPE_DRIFT: <file>' and exit non-zero. On test-trace.jsonl failure, apply Self-Debug first without altering existing assertions."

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

> **Headless-режим:** скрипты вызывают агент CLI через `AGENT_CMD` (по умолчанию `qwen -p`) и передают тексты промптов со slash-именами навыков \[[43]\]. В неинтерактивном прогоне согласования отвечает некому: для целевого цикла `ovd-run-apply-loop.sh` задайте флаг авто-approval — по документации \[[43]\] это `AGENT_CMD="qwen -p --yolo"` (эквивалентно `--approval-mode yolo`); в сборках без этих флагов (проверено на qwen 1.0.0-preview.2: `--yolo`/`--approval-mode` отсутствуют, есть `--permission-mode`) используйте `AGENT_CMD="qwen -p --permission-mode bypass_permissions"` или `--dangerously-skip-permissions` — набор флагов зависит от версии, сверяйте `qwen --help`. Только в изолированной рабочей копии/worktree, поскольку `pre-commit` остаётся единственным блоком перед коммитом; либо заранее настройте правила разрешений в конфигурации Qwen Code для инструментов правки и запуска тестов \[[43]\]. Без этого согласование в цикле остаётся интерактивным — прогон делайте в живой сессии Qwen Code. **Ограничение `AGENT_CMD`:** значение разбивается на аргументы по пробелам (`read -r -a`), поэтому флаги со значениями, содержащими пробелы (например `--system-prompt "Be terse"`), передать нельзя — используйте конфиг клиента/переменные окружения CLI. Учтите (Раздел 5.6): задачи в `tasks.md` сформулированы пакетами уровня модуля, поэтому одна итерация цикла больше по объёму — при необходимости поднимите лимиты ходов/времени внутри `AGENT_CMD` (по документации \[[43]\] — `--max-session-turns` и `--max-wall-time`; в вашей сборке имена могут отличаться, сверяйте `qwen --help`), не меняя `MAX_ITERS`.

2. Сделайте скрипт исполняемым и запустите после `verdict=READY`:

```bash
chmod +x scripts/ovd/ovd-run-apply-loop.sh
TEST_CMD="npm test" TEST_JUNIT_XML="junit.xml" MAX_ITERS=5 ./scripts/ovd/ovd-run-apply-loop.sh add-oauth2

```

3. Создайте `.agents/skills/ovd-route-task/SKILL.md` и выполните обновление навыков: `openspec update` (ovd-навыки подхватываются агентами из `.agents/skills/` автоматически):

```markdown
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

**Суть.** Вместо цепочки «tool-вызов → ход модели → сырой вывод в контекст» на каждую проверку агент пишет один исполняемый скрипт, который пакетно вызывает инструменты (CLI/тулы), фильтрует результат и печатает только сжатый итог. Anthropic называет это code execution / Programmatic Tool Calling (PTC) \[[44], [45], [46]\], Cloudflare — Code Mode \[[47], [48]\], фундаментальная работа — CodeAct \[[51]\], интерактивное stateful-исполнение — I-PTC \[[50]\].

**Что делаем и почему:**

* **Экономия контекста и проходов инференса.** Anthropic: отложенная загрузка только нужных определений MCP-инструментов (progressive disclosure) снижает расход со 150 000 до 2 000 токенов (98,7%) на типичной MCP-задаче, а фильтрация/трансформация результатов в среде исполнения (пример со spreadsheet на 10 000 строк) не пускает сырые данные в контекст \[[44]\); PTC на сложных задачах — с 43 588 до 27 297 токенов (−37%) при сокращении числа API-раунд-трипов и росте точности на бенчмарке GIA с 46,5% до 51,2% \[[45]\]. Amazon Science на продакшн-нагрузке 26 528 вызовов в 19 агентах: −77,2% входных токенов (**взвешенно по вызовам**; невзвешенное среднее по 19 агентам — −9,4%, медиана −15,4%, у 3 из 19 агентов расход вырос), −21,1% латентности, +5,6 п.п. доли отвеченных запросов \[[49]\].
* **Надёжность.** Модели надёжнее пишут код под знакомые CLI, чем генерируют длинные цепочки сырых JSON-вызовов \[[47](06-istochniki.md#src-47), [51](06-istochniki.md#src-51)\); критическое условие — известные скрипту форматы вывода, поэтому контракты зафиксированы в Шаге 8 и обязательны правилом 9 `AGENTS.md`.
* **Состояние.** Сохранение промежуточных результатов (REPL-сессия, файлы-скретчпады) вместо повторного прогона сырых данных через контекст поднимает Pass Rate в multi-turn сценариях PTC-Bench (одноимённое подмножество бенчмарка; сверено с таблицей результатов [50]) с 78,1% до 87,1% (GPT-5.4) и с 69,0% до 77,1% (GPT-5.4 mini), сокращая токен-траекторию с 24K до 9–11K \[[50](06-istochniki.md#src-50)\). В нашем контуре роль состояния играют `.tmp/`-артефакты и `test-trace.jsonl` — отдельный REPL не требуется.
* **Граница безопасности.** Из сгенерированного скрипта допускаются только идемпотентные операции чтения; мутирующие и внешние операции — прямым вызовом с подтверждением (правило 8 `AGENTS.md`). Обоснование: ошибка в цикле скрипта исполняет сотни деструктивных вызовов без паузы на инференс; у Anthropic та же граница задана явно через `allowed_callers` \[[46]\], у Cloudflare — изоляцией Dynamic Workers с закрытым сетевым egress \[[48]\]. В нашем стеке роль песочницы выполняет permission-гейт клиента и `pre-commit`.

**Поддержка целевых клиентов (паттерн работает во всех шести, нативный Code Mode — не везде):**

| Клиент | Нативный Code Mode | Как реализуется контур в этом гайде |
| :--- | :--- | :--- |
| **Qwen Code** | Да: `tools.codeModeOnly: true` по официальной документации \[[52]\] (+ `tools.freeform: true` для OpenAI Responses-моделей); в preview-сборках 1.x имя настройки отличается — `tools.mode: "code_mode"` / `"repl"` (stateful REPL), сверяйте схему settings вашей сборки; обнаружение отложенных тулов через `tool_search` / `ALL_TOOLS` в `exec` \[[52], [53]\] | Скрипт вызывает встроенные тулы напрямую; каждый вызов проходит обычные permissions/hooks клиента |
| **Claude Code** | Нет отдельного CLI-инструмента; PTC (`code_execution_20260120`, `allowed_callers`) — возможность API / Agent SDK \[[45], [46]\] | Пакетирование через Bash-скрипты; PTC уместен только если `AGENT_CMD` цикла 5.5 заменён на SDK-пайплайн |
| **Codex CLI** | Не требуется: исполнение shell-команд в агентном цикле — нативное поведение (паттерн CodeAct \[[51]\]) | Пакетирование через shell |
| **OpenCode** | Да (с `1.17.14`, в V2 `v2.2.5` включён по умолчанию для MCP-тулов) | Пакетирование через shell или нативный Code Mode для MCP |
| **Factory Droid** | Нет; shell + MCP | Пакетирование через shell |
| **Pi** | Нет; минимальное ядро + extensions на TS | Пакетирование через shell |

**Пошаговая реализация (общий контур для всех клиентов).**

1. Правило поведения уже зафиксировано в `AGENTS.md` (правила 8–9 Шага 6) и в навыках `ovd-goldfish-review`, `ovd-spec-completeness`, `ovd-fix-findings` (Шаг 5): однородные read-only проверки — одним скриптом; полный дамп — в `.tmp/`; в ответ — только расхождения.

2. Минимальный пример — инвентаризация покрытия `REQ-XXX` перед верификацией средней задачи (Раздел 4.2, шаг 5). Тот же контур агент воспроизводит в любом из шести клиентов (shell) или одним скриптом внутри Code Mode Qwen Code:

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

   Скрипт идемпотентен и read-only (кроме записи в `.tmp/`). Это **лишь быстрый пре-фильтр**, не доказывающий полноту правок во всех 128 файлах: окончательным гейтом полноты служит `pre-commit` (`comm -23` по `targets.txt`, `RESIDUAL_CMD` == 0, `TYPECHECK_CMD`, `TEST_CMD`) и навык `ovd-spec-completeness`.

3. **Qwen Code (нативный режим).** Включается настройкой `tools.codeModeOnly: true` по официальной документации \[[52](06-istochniki.md#src-52)\] (для OpenAI Responses-моделей дополнительно `tools.freeform: true`). Имя настройки зависит от сборки: в preview-сборках 1.x — `tools.mode: "code_mode"` и stateful REPL `tools.mode: "repl"` (в бинаре 1.0.0-preview.2 присутствуют константы `code_mode`/`repl` и отсутствует `codeModeOnly`; в документации 0.x — наоборот) — сверяйте схему settings установленной версии. Внутри сессии сигнатуры и схемы отложенных тулов запрашиваются через `tool_search` / `ALL_TOOLS` в `exec` — это ленивое раскрытие инструментов без загрузки всех схем в контекст \[[53](06-istochniki.md#src-53)\). Отказ пользователя в вызове из скрипта не ретраят; лимиты вызовов/вывода заданы клиентом. Для headless-циклов 5.5 ничего менять не нужно: `qwen -p` использует тот же инструмент.

4. **Claude Code / Codex / OpenCode / Factory Droid / Pi.** Применяют тот же контур через утилиту `shell`/`bash`: скрипт из п. 2 исполняется одной командой. Ничего в гейты, навыки и `config.yaml` для этого добавлять не требуется — правки Шагов 5–8 клиент-агностичны.

5. **Persistent Skills (переиспользование скриптов).** Если скрипт оркестрации прошёл гейты и закрыл задачу, его финальную версию коммитят в `scripts/ovd/` (или в каталог соответствующего навыка) и ссылаются из навыка/workflow — разовая генерация превращается в детерминированный инструмент команды. Это тот же цикл, что Dynamic Workflows (Раздел 5.4) и Flywheel CodeGuard \[[20]\]; Anthropic описывает его как сохранение «навыков» написанного агентом кода \[[44]\].

**Non-goals (осознанно НЕ внедряем).**

* **Роутер `search()`/`execute()` над MCP** \[[47], [48]\]: он решает проблему раздутых MCP-схем, которой в этом стеке нет — инструменты открыты CLI-утилитами и навыками, а не MCP-серверами. Если проект всё же подключит 5+ MCP-серверов, сначала выносите их за один фасад, схемы описывайте по образцу progressive disclosure \[[44]\], и лишь затем возвращайтесь к роутеру.
* **Собственный пре-валидатор сгенерированных скриптов (AST):** в продакшне Amazon \[[49]\] именно Layer C value-grounding validator дал основной прирост надёжности (+10,2 п.п. SuccessRate против +5,9 п.п. от правила в промпте). В данном стеке мы осознанно не строим собственный AST-валидатор ради простоты: скрипты выполняются локально под permission-гейтом клиента и `pre-commit`, а синтаксис проверяется через `node --check` (Шаг 9).
* **Блокировка сетевого egress песочницы** (паттерн Dynamic Workers \[[48]\]): инфраструктурная мера Cloudflare, неприменимая к машине разработчика; вместо неё действует правило 8 (никаких mutating/внешних вызовов из скриптов).
* **Отдельный REPL-сервер и хранилище состояний**: состояния уже живут в файлах каркаса (`review.xml`, `test-trace.jsonl`, `.tmp/`), чего достаточно по данным I-PTC \[[50]\].

