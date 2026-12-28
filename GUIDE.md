# OpenSpec-Verified Development — руководство

Полное руководство декомпозировано по разделам в каталоге [`guide/`](guide/). Индекс ниже; принципы, область применения, зачем OpenSpec и границы ответственности — в корневом [README.md](README.md).

## Содержание

* [Почему OpenSpec и как мы его собираем](README.md#почему-openspec-и-как-мы-его-собираем)

* [Границы ответственности OpenSpec](README.md#границы-ответственности-openspec)

## 1. Какие инструменты мы применяем и почему

→ [guide/01_instrumenty.md](guide/01_instrumenty.md)

## 2. Матрица: 21 проблема и 21 решение

→ [guide/02_matrica_problem.md](guide/02_matrica_problem.md)

## 3. `/qa-check`: браузерная проверка багов и формальная верификация

→ [guide/03_qa_check.md](guide/03_qa_check.md) — браузер-first QA-навык (`/qa-check`), SBTM/PROOF-отчёт, опциональный `/qa-check lean` (`code-proof`: используются `breeze`/`flight` из трёх lane, `cert` вне контура; `flight` требует Linux с рабочей capped systemd user scope (cgroup v2)).

## 4. Безопасность: входной контроль навыков, SAST/SCA и глубокий аудит

→ [guide/04_bezopasnost.md](guide/04_bezopasnost.md) — пять слоёв защиты: допуск сторонних навыков (SafeSkill.io — опционально, только для публичных; локальный протокол для приватных), CodeGuard, Semgrep, OSV-Scanner, Cloudflare `security-audit`.

## 5. Пошаговое внедрение в проект (5a — гринфилд, 5b — браунфилд)

→ [guide/05a_vnedrenie_greenfield.md](guide/05a_vnedrenie_greenfield.md) — гринфилд: Итоговая карта файлов и Шаги 1–9 (CLI-утилиты, схемы, `config.yaml`, шаблоны, навыки, `AGENTS.md`, `ast-grep`, гейты и `pre-commit`, smoke-test). Каркас артефактов — в каталоге [`guide/05/`](guide/05/).

→ [guide/05b_vnedrenie_brownfield.md](guide/05b_vnedrenie_brownfield.md) — браунфилд-дельта к Шагам 1–9: три исходных случая, инвентаризация, волновое подключение гейтов, `targets.txt` и легаси-миграции (`RESIDUAL_CMD`/`ast-grep`), спеки на существующее поведение, baseline безопасности, прогон на истории репозитория, CI на существующем репозитории, частые ловушки.

## 6. Практическое использование: реализация фич по масштабу задач

→ [guide/06_praktika.md](guide/06_praktika.md) — [6.0](guide/06_praktika.md#60-как-пользоваться-маршрут-команды-и-общие-правила), [6.1 (1–2 файла)](guide/06_praktika.md#61-реализация-небольшой-задачи-12-файла), [6.2 (3+ модуля)](guide/06_praktika.md#62-реализация-средней-задачи-3-модуля), [6.3 (эпик)](guide/06_praktika.md#63-реализация-крупной-задачи-эпик)

## 7. Автономная реализация фичи: оркестрация Qwen Code

→ [guide/07_orkestraciya.md](guide/07_orkestraciya.md) — [7.1](guide/07_orkestraciya.md#71-подготовка-субагенты-разрешения-workspace), [7.2](guide/07_orkestraciya.md#72-конвейер-openspec-feature-стадии-чистые-контексты-петли), [7.3](guide/07_orkestraciya.md#73-скрипт-workflow-и-его-запуск), [7.4](guide/07_orkestraciya.md#74-фолбэк-контур-goal-stop-хук-headless-ci), [7.5](guide/07_orkestraciya.md#75-эпик-параллельные-автономные-дети), [7.6](guide/07_orkestraciya.md#76-пакетное-исполнение-инструментов-code-mode)

## 8. Список используемых источников

→ [guide/08_istochniki.md](guide/08_istochniki.md) — офлайн-копии в [`sources/`](sources/README.md)
