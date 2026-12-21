#!/usr/bin/env bash
# Stop-хук Qwen Code (hooks.md, событие Stop): не даёт агенту завершить ход,
# пока детерминированные гейты активного change не зелёные.
# exit 2 + reason в stderr = «продолжай работать»; cap повторных блоков — 8
# (QWEN_CODE_STOP_HOOK_BLOCK_CAP), после него ход завершается принудительно.
# Подключение — в settings.json (путь от $QWEN_PROJECT_DIR, иначе сессия из подкаталога не найдёт скрипт):
# {"hooks":{"Stop":[{"hooks":[{"type":"command","command":"bash \"$QWEN_PROJECT_DIR/scripts/ovd/hooks/ovd-stop-gate.sh\""}]}]}}
set -uo pipefail
cd "${QWEN_PROJECT_DIR:-.}" || exit 0               # все относительные пути ниже — от корня проекта

CHANGE_ID="${OPENSPEC_CHANGE:-}"
[ -n "$CHANGE_ID" ] || exit 0                      # нет активного change — не мешаем
[ -d "openspec/changes/$CHANGE_ID" ] || exit 0

FAIL=""
node scripts/ovd/hooks/ovd-validate-review.mjs >/dev/null 2>&1 || FAIL="$FAIL validate-review"
if [ -f "openspec/changes/$CHANGE_ID/tasks.md" ] \
   && grep -qE '^[[:space:]]*-[[:space:]]*\[[[:space:]]\]' "openspec/changes/$CHANGE_ID/tasks.md"; then
  FAIL="$FAIL unchecked-tasks"
fi
if [ -n "${TEST_CMD:-}" ] && ! node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs >/dev/null 2>&1; then
  FAIL="$FAIL tests"
fi

if [ -n "$FAIL" ]; then
  echo "STOP-GATE: change '$CHANGE_ID' не завершён:$FAIL — примени Self-Debug по внешнему сигналу (AGENTS.md rule 3), затем закончи работу. Архивацию не запускай." >&2
  exit 2
fi
exit 0
