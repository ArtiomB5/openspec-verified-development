# OpenSpec Intent-Driven LSP Workflow

Рабочий каркас для разработки с агентами на базе **OpenSpec 2.4.1**, LSP, локальных навыков `.agents/skills/` и детерминированных Git-гейтов. Однородные read-only проверки агент выполняет пакетным скриптом (контур Code Mode — раздел 5.6 [руководства](../guide/05-orkestraciya.md#56-пакетное-исполнение-инструментов-code-mode)); полные дампы пишутся в git-игнорируемый scratchpad-каталог `.tmp/`, правила 8–9 в `AGENTS.md`.

Стек полностью открытый: `OpenSpec`, `Qwen Code`, `Gemini CLI`, `OpenCode`, `ripgrep`, `ast-grep`, `libxml2`, `CodeGuard`, `open-code-review`, `security-audit`, `Playwright CLI`, `code-proof` (Lean 4: `breeze`/`flight`).

- [Руководство](../guide/README.md) (указатель из каркаса — [docs/openspec_intent_driven_lsp_guide.md](docs/openspec_intent_driven_lsp_guide.md))
- [Правила для агентов](AGENTS.md)
- [Модель угроз](THREAT-MODEL.md)

## Что внутри

| Путь | Назначение |
| :--- | :--- |
| `AGENTS.md` | Правила для агентов (≤ 200 строк), читаются Qwen Code, Gemini CLI, OpenCode, Claude Code, Codex |
| `QWEN.md -> AGENTS.md` | Симлинк для Qwen Code: один источник правил, без дублирования |
| `THREAT-MODEL.md` | Модель угроз для Cloudflare `security-audit` в формате навыка (поверхности `### S1…` с `paths:`-глобами) |
| `.agents/skills/` | Локальные навыки: `ovd-clarify`, `ovd-goldfish-review`, `ovd-spec-completeness`, `ovd-blind-regeneration`, `ovd-fix-findings`, `ovd-route-task`, `qa-check` + внешние `codeguard`, `security-audit`, `open-code-review-delegate`, `playwright-cli`, `code-proof` (21 каталог) |
| `qa-explore/` | Отчёты `/qa-check` в `qa-explore/reports/` (коммитятся как evidence без PII/токенов); `auth-*.json`, `screenshots/` и `.tmp/qa-explore/` — в `.gitignore` |
| `.qwen/agents/` | Именованный read-only субагент `goldfish-reviewer` |
| `.qwen/fork-profiles/` | Профиль `ro-research` для Fork-субагентов |
| `.qwen/workflows/` | `openspec-feature.js` — автономный конвейер review-gate → apply → verify → code-review → commit (останавливается перед архивацией); запуск `/openspec-feature <change-id>`, включение — см. README каталога |
| `.claude/skills/` | Симлинки `openspec-*` для Claude Code (создаются `openspec update`) |
| `docs/` | Указатель на руководство в `../guide/` и происхождение внешних навыков |
| `openspec/config.yaml` | Схема по умолчанию, `context`, `rules`, `operations`, `lifecycle.actions` |
| `openspec/schemas/intent-driven/` | Схема фич: `proposal` → `specs` → `design` (условно) → `review.xml` → `tasks` |
| `openspec/ast-rules/` | Структурные AST-привязки `REQ-XXX` к коду |
| `openspec/specs/` | Спецификации системы (после `openspec archive`) |
| `openspec/changes/` | Активные изменения |
| `scripts/ovd/hooks/` | XSD-схема, валидаторы, Git `pre-commit` и Stop-хук `ovd-stop-gate.sh` |
| `scripts/ovd/ovd-run-*.sh` | Fallback-цикл apply для клиентов без Workflow tool (`ovd-run-apply-loop.sh`) |
| `CHECKLIST.md` | Чеклист проверки установленных инструментов и настройки гейтов |

## Требования

- Node.js ≥ 22.20.0
- OpenSpec 2.4.1 (`npm i -g @fission-ai/openspec@2.4.1`)
- Open CodeReview (`npm i -g @alibaba-group/open-code-review`), Git ≥ 2.41
- `ripgrep`, `libxml2` (`xmllint`), `ast-grep`, `jq`
- **Playwright CLI** (`npm i -g @playwright/cli@latest`) + системный Google Chrome — для `/qa-check` (`--browser=chrome --headed`)
- **Опционально для `/qa-check lean`:** `elan` (Lean 4), `python3 ≥ 3.11`, `bash`, `git`; для `flight` нужна сеть для Lake

```bash
# macOS
brew install ripgrep libxml2 ast-grep jq

# Ubuntu / Debian
sudo apt-get install -y ripgrep libxml2-utils jq
npm i -g @ast-grep/cli

# Windows (PowerShell)
winget install BurntSushi.ripgrep.MSVC
npm i -g @ast-grep/cli
```

> На Linux бинарник `sg` конфликтует с `shadow-utils` — всегда используйте полное имя `ast-grep`.

## Состояние настройки

Проект уже инициализирован и настроен:

| Шаг | Статус |
| :--- | :--- |
| `openspec init --scope project` | выполнен для `qwen,gemini,opencode,claude,codex`; 9 навыков `openspec-*` в `.agents/skills/`, симлинки в `.qwen/skills/` и `.claude/skills/` |
| `openspec config profile` | глобальный профиль `custom` содержит `verify` и `bulk-archive` |
| `openspec update` | выполнен (v2.4.1), предупреждений о YAML нет |
| `openspec schema validate intent-driven` | схема валидна, резолвится из проекта |
| `openspec validate --all` | `config/lifecycle` — passed |
| `pre-commit` | файл хука — `scripts/ovd/hooks/pre-commit`; подключение — `git config core.hooksPath scripts/ovd/hooks` **в целевом проекте** (в этом репозитории каркаса параметр не выставлен — намеренно, см. CHECKLIST §8) |
| Внешние навыки | скачаны: `codeguard` (24 файла), `security-audit` (81), `open-code-review-delegate` (1), `code-proof` (2415 файлов; только `breeze`/`flight`, HEAD `a985584`), `playwright-cli` (11 файлов, 0.1.27) |
| `/qa-check` | навык `qa-check` в `.agents/skills/` (advisory, не меняет `review.xml`/`config.yaml`/гейты); `AGENTS.md` — правило 11; QA/Lean-правила в `.gitignore` |

Полный чеклист проверки установки и настройки (команды + ожидаемый вывод) — [CHECKLIST.md](CHECKLIST.md).

Повторить настройку в другом проекте:

```bash
cp -r .agents .qwen .claude openspec scripts docs README.md AGENTS.md QWEN.md CHECKLIST.md THREAT-MODEL.md .gitignore /path/to/project/
cd /path/to/project
# если симлинки не скопировались как симлинки — восстановить:
ln -sf AGENTS.md QWEN.md
openspec init --scope project --tools qwen,gemini,opencode,claude,codex
openspec update
openspec schema validate intent-driven
git config core.hooksPath scripts/ovd/hooks   # или ln -sf ../../scripts/ovd/hooks/pre-commit .git/hooks/pre-commit
chmod +x scripts/ovd/hooks/pre-commit scripts/ovd/ovd-run-*.sh
```

Источники навыков, коммиты и команды повторной установки — [docs/third-party-skills.md](docs/third-party-skills.md). Список источников руководства — [../sources/README.md](../sources/README.md).

### YAML-значения с `: `

В `openspec/config.yaml` скаляры с `: ` внутри значения взяты в кавычки: правила `parent_epic` и `Impact Map` для `proposal`, условность `design.md` и сверка с `Impact Map` для `design`, двусторонний аудит и неучтённые потребители для `review`, Circuit Breaker и Self-Debug для `apply`, archive-навыки для `archive`. Счёт не хардкодим — источник истины сама команда: `grep -nE '^\s*-\s*"[^"]*: ' openspec/config.yaml` (сейчас 8 совпадений; строка с `: ` после экранированных `\"` в шаблон не попадает и проверяется отдельно). Без кавычек YAML читает `: ` внутри значения как ключ, и `openspec update` игнорирует правило и всю `guidance`. Тот же вариант приведён в [руководстве](../guide/03-vnedrenie.md) (Шаг 3) — расхождения между файлом и гайдом нет.

## Соглашение об именах

Всё, что мы создаём сами, получает префикс `ovd-` (openspec-verified development — имя руководства):

- навыки: `ovd-clarify`, `ovd-goldfish-review`, `ovd-spec-completeness`, `ovd-blind-regeneration`, `ovd-fix-findings`, `ovd-route-task`;
- скрипты: `scripts/ovd/ovd-run-apply-loop.sh`;
- хуки и валидаторы: `scripts/ovd/hooks/ovd-review.xsd`, `ovd-validate-review.mjs`, `ovd-check-ast-rules.mjs`, `ovd-check-context-rot.mjs`, `ovd-run-tests-with-trace.mjs`, `ovd-stop-gate.sh`, `pre-commit`.

Сторонние артефакты сохраняют имена апстримов: `openspec-*`, `codeguard`, `security-audit`, `open-code-review-delegate`, `playwright-cli`, `code-proof`.

Документированное исключение из префикса `ovd-*` — навык `qa-check` (команда `/qa-check`) и его режим `/qa-check lean`; объяснение — в [guide/07-qa-check.md](../guide/07-qa-check.md).

Хук называется `pre-commit` без префикса: это имя фиксировано Git, переименование отключит хук.

## Ежедневный цикл

Ежедневный маршрут — slash-команды в чате (CLI-команды навыков пользователь не запускает): `/openspec-propose <id>` → `/ovd-goldfish-review` (для 1–2 файлов — автор заполняет `review.xml`) → `/openspec-apply-change` в новой сессии → `/openspec-verify-change` → коммит → `/openspec-archive-change`. Исправление бага идёт тем же маршрутом по размеру; первым таском apply — падающий fail-to-pass регресс.

Для багов в реальном браузере — `/qa-check <описание>` (видимый Chrome, отчёт SBTM/PROOF в `qa-explore/reports/`, вердикт до чтения кода); `/qa-check lean <описание>` дополнительно загружает внешний навык `code-proof` и следует его lane-протоколу (`breeze`/`flight`). Навык advisory и не блокирует `pre-commit`/CI (раздел 7 руководства).

Для средних и крупных задач (3+ модуля) после `/openspec-propose` передайте работу автономному конвейеру Qwen Code — `/openspec-feature <id>`: review-gate → apply → verify → code review → commit, остановка перед архивацией (раздел 5 руководства; включение `QWEN_CODE_ENABLE_WORKFLOWS=1`, см. `.qwen/workflows/README.md`). Архивация — всегда вручную после осмотра коммита.

```bash
# Коммит — терминал (гейты pre-commit)
OPENSPEC_CHANGE=fix-token-bug TEST_CMD="npm test" git commit -m "fix(auth): handle expired token"

# Fallback-цикл apply для клиентов без Workflow tool — техтерминал (внутренне использует CLI)
TEST_CMD="npm test" TEST_JUNIT_XML="junit.xml" MAX_ITERS=5 ./scripts/ovd/ovd-run-apply-loop.sh add-oauth2
```

Архивация — навыком `/openspec-archive-change <id>` (сначала sync дельт в `openspec/specs/`, перенос в `openspec/changes/archive/YYYY-MM-DD-<id>/`), для эпиков — `/openspec-bulk-archive-change`; CLI `openspec archive` — maintenance mode.

## Гейты

`pre-commit` выполняет:

1. `ovd-validate-review.mjs` — `review.xml` по `ovd-review.xsd`, `verdict=READY`, покрытие всех `REQ-XXX`, `parent_epic`, отсутствие неучтённых правок;
2. `ovd-check-ast-rules.mjs` — AST-привязки из `openspec/ast-rules/*.yml` дают ≥ 1 совпадение;
3. `ovd-check-context-rot.mjs` — битые пути в `AGENTS.md` / `CLAUDE.md` / `QWEN.md` (advisory);
4. `ovd-run-tests-with-trace.mjs` — тесты с таймаутом, `killTree` и `test-trace.jsonl` (если задан `TEST_CMD`).

## Smoke-test

```bash
node --check scripts/ovd/hooks/ovd-validate-review.mjs
node --check scripts/ovd/hooks/ovd-check-ast-rules.mjs
node --check scripts/ovd/hooks/ovd-run-tests-with-trace.mjs
node --check scripts/ovd/hooks/ovd-check-context-rot.mjs
bash -n scripts/ovd/hooks/pre-commit scripts/ovd/ovd-run-apply-loop.sh scripts/ovd/hooks/ovd-stop-gate.sh
xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd openspec/schemas/intent-driven/templates/review.xml
# workflow-скрипт исполняется как тело async-функции — проверка синтаксиса без клиента:
node -e "const fs=require('fs');const src=fs.readFileSync('.qwen/workflows/openspec-feature.js','utf8').replace(/^export /m,'');const AF=Object.getPrototypeOf(async function(){}).constructor;new AF('args','agent','parallel','pipeline','phase','workflow','assert','text',src);console.log('SYNTAX_OK')"
```

## Источники

См. раздел 6 [руководства](../guide/06-istochniki.md) (103 источника: 1–76, 81, 82, 96–120; локальные копии — [../sources/README.md](../sources/README.md): 49 PDF и 53 файла страниц). Раздел 7 — [/qa-check](../guide/07-qa-check.md).
