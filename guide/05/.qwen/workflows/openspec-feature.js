export const meta = {
  name: 'openspec-feature',
  description: 'Autonomous OpenSpec pipeline: review gate -> apply -> verify -> code review. Stops before commit and archive.',
  phases: [
    { title: 'Setup', detail: 'pre-flight checks of the change artifacts' },
    { title: 'Review gate', detail: 'goldfish review loop until verdict=READY' },
    { title: 'Apply', detail: 'implement tasks.md; deterministic gates each iteration' },
    { title: 'Verify', detail: 'verify-change + spec-completeness loop' },
    { title: 'Code review', detail: 'ocr + security-audit diff-review loop' },
  ],
}

const changeId = (typeof args === 'string' ? args.trim() : args && args.changeId) || ''
if (!changeId) {
  return { status: 'BLOCKED', stage: 'args', reason: 'usage: /openspec-feature <change-id> (or workflow args {changeId, worktree} — guide §7.5)' }
}

const CH = 'openspec/changes/' + changeId
// §7.5: вложенный прогон ребёнка пинится на его worktree — все агенты (включая писателей)
// исполняются в этом checkout. workingDir документирован для workflow agent() [источник 11 — guide/08];
// в сочетании с isolation он отклоняется — worktree создаётся заранее (`git worktree add`),
// isolation в этом скрипте не используется.
const worktree = (args && typeof args === 'object' && args.worktree) || ''
const RUN = worktree ? { workingDir: worktree } : {}
const REVIEW_CAP = 3
const APPLY_CAP = 5
const VERIFY_CAP = 3
const CODE_REVIEW_CAP = 3

const NEVER =
  'HARD BOUNDARIES (never violate): do NOT run /openspec-archive-change or `openspec archive`; ' +
  'do NOT git push; do NOT git commit (the commit is a human step outside the pipeline; the pre-commit hook only informs); do NOT weaken or delete existing test assertions; ' +
  'do NOT modify any source or test file not listed in git-tracked ' + CH + '/targets.txt — if one is required, ' +
  'stop and report status SCOPE_DRIFT with the file path in detail; ' +
  'files under ' + CH + '/ (proposal.md, specs/, design.md, targets.txt, tasks.md) may be edited only when your task explicitly lists them.'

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
  '3) openspec/project-checks.env exists and defines TEST_CMD and TYPECHECK_CMD (both are mandatory per the scaffold template; gate B of this pipeline fails with reason typecheck-unset without TYPECHECK_CMD); ' +
  '4) OPENSPEC_CHANGE=' + changeId + ' node scripts/ovd/hooks/ovd-validate-review.mjs (failure is acceptable only if review.xml is still the NEEDS_REVISION placeholder — say which). ' +
  'pass=true only when 1-3 hold. ' + NEVER,
  { ...RUN, label: 'setup', phase: 'Setup', schema: VERDICT },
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
    { ...RUN, label: 'review:' + i, phase: 'Review gate', agentType: 'goldfish-reviewer', schema: REVIEW_XML },
  )
  // Уникальный sentinel вместо фиксированного REVIEW_XML>>>: граница ломалась, если текст <finding>
  // содержал литеральную строку «REVIEW_XML>>>». Детерминирован по (changeId, i) — не Math.random,
  // чтобы не сбивать кэш повторного прогона workflow (agent() кэшируется по prompt+opts).
  const SENT = 'REVIEW_XML_' + changeId + '_' + i
  const scribe = await agent(
    'Write exactly the following content to ' + CH + '/review.xml (overwrite; do not alter the XML): ' +
    '<<<' + SENT + '\n' + review.xml + '\n' + SENT + '>>> ' +
    'Then run: xmllint --noout --schema scripts/ovd/hooks/ovd-review.xsd ' + CH + '/review.xml && OPENSPEC_CHANGE=' + changeId + ' node scripts/ovd/hooks/ovd-validate-review.mjs. ' +
    'Report pass=true only if both exit 0 AND the file verdict is READY; otherwise list the decisive findings/validator lines in failures. ' +
    'Set status="OK" whenever review.xml was written and both xmllint and the validator ran (pass=false when the verdict is NEEDS_REVISION or a check failed); reserve status="BLOCKED" for a file you could not write or a tool you could not run. ' + NEVER,
    { ...RUN, label: 'review-scribe:' + i, phase: 'Review gate', schema: VERDICT },
  )
  if (scribe.pass) break
  if (scribe.status !== 'OK') {
    return { status: 'BLOCKED', stage: 'review-gate', reason: 'review-scribe status ' + scribe.status + ': ' + (scribe.detail || 'no detail'), failures: scribe.failures, reviewSummary: review.summary }
  }
  if (i > REVIEW_CAP) {
    return { status: 'BLOCKED', stage: 'review-gate', reason: scribe.detail || 'review verdict is not READY after ' + REVIEW_CAP + ' revision rounds', failures: scribe.failures, reviewSummary: review.summary }
  }
  await agent(
    'Fix the review findings for OpenSpec change "' + changeId + '" by updating ' + CH + '/proposal.md, ' + CH + '/specs/, ' + CH + '/design.md, and ' + CH + '/targets.txt (when Unaccounted consumers are reported) via the /openspec-update-change skill. ' +
    'This autonomous run is pre-authorized: apply all edits required by the findings without asking for per-edit confirmation. ' +
    'Findings: ' + scribe.failures.join('; ') + ' — ' + review.summary + '. ' + NEVER,
    { ...RUN, label: 'review-fix:' + i, phase: 'Review gate' },
  )
}

