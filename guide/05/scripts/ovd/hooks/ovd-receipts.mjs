// Квитанции проверки (P2/P6) и сборка task-state (P1) для --task-state валидатора.
//
// Честная граница защиты (P2): evidence/index.json — локальный append-only журнал,
// который пишет тот же агент/скрипт в ту же ФС. nonce (randomUUID) ловит ХАЛАТНОСТЬ —
// копипаст старой квитанции, пересекание задач, — но НЕ подделку. Независимость
// исполнения дают CI-слой и аудит: ovd-verify-run.mjs (P8) и ovd-audit-reexec.mjs (P9)
// перезапускают команды вне доверия к локальному журналу.
//
// inputs_hash (P6) — per-task scope: файлы самой задачи (backtick-пути блока + колонки
// Coverage Map её REQ + specs-файлы этих REQ), а НЕ весь targets.txt/specs/**: правка
// чужой задачи не инвалидирует тяжёлые квитанции. Удалённые файлы и glob раскрываются
// безопасно (existsSync + fs.globSync), все пути нормализуются к корню репозитория.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import {
  parseTasks, readClasses, checkClasses, validateGateFields,
  parseCoverageMap, criticalTasks, criticalKeywordHints,
} from './ovd-task-classes.mjs';
import { recountNumbers, recountDiff } from './ovd-recount.mjs';
import { checkReferences } from './ovd-references.mjs';

export function repoRoot() {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  } catch { return process.cwd(); }
}

function sha256(text) { return crypto.createHash('sha256').update(text).digest('hex'); }

// specs/<cap>/spec.md: REQ-ID заголовка → путь спеки (scope квитанции включает релевантные specs)
export function buildSpecIndex(changeDir) {
  const idx = new Map();
  const specsDir = path.join(changeDir, 'specs');
  if (!fs.existsSync(specsDir)) return idx;
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full); continue; }
      if (!e.name.endsWith('.md')) continue;
      const text = fs.readFileSync(full, 'utf8');
      for (const m of text.matchAll(/^###\s+Requirement:\s*(REQ-[A-Z0-9]+(?:-[A-Z0-9]+)*)\b/gm)) {
        idx.set(m[1], path.relative(repoRoot(), full));
      }
    }
  };
  walk(specsDir);
  return idx;
}

