# Источники руководства (локальные копии)

Офлайн-покрытие 116 из 117 источников из раздела 8 [руководства](../guide/08_istochniki.md): 110 источников имеют файловые копии в `pages/` и `papers/` (в том числе снапшоты ключевых файлов закреплённого коммита источника 77 и Markdown-копия источника 117); источники 14, 15, 16, 17, 21, 22 — закреплённые коммиты git-репозиториев (пины в [repositories.md](repositories.md), локальные клоны в репозиторий не коммитятся); источник 116 (GitHub Next — PDD Kit) — внешний методологический, в стек не входит, офлайн-копии нет.

Дата выгрузки: 2026-12-16 (догрузка источников 44–53 и 54–57 — 2026-12-16; догрузка дополнительных источников 58–69 — 2026-12-20; догрузка источников 70–76 — 2026-12-20; догрузка источников 77–78 и 79–103 — 2026-12-21; догрузка источников 104–115 — 2026-12-21). Сверка venue 2026-12-28: PDF 88 подтверждает публикацию на COLM 2026 (шапка «Published as a conference paper at COLM 2026» → класс A), PDF 100 — ACM FSE 2026 (Article FSE141 → класс A); venue 28 и 89 офлайн-копиями НЕ подтверждены (camera-ready/ICSE-статусы отсутствуют в PDF → класс C). Рецензия гайда 2026-12-24: обновлены копии источников 52 и 110 (+подстраницы `scan-source`, `scan-image`); добавлены снапшоты файлов источника 77 (`preflight.sh`, `memguard.sh`, `prerequisites.json`, `LICENSE`) и источник 117; копия 81 проверена на актуальность без изменений. Рецензия 2026-12-26 (проверки на установленной сборке openspec 2.4.1, Homebrew): `openspec archive --help` печатает блок про maintenance mode и рекомендацию archive skill (код — `dist/cli/index.js:546`, `.addHelpText('after', …)`; тот же смысл — в копиях `dist/core/specs-apply.js:110` / `specs-apply.d.ts:26`); в копии docs/cli [9] (секция `openspec archive`) формулировка присутствует; в копии change-metadata [56] поле `skip_specs` документировано (таблица Fields и отдельная секция) — не описана только автозапись флага при скаффолдинге spec-less change; venue-статусы 89 (ICSE 2027), «oral» у 102 и camera-ready у 28 в офлайн-PDF отсутствуют (у 102 подтверждена только шапка ACL Proceedings EMNLP 2026) — помечено в `guide/08_istochniki.md`; лицензии и структуры реестров правил Semgrep сверены 2026-12-26 через API/деревья репозиториев (`gitlab-org/security-products/sast-rules` — MIT по основе, `rules/lgpl*` — LGPL; `elttam/semgrep-rules` — MIT; `trailofbits/semgrep-rules` — AGPL-3.0; `Decurity/semgrep-smart-contracts` и `semgrep/skills` — NOASSERTION; `RobustaStudio/semsec` — MIT), флаги `--baseline`/`--stale-only` `security-audit` подтверждены в пине `8304034de403082b389a20eeef0e19ad4bc2078c`; догружен `pages/81b_playwright-cli-readme-e21cc1f.md` — README закреплённого коммита `e21cc1f` (источник 81: дефолт `--skills` = `agents`, в `.claude/skills` — `--skills=claude`; комментарий на самой странице-копии 81 устарел — сверено 2026-12-26); `console.warn` при разборе `config.yaml` подтверждён в `dist/core/project-config.js` установленной сборки (TS-исходники `src/core/project-config.ts`, `src/core/config-schema.ts`, `skills/openspec-propose/SKILL.md` офлайн-копиями не покрыты — помечено в главах).

