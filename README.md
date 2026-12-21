![OpenSpec Verified Development](logo.jpg)

# OpenSpec-Verified Development

Репозиторий с открытым руководством по верифицированной разработке с агентами на базе **OpenSpec 2.4.1**.

## Структура

| Путь | Назначение |
| :--- | :--- |
| [GUIDE.md](GUIDE.md) → [guide/](guide/README.md) | **Полное руководство** (индекс в `GUIDE.md`, разделы — в `guide/`): принципы, инструменты, матрица проблем и решений, пошаговое внедрение, практические сценарии по масштабу задач, автономная реализация (оркестрация Qwen Code), QA-проверка `/qa-check`, безопасность (SafeSkill, Semgrep, OSV-Scanner, CodeGuard, security-audit) и список источников |
| [template/](template/) | Рабочий каркас проекта: `AGENTS.md`, навыки, схемы OpenSpec, AST-правила, скрипты гейтов, автономный конвейер `.qwen/workflows/openspec-feature.js` и fallback-цикл |
| [sources/](sources/) | Офлайн-копии источников руководства: [веб-страницы](sources/pages/), [статьи arXiv](sources/papers/), [репозитории](sources/repositories.md) |

## Руководство

Начните с [GUIDE.md](GUIDE.md) (индекс) или сразу с разделов в `guide/`:

* [Границы ответственности OpenSpec](guide/README.md#границы-ответственности-openspec)
* [1. Какие инструменты мы применяем и почему](guide/01-instrumenty.md)
* [2. Матрица 21 проблемы и решений](guide/02-matrica-problem.md)
* [3. Пошаговое внедрение в проект](guide/03-vnedrenie.md)
* [4. Практическое использование: реализация фич по масштабу задач](guide/04-praktika.md)
* [5. Автономная реализация фичи: оркестрация Qwen Code](guide/05-orkestraciya.md)
* [6. Список используемых источников](guide/06-istochniki.md)
* [7. `/qa-check`: проверка багов в реальном Chrome и формальная верификация](guide/07-qa-check.md)
* [8. Безопасность: входной контроль навыков, SAST/SCA и глубокий аудит](guide/08-bezopasnost.md)
