#!/usr/bin/env bash
# Stop-хук Qwen Code (hooks.md, событие Stop): не даёт агенту завершить ход,
# пока детерминированные гейты стоп-точки активного change не зелёные
# (task-state — строгий режим валидатора: review.xml/specs + ready:true (open пуст, квитанции
# свежие, классы заморожены, ссылки целы); unchecked-tasks, typecheck, residual, tests; coverage
# targets.txt и ast-rules — на гейтовых стадиях конвейера /openspec-feature и в CI;
# git-хук pre-commit чисто индикаторный и ничего не блокирует — guide/05a, Шаг 8, п. 11).
# exit 2 + reason в stderr = «продолжай работать». Заявленный кап последовательных блоков — 8
# (QWEN_CODE_STOP_HOOK_BLOCK_CAP), НО в qwen 1.0.0-preview.2 переменная/кап в бинаре не найдены и
# планово-красный гейт зацикливает headless-сессию бесконечно (прогон guide/06 §6.3: propose висел
# 2,5 ч) — в автономных прогонах оборачивайте вызов в `timeout <сек>` и считайте критерием шага
# артефакты на диске, а не rc/отчёт сессии.
# Подключение — файл каркаса .qwen/settings.json (блок hooks.Stop; путь от $QWEN_PROJECT_DIR,
# иначе сессия из подкаталога не найдёт скрипт).
set -uo pipefail
cd "${QWEN_PROJECT_DIR:-.}" || exit 0               # все относительные пути ниже — от корня проекта

# Change-id: OPENSPEC_CHANGE (ручной запуск, apply-loop) → маркер .tmp/active-change
# (пишет ovd-run-apply-loop.sh; интерактивная сессия Qwen не обязана иметь OPENSPEC_CHANGE
# в окружении Stop-хука, полагаться только на env нельзя) → единственный активный change.
CHANGE_ID="${OPENSPEC_CHANGE:-}"
[ -n "$CHANGE_ID" ] || CHANGE_ID="$(sed -n '1{s/[[:space:]]//g;p}' .tmp/active-change 2>/dev/null || true)"
if [ -z "$CHANGE_ID" ]; then
  CHANGES="$(find openspec/changes -mindepth 1 -maxdepth 1 -type d 2>/dev/null | sed -E 's|.*/||' | grep -vx archive || true)"
  [ "$(printf '%s\n' "$CHANGES" | grep -c . || true)" -eq 1 ] && CHANGE_ID="$CHANGES"
fi
[ -n "$CHANGE_ID" ] || exit 0                      # нет активного change — не мешаем
# Каталог change: активный или уже перенесённый в archive/. Раньше отсутствие
# openspec/changes/<id>/ означало exit 0, и перенос каталога становился легальным обходом
# гейта: незакрытый change архивировался и Stop-хук замолкал (проверено прогоном guide/06 §6.1).
CHANGE_DIR="openspec/changes/$CHANGE_ID"
if [ ! -d "$CHANGE_DIR" ]; then
  ARCHIVED=""
  for d in openspec/changes/archive/"$CHANGE_ID" openspec/changes/archive/*-"$CHANGE_ID"; do
    [ -d "$d" ] && { ARCHIVED="$d"; break; }
  done
  [ -n "$ARCHIVED" ] || exit 0
  CHANGE_DIR="$ARCHIVED"
fi
# Резолванный change экспортируем ДО загрузки env-файла: KEEP-логика загрузчика сохраняет
# уже выставленные переменные, и OPENSPEC_CHANGE из project-checks.env не заставит валидатор
# проверять не тот change (без экспорта маркерная ветка оставляла validate-review no-op).
export OPENSPEC_CHANGE="$CHANGE_ID"

# Env-файл — значения по умолчанию; переменные реального окружения не перезатираются (см. ovd-load-env.sh).
# shellcheck disable=SC1091
source scripts/ovd/hooks/ovd-load-env.sh
_ovd_env_rc=$?

FAIL=""
GATE_LOG=".tmp/stop-gate.log"
TMP_OUT=".tmp/stop-gate-step.log"
mkdir -p .tmp
: > "$GATE_LOG"
: > "$TMP_OUT"
# log_fail <метка> — помечает провал И дописывает хвост вывода шага в GATE_LOG, чтобы агент
# получил внешний сигнал Self-Debug, а не только список меток (прежний >/dev/null его глушил).
log_fail() {
  FAIL="$FAIL $1"
  { echo "=== $1 ==="; tail -n 15 "$TMP_OUT"; } >> "$GATE_LOG"
}
# Неразобраный project-checks.env — fail-closed: иначе TYPECHECK/RESIDUAL/TEST просто
# молча не исполняются, и гейт слабее заявленного (проверено прогоном guide/06 §6.2:
# двойные кавычки со `$f` в значении раскрываются при source под set -u и обрывают загрузку).
[ "$_ovd_env_rc" -eq 0 ] || log_fail env
# Строгий --task-state: готовность (open пуст) требует готовых квитанций/классов; на середине
# apply хук и раньше не отпускал по unchecked-tasks — здесь тот же слой, плюс целостность.
node scripts/ovd/hooks/ovd-validate-review.mjs --task-state >"$TMP_OUT" 2>&1 || log_fail task-state
TASKS_FILE="$CHANGE_DIR/tasks.md"
# отсутствие tasks.md — тоже fail-closed; чекбоксы считаем ВНЕ fenced code blocks, иначе пример
# `- [ ]` внутри ``` повесил бы гейт навсегда. Провал пишем через log_fail, чтобы в .tmp/stop-gate.log
# была причина, а не только метка.
if ! [ -f "$TASKS_FILE" ]; then
  echo "missing $TASKS_FILE" > "$TMP_OUT"
  log_fail unchecked-tasks
elif awk '/^[[:space:]]*(```|~~~)/{f=!f;next} !f' "$TASKS_FILE" \
       | grep -nE '^[[:space:]]*-[[:space:]]*\[[[:space:]]\]' > "$TMP_OUT"; then
  log_fail unchecked-tasks
fi
if [ -n "${TYPECHECK_CMD:-}" ]; then
  bash -c "$TYPECHECK_CMD" >"$TMP_OUT" 2>&1 || log_fail typecheck
fi
if [ -n "${RESIDUAL_CMD:-}" ]; then
  bash -c "$RESIDUAL_CMD" >"$TMP_OUT" 2>&1
  # семантика RESIDUAL_CMD (rg/grep): exit 1 = совпадений нет (OK), 0 = остаток найден, >=2 = ошибка команды
  [ $? -eq 1 ] || log_fail residual
fi
if [ -n "${TEST_CMD:-}" ] && ! node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs >"$TMP_OUT" 2>&1; then
  log_fail tests
fi

if [ -n "$FAIL" ]; then
  echo "STOP-GATE: change '$CHANGE_ID' не завершён:$FAIL — детали в $GATE_LOG (примени Self-Debug по внешнему сигналу, AGENTS.md rule 3), затем закончи работу. Архивацию не запускай." >&2
  rm -f "$TMP_OUT"
  exit 2
fi
rm -f "$TMP_OUT" "$GATE_LOG"
exit 0
