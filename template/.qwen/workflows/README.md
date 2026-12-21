# Dynamic Workflows

Каталог project-level workflows Qwen Code (`.qwen/workflows/<name>.js`). Сохранённый workflow вызывается как slash-команда `/<name>`.

## Что здесь

| Файл | Назначение |
| :--- | :--- |
| `openspec-feature.js` | Автономный конвейер (Раздел 5 руководства): review-gate → apply → verify → code review → commit; **останавливается перед архивацией**. Запуск: `/openspec-feature <change-id>` после того, как вы вручную прошли explore/clarify/propose (маршрут 4.2, шаги 1–3). |

## Включение (обязательно прочитайте)

Обе настройки — **user/system scope**; workspace-значения (`.qwen/settings.json` проекта) игнорируются клиентом намеренно, поэтому в каркасе их нет:

```bash
# вариант A — переменные окружения перед запуском qwen
export QWEN_CODE_ENABLE_WORKFLOWS=1   # Workflow tool, панель /workflows, команда /openspec-feature
export QWEN_CODE_ENABLE_LSP=1         # инструмент lsp для субагента goldfish-reviewer (экспериментальный)
```

```jsonc
// вариант B — ~/.qwen/settings.json (нужен перезапуск)
{ "tools": { "workflowsEnabled": true, "lspEnabled": true } }
```

## Устойчивость длинных прогонов

- **Stall-watchdog** — автоперезапуск зависшего субагента до 3 раз.
- **Восстановление** — `resumeFromRunId` продолжает с точки расхождения по JSONL-логам `<projectDir>/workflows/<runId>.json`; история в панели `/workflows` (кооперативные pause/resume).
- **Вложенные вызовы** — `workflow('openspec-feature')` (используется для эпиков, Раздел 5.5).

## Свои workflow

После успешного ручного прогона сценария нажмите **`s`** и сохраните скрипт как project-level команду; сигнатуры API (`agent()`, `pipeline()`, `parallel()`, `meta.phases`) сверяйте с вашей сборкой — детальная документация API публикуется в weekly-updates Qwen Code.
