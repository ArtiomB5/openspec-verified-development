---
# Норматив файла fork-профиля (нарушение любого пункта — профиль отвергается при
# загрузке, это ошибка, а не молчаливый игнор):
# - имя файла = поле name; каталог только project-level (.qwen/fork-profiles/);
# - файл ≤ 64 KiB; promptHint ≤ 200 символов;
# - без голого `*` в tools: (wildcards допустимы только как `mcp__*` или префиксные
#   MCP-паттерны вроде `mcp__github__read_*`);
# - тело после frontmatter отсутствует; в safe/bare-режиме профиль недоступен.
name: ro-research
tools:
  - read_file
  - grep_search
  - glob
  - lsp
  - run_shell_command   # граница политики: только read-only rg/ast-grep (как у goldfish-reviewer)
  - exec                # Code Mode sandbox для пакетных read-only проверок
promptHint: |
  Read-only; cite paths/symbols. Order: definitions (ast-grep/LSP) → callers (LSP+rg) → importers/subtypes; ≤2 hops, skip vendor. Impact Map: 5 cols per templates/proposal.md.
---
