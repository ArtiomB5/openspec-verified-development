import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

// Как в ovd-validate-review.mjs / ovd-check-ast-rules.mjs: сверяем cwd с корнем репозитория.
// Без этого из подкаталога монорепо относительные пути не найдются, и скрипт молча
// завершится с exit 0 вместо проверки (ложный зелёный результат в CI).
let topLevel = '';
try {
  topLevel = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
} catch {}
try { if (topLevel) topLevel = fs.realpathSync(topLevel); } catch {}   // cwd может быть через симлинк (/tmp -> /private/tmp)
let cwdReal = process.cwd();
try { cwdReal = fs.realpathSync(cwdReal); } catch {}
if ((topLevel && topLevel !== cwdReal) || (!fs.existsSync('openspec') && !fs.existsSync('.git'))) {
  console.error('FAIL: run ovd-check-proofs.mjs from the repository root');
  process.exit(1);
}

const ROOT = 'openspec/proofs';
if (!fs.existsSync(ROOT)) process.exit(0);
const mods = fs.readdirSync(ROOT, { withFileTypes: true })
  .filter(e => e.isDirectory())
  .map(e => e.name)
  .sort();
if (mods.length === 0) process.exit(0);

let failed = false;
const fail = (msg) => { console.error(msg); failed = true; };
const warn = (msg) => console.warn(msg);
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const REF_RE = /<!--\s*ovd-proof:([\s\S]*?)-->/g;
const REG_PATH = 'docs/third-party-skills.md';
const REG_KEYS = ['lean-toolchain', 'semantics', 'breeze-lean'];
const registry = fs.existsSync(REG_PATH)
  ? Object.fromEntries([...fs.readFileSync(REG_PATH, 'utf8')
      .matchAll(new RegExp(`^\\s*(${REG_KEYS.join('|')})\\s*=\\s*(\\S+)\\s*$`, 'gm'))]
      .map(([, k, v]) => [k, v]))
  : {};
const filled = (v) => Boolean(v) && !v.startsWith('<');

