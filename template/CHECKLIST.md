# Чеклист: всё ли установлено и настроено

Проверки выполняются **из корня проекта** (каталога, куда скопирован каркас; здесь — `template/`).
Каждый пункт: команда → ожидаемый вывод → что делать при расхождении.

## 0. Одним скриптом

```bash
cd "$(git rev-parse --show-toplevel)/template" 2>/dev/null || cd "$(git rev-parse --show-toplevel)"
mkdir -p .tmp   # каталог в .gitignore, но git не хранит пустые папки — после clone его нет
{
  echo "--- версии ---"
  node -v; git --version; openspec --version; ocr --version | head -1
  rg --version | head -1; ast-grep --version | head -1; xmllint --version 2>&1 | head -1
  playwright-cli --version; python3 --version; jq --version
  command -v lake >/dev/null && lake --version | head -1 || echo "lake: не установлен (нужен только /qa-check lean)"
  echo "--- синтаксис гейтов ---"
  for f in ovd-validate-review ovd-check-ast-rules ovd-run-tests-with-trace ovd-check-context-rot; do
    node --check "scripts/ovd/hooks/$f.mjs" && echo "ok $f"
  done
  bash -n scripts/ovd/hooks/pre-commit scripts/ovd/ovd-run-apply-loop.sh scripts/ovd/hooks/ovd-stop-gate.sh && echo "ok bash"
  echo "--- схема и шаблон review.xml ---"
  xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd openspec/schemas/intent-driven/templates/review.xml
  echo "--- openspec ---"
  openspec schema validate intent-driven | tail -1
  openspec validate --all | tail -2
  echo "--- хуки git ---"
  git config core.hooksPath
} 2>&1 | tee .tmp/verify-$(date +%F).txt
```

`.tmp/` уже в `.gitignore` — дамп не попадает в коммит.

## 1. Внешние инструменты

| Проверка | Команда | Ожидаемый результат |
| :--- | :--- | :--- |
| Node.js | `node -v` | ≥ `v22.20.0` |
| Git | `git --version` | ≥ `2.41` (нужен `open-code-review`) |
| OpenSpec | `openspec --version` | ровно `2.4.1` — другие версии не верифицированы гайдом |
| Open CodeReview | `ocr --version` | печатает `open-code-review v…` |
| ripgrep | `rg --version \| head -1` | печатает версию |
| ast-grep | `ast-grep --version \| head -1` | печатает версию. На Linux **не** полагаться на `sg` — имя занято `shadow-utils` |
| libxml2 | `xmllint --version 2>&1 \| head -1` | `using libxml version …` |
| Playwright CLI | `playwright-cli --version` | `0.1.27` (или новее; проверено на 0.1.27) |
| Google Chrome | `ls /Applications/Google\ Chrome.app` (macOS) | системный Chrome для `--browser=chrome --headed` |
| python3 / jq | `python3 --version`, `jq --version` | `Python 3.11+`, `jq-…` (нужны `code-proof`) |
| elan / Lean (опционально) | `lake --version` | нужен только для `/qa-check lean`; `breeze` офлайн после установки, `flight` требует сеть для Lake |

Если чего-то нет — команды установки в README (раздел «Требования») и в `guide/03-vnedrenie.md`, Шаг 1.

## 2. Целостность файлов каркаса

```bash
for p in AGENTS.md QWEN.md THREAT-MODEL.md .gitignore \
         openspec/config.yaml openspec/project-checks.env.example \
         openspec/schemas/intent-driven/schema.yaml \
         openspec/schemas/intent-driven/templates/review.xml \
         scripts/ovd/hooks/pre-commit scripts/ovd/hooks/ovd-review.xsd scripts/ovd/hooks/ovd-stop-gate.sh \
         .qwen/agents/goldfish-reviewer.md .qwen/fork-profiles/ro-research.md .qwen/workflows/openspec-feature.js \
         scripts/ovd/ovd-run-apply-loop.sh docs/openspec_intent_driven_lsp_guide.md \
         .agents/skills/qa-check/SKILL.md .agents/skills/playwright-cli/SKILL.md .agents/skills/code-proof/SKILL.md; do
  [ -e "$p" ] && echo "ok  $p" || echo "MISSING  $p"
done
```

