# Dynamic Workflows

Каталог project-level workflows Qwen Code (`.qwen/workflows/<name>.js`). Сохранённый workflow
вызывается как slash-команда `/<name>`.

| Файл | Назначение |
| :--- | :--- |
| `openspec-feature.js` | Автономный конвейер (этот раздел): review-gate → apply → verify → code review → commit; **останавливается перед архивацией**. Запуск: `/openspec-feature <change-id>` после ручных explore/clarify/propose (маршрут 6.2, шаги 1–3). |

## Включение (обязательно прочитайте)

Обе настройки — **scope user/system/system-defaults**; workspace-значения (`.qwen/settings.json` проекта)
игнорируются клиентом намеренно:

```bash
export QWEN_CODE_ENABLE_WORKFLOWS=1   # Workflow tool, панель /workflows, /openspec-feature
export QWEN_CODE_ENABLE_LSP=1         # инструмент lsp для субагента goldfish-reviewer
```

```jsonc
// вариант B — ~/.qwen/settings.json (нужен перезапуск)
{ "tools": { "workflowsEnabled": true, "lspEnabled": true } }
```

## Устойчивость длинных прогонов

- **Stall-watchdog** — автоперезапуск зависшего субагента до 3 раз.
- **Восстановление** — `resumeFromRunId` продолжает с точки расхождения по JSONL-логам
  `<projectDir>/workflows/<runId>.json`; история в панели `/workflows`.
- **Вложенные вызовы** — `workflow('openspec-feature')` (используется для эпиков, §7.5).

## Свои workflow

Нажмите **`s`** в detail-view завершённого прогона — сохранит скрипт
как project-level команду; в репозиторий вендорите скрипты успешных прогонов;
сигнатуры API (`agent()`, `pipeline()`, `parallel()`, `meta.phases`) сверяйте с вашей сборкой.
