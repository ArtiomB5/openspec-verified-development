# Полное руководство — в `guide/` родительского репозитория

Этот файл раньше содержал полную копию руководства (устаревшая однофайловая версия).
Единственный актуальный источник теперь — декомпозированное руководство в каталоге `guide/` корня репозитория `openspec-verified-development`:

| Раздел | Файл |
| :--- | :--- |
| Содержание, принципы, границы ответственности | [`guide/README.md`](../../guide/README.md) |
| 1. Инструменты и почему они | [`guide/01-instrumenty.md`](../../guide/01-instrumenty.md) |
| 2. Матрица 18 проблем и решений | [`guide/02-matrica-problem.md`](../../guide/02-matrica-problem.md) |
| 3. Пошаговое внедрение (Шаги 1–9: скрипты, схемы, навыки, гейты) | [`guide/03-vnedrenie.md`](../../guide/03-vnedrenie.md) |
| 4. Практика: фичи и багфиксы по масштабу (4.1–4.3) | [`guide/04-praktika.md`](../../guide/04-praktika.md) |
| 5. Автономная реализация фичи: оркестрация Qwen Code (конвейер `/openspec-feature`, Code Mode) | [`guide/05-orkestraciya.md`](../../guide/05-orkestraciya.md) |
| 6. Источники | [`guide/06-istochniki.md`](../../guide/06-istochniki.md) |
| 7. `/qa-check`: браузер-first QA и формальная верификация (`lean`: `breeze`/`flight`) | [`guide/07-qa-check.md`](../../guide/07-qa-check.md) |

**Важно:** файлы этого каркаса (`scripts/ovd/`, `.agents/skills/ovd-*`, `openspec/schemas/`, `.qwen/`, `AGENTS.md`, `.gitignore`, `openspec/project-checks.env.example`) синхронизированы с код-блоками `guide/03-vnedrenie.md` и `guide/05-orkestraciya.md`. При правке любого из них обновляйте оба места (гайд — источник правды).

Если каркас скопирован в другой проект без родительского репозитория, возьмите актуальную версию руководства из его источника распространения; локальная копия намеренно не дублируется, чтобы избежать рассинхрона.