```
sources/
├── repositories.md # 11 git-репозиториев: ссылки на апстримы (локальные копии в репу не коммитятся)
├── papers/         # 49 PDF (46 arXiv + 83 Satisfice + 102 ACL + 103 Zenodo)
└── pages/          # 77 файлов: 76 страниц/снапшотов источников (HTML; 19, 53, 117, текстовые снапшоты 77 и README пина 81b — Markdown/TOML/bash/JSON (`77_code-proof-prerequisites.json`); источник 75 — 4 копии weekly-updates; 82 — 2 копии; 110 — 3 копии; 77 — 8 снапшотов) + 1 устаревшая копия без номера (`osmani-self-improving-agents.outdated.html` — см. «Примечания»)
```

## Репозитории

Ссылки на апстримы, коммиты и команды фиксации (fetch-by-SHA) — в [repositories.md](repositories.md). Локальные git-копии в репозиторий не коммитятся; при необходимости клонируйте по командам из файла.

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
| 58 | *LocAgent: Graph-Guided LLM Agents for Code Localization* (ACL 2025) | `papers/58_locagent_2503.09089.pdf` |
| 59 | *RepoGraph: Enhancing AI Software Engineering with Repository-level Code Graph* (ICLR 2025) | `papers/59_repograph_2410.14684.pdf` |
| 60 | *RefactorBench: Evaluating Stateful Reasoning in Language Agents Through Code* (ICLR 2025) | `papers/60_refactorbench_2503.07832.pdf` |
| 61 | *Do Code LLMs Do Static Analysis?* | `papers/61_do-code-llms-static-analysis_2505.12118.pdf` |
| 62 | *Code Transformation Rule Synthesis using LLMs: Potential and Limits* | `papers/62_rule-synthesis_2609.03592.pdf` |
| 63 | *Beyond Text Editing: Algebraic Manipulation of Source Code* | `papers/63_algebraic-manipulation_2607.18742.pdf` |
| 64 | *Automating Low-Risk Code Review at Meta* (RADAR) | `papers/64_radar-meta-low-risk-review_2605.30208.pdf` |
| 67 | *Rethinking Retrieval for Agentic Search via Direct Corpus Interaction* (DCI) | `papers/67_dci-direct-corpus-interaction_2605.05242.pdf` |
| 68 | *An Empirical Study of Harness Design for Coding Agents* | `papers/68_harness-design-empirical_2609.20804.pdf` |
| 69 | *HarnessTax: How Much Does the Harness Matter for Coding Agents?* | `papers/69_harnesstax_2612.05657.pdf` |
| 78 | *Leanified Hoare Logic* (Meta Superintelligence Labs) | `papers/78_leanified-hoare-logic_2612.19763.pdf` |
| 83 | J. Bach & J. Bach, *Session-Based Test Management* (Satisfice) | `papers/83_bach-sbtm.pdf` |
| 84 | *Web Agents Should Adopt the Compile-and-Execute Paradigm* | `papers/84_compile-and-execute_2605.14290.pdf` |
| 85 | *From Bug Reports to Browser-Executable Procedures: An LLM-Driven Agent for Web GUI Bug Reproduction* (ReBug) | `papers/85_rebug_2608.03598.pdf` |
| 86 | *LLM Agents for Automated Web Vulnerability Reproduction: Are We There Yet?* | `papers/86_web-vulnerability-repro_2510.14700.pdf` |
| 87 | *Patch Validation in Automated Vulnerability Repair* (PVBench) | `papers/87_pvbench_2603.06858.pdf` |
| 88 | *When Correct Patches Become Vulnerable: Red Teaming LLM-Based Program Repair Agents* (SWExploit) | `papers/88_swexploit_2509.25894.pdf` |
| 89 | *When AI Agrees Too Much: Manipulating Automated Code Review via Bias Injection* | `papers/89_confirmation-bias_2603.18740.pdf` |
| 90 | *Independent Patch Verification for Coding Agents with a Bidirectional Reconstruct-and-Verify Framework* (RETRACE) | `papers/90_retrace_2608.08950.pdf` |
| 91 | *AI Agents for Web Testing: A Case Study in the Wild* (WebProber) | `papers/91_webprober_2509.05197.pdf` |
| 92 | *Brief Is Better: Non-Monotonic Chain-of-Thought Budget Effects in Function-Calling Language Agents* | `papers/92_brief-is-better_2604.02155.pdf` |
| 93 | *On the Reliability of Computer Use Agents* | `papers/93_cua-reliability_2604.17849.pdf` |
| 94 | *WebGrader: Training LLMs for Web Development with Self-Evolving Programmatic Grader* | `papers/94_webgrader_2608.06474.pdf` |
| 95 | *Agent+P: Guiding UI Agents via Symbolic Planning* | `papers/95_agent-plus_2510.06042.pdf` |
| 96 | *Chronicle: Cut-Point Replay for Regression Testing of LLM Agents* | `papers/96_chronicle_2609.20625.pdf` |
| 97 | *Knowing When to Stop, Recover, and Search: A Modular Framework for GUI Automation* (VLAA-GUI) | `papers/97_vlaa-gui_2604.21375.pdf` |
| 98 | *More with Less: An Empirical Study of Turn-Control Strategies for Efficient Coding Agents* | `papers/98_more-with-less_2510.16786.pdf` |
| 99 | *Practical Limits of Autonomous Test Repair* | `papers/99_practical-limits_2605.01471.pdf` |
| 100 | *Can Old Tests Do New Tricks for Resolving SWE Issues?* (TestPrune) | `papers/100_testprune_2510.18270.pdf` |
| 101 | *Knowing but Not Showing: LLMs Recognize Ambiguity but Rarely Ask Clarifying Questions* | `papers/101_knowing-but-not-showing_2605.25284.pdf` |
| 102 | *Don't Guess, Ask Wisely: Benchmarking and Training Proactive Elicitation in Open-Domain...* | `papers/102_dont-guess-ask-wisely_2611.01878.pdf` |
| 103 | *Plan Once, Ground Locally: Plan-and-Execute Web Agents Match ReAct Accuracy at One-Sixth of the Token Cost* (Zenodo, опционально) | `papers/103_plan-once-ground-locally.pdf` |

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
| 52 | Qwen Code — Settings (Code Mode: `tools.mode: direct/code_mode/repl`, легаси `codeModeOnly`, `freeform`) — копия обновлена 2026-12-24 | `pages/52_qwen-settings-code-mode.html` |
| 53 | Qwen Code — дизайн-док *Discovering tools inside Code Mode* (Markdown из репозитория `QwenLM/qwen-code`) | `pages/53_qwen-code-mode-tool-catalog.md` |
| 54 | OpenSpec Installation | `pages/54_openspec-installation.html` |
| 55 | OpenSpec Set up your project | `pages/55_openspec-setup.html` |
| 56 | OpenSpec Change metadata (`.openspec.yaml`) | `pages/56_openspec-change-metadata.html` |
| 57 | OpenSpec Schema `spec-driven` | `pages/57_openspec-spec-driven.html` |
| 65 | Anthropic Engineering: Effective harnesses for long-running agents | `pages/65_anthropic-effective-harnesses.html` |
| 66 | Anthropic Engineering: Building effective agents | `pages/66_anthropic-building-effective-agents.html` |
| 70 | Qwen Code — Goals (`/goal`, headless, бюджеты) | `pages/70_qwen-goals.html` |
| 71 | Qwen Code — Hooks (`Stop`/`SubagentStop`, block-cap) | `pages/71_qwen-hooks.html` |
| 72 | Qwen Code — Auto Mode | `pages/72_qwen-auto-mode.html` |
| 73 | Qwen Code — Structured Output (`--json-schema`) | `pages/73_qwen-structured-output.html` |
| 74 | Qwen Code — LSP | `pages/74_qwen-lsp.html` |
| 75 | Qwen Code — Weekly updates по Workflow tool (4 заметки) | `pages/75_qwen-weekly-2026-06-11.html` … `pages/75_qwen-weekly-2026-11-26.html` |
| 76 | Qwen Code — Approval Mode | `pages/76_qwen-approval-mode.html` |
| 77 | code-proof — снапшоты закреплённого коммита `a985584`: SKILL.md, BREEZE.md, FLIGHT.md, PINS.toml, preflight.sh, memguard.sh, prerequisites.json, LICENSE (сверены 2026-12-24) | `pages/77_code-proof-SKILL.md`, `pages/77_code-proof-BREEZE.md`, `pages/77_code-proof-FLIGHT.md`, `pages/77_code-proof-PINS.toml`, `pages/77_code-proof-preflight.sh`, `pages/77_code-proof-memguard.sh`, `pages/77_code-proof-prerequisites.json`, `pages/77_code-proof-LICENSE` |
| 79 | Meta — Code Proof For Everybody | `pages/79_meta-code-proof.html` |
| 80 | Qwen Code — Skills | `pages/80_qwen-skills.html` |
| 81 | Playwright CLI — Coding agents + README закреплённого пина `e21cc1f` (дефолт `--skills` = `agents`, Node ≥ 20; добавлен при рецензии 2026-12-26) | `pages/81_playwright-cli-coding-agents.html`, `pages/81b_playwright-cli-readme-e21cc1f.md` |
| 82 | Playwright CLI — Introduction / Command Reference | `pages/82_playwright-cli-introduction.html`, `pages/82_playwright-cli-configuration.html` |
| 104 | SafeSkill.io — Home | `pages/104_safeskill-home.html` |
| 105 | SafeSkill.io — API Docs | `pages/105_safeskill-api-docs.html` |
| 106 | SafeSkill.io — CLI Docs (`@safeskill/cli`) | `pages/106_safeskill-cli-docs.html` |
| 107 | ThreatBook — SafeSkill | `pages/107_threatbook-safeskill.html` |
| 108 | Semgrep — CLI reference | `pages/108_semgrep-cli-reference.html` |
| 109 | Semgrep Rules License v. 1.0 | `pages/109_semgrep-rules-license.html` |
| 110 | OSV-Scanner — Usage + подстраницы scan-source / scan-image (копии обновлены 2026-12-24) | `pages/110_osv-scanner-usage.html`, `pages/110_osv-scanner-scan-source.html`, `pages/110_osv-scanner-scan-image.html` |
| 111 | OSV-Scanner — Configuration | `pages/111_osv-scanner-configuration.html` |
| 112 | OSV-Scanner — Offline Mode | `pages/112_osv-scanner-offline-mode.html` |
| 113 | OSV-Scanner — Output | `pages/113_osv-scanner-output.html` |
| 114 | Semgrep — Supported languages | `pages/114_semgrep-supported-languages.html` |
| 115 | OSV.dev | `pages/115_osv-dev.html` |
| 117 | OpenSpec — Agent Contract (Markdown из репозитория, страница не опубликована на openspec.dev) | `pages/117_openspec-agent-contract.md` |

