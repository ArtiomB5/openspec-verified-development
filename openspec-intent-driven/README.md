# OpenSpec Intent-Driven LSP Workflow

Рабочий каркас для разработки с агентами на базе **OpenSpec 2.4.1**, LSP, локальных навыков `.agents/skills/` и детерминированных Git-гейтов. Однородные read-only проверки агент выполняет пакетным скриптом (контур Code Mode, раздел 5.6 [руководства](docs/openspec_intent_driven_lsp_guide.md)); полные дампы пишутся в git-игнорируемый scratchpad-каталог `.tmp/`, правила 8–9 в `AGENTS.md`.

Стек полностью открытый: `OpenSpec`, `Qwen Code`, `Gemini CLI`, `OpenCode`, `ripgrep`, `ast-grep`, `libxml2`, `CodeGuard`, `open-code-review`, `security-audit`.

- [Полное руководство](docs/openspec_intent_driven_lsp_guide.md)
- [Правила для агентов](AGENTS.md)
- [Модель угроз](THREAT-MODEL.md)

## Что внутри

| Путь | Назначение |
| :--- | :--- |
| `AGENTS.md` | Правила для агентов (≤ 200 строк), читаются Qwen Code, Gemini CLI, OpenCode, Claude Code, Codex |
| `QWEN.md -> AGENTS.md` | Симлинк для Qwen Code: один источник правил, без дублирования |
| `THREAT-MODEL.md` | Модель угроз для Cloudflare `security-audit` (`diff-review`) |
| `.agents/skills/` | Локальные навыки: `idl-clarify`, `idl-goldfish-review`, `idl-spec-completeness`, `idl-blind-regeneration`, `idl-fix-findings`, `idl-route-task` + внешние `codeguard`, `security-audit`, `open-code-review-delegate` |
| `.qwen/agents/` | Именованный read-only субагент `goldfish-reviewer` |
| `.qwen/fork-profiles/` | Профиль `ro-research` для Fork-субагентов |
| `.qwen/workflows/` | Сохранённые Dynamic Workflows (project-level) |
| `.claude/skills/` | Симлинки `openspec-*` для Claude Code (создаются `openspec update`) |
| `docs/` | Полное руководство и происхождение внешних навыков |
| `openspec/config.yaml` | Схема по умолчанию, `context`, `rules`, `operations`, `lifecycle.actions` |
| `openspec/schemas/intent-driven/` | Схема фич: `proposal` → `specs` → `review.xml` → `tasks` |
| `openspec/schemas/quick-fix/` | Облегчённая схема багфиксов: `proposal` → `tasks` |
| `openspec/ast-rules/` | Структурные AST-привязки `REQ-XXX` к коду |
| `openspec/specs/` | Спецификации системы (после `openspec archive`) |
| `openspec/changes/` | Активные изменения |
| `scripts/idl/hooks/` | XSD-схема, валидаторы и Git `pre-commit` |
| `scripts/idl/idl-run-*.sh` | Целевой цикл (`idl-run-apply-loop.sh`) |

## Требования

- Node.js ≥ 22.20.0
- OpenSpec 2.4.1 (`npm i -g @fission-ai/openspec@2.4.1`)
- Open CodeReview (`npm i -g @alibaba-group/open-code-review`), Git ≥ 2.41
- `ripgrep`, `libxml2` (`xmllint`), `ast-grep`

