#!/usr/bin/env bash
# scripts/ovd/hooks/ovd-run-residual.sh — argv-вызываемая обёртка над RESIDUAL_CMD.
#
# Зачем: квитанция (`ovd-receipts.mjs --record --command`) исполняет команду строго как argv,
# без шелла — регулярка `RESIDUAL_CMD` (`rg -q "base \* \(pct / 100\);"`) в таком виде не
# передаётся: аргументы разбиваются по пробелам, метасимволы запрещены. Без обёртки задача
# класса `check:local` получает квитанцию от любой другой команды — то есть квитанция
# подтверждает не проверку, а факт записи.
#
# Контракт вывода: 0 = остатка нет (изменение готово), 1 = остаток найден, >=2 = ошибка
# команды или окружения (нет RESIDUAL_CMD, нет rg) — это не «чисто» (guide/05a, Шаг 8, п. 13).
#
# Нормализация: сама `RESIDUAL_CMD` живёт по семантике rg/grep (0 = совпадения есть,
# 1 = совпадений нет), а квитанция (`ovd-receipts.mjs --record`) считает успехом только
# exit 0. Без адаптера задача `check:local` не может получить честную квитанцию: запись
# резидуальной проверки всегда выглядела бы провалом (проверено прогоном маршрута §6.1).
# Здесь коды меняются местами; `RESIDUAL_CMD` для шелл-потребителей (stop-gate, стадия B,
# rule 5 `AGENTS.md`) остаётся с прежней семантикой.
set -uo pipefail

cd "${QWEN_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}" || exit 2
# shellcheck disable=SC1091
source scripts/ovd/hooks/ovd-load-env.sh
: "${RESIDUAL_CMD:?FAIL: set RESIDUAL_CMD (env or openspec/project-checks.env)}"
command -v rg >/dev/null 2>&1 || { echo "FAIL: rg not found in PATH — RESIDUAL_CMD requires ripgrep" >&2; exit 2; }

bash -c "$RESIDUAL_CMD"
rc=$?
case "$rc" in
  0) echo "RESIDUAL: старая форма всё ещё в коде — $RESIDUAL_CMD" >&2; exit 1 ;;
  1) exit 0 ;;
  *) echo "FAIL: RESIDUAL_CMD errored (rc=$rc) — это не «остатка нет»: ${RESIDUAL_CMD:0:120}" >&2; exit "$rc" ;;
esac