## Примечания

- **Источник 19** отдаёт `403` при прямом обращении (Cisco Community блокирует не-браузерные клиенты), поэтому сохранён в Markdown через reader-прокси; остальные страницы — прямые HTML-копии.
- Копия Addy Osmani *Self-Improving Coding Agents* (ранее нумеровалась как 42) исключена из списка источников руководства и оставлена в `pages/osmani-self-improving-agents.outdated.html` без номера; нумерация `pages/` приведена к разделу 8 README.md (42 — Command Workflows, 43 — Headless Mode).
- **Источник 38** сохранён дважды: PDF (основной) и HTML-версия arXiv.
- **Источник 83** скачан через страницу Satisfice (`https://www.satisfice.com/download/session-based-test-management`, прямой `articles/sbtm.pdf` отдаёт 404); **102** — PDF ACL Anthology (`2026.emnlp-main.1370.pdf`); **103** — PDF Zenodo (DOI `10.5281/zenodo.22904595`, опциональный источник, не входит в 24 обязательных).
- **Источник 82** сохранён двумя копиями: introduction и configuration/command reference.
- **Источники 104–107** — страницы SafeSkill.io и ThreatBook; заявления о возможностях, времени проверки (<30 секунд), метриках и кампании «ClawHavoc» являются вендорскими и помечены в `guide/04_bezopasnost.md` как Инж. (заявлено вендором). Платформа проприетарная/облачная; `@safeskill/cli` — MIT (проверено по npm `0.3.2`).
- **Источники 108–109, 114** — документация Semgrep CLI, лицензия правил и список поддерживаемых языков (35+); CLI — LGPL-2.1-only (проверено по `LICENSE` репозитория `semgrep/semgrep`), правила из реестра — Semgrep Rules License v1.0 (не OSI).
- **Источники 110–113, 115** — документация OSV-Scanner V2 и OSV.dev; CLI — Apache-2.0 (проверено по `LICENSE` репозитория `google/osv-scanner`). Офлайн-база и коды возврата проверены в spike 2026-12-21 (результаты — в guide 7.4).
- **Источник 89** — arXiv v5 (PDF `89_confirmation-bias_2603.18740.pdf`, DOI/страница v5); **78** — arXiv `2612.19763v1`.
- Дубли из исходного списка не заводились: OpenSpec Lifecycle Actions = `[6]`, OpenSpec `config.yaml` = `[5]`, TDD-Bench Verified = `[30]`; Playwright CLI заменяет Playwright MCP (соответствующая строка BACKLOG удалена).
- Регламент обновления: раз в квартал или при новой версии — повторная загрузка теми же именами, сверка версии/коммита, дословная перепроверка цифр и обновление даты выгрузки здесь.
- Страницы сохранены «как есть», с абсолютными ссылками на оригиналы внутри HTML. Для чтения офлайн откройте файл в браузере.
- Обновление копий: репозитории — повторный fetch-by-SHA по командам из [repositories.md](repositories.md) (обычный `git -C <клон> pull` закреплённый detached-пин не восстанавливает: он двигает ветку, а не пин; обновление — осознанная смена SHA в таблице с перепроверкой навыка по протоколу допуска); локальные клоны в репозиторий руководства не коммитятся. Страницы и PDF — повторная загрузка по URL из таблиц.

