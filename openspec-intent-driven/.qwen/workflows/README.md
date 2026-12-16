# Dynamic Workflows

Каталог для project-level workflows Qwen Code (`.qwen/workflows/<name>.js`).

## Как сохранить

1. Провести типовой сценарий в Qwen Code (например, среднюю фичу по Разделу 4.2 руководства).
2. Сразу после завершения нажать **`s`**, выбрать область видимости project-level и сохранить как `/openspec-feature`.
3. Повторить для багфикса (`quick-fix`) — сохранить как `/openspec-bugfix`.

## Рекомендуемые workflow

| Имя | Цепочка |
| :--- | :--- |
| `openspec-feature` | `/idl-clarify` → `/openspec-propose` → `goldfish-reviewer` → `/openspec-apply-change` → `/openspec-verify-change` → `/idl-fix-findings` → `ocr` |
| `openspec-bugfix` | `quick-fix` change → `fail-to-pass` тест → Self-Debug → фикс → `ocr` → архив |
| `verify-and-fix` | `/openspec-verify-change` → `/idl-fix-findings` → `idl-run-tests-with-trace.mjs`, вызывается вложенно как `workflow('verify-and-fix')` |

## Устойчивость длинных прогонов

- **Agent stall watchdog** — автоперезапуск зависших субагентов до 3 раз.
- **Вложенные вызовы** — `workflow('<name>')`.
- **Восстановление** — `resumeFromRunId` продолжает с точки расхождения по JSONL-логам `<projectDir>/workflows/<runId>.json`; история доступна в панели `/workflows`.
