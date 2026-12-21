---
name: ro-research
tools:
  - read_file
  - grep_search
  - glob
  - lsp
promptHint: |
  Read-only; cite paths/symbols. Order: definitions (ast-grep/LSP) → callers (LSP+rg) → importers/subtypes; ≤2 hops, skip vendor. Impact Map rows: Symbol | File | Role | Action | Rationale.
---
