# Spec: <capability>

<!--
Every requirement MUST carry a unique `REQ-` identifier matching the gate grammar
`REQ-[A-Z0-9]+(-[A-Z0-9]+)*` (default convention for new projects — zero-padded numbers
`REQ-001`; letter IDs like `REQ-AUTH-1` are legacy-legal and accepted by the gates) and be declared as a
heading: three hashes, then "Requirement:", then the ID and a short title. Use the delta
sections (`## ADDED Requirements`, `## MODIFIED Requirements`, `## REMOVED Requirements`,
`## RENAMED Requirements`) with `### Requirement:` and `#### Scenario:` headings so
`openspec archive` can merge the file into `openspec/specs/<capability>/spec.md`.
Replace the example requirements below with real ones and delete unused sections.
Do not put REQ-IDs in prose: `ovd-validate-review.mjs` reads them from headings only, and a heading
declares exactly one requirement — the REQ-ID must come immediately after `### Requirement:`
(a second ID in the same heading, e.g. `REQ-002 Supersedes REQ-001`, is a mention, not a requirement).
-->

## ADDED Requirements

### Requirement: REQ-001 <short title>
The system SHALL <verifiable behavior>.

#### Scenario: <scenario name>
- **WHEN** <trigger or input>
- **THEN** <observable outcome>

### Requirement: REQ-002 <short title>
The system SHALL <verifiable behavior>.

#### Scenario: <scenario name>
- **WHEN** <trigger or input>
- **THEN** <observable outcome>

## MODIFIED Requirements

<!--
Delete this section if unused. When a requirement changes, add here a real
heading: three hashes, then "Requirement: REQ-00N <short title>", then the
full updated requirement text with its scenarios.
Do NOT leave commented-out headings as examples: openspec validate parses
headings even inside HTML comments.
-->

## REMOVED Requirements

<!--
Delete this section if unused. When a requirement is removed, add here a real
heading: three hashes, then "Requirement: REQ-00N <short title>", then a
"Reason: <why it is removed>" line.
-->
