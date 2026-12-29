// Аудит-перезапуск критичных задач (P9): независимая перепроверка того, что локальный
// журнал квитанций (evidence/index.json) не врёт от халатности.
//
// Два принципиальных отличия от наивного «перезапусти и сравни stdout»:
//   1) Сравниваются exit_code и НОРМАЛИЗОВАННЫЙ результат (fail-set test_id из
//      test-trace.jsonl), а не сырой вывод: таймстемпы, PID, порядок тестов и ANSI
//      давали бы вечные ложные mismatch.
//   2) Критичность задачи задаётся ЯВНЫМ тегом `critical: true` в tasks.md; поиск по
//      словам deny|rollback|money — только предупреждающая эвристика (WARN), она
//      срабатывает на прозе и не классифицирует.
//
// Использование (явный запуск человеком/CI, из корня репозитория):
//   node scripts/ovd/hooks/ovd-audit-reexec.mjs --change <id> [--write]
// --write: расхождения дописываются в evidence/index.json как записями {type:'audit'};
// --task-state подхватывает их в audit_mismatch.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { parseTasks, criticalTasks, criticalKeywordHints } from './ovd-task-classes.mjs';
import { loadReceipts, appendReceipt, normalizeRunResult } from './ovd-receipts.mjs';

const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : ''; };
const changeId = opt('--change');
if (!changeId) { console.error('FAIL: --change <id> required'); process.exit(1); }

const changeDir = path.join('openspec', 'changes', changeId);
const tasksPath = path.join(changeDir, 'tasks.md');
if (!fs.existsSync(tasksPath)) { console.error(`FAIL [audit]: missing ${tasksPath}`); process.exit(1); }

const tasks = parseTasks(fs.readFileSync(tasksPath, 'utf8'));
const critical = new Set(criticalTasks(tasks));
for (const h of criticalKeywordHints(tasks)) console.warn(`WARN [audit]: ${h.task} — ${h.reason}`);

const receipts = loadReceipts(changeDir);
const write = argv.includes('--write');
const mismatches = [];
const rechecked = [];

const eqSet = (a = [], b = []) => {
  const sa = [...a].sort().join('|');
  const sb = [...b].sort().join('|');
  return sa === sb;
};

for (const t of tasks) {
  if (!critical.has(t.id)) continue;
  const rs = receipts.filter(r => r.task === t.id && r.exit_code === 0 && r.type !== 'audit' && r.command);
  if (!rs.length) {
    mismatches.push({ task: t.id, reason: 'critical task without successful receipt command — cannot re-exec' });
    continue;
  }
  const last = rs[rs.length - 1];
  // Команда квитанции перезапускается без шелла, если синтаксически чистая; metachars — пропуск (P4-граница)
  if (/[;|&$`()<>{}\n\\]/.test(last.command)) {
    console.warn(`WARN [audit]: ${t.id} — receipt command has metachars, re-exec skipped`);
    continue;
  }
  const tokens = last.command.trim().split(/\s+/);
  const r = spawnSync(tokens[0], tokens.slice(1), { shell: false, encoding: 'utf8', timeout: 30 * 60 * 1000 });
  const fresh = normalizeRunResult(r.status ?? 1);
  const recorded = last.result || {};
  const diff = [];
  if (typeof recorded.exit_code === 'number' && recorded.exit_code !== fresh.exit_code) {
    diff.push(`exit_code ${recorded.exit_code}->${fresh.exit_code}`);
  }
  if (Array.isArray(recorded.failed) && !eqSet(recorded.failed, fresh.failed)) {
    diff.push(`failed-tests set differs (${recorded.failed.length}->${fresh.failed.length})`);
  }
  if (diff.length) mismatches.push({ task: t.id, reason: 'audit_reexec_mismatch: ' + diff.join('; ') });
  rechecked.push(t.id);
}

if (write) {
  for (const m of mismatches) {
    appendReceipt(changeDir, {
      task: m.task, type: 'audit', nonce: crypto.randomUUID(),
      reason: m.reason, inputs_hash: null, exit_code: 1, timestamp: new Date().toISOString(),
    });
  }
}

console.log(JSON.stringify({ change: changeId, rechecked, mismatches }, null, 2));
process.exit(mismatches.length ? 1 : 0);
