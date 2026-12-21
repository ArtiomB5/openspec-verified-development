# OpenSpec-Verified Development — руководство

Полное руководство декомпозировано по разделам в каталоге [`guide/`](guide/README.md). Индекс ниже; принципы, область применения и границы ответственности — в [guide/README.md](guide/README.md).

## Содержание

## Границы ответственности OpenSpec

→ [guide/README.md#границы-ответственности-openspec](guide/README.md#границы-ответственности-openspec)

## 1. Какие инструменты мы применяем и почему

→ [guide/01-instrumenty.md](guide/01-instrumenty.md)

## 2. Матрица 21 проблемы и решений

→ [guide/02-matrica-problem.md](guide/02-matrica-problem.md)

## 3. Пошаговое внедрение в проект

→ [guide/03-vnedrenie.md](guide/03-vnedrenie.md) — Итоговая карта файлов и Шаги 1–9 (CLI-утилиты, схемы, `config.yaml`, шаблоны, навыки, `AGENTS.md`, `ast-grep`, гейты и `pre-commit`, smoke-test).

## 4. Практическое использование: реализация фич по масштабу задач

→ [guide/04-praktika.md](guide/04-praktika.md) — [4.0](guide/04-praktika.md#40-как-наши-шаги-встраиваются-в-openspec), [4.1 (1–2 файла)](guide/04-praktika.md#41-реализация-небольшой-задачи-12-файла), [4.2 (3+ модуля)](guide/04-praktika.md#42-реализация-средней-задачи-3-модуля), [4.3 (эпик)](guide/04-praktika.md#43-реализация-крупной-задачи-эпик)

## 5. Автономная реализация фичи: оркестрация Qwen Code

→ [guide/05-orkestraciya.md](guide/05-orkestraciya.md) — [5.1](guide/05-orkestraciya.md#51-подготовка-субагенты-разрешения-workspace), [5.2](guide/05-orkestraciya.md#52-конвейер-openspec-feature-стадии-чистые-контексты-петли), [5.3](guide/05-orkestraciya.md#53-скрипт-workflow-и-его-запуск), [5.4](guide/05-orkestraciya.md#54-фолбэк-контур-goal-stop-хук-headless-ci), [5.5](guide/05-orkestraciya.md#55-эпик-параллельные-автономные-дети), [5.6](guide/05-orkestraciya.md#56-пакетное-исполнение-инструментов-code-mode)

## 6. Список используемых источников

→ [guide/06-istochniki.md](guide/06-istochniki.md) — офлайн-копии в [`sources/`](sources/README.md).

## 7. `/qa-check`: проверка багов в реальном Chrome и формальная верификация

→ [guide/07-qa-check.md](guide/07-qa-check.md) — браузер-first QA-навык (`/qa-check`), SBTM/PROOF-отчёт, опциональный `/qa-check lean` (`code-proof`: `breeze`/`flight`).

## 8. Безопасность: входной контроль навыков, SAST/SCA и глубокий аудит

→ [guide/08-bezopasnost.md](guide/08-bezopasnost.md) — пять слоёв защиты: допуск сторонних навыков (SafeSkill.io — опционально, только для публичных; локальный протокол для приватных), CodeGuard, Semgrep, OSV-Scanner, Cloudflare `security-audit`.
