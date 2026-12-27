import fs from 'node:fs';
import path from 'node:path';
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
  console.error('FAIL: run ovd-check-context-rot.mjs from the repository root');
  process.exit(1);
}

const ignoredPrefixes = ['specs/', '.tmp/'];
const knownRoots = ['./', '.agents/', '.qwen/', '.claude/', '.cursor/', 'openspec/', 'scripts/', 'src/', 'tests/', 'docs/'];
const fileExtRe = /\.(md|mjs|cjs|js|ts|tsx|sh|yml|yaml|json|xsd|xml|env|py|go|rs|toml)$/i;

const seenReal = new Set(); // симлинк QWEN.md -> AGENTS.md не должен дублировать предупреждения
for (const file of ['AGENTS.md', 'CLAUDE.md', 'QWEN.md']) {
  if (!fs.existsSync(file)) continue;
  let real;
  try { real = fs.realpathSync(file); } catch { continue; }
  if (seenReal.has(real)) continue;
  seenReal.add(real);
  const text = fs.readFileSync(file, 'utf8');
  for (const m of text.matchAll(/`([^`\n]+)`/g)) {
    const ref = m[1].trim();
    if (!ref || ref.startsWith('http') || ref.startsWith('/') || ref.includes('*') || ref.includes('<') || ref.includes(' ') || ref.includes('...')) continue;
    if (!ref.includes('/') || ['a/b/c', 'true/false'].includes(ref)) continue;
    const looksLikePath = knownRoots.some(p => ref.startsWith(p)) || fileExtRe.test(ref);
    if (!looksLikePath) continue;
    if (ignoredPrefixes.some(p => ref === p || ref.startsWith(p))) continue;
    if (!fs.existsSync(path.normalize(ref))) {
      console.warn(`WARN [context-rot]: missing path "${ref}" referenced in ${file}`);
    }
  }
}