await agent(
  'Verdict in ' + CH + '/review.xml is READY. Finalize ' + CH + '/tasks.md: every REQ-XXX in ' + CH + '/specs/ appears in the Coverage Map (REQ -> file -> test) and every targets.txt file is covered by a task. Then freeze the task classes: run OPENSPEC_CHANGE=' + changeId + ' node scripts/ovd/hooks/ovd-validate-review.mjs --lock-classes and git add ' + CH + '/.task-classes.json (P5 — the only writer of the snapshot; --task-state requires it). ' +
  'Finally, in the LAST step before implementation, snapshot the apply scope so the Apply gate can detect drift mechanically: mkdir -p .tmp; BASE="$(bash scripts/ovd/hooks/ovd-resolve-base.sh ' + changeId + ' --strict)"; { git -c core.quotePath=false diff --name-only "$BASE"; git -c core.quotePath=false ls-files --others --exclude-standard; } | LC_ALL=C sort -u | grep -vE \'^$|^openspec/changes/|^openspec/ast-rules/\' > .tmp/apply-scope-' + changeId + '.base; git hash-object ' + CH + '/targets.txt > .tmp/apply-targets-' + changeId + '.hash. Do not start implementing. ' + NEVER,
  { ...RUN, label: 'tasks-finalize', phase: 'Review gate' },
)