## Регламент пополнения (репозиторий руководства, не целевой проект)

Этот регламент — обслуживание самого руководства: во внедряемых проектах каталог `sources/` не создаётся, их происхождение и пины внешних навыков фиксирует `docs/third-party-skills.md` (Шаг 5 руководства). При добавлении нового раздела гайда (как Разделы 3–7):

1. Скачайте новые PDF в `sources/papers/` и веб-страницы в `sources/pages/` (имена — `<номер>_<слаг>.<ext>`; у источника 75 — 4 копии weekly, у 82 — две, у 110 — три; см. таблицы выше).
2. Добавьте строки в таблицы `sources/README.md` и `sources/repositories.md` (для скиллов — репозиторий, зафиксированный коммит), обновите дату догрузки и счётчики.
3. Внесите источники в `guide/08_istochniki.md` с уникальными якорями `<a id="src-N"></a>` и классом (`A`/`B`/`C`/`Инж.`); существующую нумерацию не сдвигайте.
4. Проверьте целостность:

```bash
shopt -s nullglob
for f in sources/papers/*.pdf; do file "$f" | grep -q PDF || echo "BAD $f"; done
grep -oE 'src-[0-9]+' guide/08_istochniki.md | sort | uniq -d   # пусто = якоря уникальны
```

Регламент обновления — квартальный (см. «Примечания»): повторная загрузка теми же именами → сверка версии/коммита → дословная перепроверка цифр → обновление `sources/README.md` и `guide/08_istochniki.md`. Если цифра не подтвердилась, правим утверждение в тексте руководства (например, `guide/03_qa_check.md`), а не источник.
