# openspec/changes

Активные изменения. Каждый change — отдельный каталог:

```
openspec/changes/<change-id>/
├── .openspec.yaml      # schema: intent-driven | quick-fix
├── proposal.md         # parent_epic: <id|null>
├── specs/              # REQ-XXX + delta Scenarios
├── review.xml          # только для intent-driven
└── tasks.md            # + Coverage Map для средних и крупных задач
```

Примеры создания:

```bash
openspec new change add-oauth2
openspec new change fix-token-bug --schema quick-fix
```
