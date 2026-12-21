export const meta = {
  name: 'openspec-feature',
  description: 'Autonomous OpenSpec pipeline: review gate -> apply -> verify -> code review -> commit. Stops before archive.',
  phases: [
    { title: 'Setup', detail: 'pre-flight checks of the change artifacts' },
    { title: 'Review gate', detail: 'goldfish review loop until verdict=READY' },
    { title: 'Apply', detail: 'implement tasks.md; deterministic gates each iteration' },
    { title: 'Verify', detail: 'verify-change + spec-completeness loop' },
    { title: 'Code review', detail: 'ocr + security-audit diff-review loop' },
    { title: 'Commit', detail: 'git commit through pre-commit' },
  ],
}

const changeId = (typeof args === 'string' ? args.trim() : args && args.changeId) || ''
if (!changeId) {
  return { status: 'BLOCKED', stage: 'args', reason: 'usage: /openspec-feature <change-id>' }
}

const CH = 'openspec/changes/' + changeId
const REVIEW_CAP = 3
const APPLY_CAP = 5
const VERIFY_CAP = 3
const CODE_REVIEW_CAP = 3
const COMMIT_CAP = 2

const NEVER =
  'HARD BOUNDARIES (never violate): do NOT run /openspec-archive-change or `openspec archive`; ' +
  'do NOT git push; do NOT use --no-verify; do NOT weaken or delete existing test assertions; ' +
  'do NOT modify files outside git-tracked ' + CH + '/targets.txt — if a required file is missing there, ' +
  'stop and report status SCOPE_DRIFT with the file path in detail.'

const VERDICT = {
  type: 'object',
  properties: {
    pass: { type: 'boolean' },
    status: { type: 'string', enum: ['OK', 'BLOCKED', 'SCOPE_DRIFT'] },
    failures: { type: 'array', items: { type: 'string' } },
    detail: { type: 'string' },
  },
  required: ['pass', 'status', 'failures', 'detail'],
  additionalProperties: false,
}

const REVIEW_XML = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['READY', 'NEEDS_REVISION'] },
    xml: { type: 'string' },
    summary: { type: 'string' },
  },
  required: ['verdict', 'xml', 'summary'],
  additionalProperties: false,
}

// --- Phase 0: Setup ---
const setup = await agent(
  'Pre-flight for OpenSpec change "' + changeId + '". Run and transcribe exit codes verbatim: ' +
  '1) ls ' + CH + ' (proposal.md, specs/, targets.txt must exist); ' +
  '2) git ls-files --error-unmatch ' + CH + '/targets.txt (must be tracked) and git check-ignore -q ' + CH + '/targets.txt (must NOT be ignored); ' +
  '3) openspec/project-checks.env exists and defines TEST_CMD; ' +
  '4) node scripts/ovd/hooks/ovd-validate-review.mjs (failure is acceptable only if review.xml is still the NEEDS_REVISION placeholder — say which). ' +
  'pass=true only when 1-3 hold. ' + NEVER,
  { label: 'setup', phase: 'Setup', schema: VERDICT },
)
if (!setup.pass) {
  return { status: 'BLOCKED', stage: 'setup', reason: setup.detail, failures: setup.failures, hint: 'Complete route 4.2 steps 1-3 (explore, clarify, propose) first.' }
}

// --- Phase A: Review gate (goldfish loop) ---
let review = null
for (let i = 1; i <= REVIEW_CAP + 1; i++) {
  review = await agent(
    'Audit OpenSpec change "' + changeId + '" per your goldfish-reviewer mandate (Spec-to-Code pass and Code-to-Spec Impact Map audit against the real codebase). ' +
    'Return the full review.xml content matching scripts/ovd/hooks/ovd-review.xsd, the verdict, and a concise gap summary. Do not write any files.',
    { label: 'review:' + i, phase: 'Review gate', agentType: 'goldfish-reviewer', schema: REVIEW_XML },
  )
  const scribe = await agent(
    'Write exactly the following content to ' + CH + '/review.xml (overwrite; do not alter the XML): ' +
    '<<<REVIEW_XML\n' + review.xml + '\nREVIEW_XML>>> ' +
    'Then run: xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd ' + CH + '/review.xml && node scripts/ovd/hooks/ovd-validate-review.mjs. ' +
    'Report pass=true only if both exit 0 AND the file verdict is READY; otherwise list the decisive findings/validator lines in failures. ' + NEVER,
    { label: 'review-scribe:' + i, phase: 'Review gate', schema: VERDICT },
  )
  if (scribe.pass) break
  if (scribe.status !== 'OK' || i > REVIEW_CAP) {
    return { status: 'BLOCKED', stage: 'review-gate', reason: scribe.detail || 'review verdict is not READY after ' + REVIEW_CAP + ' revision rounds', failures: scribe.failures, reviewSummary: review.summary }
  }
  await agent(
    'Fix the review findings for OpenSpec change "' + changeId + '" by updating ' + CH + '/proposal.md, ' + CH + '/specs/, ' + CH + '/design.md via the /openspec-update-change skill. ' +
    'This autonomous run is pre-authorized: apply all edits required by the findings without asking for per-edit confirmation. ' +
    'Findings: ' + scribe.failures.join('; ') + ' — ' + review.summary + '. ' + NEVER,
    { label: 'review-fix:' + i, phase: 'Review gate' },
  )
}

