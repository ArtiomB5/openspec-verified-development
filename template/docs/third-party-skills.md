# Внешние навыки: происхождение и версии

Содержимое каталогов `.agents/skills/codeguard/`, `.agents/skills/security-audit/` и `.agents/skills/open-code-review-delegate/` скачано из апстримов и **не редактировалось**. При необходимости обновления — повторная загрузка из источника, а не ручная правка. `code-proof` перенесён в варианте только с lane `breeze`/`flight` (третий lane и его тяжёлые каталоги исключены); `playwright-cli` установлен официальным установщиком.

| Навык | Источник | Коммит | Файлов |
| :--- | :--- | :--- | :--- |
| `codeguard` | [cosai-oasis/project-codeguard](https://github.com/cosai-oasis/project-codeguard) → `skills/codeguard/` | `219ab59` | 24 |
| `security-audit` | [cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill) → `skills/security-audit/` | `8304034` | 81 |
| `open-code-review-delegate` | [alibaba/open-code-review](https://github.com/alibaba/open-code-review) → `skills/open-code-review-delegate/` | `9cb5ae1` | 1 |
| `code-proof` | [facebookresearch/code-proof](https://github.com/facebookresearch/code-proof) → `skills/code-proof/` (только `breeze`/`flight`) | `a985584` | 2415 |
| `playwright-cli` | [microsoft/playwright-cli](https://github.com/microsoft/playwright-cli) → `@playwright/cli` `0.1.27`, `install --skills=agents` | `e21cc1f` | 11 |

Навыки `openspec-*` (9 каталогов в `.agents/skills/`) — **не сторонняя загрузка, а детерминированный вывод `openspec` CLI v2.4.1** (эталон — [Fission-AI/OpenSpec](https://github.com/Fission-AI/OpenSpec) `skills/`, README апстрима требует не править их руками). Обновление — только `openspec update`; набор профилей (`custom` с `verify`, `bulk-archive`) фиксирован в `openspec config list`, при сбросе в `core` следующий `openspec update` удалит optional-навыки. Симлинки `.qwen/skills/` и `.claude/skills/` создаёт тот же `openspec update`.

Дата выгрузки: 2026-12-16 (догрузка `code-proof` и `playwright-cli` — 2026-12-21).

Команды повторной установки:

```bash
# CodeGuard (только превентивные правила)
git clone --depth 1 https://github.com/cosai-oasis/project-codeguard.git /tmp/project-codeguard
rm -rf .agents/skills/codeguard
cp -r /tmp/project-codeguard/skills/codeguard .agents/skills/codeguard

# Cloudflare security-audit
git clone --depth 1 https://github.com/cloudflare/security-audit-skill.git /tmp/security-audit-skill
rm -rf .agents/skills/security-audit
cp -rL /tmp/security-audit-skill/skills/security-audit .agents/skills/security-audit

# Open CodeReview — делегированный режим (скилл из репозитория ocr)
git clone --depth 1 https://github.com/alibaba/open-code-review.git /tmp/open-code-review
rm -rf .agents/skills/open-code-review-delegate
cp -r /tmp/open-code-review/skills/open-code-review-delegate .agents/skills/open-code-review-delegate

# Playwright CLI skill (в .agents/skills, не в дефолтный .claude/skills)
playwright-cli install --skills=agents

# code-proof (фиксированный коммит; в каркас переносятся только breeze/flight)
git clone --depth 1 https://github.com/facebookresearch/code-proof.git /tmp/code-proof
git -C /tmp/code-proof checkout a9855841611852b50c570ee90a2f27e60556946c
rm -rf .agents/skills/code-proof
cp -r /tmp/code-proof/skills/code-proof .agents/skills/code-proof

rm -rf /tmp/project-codeguard /tmp/security-audit-skill /tmp/open-code-review /tmp/code-proof
openspec update
```

Лицензии навыков — по лицензиям апстримов (`LICENSE` в каждом репозитории). Для `code-proof` — Apache-2.0 с оговоркой о запрете использования для обучения/оценки ML-моделей; для `playwright-cli` — Apache-2.0.

## Офлайн-копии источников

Полные копии всех 103 источников руководства (репозитории, PDF arXiv, веб-страницы) лежат в рабочей копии руководства — в каталоге `sources/` на уровень выше корня каркаса (вне git-репозитория `template/`). От корня каркаса это `../sources/`, индекс — `../sources/README.md`.