```bash
# macOS
brew install ripgrep libxml2 ast-grep

# Ubuntu / Debian
sudo apt-get install -y ripgrep libxml2-utils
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
| `openspec schema validate intent-driven` / `quick-fix` | обе схемы валидны, резолвятся из проекта |
| `openspec validate --all` | `config/lifecycle` — passed |
| `pre-commit` | подключён через `git config core.hooksPath scripts/idl/hooks`; файл хука — `scripts/idl/hooks/pre-commit` |
| Внешние навыки | скачаны: `codeguard` (24 файла), `security-audit` (81), `open-code-review-delegate` (1) |

Повторить настройку в другом проекте:

```bash
cp -r .agents .qwen .claude openspec scripts docs README.md AGENTS.md THREAT-MODEL.md .gitignore /path/to/project/
cd /path/to/project
openspec init --scope project --tools qwen,gemini,opencode,claude,codex
openspec update
openspec schema validate intent-driven
openspec schema validate quick-fix
git config core.hooksPath scripts/idl/hooks   # или ln -sf ../../scripts/idl/hooks/pre-commit .git/hooks/pre-commit
chmod +x scripts/idl/hooks/pre-commit scripts/idl/idl-run-*.sh
```

Источники навыков, коммиты и команды повторной установки — [docs/third-party-skills.md](docs/third-party-skills.md). Полные офлайн-копии всех 43 источников руководства — каталог `sources/` рабочей копии гайда (вне git-репозитория; путь от корня каркаса `../sources/`, индекс `../sources/README.md`).

### YAML-значения с `: `

В `openspec/config.yaml` два скаляра взяты в кавычки: `` - "Specify `parent_epic: <id|null>` ..." `` и `` - "On any test failure ... Self-Debug: (1) cite ..." ``. Без кавычек YAML читает `: ` внутри значения как ключ, и `openspec update` игнорирует правило `proposal` и всю `guidance` для `apply`. Тот же вариант приведён в [руководстве](docs/openspec_intent_driven_lsp_guide.md) (Шаг 3) — расхождения между файлом и гайдом нет.

## Соглашение об именах

Всё, что мы создаём сами, получает префикс `idl-` (intent-driven LSP):

- навыки: `idl-clarify`, `idl-goldfish-review`, `idl-spec-completeness`, `idl-blind-regeneration`, `idl-fix-findings`, `idl-route-task`;
- скрипты: `scripts/idl/idl-run-apply-loop.sh`;
- хуки и валидаторы: `scripts/idl/hooks/idl-review.xsd`, `idl-validate-review.mjs`, `idl-check-ast-rules.mjs`, `idl-check-context-rot.mjs`, `idl-run-tests-with-trace.mjs`, `pre-commit`.

Сторонние артефакты сохраняют имена апстримов: `openspec-*`, `codeguard`, `security-audit`, `open-code-review-delegate`.

Хук называется `pre-commit` без префикса: это имя фиксировано Git, переименование отключит хук.

## Ежедневный цикл

```bash
# Небольшая фича / багфикс
openspec new change fix-token-bug --schema quick-fix
OPENSPEC_CHANGE=fix-token-bug TEST_CMD="npm test" git commit -m "fix(auth): handle expired token"

# Средняя / крупная задача
openspec new change add-oauth2
TEST_CMD="npm test" TEST_JUNIT_XML="junit.xml" MAX_ITERS=5 ./scripts/idl/idl-run-apply-loop.sh add-oauth2
```

## Гейты

`pre-commit` выполняет:

1. `idl-validate-review.mjs` — `review.xml` по `idl-review.xsd`, `verdict=READY`, покрытие всех `REQ-XXX`, `parent_epic`, отсутствие неучтённых правок;
2. `idl-check-ast-rules.mjs` — AST-привязки из `openspec/ast-rules/*.yml` дают ≥ 1 совпадение;
3. `idl-check-context-rot.mjs` — битые пути в `AGENTS.md` / `CLAUDE.md` / `QWEN.md` (advisory);
4. `idl-run-tests-with-trace.mjs` — тесты с таймаутом, `killTree` и `test-trace.jsonl` (если задан `TEST_CMD`).

## Smoke-test

```bash
node --check scripts/idl/hooks/idl-validate-review.mjs
node --check scripts/idl/hooks/idl-check-ast-rules.mjs
node --check scripts/idl/hooks/idl-run-tests-with-trace.mjs
node --check scripts/idl/hooks/idl-check-context-rot.mjs
bash -n scripts/idl/hooks/pre-commit scripts/idl/idl-run-apply-loop.sh
xmllint --noout --schema scripts/idl/hooks/idl-review.xsd openspec/schemas/intent-driven/templates/review.xml
```

## Источники

См. раздел 6 [руководства](docs/openspec_intent_driven_lsp_guide.md#6-список-используемых-источников).
