#!/usr/bin/env bash
set -euo pipefail

CHANGE_ID="${1:?Specify change-id, e.g.: ./scripts/ovd/ovd-run-apply-loop.sh add-oauth2}"
export OPENSPEC_CHANGE="$CHANGE_ID"
# Маркер активного change для Stop-хука (ovd-stop-gate.sh читает его как второй источник):
mkdir -p .tmp
printf '%s\n' "$CHANGE_ID" > .tmp/active-change
trap 'rm -f .tmp/active-change' EXIT
if [ ! -f "openspec/changes/${CHANGE_ID}/tasks.md" ]; then
  echo "FAIL: openspec/changes/${CHANGE_ID}/tasks.md not found — check the change-id."
  exit 1
fi

# Env-файл — значения по умолчанию; переменные из окружения (например
# `MAX_ITERS=2 ./scripts/ovd/ovd-run-apply-loop.sh …` или CI) не перезатираются.
# Тот же загрузчик, что в stop-gate (см. ovd-load-env.sh).
# shellcheck disable=SC1091
source scripts/ovd/hooks/ovd-load-env.sh
[ $? -eq 0 ] || { echo "FAIL: cannot parse openspec/project-checks.env — переменные гейтов (TEST_CMD/TYPECHECK_CMD/RESIDUAL_CMD) не загружены; команды со \$var пишите в одинарных кавычках"; exit 1; }

# Дефолты — ПОСЛЕ загрузки env-файла: если задать их до source, KEEP-логика сочтёт их
# «заданными из окружения», и значения MAX_ITERS/AGENT_CMD из project-checks.env будут проигнорированы.
MAX_ITERS="${MAX_ITERS:-5}"
AGENT_CMD="${AGENT_CMD-qwen -p}"
[ -n "$AGENT_CMD" ] || { echo "FAIL: AGENT_CMD is empty — set a headless CLI (e.g. \"qwen -p\"); an empty argv array aborts under set -u on bash 3.2."; exit 1; }
# TEST_CMD может задаваться в project-checks.env — требуем его ПОСЛЕ загрузки env-файла
: "${TEST_CMD:?Set TEST_CMD (env or openspec/project-checks.env), e.g.: TEST_CMD=\"npm test\"}"

# База сравнения фиксируется ДО цикла: промежуточные git-commit агента внутри итерации
# не сбрасывают прогресс по targets.txt (иначе git diff HEAD пустел бы и цикл зацикливался).
# Цепочка — единый нормативный резолвер (тот же, что в фазе B конвейера).
START_REF="$(bash scripts/ovd/hooks/ovd-resolve-base.sh "$CHANGE_ID")"

# Как и BASE фазы B: START_REF обязан быть коммитом либо пустым деревом. Случайный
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

# Замороженный снимок классов — предусловие apply (P5): его создаёт явный --lock-classes
# после verdict=READY (стадия A конвейера или вручную). Без него --task-state невалиден.
if [ ! -f "openspec/changes/${CHANGE_ID}/.task-classes.json" ]; then
  echo "FAIL: missing openspec/changes/${CHANGE_ID}/.task-classes.json — run: OPENSPEC_CHANGE=${CHANGE_ID} node scripts/ovd/hooks/ovd-validate-review.mjs --lock-classes && git add openspec/changes/${CHANGE_ID}/.task-classes.json"
  exit 1
fi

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

# Обратный coverage-гейт (Circuit Breaker, AGENTS rule 10) — механика, а не только промпт:
# правка файлов вне targets.txt во время apply прерывает цикл с exit 2. Сравниваем
# ПРИРАЩЕНИЕ относительно снимка, снятого до первой итерации, а не весь дифф ветки от
# BASE: легаси-ветка с чужими коммитами после BASE иначе дала бы ложный дрейф (guide/05b).
# Из каталога сравнения исключены ВСЕ каталоги openspec/changes/ (артефакты своего и чужих
# change: слитые артефакты детей / merge арбитража эпика не дрейф ребёнка — прогон guide/06 §6.3)
# и привязки AST — их apply правит по штатным правилам 5 и 6.
SCOPE_ALLOW='^openspec/changes/|^openspec/ast-rules/'
SCOPE_BASE=".tmp/apply-scope-${CHANGE_ID}.base"
scope_now() { changed_files | { grep -vE "$SCOPE_ALLOW" || true; }; }
scope_snapshot() { scope_now > "$SCOPE_BASE"; TARGETS_HASH="$(git hash-object "$TARGETS_FILE")"; }
drift_check() {
  scope_now > ".tmp/apply-scope-${CHANGE_ID}.now"
  # Разрешены: файлы из targets.txt (ради них apply и запущен) + всё, что было изменено
  # ДО старта цикла (снимок scope_snapshot).
  ALLOW_SET=".tmp/apply-scope-${CHANGE_ID}.allow"
  { norm_lines < "$TARGETS_FILE"; cat "$SCOPE_BASE" 2>/dev/null; } | LC_ALL=C sort -u | grep -v '^$' > "$ALLOW_SET" || true
  DRIFT=$(comm -13 "$ALLOW_SET" ".tmp/apply-scope-${CHANGE_ID}.now" | grep -v '^$' || true)
  [ -z "$DRIFT" ] || { echo "SCOPE_DRIFT (mechanical): вне targets.txt изменены или созданы файлы:"; printf '%s\n' "$DRIFT" | sed -n '1,10p'; return 1; }
  if [ "$(git hash-object "$TARGETS_FILE")" != "$TARGETS_HASH" ]; then
    echo "SCOPE_DRIFT (mechanical): $TARGETS_FILE изменён во время apply — границы правки расширяют не в apply, а через /openspec-update-change + /ovd-goldfish-review."
    return 1
  fi
  return 0
}

