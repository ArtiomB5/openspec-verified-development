# 3. `/qa-check`: браузерная проверка багов и формальная верификация

← [Содержание](../README.md#содержание)

`/qa-check` превращает одну команду в структурированную QA-проверку: агент воспроизводит или исследует поведение в браузере, собирает доказательства (скриншоты, консоль, сеть) и только потом читает код. Результат — отчёт в `qa-explore/reports/`.

Навык живёт **вне** жизненного цикла OpenSpec: он не пишет `review.xml`, не меняет `openspec/config.yaml` и не блокирует `pre-commit` или CI (стыковка — в §3.8).

Два необязательных токена режима (§3.3):

* **`headed`** — открыть реальный системный Chrome в видимом окне. Без токена проверка идёт в браузере по умолчанию, headless.
* **`lean`** — добавить формальную верификацию через [code-proof](08_istochniki.md#src-77) (Lean 4; из трёх lane — `breeze`, `flight`, `cert` — используются два, `breeze` и `flight`). Браузерную фазу он не отменяет.

## 3.0. Принцип: сначала браузер, потом код

Пока браузерный вердикт не записан в отчёт, агент **не читает исходники**. Это жёсткое ограничение: код должен объяснять уже наблюдавшееся поведение, а не подсказывать, что «должно было» произойти.

Три обоснования:

* **Предвзятость подтверждения.** *When AI Agrees Too Much* [[89](08_istochniki.md#src-89)]: состязательный фрейминг склонил LLM-ревью к ложному выводу. В Table II (14 910 запросов) снижение детекции достигало **16–93 п.п.**; отдельно зафиксированы **97% (32/33)** и **≥88% apparent FP**. Это три разные метрики — объединять их в одну формулировку «88% ложных проблем нет» нельзя.
* **План до действий.** *Web Agents Should Adopt the Compile-and-Execute Paradigm* [[84](08_istochniki.md#src-84)]: явный план до кликов (81% WebArena) снижает риск, что недоверенный контент страницы перепишет задачу. Здесь план — список шагов проверки и ожидаемых исходов.
* **Реконструкция контекста.** ReBug [[85](08_istochniki.md#src-85)]: на 667 реальных веб-багах RSR 49,96%, TCR 74,96%, AESR 86,54% — за счёт явной реконструкции контекста и state-aware исполнения. Здесь это discovery-план и фиксация состояния до/после каждого шага.

## 3.1. Инструменты и требования

| Инструмент | Зачем | Проверка |
| :--- | :--- | :--- |
| **Node.js ≥ 22.20.0** | пин стека руководства; апстрим CLI требует ≥ 20 [[81](08_istochniki.md#src-81)] | `node -v` |
| **Google Chrome** | нужен только с токеном `headed`: видимое окно, капча и 2FA — вручную | системный Chrome (`--browser=chrome`) |
| **Playwright CLI** `@playwright/cli` (проверено `0.1.27`) | открыть страницу, найти элемент, кликнуть, снять консоль, сеть и скриншот | `npm install -g @playwright/cli@0.1.27`; `playwright-cli --version` [[81](08_istochniki.md#src-81), [82](08_istochniki.md#src-82)] |
| **OpenSpec 2.4.1** | Change-цикл для последующего фикса | Шаг 1 [руководства](05a_vnedrenie_greenfield.md#шаг-1-установка-базовых-cli-утилит) |
| **Qwen Code** | читает проектные навыки из `.agents/skills/` | `qwen --version` |
| **elan (Lean 4)** — только `lean` | ставит toolchain из `semantics/lean-toolchain` (для проверенной выгрузки — `leanprover/lean4:v4.35.0`), даёт `lake`/`lean`. `preflight.sh` сверяет `breeze/lean/lean-toolchain` с `semantics/lean-toolchain` | `curl https://elan.lean-lang.org/elan-init.sh -sSf \| sh` (URL из `prerequisites.json` снапшота; разовое обращение к доверенному установочному скрипту — при строгих политиках сначала скачать, сверить контрольную сумму, затем выполнить) |
| **bash, python3 ≥ 3.11, git** | preflight и скрипты `code-proof`, все lane | `bash --version`, `python3 --version`, `git --version` |
| **jq** | апстрим требует его для всех lane (README: «all lanes» — офлайн-копии README апстрима в `sources/` нет, сверено по снапшоту `prerequisites.json`; `required: true`), но в исполняемом контуре единственный обязательный потребитель — `scripts/cdb-oracle-pin.sh` (`flight`; офлайн-копии самого скрипта в `sources/pages/77_code-proof-*` нет — требование подтверждается строкой 686 снапшота `preflight.sh`); `breeze` требует только `python3`; `preflight.sh` по `jq` печатает только `WARN` | `jq --version` |
| **uv** — только `flight` | `preflight.sh` требует **точно закреплённый** Python-интерпретатор для oracle (не просто «≥ 3.11»). Роли из снапшота `77_code-proof-preflight.sh`: `WARN` (:484) — когда стандартный интерпретатор незакреплён, но закреплённая сборка найдена автоматически («…(unpinned); using pinned $abs…», предлагается `export LEANSEM_PYTHON=…`); авто-выбор незакреплённого интерпретатора сам по себе не даёт ни `WARN`, ни `STOP`-послабления: `WARN` (:484) печатается только когда закреплённая сборка найдена и подставлена вместо незакреплённого стандарта; если же закреплённой сборки нет ни на PATH, ни через `uv python find`, ни среди uv-установок — это `STOP` (:496), а не `WARN`. Ручной `LEANSEM_PYTHON` на непин/несуществующий путь — `STOP` (:468–472; комментарий снапшота: «the human's explicit choice: report it, never override it»). remedy: `uv python install <version>` и `export LEANSEM_PYTHON="$(uv python find <version>)"` | `uv --version` |
| **go** — только `flight` | сборка pin-tools (`scripts/setup-pin-tools.sh`: comparator, lean4export, landrun); без них шаг 6 не выполнит `pin-check.sh` | `go version` |
| **clang** — опционально, `flight` | reference-оракул C/C++: закрепляется версия из `compile_commands.json`/`oracle.toml` (вывод `cdb-oracle-pin.sh`), а не «что стоит в PATH». Для `cert` нужен ещё `gcc -E` (снапшот `77_code-proof-preflight.sh:225` — `stop "gcc missing: the cert lane's C extractor runs gcc -E"`; требование есть и в снапшоте `prerequisites.json`), но `cert` вне контура | `clang --version` |
| **Linux + systemd user session с cgroup v2** — только `flight` | тяжёлые сборки идут через `memguard.sh`, который ограничивает память только `systemd-run --user --scope`; отказ пробы — `STOP` preflight | `bash .agents/skills/code-proof/scripts/memguard.sh --probe` |
| **Сеть для Lake** — только `flight` | первая сборка семантики/зависимостей | `breeze` офлайн после установки Lean (`breeze/lean` — вендорный снапшот с `lake-manifest.json`, без Mathlib; сетевая чистота первой `lake build` проверена локально на пине, офлайн-снапшотом не покрыто — класс Инж.) |

**Браузер по умолчанию и `--browser=chrome`.** Playwright CLI по умолчанию работает headless [[81](08_istochniki.md#src-81)]. Это режим `/qa-check` по умолчанию: агент сам кликает, снимает консоль и сеть, человек не нужен. Токен `headed` переключает на **системный Chrome в видимом окне** (`--browser=chrome --headed`) [[81](08_istochniki.md#src-81), [82](08_istochniki.md#src-82)]: только так человек может пройти капчу/2FA и только так проверяется реальное поведение рендеринга и GPU. Ограничение headless фиксируется в отчёте: интерактивные проверки, требующие человека, в нём невозможны.

**Preflight: порядок проб и строки-ассерты.** `bash .agents/skills/code-proof/scripts/preflight.sh [flags] [paths...]`. Скрипт сам определяет свой каталог (`here="$(cd "$(dirname "$0")/.." && pwd)"` — снапшот `77_code-proof-preflight.sh:34`), поэтому вызов корректен и из каталога навыка, и из корня проекта; относительные `<paths...>` отсчитываются от текущего каталога — передавайте пути проверяемого проекта. Вывод: одна строка на проверку со статусом `OK`/`NOTE`/`WARN`/`STOP`. Коды выхода: 0 — без `STOP`, 3 — есть `STOP`, 2 — ошибка использования.

* Без `--lane`: сначала офлайн-проба лаунчера `breeze_check.py --help` (нужен `python3 ≥ 3.11`), затем общие Lean-проверки (`elan`/`lake`/`lean`), равенство toolchain и `lake build` в `breeze/lean`. Успех — строка с префиксом **`COMMON OK`** (снапшот печатает `COMMON OK: pick the lane (…)` — ассерт по префиксу, не точное равенство).
* `--lane breeze` → **`PREFLIGHT OK (breeze lane)`**; `--lane flight` → **`PREFLIGHT OK`**; `--lane cert` → **`PREFLIGHT OK (cert lane)`**. У `flight`/`cert` проба лаунчера пропускается, общие Lean-проверки остаются.
* Все цитированные строки и коды выхода зафиксированы снапшотами закреплённого коммита: `sources/pages/77_code-proof-preflight.sh`, `…-memguard.sh`, `…-prerequisites.json`; для цитат без офлайн-копий (`config.env`, `cdb-oracle-pin.sh`, апстрим-README и `breeze_check.py`, `FEATURES.md`, `breeze/references/report-template.md`) это помечено по месту.

**Хост-гейт `flight`.** `memguard.sh` умеет ограничивать память только через verified capped `systemd-run --user --scope` на cgroup v2. На macOS (и любом хосте без него) проба падает, а `preflight.sh --lane flight` печатает `STOP  memory guard: …` (стоп-префикс — две паузы, снапшот `77_code-proof-preflight.sh`). Значит **`PREFLIGHT OK` для `flight` на macOS недостижим** (`SKILL.md` «Resource admission is not a hard cap»; `FLIGHT.md` шаг 1: «An unusable memory-guard backend is a STOP»). На таком хосте рабочая опция — `breeze`. Мелочи: memguard-пробе нужен `timeout` (coreutils); для слотов достаточно `flock` **или** perl; `gh` + origin-remote у чекаута `semantics/` нужны только для отправки расширений наверх, без них — `WARN` («semantics changes cannot be offered upstream from here (step 4): tell the human now»); свободный диск ниже `DISK_MIN_FREE_GB` — тоже `WARN` (порог берётся из `config.env` апстрима, офлайн-копии нет — число по умолчанию вне офлайн-покрытия).

## 3.2. Установка навыков

Все три навыка лежат в переносимом каталоге `.agents/skills/` — его читают клиенты из списка Supported Tools: Qwen Code, Gemini CLI, OpenCode, Claude Code, Codex [[3](08_istochniki.md#src-3)]. В Qwen Code проектные навыки подхватываются без перезапуска (наблюдение на закреплённой сборке, класс Инж.):

```bash
# 1. Официальный скилл Playwright CLI — именно --skills=agents
# (по README пина дефолт --skills = agents, т.е. в .agents/skills; в .claude/skills — --skills=claude)
playwright-cli install --skills=agents
# проверка: .agents/skills/playwright-cli/SKILL.md

# 2. Скилл code-proof (lane breeze/flight; cert не задействуется) —
# закреплённый коммит, fetch по SHA
PIN=a9855841611852b50c570ee90a2f27e60556946c   # sources/repositories.md (источник 77) и docs/third-party-skills.md
rm -rf /tmp/code-proof
git init -q /tmp/code-proof
git -C /tmp/code-proof remote add origin https://github.com/facebookresearch/code-proof.git
git -C /tmp/code-proof fetch --depth 1 origin "$PIN"
git -C /tmp/code-proof checkout --detach FETCH_HEAD
test "$(git -C /tmp/code-proof rev-parse HEAD)" = "$PIN" || { echo "FAIL: code-proof PIN не найден в апстриме"; exit 1; }
mkdir -p .agents/skills
rm -rf .agents/skills/code-proof
cp -r /tmp/code-proof/skills/code-proof .agents/skills/code-proof
rm -rf /tmp/code-proof
# тяжёлые .lake/ и lake-packages/ не коммитятся (в .gitignore, Шаг 8 guide/05a).
# Дерево навыка (~25 МБ) копируется целиком и остаётся tracked: semantics/ (~18 МБ) нужен
# только flight, proofcert/ (~5 МБ) — только cert; в контуре используются breeze и flight.
# (размеры дерева промерены локально на пине a985584; офлайн-копиями не покрыты)

# 3. Собственный навык qa-check — создаётся в Шаге 5 guide/05a (полный текст SKILL.md там же):
#    .agents/skills/qa-check/SKILL.md
# 4. Навыки OpenSpec — из Шага 2 (openspec init / update)
openspec update
```

Пояснения:

* `npx skills add facebookresearch/code-proof` — альтернатива из README апстрима (офлайн-копии README в `sources/` нет — строку и флаги сверяйте по `npx skills --help`). Допустимое имя агента для Qwen Code уточняйте по `--help` установщика; при несовпадении используйте `bash install.sh` из клона **и** копирование каталога в проектный `.agents/skills/` (сам `install.sh` пишет в `$HOME/.agents/skills/code-proof` и `$HOME/.claude/skills/code-proof`, не в каталог проекта; проверено на коммите `a9855841611852b50c570ee90a2f27e60556946c`, `install.sh` офлайн-копией не покрыт).
* Lane в апстриме **три** — `breeze`, `flight`, `cert` (`SKILL.md`, таблица lane). `/qa-check lean` сознательно использует два. `cert` исключён по двум причинам: требует Linux x86_64 и каталог `proofcert/` (на другой платформе `preflight.sh` печатает `the cert lane runs on Linux x86_64 only …; use the flight lane`), и его утверждения (отсутствие UB и соответствие спеке C-кода в `Csem`) недосягаемы из `breeze`/`flight`. Если задача сформулирована как «докажи, что в C нет UB», навык обязан сказать об этом ограничении, а не подменять `cert` более узким lane.
* **Что закрепляется.** Кроме коммита репозитория в `docs/third-party-skills.md` записываются машинночитаемые значения из `skills/code-proof/PINS.toml` и `breeze/lean/SOURCE` — ровно три ключа, которые читает `ovd-check-proofs.mjs`: `lean-toolchain`, `semantics` (ревизия для `flight`) и `breeze-lean` (ревизия `leanified-hoare-logic`, вендорный снапшот `breeze/lean`); прочие поля PINS.toml, включая ревизии Mathlib/FloatLib, в реестр не переносятся — полные значения остаются в снапшоте `sources/pages/77_code-proof-PINS.toml`. Это не бюрократия: теорема `flight` действует **только для семантики на её закреплённой ревизии** (`FLIGHT.md`, «What the result means»), `breeze` — только для своего снапшота. Без этих полей слепок доказательства в `openspec/proofs/` теряет воспроизводимость (§3.8).
* Каталоги внешних навыков не редактируются; версии фиксируются в `docs/third-party-skills.md`.
* **Лицензия.** `LICENSE` апстрима открывается уведомлением «Codebase is not intended for use to train, fine-tune, distill, evaluate, or otherwise develop ML models» и далее Apache-2.0; ограничение фиксируется в реестре навыков (снапшот `sources/pages/77_code-proof-LICENSE`). Исключение — `skills/code-proof/proofcert/`: файлы, переведённые из dual-licensed исходников CompCert 3.17, под LGPL-2.1+, остальное Apache-2.0. Поскольку `cert`/`proofcert` не задействуются, LGPL-ветка на используемые lane не распространяется. Mathlib и FloatLib подтягиваются Lake на сборке и в репозиторий не входят.
* `openspec init`/`update` в проектном scope (`--scope project`, как настроено на Шаге 2 guide/05a; по умолчанию с 2.1 навыки machine-wide [[3](08_istochniki.md#src-3)]) хранит навыки `openspec-*` в `.agents/skills/`, а из каталогов клиентов (`.qwen/skills/`, `.claude/skills/`) создаёт относительные симлинки; где симлинк невозможен (Windows) или для Eve — копию, причём для Eve из frontmatter вырезается `allowed-tools` (`src/core/shared/shared-skill-install.ts`, `skill-links.ts`, `skill-installer.ts` в исходниках OpenSpec). Остальные навыки клиенты читают напрямую из `.agents/skills/`.
* `/qa-check` — документированное исключение из префикса `ovd-*`: имя задано интерфейсом команды, а не соглашением об именовании (Шаг 5 [руководства](05a_vnedrenie_greenfield.md#шаг-5-установка-локальных-навыков-в-agentsskills)).

## 3.3. Интерфейс, режимы и вывод параметров

Интерфейс ровно один:

```text
/qa-check <свободный текст>
/qa-check lean <свободный текст>
/qa-check headed <свободный текст>
/qa-check lean headed <свободный текст>   # и в обратном порядке: headed lean
```

`lean` и `headed` — необязательные токены в **начале** аргумента, в любом порядке, каждый не более одного раза. Остальная строка — описание проверки. Других режимных ключей нет.

| Токен | Режим по умолчанию (без токена) | С токеном |
| :--- | :--- | :--- |
| *(нет)* | браузер Playwright CLI в headless: `open <url>` без флагов браузера | — |
| `headed` | — | реальный системный Chrome в видимом окне: `open <url> --browser=chrome --headed`; человек может пройти капчу/2FA, рендеринг настоящий |
| `lean` | только браузерная фаза + фаза кода | добавляется формальная фаза `code-proof` (§3.6); браузерная фаза не пропускается |

`headed` не меняет ничего, кроме запуска браузера: вердикты, отчёт и формальная фаза одинаковы в обоих режимах. Если проверка требует взаимодействия с человеком (капча, 2FA, визуальная оценка рендеринга), а токен не задан, агент завершает её как `INCONCLUSIVE` с причиной и рекомендацией перезапуска с `headed` — молча «доигрывать» headless-сессией нельзя.

**Как передаются аргументы.** В Qwen Code нет `$ARGUMENTS`: документация [[80](08_istochniki.md#src-80)] фиксирует, что навык читает аргументы из файла `qwen-skill-args-<name>.txt`, где символы вне `[A-Za-z0-9._-]` заменяются на `_` (для этого навыка — `qwen-skill-args-qa-check.txt`). По наблюдению над рантайгом (класс **Инж.**, справочные доки этих деталей не содержат) рантайм пишет аргументы в этот файл дословно (под `.qwen/tmp/s-<session>/`, каталог игнорируется git) и добавляет к инструкции навыка примечания `<skill-args-file>` с точным путём и `<skill-args>` с текстом аргументов. В `SKILL.md` вся строка после `/qa-check` считается входом навыка, а токены `lean`/`headed` снимает сам навык. Никаких предположений о шаблоне подстановки в других клиентах.

**Стиль навыка — родной диалект Qwen Code.** Текст `SKILL.md` следует структуре qwen-code (identity → `Core Mandates` → `Task Management` → `Primary Workflows` → `Operational Guidelines` → `Final Reminder`), использует `MUST`/`NEVER`/`DO NOT`, dedicated-инструменты (`read_file`, `grep_search`, `glob`, `edit`, `write_file`, `run_shell_command`, `todo_write`, `ask_user_question`), поощряет параллельные read-only вызовы, абсолютные пути для файловых инструментов и few-shot-разметку `<example>`/`<good-example>`/`<bad-example>`. Это стиль реализации, а не новый интерфейс: команда остаётся `/qa-check`.

Параметры агент выводит сам; спрашивает **только** при низкой уверенности:

| Параметр | Как выводится | Если не выводится |
| :--- | :--- | :--- |
| `id` | `[A-Z]+-\d+` в тексте | генерируется `QA-<дата>-<время>` |
| `url` | `https?://...` в тексте; иначе последний подходящий отчёт в `qa-explore/reports/` с переиспользованием URL | **один** уточняющий вопрос |
| `role` | явные маркеры в тексте; иначе если в `qa-explore/auth-*.json` ровно один файл — он | несколько → **один** вопрос; ни одного → public-режим |
| `mode` | есть шаги и/или ожидание → `bug`; только область → `explore` | `explore` |

**Жёсткое правило:** параметр с низкой уверенностью **нельзя использовать молча** — задаётся ровно один вопрос с вариантами. *Knowing but Not Showing* [[101](08_istochniki.md#src-101)]: LLM в свободной форме выбирает «сразу ответить» в >95% случаев и задаёт уточнение примерно в 5%, хотя неоднозначность распознаёт. *Don't Guess, Ask Wisely* [[102](08_istochniki.md#src-102)] (EMNLP 2026): proactive elicitation — отдельная тренируемая способность.

План проверки фиксируется письменно **до** действий [[84](08_istochniki.md#src-84)]:

* `expected` берётся из требований/описания пользователя, а не из наблюдаемого поведения — иначе оракул закрепит сам баг (WebGrader [[94](08_istochniki.md#src-94)], Flow Contract).
* В `explore` допускается лёгкий UTG (UI transition graph) в discovery — Agent+P [[95](08_istochniki.md#src-95)]: −37,70% действий и +14,32% успешности.
* Ранний останов / Loop Breaker — VLAA-GUI [[97](08_istochniki.md#src-97)]; динамический бюджет шагов — More with Less [[98](08_istochniki.md#src-98)] (дополнительная экономия 12–24% стоимости, до 24,30% в отдельных конфигурациях, при сопоставимом или лучшем solve rate).
* Constrained autonomy — Practical Limits [[99](08_istochniki.md#src-99)]: неограниченная автономия в test repair нестабильна, ослабление assert'ов запрещено.

## 3.4. Браузерная фаза (до чтения кода)

1. **Закрыть устаревшую сессию** (без падения, если её нет):
   ```bash
   playwright-cli -s=qa-<id> close 2>/dev/null || true
   ```
2. **Открыть браузер — по токену `headed`:**
   ```bash
   # без headed — headless, браузер по умолчанию Playwright CLI
   playwright-cli -s=qa-<id> open <url>
   # с headed — реальный системный Chrome в видимом окне
   playwright-cli -s=qa-<id> open <url> --browser=chrome --headed
   ```
3. **Если есть `role`:** сначала загрузить состояние, затем перейти на URL (повторный `goto` применяет cookies — проверено локально в spike, документацией не покрыто):
   ```bash
   playwright-cli -s=qa-<id> state-load qa-explore/auth-<role>.json
   playwright-cli -s=qa-<id> goto <url>
   ```
   Файлы `qa-explore/auth-*.json` **никогда не коммитятся** (правила игнора — Шаг 8 guide/05a и §3.8), а отчёт не содержит токены из них. Проверка доступности роли обязательна: при неполной authentication-информации исследование [[86](08_istochniki.md#src-86)] наблюдало деградацию **более чем на 33,3%** в их эксперименте.
4. **Режим `bug`:** выполнить заявленные шаги из плана. **Режим `explore`:** discovery через `find` (без мутирующих действий до фиксации чек-листа), затем выполнить чек-лист.
5. **После каждого ключевого шага** снять наблюдаемое состояние (каталоги создаются один раз: `mkdir -p qa-explore/screenshots qa-explore/reports`):
   ```bash
   playwright-cli -s=qa-<id> snapshot
   playwright-cli -s=qa-<id> console error
   playwright-cli -s=qa-<id> requests --filter=/api/
   playwright-cli -s=qa-<id> screenshot --filename=qa-explore/screenshots/<id>-<step>.png
   ```
   `console error` — сообщения консоли (фильтр по минимальному уровню); `requests --filter` — сетевые запросы по regexp URL; скриншоты с метками — независимо проверяемое evidence. Дословные фрагменты консоли и 4xx/5xx (статус + выдержка тела) — обязательная часть отчёта: WebProber [[91](08_istochniki.md#src-91)] на 120 сайтах и 29 usability issues зафиксировал **85% false positives** в LLM-отчётах, поэтому каждая находка привязана к доказательству.
6. **Зафиксировать вердикт до чтения кода:** `REPRODUCED` / `NOT REPRODUCED` / `PARTIAL` / `FAIL` / `INCONCLUSIVE`.
   * `NOT REPRODUCED` — только при одновременном отсутствии старого дефекта, успешном **PoC+** (PVBench [[87](08_istochniki.md#src-87)]: 209 кейсов, 20 проектов — патч, проходящий PoC, но ломающий PoC+, не является исправлением) и 1–2 граничных проверках (SWExploit [[88](08_istochniki.md#src-88)]: Correct-ASR **0,91** — функционально корректный патч может скрывать уязвимость).
   * При `FAIL` допускается 1–2 повтора: *On the Reliability of Computer Use Agents* [[93](08_istochniki.md#src-93)] фиксирует нестабильность повторных прогонов (`Pass^k`).
   * Краткие пошаговые инструкции предпочтительнее длинных рассуждений: *Brief Is Better* [[92](08_istochniki.md#src-92)] (32 токена, +45% относительной точности в function calling).
7. **Закрыть сессию** в конце браузерной фазы (или перед длительным перерывом) — в обоих режимах:
   ```bash
   playwright-cli -s=qa-<id> close
   ```

## 3.5. Фаза кода (только чтение, после вердикта)

1. Записать в отчёт:
   ```bash
   git rev-parse --abbrev-ref HEAD
   git rev-parse --short HEAD
   ```
2. Если вердикт `REPRODUCED` или `PARTIAL` — прочитать **только** релевантный handler/компонент и добавить раздел `Probable cause (from code)`. Чтение кода вердикт браузера **не отменяет**.
3. Если есть `git diff` (повторная проверка после фикса) — читать только diff; выполнить 1–2 целевые граничные проверки.
4. Финальный независимый аудит изменения — отдельным `/openspec-verify-change`, а не в том же контексте: RETRACE [[90](08_istochniki.md#src-90)] показывает, что независимая двунаправленная реконструкция патча поднимает Pass@1 на **+7,0 п.п.** (GPT-5 mini) и **+3,6 п.п.** (MiniMax M2.5) на mini-SWE-agent / SWE-bench Verified.

## 3.6. `/qa-check lean`: формальная верификация `code-proof`

Режим включается **только явным** токеном `lean`; браузерная фаза при этом не пропускается — формальная проверка дополняет живое воспроизведение.

`code-proof` — agent skill от Meta [[77](08_istochniki.md#src-77)] с тремя lane; `/qa-check lean` использует `breeze` и `flight`, `cert` исключён (§3.2). Теоретическая основа — Leanified Hoare Logic [[78](08_istochniki.md#src-78)], [[79](08_istochniki.md#src-79)].

Навык `qa-check` **не пересказывает** `code-proof`, а загружает внешний навык и следует ему: `Skill { skill: "code-proof" }` или чтение `.agents/skills/code-proof/SKILL.md`, затем lane-manual (`breeze/BREEZE.md` или `flight/FLIGHT.md`). Ground rules, STOP-точки, бюджеты и требования к `REPORT.md`/`TRUST.md`/`DECISIONS.md` из `code-proof` приоритетнее краткого описания здесь. Это правило сознательно нарушено в перечисленных местах, каждое помечено по месту: (а) список lane сужен до `breeze`/`flight`; (б) подшаги `SPOT`/`Mutation Check` в п.4 — надстройка `/qa-check lean`, а не протокол `code-proof`; (в) отказ от апстрим-опций `both`/`promote` (п.2, объявлено как ограничение); (г) в п.7 бюджет считается шире апстрима (все прогоны `lake env lean`, включая мутанты надстройки, а не только Verify/difftest); (д) собственная конвенция пути `Overlay/` для `flight` (п.4). Всё остальное — пересказ апстрима.

| Lane | Когда выбирать | Что делает | Время |
| :--- | :--- | :--- | :--- |
| **breeze** | одна–несколько изолированных функций, локальное постусловие/инвариант | кодирует функции в компактную императивную модель Lean, доказывает или опровергает спецификацию и **переигрывает контрпримеры на реальном коде** | минуты (по lane-таблице апстрима; «секунды на контрпример» — вне снапшота, не гарантируем) |
| **flight** | много взаимодействующих функций, протокол, shared state, межвызовный инвариант | механически переводит код в общую Lean-семантику, проверяет её на компиляторе/интерпретаторе языка и доказывает свойства относительно закреплённой семантики | дни–недели |
| **cert** (не используется) | C-код: отсутствие UB и соответствие спеке в `Csem` | доказательство против Lean-порта CompCert 3.17 | дни–недели |

Три апстрим-ограничения важнее удобства:

* **`cert` нельзя подменить остальными.** `SKILL.md`: «A request to show C free of undefined behaviour or matching its spec belongs to cert»; предлагать надо «самый дешёвый из **установленных** lane, способный поддержать утверждение ровно в той формулировке, в какой оно задано». Поэтому при запросе про «C без UB» агент фиксирует в отчёте: требуемый lane недоступен, а результат `breeze`/`flight` этой формулировки не покрывает.
* **`flight` на хосте без cgroup v2 недоступен** (§3.1: `STOP  memory guard: …`, `PREFLIGHT OK` не появится). На macOS это означает `breeze`.
* **`flight` покрывает лишь подмножество языка.** В `semantics/Languages/` лежат 15 срезов, каждый неполный. Например TypeScript-срез допускает только то, что компилируется в покрытый JavaScript-срез, с параметрами из `number`, `boolean`, `null`, `undefined`, массивов и кортежей; остальное frontend отвергает с причиной (детали — `semantics/Languages/TypeScript/Frontend/FEATURES.md` закреплённого коммита; там же другие гейты: `tsc --noEmit`, запрет `any`, ASCII-идентификаторы, лимиты размера; офлайн-снапшота нет). Отсюда обязательный исход `blocked at translation (N/M)` (п.9) и трёхвариантный STOP шага 4: строить семантику под нужное подмножество (дни) / пойти в `breeze` (минуты) / отложить. Для фронтенда это норма.

Порядок:

1. **Загрузка `code-proof` и общий preflight.** Выполнить `Skill { skill: "code-proof" }` или прочитать `.agents/skills/code-proof/SKILL.md`; после выбора lane открыть `breeze/BREEZE.md` или `flight/FLIGHT.md` и следовать им дословно. Из корня проекта: `bash .agents/skills/code-proof/scripts/preflight.sh` (порядок проб и строки-ассерты — §3.1; успех без `--lane` — префикс `COMMON OK`). `STOP` останавливает затронутую работу: зафиксировать в отчёте и ждать человека. Рассуждение не заменяет проверку Lean, лаунчер на лету не устанавливается.
2. **STOP-вопросы: lane / режим / семантика.** Одним вызовом `ask_user_question` (или одним вопросом, если инструмента нет): lane (`breeze` — для изолированных функций, `flight` — для взаимодействующих), если он не назван в запросе; режим (interactive back-and-forth или autonomous end-to-end — апстрим требует спросить один раз в начале); для `breeze` — семантика с пояснением: `wp` (последовательный код), `sc` (разделяемая память/потоки) или обе (`wp,sc`). Молча выбирать lane, семантику или режим нельзя: это STOP-точки `code-proof`; для `breeze` без названной семантики молчание — тоже STOP (fallback `wp` только при явной передаче выбора человеком). Выбор autonomous-режима lane-STOP не снимает. Отчёт метится `breeze lane` или `flight lane`. Две апстрим-опции в `/qa-check lean` **не поддерживаются и объявляются как ограничение**: `both` (параллельные breeze- и flight-сабагенты) и `promote <name>` (переход в следующий lane с переиспользованием спеков как черновиков, без переноса теорем). Явная просьба человека выносит работу за рамки навыка — в отчёт как отдельную задачу.
3. **Lane-preflight.** Из корня проекта:
   ```bash
   bash .agents/skills/code-proof/scripts/preflight.sh --lane breeze --semantics <wp|sc|wp,sc> <paths...>
   bash .agents/skills/code-proof/scripts/preflight.sh --lane flight <paths...>
   ```
   `--semantics` только с `breeze` (значения через запятую; собирает Lean-библиотеки выбранной семантики — снапшот `preflight.sh:21–22` «builds their Lean libraries»: `wp` по умолчанию, `sc` — `lake build BreezeSc`, около минуты на холодную, дальше секунды). `<paths...>` — проверяемые файлы/каталоги: для `flight` обязательны, для `breeze` факультативны (сообщают язык). Ассерт по дословной строке (§3.1); иначе exit 3 и `PREFLIGHT: <N> STOP(s). Report them to the human and wait.`
   Статусы языков (`ready` / `lacking` / `missing`, определения — `FLIGHT.md` шаг 1) — протокол `flight`: записываются в `NOTES.md`, когда шаг 2 создаст его. `BREEZE.md` `NOTES.md` не упоминает (в апстриме он есть только у `flight`), поэтому гайд вводит собственный оверлей `.code-proof/breeze/<name>/NOTES.md` (как и в `qa-check/SKILL.md`, Шаг 5 guide/05a): туда записываются статусы языков после шага 2 `BREEZE.md` (Encoding); в слепок `openspec/proofs/` этот файл не копируется. Дублирование по строкам preflight допустимо: у `breeze` отсутствующий или неполный язык — `NOTE`, не `STOP` (в `flight` те же случаи — `WARN`). STOP-причины `flight`, специфичные для окружения: недоступный memory-guard бэкенд и отсутствие закреплённой сборки Python-оракула (:496), либо явный `LEANSEM_PYTHON` на непин/несуществующий путь (:468–472); `WARN` (:484) — только когда незакреплённый стандартный интерпретатор заменён найденной закреплённой сборкой; отсутствие `uv` — не STOP (всё — §3.1). `STOP` — вопрос в QA-отчёт (у `flight` также в `DECISIONS.md`), ожидание человека.
4. **Прохождение lane.** Пути скриптов `code-proof` отсчитываются от `.agents/skills/code-proof/`, проектные артефакты — от корня репозитория.

   **`breeze`** (база путей `.agents/skills/code-proof/breeze/`; `$SKILL` в BREEZE.md — эта папка): run-каталог `.code-proof/breeze/<name>/` в корне репозитория; при первом запуске `.code-proof/breeze/` добавляется в `.git/info/exclude`, если ещё не игнорируется — в каркасе условие выполняется сразу (`.code-proof/` уже в `.gitignore`, правка не требуется; шаг остаётся для проектов с выборочной `.gitignore`); scout-сабагент эту правку не делает — только оркестратор. Шаги 1–5 по BREEZE.md:
   * **1. `INPUT.md`** — неизменённая копия исходника (изменённая копия — другой вариант, не доказательство об оригинале), исходный путь + ревизия или `sha256`, неформальная спецификация дословно, тесты, типы входа/выхода, законный домен вызывающего. Отдельно перечисляется, что спека оставляет неуточнённым: разрешение равенства (tie-breaking), порядок, поведение на ошибке.
   * **2. `Verify.lean`/`Verify_<sem>.lean`** с секцией `/-! ## Encoding` + `LEDGER.md`/`LEDGER_<sem>.md`: на каждый нетривиальный конструкт — класс `exact`/`over`/`under`/`divergent`, домен, кадр состояния и эффектов, подтверждающее доказательство; арифметика требует строку, если важны ширина, преобразование или переполнение. Плюс well-formedness: `example : checkProgram prog = true := by decide` для `wp`, `example : WfCProgram prog := by decide` для `sc`.
   * **3. Спецификация** в секции `/-! ## Specification`, и **обязательная третья секция после неё** (например `/-! ## Proof`): `breeze_check.py` замораживает файл до следующего заголовка `/-! ## `, без третьей секции доказательство попадёт в замороженную область — чекер выдаст `FAIL` в первой строке. Апстрим гарантирует только то, что первая строка — `PASS` или `FAIL` (снапшот `BREEZE.md` — «first line `PASS` or `FAIL`»); конкретный формат `breeze-check: PASS <theorem> (proof|refutation)` / `breeze-check: FAIL <гейт>: <причина>`, отсутствие вердикта «form» и коды выхода 0/1/2 = pass/fail/usage — наблюдение над рантайгом этой сборки, снапшотом не зафиксировано (офлайн-копии `breeze_check.py` в `sources/` нет). До заморозки — compile-проверки, что `post` принимает каждый ожидаемый вывод и отвергает правдоподобный неверный. Затем **native comparison** — штатный апстримовый шаг, обусловленный безопасностью: выполняется, когда источник без риска запускается в approved isolated harness; при невозможности (нет изоляции/тулчейна/approval) апстрим требует записать причину в ledger и отчёт — пропуск с записанной причиной допустим, молчаливое исключение нет. Проведённое сравнение: парные прогоны кодировки и исходника в `difftest/` на граничных и случайных входах `pre`, ровно один результат кодировки и один нативный на вход (`bin/difftest-compare`), согласовавшиеся/расходящиеся/не-запущенные считаются раздельно; компиляции `difftest` **входят в бюджет ≤25 на семантику**. Только после этого — `breeze-freeze Verify*.lean` и `frozen: <hash>` под `## Frozen` в ledger.
   * **4. Теорема** `<f>_ok` (для `sc` — `LHL.Conc.CHolds spec prog`). Опровержение пробуется первым: под `wp` — прогоны референс-интерпретатора с закрытием `decide`/`rfl`; под `sc` — **явная `Reach`-деривация одного переплетения, потому что поиска переплетений в breeze нет**. Доказательства — WP (`WpD`) либо rely-guarantee/инвариант (`LHLConc.RG`, `CSafe.of_invariant`). Итерации: `lake env lean <абсолютный путь>/Verify*.lean` из `.agents/skills/code-proof/breeze/lean`, лимит ≤25 компиляций на семантику; на исчерпании вердикта нет → `inconclusive` (для `sc` без контрпримера — `no counterexample found (not a search)`).
   * **5. Гейт `PASS` и replay.** Вердикт засчитывается только после `PASS` от `python3 .agents/skills/code-proof/breeze/bin/breeze_check.py <абсолютный путь Verify>`: он компилирует и аудитит точное утверждение выбранной семантики, замороженные определения, хеш и допустимые аксиомы (только `propext`, `Classical.choice`, `Quot.sound`). Проверенный файл обязан не содержать `sorry`, `native_decide`, новых `axiom`, а также `#eval`, `#guard_msgs`, `macro`, `macro_rules`, `syntax`, `elab`, `run_cmd`, `initialize`, `unsafe`, `extern` и любого использования `IO`, `System`, `Lean`; в замороженной зоне дополнительно запрещены `notation`, `set_option` и атрибуты (позже разрешены только `@[simp]` и `@[irreducible]`); импорты — строго по allowlist выбранной семантики из вендорного снапшота (общий префикс права не даёт); namespace закрывается после доказательства. Успешная компиляция сама по себе вердиктом не считается. Replay: `python3 .agents/skills/code-proof/breeze/bin/breeze_replay.py <run folder>` со свидетелем `replay.<ext>` (`wp`) или `replay_<sem>.<ext>` (`sc`); коды обёртки: 0 reproduced, 1 not reproduced, 3 not run, 4 error, 2 usage (сама реплей-программа сообщает заявленное поведение exit 42). `REPORT.md` начинается с `# <entry function> — breeze lane: <outcome>`. В unattended-sweep действует раздел BREEZE.md «Automatic bug-hunting mode» (`repro_original.sh`, воспроизведение в исходном проекте обязательно для `bug confirmed`, никаких unconfirmed-списков, бюджет ~10 мин на цель и 5 мин на scout).
   * **Границы `sc`-семантики** (критично для QA-охоты на гонки): релаксированные и acquire/release атомики кодируются, но исполняются только их SC-переплетения — такие строки ledger помечаются `under`, а в отчёте отдельной строкой указывается, что weak-memory поведения не проверялись; ни `Holds`, ни `CHolds` не устанавливают терминацию и отсутствие взаимоблокировок (взаимоблокировка без нарушения постусловия — не нарушение).

   **Надстройка `/qa-check lean` поверх breeze-протокола (правило 12 `AGENTS.md`; это НЕ шаг `code-proof`, исходы lane она не переопределяет).** После написания спецификации и до присвоения `Proven`:
   * **(a) `SPOT / refute`.** Минимум 1 позитивный пример и 1 ложный «близнец», отвергаемый спецификацией. Проверяются обе стороны связки: в Lean — те самые pre-freeze compile-проверки `post` (апстрим); в реальном коде — нативный прогон свидетеля на согласованность с `spot`. «Lean принял, а реальный код на этом входе ведёт себя иначе» = расходится кодировка, а не доказательство.
   * **(b) `Mutation Check` — проверка разрешающей способности спеки.** Скопировать **`Verify*.lean` целиком** в `.tmp/mutation/<mutant>/` (оригинал, запускаемый run-каталог и замороженный файл не изменяются), внести в **кодировку `prog`** этой копии файла один точечный дефект на ключевую клаузу (`>=` → `>`, убрать проверку роли, инвертировать условие выхода), `spec` оставить прежним; попытаться доказать `<f>_ok` для мутанта. Мутант, который по-прежнему принимает спеку, — спека не различает поведение: флаг `WEAK_SPEC`, статус `Proven` не ставить. Лимит: 1–2 мутанта на ключевое условие, компиляции мутантов входят в тот же бюджет ≤25; после завершения `.tmp/mutation/` удалить или оставить в игнорируемом `.tmp/`. Почему именно так: мутация *копии исходника* не меняет `prog`, теорема остаётся доказуемой и проверка даёт ложный `WEAK_SPEC` на каждом мутанте; правка же оригинального `Verify*.lean` в замороженной области ломает хеш freeze и даёт `FAIL` по формальной причине, не связанной с силой спеки. Мутант — диагностика чувствительности, не доказательство: `breeze_check.py` на нём не запускается и в `REPORT.md` как вердикт не учитывается.
   * **(c) Запрет ослабления спеки.** Если доказательство не сходится из-за противоречия в самой спецификации, теорему не ослаблять (апстрим: «Never weaken the claim to close a proof») — остановиться и вернуть человеку токен **`[LEAN-SPEC-CONFLICT]`**. Не путать с `[SPEC_CONFLICT]` из `/ovd-fix-findings` и `AGENTS.md` (там противоречие внутри `openspec/specs/` → `/openspec-update-change`).

   **`flight`** (база скриптов `.agents/skills/code-proof/`, проект — `.code-proof/flight/`): шаги 1–8 FLIGHT.md — preflight (`PREFLIGHT OK`, хост-требование — §3.1); `bash .agents/skills/code-proof/scripts/init-project.sh <Name> .code-proof/flight`; фиксация oracle (производственный режим подтверждает человек; для C/C++ — `scripts/cdb-oracle-pin.sh` из `compile_commands.json`; никаких незаполненных `FIXME` и неразрешённых отклонений от `oracle.toml`); survey и `obligations.toml` (`[[fn]]`/`[[pinned]]`/`[[assumption]]`/`[[prop]]`); translation/semantics gate — отказ frontend это **STOP** с тремя вариантами (строить семантику / `breeze` / отложить); после одобрения человека строить — перезапуск preflight с `CODE_PROOF_BUILD_APPROVED=1`, иначе coverage-`STOP` не снимается (FLIGHT.md шаг 1, `preflight.sh:583–587`); расширение языка — в `semantics/` на ветке `dev` с PR наверх по `semantics/AGENTS.md`, проектные API — только в overlay проекта (конвенция руководства, не цитата апстрима: путь `Overlay/` в снапшоте `FLIGHT.md` не встречается); исход — `blocked at translation (N/M)`; черновики свойств в `.code-proof/drafts/` → **STOP** на утверждение человеком (свойства пишет и пиннит человек: `Props/` и `pinned/Pinned/Challenge.lean`; не утверждать свойства самому); доказательства (полный гейт `check.sh`; `audit.sh` → `AUDIT OK`; `pin-check.sh`, инструменты — `scripts/setup-pin-tools.sh`, нужен `go`; back-test на родителе исторического фикса либо owner-approved negative checks; без доказанного safety companion утверждение остаётся квалифицированным); **scout** (после шага 3 breeze-прогон рядом с flight, пишет только в свой run-каталог, 25 компиляций на функцию, находки классифицируются на шаге 7 и не засчитываются в прогресс flight); findings **STOP** (отчёт по severity, без фиксов и контактов с владельцами); `TRUST.md`/`REPORT.md`; `scripts/status.sh` (`STATUS.md`/`STATUS.json` — производные от сборки, руками не правятся) и `scripts/memguard.sh` — по инструкции lane-manual.

5. **Изоляция и запрет побочных эффектов.** Запуск только в изолированном `git worktree` или контейнере; проверяемый исходник не изменяется без явной просьбы (фиксы вне покрытия доказательства; в scout-режиме раздел `## Fix` не пишется вовсе). Native comparison/replay требует подтверждённой изоляции сети, файловой системы и credentials, scratch-данных. Запуск против production/live-сервисов, контакт с владельцами, открытие issue и merge без явной авторизации запрещены. Сборки могут исполнять код (`#eval`, `run_cmd`, макросы, build-скрипты) — работать только в разрешённой границе исполнения. **Изоляцию ставит человек, а не навык:** `breeze_replay.py` не изолирует сетевые и файловые эффекты, `flight` требует сетевой namespace без исходящих соединений, изоляционного бэкенда для macOS в апстриме нет — `FLIGHT.md` (раздел scout) говорит именно про scout-реплеи: «Since no isolation backend ships for macOS, scout replays there stay "not replayed" unless the human supplies one». Детекторы — часть гарантии: C-реплей собирается `gcc -g -O0 -ftrapv` с valgrind, если он нужен примеру (нет требуемого детектора → исход `not run`, а не согласие, BREEZE.md); `sc` — `-pthread` и ThreadSanitizer (если доступен) (чистый выход без TSan гонку не исключает). Такие случаи фиксируются как `bug suspected`/`not run`, никогда как «не воспроизведено».
6. **Артефакты.** Каталог `.code-proof/` игнорируется git. В breeze-пробеге run-каталог `.code-proof/breeze/<name>/` (`INPUT.md`, `NOTES.md` — оверлей гайда из п.3, `Verify*.lean`/`Verify_<sem>.lean`, `LEDGER*.md`, `REPORT.md`, при нативном сравнении — `difftest/`); при первом запуске он добавляется в `.git/info/exclude`, если ещё не игнорируется (см. п.4; в каркасе — no-op ради `.gitignore`). В отчёте фиксируется путь к артефактам. В слепок `openspec/proofs/<module>/` копируется только разрешённый состав по нормативу `openspec/proofs/README.md` (Шаг 8, п. 7 guide/05a) — `NOTES.md` и `difftest/` слепком не являются и остаются в `.code-proof/`.
7. **Бюджеты.** Лимиты самого `code-proof`: `breeze` — ≤25 компиляций Lean на семантику (**считаются все прогоны `lake env lean`: `Verify*`, файлы `difftest/` и мутанты надстройки п.4**) и ~10 минут на цель в unattended-режиме (5 минут scout); `flight` — time-box на трек и контрольные точки, тяжёлые команды — только через `scripts/memguard.sh` (не более `MEMGUARD_SLOTS` сборок одновременно; слоты — не ограничение памяти, §3.1). При исчерпании бюджета — остановить цель, записать причину в артефакты lane и отдать outcome по шаблону (`inconclusive`, `no counterexample found (not a search)` и т.п.). Property-based тесты (Hypothesis / fast-check) — необязательный fallback, не замена `proved`.
8. **Границы гарантии и Self-Debug.** `proved` корректен **только в рамках закодированной модели (breeze) или закреплённой протестированной семантики (flight)**. В breeze связь «кодировка ↔ исходник» держится на ledger и нативном сравнении и сама теоремой не является; в flight выводы привязаны к **конкретной ревизии семантики** и требуют перепроверки при её изменении. Отсутствие доказательства (в том числе не нашедшийся контрпример) дефект не подтверждает. Native replay подтверждает дефект только на неизменённом исходнике, с законным входом и через подходящий канал наблюдения; иначе это `bug suspected` или unresolved candidate. Подтверждённая находка или `replay.*` — внешний сигнал Self-Debug (правило 3 `AGENTS.md`) для `/ovd-fix-findings`; править исходник или связываться с владельцами во время формальной проверки нельзя.
9. **Отдельный блок отчёта** (не смешивать с браузерным вердиктом):
   * метка `breeze lane` или `flight lane`;
   * `lane`: `breeze` или `flight`; `semantics`: `wp`/`sc` (или обе) для `breeze`; для `breeze` — одна строка outcome на каждую выбранную семантику, в заголовке — сильнейший поддержанный исход, без распространения строки на другую семантику;
   * `outcome` **строго из таблицы lane** (`breeze/references/report-template.md` — офлайн-копии нет, утверждения сверены по закреплённому коммиту; `FLIGHT.md` шаг 8):
     * `breeze`: `no bug found in the encoding`, `no bug found in the encoding, under assumptions`, `bug confirmed`, `bug suspected`, `spurious counterexample`, `inconclusive`, `no counterexample found (not a search)`;
     * `flight`: `no bug found in the translation (semantics <rev>)`, `no bug found in the translation, under assumptions`, `bug confirmed`, `blocked at translation (N/M)`, `inconclusive`. Свободного `bug suspected` у flight нет: неподтверждённый кандидат шага 7 остаётся кандидатом/лидом;
   * `spot/refute`: `<pass/fail>` — поле надстройки (п.4), не outcome lane;
   * `mutation check`: `<killed>/<total>` — то же поле надстройки; если `killed < total` — флаг **`WEAK_SPEC`** отдельной строкой как признак доверия к спеке; outcome lane он **не подменяет** (в отчёте остаётся корректный `no bug found in the encoding, under assumptions`/`inconclusive` с пояснением);
   * `[LEAN-SPEC-CONFLICT]` — открытый вопрос человеку (см. (c)), не статус доказательства;
   * `scope theorem`: что именно доказано/опровергнуто, для каких входов и какой модели (для `flight` — имя pinned-утверждения и ревизия семантики; для `breeze` — имя теоремы, хеш freeze и классы ledger);
   * `not checked`: что осталось вне модели/семантики (терминация, взаимоблокировки, weak-memory, непокрытые конструкции языка, сторонние эффекты, production-режим сборки);
   * ограничения доверия/допущения (`LEDGER.md`, `TRUST.md`);
   * открытые STOP/вопросы; каждое решение autonomous-режима с причиной; refusals по `both`/`promote`/`cert` с причиной (§3.2 — `cert`, п.2 — `both`/`promote`);
   * пути к `REPORT.md`/`LEDGER.md`/`replay.*` (у `flight` — также `TRUST.md`/`DECISIONS.md`/`STATUS.md`).

## 3.7. Отчёт (SBTM + PROOF)

Отчёт пишется в `qa-explore/reports/<id>-<ts>.md`. Каталогов `qa-explore/reports/` и `qa-explore/screenshots/` в каркасе нет — их создаёт сам `/qa-check` через `mkdir -p` (полный текст SKILL.md — Шаг 5 guide/05a). Отчёты коммитятся как evidence, но **без PII и секретов**. Структура — по Session-Based Test Management [[83](08_istochniki.md#src-83)]:

* **Charter** — цель сессии одной фразой.
* **Область и предусловия** — URL, режим браузера (`headless`/`headed` + версия запускаемого браузера), роль/`state-load`, build (branch + SHA), окружение.
* **Время сессии и TBS** (Test / Bug / Setup).
* **Шаги и evidence** — пронумерованные шаги с ожидаемым/фактическим, скриншоты с метками, дословный `console`, `requests` 4xx/5xx со статусом и выдержкой тела.
* **Вердикт** — один из `REPRODUCED` / `NOT REPRODUCED` / `PARTIAL` / `FAIL` / `INCONCLUSIVE`; для `NOT REPRODUCED` — PoC+ и граничные проверки.
* **Probable cause (from code)** — только после вердикта (branch/SHA, файл/символ, гипотеза).
* **Formal verification (`lean`)** — отдельный блок из §3.6 (если режим включён).
* **PROOF** — **P**ast (что тестировалось), **R**esults (что найдено), **O**bstacles (что мешало), **O**utlook (что осталось), **F**eelings (качественная оценка).

Привязка к проверяемому evidence обязательна; «проблем нет» без доказательства запрещено. Cut-point replay (Chronicle [[96](08_istochniki.md#src-96)]) допустим для повторной проверки без полного перезапуска, но в отчёте указывается, какой участок переигран и на каком состоянии.

## 3.8. Стыковка с OpenSpec и гейтами

* **Почему не `review.xml`.** `review.xml` — pre-code артефакт с жёстким XSD-контрактом (`ovd-review.xsd`: `<review status=…>` → `requirement` → `finding` → `verdict`). Запись туда QA-находок или формальных артефактов сломает `xmllint`, а `/qa-check` работает после кода и является advisory. `openspec/config.yaml` не меняется.
* **`/ovd-fix-findings`.** Подтверждённый браузером дефект или подтверждённая находка/`replay.*` из `lean` — внешний сигнал Self-Debug (правило 3 `AGENTS.md`): перед фиксом агент письменно объясняет поведение и причину, затем делает минимальную правку и прогоняет тесты. Формальный результат не подменяет `/openspec-verify-change`.
* **Гейты.** `pre-commit`/CI не блокируются `/qa-check`; отчёт и артефакты — вход для fix-findings, ревью или отдельного change-цикла.
* **Разделение `.code-proof/` и `openspec/proofs/`.** `.gitignore` каркаса не ослабляется (норматив — сам файл, Шаг 8, п. 2 guide/05a): кэши и разовые расследования `/qa-check lean` остаются в игнорируемом `.code-proof/`. Кэш Lean кладётся **внутрь** установленного навыка (`.agents/skills/code-proof/breeze/lean/.lake/`) и покрывается глубиной паттерна `.lake/` — правило зафиксировано комментарием в `.gitignore`. Для долгоживущих доказательств `x-formal: breeze|flight` в git-tracked `openspec/proofs/<module>/` копируется минимальный текстовый слепок: разрешённый состав по lane, запрещённые файлы, ограничение слепка (пригоден для freeze-аудита и проверки свежести, но не воспроизводит контрпример нативно — см. README) и формат машинной директивы `INPUT.md` нормативно заданы в `openspec/proofs/README.md` (Шаг 8, п. 7 guide/05a) и здесь не пересказываются; свежесть проверяется в CI скриптом `scripts/ovd/hooks/ovd-check-proofs.mjs` (не в `pre-commit`).
* **Машинная директива `INPUT.md`.** Одного `sha256` исходника мало: гарантия привязана к окружению доказательства, поэтому директива обязана нести и его атрибуты — синтаксис (`=`, не `:`), полный список обязательных полей (`source`, `sha256`, `lane`, `toolchain`, `pins`, плюс `semantics`/`frozen` для `breeze` и `pinned` для `flight`) и правила их сверки с ledger и реестром нормативно заданы в `openspec/proofs/README.md` (Шаг 8, п. 7 guide/05a) и здесь не пересказываются. Основание сверки ревизий — «Что закрепляется» в §3.2: теорема действует только для закреплённой ревизии/снапшота. Все гейты (`ovd-validate-review.mjs`, `ovd-check-ast-rules.mjs`, `ovd-check-context-rot.mjs`, `ovd-check-proofs.mjs`) требуют запуска из корня репозитория и падают с `FAIL` иначе — из подкаталога монорепо их относительные пути не найдены, и `exit 0` означал бы не «чисто», а «ничего не проверено».
* **Ignore-правила** нормативны файлом каркаса `.gitignore` (Шаг 8, п. 2 guide/05a) — QA/Lean-артефакты, сырые аргументы вызова навыка в `.qwen/tmp/` и скриншоты шагов из §3.4 перечислены там и здесь не пересказываются. Отчёты `qa-explore/reports/*.md` намеренно **не** игнорируются и коммитятся как evidence без PII/секретов.

## 3.9. Таблица решений

| Решение в `/qa-check` | Какую проблему решает | Источник | Класс |
| :--- | :--- | :--- | :--- |
| Plan-then-execute: план и `expected` фиксируются до действий | ReAct/страница может переписать задачу; оракул из поведения закрепляет баг | [[84](08_istochniki.md#src-84)], [[94](08_istochniki.md#src-94)] | C |
| Браузерная фаза до чтения кода | Предвзятость подтверждения: код «выглядит корректно», хотя баг воспроизводится | [[89](08_istochniki.md#src-89)] | A |
| Реконструкция контекста и discovery | Потеря состояния при воспроизведении веб-бага | [[85](08_istochniki.md#src-85)] | C |
| Проверка auth-предусловий | Деградация >33,3% в эксперименте при неполной authentication-информации | [[86](08_istochniki.md#src-86)] | C |
| `PoC+` и граничные проверки обязательны | Патч убирает старый крах, но ломает семантику или оставляет обход | [[87](08_istochniki.md#src-87)], [[88](08_istochniki.md#src-88)] | C |
| Независимый финальный `verify` | Проверка патча в том же контексте снижает объективность | [[90](08_istochniki.md#src-90)] | C |
| Evidence: скриншоты, консоль, сеть | 85% false positives в LLM-отчётах по юзабилити | [[91](08_istochniki.md#src-91)] | C |
| Краткие пошаговые инструкции | Длинные рассуждения деградируют точность function calling | [[92](08_istochniki.md#src-92)] | C |
| Повтор 1–2 раза при `FAIL`, `Pass^k` | Агент может провалиться при повторе | [[93](08_istochniki.md#src-93)] | C |
| Лёгкий UTG в discovery | Лишние действия и потеря успешности | [[95](08_istochniki.md#src-95)] | C |
| Cut-point replay | Повторная проверка без полного перезапуска | [[96](08_istochniki.md#src-96)] | C |
| Loop Breaker и ранний останов | Зацикливание и лишние шаги | [[97](08_istochniki.md#src-97)] | C |
| Динамический бюджет шагов | Фиксированный лимит хуже динамического | [[98](08_istochniki.md#src-98)] | C |
| Constrained autonomy, запрет ослабления assert'ов | Неограниченная автономия нестабильна | [[99](08_istochniki.md#src-99)] | C |
| «На всякий случай» не добавляют тесты | Лишние/нерелевантные тесты ухудшают reasoning accuracy (TestPrune); `/qa-check` проверяет только запрошенное поведение — автоматической минимизации уже написанного покрытия ни один навык стека не делает | [[100](08_istochniki.md#src-100)] | C |
| Один вопрос при низкой уверенности | LLM редко задаёт уточнения, хотя распознаёт неоднозначность | [[101](08_istochniki.md#src-101)], [[102](08_istochniki.md#src-102)] | C / A |
| Headless по умолчанию; реальный Chrome — только по токену `headed` | Основной прогон автономен и не требует открытого окна; видимый Chrome нужен там, где нужен человек (капча, 2FA, настоящий рендеринг) — иначе headless-сессия врёт именно на этих проверках | [[81](08_istochniki.md#src-81)], [[82](08_istochniki.md#src-82)] | Инж. |
| `code-proof` в фазе `lean`, два lane из трёх | Формальные свойства для всех входов, а не одного сценария; модель/семантика ограничивают гарантию; `cert` исключён как недоступный вне Linux x86_64 и не заменяемый | [[77](08_istochniki.md#src-77)], [[78](08_istochniki.md#src-78)], [[79](08_istochniki.md#src-79)] | Инж. / C |
| Хост-гейт `flight` (Linux + systemd/cgroup v2) | Иначе `memguard.sh --probe` даёт STOP и формальная фаза не стартует вовсе | [[77](08_istochniki.md#src-77)] | Инж. |
| Разметка надстройки (`SPOT`/`Mutation Check`/`WEAK_SPEC`/`[LEAN-SPEC-CONFLICT]`) как OVD, а не `code-proof` | Пересказ апстрима выдаётся за его протокол и расходится с текстом навыка; мутация копии исходника не проверяет спеку | [[77](08_istochniki.md#src-77)] | Инж. |
| `openspec/proofs/` фиксирует toolchain и ревизию семантики | Теорема валидна только для закреплённой семантики/снапшота; `sha256` исходника это не фиксирует | [[77](08_istochniki.md#src-77)] | Инж. |
| SBTM + PROOF отчёт | Воспроизводимость сессии и честная фиксация ограничений | [[83](08_istochniki.md#src-83)] | Инж. |
| Plan-once grounding (опционально) | Стоимость: −83,6% input tokens, −67,3% LLM calls, −80,4% стоимости при −3,2 п.п. accuracy | [[103](08_istochniki.md#src-103)] | C |

→ [Список используемых источников](08_istochniki.md)