- [ ] `openspec/project-checks.env` создан из `.example` (`cp openspec/project-checks.env.example openspec/project-checks.env`) и заполнен: `TYPECHECK_CMD` и `TEST_CMD` обязательны (в CI их отсутствие = FAIL), `BASE_REF` обязателен в CI.
- [ ] `QWEN.md` — **симлинк** на `AGENTS.md` (`ls -l QWEN.md`), а не копия: один источник правил.
- [ ] `.gitignore` содержит `.tmp/`, `test-trace*.jsonl`, `junit.xml`, `baseline.json` и корневые страховочные паттерны отчётов `security-audit` (`/findings.json`, `/review-result.json`, `/review.sarif`, `/audit.sarif` и др. — см. Шаг 8 руководства).
- [ ] `.gitignore` содержит QA/Lean-правила: `.code-proof/`, `.lake/`, `lake-packages/`, `.playwright-cli/`, `.qwen/tmp/`, `qa-explore/auth-*.json`, `qa-explore/screenshots/`, `.tmp/qa-explore/` (найти: `grep -nE 'code-proof|lake|playwright-cli|qa-explore|qwen/tmp' .gitignore`). Отчёты `qa-explore/reports/*.md` не игнорируются — это коммитируемое evidence.
- [ ] `openspec/changes/` и `openspec/specs/` существуют (могут быть пустыми, только `README.md`).

## 3. Инициализация и конфигурация OpenSpec

- [ ] `openspec init --scope project --tools qwen,gemini,opencode,claude,codex` выполнен: в `.agents/skills/.openspec-target` перечислены цели:
  ```bash
  cat .agents/skills/.openspec-target   # claude own-files / codex / gemini / opencode / qwen own-files
  ```
- [ ] `openspec update` выполнен без предупреждений о YAML (вывод команды чистый).
- [ ] Профиль включает `verify` и `bulk-archive`:
  ```bash
  openspec config list | grep -E 'profile|workflows' | head -3
  # profile: custom; workflows: …, bulk-archive, verify
  ```
  `verify` / `bulk-archive` — это **навыки**, а не команды CLI: в `openspec --help` их нет. Проверка установки — наличие `.agents/skills/openspec-verify-change/` и `.agents/skills/openspec-bulk-archive-change/` (§4).
- [ ] `openspec validate --all` → `✓ config/lifecycle`, `Totals: 1 passed, 0 failed`.
- [ ] Скаляры правил с `: ` внутри значения не распались на ключ/значение (иначе `openspec update` молча теряет правило). Смотрим и кавычки, и «хвост»:
  ```bash
  grep -nE '^\s*-\s*"[^"]*: ' openspec/config.yaml   # закавыченные скаляры; вывод команды — источник истины (сейчас 8 строк)
  grep -nE '^\s*-\s+[^"'\''#]*: ' openspec/config.yaml | grep -vE 'on:|action:|mode:|title:'   # незакавыченные текстовые правила
  ```
  В текущем `config.yaml` обе команды дают ожидаемый результат: 8 закавыченных скаляров с `: ` (плюс одна строка, где `: ` стоит после экранированных `\"` и в этот шаблон не попадает — проверьте `grep -n '\\"' openspec/config.yaml`) и ноль незакавыченных текстовых правил (строки `- on: change.apply.before` / `- on: change.archive.before` исключены — это легальные ключи `lifecycle.triggers`, а не дефект). Фиксированные номера строк не сверяйте: после правок конфига они меняются, критерий — вывод команд.

## 4. Навыки

- [ ] `.agents/skills/` — **21** каталог: 9 × `openspec*`, 6 × `ovd-*`, `qa-check`, `codeguard`, `security-audit`, `open-code-review-delegate`, `playwright-cli`, `code-proof`.
  ```bash
  ls .agents/skills | wc -l
  ```
