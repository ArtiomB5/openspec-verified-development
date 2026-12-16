parent_epic: null

# Change: <short title>

## Why

<Problem statement, user impact, and the intent this change must preserve.>

## What Changes

- <Behavioral change 1>
- <Behavioral change 2>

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

## Out of Scope

- <Explicit non-goals not connected to changed contracts>

## Test Integrity

<Any intentional change to existing behavior. If assertions change, justify it here.>

## Impact

- Specs: `specs/<capability>/spec.md`
- Code: `<paths>`
- Risks: <migrations, rollout, rollback>
