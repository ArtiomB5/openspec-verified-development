// Парсинг tasks.md, классификация и заморозка классов задач (P1/P5).
// Единственный источник разбора чекбоксов и Coverage Map для всех гейт-модулей.
// Валидация --task-state отсюда НИЧЕГО не пишет на диск: снимок создаёт только
// явная команда --lock-classes (см. ovd-validate-review.mjs), иначе read-only
// валидатор порождал бы незастейдженный файл в рабочем дереве.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// Снятие fenced-блоков и HTML-комментариев; построчно — чтобы parseTasks мог
// сопоставить чекбокс с его телом, не теряя строку `critical: true` тега.
export function stripFences(lines) {
  const out = [];
  let inFence = false;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) { inFence = !inFence; continue; }
    out.push({ line, inFence });
  }
  return out;
}

// tasks.md → [{id, checked, block}] ; block — сырые строки задачи (заголовок чекбокса
// и следующие строки до нового чекбокса/заголовка), без fenced-содержимого.
export function parseTasks(tasksText) {
  const rows = stripFences(tasksText.split(/\r?\n/));
  const tasks = [];
  let cur = null;
  for (const { line, inFence } of rows) {
    if (inFence) continue;
    const m = line.match(/^\s*-\s*\[([ xX])\]\s*(\d+(?:\.\d+)*)\b/);
    if (m) {
      cur = { id: m[2], checked: m[1] !== ' ', block: [line] };
      tasks.push(cur);
      continue;
    }
    if (/^#{1,6}\s/.test(line)) { cur = null; continue; }
    if (cur) cur.block.push(line);
  }
  return tasks;
}

export function parseCoverageMap(tasksText) {
  const clean = tasksText.replace(/<!--[\s\S]*?-->/g, '');
  const rows = [];
  for (const { line } of stripFences(clean.split(/\r?\n/))) {
    const t = line.trim();
    if (!t.startsWith('|')) continue;
    const cells = t.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
    if (cells.length < 5 || !/^REQ-/.test(cells[0])) continue;
    rows.push({ req: cells[0], codeFile: cells[1], testProof: cells[2], assurance: cells[3], note: cells[4] });
  }
  return rows;
}

const CLASS_RULES = [
  ['check:ci', /\bcheck:ci\b/i],
  ['test', /ovd-run-tests|TEST_CMD|\bnpm test\b|\bpytest\b|\bbun test\b|test-trace/i],
  ['check:local', /TYPECHECK|RESIDUAL|comm -23|ovd-resolve-base|\bwc -l\b|\brg -c\b/],
  ['proof', /\bLean\b|\bproof\b|Proven|\/qa-check/i],
];

export function deriveClass(task) {
  const text = task.block.join('\n').replace(/<!--[\s\S]*?-->/g, '');
  for (const [cls, re] of CLASS_RULES) if (re.test(text)) return cls;
  const files = [...text.matchAll(/[\w./-]+\.[A-Za-z]\w*/g)].map(m => m[0]);
  if (files.length && files.every(f => /\.mdx?$/i.test(f))) return 'docs';
  return 'code';
}

export function classesPath(changeDir) { return path.join(changeDir, '.task-classes.json'); }

export function readClasses(changeDir) {
  const p = classesPath(changeDir);
  if (!fs.existsSync(p)) return null;
  try {
    const snap = JSON.parse(fs.readFileSync(p, 'utf8'));
    return snap && typeof snap.classes === 'object' ? snap : null;
  } catch { return null; }
}

// Единственный писатель .task-classes.json. Вызывается строго из --lock-classes.
export function lockClasses(changeDir) {
  const tasksPath = path.join(changeDir, 'tasks.md');
  if (!fs.existsSync(tasksPath)) {
    console.error(`FAIL [task-classes]: no tasks.md in ${changeDir}`);
    return null;
  }
  const tasks = parseTasks(fs.readFileSync(tasksPath, 'utf8'));
  const classes = {};
  for (const t of tasks) classes[t.id] = deriveClass(t);
  const snap = { locked_at: new Date().toISOString(), classes };
  fs.writeFileSync(classesPath(changeDir), JSON.stringify(snap, null, 2) + '\n');
  // Снимок обязан попасть в индекс (гейт читает его из рабочего дерева, но чистота
  // коммита требует явного стейджинга — escape-hatch-контракт, guide/05a Шаг 8).
  try {
    const rel = path.relative(process.cwd(), classesPath(changeDir));
    const staged = execFileSync('git', ['diff', '--cached', '--name-only'], { encoding: 'utf8' })
      .split('\n').includes(rel);
    if (!staged) console.warn(`WARN [task-classes]: ${rel} written but not staged — git add it together with the change`);
  } catch {}
  return snap;
}

// Разница замороженного снимка и текущей классификации → reclassified[].
// Легальный пересмотр: запись причины в evidence/index.json (ovd-receipts --reclassified)
// и повторный --lock-classes — только так снимок обновляется.
export function checkClasses(changeDir, tasks) {
  const snap = readClasses(changeDir);
  if (!snap) {
    return [{ task: '*', reason: 'no .task-classes.json — run: node scripts/ovd/hooks/ovd-validate-review.mjs --lock-classes' }];
  }
  const out = [];
  const byId = new Map(tasks.map(t => [t.id, t]));
  for (const t of tasks) {
    const derived = deriveClass(t);
    const locked = snap.classes[t.id];
    if (locked === undefined) out.push({ task: t.id, reason: 'task absent in locked snapshot' });
    else if (locked !== derived) out.push({ task: t.id, reason: `class changed after lock: ${locked} -> ${derived}` });
  }
  for (const id of Object.keys(snap.classes)) {
    if (!byId.has(id)) out.push({ task: id, reason: 'locked task removed from tasks.md' });
  }
  return out;
}

export function validateGateFields(changeDir, tasks) {
  const errors = [];
  let proposal = '';
  try { proposal = fs.readFileSync(path.join(changeDir, 'proposal.md'), 'utf8'); } catch {}
  for (const t of tasks) {
    const text = t.block.join('\n');
    if (/\bgate:rollout\b/.test(text) && !/deploy[- _]gate|rollout/i.test(proposal)) {
      errors.push({ task: t.id, reason: 'gate:rollout without deploy-gate reference in proposal.md' });
    }
    for (const m of text.matchAll(/\bdeferred:([^\s`,;]*)/g)) {
      const id = (m[1] || '').replace(/^['"`]|['"`]$/g, '');
      if (!id) errors.push({ task: t.id, reason: 'deferred: with empty follow-up id' });
    }
  }
  return errors;
}

// Критичность задачи — ЯВНЫЙ тег `critical: true` (в HTML-комментарии строки или в тексте
// задачи), а не поиск по ключевым словам. Ключевые слова — только предупреждающая эвристика
// (ложные срабатывания на prose типа "money"); источник истины — тег.
export function criticalTasks(tasks) {
  return tasks.filter(t => /\bcritical:\s*true\b/i.test(t.block.join('\n'))).map(t => t.id);
}

export function criticalKeywordHints(tasks) {
  const hints = [];
  for (const t of tasks) {
    if (/\bcritical:\s*true\b/i.test(t.block.join('\n'))) continue;
    if (/\b(deny|rollback|money)\b/i.test(t.block.join('\n'))) {
      hints.push({ task: t.id, reason: 'keyword hint: deny|rollback|money — consider critical: true' });
    }
  }
  return hints;
}
