# Внешние навыки: происхождение и версии

Содержимое каталогов `.agents/skills/codeguard/`, `.agents/skills/security-audit/` и `.agents/skills/open-code-review-delegate/` скачано из апстримов и **не редактировалось**. При необходимости обновления — повторная загрузка из источника, а не ручная правка.

Дата выгрузки: 2026-12-16.

| Навык | Источник | Коммит | Файлов |
| :--- | :--- | :--- | :--- |
| `codeguard` | [cosai-oasis/project-codeguard](https://github.com/cosai-oasis/project-codeguard) → `skills/codeguard/` | `219ab59` | 24 |
| `security-audit` | [cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill) → `skills/security-audit/` | `8304034` | 81 |
| `open-code-review-delegate` | [alibaba/open-code-review](https://github.com/alibaba/open-code-review) → `skills/open-code-review-delegate/` | `9cb5ae1` | 1 |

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

rm -rf /tmp/project-codeguard /tmp/security-audit-skill /tmp/open-code-review
openspec update
```

Лицензии навыков — по лицензиям апстримов (`LICENSE` в каждом репозитории).

## Офлайн-копии источников

Полные копии всех 43 источников руководства (репозитории, PDF arXiv, веб-страницы) лежат в рабочей копии руководства — в каталоге `sources/` на уровень выше корня каркаса (вне git-репозитория `openspec-intent-driven/`). От корня каркаса это `../sources/`, индекс — `../sources/README.md`.
