# Spec: <capability>

Every requirement MUST carry a unique `REQ-<номер>` identifier (for example `REQ-001`). Use the delta format
(`## ADDED Requirements`, `### Requirement:`, `#### Scenario:`) so `openspec archive`
can merge the file into `openspec/specs/<capability>/spec.md`.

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
