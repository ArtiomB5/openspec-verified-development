# Design

<!-- Conditional artifact: create only for cross-cutting changes, new dependencies or
data-model changes, security/performance/migration complexity, or unresolved technical
ambiguity. Otherwise skip this file and say so. -->

## Context

<!-- Current state and constraints that shape the approach. See proposal.md for motivation - don't restate it -->

## Goals / Non-Goals

**Goals:**
<!-- What this design aims to achieve -->

**Non-Goals:**
<!-- What is explicitly out of scope -->

## Decisions

<!-- Key design decisions with rationale and alternatives considered (why X over Y).
For decisions touching trust boundaries (auth, crypto, SQL/DB, input, files, API, IaC),
cite the matching rule from .agents/skills/codeguard/. -->

## Risks / Trade-offs

<!-- Known risks and trade-offs. Format: [Risk] -> Mitigation -->

## Migration Plan

<!-- Steps to deploy, rollback strategy (if applicable) -->

## Proof Strategy *(required only when `x-formal != none`; omit otherwise)*

- **Lane & semantics:** `breeze` (`wp`|`sc`|`wp,sc`) | `flight`
- **Target functions:** `<file>:<symbol>`
- **Formally proved (REQ-XXX):** `<plain rule + theorem name>`
- **SPOT / Refute:** `<positive example: accepted by the spec and matching the native run>` / `<false twin: rejected by the spec (pre-freeze post check) and by the verifier/test>`
- **Mutation check:** `<killed>/<total>` mutants of the encoding (`WEAK_SPEC` if killed < total; `x-formal: none` -> omit)

## Trusted Boundary (TCB) *(required only when `x-formal != none`)*

| Component | Why trusted (not proved) | Empirical test | `// TRUSTED:` marker |
| :--- | :--- | :--- | :--- |
| `<component>` | `<reason>` | `<test path>` | `// TRUSTED: <reason>` |

## Explicitly Not Promised *(required only when `x-formal != none`)*

<!-- List properties outside both formal proof and tests: latency, hung network/DB, rate limits, UI rendering. -->

## Open Questions

<!-- Only genuinely deferrable unknowns - if a question would change specs/, the approach,
or the task breakdown, resolve it with the user now. Omit this section if none. -->