for (const mod of mods) {
  const dir = path.join(ROOT, mod);
  const files = fs.readdirSync(dir);
  const missing = [];
  if (!fs.existsSync(path.join(dir, 'INPUT.md'))) missing.push('INPUT.md');
  if (!fs.existsSync(path.join(dir, 'REPORT.md'))) missing.push('REPORT.md');

  // Запрещённые артефакты сборки/replay ищем рекурсивно: слепок может содержать подкаталоги,
  // и вложенный .lake/ либо replay.c обязаны быть видны гейту (не только верхний уровень).
  const forbidden = [];
  const scanForbidden = (d, rel) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const relPath = rel ? `${rel}/${e.name}` : e.name;
      if (e.name === '.lake' || e.name === 'lake-packages' || e.name === 'difftest' ||
          /^replay([_.].*)?$/.test(e.name)) {   // replay.*, replay_wp.*, replay_sc.*
        forbidden.push(relPath);
      }
      // В уже запрещённый каталог сборки не заходим — он сам уже добавлен в forbidden.
      if (e.isDirectory() && !['.lake', 'lake-packages', 'difftest'].includes(e.name)) {
        scanForbidden(path.join(d, e.name), relPath);
      }
    }
  };
  scanForbidden(dir, '');
  if (forbidden.length) fail(`FAIL [proof-audit ${mod}]: forbidden artifact(s): ${forbidden.join(', ')}`);

  const inputPath = path.join(dir, 'INPUT.md');
  if (!fs.existsSync(inputPath)) {
    if (missing.length) fail(`FAIL [proof-audit ${mod}]: missing required artifact(s): ${missing.join(', ')}`);
    continue;
  }
  const refs = [...fs.readFileSync(inputPath, 'utf8').matchAll(REF_RE)].map(m => {
    const attrs = {};
    for (const kv of m[1].trim().split(/\s+/)) {
      const i = kv.indexOf('=');
      if (i > 0) attrs[kv.slice(0, i)] = kv.slice(i + 1);
    }
    return attrs;
  });
  // Обязательные артефакты зависят от lane (состав закреплён в code-proof: BREEZE.md/FLIGHT.md):
  // INPUT.md/REPORT.md общие, breeze даёт Verify*.lean/LEDGER*.md, flight — TRUST.md.
  const lanes = new Set(refs.map(r => r.lane));
  if (lanes.has('breeze')) {
    if (!files.some(f => /^Verify.*\.lean$/.test(f))) missing.push('Verify*.lean');
    if (!files.some(f => /^LEDGER.*\.md$/.test(f))) missing.push('LEDGER*.md');
  }
  if (lanes.has('flight')) {
    if (!fs.existsSync(path.join(dir, 'TRUST.md'))) missing.push('TRUST.md');
  }
  if (missing.length) fail(`FAIL [proof-audit ${mod}]: missing required artifact(s): ${missing.join(', ')}`);
  if (refs.length === 0) {
    fail(`FAIL [proof-audit ${mod}]: INPUT.md has no ovd-proof directive`);
    continue;
  }
  const missingKeys = REG_KEYS.filter(k => !filled(registry[k]));
  if (missingKeys.length) warn(`WARN [proof-drift ${mod}]: registry key(s) missing in ${REG_PATH}: ${missingKeys.join(', ')} — drift checks skipped`);
  for (const ref of refs) {
    const required = ['source', 'sha256', 'lane', 'toolchain', 'pins'];
    if (ref.lane === 'breeze') required.push('semantics', 'frozen');
    if (ref.lane === 'flight') required.push('pinned');
    const absent = required.filter(k => !filled(ref[k]));
    if (absent.length) {
      fail(`FAIL [proof-audit ${mod}]: ovd-proof directive missing attribute(s): ${absent.join(', ')}`);
      continue;
    }
    if (ref.lane !== 'breeze' && ref.lane !== 'flight') {
      fail(`FAIL [proof-audit ${mod}]: unknown lane: ${ref.lane}`);
      continue;
    }
    if (ref.lane === 'breeze' && !['wp', 'sc', 'wp,sc'].includes(ref.semantics)) {
      fail(`FAIL [proof-audit ${mod}]: unknown semantics: ${ref.semantics}`);
      continue;
    }
    if (ref.lane === 'breeze') {
      // frozen=<hash> обязан совпадать с хешем заморозки, а не быть просто непустым:
      // иначе INPUT.md принимал бы любое значение (frozen=COMPLETELY_WRONG -> exit 0).
      // Берём ПОСЛЕДНИЙ `frozen:` из каждого LEDGER*.md: breeze-freeze дописывает новый хеш
      // под `## Frozen` при правке области, и чекер апстрима берёт именно последний
      // (снапшот BREEZE.md:87 «The checker adopts the last hash»).
      const ledgerFiles = files.filter(f => /^LEDGER.*\.md$/.test(f));
      const frozenHashes = new Set();
      for (const lf of ledgerFiles) {
        const matches = [...fs.readFileSync(path.join(dir, lf), 'utf8').matchAll(/^frozen:\s*(\S+)\s*$/gm)];
        if (matches.length) frozenHashes.add(matches[matches.length - 1][1]);
      }
      if (frozenHashes.size === 0) {
        fail(`FAIL [proof-audit ${mod}]: no "frozen: <hash>" line under "## Frozen" in ${ledgerFiles.join(', ') || 'LEDGER*.md'} — cannot verify frozen=${ref.frozen}`);
      } else if (!frozenHashes.has(ref.frozen)) {
        fail(`FAIL [proof-audit ${mod}]: INPUT.md frozen=${ref.frozen} does not match the latest frozen hash in ${ledgerFiles.join(', ')} (${[...frozenHashes].join(', ')})`);
      }
    }
    const { source, sha256: expected } = ref;
    if (source.includes('\\') || path.isAbsolute(source) || source.split('/').includes('..')) {
      fail(`FAIL [proof-audit ${mod}]: source must be a repo-relative POSIX path: ${source}`);
      continue;
    }
    if (!fs.existsSync(source)) {
      fail(`FAIL [proof-audit ${mod}]: source not found: ${source}`);
      continue;
    }
    const actual = sha256(source);
    if (actual !== expected.toLowerCase()) {
      fail(`FAIL [proof-stale ${mod}]: ${source} changed (expected ${expected}, got ${actual})`);
    }
    if (filled(registry['lean-toolchain']) && filled(ref.toolchain) && ref.toolchain !== registry['lean-toolchain']) {
      fail(`FAIL [proof-drift ${mod}]: lean-toolchain ${ref.toolchain} != docs/third-party-skills.md ${registry['lean-toolchain']}`);
    }
    const pinKey = ref.lane === 'flight' ? 'semantics' : 'breeze-lean';
    if (filled(registry[pinKey]) && filled(ref.pins) && ref.pins !== registry[pinKey]) {
      fail(`FAIL [proof-drift ${mod}]: ${pinKey} ${ref.pins} != docs/third-party-skills.md ${registry[pinKey]}`);
    }
  }
}
if (failed) process.exit(1);