// --- Phase B: Apply loop ---
let applyGate = null
for (let i = 1; i <= APPLY_CAP; i++) {
  const carry = applyGate && applyGate.failures.length
    ? ' Previous gate failures to address first: ' + applyGate.failures.join('; ') + ' (iteration ' + i + ' of ' + APPLY_CAP + ').'
    : ''
  const impl = await agent(
    'Implement OpenSpec change "' + changeId + '": execute the next unchecked item(s) in ' + CH + '/tasks.md strictly according to ' + CH + '/specs/, reading only specs/, tasks.md and target code files (fresh-context apply, AGENTS.md rule 4). ' + carry +
    'If targets.txt has more than 10 entries (wc -l > 10), pilot the ast-grep pattern on 3-5 files (one negative must-not-match control), then run an ast-grep run --pattern \'<p>\' --rewrite \'<r>\' -l <lang> -U pass (never -i in headless mode), re-run typecheck/tests, then manual edits for the remainder. ' +
    'Before editing auth/crypto/SQL/user-input/file/API/IaC code, read the matching 1-3 reference files in .agents/skills/codeguard/. ' +
    'On any test failure or compiler/LSP error apply Self-Debug: first explain in writing what the code does and why the external signal (test-trace.jsonl / LSP) indicates a bug, then apply the minimal fix. ' +
    'Batch homogeneous read-only checks into one script; write full dumps only to .tmp/. ' +
    'Tick "- [x]" only after cross-checking the linked REQ-XXX against real code. ' +
    'After ticking, record the verification receipt: node scripts/ovd/hooks/ovd-receipts.mjs --change ' + changeId + ' --task <id> --record --command \'<argv, no shell metachars>\' (docs-class tasks need no receipt; receipts carry per-task inputs_hash — P6). ' +
    'If a required file is not in targets.txt, do NOT edit it — report status SCOPE_DRIFT with the path. ' + NEVER,
    { ...RUN, label: 'apply:' + i, phase: 'Apply', schema: VERDICT },
  )
  if (impl.status === 'SCOPE_DRIFT') {
    return { status: 'BLOCKED', stage: 'apply', reason: 'SCOPE_DRIFT: ' + impl.detail, hint: 'Circuit Breaker (AGENTS.md rule 10): run /openspec-update-change + review gate, then restart the workflow.' }
  }
  applyGate = await agent(
    'Gate check for change "' + changeId + '". Run in order, transcribe each exit code, fix nothing: ' +
    '1) BASE="$(bash scripts/ovd/hooks/ovd-resolve-base.sh ' + changeId + ' --strict)" — if the resolver exits non-zero, step 1 FAILS with reason "no-base-ref"; the resolver is the single normative BASE chain (BASE_REF → commit before targets.txt, empty tree for its root commit → merge-base with main/master → HEAD with warning; if the merge-base with main is a DESCENDANT of the commit-before-targets and not equal to HEAD — a propagated upstream merge — the resolver takes that merge-base as BASE, so merged foreign files are not counted as drift of this change) shared with scripts/ovd/ovd-run-apply-loop.sh / AGENTS rule 5, and --strict never returns HEAD as base (unlike the local fallback of the resolver), since coverage against HEAD is blind: a merge-base equal to HEAD is no base; else comm -23 <(sed -e \'s/\\r$//\' -e \'s/^[[:space:]]*//\' -e \'s/[[:space:]]*$//\' ' + CH + '/targets.txt | grep -vE \'^(#|$)\' | LC_ALL=C sort -u) <({ git -c core.quotePath=false diff --name-only "$BASE"; git -c core.quotePath=false ls-files --others --exclude-standard; } | LC_ALL=C sort -u) — must be empty (working-tree set: targets neither modified nor created since BASE are unaccounted; this is the normative coverage gate — the informational pre-commit hook never checks or blocks it); ' +
    '1b) reverse coverage — the mechanical Circuit Breaker (AGENTS rule 10), the counterpart of step 1: recompute the same changed-file set as in step 1 (BASE from step 1), filter out empty lines and the prefixes ^openspec/changes/ and ^openspec/ast-rules/, then subtract BOTH the pre-apply snapshot .tmp/apply-scope-' + changeId + '.base and the entries of ' + CH + '/targets.txt — i.e. comm -13 <({ sed -e \'s/\\r$//\' -e \'s/^[[:space:]]*//\' -e \'s/[[:space:]]*$//\' ' + CH + '/targets.txt | grep -vE \'^(#|$)\'; cat .tmp/apply-scope-' + changeId + '.base; } | grep -v \'^$\' | LC_ALL=C sort -u) <(the filtered current set). Result must be EMPTY, otherwise FAIL with reason "scope-drift: <paths>" (files edited during apply that the approved plan never listed). If the file .tmp/apply-scope-' + changeId + '.base does not exist, FAIL with "scope-baseline-missing" — fail-closed, do NOT recompute it here (recomputing would hide the very drift it detects); an existing but EMPTY baseline is normal (clean tree when the pipeline started). Then `git hash-object ' + CH + '/targets.txt` must equal the recorded .tmp/apply-targets-' + changeId + '.hash, otherwise FAIL with "targets-edited" (widening the boundary mid-apply is an /openspec-update-change + review-gate action, not an apply edit); ' +
    '2) load the env once here for all env-backed gates (RESIDUAL_CMD/TYPECHECK_CMD/TEST_CMD come from openspec/project-checks.env): source scripts/ovd/hooks/ovd-load-env.sh; then RESIDUAL_CMD — if set, must find 0 matches (exit 1); ' +
    '3) OPENSPEC_CHANGE=' + changeId + ' node scripts/ovd/hooks/ovd-validate-review.mjs --task-state — strict mode: exit 0 only when open is empty AND integrity arrays (missing_receipt, stale, broken_refs, reclassified, recount_diff, gate, audit_mismatch) are empty; ' +
    '4) node scripts/ovd/hooks/ovd-check-ast-rules.mjs --strict (strict here on purpose: scripts/ovd/ovd-run-apply-loop.sh calls the same gate without the flag, so locally an unbound AST anchor only warns; this gate is where drift must block) ' +
    '5) TYPECHECK_CMD from openspec/project-checks.env — an unset value is itself a failure (reason typecheck-unset; CI treats it as FAIL [typecheck]); ' +
    '6) TEST_CMD (env already loaded at step 2) — node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs; ' +
    '7) awk \'/^[[:space:]]*(```|~~~)/{f=!f;next} !f\' ' + CH + '/tasks.md | grep -cE \'^[[:space:]]*-[[:space:]]*\\[[[:space:]]\\]\' — must print 0 (fenced code blocks skipped, so a `- [ ]` example inside ``` cannot hang the gate; grep -c exit 1 is normal when the count is 0; POSIX class — BSD grep does not support \\s). ' +
    'pass=true only if ALL hold. Each failure as "<step>: <first decisive output line>". ' + NEVER,
    { ...RUN, label: 'gates:' + i, phase: 'Apply', schema: VERDICT },
  )
  // Дрейф области не «починить следующей итерацией»: продолжение цикла легитимизировало бы
  // расширение плана, поэтому сразу BLOCKED (как и маркер SCOPE_DRIFT у агента-имплементатора).
  const drift = (applyGate.failures || []).filter(function (f) { return /scope-drift|targets-edited|scope-baseline-missing/.test(f) })
  if (drift.length) {
    return { status: 'BLOCKED', stage: 'apply', reason: 'SCOPE_DRIFT: ' + drift.join('; '), hint: 'Circuit Breaker (AGENTS.md rule 10): расширьте план через /openspec-update-change, прогоните /ovd-goldfish-review до READY и перезапустите конвейер.' }
  }
  if (applyGate.pass) break
}
if (!applyGate || !applyGate.pass) {
  return { status: 'BLOCKED', stage: 'apply', reason: 'gates still failing after ' + APPLY_CAP + ' iterations', failures: applyGate ? applyGate.failures : [] }
}

