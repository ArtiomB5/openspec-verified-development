#!/usr/bin/env bash
# scripts/ovd/hooks/ovd-load-env.sh — подключается через `source` БЕЗ аргументов.
# Env-файл задаёт значения ПО УМОЛЧАНИЮ: переменные, уже выставленные в окружении
# вызывающего (CI, разовая самопроверка `TYPECHECK_CMD=true bash …`), НЕ перезатираются —
# голый `source` вернул бы в окружение значения из файла, и гейт исполнил бы не ту команду.
# set -a обязателен: node-гейты (ovd-run-tests-with-trace.mjs) читают TEST_CMD и др. из окружения.
# Путь берётся из переменной OVD_ENV_FILE, а НЕ из $1: при `source` позиционные параметры
# наследуются от вызывающего скрипта (ovd-run-apply-loop.sh передал бы сюда свой change-id).
# Окончания CRLF: на Windows без .gitattributes project-checks.env может быть \r\n, а голый
# `source` оставил бы хвостовой \r в значениях TEST_CMD/TYPECHECK_CMD и сломал `bash -c`. Файл
# предварительно копируется без \r. Пользовательский OVD_ENV_FILE не затирается: unset делаем
# только если путь подставили сами (значения под `set -euo pipefail` — через if, не `&&`).
_ovd_env_provided=0
if [ -z "${OVD_ENV_FILE+set}" ]; then
  OVD_ENV_FILE="openspec/project-checks.env"
else
  _ovd_env_provided=1
fi
if [ -f "$OVD_ENV_FILE" ]; then
  _ovd_keep=""
  _ovd_src="$OVD_ENV_FILE"
  if _ovd_tmp="$(mktemp)"; then
    tr -d '\r' < "$OVD_ENV_FILE" > "$_ovd_tmp"
    _ovd_src="$_ovd_tmp"
    unset _ovd_tmp
  fi
  while IFS= read -r _ovd_line || [ -n "$_ovd_line" ]; do
    _ovd_line="${_ovd_line#"${_ovd_line%%[![:space:]]*}"}"     # убрать ведущие пробелы
    case "$_ovd_line" in ''|'#'*) continue ;; esac
    _ovd_line="${_ovd_line#export }"                          # поддержать форму `export KEY=VAL`
    _ovd_key="${_ovd_line%%=*}"; _ovd_key="${_ovd_key//[[:space:]]/}"
    case "$_ovd_key" in ''|*[!A-Za-z0-9_]*|[0-9]*) continue ;; esac
    if declare -p "$_ovd_key" >/dev/null 2>&1; then            # ключ уже в окружении (эквивалент ${VAR+set}) → запоминаем значение
      eval "_OVD_KEEP_${_ovd_key}=$(printf '%q' "${!_ovd_key}")"   # %q — безопасный round-trip (bash ≥ 3.2)
      _ovd_keep="$_ovd_keep $_ovd_key"
    fi
  done < "$_ovd_src"
  # Parse-ошибку `source` под `set -e` (особенно bash 3.2 на macOS) не перехватить через `||` —
  # шелл умирает до очистки temp-файла. Временно снимаем errexit, забираем код, чистим temp,
  # затем восстанавливаем errexit и ниже пробрасываем ошибку.
  case $- in *e*) _ovd_ee=1 ;; *) _ovd_ee=0 ;; esac
  set +e
  set -a; source "$_ovd_src"; _ovd_rc=$?; set +a               # значения из файла (без \r) — как дефолты
  if [ "$_ovd_ee" = 1 ]; then set -e; fi
  unset _ovd_ee
  if [ "$_ovd_src" != "$OVD_ENV_FILE" ]; then rm -f "$_ovd_src"; fi
  if [ "$_ovd_rc" -ne 0 ]; then
    unset _ovd_keep _ovd_line _ovd_key _ovd_snap _ovd_src _ovd_env_provided
    return "$_ovd_rc" 2>/dev/null || exit "$_ovd_rc"           # ошибка в env-файле: temp уже удалён, пробрасываем код
  fi
  unset _ovd_rc
  for _ovd_key in $_ovd_keep; do
    _ovd_snap="_OVD_KEEP_${_ovd_key}"
    export "${_ovd_key}=${!_ovd_snap}"                         # вернуть значение из окружения
    unset "$_ovd_snap"
  done
  unset _ovd_keep _ovd_line _ovd_key _ovd_snap _ovd_src
fi
if [ "$_ovd_env_provided" = 0 ]; then unset OVD_ENV_FILE; fi
unset _ovd_env_provided
