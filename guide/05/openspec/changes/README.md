# openspec/changes

Активные изменения. Каждый change — отдельный каталог:

    openspec/changes/<change-id>/
    ├── .openspec.yaml      # schema: intent-driven (+ skip_specs: true для changes без дельт)
    ├── proposal.md         # parent_epic: <id|null>
    ├── specs/              # REQ-XXX + delta Scenarios
    ├── review.xml          # только для intent-driven
    └── tasks.md            # + Coverage Map для средних и крупных задач

Change создаёт агент по чату: `/openspec-propose <id>`; навыки внутри вызывают
`openspec new change <id> [--schema …]` — в терминале это выполнять не нужно.
Единственная схема гайда — `intent-driven` (для docs/tooling change без дельт — поле `skip_specs: true`).
