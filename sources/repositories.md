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

## Примечания

- **81 `code-proof`**: HEAD проверен 2026-12-21 — `a9855841611852b50c570ee90a2f27e60556946c`; `PINS.toml` внутри скилла фиксирует `skill.commit=92ed6607…`, `semantics.source_commit=92176cb6…`, `breeze.leanified_hl_commit=6c0c255f…`, `lean_toolchain=v4.35.0`. Лицензия Apache-2.0 с оговоркой о запрете использования для обучения/оценки моделей. В каркас перенесены только `breeze` и `flight` (без тяжёлого третьего направления); тяжёлые сборки `.lake/` и `lake-packages/` не коммитятся.
- **Playwright CLI**: `@playwright/cli` 0.1.27, репозиторий `microsoft/playwright-cli`, лицензия Apache-2.0; скилл ставится `playwright-cli install --skills=agents` (каталог `.agents/skills/playwright-cli/`).