// --- Phase C: Verify loop ---
let verify = null
for (let i = 1; i <= VERIFY_CAP; i++) {
  verify = await agent(
    'Verify OpenSpec change "' + changeId + '" with fresh eyes: run the /openspec-verify-change skill (report-only) and the /ovd-spec-completeness skill (1-to-1 REQ-XXX coverage in code and tests). ' +
    'Classify every finding as FIX_NOW / SPEC_CONFLICT / DEFERRED (definitions in .agents/skills/ovd-fix-findings). ' +
    'If ' + CH + '/.openspec.yaml sets x-formal to breeze or flight, run/confirm `/qa-check lean` (the AGENTS.md rule 12 overlay: SPOT/refute plus the spec-discrimination mutation run on a copy of the encoding) and perform an adversarial pass: try to construct concrete inputs or call sequences where the code literally satisfies Verify*.lean and specs/, yet violates the intent in proposal.md, and audit every // TRUSTED: boundary for missing edge-case tests; treat missing boundary tests as FIX_NOW, spec/intent gaps as SPEC_CONFLICT; an escalated [LEAN-SPEC-CONFLICT] is reported verbatim in detail and escalated to the human, NOT routed through the /ovd-fix-findings class [SPEC_CONFLICT] (that one means a contradiction inside openspec/specs/ -> /openspec-update-change; guide Раздел 3.6). Modify nothing. ' +
    'pass=true only with zero FIX_NOW and zero SPEC_CONFLICT findings; on SPEC_CONFLICT set status BLOCKED and quote the contradiction in detail. ' + NEVER,
    { ...RUN, label: 'verify:' + i, phase: 'Verify', schema: VERDICT },
  )
  if (verify.status === 'SCOPE_DRIFT') {
    return { status: 'BLOCKED', stage: 'verify', reason: 'SCOPE_DRIFT: ' + verify.detail, hint: 'Circuit Breaker (AGENTS.md rule 10): /openspec-update-change + review gate, then restart the workflow.' }
  }
  if (verify.status === 'BLOCKED') {
    return { status: 'BLOCKED', stage: 'verify', reason: 'SPEC_CONFLICT: ' + verify.detail, hint: 'Human decision: /openspec-update-change + review gate (route 4.2 step 4), then restart.' }
  }
  if (verify.pass) break
  if (i === VERIFY_CAP) {
    return { status: 'BLOCKED', stage: 'verify', reason: 'findings remain after ' + VERIFY_CAP + ' checks and ' + (VERIFY_CAP - 1) + ' fix rounds', failures: verify.failures }
  }
  await agent(
    'Run /ovd-fix-findings for change "' + changeId + '". Fix ONLY [FIX_NOW] findings; mark [DEFERRED] without touching future-stage work; Self-Debug from external signals (test-trace.jsonl, LSP, reports) before each fix; re-run node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs afterwards (TEST_CMD from openspec/project-checks.env — load it first: source scripts/ovd/hooks/ovd-load-env.sh). ' +
    'Findings: ' + verify.failures.join('; ') + '. ' + NEVER,
    { ...RUN, label: 'verify-fix:' + i, phase: 'Verify' },
  )
}

