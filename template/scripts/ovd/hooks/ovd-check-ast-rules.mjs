import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = new Set(process.argv.slice(2));
const strictMode = args.has('--strict') || (!args.has('--warn') && Boolean(process.env.CI));
let hasDrift = false;
const reportDrift = (msg) => {
  if (strictMode) {
    console.error(`DRIFT ${msg}`);
    hasDrift = true;
    return;
  }
  console.warn(`WARN ${msg}`);
};

const rulesDir = 'openspec/ast-rules';
if (!fs.existsSync(rulesDir)) process.exit(0);

const files = fs.readdirSync(rulesDir).filter(f => f.endsWith('.yml') || f.endsWith('.yaml'));
for (const file of files) {
  const rulePath = path.join(rulesDir, file);
  const ruleContent = fs.readFileSync(rulePath, 'utf8');
  const severities = [...ruleContent.matchAll(/^\s*severity:\s*['"]?([A-Za-z_]+)['"]?\s*$/gm)].map(m => m[1].toLowerCase());
  if (severities.some(s => s !== 'hint')) {
    console.error(`FAIL [ast-rule ${file}]: only severity: hint is allowed (severity: error makes ast-grep scan exit non-zero on matches and breaks drift reporting; warning/info exit 0 but are skipped by consumers of --json); found: ${severities.join(', ')}`);
    process.exit(1);
  }
  let out;
  try {
    out = execFileSync('ast-grep', ['scan', '--rule', rulePath, '--json=compact'], {
      encoding: 'utf8',
      shell: process.platform === 'win32'
    });
  } catch (e) {
    if (e.code === 'ENOENT') {
      console.error('FAIL: ast-grep not found in PATH (install via brew install ast-grep or npm i -g @ast-grep/cli)');
      process.exit(1);
    }
    const stdout = typeof e.stdout === 'string' ? e.stdout.trim() : '';
    if (!stdout.startsWith('[')) {
      console.error(`FAIL [ast-rule ${file}]: ast-grep error (exit ${e.status ?? 'unknown'}): ${e.message}`);
      process.exit(1);
    }
    out = e.stdout;
  }
  let matches;
  try {
    matches = JSON.parse(out.trim() || '[]');
  } catch (e) {
    console.error(`FAIL [ast-rule ${file}]: invalid JSON from ast-grep: ${e.message}`);
    process.exit(1);
  }
  // Конвенция негативного правила: имя файла forbid-*.yml ИЛИ строка-комментарий "# max_matches: 0".
  // Это маркер для этого скрипта, а не поле rule-schema ast-grep.
  const isNegativeRule = /^#\s*max_matches:\s*0\s*$/m.test(ruleContent) || file.startsWith('forbid-');
  if (isNegativeRule) {
    if (matches.length > 0) {
      reportDrift(`[ast-rule ${file}]: forbidden pattern still has ${matches.length} occurrence(s)`);
    }
  } else if (matches.length === 0) {
    reportDrift(`[ast-rule ${file}]: rule matched 0 symbols in code (check symbol or files: filter)`);
  }
}

if (hasDrift) process.exit(1);
