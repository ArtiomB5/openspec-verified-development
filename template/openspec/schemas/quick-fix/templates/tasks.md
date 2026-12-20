## Targets (must match Impact Map paths in proposal.md — the commit gate cross-checks them)

- `src/...`

## Tasks

- [ ] 1. Add a failing regression test (`fail-to-pass`) reproducing the bug (do NOT modify existing assertions) and capture the external failure signal.
- [ ] 2. Self-Debug: explain in writing what the target code does and why the external signal (`test-trace.jsonl` / LSP diagnostic) diverges from expectations, then apply the minimal fix.
- [ ] 3. Check all symbol references via LSP, verify zero diagnostics, and run the test suite.
