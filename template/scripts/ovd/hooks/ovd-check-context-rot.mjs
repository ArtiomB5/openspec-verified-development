import fs from 'node:fs';
import path from 'node:path';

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
