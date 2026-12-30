#!/usr/bin/env bash
# scripts/ovd/hooks/ovd-check-scope.sh — блокирующая сверка границ правки (targets.txt)
# с рабочим деревом ОТДЕЛЬНО от конвейера /openspec-feature и apply-loop.
#
# Зачем: нормативный двусторонний coverage (targets ⊆ изменённое и изменённое ⊆ targets)
# исполняли только стадия B конвейера и ovd-run-apply-loop.sh. На маршруте guide/06 §6.1
# (1–2 файла, ручный прогон, без конвейера) их никто не запускает, и правка файла вне
# targets.txt не ловилась ничем — Stop-хук и индикаторный pre-commit проходили с exit 0
# (проверено полным прогоном). Скрипт даёт этому один вызов.
#
# Контракт вывода (guide/05a, Шаг 8, п. 13):
#   exit 0 — дрейфа нет (в т.ч. `--changed-only`: пусто в stdout)
#   exit 2 — SCOPE_DRIFT (mechanical): список Untouched/Unplanned в stdout
#   exit 1 — ошибка использования/окружения (нет change, нет targets.txt, не git-репозиторий,
#            неразрешённая база) — это НЕ вердикт « чисто »
#
# Нормализация списков, база (`ovd-resolve-base.sh`) и исключения (каталог самого change +
# ast-rules) — те же, что в ovd-run-apply-loop.sh: расхождение наборов дало бы два разных
# ответа на один и тот же дифф.
#
# --changed-only — только обратное направление (изменённое ⊆ targets), список путей в stdout,
# коды выхода 0/1 вместо 2/0. Нужен индикаторному pre-commit: хук не имеет права блокировать
# коммит и печатает по этому списку NOTE.
set -uo pipefail

MODE="full"
if [ "${1:-}" = "--changed-only" ]; then MODE="changed-only"; shift; fi
CHANGE_ID="${1:-}"
[ -n "$CHANGE_ID" ] || { echo "usage: ovd-check-scope.sh [--changed-only] <change-id>" >&2; exit 1; }

git rev-parse --show-toplevel >/dev/null 2>&1 || { echo "FAIL: not a git repository" >&2; exit 1; }
[ "$(pwd -P)" = "$(git rev-parse --show-toplevel 2>/dev/null | xargs -I{} sh -c 'cd "{}" && pwd -P')" ] || {
  echo "FAIL: run ovd-check-scope.sh from the repository root" >&2; exit 1; }

CHANGE_DIR="openspec/changes/$CHANGE_ID"
[ -d "$CHANGE_DIR" ] || {
  for d in openspec/changes/archive/"$CHANGE_ID" openspec/changes/archive/*-"$CHANGE_ID"; do [ -d "$d" ] && { CHANGE_DIR="$d"; break; }; done
}
TARGETS="$CHANGE_DIR/targets.txt"
[ -f "$TARGETS" ] || { echo "FAIL: missing $TARGETS — границы правки не зафиксированы (AGENTS.md rule 1)" >&2; exit 1; }
# Тот же класс-признак, что в apply-loop: цели сверяются через git, игнорируемый targets.txt
# означает, что гейт слепой, а не «чисто».
git check-ignore -q "$TARGETS" 2>/dev/null && { echo "FAIL: $TARGETS is git-ignored — coverage gate cannot trust it" >&2; exit 1; }

BASE="$(bash scripts/ovd/hooks/ovd-resolve-base.sh "$CHANGE_ID" 2>/dev/null)" || BASE=""
[ -n "$BASE" ] || { echo "FAIL: cannot resolve BASE for '$CHANGE_ID' (set BASE_REF) — это не «дрейфа нет»" >&2; exit 1; }
git rev-parse --verify -q "${BASE}^{commit}" >/dev/null 2>&1 || { echo "FAIL: BASE is not a commit: $BASE" >&2; exit 1; }

norm_lines() { sed -e 's/\r$//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' | { grep -vE '^(#|$)' || true; } | LC_ALL=C sort -u; }

# Рабочее дерево + untracked относительно BASE; все каталоги openspec/changes/ и привязки AST
# apply правит по штатным правилам 5 и 6, они не дрейф (проверено прогоном guide/06 §6.3:
# merge арбитража эпика / слитые артефакты детей давали ложный SCOPE_DRIFT на чужих
# change-каталогах, когда план-коммит ребёнка предшествовал merge). Компромисс исключения всего
# openspec/changes/: ручная правка ЧУЖОГО change-каталога здесь не видна — её держат валидатор
# (рассинхрон review.xml/evidence чужого change) и ревью дифа.
# `openspec/specs/` — выход синхронизации дельт (шаг архивации): он появляется в дереве именно при закрытии change.
changed_files() {
  {
    git -c core.quotePath=false diff --name-only "$BASE"
    git -c core.quotePath=false ls-files --others --exclude-standard
  } | norm_lines | { grep -vE '^openspec/changes/|^openspec/ast-rules/|^openspec/specs/' || true; }
}

TARGETS_SET="$(norm_lines < "$TARGETS")"
CHANGED_SET="$(changed_files)"

UNTUCHED=$(LC_ALL=C comm -23 <(printf '%s\n' "$TARGETS_SET") <(printf '%s\n' "$CHANGED_SET") | grep -v '^$' || true)
UNPLANNED=$(LC_ALL=C comm -13 <(printf '%s\n' "$TARGETS_SET") <(printf '%s\n' "$CHANGED_SET") | grep -v '^$' || true)

if [ "$MODE" = "changed-only" ]; then
  [ -z "$UNPLANNED" ] || { printf '%s\n' "$UNPLANNED"; exit 1; }
  exit 0
fi

if [ -n "$UNTUCHED" ] || [ -n "$UNPLANNED" ]; then
  echo "SCOPE_DRIFT (mechanical): change '$CHANGE_ID', база $BASE"
  if [ -n "$UNTUCHED" ]; then
    echo "  цели targets.txt не изменены:"
    while IFS= read -r f; do [ -n "$f" ] && echo "    $f"; done <<< "$UNTUCHED"
  fi
  if [ -n "$UNPLANNED" ]; then
    echo "  изменено вне targets.txt:"
    while IFS= read -r f; do [ -n "$f" ] && echo "    $f"; done <<< "$UNPLANNED"
  fi
  echo "  Правка границ — через /openspec-update-change + ревью до READY (AGENTS.md rule 10),"
  echo "  а не редактором внутри apply. Автономный прогон: /openspec-feature $CHANGE_ID"
  exit 2
fi
echo "SCOPE OK: change '$CHANGE_ID' — цели тронуты, незапланированных файлов нет"
exit 0
