# OpenSpec-Verified Development — руководство

Полное руководство декомпозировано по разделам в каталоге [`guide/`](guide/). Индекс ниже; принципы, область применения, зачем OpenSpec и границы ответственности — в корневом [README.md](README.md).

## Содержание

* [Почему OpenSpec и как мы его собираем](README.md#почему-openspec-и-как-мы-его-собираем)

* [Границы ответственности OpenSpec](README.md#границы-ответственности-openspec)

## 1. Какие инструменты мы применяем и почему

→ [guide/01_instrumenty.md](guide/01_instrumenty.md)

## 2. Матрица: 21 проблема и 21 решение

→ [guide/02_matrica_problem.md](guide/02_matrica_problem.md)

## 3. Пошаговое внедрение в проект (3a — гринфилд, 3b — браунфилд)

→ [guide/03a_vnedrenie_greenfield.md](guide/03a_vnedrenie_greenfield.md) — гринфилд: Итоговая карта файлов и Шаги 1–9 (CLI-утилиты, схемы, `config.yaml`, шаблоны, навыки, `AGENTS.md`, `ast-grep`, гейты и `pre-commit`, smoke-test).

→ [guide/03b_vnedrenie_brownfield.md](guide/03b_vnedrenie_brownfield.md) — браунфилд-дельта к Шагам 1–9: три исходных случая, инвентаризация, волновое подключение гейтов, `targets.txt` и легаси-миграции (`RESIDUAL_CMD`/`ast-grep`), спеки на существующее поведение, baseline безопасности, прогон на истории репозитория, CI на существующем репозитории, частые ловушки.

## 4. Практическое использование: реализация фич по масштабу задач

→ [guide/04_praktika.md](guide/04_praktika.md) — [4.0](guide/04_praktika.md#40-как-пользоваться-маршрут-команды-и-общие-правила), [4.1 (1–2 файла)](guide/04_praktika.md#41-реализация-небольшой-задачи-12-файла), [4.2 (3+ модуля)](guide/04_praktika.md#42-реализация-средней-задачи-3-модуля), [4.3 (эпик)](guide/04_praktika.md#43-реализация-крупной-задачи-эпик)

## 5. Автономная реализация фичи: оркестрация Qwen Code

→ [guide/05_orkestraciya.md](guide/05_orkestraciya.md) — [5.1](guide/05_orkestraciya.md#51-подготовка-субагенты-разрешения-workspace), [5.2](guide/05_orkestraciya.md#52-конвейер-openspec-feature-стадии-чистые-контексты-петли), [5.3](guide/05_orkestraciya.md#53-скрипт-workflow-и-его-запуск), [5.4](guide/05_orkestraciya.md#54-фолбэк-контур-goal-stop-хук-headless-ci), [5.5](guide/05_orkestraciya.md#55-эпик-параллельные-автономные-дети), [5.6](guide/05_orkestraciya.md#56-пакетное-исполнение-инструментов-code-mode)

## 6. `/qa-check`: браузерная проверка багов и формальная верификация

→ [guide/06_qa_check.md](guide/06_qa_check.md) — браузер-first QA-навык (`/qa-check`), SBTM/PROOF-отчёт, опциональный `/qa-check lean` (`code-proof`: используются `breeze`/`flight` из трёх lane, `cert` вне контура; `flight` требует Linux с рабочей capped systemd user scope (cgroup v2)).

## 7. Безопасность: входной контроль навыков, SAST/SCA и глубокий аудит

→ [guide/07_bezopasnost.md](guide/07_bezopasnost.md) — пять слоёв защиты: допуск сторонних навыков (SafeSkill.io — опционально, только для публичных; локальный протокол для приватных), CodeGuard, Semgrep, OSV-Scanner, Cloudflare `security-audit`.

## 8. Список используемых источников

→ [guide/08_istochniki.md](guide/08_istochniki.md) — офлайн-копии в [`sources/`](sources/README.md).
