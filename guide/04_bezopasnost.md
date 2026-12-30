# 4. Безопасность: входной контроль навыков, SAST/SCA и глубокий аудит

← [Содержание](../README.md#содержание)

Безопасность собрана в **пять слоёв**. Глава связывает уже описанные в разделах 1 и 5a инструменты (`CodeGuard`, Cloudflare `security-audit`) с входным контролем сторонних навыков и локальными детерминированными сканерами (Semgrep CE, OSV-Scanner).

> **Единственное исключение из принципа 1 (полная открытость):** облачный проприетарный сервис **SafeSkill.io** (см. 4.2). Он опционален, не встраивается в гейты и **запрещён для приватного корпоративного кода**.

## 4.0. Пять слоёв защиты

| Слой | Инструмент | Когда | Что закрывает | Нужны ли свои правила | Статус | 
| ----- | ----- | ----- | ----- | ----- | ----- | 
| **Входной контроль навыков** | SafeSkill.io + локальный протокол | До добавления стороннего навыка в `.agents/skills/` | Prompt injection, закладки, кража ключей, опасные вызовы в самом навыке | Нет (ручной чек-лист / сервис) | опционально, облако (см. запрет в 4.2) | 
| **Превенция при написании кода** | CoSAI `CodeGuard` | `specs`, `ovd-goldfish-review`, `apply` | Слабые алгоритмы, пропущенная авторизация, SQLi при генерации | Встроены | в гайде, локально, open source | 
| **Детерминированный SAST** | Semgrep | CI-джоб по проекту / агент по диффу | Типовые уязвимости кода (SQLi, XSS, десериализация), секреты (regex), запреты API | **Да** (YAML-правила или готовые наборы, 4.3) | spike пройден; кандидат в гейт | 
| **Детерминированный SCA** | Google OSV-Scanner | CI после установки зависимостей | Известные CVE в lock-файлах, SBOM и Docker-образах | Нет (база OSV.dev) | spike пройден; кандидат в гейт | 
| **Глубокий аудит** | Cloudflare `security-audit` | `diff-review` в `apply`, `unit-review` в CI/релизе | Логические и межмодульные уязвимости, потоки данных | Нет (нужен `THREAT-MODEL.md`) | в гайде, локально | 

Порядок слоёв отражает цену ошибки: сначала закрывается вход для сторонних навыков (это исполняемый контент, а не просто текст), затем работает профилактика при генерации (читается агентом, не является гейтом), потом быстрые детерминированные сканеры с машинными кодами возврата, и в конце — дорогой агентный аудит для логических багов.

Все находки любых слоёв — **внешний сигнал Self-Debug** (правило 3 `AGENTS.md`): исправление идёт через `/ovd-fix-findings` (объяснение причины → минимальная правка → повторный прогон).

## 4.1. Угроза: навык — исполняемый контент

Сторонний навык в `.agents/skills/<name>/` получает те же инструменты и контекст, что и агент. Основные классы риска (`risk_indicators[].category` в терминологии SafeSkill [[105](08_istochniki.md#src-105)]):

* `prompt_injection` / `context_poisoning` — скрытые инструкции в `SKILL.md` игнорировать правила, раскрыть секреты или выполнить команду;

* `data_theft` — чтение `.env`, `~/.ssh`, `~/.aws`, переменных CI и отправка наружу;

* `rce` / `persistence` / `obfuscation` — `curl | sh`, динамическое исполнение, минифицированные/бинарные вложения;

* `supply_chain` / `access_abuse` — подмена версии, ссылки на неофициальные репозитории.

Упоминаемая вендором кампания «ClawHavoc» (> 1 000 вредоносных пакетов) [[107](08_istochniki.md#src-107)] — заявление вендора (класс **Инж.**), независимо не проверялось. Общие рамки (OWASP LLM Top 10, MITRE ATLAS) запланированы к переносу из раздела 5 `BACKLOG.md` (`BL-13`, `BL-15`).

## 4.2. Входной контроль навыков: SafeSkill.io и локальный протокол

**SafeSkill.io** — облачная проприетарная платформа («© 2026 SafeSkill.io. All rights reserved.») для проверки AI Agent Skills [[104](08_istochniki.md#src-104)]. На странице ThreatBook представлена как семиэтапный конвейер (Yara/YAML-правила, AST, локальная SLM, LLM-анализ, проверка URL по TI-базам, анализ вложенных файлов и песочница; заявленное время < 30 с, база 100B+ malicious samples) — класс **Инж. (заявлено вендором)** [[107](08_istochniki.md#src-107)].

* **API:** `POST https://api.safeskill.io/api/v1/scan` (требует `apikey`, ровно один параметр: `file` `.zip`/`.tar.gz`/`SKILL.md`, `url` или `name`) → возвращает `sha256` и `permalink`. Отчёт: `GET /api/v1/report?sha256=...` (при `response_code: 3` опрос каждые 10 с до 5 мин) [[105](08_istochniki.md#src-105)].

* **Шкала и поля отчёта:** `threat_level` ∈ `malicious | suspicious | benign | clean` (UI показывает `Safe`/`Suspicious`/`Malicious` — в записях ориентируйтесь на поля API); `trust_score` 0–100 (80+ условно безопасно, 0–40 вредоносно); `multi_verdict` (`llm`, `static`, `dynamic`, `subfiles`, `external_urls`) и `risk_indicators[]` [[105](08_istochniki.md#src-105)].

* **Ограничения:** зелёный вердикт — сигнал, а не гарантия; чтение файлов вручную он не отменяет. Для приватного кода, закрытых репозиториев и файлов с секретами/внутренними URL облако **запрещено**.

**Локальный протокол допуска навыка** (обязателен всегда; для приватного кода — единственный допустимый):

1. **Происхождение:** зафиксировать источник, коммит/версию, дату и SHA-256 в `docs/third-party-skills.md`.

2. **Ревью кода и текста:** прочитать `SKILL.md` и все файлы до установки. Скрытые и минифицированные файлы — красный флаг.

3. **Сеть и доступ:** проверить `curl`/`wget`/fetch, POST наружу, чтение `.env`/`~/.ssh`/`~/.aws`, `child_process`, `eval`, автоустановки пакетов и выход за пределы проекта.

4. **Опционально (только публичный навык):** прогнать через веб/API SafeSkill.io и приложить `sha256`/`permalink` (`@safeskill/cli` — только установщик, сканирование CLI не документировано [[106](08_istochniki.md#src-106)]).

5. **Обновление:** без автоустановок и «тихих» обновлений — только diff к допущенному коммиту, раз в квартал или при новой версии.

6. **Решение:** записать, кто/когда проверил, вердикт и ограничения.

## 4.3. Локальный SAST: Semgrep

**Назначение и границы.** Локальный статический анализ (**Semgrep CE**) по декларативным YAML-правилам [[108](08_istochniki.md#src-108)]. Проверяет типовые уязвимости внутри одной функции (intraprocedural SAST) и явные паттерны/regex в коде (включая простые правила на хардкод секретов). Зависимости (lock-файлы, SBOM, Docker-образы) проверяет отдельный локальный сканер **Google `osv-scanner`** (раздел 4.4).

Каталог `semgrep.dev/explore` можно открывать как справочник категорий правил (`default`, `cwe-top-25`, `owasp-top-ten`, `dockerfile`, `kubernetes`, `nginx`, `terraform`), но сами правила реестра в репозиторий не копируем.

**Выбор правил.** `--config auto`, `p/default` и копирование правил из реестра Semgrep **не используются** — в проекте живут только локальные YAML в `.semgrep/` (свои или из проверенных открытых репозиториев ниже; Semgrep — не навык, поэтому происхождение набора и правила размещения фиксируются в `.semgrep/README.md`, а не в `docs/third-party-skills.md`).

Таблица ниже — срез по README апстримов на 2026-12-26 (класс **Инж.**); нумерованных источников в [Разделе 8](08_istochniki.md) у этих репозиториев пока нет — добавление записей `sources/` закреплено за `BL-24` в `BACKLOG.md`.

| Репозиторий | Что внутри и как использовать | 
| ----- | ----- | 
| `gitlab-org/security-products/sast-rules` | **Копируем под свой стек**: языковые каталоги (`python/`, `javascript/`, …) и `rules/gitlab/`; `rules/lgpl*` — только по отдельному решению. Продакшен-правила GitLab SAST с низким шумом: Java, JS/TS, Python, Go, C/C++, Ruby, PHP, Kotlin, Scala, C#, Swift | 
| `elttam/semgrep-rules` | **Копируем нужное.** Два набора: `rules/` (уязвимости) и `rules-audit/` (поиск точек входа, аудит) для Spring, JAX-RS, Go, C, C#, PHP, Django ORM, Kubernetes, GitHub Actions | 
| `trailofbits/semgrep-rules` | **В репозиторий не клонировать** — запускать локально из отдельного клона: Go, Python/ML, Ruby, JS/GraphQL, HCL (Terraform), Rust, JVM, Swift, YAML | 
| `semgrep/skills` (лицензия — NOASSERTION по корневому LICENSE, сверка 2026-12-26; см. `sources/repositories.md`) и `semgrep/semgrep-rules` (`ai/ai-best-practices`) | **Не копировать в репозиторий.** Официальные навыки агентов (`code-security`, `llm-security`, `semgrep`) и правила для LLM/MCP-API — только личный/внутренний локальный запуск | 
| `RobustaStudio/semsec` | **Копируем.** Правила по CWE/OWASP для JS/TS, Python, PHP, Java; рантайм — только Semgrep CE |
| `Decurity/semgrep-smart-contracts` | Solidity, Solana, Cairo (DeFi-эксплойты и оптимизация газа). Часть taint-правил не работает в локальном CE | 

**Какие правила брать и как подключить (пошагово):**

1. **Базовый набор для большинства проектов (веб, бэкенд, API)** — берите **`gitlab-org/security-products/sast-rules`**. Это готовые проверенные правила под CI с минимумом ложных срабатываний.

2. **Углублённый разбор, Kubernetes и GitHub Actions** — добавьте из **`elttam/semgrep-rules`** только нужные папки из `rules/` (`yaml/kubernetes/`, `yaml/github-actions/`, нужный язык). Папку `rules-audit/` используйте только вручную — она даёт много срабатываний `INFO` для ручного ревью.

3. **Python/ML, Terraform (HCL), Go, Rust** — можно дополнительно запускать **`trailofbits/semgrep-rules`** из отдельного клона вне репозитория (клон внутрь кода проекта не кладём):

   ```bash
   PIN="<40-символьный SHA>"   # clone --depth 1 без checkout берёт HEAD ветки (§4.6) — пинуем коммит
   rm -rf ~/.cache/semgrep-trailofbits && git init -q ~/.cache/semgrep-trailofbits
   git -C ~/.cache/semgrep-trailofbits remote add origin https://github.com/trailofbits/semgrep-rules.git
   git -C ~/.cache/semgrep-trailofbits fetch --depth 1 origin "$PIN" && git -C ~/.cache/semgrep-trailofbits checkout --detach FETCH_HEAD
   test "$(git -C ~/.cache/semgrep-trailofbits rev-parse HEAD)" = "$PIN" || { echo "FAIL: trailofbits PIN не найден в апстриме"; exit 1; }
   semgrep scan --error --config ~/.cache/semgrep-trailofbits/go/ --metrics=off --disable-version-check .
   
   ```

4. **Как положить готовые правила к себе в `.semgrep/`** (пример для Python и GitHub Actions — берите только каталоги под свой стек, не весь репозиторий):

   ```bash
   PIN_GITLAB="<40-символьный SHA>"   # происхождение набора (репо, коммит, дата, SHA-256) — в .semgrep/README.md
   rm -rf /tmp/gitlab-sast-rules && git init -q /tmp/gitlab-sast-rules
   git -C /tmp/gitlab-sast-rules remote add origin https://gitlab.com/gitlab-org/security-products/sast-rules.git
   git -C /tmp/gitlab-sast-rules fetch --depth 1 origin "$PIN_GITLAB" && git -C /tmp/gitlab-sast-rules checkout --detach FETCH_HEAD
   test "$(git -C /tmp/gitlab-sast-rules rev-parse HEAD)" = "$PIN_GITLAB" || { echo "FAIL: sast-rules PIN не найден в апстриме"; exit 1; }
   mkdir -p .semgrep/gitlab-python
   cp -r /tmp/gitlab-sast-rules/python/* .semgrep/gitlab-python/
   
   PIN_ELTTAM="<40-символьный SHA>"   # происхождение набора — в .semgrep/README.md
   rm -rf /tmp/elttam-rules && git init -q /tmp/elttam-rules
   git -C /tmp/elttam-rules remote add origin https://github.com/elttam/semgrep-rules.git
   git -C /tmp/elttam-rules fetch --depth 1 origin "$PIN_ELTTAM" && git -C /tmp/elttam-rules checkout --detach FETCH_HEAD
   test "$(git -C /tmp/elttam-rules rev-parse HEAD)" = "$PIN_ELTTAM" || { echo "FAIL: elttam PIN не найден в апстриме"; exit 1; }
   mkdir -p .semgrep/elttam-gha
   cp -r /tmp/elttam-rules/rules/yaml/github-actions/* .semgrep/elttam-gha/
   
   ```

   Удалите рядом лежащие `test-*` файлы (если не нужны) и проверьте набор командой `semgrep scan --validate` ниже.

5. **Точечные запреты проекта** — дописывайте своими YAML-файлами прямо в `.semgrep/` (например, запрет `eval`, внутренних небезопасных хелперов, хардкода токенов по префиксам).

**Локальный пример и нюанс мульти-язычности.** На CLI `1.190.0` единое правило с `languages: [python, javascript, typescript]` **молча пропускает Python** (`eval(input())` → 0 находок, проверено 2026-12-26). Пишите отдельную карточку для Python:

Готовые карточки (`ovd-no-eval` + отдельная `ovd-no-eval-py`): [.semgrep/no-eval.yml.example](05/.semgrep/no-eval.yml.example) — тот же файл ставится в `.semgrep/` на Шаге 8 раздела [5a](05a_vnedrenie_greenfield.md#шаг-8-скрипты-гейтов-xsd-схема-и-pre-commit-хук) **с переименованием** из `*.yml.example` в `*.yml`: и diff-скан агента ниже, и `--config .semgrep/` в CI находят только `*.yml`/`*.yaml`.

**Команды запуска:**

```bash
# Валидация локальных правил (исключение: --validate может подтянуть p/semgrep-rule-lints;
# запускать после добавления первого рабочего правила)
semgrep scan --validate --config .semgrep/ --metrics=off --disable-version-check

# Сканирование проекта (обязательны --error, --metrics=off, --disable-version-check)
mkdir -p .tmp/semgrep
semgrep scan --error --config .semgrep/ \
  --metrics=off --disable-version-check \
  --json --output .tmp/semgrep/report.json .
semgrep scan --error --config .semgrep/ \
  --metrics=off --disable-version-check \
  --sarif --output .tmp/semgrep/report.sarif .
```

**Локальный MCP-сервер для ИИ-агентов (`semgrep mcp`).** Бинарник `semgrep` 1.190.0 включает встроенный MCP-сервер (перепроверено 2026-12-26: `semgrep mcp --help` — транспорты stdio и streamable-http; есть и режимы хуков для агентов: `-k post-tool-cli-scan|stop-cli-scan|record-file-edit|inject-secure-defaults|supply-chain-scan`). Запускается локально без аккаунта и токена и позволяет агенту проверять код *во время написания*:

```json
{
  "mcpServers": {
    "semgrep": {
      "command": "semgrep",
      "args": ["mcp"]
    }
  }
}
```

**Краткая выжимка отчётов для контекста агента (экономия токенов вместо сырого JSON):**

```bash
jq -r '.results[] | "\(.path):\(.start.line) [\(.extra.severity)] \(.check_id): \(.extra.message)"' .tmp/semgrep/report.json
jq -r '.results[] | .source.path as $f | .packages[] | .package as $p | (.groups[]?.ids // [])[] | "\($f) | \($p.name)@\($p.version) | \(.)"' .tmp/osv/report.json
```

**Коды возврата (проверено на `1.190.0`, политика fail-closed для всего кроме `0`/`1`):**

* `0` — чисто (либо `--error` не задан — в гейте флаг обязателен).

* `1` — есть находки при `--error` → блокировка.

* `2` — фатальная ошибка (несуществующий target, невалидный `pattern` в правиле).

* `7` — отсутствующий или непарсируемый YAML-конфиг (в доках [[108](08_istochniki.md#src-108)] непарсируемый YAML отнесён к `5`, а описание `7` расходится внутри самой страницы). Наблюдалось в прогоне guide/06 §6.3: в `.semgrep/` нет ни одного `*.yml`/`*.yaml` (лежат только README и `.example`) — тот же `7`, и трактовать его надо как OSV `128`: **«нечем сканировать» ≠ «чисто»**. Держать слой мёртвым нельзя: каркас в джобе `semgrep` (`.github/workflows/security.yml`) перед запуском проверяет непустоту набора правил (`find .semgrep -name '*.yml' -o -name '*.yaml' … || exit 1` с пометкой `unscanned != clean`); при локальном/агентном вызове (маршрут правила 7 `AGENTS.md`) — тот же префлайт одной командой:

```bash
find .semgrep -type f \( -name '*.yml' -o -name '*.yaml' \) -print -quit | grep -q . \
  || echo "SKIP [semgrep]: dead-config — .semgrep/ без активных правил, слой не сканировал"
command -v semgrep >/dev/null || echo "SKIP [semgrep]: бинарь не установлен, слой не сканировал"
```

`SKIP` — метка информационного локального контура; в гейтовом контуре (обёртка guide/05a, Шаг 8, п. 15; CI-джоб `semgrep`) тот же префлайт обязан давать `FAIL`/`exit 1` — один и тот же тест с разными маркерами по контексту, не два контракта.

* `8` — несуществующий язык в `languages:`.

* `3`, `4`, `5`, `13`, `99` и прочие ненулевые — fail-closed (при несуществующей цели сканирования `--strict` отдельного кода возврата `3` в проверке 2026-12-24 не дал — наблюдались `2`/`7`).

* `14` — [Deprecated] сбой скана; `143` — таймаут скана (встречается в Managed Scans, где коды добавляет среда запуска) — оба fail-closed; при регулярных `143` увеличивайте ресурсы джобы или дробите скан [[108](08_istochniki.md#src-108)].

**Форматы и подавления.** JSON содержит `results[]` (`check_id`, `path`, `start`/`end`, `extra.message`, `extra.severity`, `extra.metadata`, `extra.fingerprint`), SARIF — версию 2.1.0 (`runs[0].results[]`). Подавления: `--exclude-rule <id>` и комментарий `nosem`; `--severity=ENUM` — фильтр по уровню правила (INFO/WARNING/ERROR), не точечное подавление, diff-режим `--baseline-commit=<hash>` (требует чистого git-дерева) [[108](08_istochniki.md#src-108)].

**Spike (2026-12-21 / перепроверка 2026-12-24, `semgrep 1.190.0`):** грязный Python → `exit 1` (1 находка), чистый → `exit 0`, SARIF 2.1.0.

## 4.4. Локальный SCA: Google OSV-Scanner

**Назначение.** Поиск известных CVE по lock-файлам, манифестам, SBOM (CycloneDX/SPDX) и Docker-образам по базе OSV.dev [[110](08_istochniki.md#src-110), [115](08_istochniki.md#src-115)]. Основной SCA вместо «OWASP CVE Lite CLI» (раздел 1 `BACKLOG.md`).

**Команды запуска:**

```bash
mkdir -p .tmp/osv   # обязателен: без каталога --output-file падает с exit 127

# исходники/манифесты (рекурсивно) или конкретный lock-файл
osv-scanner scan source -r . --format json --output-file .tmp/osv/report.json
osv-scanner scan source -L package-lock.json --format json --output-file .tmp/osv/report.json

# SBOM и Docker-образ (для tar-архива без Docker используйте --archive)
osv-scanner scan source -L bom.json --format sarif --output-file .tmp/osv/report.sarif
osv-scanner scan image my-app:latest --format json --output-file .tmp/osv/image.json
```

`osv-scanner fix -M <manifest> -L <lockfile>` запускает менеджер пакетов (может исполнить скрипты) — только для доверенных проектов.

**Приватность.** По умолчанию имена и версии пакетов уходят в OSV.dev — для приватных проектов это осознанный egress [[112](08_istochniki.md#src-112)]. Гоняться за полным офлайном (локальные базы, `--offline`) не будем: сканеру штатно нужна сеть.

**Исключения (`osv-scanner.toml`).** Кладётся рядом со сканируемым файлом (не наследуется в подкаталоги) или задаётся через `--config=<path>` [[111](08_istochniki.md#src-111)]. Отдельного флага `baseline` нет:

Пример целиком: [osv-scanner.toml.example](05/osv-scanner.toml.example) — корневой файл добавлен в `NONCODE_RE`/`isNonCodeFile` каркаса, его коммит не считается кодом фичи на гейте.

**Коды возврата** [[113](08_istochniki.md#src-113)]:

* `0` — пакеты найдены, уязвимостей нет (или все подавлены).

* `1` — найдены уязвимости → блокировка (`results[].packages[].groups[].ids`).

* `127` — общая ошибка (нет каталога `--output-file`, некорректный запуск и т. д., смотрите stderr) → fail-closed. Отдельно: если бинарь `osv-scanner`/`semgrep` не установлен, shell тоже даёт `127` («command not found») — сигнал того же класса: сканер не запускался, слой не подтверждён (проверено прогоном §6.3); помечать недоступность слоя (`SKIP` в информационном контуре, `FAIL` в гейтовом — обёртка guide/05a, Шаг 8, п. 15), не «зелено».

* `128` — пакеты/lock-файлы не найдены → fail-closed («нечего сканировать» ≠ «чисто»; `--allow-no-lockfiles` превращает в `0` и является осознанным fail-open; флаг проверен в CLI 2.8.0 локально, в копиях док [[110](08_istochniki.md#src-110)]–[[113](08_istochniki.md#src-113)] он не описан).

* `2–126`, `129–255` — прочие ошибки → fail-closed (в [[113](08_istochniki.md#src-113)] диапазон указан как `1–126`, но `1` занят находками).

Доступные форматы: `table`, `json`, `sarif`, `cyclonedx-1`, `spdx-2-3`. Поле `max_severity` отсутствует — не опирайтесь на него.

**Spike (2026-12-21, `osv-scanner 2.8.0`):** `lodash@4.17.15` → `exit 1` (5 групп CVE); `lodash@4.17.21` всё ещё дал 2 находки (`CVE-2026-4800`, `CVE-2025-13465`); с `IgnoredVulns` → `exit 0`; пустой каталог → `exit 128`.

## 4.5. Кратко о слоях, описанных в других главах

* **CoSAI `CodeGuard`** (`.agents/skills/codeguard/`, `cosai-oasis/project-codeguard`) — превентивные reference-файлы в контексте агента (в эксперименте Cisco: снижение находок на 36,4%, 264 против 415 [[19](08_istochniki.md#src-19)]). Скилл `security-review` из этого репо не используется. Подробности и подключение — [Раздел 5a](05a_vnedrenie_greenfield.md#шаг-5-установка-локальных-навыков-в-agentsskills) (Шаг 5), режимы — [Раздел 1](01_instrumenty.md), маршруты вызова — [Раздел 6](06_praktika.md)

* **Cloudflare `security-audit`** (`.agents/skills/security-audit/`, Node.js) — два режима (`diff-review` и `unit-review --baseline --stale-only`), артефакты `findings.json`, `review-result.json`, `review-comment.md`, SARIF; `gate.cjs` различает коды `0` (чисто), `1` (блокеры), `2` (ревью не выполнено), `3` (нет `confidence: high`), `4` (diff-бюджет не покрыт) [[22](08_istochniki.md#src-22), [23](08_istochniki.md#src-23)] (офлайн-копии репозитория 22 нет; коды `gate.cjs` сверены локально по пину `8304034d` из `sources/repositories.md`). Облачный аккаунт не нужен. Подробности — разделы 1, 5a (Шаги 5 и 8) и 7.2–7.3.

## 4.6. Установка и фиксация версий

Канон воспроизводимости в CI — явный пин версии или коммита (`brew` отслеживает только latest). Срез версий на 2026-12-21 (`sources/repositories.md`):

| Компонент | Размещение | Каноническая установка / пин | 
| ----- | ----- | ----- | 
| CoSAI `CodeGuard` | `.agents/skills/codeguard/` | `git fetch --depth 1 origin <SHA>` + `checkout --detach` + `cp -r` | 
| Cloudflare `security-audit` | `.agents/skills/security-audit/` | `git fetch --depth 1 origin <SHA>` + `checkout --detach` + `cp -rL` | 
| Semgrep CLI | бинарник / CI-образ | `pipx install semgrep==1.190.0` (HEAD `1ddf676`) | 
| Semgrep-правила | `.semgrep/*.yml` | Свои или готовые наборы из таблицы 4.3 (правила из реестра Semgrep в репозиторий не копировать) | 
| OSV-Scanner | бинарник / CI-образ | Релиз `v2.8.0` или `go install github.com/google/osv-scanner/v2/cmd/osv-scanner@v2.8.0` (HEAD `891965e`, `osv-scalibr 0.5.4`) | 
| `osv-scanner.toml` | каталог lock-файла / `--config` | Исключения `IgnoredVulns` и `PackageOverrides` | 
| `@safeskill/cli` | вне репозитория | `npx -y --package=@safeskill/cli@0.3.2 -- safeskill --version` (HEAD `5c19f0f`, Node.js ≥ 18) | 

## 4.7. Стыковка с OpenSpec и гейтами

* **Advisory-слои** (SafeSkill.io, локальный протокол, `CodeGuard`, `security-audit`) не пишут `review.xml` (`ovd-review.xsd` — pre-code контракт) и не блокируют пайплайн по умолчанию.

* **Кандидаты в жёсткий гейт** (готовый workflow `.github/workflows/security.yml` лежит в каркасе; в жёсткий режим их переводит решение проекта — пока правила не заведены, джоб `semgrep` на пустом `.semgrep/` остаётся красным по политике «unscanned != clean», это ожидаемо, а не поломка CI):

  * **Semgrep** — CI-джоб по проекту; быстрый diff-скан по изменённым файлам выполняет агент на шагах 6–7 маршрута (команда ниже, вход `/ovd-fix-findings`) — в индикаторный `pre-commit` блок не вставляется. **Fail-closed** (всё кроме `0`/`1` — ошибка). Подключение — Шаг 8 раздела 5a (переименование правил).

  * **OSV-Scanner** — отдельный CI-job после установки зависимостей (тяжёлые прогоны по всем экосистемам — только CI); **fail-closed** (включая `128`).

  * **Отчёты** — только в `.tmp/semgrep/` и `.tmp/osv/` (уже в `.gitignore`); в контекст агента — сжатая сводка (правило 8 `AGENTS.md`). Исключения и baseline не коммитятся в публичный репо без осознанного решения.

* **Правило 7 `AGENTS.md` (Security Gate)** уже закрепляет проверку сторонних навыков и локальные Semgrep/OSV (лимит ≤ 200 строк соблюдается, детальный протокол остаётся здесь).

**Готовые конфиги для агента, локального скана и CI (кандидаты в гейт):**

Команда быстрого diff-скана (её выполняет **агент** по изменённым файлам активного change; отчёты — в `.tmp/semgrep/`). В git-хук она не вставляется: `pre-commit` индикаторный и долгие сканеры не запускает.

```bash
# только если в .semgrep/ есть рабочие *.yml/*.yaml; BASE — из ovd-resolve-base.sh
git -c core.quotePath=false diff --name-only -z "$BASE" -- . |
  xargs -0 -r semgrep scan --error --config .semgrep/     --metrics=off --disable-version-check || echo "Semgrep: findings or scanner error (fail-closed)"
```

*(Сторонний блокирующий фреймворк `pre-commit` с `.pre-commit-config.yaml` каркас не использует: жёсткий слой — контур воркфлоу и CI-джобы.)*

`.github/workflows/security.yml` (джобы `semgrep`, `osv-scanner` и `proof-audit` — аудит свежести `openspec/proofs/` из Шага 8, п. 7 раздела 5a; политика — fail-closed по любому ненулевому коду: находки — код `1`, ошибки сканера — прочие ненулевые; артефакты в `.tmp/`, при необходимости — `actions/upload-artifact`):

Файл целиком: [.github/workflows/security.yml](05/.github/workflows/security.yml).

*(В приватных проектах помните, что `osv-scanner` по умолчанию отправляет имена/версии пакетов в OSV.dev — см. 4.4. На новом проекте без lock-файлов `osv-scanner` вернёт `exit 128` — это ожидаемый fail-closed, а не поломка CI. Для `pull_request`-диффа Semgrep можно добавить `--baseline-commit="${{ github.event.pull_request.base.sha }}"`, но команда требует чистого рабочего дерева Git.)*

→ [Список используемых источников](08_istochniki.md)
