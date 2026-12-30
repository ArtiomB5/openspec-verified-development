#!/usr/bin/env bash
# Единый резолвер BASE/START_REF — нормативная цепочка приоритета живёт только здесь
# (guide/05a, Шаг 8). Потребители: scripts/ovd/ovd-run-apply-loop.sh (START_REF),
# .qwen/workflows/openspec-feature.js (фаза B, --strict); индикаторный
# git-хук pre-commit BASE не резолвит.
# Использование (из корня репозитория):
#   BASE="$(bash scripts/ovd/hooks/ovd-resolve-base.sh <change-id> [--strict])"
#   - пустой <change-id> — пропустить шаг targets.txt (нет активного change);
#   - --strict — никогда не отдавать HEAD базой: если цепочка дошла до HEAD или
#     merge-base == HEAD, выход 1 с причиной no-base-ref (coverage относительно HEAD
#     «слепой»: файлы, закоммиченные внутри change, выпадут из diff).
# Цепочка: BASE_REF → коммит перед появлением targets.txt (его root-коммит → empty tree;
#   если merge-base с main — потомок этого коммита, берётся merge-base: merge upstream
#   не должен давать ложный coverage-дрейф на слитые чужие файлы, прогон guide/06 §6.3)
#   → merge-base с origin/main|origin/master|main|master → HEAD с предупреждением;
#   без единого коммита — empty tree. Валидацию результата (коммит либо empty tree)
#   выполняет вызывающий — у него свои сообщения FAIL.
set -uo pipefail

CHANGE_ID="${1:-}"
STRICT=""
if [ "${2:-}" = "--strict" ]; then STRICT=1; fi

if [ -n "${BASE_REF:-}" ]; then
  printf '%s\n' "$BASE_REF"
  exit 0
fi

if ! git rev-parse --verify -q HEAD >/dev/null 2>&1; then
  git hash-object -t tree /dev/null
  exit 0
fi
HEAD_SHA="$(git rev-parse HEAD)"

if [ -n "$CHANGE_ID" ]; then
  ADD="$(git log --diff-filter=A --format=%H -1 -- "openspec/changes/${CHANGE_ID}/targets.txt" 2>/dev/null | sed -n '1p' || true)"
  if [ -n "$ADD" ]; then
    # --verify -q обязателен: голый rev-parse у root-коммита печатает сам аргумент в stdout при
    # ошибке, BASE становился двухстрочным, git diff молча падал и coverage деградировал в индекс
    BASE="$(git rev-parse --verify -q "${ADD}^" 2>/dev/null || true)"
    if [ -z "$BASE" ]; then
      printf '%s\n' "$(git hash-object -t tree /dev/null)"
      exit 0
    fi
    # Merge upstream-арбитража эпика в ветку ребёнка делает coverage от pre-targets коммита слепым
    # к порядку: diff BASE→дерево ловит слитые файлы ЧУЖОГО change (прогон guide/06 §6.3 — ложный
    # SCOPE_DRIFT у orders). Если merge-base с main — потомок BASE, берём его: тогда весь upstream
    # уже в предках, а diff остаётся строго собственная работа ветки. План-коммит ПОСЛЕ merge даёт
    # merge-base предком BASE — тогда BASE не трогаем (ложного дрейфа и так нет).
    for ref in origin/main origin/master main master; do
      git rev-parse --verify -q "$ref" >/dev/null 2>&1 || continue
      MB="$(git merge-base "$ref" HEAD 2>/dev/null || true)"
      if [ -n "$MB" ] && [ "$MB" != "$BASE" ] && [ "$MB" != "$HEAD_SHA" ] \
         && git merge-base --is-ancestor "$BASE" "$MB" 2>/dev/null; then
        BASE="$MB"
      fi
      break
    done
    printf '%s\n' "$BASE"
    exit 0
  fi
fi

BASE=""
for ref in origin/main origin/master main master; do
  if git rev-parse --verify -q "$ref" >/dev/null 2>&1; then
    BASE="$(git merge-base "$ref" HEAD 2>/dev/null || true)"
    if [ -n "$STRICT" ] && [ "$BASE" = "$HEAD_SHA" ]; then
      BASE=""
      continue
    fi
    [ -n "$BASE" ] && break
  fi
done

if [ -z "$BASE" ]; then
  if [ -n "$STRICT" ]; then
    echo "no-base-ref: BASE_REF unset; commit-before-targets.txt and main/master merge-base (≠ HEAD) not found — coverage against HEAD is blind, set BASE_REF" >&2
    exit 1
  fi
  echo "WARN [base]: no main/master ref and no committed targets.txt; using HEAD as BASE (set BASE_REF)" >&2
  BASE="HEAD"
fi
printf '%s\n' "$BASE"