# AGENT_CMD разбивается по пробелам: аргументы с пробелами внутри кавычек
# (например --system-prompt "Be terse") НЕ поддерживаются — передавайте их
# через конфиг клиента или настройте правила разрешений заранее (см. Раздел 7.4 и источник 43)
read -r -a AGENT_ARGV <<< "$AGENT_CMD"

# Снимок области — ДО первой итерации: всё, что было изменено до старта цикла (план,
# ревью, легаси-дифф ветки), в дрейф не засчитывается.
scope_snapshot

for i in $(seq 1 "$MAX_ITERS"); do
  echo "=== Iteration $i of $MAX_ITERS ($CHANGE_ID) ==="

  mkdir -p .tmp
  ITER_LOG=".tmp/apply-iter-${i}.log"

  # Компактная сводка состояния: остаток по targets.txt (идея state-репрезентаций
  # RefactorBench [60]: агенту передаётся сводное состояние изменения, а не сырой дифф).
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

  PROMPT="${BASE_HINT}CURRENT STATE (from git-tracked ${TARGETS_FILE}): remaining=${REM_COUNT}/${TOTAL_COUNT}, next files: ${REMAINING}. If total > 10 and untouched, pilot the ast-grep pattern on 3-5 files (one negative must-not-match control), then run ast-grep run --rewrite with -U (non-interactive) and re-run typecheck+tests. Execute the next unchecked item in openspec/changes/${CHANGE_ID}/tasks.md strictly according to specs/. In tasks.md change ONLY checkbox states and Coverage Map statuses; never delete tests and never weaken existing assertions. After ticking a task's checkbox, record its verification receipt: node scripts/ovd/hooks/ovd-receipts.mjs --change ${CHANGE_ID} --task <id> --record --command '<argv without shell metachars>' (docs-class tasks need no receipt). CIRCUIT BREAKER: if implementing requires modifying ANY file not listed in ${TARGETS_FILE}, STOP immediately, print a line starting with 'SCOPE_DRIFT: <file>' and exit non-zero; do NOT edit ${TARGETS_FILE} or ${CHANGE_ID}/proposal.md yourself to widen the scope — that escalation belongs to /openspec-update-change + /ovd-goldfish-review. This loop additionally aborts mechanically (exit 2) when files outside ${TARGETS_FILE} change or when ${TARGETS_FILE} itself changes after this loop started. On test-trace.jsonl failure, apply Self-Debug first without altering existing assertions."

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

  # Механический Circuit Breaker: агент мог не напечатать маркер (или молча расширить план),
  # но факты из git видны всегда. Прерываем цикл, а не продолжаем с раздутым targets.txt.
  if ! drift_check; then
    echo "ABORT: unaccounted scope detected during apply. Расширьте план через /openspec-update-change, прогоните /ovd-goldfish-review до READY и перезапустите цикл."
    exit 2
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
  # Строгий --task-state: открытые задачи — штатная причина GATES_OK=0 в средних итерациях;
  # на последней (все чекбоксы закрыты, квитанции записаны) обязан выйти 0.
  node scripts/ovd/hooks/ovd-validate-review.mjs --task-state >/dev/null || { echo "task-state gate failed — детали: node scripts/ovd/hooks/ovd-validate-review.mjs --task-state"; GATES_OK=0; }
  # без флага = warn-режим вне CI: дрейф привязки AST посреди цикла только печатается
  # (строка DRIFT ниже по выводу), блокирует же его CI (--strict) и гейт стадии B в /openspec-feature
  node scripts/ovd/hooks/ovd-check-ast-rules.mjs || { echo "ast-rules gate failed — see DRIFT/FAIL lines above."; GATES_OK=0; }
  if [ -n "${TYPECHECK_CMD:-}" ]; then
    bash -c "$TYPECHECK_CMD" || { echo "TYPECHECK_CMD failed."; GATES_OK=0; }
  fi

  TESTS_RAN=0
  if [ "$GATES_OK" = 1 ]; then
    TESTS_RAN=1
    if node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs \
       && ! awk '/^[[:space:]]*(```|~~~)/{f=!f;next} !f' "openspec/changes/${CHANGE_ID}/tasks.md" | grep -qE '^[[:space:]]*-[[:space:]]*\[[[:space:]]\]'; then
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