// --- Phase D: Code review loop ---
let codeReview = null
for (let i = 1; i <= CODE_REVIEW_CAP; i++) {
  codeReview = await agent(
    'Review the diff of change "' + changeId + '" against the merge-base with main: ' +
    '1) run the open-code-review-delegate skill (ocr); ' +
    '2) run security-audit in diff-review mode with --baseline (output under .tmp/security-audit/). ' +
    'Blocking = severity critical|high with confidence high only; gate exit code 2 means the review did not run — re-run it once (AGENTS/skill contract: re-run, do not fix); only if exit 2 repeats report status BLOCKED with detail; exit code 3 means blocking findings lack confidence high (complete verdict-check and act on confirmed findings only); exit code 4 means diff budget was not fully covered — re-run on the uncovered slice, or report status BLOCKED with it. Modify nothing. ' +
    'pass=true when there are no blocking findings. ' + NEVER,
    { ...RUN, label: 'code-review:' + i, phase: 'Code review', schema: VERDICT },
  )
  if (codeReview.status === 'SCOPE_DRIFT') {
    return { status: 'BLOCKED', stage: 'code-review', reason: 'SCOPE_DRIFT: ' + codeReview.detail, hint: 'Circuit Breaker: update targets.txt via /openspec-update-change + review gate, then restart.' }
  }
  if (codeReview.status === 'BLOCKED') {
    return { status: 'BLOCKED', stage: 'code-review', reason: codeReview.detail, failures: codeReview.failures }
  }
  if (codeReview.pass) break
  if (i === CODE_REVIEW_CAP) {
    return { status: 'BLOCKED', stage: 'code-review', reason: 'blocking findings remain after ' + CODE_REVIEW_CAP + ' checks and ' + (CODE_REVIEW_CAP - 1) + ' fix rounds', failures: codeReview.failures }
  }
  await agent(
    'Fix code-review/security findings for change "' + changeId + '" via /ovd-fix-findings: Self-Debug per finding (cite the line / attack vector first), fix the root invariant, then re-run node scripts/ovd/hooks/ovd-run-tests-with-trace.mjs (TEST_CMD from openspec/project-checks.env — load it first: source scripts/ovd/hooks/ovd-load-env.sh). ' +
    'Findings: ' + codeReview.failures.join('; ') + '. ' + NEVER,
    { ...RUN, label: 'code-review-fix:' + i, phase: 'Code review' },
  )
}

// Commit вне конвейера: git-хук pre-commit только информирует (всегда exit 0),
// жёсткий слой — стадии A-D и Stop-хук. Коммит и архивация — шаги человека.

return {
  status: 'DONE',
  stage: 'pre-commit',
  changeId: changeId,
  worktree: worktree || null,
  evidence: codeReview ? codeReview.detail : '',
  next: 'Human steps: inspect the diff, git commit (the informational pre-commit hook may remind you about an unfinished workflow), then run /openspec-archive-change ' + changeId,
}