function fileTokens(text) {
  const toks = new Set();
  for (const m of text.matchAll(/`([^`\n]+)`/g)) toks.add(m[1].trim());
  for (const m of text.matchAll(/[\w][\w./-]*\/[\w./-]+/g)) toks.add(m[0]);
  return toks;
}

function expandToFiles(tok, root) {
  const clean = tok.replace(/^\*\*|\*\*$/g, '').replace(/:\d+(?:-\d+)?$/, '');
  if (!clean || clean.startsWith('<') || /:\/\//.test(clean) || !clean.includes('/')) return [];
  const abs = path.resolve(root, clean);
  if (fs.existsSync(abs)) return fs.statSync(abs).isFile() ? [abs] : [];
  if (/[?*]/.test(clean) && typeof fs.globSync === 'function') {
    try { return fs.globSync(abs).filter(p => fs.statSync(p).isFile()); } catch { return []; }
  }
  return []; // удалённый/несуществующий путь: НЕ читаем (guard против crash на delete/REMOVED)
}

// Файлы области задачи → inputs_hash. Пустая область — стабильный маркер (не падение).
export function inputsHash(changeDir, task, specIndex, root = repoRoot()) {
  const files = new Set();
  const text = task.block.join('\n').replace(/<!--[\s\S]*?-->/g, '');
  // Идентичность собственного change (активный каталог или archive/[date-]<id>/ — одно и то
  // же): токены вида `openspec/changes/<id>/…` переписываются в ФАКТИЧЕСКИЙ changeDir до
  // резолва, а пути в хеш-области канонизируются в `<change>/…`. Иначе после архивации
  // ссылка на `…/<id>/targets.txt` исчезает из области и задача «протухает» без изменения
  // входов (проверено прогоном guide/06 §6.2: задача 2.1 давала stale на закрытом архиве).
  const selfName = path.basename(path.resolve(changeDir)).replace(/^\d{4}-\d{2}-\d{2}-/, '');
  const selfEsc = selfName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const selfDirRe = new RegExp('^openspec/changes/(?:archive/(?:\\d{4}-\\d{2}-\\d{2}-)?' + selfEsc + '|' + selfEsc + ')(/|$)');
  const changeRel = path.relative(root, path.resolve(changeDir)).split(path.sep).join('/') + '/';
  const resolveTok = (tok) => (selfDirRe.test(tok) ? changeRel + tok.replace(selfDirRe, '') : tok);
  for (const tok of fileTokens(text)) for (const f of expandToFiles(resolveTok(tok), root)) files.add(f);
  const reqs = new Set([...text.matchAll(/REQ-[A-Z0-9]+(?:-[A-Z0-9]+)*/g)].map(m => m[0]));
  for (const row of parseCoverageMap(fs.readFileSync(path.join(changeDir, 'tasks.md'), 'utf8'))) {
    if (!reqs.has(row.req)) continue;
    for (const cell of [row.codeFile, row.testProof]) for (const f of expandToFiles(resolveTok(cell), root)) files.add(f);
    const spec = specIndex.get(row.req);
    if (spec) files.add(path.resolve(root, spec));
  }
  // Бухгалтерия самого change исключена из области: её пишут те же команды, которым
  // служит квитанция. Иначе задача, упомянувшая `evidence/index.json` (например «журнал
  // застейджены»), инвалидирует собственную квитанцию — запись её же меняет хеш, и
  // `--task-state` навсегда остаётся `stale` (тупик найден прогоном guide/06 §6.1).
  // Сюда же tasks.md: тик чекбокса правит файл, на который ссылка может указывать.
  // Пути собственного change канонизируются в `<change>/…` перед хешированием: активный
  // каталог и перенесённый в `archive/[date-]<id>/` дают один хеш. Без этого архивация
  // легально закрытого change превращает каждую его квитанцию в `stale` (проверено
  // прогоном guide/06 §6.2: A/C-сценарии archive-гейта), а «записать заново» для
  // архива — уже недопустимое действие. selfName/selfEsc — из шапки функции.
  const selfRe = new RegExp('^openspec/changes/(?:archive/(?:\\d{4}-\\d{2}-\\d{2}-)?' + selfEsc + '/' + '|' + selfEsc + '/)(.*)$');
  const isBookkeeping = (inner) =>
    inner.startsWith('evidence/') || inner === '.task-classes.json' || inner === 'tasks.md';
  const entries = new Map();
  for (const f of files) {
    const real = path.relative(root, f).split(path.sep).join('/');
    const m = real.match(selfRe);
    if (m && isBookkeeping(m[1])) continue;
    const canon = m ? '<change>/' + m[1] : real;
    if (!entries.has(canon)) entries.set(canon, real);
  }
  const parts = [...entries.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const body = parts.map(([canon, real]) => {
    const abs = path.resolve(root, real);
    return canon + ':' + (fs.existsSync(abs) ? sha256(fs.readFileSync(abs)) : 'DELETED');
  }).join('\n');
  return sha256('scope-v2\n' + body + '\nfiles=' + parts.length);   // v2: канонизация <change>/ для archive-переносов
}

export function receiptsPath(changeDir) { return path.join(changeDir, 'evidence', 'index.json'); }

export function loadReceipts(changeDir) {
  const p = receiptsPath(changeDir);
  if (!fs.existsSync(p)) return [];
  try {
    const arr = JSON.parse(fs.readFileSync(p, 'utf8'));
    return Array.isArray(arr) ? arr : [];
  } catch {
    console.warn(`WARN [receipts]: ${p} is not a valid JSON array — treated as empty`);
    return [];
  }
}

export function appendReceipt(changeDir, receipt) {
  const p = receiptsPath(changeDir);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const arr = loadReceipts(changeDir);
  arr.push(receipt);
  fs.writeFileSync(p, JSON.stringify(arr, null, 2) + '\n');
  return receipt;
}

// Нормализованный результат прогона для сравнения в audit (P9): код возврата + fail-set,
// без timestamp/PID/порядка/ANSI — сырой stdout сравнивать нельзя (ложные mismatch).
export function normalizeRunResult(exitCode, traceFile = 'test-trace.jsonl') {
  const failed = [];
  if (fs.existsSync(traceFile)) {
    for (const line of fs.readFileSync(traceFile, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const r = JSON.parse(line);
        if (r.status === 'FAIL') failed.push(String(r.test_id));
      } catch {}
    }
  }
  return { exit_code: exitCode, failed: failed.sort() };
}

export function verifyReceipts(changeDir, tasks, classes, receipts, specIndex, root = repoRoot()) {
  const missing = [];
  const stale = [];
  for (const t of tasks) {
    if (!t.checked) continue;
    const cls = classes?.classes?.[t.id] ?? 'code';
    if (cls === 'docs') continue;
    // Валидны локальные (--record) и CI (--verify-run) квитанции; type:'audit' — записи
    // расхождений аудита, они верификацией не считаются.
    const all = receipts.filter(r => r.task === t.id && r.type !== 'audit');
    // Считается ПОСЛЕДНЯЯ запись, а не последняя успешная: прежний фильтр пропускал change,
    // где агент писал зелёную квитанцию, а свежий прогон той же задачи падал (дрейф границ,
    // упавший тест) — журнал выглядел «проверено», хотя последнее наблюдение было красным.
    // Красная квитанция fail-to-pass легитимна только как исходная: её перекрывает зелёная
    // запись той же задачи ниже (проверка наличия красного следа — в failToPassCheck).
    const last = all[all.length - 1];
    if (!last || Number(last.exit_code) !== 0) {
      missing.push({
        task: t.id,
        reason: !last ? 'no receipt in evidence/index.json'
          : `latest receipt failed (exit ${last.exit_code}) — re-record after the fix: ${last.command || ''}`.trim(),
      });
      continue;
    }
    if (last.inputs_hash !== inputsHash(changeDir, t, specIndex, root)) {
      stale.push({ task: t.id, reason: 'inputs_hash changed since receipt — re-record' });
    }
  }
  return { missing, stale };
}

// TDAD (AGENTS.md rule 6, guide/06 §6.0.1): задача, объявленная как «падающий fail-to-pass
// регресс», обязана оставить красный след в журнале квитанций. Без этого порядок «сначала
// упавший тест, потом правка» оставался обещанием в прозе: test-trace.jsonl гит-игнорируется,
// а зелёная квитанция не отличает «тест был красным» от «тест написал сразу passing».
export function failToPassCheck(tasks, receipts) {
  const out = [];
  for (const t of tasks) {
    if (!/fail-to-pass/i.test(t.block.join('\n'))) continue;
    const red = receipts.filter(r => r.task === t.id && r.type !== 'audit' &&
      (Number(r.exit_code) !== 0 || r.expected_fail === true));
    if (!red.length) {
      out.push({ task: t.id, reason: 'fail-to-pass задача без красной квитанции — запишите падающий прогон: ovd-receipts.mjs --record --expect-fail --command \'<argv>\'' });
    }
  }
  return out;
}

// Единая точка сборки JSON-контракта --task-state (общие соглашения плана).
// Все массивы ошибок — объекты {task, reason, ...} (P7).
export function buildTaskState(changeDir, { root = repoRoot(), verifyCi = false } = {}) {
  const tasksPath = path.join(changeDir, 'tasks.md');
  const raw = fs.existsSync(tasksPath) ? fs.readFileSync(tasksPath, 'utf8') : '';
  const tasks = parseTasks(raw);
  const open = tasks.filter(t => !t.checked).map(t => t.id);
  const classes = readClasses(changeDir);
  const receipts = loadReceipts(changeDir);
  const specIndex = buildSpecIndex(changeDir);

  const { missing, stale } = verifyReceipts(changeDir, tasks, classes, receipts, specIndex, root);
  const reclassified = checkClasses(changeDir, tasks);
  const brokenRefs = checkReferences(changeDir, { root });
  const recount = recountNumbers(changeDir, { root });
  const recountDiffOut = recountDiff(recount.results, receipts);
  const gate = validateGateFields(changeDir, tasks);
  const failToPass = failToPassCheck(tasks, receipts);
  // В audit_mismatch попадают только блокирующие расхождения перезапуска (P9).
  // Журнальные записи escape-hatch ({type:'audit', reason:'reclassified: …'}) — история,
  // не ошибка: иначе легальный пересмотр класса навсегда блокировал бы ready.
  const auditMismatch = receipts
    .filter(r => r.type === 'audit' && /audit_reexec_mismatch/.test(r.reason || ''))
    .map(r => ({ task: r.task, reason: r.reason }));
  const warnings = [...recount.warnings, ...criticalKeywordHints(tasks)];

  const integrityClean =
    !missing.length && !stale.length && !brokenRefs.length && !reclassified.length &&
    !recountDiffOut.length && !gate.length && !auditMismatch.length && !failToPass.length;

  const state = {
    ready: open.length === 0 && integrityClean,
    open,
    missing_receipt: missing,
    stale,
    broken_refs: brokenRefs,
    reclassified,
    recount_diff: recountDiffOut,
    audit_mismatch: auditMismatch,
    fail_to_pass: failToPass,
    gate,
    warnings,
    critical: criticalTasks(tasks),
  };
  if (verifyCi) state.ci_runs = ciRunCheck(receipts);
  return state;
}

// --verify-ci: проверка run_id квитанций через gh. Вне флага gh НЕ вызывается
// (оффлайн-прогоны и скорость pre-commit, P8).
function ciRunCheck(receipts) {
  const withRun = receipts.filter(r => r.run_id);
  const out = [];
  for (const r of withRun) {
    try {
      const j = execFileSync('gh', ['run', 'view', String(r.run_id), '--json', 'conclusion,status',
        '--jq', '{conclusion,status}'], { encoding: 'utf8', timeout: 20000 });
      const parsed = JSON.parse(j);
      out.push({ task: r.task, run_id: r.run_id, conclusion: parsed.conclusion, status: parsed.status });
    } catch (e) {
      out.push({ task: r.task, run_id: r.run_id, conclusion: 'unknown', status: 'gh-error' });
    }
  }
  return out;
}

// ── Record CLI (единственный легальный способ создать локальную квитанцию) ──
// node scripts/ovd/hooks/ovd-receipts.mjs --change <id> --task <t> --record --command '<argv...>'
// node scripts/ovd/hooks/ovd-receipts.mjs --change <id> --task <t> --record --expect-fail --command '<argv...>'
// node scripts/ovd/hooks/ovd-receipts.mjs --change <id> --task <t> --reclassified --reason '<text>'
function cliMain() {
  const argv = process.argv.slice(2);
  const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : ''; };
  const changeId = opt('--change');
  const task = opt('--task');
  if (!changeId || !task) {
    console.error('FAIL: --change <id> and --task <task-id> required');
    process.exit(1);
  }
  // Тот же порядок разрешения, что в ovd-validate-review.mjs: после переноса change в
  // archive/ журнал квитанций продолжает жить в его каталоге (иначе `--record` падал бы на
  // отсутствующем tasks.md, а escape-hatch для уже закрытой работы был бы недоступен).
  let changeDir = path.join('openspec', 'changes', changeId);
  if (!fs.existsSync(changeDir)) {
    const archiveRoot = path.join('openspec', 'changes', 'archive');
    for (const cand of [path.join(archiveRoot, changeId), ...((fs.existsSync(archiveRoot) && fs.readdirSync(archiveRoot)) || [])
      .filter(d => d.endsWith('-' + changeId)).map(d => path.join(archiveRoot, d))]) {
      if (fs.existsSync(path.join(cand, 'tasks.md'))) { changeDir = cand; break; }
    }
  }
  if (!fs.existsSync(changeDir)) { console.error(`FAIL: change not found: ${changeDir}`); process.exit(1); }

  if (argv.includes('--reclassified')) {
    const reason = opt('--reason');
    if (!reason) { console.error('FAIL: --reclassified requires --reason'); process.exit(1); }
    const rec = appendReceipt(changeDir, {
      task, type: 'audit', nonce: crypto.randomUUID(), reason: `reclassified: ${reason}`,
      inputs_hash: null, exit_code: 0, timestamp: new Date().toISOString(),
    });
    console.log(JSON.stringify(rec));
    return;
  }

  if (argv.includes('--record')) {
    const command = opt('--command');
    if (!command) { console.error('FAIL: --record requires --command'); process.exit(1); }
    // --expect-fail: красная квитанция для fail-to-pass (TDAD, guide/06 §6.0.1). Падающий
    // прогон раньше жил только в git-игнорируемом test-trace.jsonl, поэтому требование
    // «сначала падающий тест» post factum не проверялось вообще.
    const expectFail = argv.includes('--expect-fail');
    // Команду передаёт ОПАРАТОР (argv), шелл не используется: bin+args из tokenize.
    const tokens = command.trim().split(/\s+/);
    let exitCode;
    let stdout = '';
    try {
      stdout = execFileSync(tokens[0], tokens.slice(1), { encoding: 'utf8', shell: false, timeout: 15 * 60 * 1000 });
      exitCode = 0;
    } catch (e) {
      exitCode = e.status ?? 1;
      stdout = typeof e.stdout === 'string' ? e.stdout : '';
    }
    process.stdout.write(stdout);
    if (expectFail && exitCode === 0) {
      console.error(`FAIL: --expect-fail требует ненулевого кода возврата (red-квитанция fail-to-pass) — команда "${command}" прошла; снимите флаг или почините тест`);
      process.exit(1);
    }
    const root = repoRoot();
    const tasks = parseTasks(fs.readFileSync(path.join(changeDir, 'tasks.md'), 'utf8'));
    const t = tasks.find(x => x.id === task);
    if (!t) { console.error(`FAIL: task ${task} not found in ${changeDir}/tasks.md`); process.exit(1); }
    const result = normalizeRunResult(exitCode);
    const out = result;
    const vm = stdout.match(/(\d+)/);
    out.value = vm ? Number(vm[1]) : null;
    const rec = appendReceipt(changeDir, {
      task, nonce: crypto.randomUUID(), inputs_hash: inputsHash(changeDir, t, buildSpecIndex(changeDir), root),
      command, exit_code: exitCode, result: out, run_id: process.env.GITHUB_RUN_ID || null,
      timestamp: new Date().toISOString(), ...(expectFail ? { expected_fail: true } : {}),
    });
    console.log(JSON.stringify(rec));
    return;
  }
  console.error('FAIL: nothing to do — pass --record --command ... or --reclassified --reason ...');
  process.exit(1);
}

// Сравнение через realpath: хуки подключаются симлинками (core.hooksPath / .git/hooks),
// argv[1] сохраняет symlink-путь, а import.meta.url — уже реальный файл модуля.
let invokedDirectly = false;
try {
  invokedDirectly = process.argv[1] &&
    fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url));
} catch {}
if (invokedDirectly) cliMain();
