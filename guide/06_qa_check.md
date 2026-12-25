# 6. `/qa-check`: проверка багов в реальном Chrome и формальная верификация

← [Содержание](../README.md#содержание)

`/qa-check` — локальный навык (advisory), который превращает одну команду в структурированную QA-проверку: открывает **реальный Chrome** в видимом окне, воспроизводит или исследует поведение, собирает проверяемые доказательства и только потом читает код. В режиме `/qa-check lean` к фазе кода подключается формальная верификация через [code-proof](08_istochniki.md#src-77) (Lean 4: из трёх lane — `breeze`, `flight`, `cert` — используются два, `breeze` и `flight`).

Навык живёт **вне** жизненного цикла OpenSpec: он не пишет `review.xml`, не меняет `openspec/config.yaml` и не становится жёстким гейтом `pre-commit` или CI. Его результат — отчёт в `qa-explore/reports/` и, при явном `lean`, отдельный формальный блок с воспроизводимыми артефактами.

## 6.0. Принцип: сначала браузер, потом код

Пока браузерный вердикт не зафиксирован в отчёте, агент **не читает исходники**. Это жёсткое ограничение, а не рекомендация: код должен объяснять уже наблюдавшееся поведение, а не подсказывать, что «должно было» произойти.

Обоснования:

* **Предвзятость подтверждения.** В исследовании *When AI Agrees Too Much* [[89](08_istochniki.md#src-89)] состязательный фрейминг склонил LLM-ревью к ложному выводу: в Table II (14 910 запросов) снижение детекции достигало **16–93 п.п.**; отдельно зафиксированы **97% (32/33)** и **≥88% apparent FP** — это три разные метрики, их нельзя сливать в одну формулировку «88% ложных проблем нет». Браузер видит фактическое поведение до того, как код создаст удобную историю.
* **Plan-then-execute.** *Web Agents Should Adopt the Compile-and-Execute Paradigm* [[84](08_istochniki.md#src-84)] показывает, что явный план до действий (81% WebArena) снижает риск того, что недоверенный контент страницы перепишет задачу. В `/qa-check` план — это список шагов проверки и ожидаемых исходов, зафиксированный до кликов.
* **Реконструкция контекста.** ReBug [[85](08_istochniki.md#src-85)] на 667 реальных веб-багах получает RSR 49,96%, TCR 74,96% и AESR 86,54% именно за счёт явной реконструкции контекста и state-aware исполнения. В `/qa-check` это discovery-план и фиксация состояния до/после шага.

## 6.1. Инструменты и требования

| Инструмент | Зачем | Установка / проверка |
| :--- | :--- | :--- |
| **Node.js ≥ 22.20.0** | OpenSpec, Qwen Code, Playwright CLI (пин стека руководства; апстрим CLI требует ≥ 20 [[81](08_istochniki.md#src-81)]) | `node -v` |
| **Google Chrome** | Живой браузер в видимом окне; капча и 2FA — вручную | системный Chrome (`--browser=chrome`) |
| **Playwright CLI** `@playwright/cli` (проверено `0.1.27`) | Открыть страницу, найти элемент, кликнуть, снять консоль, сеть и скриншот | `npm install -g @playwright/cli@0.1.27`; `playwright-cli --version` [[81](08_istochniki.md#src-81), [82](08_istochniki.md#src-82)] |
| **OpenSpec 2.4.1** | Change-цикл для последующего фикса | см. Шаг 1 [руководства](03_vnedrenie.md#шаг-1-установка-базовых-cli-утилит) |
| **Qwen Code** | Читает проектные навыки из `.agents/skills/` | `qwen --version` |
| **elan (Lean 4)** — только для `lean` | Менеджер версий Lean; ставит toolchain, закреплённый в навыке (`semantics/lean-toolchain`, для проверенной выгрузки — `leanprover/lean4:v4.35.0`), и даёт `lake`/`lean`. `preflight.sh` сверяет `breeze/lean/lean-toolchain` с `semantics/lean-toolchain` | `curl https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh -sSf \| sh` |
| **bash, python3 ≥ 3.11, git** | Preflight и скрипты `code-proof`, все lane | `bash --version`, `python3 --version`, `git --version` |
| **jq** | Апстрим требует его для всех lane (README: «all lanes»; снапшот `prerequisites.json` — `required: true`), но в исполняемом контуре единственный обязательный потребитель — `scripts/cdb-oracle-pin.sh` (`flight`); `breeze` требует только `python3`, а `preflight.sh` печатает по нему только `WARN` — проверять явно | `jq --version` |
| **uv** — только для `flight` | `preflight.sh` требует **точно закреплённый** интерпретатор Python для oracle (не просто «≥ 3.11»); сам по себе uv не обязателен: авто-найденный вне uv незакреплённый интерпретатор даёт `WARN` (снапшот `77_code-proof-preflight.sh:484`), `STOP` — когда закреплённой сборки нет ни через PATH, ни через uv (:496), ИЛИ когда `LEANSEM_PYTHON` выставлен человеком на непин/несуществующий путь (:468–472, «report it, never override»); remedy — `uv python install <version>` и `export LEANSEM_PYTHON="$(uv python find <version>)"` | `uv --version` |
| **go** — только для `flight` | Сборка pin-tools (`scripts/setup-pin-tools.sh`: comparator, lean4export, landrun), без них шаг 6 не выполняет `pin-check.sh` | `go version` |
| **clang** — опционально, для `flight` | Reference-оракул C/C++ в семантике: закрепляется не «что стоит в PATH», а версия из `compile_commands.json`/`oracle.toml` (вывод `cdb-oracle-pin.sh`); для `cert` нужен ещё и `gcc -E`, но `cert` вне контура | `clang --version` |
| **Linux + systemd user session с cgroup v2** — только для `flight` | Тяжёлые сборки запускаются через `memguard.sh`, который умеет ограничивать память только `systemd-run --user --scope`; отказ пробы — это `STOP` preflight (строки зафиксированы снапшотами `sources/pages/77_code-proof-memguard.sh` и `…-preflight.sh`) | `bash .agents/skills/code-proof/scripts/memguard.sh --probe` |
| **Сеть для Lake** — только для `flight` | Первая сборка семантики/зависимостей | нужна при первом `flight`; `breeze` офлайн после установки Lean (`breeze/lean` — вендорный снапшот с `lake-manifest.json` и без Mathlib) |

**Порядок проверок `preflight.sh` и его итоговые строки (важно для ассертов в шаге 3 §6.6).** Скрипт сам определяет свой каталог (`here=$(cd "$(dirname "$0")/.." && pwd)`), поэтому вызов одинаково корректен из каталога навыка (`bash scripts/preflight.sh …`, как в апстриме) и из корня проекта по абсолютному пути (как в этом руководстве); относительные `<paths...>` в обоих случаях отсчитываются от текущего каталога — передавайте пути проверяемого проекта. Вывод — одна строка на проверку со статусом `OK`/`NOTE`/`WARN`/`STOP`; exit 0 только если `STOP` не напечатан, exit 3 — есть `STOP`, exit 2 — ошибка использования. Без `--lane` сначала идёт **офлайн-проба лаунчера** `breeze_check.py --help` (нужен `python3 ≥ 3.11`), затем общие Lean-проверки (`elan`/`lake`/`lean`), равенство toolchain и `lake build` в `breeze/lean`; успех — строка с префиксом **`COMMON OK`** (снапшот печатает `COMMON OK: pick the lane (…)` — ассерт по префиксу, не точное равенство). `--lane breeze` печатает **`PREFLIGHT OK (breeze lane)`**, `--lane flight` — **`PREFLIGHT OK`**, `--lane cert` — **`PREFLIGHT OK (cert lane)`**; у `flight` и `cert` проба лаунчера пропускается, общие Lean-проверки остаются. Все цитированные строки и коды выхода зафиксированы снапшотами закреплённого коммита: `sources/pages/77_code-proof-preflight.sh`, `…-memguard.sh`, `…-prerequisites.json`.

**Ограничение хоста для `flight`.** `memguard.sh` ограничивает память только через verified capped `systemd-run --user --scope` на cgroup v2; на macOS (и любом хосте без него) `memguard.sh --probe` падает, а `preflight.sh --lane flight` печатает по этому поводу `STOP  memory guard: …` (стоп-префикс — две паузы; снапшот `77_code-proof-preflight.sh`) — то есть **`PREFLIGHT OK` для `flight` на macOS недостижим** (`SKILL.md`, «Resource admission is not a hard cap»; `FLIGHT.md`, шаг 1: «An unusable memory-guard backend is a STOP»). На таком хосте рабочая опция — `breeze`; `flight` требует Linux с systemd user session и делегированными cgroup v2. Мелкие зависимости пробега: пробе memguard-пробы нужен `timeout` (coreutils), для слотов достаточно `flock` **или** perl; `gh` + origin-remote у чекаута `semantics/` нужны только для отправки расширений наверх — без них preflight даёт `WARN` («semantics changes cannot be offered upstream from here (step 4): tell the human now»); свободный диск ниже `DISK_MIN_FREE_GB` (по умолчанию 15) — тоже `WARN`.

**Почему именно видимый Chrome, а не headless-shell.** Playwright CLI по умолчанию работает headless [[81](08_istochniki.md#src-81)]. Для QA это не подходит: капчу и 2FA должен уметь пройти человек, а рендеринг/GPU-поведение должны быть настоящими. Поэтому навык жёстко фиксирует **`--browser=chrome --headed`** — используется уже установленный системный Chrome [[81](08_istochniki.md#src-81), [82](08_istochniki.md#src-82)].

## 6.2. Установка навыков

Все три навыка лежат в переносимом каталоге `.agents/skills/` (его читают клиенты из списка Supported Tools — Qwen Code, Gemini CLI, OpenCode, Claude Code, Codex [[3](08_istochniki.md#src-3)]; в Qwen Code проектные навыки подхватываются без перезапуска — по наблюдению на закреплённой сборке, класс Инж.):

```bash
# 1. Официальный скилл Playwright CLI — именно --skills=agents (дефолт --skills ставит в .claude/skills)
playwright-cli install --skills=agents
# проверка: .agents/skills/playwright-cli/SKILL.md

# 2. Скилл code-proof (Lean 4; используются lane breeze/flight, cert не задействуется) — закреплённый коммит, fetch по SHA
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
# тяжёлые .lake/ и lake-packages/ не коммитятся (в .gitignore, Шаг 8 guide/03).
# Дерево навыка (~25 МБ) копируется целиком и остаётся tracked: semantics/ (~18 МБ) нужен
# только flight, proofcert/ (~5 МБ) — только cert; в контуре используются breeze и flight.

# 3. Собственный навык qa-check — создаётся в Шаге 5 guide/03 (полный текст SKILL.md там же):
#    .agents/skills/qa-check/SKILL.md
# 4. Навыки OpenSpec — из Шага 2 (openspec init / update)
openspec update
```

* `npx skills add facebookresearch/code-proof` — альтернатива из README апстрима (офлайн-копии README в `sources/` нет — строку и флаги сверяйте по `npx skills --help`); допустимое имя агента для Qwen Code уточняйте по `--help` установщика, а при несовпадении используйте `bash install.sh` из клона **и** копирование каталога в проектный `.agents/skills/` (сам `install.sh` пишет в `$HOME/.agents/skills/code-proof` и `$HOME/.claude/skills/code-proof`, а не в каталог проекта; проверено на коммите `a9855841611852b50c570ee90a2f27e60556946c`).
* Lane в апстриме **три** — `breeze`, `flight`, `cert` (`SKILL.md`, таблица lane). `/qa-check lean` сознательно использует два: `cert` исключён, потому что требует Linux x86_64 и присутствия `proofcert/` (сам `preflight.sh` на другой платформе печатает `the cert lane runs on Linux x86_64 only …; use the flight lane`), и потому, что его утверждения (отсутствие UB и соответствие спеке C-кода в `Csem`) недосягаемы из `breeze`/`flight`. Если задача сформулирована как «докажи, что в C нет UB», `/qa-check lean` обязан сказать об этом ограничении, а не подменять `cert` более узким lane.
* **Что именно закрепляется.** Кроме коммита репозитория в `docs/third-party-skills.md` записываются значения из `skills/code-proof/PINS.toml` и `breeze/lean/SOURCE`: коммит навыка, ревизия `semantics/` (для `flight`), ревизия `leanified-hoare-logic` (вендорный снапшот `breeze/lean`, для `breeze`), `lean-toolchain`, ревизии Mathlib/FloatLib (полные значения закреплённого коммита — в снапшоте `sources/pages/77_code-proof-PINS.toml`). Это не бюрократия: теорема `flight` действует **только для семантики на её закреплённой ревизии** (`FLIGHT.md`, «What the result means»), а `breeze` — только для своего снапшота; без этих полей слепок доказательства в `openspec/proofs/` теряет воспроизводимость — см. §6.8.
* Версии и коммиты всех внешних навыков фиксируются в `docs/third-party-skills.md`; каталоги внешних навыков не редактируются (для `code-proof` используются только `breeze` и `flight`).
* **Лицензия.** `LICENSE` апстрима открывается уведомлением «Codebase is not intended for use to train, fine-tune, distill, evaluate, or otherwise develop ML models» и далее Apache-2.0; это ограничение фиксируется в реестре навыков вместе с версией (снапшот `sources/pages/77_code-proof-LICENSE`). Исключение — `skills/code-proof/proofcert/`: файлы, переведённые из dual-licensed исходников CompCert 3.17, распространяются под LGPL-2.1+, остальное Apache-2.0. Поскольку `cert`/`proofcert` в `/qa-check lean` не задействуются, LGPL-ветка на используемые lane не распространяется; Mathlib и FloatLib подтягиваются Lake на сборке и в репозиторий не входят.
* `openspec init`/`update` при установке в проектный scope (`--scope project`, как настроено на Шаге 2 guide/03; по умолчанию с 2.1 навыки machine-wide [[3](08_istochniki.md#src-3)]) хранит навыки `openspec-*` в `.agents/skills/`, а из каталогов клиентов (`.qwen/skills/`, `.claude/skills/`) создаёт относительные симлинки на эту разделяемую копию; где ссылку создать нельзя (Windows) или для Eve — копию, причём для Eve из frontmatter вырезается поле `allowed-tools` (`src/core/shared/shared-skill-install.ts`, `skill-links.ts` и `skill-installer.ts` в исходниках OpenSpec); остальные навыки клиенты читают напрямую из `.agents/skills/`.
* `/qa-check` и `/qa-check lean` — документированное исключение из префикса `ovd-*`: имя задано интерфейсом команды, а не соглашением об именовании (см. Шаг 5 [руководства](03_vnedrenie.md#шаг-5-установка-локальных-навыков-в-agentsskills)).

## 6.3. Интерфейс и вывод параметров

Интерфейс ровно один:

```text
/qa-check <свободный текст>
/qa-check lean <свободный текст>
```

`lean` — **первый токен** аргумента; остальная строка — описание. Других режимных ключей нет.

**Как передаются аргументы.** В Qwen Code нет `$ARGUMENTS`: документация [[80](08_istochniki.md#src-80)] фиксирует, что навык читает аргументы вызова из файла `qwen-skill-args-<name>.txt`, где символы вне `[A-Za-z0-9._-]` заменяются на `_` (для навыка `qa-check` — `qwen-skill-args-qa-check.txt`). По наблюдению над рантайгом (класс **Инж.**, справочные доки этих деталей не содержат) рантайм Qwen Code пишет аргументы в этот файл дословно (под `.qwen/tmp/s-<session>/`, каталог игнорируется git) и добавляет к инструкции навыка примечания `<skill-args-file>` с точным путём и `<skill-args>` с текстом аргументов. В `SKILL.md` вся строка после `/qa-check` считается входом навыка; первый токен `lean` включает формальную фазу. Никаких предположений о конкретном шаблоне подстановки в других клиентах.

**Стиль навыка — родной диалект Qwen Code.** Текст `SKILL.md` следует структуре qwen-code (identity → `Core Mandates` → `Task Management` → `Primary Workflows` → `Operational Guidelines` с подразделами → `Final Reminder`), использует жёсткие ограничения `MUST`/`NEVER`/`DO NOT`, dedicated-инструменты (`read_file`, `grep_search`, `glob`, `edit`, `write_file`, `run_shell_command`, `todo_write`, `ask_user_question`), явное поощрение параллельных read-only вызовов, абсолютные пути для файловых инструментов и few-shot-разметку `<example>`/`<good-example>`/`<bad-example>`. Это стиль реализации, а не новый интерфейс: команда остаётся `/qa-check` и `/qa-check lean`.

Параметры агент выводит сам; спрашивает **только** при низкой уверенности:

| Параметр | Как выводится | Если не выводится |
| :--- | :--- | :--- |
| `id` | `[A-Z]+-\d+` в тексте | генерируется `QA-<дата>-<время>` |
| `url` | `https?://...` в тексте; иначе последний подходящий отчёт в `qa-explore/reports/` с переиспользованием URL | **один** уточняющий вопрос |
| `role` | явные маркеры в тексте; иначе если в `qa-explore/auth-*.json` ровно один файл — он | несколько → **один** вопрос; ни одного → public-режим |
| `mode` | есть шаги и/или ожидание → `bug`; только область → `explore` | `explore` |

**Жёсткое правило:** если параметр выведен с низкой уверенностью, его **нельзя использовать молча** — задаётся ровно один вопрос с вариантами. *Knowing but Not Showing* [[101](08_istochniki.md#src-101)] фиксирует, что LLM в свободной форме выбирает «сразу ответить» более чем в 95% случаев и задаёт уточнение примерно в 5%, хотя неоднозначность внутренне распознаёт; *Don't Guess, Ask Wisely* [[102](08_istochniki.md#src-102)] (EMNLP 2026 oral) показывает, что proactive elicitation — отдельная тренируемая способность.

План проверки фиксируется письменно **до** действий [[84](08_istochniki.md#src-84)]:

* `expected` берётся из требований/описания пользователя, а не из наблюдаемого поведения — иначе оракул закрепит сам баг (WebGrader [[94](08_istochniki.md#src-94)], Flow Contract).
* В `explore` допускается лёгкий UTG (UI transition graph) в discovery — Agent+P [[95](08_istochniki.md#src-95)]: −37,70% действий и +14,32% успешности.
* Ранний останов/Loop Breaker — VLAA-GUI [[97](08_istochniki.md#src-97)]; динамический бюджет шагов — More with Less [[98](08_istochniki.md#src-98)] (дополнительная экономия 12–24% стоимости, до 24,30% в отдельных конфигурациях, при сопоставимом или лучшем solve rate).
* Constrained autonomy — Practical Limits [[99](08_istochniki.md#src-99)]: неограниченная автономия в test repair нестабильна, а ослабление assert'ов запрещено.

## 6.4. Браузерная фаза (до чтения кода)

1. **Закрыть устаревшую сессию** (без падения, если её нет):
   ```bash
   playwright-cli -s=qa-<id> close 2>/dev/null || true
   ```
2. **Открыть системный Chrome в видимом окне:**
   ```bash
   playwright-cli -s=qa-<id> open <url> --browser=chrome --headed
   ```
3. **Если есть `role`:** сначала загрузить состояние, затем перейти на URL (повторный `goto` применяет cookies):
   ```bash
   playwright-cli -s=qa-<id> state-load qa-explore/auth-<role>.json
   playwright-cli -s=qa-<id> goto <url>
   ```
   Файлы `qa-explore/auth-*.json` **никогда не коммитятся** (правила игнора создаются на Шаге 8 guide/03 и перечислены в §6.8 — в каталоге этого руководства `.gitignore` появляется вместе с проверяемым проектом) и не содержат токенов в отчёте. Проверка доступности роли обязательна: при неполной authentication-информации исследование [[86](08_istochniki.md#src-86)] наблюдало деградацию **более чем на 33,3%** в их эксперименте.
4. **Режим `bug`:** выполнить заявленные шаги из плана. **Режим `explore`:** discovery через `find` (без мутирующих действий до фиксации чек-листа), затем выполнить чек-лист.
5. **После каждого ключевого шага** снять наблюдаемое состояние (каталог `qa-explore/screenshots/` создаётся один раз через `mkdir -p qa-explore/screenshots`):
   ```bash
   playwright-cli -s=qa-<id> snapshot
   playwright-cli -s=qa-<id> console error
   playwright-cli -s=qa-<id> requests --filter=/api/
   playwright-cli -s=qa-<id> screenshot --filename=qa-explore/screenshots/<id>-<step>.png
   ```
   `console error` возвращает сообщения консоли (фильтр по минимальному уровню); `requests --filter` — сетевые запросы по regexp URL; скриншоты с временными метками — независимо проверяемое evidence. Дословные фрагменты консоли и 4xx/5xx (статус + выдержка из тела) — обязательная часть отчёта; WebProber [[91](08_istochniki.md#src-91)] на 120 сайтах и 29 usability issues зафиксировал **85% false positives** в LLM-отчётах по юзабилити, поэтому каждая находка привязана к доказательству.
6. **Зафиксировать вердикт до чтения кода:** `REPRODUCED` / `NOT REPRODUCED` / `PARTIAL` / `FAIL` / `INCONCLUSIVE`.
   * `NOT REPRODUCED` допустим только при одновременном отсутствии старого дефекта, успешном **PoC+** (PVBench [[87](08_istochniki.md#src-87)]: 209 кейсов, 20 проектов — патч, проходящий PoC, но ломающий PoC+, не является исправлением) и 1–2 граничных проверках (SWExploit [[88](08_istochniki.md#src-88)]: Correct-ASR **0,91** — функционально корректный патч может скрывать уязвимость).
   * При `FAIL` допускается 1–2 повтора: *On the Reliability of Computer Use Agents* [[93](08_istochniki.md#src-93)] фиксирует нестабильность повторных прогонов (`Pass^k`).
   * Краткое рассуждение и жёсткие пошаговые инструкции предпочтительнее длинных: *Brief Is Better* [[92](08_istochniki.md#src-92)] (32 токена, +45% относительной точности в function calling).
7. **Закрыть сессию** в конце браузерной фазы (или перед длительным перерывом):
   ```bash
   playwright-cli -s=qa-<id> close
   ```

## 6.5. Фаза кода (только чтение, после вердикта)

1. Записать в отчёт:
   ```bash
   git rev-parse --abbrev-ref HEAD
   git rev-parse --short HEAD
   ```
2. Если вердикт `REPRODUCED` или `PARTIAL` — прочитать **только** релевантный handler/компонент и добавить раздел `Probable cause (from code)`. Вердикт браузера **не отменяется** чтением кода.
3. Если есть `git diff` (повторная проверка после фикса) — читать только diff и выполнить 1–2 целевые граничные проверки.
4. Финальный независимый аудит изменения — отдельным `/openspec-verify-change`, а не в том же контексте: RETRACE [[90](08_istochniki.md#src-90)] показывает, что независимая двунаправленная реконструкция патча поднимает Pass@1 на **+7,0 п.п.** (GPT-5 mini) и **+3,6 п.п.** (MiniMax M2.5) на mini-SWE-agent / SWE-bench Verified.

## 6.6. `/qa-check lean`: формальная верификация `code-proof`

Режим включается **только явным** первым токеном `lean`. Браузерная фаза при этом **не пропускается**: формальная проверка дополняет живое воспроизведение, а не заменяет его.

`code-proof` — agent skill от Meta [[77](08_istochniki.md#src-77)] **с тремя lane** (`breeze`, `flight`, `cert`); `/qa-check lean` использует две, `cert` исключён (причины — в §6.2). Его теоретическая основа — Leanified Hoare Logic [[78](08_istochniki.md#src-78)], [[79](08_istochniki.md#src-79)].

Навык `qa-check` **не пересказывает** `code-proof` вместо него, а загружает внешний навык и следует ему: агент вызывает `Skill` tool (`Skill { skill: "code-proof" }`) или читает `.agents/skills/code-proof/SKILL.md`, затем выбранный lane-manual (`breeze/BREEZE.md` или `flight/FLIGHT.md`). Ground rules, STOP-точки, бюджеты и требования к `REPORT.md`/`TRUST.md`/`DECISIONS.md` из `code-proof` приоритетнее краткого описания здесь — так `/qa-check lean` реально исполняет апстрим-протокол `code-proof`. Ниже в двух местах это правило сознательно нарушено и помечено явно: (а) список lane сужен до `breeze`/`flight`, (б) подшаги `SPOT`/`Mutation Check` в п.4 — это надстройка метода `/qa-check lean`, а не протокол `code-proof`; всё остальное — пересказ апстрима.

| Lane | Когда выбирать | Что делает | Время |
| :--- | :--- | :--- | :--- |
| **breeze** | одна–несколько изолированных функций, локальное постусловие/инвариант | кодирует функции в компактную императивную модель Lean, доказывает или опровергает спецификацию и **переигрывает контрпримеры на реальном коде** | минуты (по lane-таблице апстрима; «секунды на контрпример» — вне снапшота, не гарантируем) |
| **flight** | много взаимодействующих функций, протокол, shared state, межвызовный инвариант | механически переводит код в общую Lean-семантику, проверяет её на компиляторе/интерпретаторе языка и доказывает свойства относительно закреплённой семантики | дни–недели |
| **cert** (не используется) | C-код: отсутствие UB и соответствие спеке в `Csem` | доказательство против Lean-порта CompCert 3.17 | дни–недели |

Ограничения при выборе lane, которые апстрим ставит выше удобства:

* **`cert` нельзя подменить остальными.** `SKILL.md` прямо говорит: «A request to show C free of undefined behaviour or matching its spec belongs to cert», а предлагать надо «самый дешёвый из **установленных** lane, способный поддержать утверждение ровно в той формулировке, в какой оно задано»; `flight`/`breeze` допустимы только для их более узких утверждений, никогда как замена. Поэтому при запросе про «C без UB» в `/qa-check lean` агент фиксирует в отчёте: требуемый lane недоступен, а полученное в `breeze`/`flight` доказательство этой формулировки не покрывает.
* **`flight` на хосте без cgroup v2 недоступен** (см. §6.1): `preflight.sh --lane flight` печатает `STOP  memory guard: …` (снапшот `77_code-proof-preflight.sh`), и `PREFLIGHT OK` не появится. На macOS это означает `breeze`.
* **`flight` покрывает лишь подмножество языка.** В `semantics/Languages/` лежат 15 срезов, и каждый — неполный; например срез TypeScript допускает только то, что компилируется в покрытый срез JavaScript, с параметрами из `number`, `boolean`, `null`, `undefined`, массивов и кортежей, а всё остальное frontend отвергает с причиной; детали среза — `semantics/Languages/TypeScript/Frontend/FEATURES.md` закреплённого коммита (у среза есть и другие гейты: прохождение `tsc --noEmit`, запрет `any`, ASCII-идентификаторы, лимиты размера — всё с явной причиной отказа), офлайн-снапшота нет. Отсюда обязательный исход `blocked at translation (N/M функций)` (п.9) и трёхвариантный STOP шага 4: строить семантику под нужное подмножество (дни) / пойти в `breeze` (минуты) / отложить. Для фронтенда это норма, а не редкость.

Порядок:

1. **Загрузка `code-proof` и общий preflight.** Навык вызывает `Skill { skill: "code-proof" }` или читает `.agents/skills/code-proof/SKILL.md`; после выбора lane открывает `breeze/BREEZE.md` или `flight/FLIGHT.md` и следует им дословно (ground rules, STOP, бюджеты и отчётность важнее этого краткого описания). Из корня проекта выполняется общий preflight `bash .agents/skills/code-proof/scripts/preflight.sh` — сам скрипт определяет свой каталог, поэтому запуск по абсолютному пути корректен. Порядок проб и строки-ассерты — §6.1: сначала офлайн-проба лаунчера `breeze_check.py --help`, затем `elan`/`lake`/`lean`, равенство toolchain и `lake build` в `breeze/lean`; успех без `--lane` — `COMMON OK`. `STOP` останавливает затронутую работу: зафиксировать в отчёте и ждать человека; рассуждение не заменяет проверку Lean, а лаунчер не устанавливается на лету.
2. **Обязательные STOP-вопросы lane/режим/семантика.** Одним вызовом `ask_user_question` (или одним вопросом, если инструмента нет) запрашиваются: lane (`breeze` — самый дешёвый для изолированных функций; `flight` — для взаимодействующих функций/протоколов), если он не назван в запросе; режим работы (interactive back-and-forth или autonomous end-to-end — апстрим требует спросить об этом один раз в начале); для `breeze` — семантика с пояснением причин: `wp` (последовательный код), `sc` (разделяемая память/потоки) или обе (`wp,sc`). Если lane и семантика уже названы, остаётся только вопрос о режиме. Молча выбирать lane, семантику или режим нельзя: это STOP-точки `code-proof`; для `breeze` без названной семантики молчание — тоже STOP (fallback `wp` только при явной передаче выбора человеком). Выбор фиксируется, отчёт метится `breeze lane` или `flight lane`. Выбор autonomous-режима не снимает lane-STOP: апстрим подчёркивает, что невыведенный lane требует вопроса даже в автономии, а в `breeze` — так же и семантика. Две апстрим-опции в `/qa-check lean` **не поддерживаются и должны быть объявлены как ограничение**: `both` (параллельные breeze- и flight-сабагенты, `SKILL.md`) и `promote <name>` (переход в следующий lane с переиспользованием спеков как черновиков, без переноса теорем). Человек может их запросить явно — тогда работа выходит за рамки этого навыка и фиксируется в отчёте как отдельная задача.
3. **Lane-preflight.** Команды из корня проекта:
   ```bash
   bash .agents/skills/code-proof/scripts/preflight.sh --lane breeze --semantics <wp|sc|wp,sc> <paths...>
   bash .agents/skills/code-proof/scripts/preflight.sh --lane flight <paths...>
   ```
   `--semantics` допустим только с `breeze` (значения через запятую; преподбирает Lean-библиотеки выбранной семантики: `wp` — по умолчанию, `sc` — `lake build BreezeSc`, около минуты на холодную и секунды дальше). `<paths...>` — проверяемые файлы/каталоги: для `flight` (и `cert`) обязательны, для `breeze` факультативны и нужны только чтобы сообщить о языке. Ассерт по дословной строке: `--lane breeze` → `PREFLIGHT OK (breeze lane)`, `--lane flight` → `PREFLIGHT OK`; иначе exit 3 и строка `PREFLIGHT: <N> STOP(s). Report them to the human and wait.` Статусы языков (`ready` / `lacking` / `missing`) записываются в `NOTES.md` после шага 2 (`Encoding`) методики `BREEZE.md`; у `breeze` отсутствующий или неполный язык — это `NOTE`, а не `STOP`. Из STOP-причин `flight`, специфичных для окружения: недоступный memory-guard бэкенд (§6.1) и отсутствие закреплённой сборки Python-оракула (ни через PATH, ни через uv-установки) либо явный `LEANSEM_PYTHON` на непин/несуществующий путь (:468–472); авто-найденный незакреплённый интерпретатор — только `WARN`, а само отсутствие `uv` — не STOP (см. §6.1). `STOP` — вопрос в QA-отчёт (у `flight` также в `DECISIONS.md`), ожидание человека.
4. **Прохождение lane.** Пути скриптов `code-proof` отсчитываются от `.agents/skills/code-proof/`, проектные артефакты — от корня репозитория.
   * **`breeze`** (база путей `.agents/skills/code-proof/breeze/`; `$SKILL` в BREEZE.md означает эту папку): run-каталог `.code-proof/breeze/<name>/` в корне репозитория; при первом запуске `.code-proof/breeze/` добавляется в `.git/info/exclude`, если ещё не игнорируется (`.code-proof/` уже в `.gitignore`); scout-сабагент эту правку не делает — только оркестратор. Шаги 1–5 по BREEZE.md:
     * **1. `INPUT.md`** — неизменённая копия исходника (изменённая копия — уже другой вариант, не доказательство об оригинале), исходный путь + ревизия или `sha256`, неформальная спецификация дословно, тесты, типы входа/выхода, законный домен вызывающего; отдельно перечисляется, что спека оставляет неуточнённым (разрешение равенства — tie-breaking, порядок, поведение на ошибке).
     * **2. `Verify.lean`/`Verify_<sem>.lean`** с заголовком секции `/-! ## Encoding` + `LEDGER.md`/`LEDGER_<sem>.md` (на каждый нетривиальный конструкт: класс `exact`/`over`/`under`/`divergent`, домен, кадр состояния и эффектов, подтверждающее доказательство; арифметика тоже требует строку, если важны ширина, преобразование или переполнение) + well-formedness: `example : checkProgram prog = true := by decide` для `wp`, `example : WfCProgram prog := by decide` для `sc`.
     * **3. Спецификация** в секции `/-! ## Specification`, **и обязательная третья секция после неё** (например `/-! ## Proof`): `breeze_check.py` замораживает файл до следующего заголовка `/-! ## `, без третьей секции доказательство попадёт в замороженную область — чекер выдаст `FAIL` в первой строке (первая строка — `breeze-check: PASS <theorem> (proof|refutation)` или `breeze-check: FAIL <гейт>: <причина>`, проваленный гейт назван в строке; отдельного вердикта «form» нет; коды выхода 0/1/2 = pass/fail/usage; офлайн-копии самого `breeze_check.py` в `sources/` нет). До заморозки — compile-проверки, что `post` принимает каждый ожидаемый вывод и отвергает правдоподобный неверный. Затем **native comparison** — штатный апстримовый шаг, обусловленный безопасностью: он выполняется, когда источник без риска запускается в approved isolated harness; при невозможности (нет изоляции/тулчейна/approval) апстрим требует записать причину в ledger и отчёт — пропуск с записанной причиной допустим, молчаливое исключение нет. Проведённое сравнение: парные прогоны кодировки и исходника в `difftest/` на граничных и случайных входах `pre`, ровно один результат кодировки и один нативный на вход (`bin/difftest-compare`), согласовавшиеся/расходящиеся/не-запущенные считаются раздельно; компиляции `difftest` **входят в тот же бюджет ≤25 на семантику**. Только после этого — `breeze-freeze Verify*.lean` и `frozen: <hash>` под `## Frozen` в ledger.
     * **4. Теорема** `<f>_ok` (для `sc` — `LHL.Conc.CHolds spec prog`); опровержение пробуется первым: под `wp` — прогоны референс-интерпретатора с закрытием `decide`/`rfl`, под `sc` — **явная `Reach`-деривация одного переплетения, потому что поиска переплетений в breeze нет**; доказательства — WP (`WpD`) либо rely-guarantee/инвариант (`LHLConc.RG`, `CSafe.of_invariant`). Итерации: `lake env lean <абсолютный путь>/Verify*.lean` из `.agents/skills/code-proof/breeze/lean`, лимит ≤25 компиляций на семантику; на исчерпании вердикта нет → `inconclusive` (для `sc` без контрпримера — `no counterexample found (not a search)`).
     * **5. Гейт `PASS` и replay.** Вердикт засчитывается только после `PASS` от `python3 .agents/skills/code-proof/breeze/bin/breeze_check.py <абсолютный путь Verify>`: он компилирует и аудитит точное утверждение выбранной семантики, замороженные определения, хеш и допустимые аксиомы (только `propext`, `Classical.choice`, `Quot.sound`). Проверенный файл обязан не содержать `sorry`, `native_decide`, новых `axiom`, а также `#eval`, `#guard_msgs`, `macro`, `macro_rules`, `syntax`, `elab`, `run_cmd`, `initialize`, `unsafe`, `extern` и любого использования `IO`, `System`, `Lean`; в замороженной зоне дополнительно запрещены `notation`, `set_option` и атрибуты, позже разрешены только `@[simp]` и `@[irreducible]`; импорты — строго по allowlist выбранной семантики из вендорного снапшота (общий префикс права не даёт); namespace закрывается после доказательства. Успешная компиляция сама по себе вердиктом не считается. Replay: `python3 .agents/skills/code-proof/breeze/bin/breeze_replay.py <run folder>` с свидетелем `replay.<ext>` для `wp` и `replay_<sem>.<ext>` для `sc` (коды обёртки: 0 reproduced, 1 not reproduced, 3 not run, 4 error, 2 usage; сам реплей-программ сообщает заявленное поведение exit 42). `REPORT.md` начинается с `# <entry function> — breeze lane: <outcome>`; в unattended-sweep действует раздел BREEZE.md «Automatic bug-hunting mode» (`repro_original.sh`, воспроизведение в исходном проекте обязательно для `bug confirmed`, никаких unconfirmed-списков, бюджет ~10 мин на цель и 5 мин на scout).
     * **Границы `sc`-семантики** (критично для QA-охоты на гонки): релаксированные и acquire/release атомики кодируются, но исполняются только их SC-переплетения — такие строки ledger помечаются `under`, а в отчёте отдельной строкой указывается, что weak-memory поведения не проверялись; ни `Holds`, ни `CHolds` не устанавливают терминацию и отсутствие взаимоблокировок (взаимоблокировка без нарушения постусловия — не нарушение).
   * **Надстройка `/qa-check lean` поверх breeze-протокола (правило 12 `AGENTS.md`; это НЕ шаг `code-proof`, и исходы lane она не переопределяет).** После написания спецификации и до присвоения `Proven` выполняются три подшага:
     * **(a) `SPOT / refute`.** Минимум 1 позитивный пример и 1 ложный «близнец», отвергаемый спецификацией. Проверяются обе стороны связки: в Lean — те самые pre-freeze compile-проверки `post` (апстрим), в реальном коде — нативный прогон свидетеля на согласованность с `spot`; «Lean принял, а реальный код на этом входе ведёт себя иначе» = расходится кодировка, а не доказательство.
     * **(b) `Mutation Check` — проверка разрешающей способности спеки.** Цель: убедиться, что `spec` различает корректное и близкое некорректное поведение. Скопировать **`Verify*.lean` целиком** в `.tmp/mutation/<mutant>/` (оригинал, запускаемый run-каталог и замороженный файл не изменяются), внести в **кодировку `prog`** этого копийного файла один точечный дефект на ключевую клаузу (`>=` → `>`, убрать проверку роли, инвертировать условие выхода) и оставить `spec` прежним; затем попытаться доказать `<f>_ok` для мутанта. Мутант, который по-прежнему принимает спеку, — спека не различает поведение: флаг `WEAK_SPEC`, статус `Proven` не ставить. Лимит: 1–2 мутанта на ключевое условие, компиляции мутантов входят в тот же бюджет ≤25; после завершения `.tmp/mutation/` удалить или оставить в игнорируемом `.tmp/`. **Почему именно так, а не «прогнать проверку против замороженной теоремы»:** мутация *копии исходника* вообще не меняет `prog`, поэтому теорема остаётся доказуемой и проверка даёт ложный `WEAK_SPEC` на каждом мутанте; правка же оригинального `Verify*.lean` в замороженной области ломает хеш freeze и даёт `FAIL` по формальной причине, не имеющей отношения к силе спеки. Мутант — не доказательство, а диагностика чувствительности; `breeze_check.py` на нём не запускается и в `REPORT.md` как вердикт не учитывается.
     * **(c) Запрет ослабления спеки.** Если доказательство не сходится из-за противоречия в самой спецификации, теорему не ослаблять (апстрим: «Never weaken the claim to close a proof») — остановиться и вернуть человеку токен **`[LEAN-SPEC-CONFLICT]`**. Не путать с `[SPEC_CONFLICT]` из `/ovd-fix-findings` и `AGENTS.md` (там это противоречие внутри `openspec/specs/` → `/openspec-update-change`).
   * **`flight`** (база скриптов `.agents/skills/code-proof/`, проект — `.code-proof/flight/`): шаги 1–8 FLIGHT.md: preflight (`PREFLIGHT OK`, см. §6.1 про хост-требование), `bash .agents/skills/code-proof/scripts/init-project.sh <Name> .code-proof/flight`, фиксация oracle (производственный режим подтверждает человек; для C/C++ — `scripts/cdb-oracle-pin.sh` из `compile_commands.json`; никаких незаполненных `FIXME` и неразрешённых отклонений от `oracle.toml`), survey и `obligations.toml` (`[[fn]]`/`[[pinned]]`/`[[assumption]]`/`[[prop]]`), translation/semantics gate (отказ frontend = **STOP** с тремя вариантами: строить семантику / `breeze` / отложить; после одобрения человека строить — перезапуск preflight с `CODE_PROOF_BUILD_APPROVED=1`, иначе coverage-`STOP` не снимается (FLIGHT.md шаг 1, `preflight.sh:583–587`); расширение языка — в `semantics/` на ветке `dev` с PR наверх по `semantics/AGENTS.md`, проектные API — только в overlay проекта (`Overlay/` в Lean-дереве `.code-proof/flight/`); исход `blocked at translation (N/M)`), черновики свойств в `.code-proof/drafts/` → **STOP** на утверждение человеком (свойства пишет и пиннит человек: `Props/` и `pinned/Pinned/Challenge.lean`; не утверждать свойства самому), доказательства (полный гейт `check.sh`; `audit.sh` → `AUDIT OK`; `pin-check.sh`, инструменты — `scripts/setup-pin-tools.sh`, нужен `go`; back-test на родителе исторического фикса либо owner-approved negative checks; без доказанной safety-комpanion утверждение остаётся квалифицированным), **scout** (после шага 3 breeze-прогон рядом с flight, пишет только в свой run-каталог, 25 компиляций на функцию, его находки классифицируются на шаге 7 и не засчитываются в прогресс flight), findings **STOP** (отчёт по severity, без фиксов и контактов с владельцами), `TRUST.md`/`REPORT.md`; `scripts/status.sh` (`STATUS.md`/`STATUS.json` — производные от сборки, руками не правятся) и `scripts/memguard.sh` — по инструкции lane-manual.
5. **Изоляция и запрет побочных эффектов.** Запуск только в изолированном `git worktree` или контейнере; проверяемый исходник не изменяется без явной просьбы (фиксы остаются вне покрытия доказательства, в scout-режиме раздел `## Fix` не пишется вовсе). Native comparison/replay требует подтверждённой изоляции сети, файловой системы и credentials, scratch-данных; запуск против production/live-сервисов, контакт с владельцами, открытие issue и merge без явной авторизации запрещены. Сборки могут исполнять код (`#eval`, `run_cmd`, макросы, build-скрипты) — работать только в разрешённой границе исполнения. **Изоляцию постав человек, а не навык:** `breeze_replay.py` не изолирует сетевые и файловые эффекты, `flight` требует сетевой namespace без исходящих соединений, а для macOS изоляционного бэкенда в апстриме нет (`FLIGHT.md`: «no isolation backend ships for macOS» → replay там помечается `not replayed`). Детекторы тоже часть гарантии: C-реплей собирается `gcc -g -O0 -ftrapv` с valgrind, если он нужен примеру: нет требуемого детектора → исход `not run`, а не согласие (BREEZE.md); `sc` — `-pthread` и ThreadSanitizer, when available (чистый выход без TSan гонку не исключает). Такие случаи фиксируются как `bug suspected`/`not run`, никогда как «не воспроизведено».
6. **Артефакты.** Каталог `.code-proof/` игнорируется git: `breeze/<name>/` (`INPUT.md`, `NOTES.md` — конвенция каркаса, в апстриме `NOTES.md` только у `flight`, `Verify*.lean`/`Verify_<sem>.lean`, `LEDGER*.md`/`LEDGER_<sem>.md`, `difftest/`, `replay*.*`, `REPORT.md`), `flight/` (`NOTES.md`, `LOG.md`, `DECISIONS.md`, `obligations.toml`, `TRUST.md`, `REPORT.md`, `STATUS.md`/`STATUS.json`, `oracle/`, `Props/`, `pinned/Pinned/Challenge.lean`, `check.sh`), `drafts/`. Поле `scope theorem` в QA-отчёте ссылается на **pinned**-утверждение (`flight`) или на проверенную теорему с хешем freeze (`breeze`). Путь к артефактам фиксируется в QA-отчёте.
7. **Бюджеты.** Используются лимиты самого `code-proof`: `breeze` — не более 25 компиляций Lean на семантику (**считаются все прогоны `lake env lean`: `Verify*`, файлы `difftest/` и мутанты надстройки п.4**) и ~10 минут на одну цель в unattended-режиме (5 минут для scout); `flight` — time-box на трек и контрольные точки, тяжёлые команды — только через `scripts/memguard.sh` (не более `MEMGUARD_SLOTS` сборок одновременно; слоты — не ограничение памяти, см. §6.1). При исчерпании бюджета остановить цель, записать причину в артефакты lane и отдать outcome по шаблону (`inconclusive`, `no counterexample found (not a search)` и т.п.); property-based тесты (Hypothesis / fast-check) — необязательный fallback, а не замена `proved`.
8. **Границы гарантии и Self-Debug.** `proved` корректен **только в рамках закодированной модели (breeze) или закреплённой протестированной семантики (flight)**; в breeze связь «кодировка ↔ исходник» держится на ledger и нативном сравнении и сама теоремой не является, в flight выводы привязаны к **конкретной ревизии семантики** и требуют перепроверки при её изменении. Отсутствие доказательства (в том числе не нашедшийся контрпример) дефект не подтверждает. Native replay подтверждает дефект только на неизменённом исходнике, с законным входом и через подходящий канал наблюдения; иначе это `bug suspected` или unresolved candidate. Подтверждённая находка или `replay.*` — внешний сигнал Self-Debug (правило 3 `AGENTS.md`) для `/ovd-fix-findings`; править исходник или связываться с владельцами во время формальной проверки нельзя.
9. **Отдельный блок отчёта** (не смешивать с браузерным вердиктом):
   * метка `breeze lane` или `flight lane`;
   * `lane`: `breeze` или `flight`; `semantics`: `wp`/`sc` (или обе) для `breeze`; **для `breeze` — одна строка outcome на каждую выбранную семантику**, а в заголовке — сильнейший поддержанный исход, без распространения строки на другую семантику;
   * `outcome` **строго из таблицы lane** (`breeze/references/report-template.md`, `FLIGHT.md` шаг 8):
     * `breeze`: `no bug found in the encoding`, `no bug found in the encoding, under assumptions`, `bug confirmed`, `bug suspected`, `spurious counterexample`, `inconclusive`, `no counterexample found (not a search)`;
     * `flight`: `no bug found in the translation (semantics <rev>)`, `no bug found in the translation, under assumptions`, `bug confirmed`, `blocked at translation (N/M)`, `inconclusive`. Свободного `bug suspected` у flight нет: неподтверждённый кандидат шага 7 остаётся кандидатом/лидом;
   * `spot/refute`: `<pass/fail>` — поле надстройки `/qa-check lean` (пункт 4), не outcome lane;
   * `mutation check`: `<killed>/<total>` — то же поле надстройки; если `killed < total`, проставляется флаг **`WEAK_SPEC`**, он идёт отдельной строкой как признак доверия к спеке и **не подменяет outcome lane** (в отчёте остаётся корректный `no bug found in the encoding, under assumptions`/`inconclusive` с пояснением);
   * `[LEAN-SPEC-CONFLICT]` — открытый вопрос человеку (см. (c)), не статус доказательства;
   * `scope theorem`: что именно доказано/опровергнуто, для каких входов и какой модели (для `flight` — имя pinned-утверждения и ревизия семантики, для `breeze` — имя теоремы, хеш freeze и классы ledger);
   * `not checked`: что осталось вне модели/семантики (терминация, взаимоблокировки, weak-memory, непокрытые конструкции языка, сторонние эффекты, production-режим сборки);
   * ограничения доверия/допущения (`LEDGER.md`, `TRUST.md`);
   * открытые STOP/вопросы, а также каждое решение, принятое в autonomous-режиме, с причиной; если человек просил `both`/`promote`/`cert` — зафиксированный отказ навыка с причиной (§6.2 — по `cert`, §6.6 п.2 — по `both`/`promote`);
   * пути к `REPORT.md`/`LEDGER.md`/`replay.*` (у `flight` — также `TRUST.md`/`DECISIONS.md`/`STATUS.md`).

## 6.7. Отчёт (SBTM + PROOF)

Отчёт пишется в `qa-explore/reports/<id>-<ts>.md` (Markdown-файлы отчётов коммитятся как evidence, но **без PII и секретов**). Структура — по Session-Based Test Management [[83](08_istochniki.md#src-83)]:

* **Charter** — цель сессии одной фразой.
* **Область и предусловия** — URL, роль/`state-load`, build (branch + SHA), окружение.
* **Время сессии и TBS** (Test / Bug / Setup).
* **Шаги и evidence** — пронумерованные шаги с ожидаемым/фактическим, скриншоты с метками, дословный `console`, `requests` 4xx/5xx со статусом и выдержкой тела.
* **Вердикт** — один из `REPRODUCED` / `NOT REPRODUCED` / `PARTIAL` / `FAIL` / `INCONCLUSIVE`; для `NOT REPRODUCED` — PoC+ и граничные проверки.
* **Probable cause (from code)** — только после вердикта (branch/SHA, файл/символ, гипотеза).
* **Formal verification (`lean`)** — отдельный блок из 6.6 (если режим включён).
* **PROOF** — **P**ast (что тестировалось), **R**esults (что найдено), **O**bstacles (что мешало), **O**utlook (что осталось), **F**eelings (качественная оценка).

Привязка к проверяемому evidence обязательна; «проблем нет» без доказательства запрещено. Cut-point replay (Chronicle [[96](08_istochniki.md#src-96)]) допустим для повторной проверки без полного перезапуска, но в отчёте указывается, какой участок переигран и на каком состоянии.

## 6.8. Стыковка с OpenSpec и гейтами

* **Почему не `review.xml`.** `review.xml` — pre-code артефакт с жёстким XSD-контрактом (`ovd-review.xsd`: `<review status=…>` → `requirement` → `finding` → `verdict`). Запись туда QA-находок или формальных артефактов сломает `xmllint`, а сам `/qa-check` работает после кода и является advisory. `openspec/config.yaml` для `/qa-check` не меняется.
* **`/ovd-fix-findings`.** Подтверждённый браузером дефект или подтверждённая находка/`replay.*` из `lean` — внешний сигнал Self-Debug (правило 3 `AGENTS.md`): перед фиксом агент письменно объясняет поведение и причину, затем делает минимальную правку и прогоняет тесты. Формальный результат не подменяет `/openspec-verify-change`.
* **Гейты.** `pre-commit`/CI не блокируются `/qa-check`; отчёт и артефакты — вход для fix-findings, ревью или отдельного change-цикла.
* **Разделение `.code-proof/` и `openspec/proofs/`.** `.gitignore` не ослабляется: `.code-proof/`, `.lake/`, `lake-packages/` остаются игнорируемыми (там живут кэши и разовые расследования `/qa-check lean`; заметьте — кэш Lean кладётся **внутрь** установленного навыка, `.agents/skills/code-proof/breeze/lean/.lake/`, и покрывается паттерном `.lake/` без ведущего слэша (совпадение на любой глубине)). Для долгоживущих доказательств `x-formal: breeze|flight` минимальный текстовый слепок (`INPUT.md` с относительным путём исходника и `sha256`, `Verify*.lean`, `LEDGER*.md`, `REPORT.md`) копируется в git-tracked `openspec/proofs/<module>/` (без `.lake/`, `lake-packages/`, `replay.*`, копий исходников, секретов и лишних фрагментов приватного кода). Ограничение слепка: без `replay.*` он пригоден для freeze-аудита и проверки свежести, но не воспроизводит контрпример нативно — свидетель `bug confirmed` остаётся только в `.code-proof/`; его свежесть проверяется в CI скриптом `scripts/ovd/hooks/ovd-check-proofs.mjs` (не в `pre-commit`); формат машинной директивы `INPUT.md` и список разрешённых файлов — в `openspec/proofs/README.md` (Шаг 8, п. 7 guide/03).
* **Что обязано быть в машинной директиве `INPUT.md`.** Одного `sha256` исходника мало: гарантия привязана к окружению доказательства. Директива фиксирует `lane`, `semantics` (для `breeze`), `lean-toolchain`, ревизию семантики (`PINS.toml: [semantics]`, для `flight`) или ревизию вендорного снапшота (`PINS.toml: [breeze]` / `breeze/lean/SOURCE`, для `breeze`), и ключ directive'а проверяемого утверждения: `frozen=<hash>` (из `## Frozen` в `LEDGER*.md`, для `breeze`) либо `pinned=<имя-theorem>` (из `pinned/Pinned/Challenge.lean`, для `flight`) — синтаксис директивы `<!-- ovd-proof: … -->` задаёт их через `=`, не `:` (guide/03, Шаг 8, п. 7). `ovd-check-proofs.mjs` считает слепок **устаревшим**, если изменился `sha256` исходника **или** не совпадает toolchain/ревизия семантики с закреплёнными в `docs/third-party-skills.md` — основания привязки (теорема действует только для закреплённой ревизии) разобраны в пункте «Что именно закрепляется» выше.
* **Ignore-правила** (Шаг 8 гайда): `.code-proof/`, `.lake/`, `lake-packages/`, `.playwright-cli/`, `.qwen/tmp/` (сырые аргументы вызова навыка, в т.ч. `qwen-skill-args-qa-check.txt`), `qa-explore/auth-*.json`, `qa-explore/screenshots/` (scratch-файлы сессий лежат в общем `.tmp/`). Отчёты `qa-explore/reports/*.md` намеренно **не** игнорируются и коммитятся как evidence без PII/секретов.

## 6.9. Таблица решений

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
| «На всякий случай» не добавляют тесты | Лишние/нерелевантные тесты ухудшают reasoning accuracy (вывод бенчмарка TestPrune); `/qa-check` проверяет только запрошенное поведение — автоматической минимизации уже написанного покрытия ни один навык стека не делает | [[100](08_istochniki.md#src-100)] | C |
| Один вопрос при низкой уверенности | LLM редко задаёт уточнения, хотя распознаёт неоднозначность | [[101](08_istochniki.md#src-101)], [[102](08_istochniki.md#src-102)] | C / A |
| `code-proof` в фазе `lean`, два lane из трёх | Формальные свойства для всех входов, а не одного сценария; модель/семантика ограничивают гарантию; `cert` исключён как недоступный вне Linux x86_64 и не заменяемый | [[77](08_istochniki.md#src-77)], [[78](08_istochniki.md#src-78)], [[79](08_istochniki.md#src-79)] | Инж. / C |
| Хост-гейт `flight` (Linux + systemd/cgroup v2) | Иначе `memguard.sh --probe` даёт STOP и формальная фаза не стартует вовсе | [[77](08_istochniki.md#src-77)] | Инж. |
| Разметка надстройки (`SPOT`/`Mutation Check`/`WEAK_SPEC`/`[LEAN-SPEC-CONFLICT]`) как OVD, а не `code-proof` | Пересказ апстрима выдаётся за его протокол и расходится с текстом навыка; мутация копии исходника не проверяет спеку | [[77](08_istochniki.md#src-77)] | Инж. |
| `openspec/proofs/` фиксирует toolchain и ревизию семантики | Теорема валидна только для закреплённой семантики/снапшота; `sha256` исходника это не фиксирует | [[77](08_istochniki.md#src-77)] | Инж. |
| SBTM + PROOF отчёт | Воспроизводимость сессии и честная фиксация ограничений | [[83](08_istochniki.md#src-83)] | Инж. |
| Playwright CLI в видимом Chrome | Headless-shell не подходит для капчи/2FA и реального рендеринга | [[81](08_istochniki.md#src-81)], [[82](08_istochniki.md#src-82)] | Инж. |
| Plan-once grounding (опционально) | Стоимость: −83,6% input tokens, −67,3% LLM calls, −80,4% стоимости при −3,2 п.п. accuracy | [[103](08_istochniki.md#src-103)] | C |