await agent(
  'Verdict in ' + CH + '/review.xml is READY. Finalize ' + CH + '/tasks.md: every REQ-XXX in ' + CH + '/specs/ appears in the Coverage Map (REQ -> file -> test) and every targets.txt file is covered by a task. Do not start implementing. ' + NEVER,
  { label: 'tasks-finalize', phase: 'Review gate' },
)

// --- Phase B: Apply loop ---
let applyGate = null
for (let i = 1; i <= APPLY_CAP; i++) {
  const impl = await agent(
    'Implement OpenSpec change "' + changeId + '": execute the next unchecked item(s) in ' + CH + '/tasks.md strictly according to ' + CH + '/specs/, reading only specs/, tasks.md, review.xml and target code files (fresh-context apply, AGENTS.md rule 4). ' +
    'If more than 10 files from targets.txt are untouched, pilot the ast-grep pattern on 3-5 files (one negative must-not-match control), then run an ast-grep --rewrite pass, re-run typecheck/tests, then manual edits for the remainder. ' +
    'Before editing auth/crypto/SQL/user-input/file/API/IaC code, read the matching 1-3 reference files in .agents/skills/codeguard/. ' +
    'On any test failure or compiler/LSP error apply Self-Debug: first explain in writing what the code does and why the external signal (test-trace.jsonl / LSP) indicates a bug, then apply the minimal fix. ' +
    'Batch homogeneous read-only checks into one script; write full dumps only to .tmp/. ' +
    'Tick "- [x]" only after cross-checking the linked REQ-XXX against real code. ' +
    'If a required file is not in targets.txt, do NOT edit it — report status SCOPE_DRIFT with the path. ' + NEVER,
    { label: 'apply:' + i, phase: 'Apply', schema: VERDICT },
  )
  if (impl.status === 'SCOPE_DRIFT') {
    return { status: 'BLOCKED', stage: 'apply', reason: 'SCOPE_DRIFT: ' + impl.detail, hint: 'Circuit Breaker (AGENTS.md rule 10): run /openspec-update-change + review gate, then restart the workflow.' }
  }
  applyGate = await agent(
    'Gate check for change "' + changeId + '". Run in order, transcribe each exit code, fix nothing: ' +
    '1) BASE=$(git merge-base main HEAD 2>/dev/null || git merge-base master HEAD 2>/dev/null || echo HEAD); comm -23 <(sort -u ' + CH + '/targets.txt) <({ git diff --name-only "$BASE"; git ls-files --others --exclude-standard; } | sort -u) — must be empty; ' +
    '2) RESIDUAL_CMD from openspec/project-checks.env, if set — must find 0 matches (exit 1); ' +
    '3) node scripts/ovd/hooks/ovd-validate-review.mjs; ' +
    '4) node scripts/ovd/hooks/ovd-check-ast-rules.mjs; ' +
    '5) TYPECHECK_CMD from openspec/project-checks.env, if set; ' +
    '6) node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs; ' +
    '7) grep -cE \'^\\s*-\\s*\\[[ ]\\]\' ' + CH + '/tasks.md — must print 0. ' +
    'pass=true only if ALL hold. Each failure as "<step>: <first decisive output line>". ' + NEVER,
    { label: 'gates:' + i, phase: 'Apply', schema: VERDICT },
  )
  if (applyGate.pass) break
}
if (!applyGate || !applyGate.pass) {
  return { status: 'BLOCKED', stage: 'apply', reason: 'gates still failing after ' + APPLY_CAP + ' iterations', failures: applyGate ? applyGate.failures : [] }
}