- [ ] `.qwen/skills/` и `.claude/skills/` — по **9 симлинков** `openspec*` → `../../.agents/skills/…`, все разрешаются:
  ```bash
  find .qwen/skills .claude/skills -maxdepth 1 -type l ! -exec test -e {} \; -print   # пусто = все живые
  ```
- [ ] Каждый навык содержит `SKILL.md`:
  ```bash
  for d in .agents/skills/*/; do [ -f "$d/SKILL.md" ] || echo "no SKILL.md: $d"; done
  ```
- [ ] Внешние навыки соответствуют задокументированным коммитам апстримов (`docs/third-party-skills.md`): `codeguard` 24 файла, `security-audit` 81, `open-code-review-delegate` 1, `code-proof` 2415 (только lane `breeze`/`flight`, тяжёлый третий lane исключён), `playwright-cli` 11.
  ```bash
  find .agents/skills/codeguard -type f | wc -l
  find .agents/skills/security-audit -type f | wc -l
  find .agents/skills/open-code-review-delegate -type f | wc -l
  find .agents/skills/code-proof -type f | wc -l
  find .agents/skills/playwright-cli -type f | wc -l
  test -f .agents/skills/code-proof/breeze/BREEZE.md && test -f .agents/skills/code-proof/flight/FLIGHT.md && echo "code-proof lanes ok"
  ```

## 4.1. QA / навыки (`/qa-check`)

- [ ] В сессии Qwen Code `/skills` показывает `qa-check`, `playwright-cli` и `code-proof` (читаются из `.agents/skills/`; `openspec update` их не трогает).
- [ ] Установка официального навыка Playwright CLI прошла **с `--skills=agents`** (не в дефолтный `.claude/skills/`):
  ```bash
  playwright-cli install --skills=agents
  ls .agents/skills/playwright-cli/SKILL.md
  ```
- [ ] smoke в реальном Chrome (headed-сессию всегда закрывать):
  ```bash
  playwright-cli -s=qa-smoke open https://demo.playwright.dev/todomvc/ --browser=chrome --headed
  playwright-cli -s=qa-smoke console error
  playwright-cli -s=qa-smoke requests --filter=/api/
  mkdir -p .tmp/qa-explore
  playwright-cli -s=qa-smoke screenshot --filename=.tmp/qa-explore/smoke.png
  playwright-cli -s=qa-smoke close
  ```
- [ ] `/qa-check` — advisory: не пишет `review.xml`, не меняет `openspec/config.yaml`, не подключён в `pre-commit`/CI. Проверка после прогона: `git status --short` не содержит `auth-*.json`, `screenshots/`, `.code-proof/`, `.playwright-cli/`; `qa-explore/reports/*.md` коммитятся как evidence без PII/токенов.
- [ ] `qa-check/SKILL.md` соответствует Qwen-конвенциям: валидный frontmatter `name`/`description`, секции identity → `Core Mandates` → `Task Management` → `Primary Workflows` → `Operational Guidelines` → `Final Reminder`, dedicated tools, параллельные read-only вызовы и XML-разметка `<example>`/`<good-example>`/`<bad-example>`; `lean` — только первый токен.
- [ ] Для `/qa-check lean` (опционально): навык загружает `code-proof` (`SKILL.md` + `breeze/BREEZE.md` или `flight/FLIGHT.md`) и следует его STOP-точкам; preflight — сначала общий `bash .agents/skills/code-proof/scripts/preflight.sh`, затем `--lane breeze --semantics <wp|sc|wp,sc> <paths...>` или `--lane flight <paths...>`; при `STOP` — остановиться и запросить данные у человека; артефакты в `.code-proof/breeze/<name>/`, `.code-proof/flight/`, `.code-proof/drafts/` (ignored).

## 4.2. QA / источники (`sources/`)

