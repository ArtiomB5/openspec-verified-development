# Внешние навыки: происхождение и версии

Содержимое каталогов `.agents/skills/codeguard/`, `.agents/skills/security-audit/`,
`.agents/skills/open-code-review-delegate/`, `.agents/skills/code-proof/` и
`.agents/skills/playwright-cli/` скачано из апстримов и **не редактировалось**. Обновление — повторная загрузка по закреплённому
коммиту из таблицы, а не ручная правка файлов навыка.

| Навык | Источник | Закреплённый коммит | Лицензия | Дата допуска |
| :--- | :--- | :--- | :--- | :--- |
| `codeguard` | cosai-oasis/project-codeguard → `skills/codeguard/` | `219ab59b2eccf99f2763780dbbef90dceab097c6` | CC-BY-4.0 (`LICENSE.md` скопирован в `.agents/skills/codeguard/`) | <дата> |
| `security-audit` | cloudflare/security-audit-skill → `skills/security-audit/` | `8304034de403082b389a20eeef0e19ad4bc2078c` | MIT (сверен по пину 2026-12-26; `LICENSE` скопирован в `.agents/skills/security-audit/`) | <дата> |
| `open-code-review-delegate` | alibaba/open-code-review → `skills/open-code-review-delegate/` | `9cb5ae13aa2a842e0f03e5638e5ac2f00df56931` | Apache-2.0 (сверен по пину 2026-12-26; `LICENSE` скопирован в `.agents/skills/open-code-review-delegate/`) | <дата> |
| `code-proof` | facebookresearch/code-proof → `skills/code-proof/` (lane `breeze`/`flight`; `cert` не задействуется) | `a9855841611852b50c570ee90a2f27e60556946c` | Apache-2.0 с запретом обучения/оценки ML-моделей (уведомление в шапке `LICENSE`; копия в `.agents/skills/code-proof/`); внутри `proofcert/` — LGPL-2.1+ на переводы CompCert | <дата> |
| `playwright-cli` | microsoft/playwright-cli (`@playwright/cli` 0.1.27, `install --skills=agents`) | `e21cc1fbaaff0f57dedc4e1a07f174978f729403` | Apache-2.0 (сверено по пину e21cc1f, 2026-12-26; `LICENSE` пакета скопирован в `.agents/skills/playwright-cli/`) | <дата> |

Машинночитаемые закрепления `code-proof` (их читает `scripts/ovd/hooks/ovd-check-proofs.mjs`
при проверке слепков `openspec/proofs/`):

    lean-toolchain = <PINS.toml: [semantics].lean_toolchain, напр. leanprover/lean4:v4.35.0; в директивах INPUT.md — та же строка>
    semantics = <PINS.toml: [semantics].source_commit>
    breeze-lean = <PINS.toml: [breeze].leanified_hl_commit>

Значения берутся из `skills/code-proof/PINS.toml` и `skills/code-proof/breeze/lean/SOURCE`
закреплённого коммита. Незаполненный плейсхолдер `<…>` засчитывается как непройденный: однословный `<…>` ветка `filled()` считает незаполненным, значение с пробелом вообще не матчится регуляркой реестра — ключ считается отсутствующим (`WARN registry key(s) missing…`, drift-проверка пропускается явно, а не молча). Пишите значения одним токеном без пробелов. Теорема
действует только для закреплённой ревизии семантики/снапшота, поэтому расхождение
считается устареванием доказательства, а не мелочью ведения реестра. Обновление навыка —
это новая загрузка по новому коммиту **и** синхронный перенос этих трёх строк.

Навыки `openspec-*` — не сторонняя загрузка, а детерминированный вывод `openspec` CLI
(обновление только `openspec update`). Полные URL и команды загрузки — в
`sources/repositories.md` (руководство), команды установки — Шаг 5 `guide/05a_vnedrenie_greenfield.md`.
