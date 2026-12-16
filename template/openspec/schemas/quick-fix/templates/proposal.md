parent_epic: null

# Bugfix: <short title>

## Symptom & External Signal
Describe the observed behavior, expected behavior, and exact external signal (test trace, compiler error, or LSP diagnostic).

## Affected Symbol & Root Cause
- Target symbol (via LSP): `<Module.method / functionName>`
- Root cause (Self-Debug): <what the current code does and why the external signal indicates a bug>

## Impact Map (Contract Consumers & Call-Sites)

<!-- Build via exhaustive 3-layer repo traversal:
1) LSP: Find All References, Implementations, Type Hierarchy
2) Transitive data flow: DTO/model fields, mappers, serializers, test fixtures
3) Implicit/string links via batched rg / ast-grep: routes, events, DI tokens, SQL, configs
Every consumer of every changed symbol/contract MUST appear below. -->

| Target Symbol / Contract | Consumer File / Location | Role (`def` / `call-site` / `impl` / `dto` / `schema` / `test` / `config`) | Action (`update` / `migrate` / `unchanged`) | Required Change or Rationale (if `unchanged`) |
| :--- | :--- | :--- | :--- | :--- |
| `<Module.method>` | `src/...` | `def` | `update` | <Exact signature or behavior change> |
| `<Module.method>` | `src/...` | `call-site` | `update` | <How caller adapts> |
| `<Module.method>` | `src/...` | `call-site` | `unchanged` | <Why existing call remains valid> |