- [ ] На месте все 103 источника Раздела 6 (`guide/06-istochniki.md`): 1–76, 81, 82, 96–120 (максимальный номер — 120; номера 83–95 зарезервированы); офлайн-копии — 49 PDF в `sources/papers/` и 53 файла в `sources/pages/` (52 страницы источников + 1 устаревшая копия).
  ```bash
  find sources/papers -maxdepth 1 -name '*.pdf' | wc -l      # 49
  find sources/pages -maxdepth 1 -type f | wc -l             # 53 (52 страницы + 1 устаревшая копия)
  grep -c '<a id="src-' guide/06-istochniki.md               # 103
  grep -oE 'src-[0-9]+' guide/06-istochniki.md | sort | uniq -d   # пусто = якоря уникальны
  for f in sources/papers/*.pdf; do file "$f" | grep -q PDF || echo "BAD $f"; done
  ```
- [ ] Новые PDF валидны (`file` → PDF); источник 100 скачан через Satisfice, 119 — ACL Anthology, 120 — Zenodo (опциональный, не входит в 24 обязательных); источник 99 сохранён двумя копиями (introduction + configuration).
- [ ] Даты догрузки и счётчики синхронны: `sources/README.md`, `sources/repositories.md` (81 `code-proof` HEAD `a985584`; Playwright CLI `e21cc1f`), `guide/06-istochniki.md`, `docs/third-party-skills.md`.
- [ ] Регламент обновления: раз в квартал или при новой версии — повторная загрузка теми же именами → сверка версии/коммита → дословная перепроверка цифр → обновление дат и формулировок в тексте.

## 5. Субагенты, профили форков, воркфлоу

- [ ] `.qwen/agents/goldfish-reviewer.md` существует и объявлен read-only (allow-list `tools:` без write-инструментов; `approvalMode: plan` границей не является — разрешительный режим родителя приоритетнее).
- [ ] `.qwen/fork-profiles/ro-research.md` существует.
- [ ] `.qwen/workflows/openspec-feature.js` существует; синтаксис валиден без клиента (скрипт исполняется как тело async-функции):

```bash
node -e "const fs=require('fs');const src=fs.readFileSync('.qwen/workflows/openspec-feature.js','utf8').replace(/^export /m,'');const AF=Object.getPrototypeOf(async function(){}).constructor;new AF('args','agent','parallel','pipeline','phase','workflow','assert','text',src);console.log('SYNTAX_OK')"
```

- [ ] Workflow tool и LSP включены в **user/system** scope (workspace-значения игнорируются): `QWEN_CODE_ENABLE_WORKFLOWS=1`, `QWEN_CODE_ENABLE_LSP=1` или `tools.workflowsEnabled`/`tools.lspEnabled` в `~/.qwen/settings.json` (нужен перезапуск).
- [ ] В сессии Qwen Code `/agents` показывает `goldfish-reviewer`, `/workflows` открывает панель, `/openspec-feature` распознаётся как команда, а список навыков содержит все `ovd-*` и `openspec-*` (проверяется в чате, не в shell).

## 6. Схемы и шаблоны

```bash
openspec schema validate intent-driven | tail -1   # ✓ Schema 'intent-driven' is valid
xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd openspec/schemas/intent-driven/templates/review.xml
```
- [ ] Обе схемы резолвятся **из проекта** (а не из глобального кэша).
- [ ] Шаблон `review.xml` валиден по XSD; негативный fixture — в §8.

## 7. Гейты и права доступа

```bash
ls -l scripts/ovd/hooks/pre-commit scripts/ovd/ovd-run-apply-loop.sh scripts/ovd/hooks/ovd-stop-gate.sh   # все -rwxr-xr-x
node --check scripts/ovd/hooks/ovd-validate-review.mjs \
  && node --check scripts/ovd/hooks/ovd-check-ast-rules.mjs \
  && node --check scripts/ovd/hooks/ovd-run-tests-with-trace.mjs \
  && node --check scripts/ovd/hooks/ovd-check-context-rot.mjs
bash -n scripts/ovd/hooks/pre-commit scripts/ovd/ovd-run-apply-loop.sh scripts/ovd/hooks/ovd-stop-gate.sh
```
- [ ] `pre-commit` вызывает все четыре скрипта и `TEST_CMD`-ветку.
- [ ] Если бит исполнения потерян (копирование, Windows): `chmod +x scripts/ovd/hooks/pre-commit scripts/ovd/ovd-run-*.sh`.

