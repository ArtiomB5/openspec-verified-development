import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const rulesDir = 'openspec/ast-rules';
if (!fs.existsSync(rulesDir)) process.exit(0);

const files = fs.readdirSync(rulesDir).filter(f => f.endsWith('.yml') || f.endsWith('.yaml'));
for (const file of files) {
  const rulePath = path.join(rulesDir, file);
  const severities = [...fs.readFileSync(rulePath, 'utf8').matchAll(/^\s*severity:\s*([A-Za-z_]+)\s*$/gm)].map(m => m[1].toLowerCase());
  if (severities.some(s => s !== 'hint')) {
    console.error(`FAIL [ast-rule ${file}]: only severity: hint is allowed (error/warning make ast-grep exit non-zero on matches); found: ${severities.join(', ')}`);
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
  if (matches.length === 0) {
    console.error(`DRIFT [ast-rule ${file}]: rule matched 0 symbols in code (check symbol or files: filter)`);
    process.exit(1);
  }
}