// --- Phase C: Verify loop ---
let verify = null
for (let i = 1; i <= VERIFY_CAP; i++) {
  verify = await agent(
    'Verify OpenSpec change "' + changeId + '" with fresh eyes: run the /openspec-verify-change skill (report mode) and the /ovd-spec-completeness skill (1-to-1 REQ-XXX coverage in code and tests). ' +
    'Classify every finding as FIX_NOW / SPEC_CONFLICT / DEFERRED (definitions in .agents/skills/ovd-fix-findings). Modify nothing. ' +
    'pass=true only with zero FIX_NOW and zero SPEC_CONFLICT findings; on SPEC_CONFLICT set status BLOCKED and quote the contradiction in detail. ' + NEVER,
    { label: 'verify:' + i, phase: 'Verify', schema: VERDICT },
  )
  if (verify.status === 'BLOCKED') {
    return { status: 'BLOCKED', stage: 'verify', reason: 'SPEC_CONFLICT: ' + verify.detail, hint: 'Human decision: /openspec-update-change + review gate (route 4.2 step 4), then restart.' }
  }
  if (verify.pass) break
  if (i === VERIFY_CAP) {
    return { status: 'BLOCKED', stage: 'verify', reason: 'findings remain after ' + VERIFY_CAP + ' fix rounds', failures: verify.failures }
  }
  await agent(
    'Run /ovd-fix-findings for change "' + changeId + '". Fix ONLY [FIX_NOW] findings; mark [DEFERRED] without touching future-stage work; Self-Debug from external signals (test-trace.jsonl, LSP, reports) before each fix; re-run node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs afterwards. ' +
    'Findings: ' + verify.failures.join('; ') + '. ' + NEVER,
    { label: 'verify-fix:' + i, phase: 'Verify' },
  )
}

// --- Phase D: Code review loop ---
let codeReview = null
for (let i = 1; i <= CODE_REVIEW_CAP; i++) {
  codeReview = await agent(
    'Review the diff of change "' + changeId + '" against the merge-base with main: ' +
    '1) run the open-code-review-delegate skill (ocr); ' +
    '2) run security-audit in diff-review mode with --baseline (output under .tmp/security-audit/). ' +
    'Blocking = severity critical|high with confidence high only; a gate exit code 2 means the review did not run — report that as status BLOCKED with detail, not as findings. Modify nothing. ' +
    'pass=true when there are no blocking findings. ' + NEVER,
    { label: 'code-review:' + i, phase: 'Code review', schema: VERDICT },
  )
  if (codeReview.status === 'BLOCKED') {
    return { status: 'BLOCKED', stage: 'code-review', reason: codeReview.detail, failures: codeReview.failures }
  }
  if (codeReview.pass) break
  if (i === CODE_REVIEW_CAP) {
    return { status: 'BLOCKED', stage: 'code-review', reason: 'blocking findings remain after ' + CODE_REVIEW_CAP + ' fix rounds', failures: codeReview.failures }
  }
  await agent(
    'Fix code-review/security findings for change "' + changeId + '" via /ovd-fix-findings: Self-Debug per finding (cite the line / attack vector first), fix the root invariant, then re-run node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs. ' +
    'Findings: ' + codeReview.failures.join('; ') + '. ' + NEVER,
    { label: 'code-review-fix:' + i, phase: 'Code review' },
  )
}

// --- Phase E: Commit ---
let commit = null
for (let i = 1; i <= COMMIT_CAP; i++) {
  commit = await agent(
    'Commit change "' + changeId + '": ' +
    '1) git status --short and cross-check against ' + CH + '/tasks.md and targets.txt; ' +
    '2) stage the change files and artifacts; ' +
    '3) OPENSPEC_CHANGE=' + changeId + ' git commit -m "<conventional message derived from proposal.md>" (pre-commit runs the full gate suite). ' +
    'If pre-commit fails: read the external signal (validator output / test-trace.jsonl), apply Self-Debug and the minimal fix, then report pass=false with the decisive failure lines. ' +
    'pass=true only when the commit exists — paste git log -1 --oneline into detail. ' + NEVER,
    { label: 'commit:' + i, phase: 'Commit', schema: VERDICT },
  )
  if (commit.pass) break
  if (i === COMMIT_CAP) {
    return { status: 'BLOCKED', stage: 'commit', reason: 'pre-commit still failing after ' + COMMIT_CAP + ' attempts', failures: commit.failures }
  }
  await agent(
    'pre-commit failed for change "' + changeId + '". Failures: ' + commit.failures.join('; ') + '. ' +
    'Apply Self-Debug (explain from the external signal first), fix minimally, then re-run the failing gate scripts and node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs until green. Do not commit. ' + NEVER,
    { label: 'commit-fix:' + i, phase: 'Commit' },
  )
}

return {
  status: 'DONE',
  stage: 'pre-archive',
  changeId: changeId,
  evidence: commit ? commit.detail : '',
  next: 'Human step: inspect the commit, then run /openspec-archive-change ' + changeId,
}