## 8. Подключение Git-хука

```bash
git config core.hooksPath                     # scripts/ovd/hooks
git rev-parse --git-path hooks/pre-commit     # должен указывать в scripts/ovd/hooks/pre-commit
```
- [ ] `core.hooksPath = scripts/ovd/hooks` (альтернатива — `ln -sf ../../scripts/ovd/hooks/pre-commit .git/hooks/pre-commit`).
- [ ] **Важно:** хук подключается к репозиторию **целевого проекта**. В этом рабочем копиле репозитория `core.hooksPath` не выставлен — это ожидаемо и не дефект каркаса.
- [ ] Живой прогон без записи коммита:
  ```bash
  env -u TEST_CMD node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs >/dev/null 2>&1
  echo "код $? (ожидаем 1 — сообщение FAIL про недостающий TEST_CMD; не 2/127: скрипт запускается)"
  [ -f test-trace.jsonl ] && echo "СТОП: лишний test-trace.jsonl" || echo "ok: трейс не создан"
  OPENSPEC_CHANGE=__none__ node scripts/ovd/hooks/ovd-validate-review.mjs
  echo "код $? (0 при пустом списке активных changes; 1 + FAIL 'not found' при ненулевом — обе реакции штатны, падения нет)"
  ```
  (`--help` этому скрипту не передавать: он принимает первую позицию как тест-команду и запустит `sh -c -- '--help'`.)

## 9. Негативный сценарий (гейт должен ловить брак)

Техническая самопроверка гейтов — выполняется в терминале; `smoke-check` — фикстура, а не рабочий change (пользовательский маршрут создаёт changes только через навыки).

```bash
mkdir -p .tmp/fixtures
cat > .tmp/fixtures/review-bad.xml <<'EOF'
<review status="NEEDS_REVISION">
  <requirement req_id="REQ-001" covered="false">
    <finding severity="CRITICAL">Missing token validation</finding>
  </requirement>
  <verdict>NEEDS_REVISION</verdict>
</review>
EOF
xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd .tmp/fixtures/review-bad.xml; echo "xsd код $? (0 — схема допускает NEEDS_REVISION)"
openspec new change smoke-check --schema intent-driven
cp .tmp/fixtures/review-bad.xml openspec/changes/smoke-check/review.xml
mkdir -p openspec/changes/smoke-check/specs/smoke
printf '### Requirement: REQ-001 t\n' > openspec/changes/smoke-check/specs/smoke/spec.md
# tasks.md обязателен: гейт проверяет verdict только при hasTasks || hasStagedCode
printf '## Tasks\n- [ ] 1\n' > openspec/changes/smoke-check/tasks.md
OPENSPEC_CHANGE=smoke-check node scripts/ovd/hooks/ovd-validate-review.mjs; echo "код $? — ожидается 1"
rm -rf openspec/changes/smoke-check .tmp/fixtures
```
- [ ] `ovd-validate-review.mjs` завершился с кодом `1` на `verdict=NEEDS_REVISION` / `covered="false"` (без `tasks.md` и незакоммиченного кода гейт ничего не проверяет и выходит `0`).
- [ ] Правило из `openspec/ast-rules/*.yml` с 0 совпадений даёт `DRIFT [ast-rule <файл>]` и exit `1` **только в строгом режиме** (`--strict`, либо `CI=1` без `--warn`); локальный прогон без флагов и вызов из `pre-commit` (`--warn`) печатают `WARN` и выходят `0`. Проверить блокировку: `node scripts/ovd/hooks/ovd-check-ast-rules.mjs --strict` (положительный пример — `ast-rules/auth-service.yml.example`).

