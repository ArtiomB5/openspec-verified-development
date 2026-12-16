# Источники руководства (локальные копии)

Офлайн-копии всех 57 источников из раздела 6 [руководства](../GUIDE.md#6-список-используемых-источников).

Дата выгрузки: 2026-12-16 (догрузка источников 44–53 и 54–57 — 2026-12-16).

```
sources/
├── repositories.md # 6 git-репозиториев: ссылки на апстримы (локальные копии в репу не коммитятся)
├── papers/         # 17 PDF arXiv
└── pages/          # 35 веб-страниц (HTML; 19 и 53 — Markdown) + 1 устаревшая копия без номера
```

## Репозитории

Ссылки на апстримы, коммиты и команды shallow-клона — в [repositories.md](repositories.md). Локальные git-копии в репозиторий не коммитятся; при необходимости клонируйте по командам из файла.

## Статьи (arXiv)

| № | Источник | Файл |
| :--- | :--- | :--- |
| 24 | *Teaching LLMs to Self-Debug* | `papers/24_self-debug_2304.05128.pdf` |
| 25 | *LLMs Cannot Self-Correct Reasoning Yet* | `papers/25_llms-cannot-self-correct_2310.01798.pdf` |
| 26 | *When Can LLMs Actually Correct Their Own Mistakes?* | `papers/26_when-can-llms-correct_2406.01297.pdf` |
| 27 | *Let Me Speak Freely?* | `papers/27_let-me-speak-freely_2408.02442.pdf` |
| 28 | *Ask or Assume?* | `papers/28_ask-or-assume_2603.26233.pdf` |
| 29 | *Spec-Driven Development as Prescribed and as Practiced* | `papers/29_sdd-as-prescribed_2608.25202.pdf` |
| 30 | *TDD-Bench Verified* | `papers/30_tdd-bench-verified_2412.02883.pdf` |
| 31 | *Configuration Smells in AGENTS.md Files* | `papers/31_configuration-smells_2606.15828.pdf` |
| 32 | *Context Rot in AI-Assisted Software Development* | `papers/32_context-rot-ai-assisted_2606.09090.pdf` |
| 34 | *TDAD: Test-Driven Agentic Development* | `papers/34_tdad_2603.17973.pdf` |
| 35 | *A Gated Spec-Driven Workflow* | `papers/35_gated-sdd-workflow_2611.05094.pdf` |
| 36 | *Lessons Outlive Their Failures* | `papers/36_lessons-outlive-failures_2610.32578.pdf` |
| 37 | *AfterVibe* | `papers/37_aftervibe_2607.09900.pdf` |
| 38 | *Structured Feedback Improves Repair* | `papers/38_structured-feedback-improves-repair_2607.14167.pdf` + `pages/38_structured-feedback-improves-repair-html.html` |
| 39 | *TrajAudit* | `papers/39_trajaudit_2605.26563.pdf` |
| 50 | *I-PTC: Interactive Programmatic Tool Calling for Stateful Tool-Augmented Agents* | `papers/50_iptc_2611.01446.pdf` |
| 51 | *Executable Code Actions Elicit Better LLM Agents* (CodeAct, ICML 2024) | `papers/51_codeact_2402.01030.pdf` |

## Веб-страницы

| № | Источник | Файл |
| :--- | :--- | :--- |
| 1 | OpenSpec Quickstart | `pages/01_openspec-quickstart.html` |
| 2 | OpenSpec Skills | `pages/02_openspec-skills.html` |
| 3 | OpenSpec Supported Tools | `pages/03_openspec-supported-tools.html` |
| 4 | OpenSpec Customize | `pages/04_openspec-customize.html` |
| 5 | OpenSpec `config.yaml` | `pages/05_openspec-config-yaml.html` |
| 6 | OpenSpec Lifecycle Actions | `pages/06_openspec-lifecycle-actions.html` |
| 7 | OpenSpec `schema.yaml` | `pages/07_openspec-schema-yaml.html` |
| 8 | OpenSpec Profiles | `pages/08_openspec-profiles.html` |
| 9 | OpenSpec CLI | `pages/09_openspec-cli.html` |
| 10 | OpenSpec Changelog (v2.4.1) | `pages/10_openspec-changelog.html` |
| 11 | Qwen Code Subagents | `pages/11_qwen-subagents.html` |
| 12 | Qwen Code Multi-Agent Coordination | `pages/12_qwen-multi-agent-coordination.html` |
| 13 | Qwen Code Agent Board | `pages/13_qwen-agent-board.html` |
| 18 | Project CodeGuard: Getting Started | `pages/18_project-codeguard-getting-started.html` |
| 19 | Cisco: Can Security Rules Make AI Generated Code Safer? | `pages/19_cisco-can-security-rules-make-ai-code-safer.md` |
| 20 | Cisco DevNet: CodeGuard Flywheel | `pages/20_cisco-codeguard-flywheel-part-3.html` |
| 23 | Cloudflare: open-sourcing security-audit skill | `pages/23_cloudflare-security-audit-skill-blog.html` |
| 33 | Chroma: Context Rot report | `pages/33_chroma-context-rot-report.html` |
| 38 | *Structured Feedback Improves Repair* (HTML-версия) | `pages/38_structured-feedback-improves-repair-html.html` |
| 40 | Google Research: Elephants, Goldfish… | `pages/40_google-pubs-elephants-goldfish.html` |
| 41 | Anchoring specs to code with ast-grep | `pages/41_coles-anchoring-specs-ast-grep.html` |
| 42 | Qwen Code — Command (Dynamic) Workflows (сохранённые workflow-скрипты) | `pages/42_qwen-common-workflow.html` |
| 43 | Qwen Code — Headless Mode | `pages/43_qwen-headless.html` |
| 44 | Anthropic Engineering: Code execution with MCP | `pages/44_anthropic-code-execution-mcp.html` |
| 45 | Anthropic: Introducing advanced tool use on the Claude Developer Platform | `pages/45_anthropic-advanced-tool-use.html` |
| 46 | Claude Platform Docs: Programmatic tool calling | `pages/46_claude-docs-programmatic-tool-calling.html` |
| 47 | Cloudflare Blog: Code Mode — the better way to use MCP | `pages/47_cloudflare-code-mode.html` |
| 48 | Cloudflare Blog: Code Mode — an entire API in 1,000 tokens | `pages/48_cloudflare-code-mode-1000-tokens.html` |
| 49 | Amazon Science: Deploying PTC with pre-execution validation | `pages/49_amazon-science-ptc-pre-execution-validation.html` |
| 52 | Qwen Code — Settings (`tools.codeModeOnly`, `tools.mode: "repl"`) | `pages/52_qwen-settings-code-mode.html` |
| 53 | Qwen Code — дизайн-док *Discovering tools inside Code Mode* (Markdown из репозитория `QwenLM/qwen-code`) | `pages/53_qwen-code-mode-tool-catalog.md` |
| 54 | OpenSpec Installation | `pages/54_openspec-installation.html` |
| 55 | OpenSpec Set up your project | `pages/55_openspec-setup.html` |
| 56 | OpenSpec Change metadata (`.openspec.yaml`) | `pages/56_openspec-change-metadata.html` |
| 57 | OpenSpec Schema `spec-driven` | `pages/57_openspec-spec-driven.html` |

## Примечания

- **Источник 19** отдаёт `403` при прямом обращении (Cisco Community блокирует не-браузерные клиенты), поэтому сохранён в Markdown через reader-прокси; остальные страницы — прямые HTML-копии.
- Копия Addy Osmani *Self-Improving Coding Agents* (ранее нумеровалась как 42) исключена из списка источников руководства и оставлена в `pages/osmani-self-improving-agents.outdated.html` без номера; нумерация `pages/` приведена к разделу 6 README.md (42 — Command Workflows, 43 — Headless Mode).
- **Источник 38** сохранён дважды: PDF (основной) и HTML-версия arXiv.
- Страницы сохранены «как есть», с абсолютными ссылками на оригиналы внутри HTML. Для чтения офлайн откройте файл в браузере.
- Обновление копий: репозитории — повторный shallow-клон по командам из [repositories.md](repositories.md) (или `git -C sources/repositories/<dir> pull` для уже склонированных), страницы и PDF — повторная загрузка по URL из таблиц.
