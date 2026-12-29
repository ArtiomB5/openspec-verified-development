// CI-исполнитель check:ci-задач (P8): машиночитаемый маппинг task_id → command.
// Источник команд — openspec/changes/<id>/checks.json, git-tracked конфиг проекта
// (тот же уровень доверия, что project-checks.env). Исполняется ТОЛЬКО в manually
// dispatched CI-job (workflow_dispatch, мейнтейнер выбирает sha) — не в pre-commit
// и не в Stop-хуке, где markdown change может прийти из непроверенного PR.
// Квитанции пишутся с run_id (GITHUB_RUN_ID); офлайн-валидатор gh НЕ вызывает —
// сверку run_id включает флаг --verify-ci в ovd-validate-review.mjs.
//
// Использование (в CI, из корня репозитория):
//   node scripts/ovd/hooks/ovd-verify-run.mjs --change <id> [--write]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { parseTasks } from './ovd-task-classes.mjs';
import { appendReceipt, buildSpecIndex, inputsHash, normalizeRunResult } from './ovd-receipts.mjs';

const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : ''; };
const changeId = opt('--change');
if (!changeId) { console.error('FAIL: --change <id> required'); process.exit(1); }

const changeDir = path.join('openspec', 'changes', changeId);
const checksPath = path.join(changeDir, 'checks.json');
if (!fs.existsSync(checksPath)) {
  console.error(`FAIL [verify-run]: missing ${checksPath} — map task_id -> command there (machine-readable, git-tracked)`);
  process.exit(1);
}
let checks;
try { checks = JSON.parse(fs.readFileSync(checksPath, 'utf8')); }
catch (e) { console.error(`FAIL [verify-run]: invalid JSON in ${checksPath}: ${e.message}`); process.exit(1); }

const tasksPath = path.join(changeDir, 'tasks.md');
const tasks = new Map(fs.existsSync(tasksPath)
  ? parseTasks(fs.readFileSync(tasksPath, 'utf8')).map(t => [t.id, t]) : []);
const specIndex = buildSpecIndex(changeDir);
const root = process.cwd();
const runId = process.env.GITHUB_RUN_ID || null;
const write = argv.includes('--write');
const receipts = [];
let failed = 0;

for (const [taskId, command] of Object.entries(checks)) {
  const task = tasks.get(taskId);
  if (!task) { console.error(`FAIL [verify-run]: task ${taskId} not found in tasks.md`); failed++; continue; }
  // shell допустим здесь по той же границе доверия, что TYPECHECK_CMD (см. шапку файла)
  const r = spawnSync(command, { shell: true, encoding: 'utf8', timeout: 30 * 60 * 1000 });
  const exitCode = r.status ?? 1;
  const result = normalizeRunResult(exitCode);
  const vm = (r.stdout || '').match(/(\d+)/);
  result.value = vm ? Number(vm[1]) : null;
  const receipt = {
    task: taskId,
    type: 'ci',
    nonce: crypto.randomUUID(),
    inputs_hash: inputsHash(changeDir, task, specIndex, root),
    command,
    exit_code: exitCode,
    result,
    run_id: runId,
    timestamp: new Date().toISOString(),
  };
  receipts.push(receipt);
  if (exitCode !== 0) failed++;
  if (write) appendReceipt(changeDir, receipt);
}

console.log(JSON.stringify({ change: changeId, run_id: runId, checked: receipts.length, failed }, null, 2));
if (!write) console.error('NOTE [verify-run]: receipts printed only; pass --write to append to evidence/index.json');
process.exit(failed ? 1 : 0);
