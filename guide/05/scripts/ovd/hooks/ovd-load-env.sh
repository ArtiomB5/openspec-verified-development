#!/usr/bin/env bash
# scripts/ovd/hooks/ovd-load-env.sh — подключается через `source` БЕЗ аргументов.
# Env-файл задаёт значения ПО УМОЛЧАНИЮ: переменные, уже выставленные в окружении
# вызывающего (CI, разовая самопроверка `TYPECHECK_CMD=true bash …`), НЕ перезатираются:
# иначе загрузка вернула бы в окружение значения из файла, и гейт исполнил бы не ту команду.
# «Уже выставлена» включает пустое значение (эквивалент ${VAR+set}): пустая строка в
# окружении глушит файл — осознанный контракт (пустая = выставленная вручную).
#
# ФАЙЛ ПАРСИТСЯ, А НЕ ИСТОЧНИКУЕТСЯ (source). Значение — литерал в одну строку,
# с одного слоя внешних кавычек (и минимальным unescape `\"` `\\` `\$` `` \` `` внутри
# двойных). причин две, обе пойманы прогонами guide/06:
#  1) `source` раскрывает `$var` в значении ПРИ ЗАГРУЗКЕ: `TYPECHECK_CMD="bash -c '... \"$f\" ...'"`
#     под `set -u` вызывающего убивает весь гейт-шелл (`set +e` не спасает: unbound — фатален,
#     а `source` исполняется в том же шелле), а без `set -u` тихо подставляет пустоту —
#     сломанная команда доживает до исполнения («tmp.XXXX: line 1: f: unbound variable»,
#     прогоны §6.1 и §6.2). После парсинга `$f` доживает до `bash -c "$TYPECHECK_CMD"`
#     и раскрывается там, где и должен.
#  2) exec-семантика `source` позволяет env-файлу выполнить что угодно — а это конфиг из
#     репозитория, который читает каждый Stop-хук.
# Путь берётся из переменной OVD_ENV_FILE, а НЕ из $1: при `source` позиционные параметры
# наследуются от вызывающего скрипта (ovd-run-apply-loop.sh передал бы сюда свой change-id).
# CRLF снимаются через tr перед разбором (Windows без .gitattributes).
# Поддерживается форма `export KEY=VAL` и комментарии с новой строки; inline-комментарии
# после значения НЕ поддерживаются (в отличие от `source`) — переносите на свою строку.
_ovd_env_provided=0
if [ -z "${OVD_ENV_FILE+set}" ]; then
  OVD_ENV_FILE="openspec/project-checks.env"
else
  _ovd_env_provided=1
fi
if [ -f "$OVD_ENV_FILE" ]; then
  _ovd_src="$OVD_ENV_FILE"
  if _ovd_tmp="$(mktemp 2>/dev/null)"; then
    if tr -d '\r' < "$OVD_ENV_FILE" > "$_ovd_tmp"; then _ovd_src="$_ovd_tmp"; else rm -f "$_ovd_tmp"; fi
  fi
  unset _ovd_tmp 2>/dev/null || true
  while IFS= read -r _ovd_line || [ -n "$_ovd_line" ]; do
    _ovd_line="${_ovd_line#"${_ovd_line%%[![:space:]]*}"}"     # убрать ведущие пробелы
    case "$_ovd_line" in ''|'#'*) continue ;; esac
    case "$_ovd_line" in *=*) ;; *) continue ;; esac
    _ovd_line="${_ovd_line#export }"                          # поддержать форму `export KEY=VAL`
    _ovd_key="${_ovd_line%%=*}"; _ovd_key="${_ovd_key//[[:space:]]/}"
    case "$_ovd_key" in ''|*[!A-Za-z0-9_]*|[0-9]*) continue ;; esac
    _ovd_val="${_ovd_line#*=}"
    _ovd_val="${_ovd_val#"${_ovd_val%%[![:space:]]*}"}"       # ведущие пробелы значения
    _ovd_q=""
    # внешние кавычки снимаем ПЕРВЫМИ (до хвостовой обрезки: за закрывающей кавычкой
    # могут быть пробелы, а внутри "... .done'" кавычка не последняя — слепой trim
    # съедал её, и команда уезжала с незакрытым ', проверено юнит-прогоном fix-теста)
    case "$_ovd_val" in
      \"*)
        _ovd_q='"'
        _ovd_val="${_ovd_val:1}"
        case "$_ovd_val" in *\\) _ovd_val="${_ovd_val%\\}"; ;; esac   # незакрытый \" в конце строки (редкость)
        _ovd_val="${_ovd_val%\"}"
        ;;
      \'*)
        _ovd_q="'"
        _ovd_val="${_ovd_val:1}"
        _ovd_val="${_ovd_val%\'}"
        ;;
    esac
    if [ "$_ovd_q" = '"' ]; then
      # один слой unescape: \", \\, \$, \` → буквально ", \, $, `
      _ovd_val="$(printf '%s' "$_ovd_val" | sed -e 's/\\\(["\\$`]\)/\1/g')"
    fi
    unset _ovd_q
    _ovd_val="${_ovd_val%"${_ovd_val##*[![:space:]]}"}"       # хвостовые пробелы значения
    # уже выставленная (в т.ч. пустая, в т.ч. неэкспортированная) переменная — не трогаем
    if [ -n "${!_ovd_key+set}" ] || declare -p "$_ovd_key" >/dev/null 2>&1; then
      unset _ovd_val
      continue
    fi
    export "${_ovd_key}=${_ovd_val}"
    unset _ovd_val
  done < "$_ovd_src"
  if [ "$_ovd_src" != "$OVD_ENV_FILE" ]; then rm -f "$_ovd_src"; fi
  unset _ovd_src
fi
if [ "$_ovd_env_provided" = 0 ]; then unset OVD_ENV_FILE; fi
unset _ovd_env_provided _ovd_key _ovd_line
return 0 2>/dev/null || true
