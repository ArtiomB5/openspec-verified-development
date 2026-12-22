# 7. `/qa-check`: проверка багов в реальном Chrome и формальная верификация

← [Содержание](../README.md#содержание)

`/qa-check` — локальный навык (advisory), который превращает одну команду в структурированную QA-проверку: открывает **реальный Chrome** в видимом окне, воспроизводит или исследует поведение, собирает проверяемые доказательства и только потом читает код. В режиме `/qa-check lean` к фазе кода подключается формальная верификация через [code-proof](06_istochniki.md#src-77) (Lean 4, два lane: `breeze` и `flight`).

Навык живёт **вне** жизненного цикла OpenSpec: он не пишет `review.xml`, не меняет `openspec/config.yaml` и не становится жёстким гейтом `pre-commit` или CI. Его результат — отчёт в `qa-explore/reports/` и, при явном `lean`, отдельный формальный блок с воспроизводимыми артефактами.

## 7.0. Принцип: сначала браузер, потом код

Пока браузерный вердикт не зафиксирован в отчёте, агент **не читает исходники**. Это жёсткое ограничение, а не рекомендация: код должен объяснять уже наблюдавшееся поведение, а не подсказывать, что «должно было» произойти.

Обоснования:

* **Предвзятость подтверждения.** В исследовании *When AI Agrees Too Much* [[89]] состязательный фрейминг склонил LLM-ревью к ложному выводу: в Table II (14 910 запросов) снижение детекции достигало **16–93 п.п.**; отдельно зафиксированы **97% (32/33)** и **≥88% apparent FP** — это три разные метрики, их нельзя сливать в одну формулировку «88% ложных проблем нет». Браузер видит фактическое поведение до того, как код создаст удобную историю.
* **Plan-then-execute.** *Web Agents Should Adopt the Compile-and-Execute Paradigm* [[84]] показывает, что явный план до действий (81% WebArena) снижает риск того, что недоверенный контент страницы перепишет задачу. В `/qa-check` план — это список шагов проверки и ожидаемых исходов, зафиксированный до кликов.
* **Реконструкция контекста.** ReBug [[85]] на 667 реальных веб-багах получает RSR 49,96%, TCR 74,96% и AESR 86,54% именно за счёт явной реконструкции контекста и state-aware исполнения. В `/qa-check` это discovery-план и фиксация состояния до/после шага.

## 7.1. Инструменты и требования

| Инструмент | Зачем | Установка / проверка |
| :--- | :--- | :--- |
| **Node.js ≥ 22.20.0** | OpenSpec, Playwright CLI, Qwen Code | `node -v` |
| **Google Chrome** | Живой браузер в видимом окне; капча и 2FA — вручную | системный Chrome (`--browser=chrome`) |
| **Playwright CLI** `@playwright/cli` (проверено `0.1.27`) | Открыть страницу, найти элемент, кликнуть, снять консоль, сеть и скриншот | `npm install -g @playwright/cli@latest`; `playwright-cli --version` [[81], [82]] |
| **OpenSpec 2.4.1** | Change-цикл для последующего фикса | см. Шаг 1 [руководства](03_vnedrenie.md#шаг-1-установка-базовых-cli-утилит) |
| **Qwen Code** | Читает проектные навыки из `.agents/skills/` | `qwen --version` |
| **elan (Lean 4)** — только для `lean` | Менеджер версий Lean; `preflight.sh` проверит toolchain | `curl https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh -sSf \| sh` |
| **bash, python3 ≥ 3.11, git, jq** | Preflight и скрипты `code-proof` | `bash --version`, `python3 --version`, `git --version`, `jq --version` |
| **Сеть для Lake** — только для `flight` | Первая сборка семантики/зависимостей | нужна при первом `flight`; `breeze` офлайн после установки Lean |

**Почему именно видимый Chrome, а не headless-shell.** По умолчанию Playwright CLI запускает headless и облегчённый `chromium-headless-shell`. Для QA это не подходит: капчу и 2FA должен уметь пройти человек, а рендеринг/GPU-поведение должны быть настоящими. Поэтому навык жёстко фиксирует **`--browser=chrome --headed`** — используется уже установленный системный Chrome, дополнительное ядро не скачивается [[81]].

## 7.2. Установка навыков

Все три навыка лежат в переносимом каталоге `.agents/skills/` (его читают Qwen Code, Gemini CLI, OpenCode, Claude Code, Codex; в Qwen Code проектные навыки подхватываются без перезапуска):

```bash
# 1. Официальный скилл Playwright CLI — именно --skills=agents (дефолт --skills ставит в .claude/skills)
playwright-cli install --skills=agents
# проверка: .agents/skills/playwright-cli/SKILL.md

# 2. Скилл code-proof (Lean 4; breeze/flight)
git clone --depth 1 https://github.com/facebookresearch/code-proof.git /tmp/code-proof
git -C /tmp/code-proof rev-parse HEAD   # зафиксировать коммит в docs/third-party-skills.md и sources/repositories.md
rm -rf .agents/skills/code-proof
cp -r /tmp/code-proof/skills/code-proof .agents/skills/code-proof
rm -rf /tmp/code-proof
# в каркасе каталог уже поставляется с фиксированным коммитом a985584; тяжелые .lake/ и lake-packages/ не коммитятся

# 3. Собственный навык qa-check (создан в каркасе: .agents/skills/qa-check/SKILL.md)
# 4. Навыки OpenSpec — из Шага 2 (openspec init / update)
openspec update
```

* `npx skills add facebookresearch/code-proof` — альтернатива из README апстрима; допустимое имя агента для Qwen Code уточняйте по `--help` установщика, а при несовпадении используйте `bash install.sh` из клона и копирование каталога в `.agents/skills/` (проверено на коммите `a9855841611852b50c570ee90a2f27e60556946c`).
* Версии и коммиты внешних навыков фиксируются в `docs/third-party-skills.md`; каталоги внешних навыков не редактируются (для `code-proof` используется только `breeze`/`flight` — третий тяжёлый lane исключён).
* `openspec init`/`update` создаёт симлинки в `.qwen/skills/` и `.claude/skills/` **только** для `openspec-*`; остальные навыки клиенты читают напрямую из `.agents/skills/`.
* `/qa-check` и `/qa-check lean` — документированное исключение из префикса `ovd-*`: имя задано интерфейсом команды, а не соглашением об именовании (см. Шаг 5 [руководства](03_vnedrenie.md#шаг-5-установка-локальных-навыков-в-agentsskills)).

## 7.3. Интерфейс и вывод параметров

Интерфейс ровно один:

```text
/qa-check <свободный текст>
/qa-check lean <свободный текст>
```

`lean` — **первый токен** аргумента; остальная строка — описание. Других режимных ключей нет.

**Как передаются аргументы.** В Qwen Code нет `$ARGUMENTS`: документация [[80]] фиксирует, что навык читает аргументы вызова из файла `qwen-skill-args-<name>.txt`, где символы вне `[A-Za-z0-9._-]` заменяются на `_` (для навыка `qa-check` — `qwen-skill-args-qa-check.txt`). Рантайм Qwen Code пишет аргументы в этот файл дословно (под `.qwen/tmp/s-<session>/`, каталог игнорируется git) и добавляет к инструкции навыка примечания `<skill-args-file>` с точным путём и `<skill-args>` с текстом аргументов. В `SKILL.md` вся строка после `/qa-check` считается входом навыка; первый токен `lean` включает формальную фазу. Никаких предположений о конкретном шаблоне подстановки в других клиентах.

**Стиль навыка — родной диалект Qwen Code.** Текст `SKILL.md` следует структуре qwen-code (identity → `Core Mandates` → `Task Management` → `Primary Workflows` → `Operational Guidelines` с подразделами → `Final Reminder`), использует жёсткие ограничения `MUST`/`NEVER`/`DO NOT`, dedicated-инструменты (`read_file`, `grep_search`, `glob`, `edit`, `write_file`, `run_shell_command`, `todo_write`, `ask_user_question`), явное поощрение параллельных read-only вызовов, абсолютные пути для файловых инструментов и few-shot-разметку `<example>`/`<good-example>`/`<bad-example>`. Это стиль реализации, а не новый интерфейс: команда остаётся `/qa-check` и `/qa-check lean`.

Параметры агент выводит сам; спрашивает **только** при низкой уверенности:

| Параметр | Как выводится | Если не выводится |
| :--- | :--- | :--- |
| `id` | `[A-Z]+-\d+` в тексте | генерируется `QA-<дата>-<время>` |
| `url` | `https?://...` в тексте; иначе последний подходящий отчёт в `qa-explore/reports/` с переиспользованием URL | **один** уточняющий вопрос |
| `role` | явные маркеры в тексте; иначе если в `qa-explore/auth-*.json` ровно один файл — он | несколько → **один** вопрос; ни одного → public-режим |
| `mode` | есть шаги и/или ожидание → `bug`; только область → `explore` | `explore` |

**Жёсткое правило:** если параметр выведен с низкой уверенностью, его **нельзя использовать молча** — задаётся ровно один вопрос с вариантами. *Knowing but Not Showing* [[101]] фиксирует, что LLM в свободной форме выбирает «сразу ответить» более чем в 95% случаев и задаёт уточнение примерно в 5%, хотя неоднозначность внутренне распознаёт; *Don't Guess, Ask Wisely* [[102]] (EMNLP 2026 oral) показывает, что proactive elicitation — отдельная тренируемая способность.

План проверки фиксируется письменно **до** действий [[84]]:

* `expected` берётся из требований/описания пользователя, а не из наблюдаемого поведения — иначе оракул закрепит сам баг (WebGrader [[94]], Flow Contract).
* В `explore` допускается лёгкий UTG (UI transition graph) в discovery — Agent+P [[95](06_istochniki.md#src-95)]: −37,70% действий и +14,32% успешности.
* Ранний останов/Loop Breaker — VLAA-GUI [[97](06_istochniki.md#src-97)]; динамический бюджет шагов — More with Less [[98](06_istochniki.md#src-98)] (дополнительная экономия 12–24% стоимости, до 24,30% в отдельных конфигурациях, при сопоставимом или лучшем solve rate).
* Constrained autonomy — Practical Limits [[99](06_istochniki.md#src-99)]: неограниченная автономия в test repair нестабильна, а ослабление assert'ов запрещено.

## 7.4. Браузерная фаза (до чтения кода)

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
   Файлы `qa-explore/auth-*.json` **никогда не коммитятся** (см. `.gitignore`) и не содержат токенов в отчёте. Проверка доступности роли обязательна: при неполной authentication-информации исследование [[86](06_istochniki.md#src-86)] наблюдало деградацию **более чем на 33,3%** в их эксперименте.
4. **Режим `bug`:** выполнить заявленные шаги из плана. **Режим `explore`:** discovery через `find` (без мутирующих действий до фиксации чек-листа), затем выполнить чек-лист.
5. **После каждого ключевого шага** снять наблюдаемое состояние (каталог `qa-explore/screenshots/` создаётся один раз через `mkdir -p qa-explore/screenshots`):
   ```bash
   playwright-cli -s=qa-<id> snapshot
   playwright-cli -s=qa-<id> console error
   playwright-cli -s=qa-<id> requests --filter=/api/
   playwright-cli -s=qa-<id> screenshot --filename=qa-explore/screenshots/<id>-<step>.png
   ```
   `console error` возвращает сообщения консоли (фильтр по минимальному уровню); `requests --filter` — сетевые запросы по regexp URL; скриншоты с временными метками — независимо проверяемое evidence. Дословные фрагменты консоли и 4xx/5xx (статус + выдержка из тела) — обязательная часть отчёта; WebProber [[91](06_istochniki.md#src-91)] на 120 сайтах и 29 usability issues зафиксировал **85% false positives** в LLM-отчётах по юзабилити, поэтому каждая находка привязана к доказательству.
6. **Зафиксировать вердикт до чтения кода:** `REPRODUCED` / `NOT REPRODUCED` / `PARTIAL` / `FAIL` / `INCONCLUSIVE`.
   * `NOT REPRODUCED` допустим только при одновременном отсутствии старого дефекта, успешном **PoC+** (PVBench [[87](06_istochniki.md#src-87)]: 209 кейсов, 20 проектов — патч, проходящий PoC, но ломающий PoC+, не является исправлением) и 1–2 граничных проверках (SWExploit [[88](06_istochniki.md#src-88)]: Correct-ASR **0,91** — функционально корректный патч может скрывать уязвимость).
   * При `FAIL` допускается 1–2 повтора: *On the Reliability of Computer Use Agents* [[93](06_istochniki.md#src-93)] фиксирует нестабильность повторных прогонов (`Pass^k`).
   * Краткое рассуждение и жёсткие пошаговые инструкции предпочтительнее длинных: *Brief Is Better* [[92](06_istochniki.md#src-92)] (32 токена, +45% относительной точности в function calling).
7. **Закрыть сессию** в конце браузерной фазы (или перед длительным перерывом):
   ```bash
   playwright-cli -s=qa-<id> close
   ```

## 7.5. Фаза кода (только чтение, после вердикта)

1. Записать в отчёт:
   ```bash
   git rev-parse --abbrev-ref HEAD
   git rev-parse --short HEAD
   ```
2. Если вердикт `REPRODUCED` или `PARTIAL` — прочитать **только** релевантный handler/компонент и добавить раздел `Probable cause (from code)`. Вердикт браузера **не отменяется** чтением кода.
3. Если есть `git diff` (повторная проверка после фикса) — читать только diff и выполнить 1–2 целевые граничные проверки.
4. Финальный независимый аудит изменения — отдельным `/openspec-verify-change`, а не в том же контексте: RETRACE [[90](06_istochniki.md#src-90)] показывает, что независимая двунаправленная реконструкция патча поднимает Pass@1 на **+7,0 п.п.** (GPT-5 mini) и **+3,6 п.п.** (MiniMax M2.5) на mini-SWE-agent / SWE-bench Verified.

## 7.6. `/qa-check lean`: формальная верификация `code-proof`

Режим включается **только явным** первым токеном `lean`. Браузерная фаза при этом **не пропускается**: формальная проверка дополняет живое воспроизведение, а не заменяет его.

`code-proof` — agent skill от Meta [[77](06_istochniki.md#src-77)] с двумя lane; его теоретическая основа — Leanified Hoare Logic [[78](06_istochniki.md#src-78), [79](06_istochniki.md#src-79)].

Навык `qa-check` **не пересказывает** `code-proof` вместо него, а загружает внешний навык и следует ему: агент вызывает `Skill` tool (`Skill { skill: "code-proof" }`) или читает `.agents/skills/code-proof/SKILL.md`, затем выбранный lane-manual (`breeze/BREEZE.md` или `flight/FLIGHT.md`). Ground rules, STOP-точки, бюджеты и требования к `REPORT.md`/`TRUST.md`/`DECISIONS.md` из `code-proof` приоритетнее краткого описания здесь — так `/qa-check lean` реально исполняет апстрим-протокол `code-proof`.

| Lane | Когда выбирать | Что делает | Время |
| :--- | :--- | :--- | :--- |
| **breeze** | одна–несколько изолированных функций, локальное постусловие/инвариант | кодирует функции в компактную императивную модель Lean, доказывает или опровергает спецификацию и **переигрывает контрпримеры на реальном коде** | минуты (контрпример — секунды) |
| **flight** | много взаимодействующих функций, протокол, shared state, межвызовный инвариант | механически переводит код в общую Lean-семантику, проверяет её на компиляторе/интерпретаторе языка и доказывает свойства относительно закреплённой семантики | дни–недели |

Порядок:

1. **Загрузка `code-proof` и общий preflight.** Навык вызывает `Skill { skill: "code-proof" }` или читает `.agents/skills/code-proof/SKILL.md`; после выбора lane открывает `breeze/BREEZE.md` или `flight/FLIGHT.md` и следует им дословно (ground rules, STOP, бюджеты и отчётность важнее этого краткого описания). Из корня проекта выполняется общий preflight `bash .agents/skills/code-proof/scripts/preflight.sh` (python3 ≥ 3.11, elan/lake/lean, совпадение toolchain, офлайн-проверка Breeze launcher). `STOP` останавливает затронутую работу: зафиксировать в отчёте и ждать человека; рассуждение не заменяет проверку Lean.
2. **Обязательные STOP-вопросы lane/режим/семантика.** Одним вызовом `ask_user_question` (или одним вопросом, если инструмента нет) запрашиваются: lane (`breeze` — самый дешёвый для изолированных функций; `flight` — для взаимодействующих функций/протоколов), если он не назван в запросе; режим работы (interactive back-and-forth или autonomous end-to-end); для `breeze` — семантика с пояснением причин: `wp` (последовательный код), `sc` (разделяемая память/потоки) или обе (`wp,sc`). Если lane и семантика уже названы, остаётся только вопрос о режиме. Молча выбирать lane, семантику или режим нельзя: это STOP-точки `code-proof`; для `breeze` без названной семантики молчание — тоже STOP (fallback `wp` только при явной передаче выбора человеком). Выбор фиксируется, отчёт метится `breeze lane` или `flight lane`.
3. **Lane-preflight.** Команды из корня проекта:
   ```bash
   bash .agents/skills/code-proof/scripts/preflight.sh --lane breeze --semantics <wp|sc|wp,sc> <paths...>
   bash .agents/skills/code-proof/scripts/preflight.sh --lane flight <paths...>
   ```
   `--semantics` допустим только с `breeze` (значения через запятую; Lean-библиотеки собираются заранее). `flight` требует `<paths...>` и должен напечатать `PREFLIGHT OK`; статусы языков записываются в `NOTES.md` после шага 2 lane. `STOP` — вопрос в QA-отчёт (у `flight` также в `DECISIONS.md`), ожидание человека.
4. **Прохождение lane.** Пути скриптов `code-proof` отсчитываются от `.agents/skills/code-proof/`, проектные артефакты — от корня репозитория.
   * **`breeze`** (база путей `.agents/skills/code-proof/breeze/`; `$SKILL` в BREEZE.md означает эту папку): run-каталог `.code-proof/breeze/<name>/`; при первом запуске `.code-proof/breeze/` добавляется в `.git/info/exclude`, если ещё не игнорируется (`.code-proof/` уже в `.gitignore`). Шаги 1–5: `INPUT.md` (неизменённая копия, исходный путь/ревизия/sha256, неформальная спецификация, законный домен вызывающего), `Verify.lean`/`Verify_<sem>.lean` + `LEDGER*.md` + well-formedness, спецификация и `breeze-freeze Verify*.lean` с хешем в ledger, теорема `<f>_ok`/`<f>_not_ok`; итерации `lake env lean <абсолютный путь>/Verify*.lean` из `.agents/skills/code-proof/breeze/lean` (≤25 компиляций на семантику); вердикт засчитывается только после `PASS` от `python3 .agents/skills/code-proof/breeze/bin/breeze_check.py <абсолютный путь Verify>` (аудит теоремы, замороженных определений, хеша и допустимых аксиом; запрещены `sorry`, `native_decide`, новая аксиома); replay — `python3 .agents/skills/code-proof/breeze/bin/breeze_replay.py <run folder>` (коды обёртки: 0 reproduced, 1 not reproduced, 3 not run, 4 error, 2 usage); `REPORT.md` начинается с `# <entry function> — breeze lane: <outcome>`. В unattended-sweep дополнительно действует раздел BREEZE.md «Automatic bug-hunting mode» (`repro_original.sh`, воспроизведение в исходном проекте, никаких unconfirmed-списков). После написания спецификации (до постановки `Proven`) выполняются три обязательных подшага:
     * **(a) `SPOT / refute`:** зафиксировать минимум 1 позитивный пример (`spot`, должен приниматься Lean и реальным тестом) и 1 ложный «близнец» (`refute`, который Lean обязан отвергнуть).
     * **(b) `Mutation Check`:** скопировать проверяемый исходник/модель в `.tmp/mutation/<mutant>/` (оригинал и замороженный `Verify*.lean` не изменять), внести 1 точечный баг на ключевую клаузу постусловия (`>=` → `>`, убрать проверку роли, инвертировать условие выхода; лимит: 1–2 мутанта на ключевое условие, чтобы не выйти за бюджет ≤25 компиляций Lean), прогнать проверку против замороженной теоремы. Если мутант прошёл — пометить `outcome` как `WEAK_SPEC`, статус `Proven` не ставить. После завершения удалить `.tmp/mutation/` либо оставить в игнорируемом `.tmp/`.
     * **(c) Запрет ослабления спеки:** если доказательство не сходится из-за противоречия в самой спецификации, запрещено ослаблять теорему — остановиться и вернуть `[SPEC_CONFLICT]` человеку.
   * **`flight`** (база скриптов `.agents/skills/code-proof/`, проект — `.code-proof/flight/`): шаги 1–8 FLIGHT.md: preflight (`PREFLIGHT OK`), `bash .agents/skills/code-proof/scripts/init-project.sh <Name> .code-proof/flight`, фиксация oracle (производственный режим подтверждает человек; никаких незаполненных маркеров и неразрешённых отклонений), survey и `obligations.toml`, translation/semantics gate, черновики свойств в `.code-proof/drafts/` → **STOP** на утверждение человеком (не утверждать свойства самому), доказательства (`check.sh`, `audit.sh`, `pin-check.sh`), findings **STOP** (отчёт по severity, без фиксов и контактов с владельцами), `TRUST.md`/`REPORT.md`; `scripts/status.sh`/`scripts/memguard.sh` — по инструкции lane-manual.
5. **Изоляция и запрет побочных эффектов.** Запуск только в изолированном `git worktree` или контейнере; проверяемый исходник не изменяется без явной просьбы (фиксы остаются вне покрытия доказательства). Native comparison/replay требует подтверждённой изоляции сети, файловой системы и credentials, scratch-данных; запуск против production/live-сервисов, контакт с владельцами, открытие issue и merge без явной авторизации запрещены. Сборки могут исполнять код — работать только в разрешённой границе исполнения.
6. **Артефакты.** Каталог `.code-proof/` игнорируется git: `breeze/<name>/` (`INPUT.md`, `Verify*.lean`, `LEDGER*.md`, `replay.*`, `REPORT.md`), `flight/` (`NOTES.md`, `LOG.md`, `DECISIONS.md`, `obligations.toml`, `TRUST.md`, `REPORT.md`), `drafts/`. Путь к артефактам фиксируется в QA-отчёте.
7. **Бюджеты.** Используются лимиты самого `code-proof`: `breeze` — не более 25 компиляций Lean на семантику и ~10 минут на одну цель в unattended-режиме (5 минут для scout); `flight` — time-box на трек и контрольные точки. При исчерпании бюджета остановить цель, записать причину в артефакты lane и отдать outcome по шаблону (`inconclusive`, `no counterexample found (not a search)` и т.п.); property-based тесты (Hypothesis / fast-check) — необязательный fallback, а не замена `proved`.
8. **Границы гарантии и Self-Debug.** `proved` корректен **только в рамках закодированной модели (breeze) или закреплённой протестированной семантики (flight)**. Native replay подтверждает дефект только на неизменённом исходнике, с законным входом и через подходящий канал наблюдения; иначе это `bug suspected` или unresolved candidate. Подтверждённая находка или `replay.*` — внешний сигнал Self-Debug (правило 3 `AGENTS.md`) для `/ovd-fix-findings`; править исходник или связываться с владельцами во время формальной проверки нельзя.
9. **Отдельный блок отчёта** (не смешивать с браузерным вердиктом):
   * метка `breeze lane` или `flight lane`;
   * `lane`: `breeze` или `flight`; `semantics`: `wp` или `sc` для `breeze`;
   * `outcome` по шаблону lane (`no bug found in the encoding`, `bug confirmed`, `bug suspected`, `inconclusive`, `WEAK_SPEC` и т.п.);
   * `spot/refute`: `<pass/fail>`;
   * `mutation check`: `<killed>/<total>` (`WEAK_SPEC`, если `< total`);
   * `scope theorem`: что именно доказано/опровергнуто и для каких входов/модели;
   * `not checked`: что осталось вне модели/семантики;
   * ограничения доверия/допущения (`LEDGER.md`, `TRUST.md`);
   * открытые STOP/вопросы, а также каждое решение, принятое в autonomous-режиме, с причиной;
   * пути к `REPORT.md`/`LEDGER.md`/`replay.*` (у `flight` — также `TRUST.md`/`DECISIONS.md`).

## 7.7. Отчёт (SBTM + PROOF)

Отчёт пишется в `qa-explore/reports/<id>-<ts>.md` (Markdown-файлы отчётов коммитятся как evidence, но **без PII и секретов**). Структура — по Session-Based Test Management [[83](06_istochniki.md#src-83)]:

* **Charter** — цель сессии одной фразой.
* **Область и предусловия** — URL, роль/`state-load`, build (branch + SHA), окружение.
* **Время сессии и TBS** (Test / Bug / Setup).
* **Шаги и evidence** — пронумерованные шаги с ожидаемым/фактическим, скриншоты с метками, дословный `console`, `requests` 4xx/5xx со статусом и выдержкой тела.
* **Вердикт** — один из `REPRODUCED` / `NOT REPRODUCED` / `PARTIAL` / `FAIL` / `INCONCLUSIVE`; для `NOT REPRODUCED` — PoC+ и граничные проверки.
* **Probable cause (from code)** — только после вердикта (branch/SHA, файл/символ, гипотеза).
* **Formal verification (`lean`)** — отдельный блок из 7.6 (если режим включён).
* **PROOF** — **P**ast (что тестировалось), **R**esults (что найдено), **O**bstacles (что мешало), **O**utlook (что осталось), **F**eelings (качественная оценка).

Привязка к проверяемому evidence обязательна; «проблем нет» без доказательства запрещено. Cut-point replay (Chronicle [[96](06_istochniki.md#src-96)]) допустим для повторной проверки без полного перезапуска, но в отчёте указывается, какой участок переигран и на каком состоянии.

## 7.8. Стыковка с OpenSpec и гейтами

* **Почему не `review.xml`.** `review.xml` — pre-code артефакт с жёстким XSD-контрактом (`ovd-review.xsd`: `status` → `requirement` → `finding` → `verdict`). Запись туда QA-находок или формальных артефактов сломает `xmllint`, а сам `/qa-check` работает после кода и является advisory. `openspec/config.yaml` для `/qa-check` не меняется.
* **`/ovd-fix-findings`.** Подтверждённый браузером дефект или подтверждённая находка/`replay.*` из `lean` — внешний сигнал Self-Debug (правило 3 `AGENTS.md`): перед фиксом агент письменно объясняет поведение и причину, затем делает минимальную правку и прогоняет тесты. Формальный результат не подменяет `/openspec-verify-change`.
* **Гейты.** `pre-commit`/CI не блокируются `/qa-check`; отчёт и артефакты — вход для fix-findings, ревью или отдельного change-цикла.
* **Разделение `.code-proof/` и `openspec/proofs/`.** `.gitignore` не ослабляется: `.code-proof/`, `.lake/`, `lake-packages/` остаются игнорируемыми (там живут кэши и разовые расследования `/qa-check lean`). Для долгоживущих доказательств `x-formal: breeze|flight` минимальный текстовый слепок (`INPUT.md` с относительным путём исходника и `sha256`, `Verify*.lean`, `LEDGER*.md`, `REPORT.md`) копируется в git-tracked `openspec/proofs/<module>/` (без `.lake/`, `lake-packages/`, `replay.*` и секретов); его свежесть проверяется в CI скриптом `scripts/ovd/hooks/ovd-check-proofs.mjs` (не в `pre-commit`).
* **Ignore-правила** (Шаг 8 гайда): `.code-proof/`, `.lake/`, `lake-packages/`, `.playwright-cli/`, `.qwen/tmp/` (сырые аргументы вызова навыка, в т.ч. `qwen-skill-args-qa-check.txt`), `qa-explore/auth-*.json`, `qa-explore/screenshots/`, `.tmp/qa-explore/`. Отчёты `qa-explore/reports/*.md` намеренно **не** игнорируются и коммитятся как evidence без PII/секретов.

## 7.9. Таблица решений

| Решение в `/qa-check` | Какую проблему решает | Источник | Класс |
| :--- | :--- | :--- | :--- |
| Plan-then-execute: план и `expected` фиксируются до действий | ReAct/страница может переписать задачу; оракул из поведения закрепляет баг | [[84](06_istochniki.md#src-84)], [[94](06_istochniki.md#src-94)] | C |
| Браузерная фаза до чтения кода | Предвзятость подтверждения: код «выглядит корректно», хотя баг воспроизводится | [[89](06_istochniki.md#src-89)] | A |
| Реконструкция контекста и discovery | Потеря состояния при воспроизведении веб-бага | [[85](06_istochniki.md#src-85)] | C |
| Проверка auth-предусловий | Деградация >33,3% в эксперименте при неполной authentication-информации | [[86](06_istochniki.md#src-86)] | C |
| `PoC+` и граничные проверки обязательны | Патч убирает старый крах, но ломает семантику или оставляет обход | [[87](06_istochniki.md#src-87)], [[88](06_istochniki.md#src-88)] | C |
| Независимый финальный `verify` | Проверка патча в том же контексте снижает объективность | [[90](06_istochniki.md#src-90)] | C |
| Evidence: скриншоты, консоль, сеть | 85% false positives в LLM-отчётах по юзабилити | [[91](06_istochniki.md#src-91)] | C |
| Краткие пошаговые инструкции | Длинные рассуждения деградируют точность function calling | [[92](06_istochniki.md#src-92)] | C |
| Повтор 1–2 раза при `FAIL`, `Pass^k` | Агент может провалиться при повторе | [[93](06_istochniki.md#src-93)] | C |
| Лёгкий UTG в discovery | Лишние действия и потеря успешности | [[95](06_istochniki.md#src-95)] | C |
| Cut-point replay | Повторная проверка без полного перезапуска | [[96](06_istochniki.md#src-96)] | C |
| Loop Breaker и ранний останов | Зацикливание и лишние шаги | [[97](06_istochniki.md#src-97)] | C |
| Динамический бюджет шагов | Фиксированный лимит хуже динамического | [[98](06_istochniki.md#src-98)] | C |
| Constrained autonomy, запрет ослабления assert'ов | Неограниченная автономия нестабильна | [[99](06_istochniki.md#src-99)] | C |
| Минимизация покрытия по `covers` | Лишние тесты ухудшают reasoning accuracy | [[100](06_istochniki.md#src-100)] | C |
| Один вопрос при низкой уверенности | LLM редко задаёт уточнения, хотя распознаёт неоднозначность | [[101](06_istochniki.md#src-101)], [[102](06_istochniki.md#src-102)] | C / A |
| `code-proof` в фазе `lean`, два lane | Формальные свойства для всех входов, а не одного сценария; модель/семантика ограничивают гарантию | [[77](06_istochniki.md#src-77)], [[78](06_istochniki.md#src-78)], [[79](06_istochniki.md#src-79)] | Инж. / C |
| SBTM + PROOF отчёт | Воспроизводимость сессии и честная фиксация ограничений | [[83](06_istochniki.md#src-83)] | Инж. |
| Playwright CLI в видимом Chrome | Headless-shell не подходит для капчи/2FA и реального рендеринга | [[81](06_istochniki.md#src-81)], [[82](06_istochniki.md#src-82)] | Инж. |
| Plan-once grounding (опционально) | Стоимость: −83,6% input tokens, −67,3% LLM calls, −80,4% стоимости при −3,2 п.п. accuracy | [[103](06_istochniki.md#src-103)] | C |
