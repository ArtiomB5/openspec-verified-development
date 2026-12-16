## 1. Implementation

- [ ] 1.1 <Implement one vertical slice at module/contract scope per `specs/` (single-file slice is fine); batch its read-only checks into one script.>
- [ ] 1.2 <Add or extend tests covering the new behavior.>

## 2. Verification

- [ ] 2.1 Verify LSP diagnostics are clean for every touched symbol.
- [ ] 2.2 Run `scripts/ovd/hooks/ovd-run-tests-with-trace.mjs` and apply Self-Debug on any failure.
- [ ] 2.3 Compare `git status --short` against the files listed here.

## Coverage Map (REQ -> Code -> Test)

| REQ-ID | Code File | Test | Status |
| :--- | :--- | :--- | :--- |
| REQ-001 | `src/...` | `tests/...` | `[ ]` |
