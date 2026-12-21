# Репозитории-источники

| № | Источник | Коммит | Shallow-клон |
| :--- | :--- | :--- | :--- |
| 14 | [vakovalskii/qwen-native-agents](https://github.com/vakovalskii/qwen-native-agents) | `dccd1b0` | `git clone --depth 1 https://github.com/vakovalskii/qwen-native-agents.git` |
| 15 | [BurntSushi/ripgrep](https://github.com/BurntSushi/ripgrep) | `3e85c6c` | `git clone --depth 1 https://github.com/BurntSushi/ripgrep.git` |
| 16 | [ast-grep/ast-grep](https://github.com/ast-grep/ast-grep) | `b74fe44` | `git clone --depth 1 https://github.com/ast-grep/ast-grep.git` |
| 17 | [cosai-oasis/project-codeguard](https://github.com/cosai-oasis/project-codeguard) | `219ab59` | `git clone --depth 1 https://github.com/cosai-oasis/project-codeguard.git` |
| 21 | [alibaba/open-code-review](https://github.com/alibaba/open-code-review) | `9cb5ae1` | `git clone --depth 1 https://github.com/alibaba/open-code-review.git` |
| 22 | [cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill) | `8304034` | `git clone --depth 1 https://github.com/cloudflare/security-audit-skill.git` |
| 81 | [facebookresearch/code-proof](https://github.com/facebookresearch/code-proof) | `a985584` | `git clone --depth 1 https://github.com/facebookresearch/code-proof.git` |
| — | [microsoft/playwright-cli](https://github.com/microsoft/playwright-cli) (исходники `@playwright/cli` 0.1.27) | `e21cc1f` | `git clone --depth 1 https://github.com/microsoft/playwright-cli.git` |
| — | [semgrep/semgrep](https://github.com/semgrep/semgrep) (CLI `1.190.0`, LGPL-2.1-only) | `1ddf676` | `git clone --depth 1 https://github.com/semgrep/semgrep.git` |
| — | [google/osv-scanner](https://github.com/google/osv-scanner) (CLI `2.8.0`, Apache-2.0) | `891965e` | `git clone --depth 1 https://github.com/google/osv-scanner.git` |
| — | [safeskill/safeskill-cli](https://github.com/safeskill/safeskill-cli) (`@safeskill/cli` `0.3.2`, MIT) | `5c19f0f` | `git clone --depth 1 https://github.com/safeskill/safeskill-cli.git` |

## Примечания

- **81 `code-proof`**: HEAD проверен 2026-12-21 — `a9855841611852b50c570ee90a2f27e60556946c`; `PINS.toml` внутри скилла фиксирует `skill.commit=92ed6607…`, `semantics.source_commit=92176cb6…`, `breeze.leanified_hl_commit=6c0c255f…`, `lean_toolchain=v4.35.0`. Лицензия Apache-2.0 с оговоркой о запрете использования для обучения/оценки моделей. В каркас перенесены только `breeze` и `flight` (без тяжёлого третьего направления); тяжёлые сборки `.lake/` и `lake-packages/` не коммитятся.
- **Playwright CLI**: `@playwright/cli` 0.1.27, репозиторий `microsoft/playwright-cli`, лицензия Apache-2.0; скилл ставится `playwright-cli install --skills=agents` (каталог `.agents/skills/playwright-cli/`).
- **Semgrep**: HEAD проверен 2026-12-21 — `1ddf67633d7d8330ca701918e1904a750772017c`; Homebrew `semgrep 1.190.0`, лицензия CLI LGPL-2.1-only. Правила из `semgrep-rules` — под Semgrep Rules License v1.0 (не OSI, распространение запрещено) → в `template/` не вендорятся, используются собственные YAML-правила (см. `guide/08-bezopasnost.md`).
- **OSV-Scanner**: HEAD проверен 2026-12-21 — `891965e6e24434c9f9aa27149e2bd68c7620ecda`; Homebrew `osv-scanner 2.8.0` (`osv-scalibr 0.5.4`), лицензия Apache-2.0. Офлайн-база npm на дату спайка — 225 МБ, скачивание ~2 мин.
- **`@safeskill/cli`**: версия `0.3.2` (npm, `time.modified` 2026-07-06), лицензия MIT, HEAD `5c19f0f1965cafeeadd31528a0a579739bad5be2`; платформа SafeSkill.io при этом проприетарная и облачная — CLI вне `template/`, только для публичных/некорпоративных навыков.