## 10. LSP и возможности агента (только в сессии)

- [ ] LSP отвечает: «перейти к определению» / «найти все ссылки» для любой функции проекта работают (правило 1 в `AGENTS.md`).
- [ ] `ast-grep scan -r openspec/ast-rules/auth-service.yml.example <файл>` находит совпадения после подстановки реального правила.
- [ ] Навык `/security-audit` в режиме `diff-review` читает `THREAT-MODEL.md`.

## 11. Синхронизация документации

- [ ] `template/README.md` → «Состояние настройки» соответствует фактическому выводу §1–§9.
- [ ] `guide/03-vnedrenie.md` (Шаг 3) и `openspec/config.yaml` идентичны по содержимому правил (в т.ч. кавычки в §3).
- [ ] Числа файлов внешних навыков в `docs/third-party-skills.md` совпадают с `find … | wc -l` (включая `code-proof` и `playwright-cli`).
- [ ] Число каталогов `.agents/skills` (21) и счётчики `sources/` (103 источника, 49 PDF, 53 файла страниц) совпадают с README/CHECKLIST/`sources/README.md`.

## База: результат прогона на этой машине (2026-12-16)

| Пункт | Значение |
| :--- | :--- |
| node / git | v26.13.0 / 2.56.1 |
| openspec / ocr | 2.4.1 / v1.14.14 (9cb5ae13) |
| rg / ast-grep / libxml | 16.0.0 / 0.51.4 / 20913 |
| `node --check` ×4, `bash -n` ×2 | ok |
| XSD шаблона `review.xml` | validates |
| `schema validate intent-driven` | valid |
| `openspec validate --all` | ✓ config/lifecycle, 1 passed, 0 failed |
| `.agents/skills` | 18 каталогов |
| `.qwen/skills`, `.claude/skills` | 9 симлинков, все разрешаются |
| права `pre-commit`, `ovd-run-apply-loop.sh`, `ovd-stop-gate.sh` | `-rwxr-xr-x` |
| `git config core.hooksPath` | не задан — хук подключать в целевом проекте (§8) |
| **Догрузка QA/Lean (2026-12-21)** | |
| `playwright-cli` | 0.1.27 |
| `.agents/skills` | 21 каталог (`qa-check` 1 файл, `code-proof` 2415, `playwright-cli` 11) |
| `sources/` | 103 записи (49 PDF, 53 файла страниц, 8 репозиториев) |

## Догрузка QA/Lean (2026-12-21)

Проверено: `playwright-cli --version` → `0.1.27`; `playwright-cli install --skills=agents` кладёт навык в `.agents/skills/playwright-cli/` (11 файлов); `code-proof` перенесён с HEAD `a985584` в варианте `breeze`/`flight` (2415 файлов, 20 МБ; `.lake/` и `lake-packages/` не коммитятся); догружены офлайн-копии источников 81–82 и 96–120; в `guide/06-istochniki.md` 103 уникальных якоря `src-*`; `AGENTS.md` — 11 правил, 13 строк (≤ 200).

## Расхождения, найденные при первом прогоне (2026-12-16)

1. **Устранено:** `core.hooksPath` в этом репозитории не выставлен — хук подключается только в целевом проекте. Формулировка в README («Состояние настройки») исправлена: файл хука лежит в каркасе, подключение — шаг настройки проекта (этот §8).
2. **Устранено:** в README было «2 экранированных скаляра» — в `openspec/config.yaml` их 4 (строки 14, 21, 40, 47); README исправлен, счёт сверяется grep-командой из §3.
3. **README: «9 навыков `openspec-*` в `.agents/skills/`»** — счётчик верный (9), всего в каталоге 18; уточнения не требует, но чеклист фиксирует оба числа, чтобы не путать.
4. `verify` / `bulk-archive` из профиля — **навыки, а не команды CLI** (`openspec --help` их не показывает); проверять через `openspec config list` и наличие каталогов навыков (§3, §4).
