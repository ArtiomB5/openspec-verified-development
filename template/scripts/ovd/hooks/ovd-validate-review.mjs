import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function listMarkdownFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listMarkdownFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

// По agent-contract (§4.4 --all, docs/agent-contract.md): load-invalid change contributes
// { changeName, status:[diagnostics] } (no artifacts array), the sweep continues and exits 1
// with a valid envelope on stdout. Ненулевой exit ≠ поломка CLI (кроме ENOENT).
function getStatusAll() {
  let raw;
  try {
    raw = execFileSync('openspec', ['status', '--all', '--json'], {
      encoding: 'utf8',
      shell: process.platform === 'win32'
    });
  } catch (e) {
    if (e.code === 'ENOENT') {
      console.error('FAIL: openspec CLI not found in PATH');
      process.exit(1);
    }
    raw = e.stdout;
    if (!raw) {
      console.error(`FAIL: unable to run "openspec status --all --json": ${e.message}`);
      process.exit(1);
    }
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    console.error(`FAIL: unable to parse "openspec status --all --json" output: ${e.message}`);
    process.exit(1);
  }
  const changes = parsed.changes || [];
  const unreadable = changes.filter(c => !Array.isArray(c.artifacts));
  if (unreadable.length) {
    console.error(`WARN: ${unreadable.length} change(s) failed to load and are skipped: ${unreadable.map(c => c.changeName).join(', ')}`);
  }
  return changes.filter(c => Array.isArray(c.artifacts));
}

function isNonCodeFile(filePath) {
  return (
    filePath.startsWith('openspec/') ||
    filePath.startsWith('.agents/') ||
    filePath.startsWith('.qwen/') ||
    filePath.startsWith('.claude/') ||
    filePath.startsWith('.cursor/') ||
    filePath.startsWith('.github/') ||
    filePath.startsWith('docs/') ||
    ['AGENTS.md', 'CLAUDE.md', 'QWEN.md', '.gitignore', 'README.md', 'THREAT-MODEL.md', 'LICENSE'].includes(filePath)
  );
}

if (!fs.existsSync('openspec') && !fs.existsSync('.git')) {
  console.error('FAIL: run ovd-validate-review.mjs from the repository root');
  process.exit(1);
}

const changesDir = 'openspec/changes';
if (!fs.existsSync(changesDir)) process.exit(0);

let stagedFiles;
try {
  stagedFiles = execFileSync('git', ['diff', '--cached', '--name-only', '-z'], {
    encoding: 'utf8'
  }).split('\0').filter(Boolean);
} catch (e) {
  console.error(`FAIL: unable to list staged files via git (are you inside a Git repository?): ${e.message}`);
  process.exit(1);
}

const hasStagedCode = stagedFiles.some(f => !isNonCodeFile(f));

const activeStatuses = getStatusAll();
if (activeStatuses.length === 0) {
  // Fail-closed: код в индексе без активного change — незадекларированная правка
  if (hasStagedCode) {
    console.error('FAIL: staged code with no active OpenSpec change. Create one in chat (`/openspec-propose <id>`) or commit docs/artifacts separately.');
    process.exit(1);
  }
  process.exit(0);
}

const statusByName = new Map(activeStatuses.map(c => [c.changeName, c]));
const activeChanges = [...statusByName.keys()];

const explicitChange = process.env.OPENSPEC_CHANGE;
const stagedChanges = new Set(
  stagedFiles
    .map(f => f.match(/^openspec\/changes\/([^/]+)\//)?.[1])
    .filter(id => id && id !== 'archive')
);

let targetChanges = [];
if (explicitChange) {
  targetChanges = [explicitChange];
} else if (stagedChanges.size > 0) {
  targetChanges = [...stagedChanges];
} else if (hasStagedCode && activeChanges.length === 1) {
  targetChanges = [activeChanges[0]];
} else if (hasStagedCode && activeChanges.length > 1) {
  console.error(`FAIL: staged code with ${activeChanges.length} active changes (${activeChanges.join(', ')}). Set OPENSPEC_CHANGE=<id>.`);
  process.exit(1);
} else if (process.env.CI && activeChanges.length > 0) {
  targetChanges = activeChanges;
}

for (const entry of targetChanges) {
  const statusObj = statusByName.get(entry);
  const dir = path.join(changesDir, entry);
  if (!statusObj || !fs.existsSync(dir)) {
    console.error(`FAIL: change "${entry}" not found in active changes`);
    process.exit(1);
  }

  const propPath = path.join(dir, 'proposal.md');
  if (fs.existsSync(propPath)) {
    const rawParent = fs.readFileSync(propPath, 'utf8')
      .match(/^parent_epic:\s*([^#\n]+)/m)?.[1]?.trim();
    const parentEpic = rawParent?.replace(/^['"]|['"]$/g, '');
    if (parentEpic && parentEpic !== 'null') {
      const activeProp = path.join(changesDir, parentEpic, 'proposal.md');
      const archiveRoot = path.join(changesDir, 'archive');
      const esc = parentEpic.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const archRe = new RegExp(`^(\\d{4}-\\d{2}-\\d{2}-)?${esc}$`);
      const hasArchivedParent = fs.existsSync(archiveRoot) && fs.readdirSync(archiveRoot, { withFileTypes: true })
        .some(d => d.isDirectory() && archRe.test(d.name) && fs.existsSync(path.join(archiveRoot, d.name, 'proposal.md')));
      if (!fs.existsSync(activeProp) && !hasArchivedParent) {
        console.error(`FAIL [${entry}]: parent_epic "${parentEpic}" not found`);
        process.exit(1);
      }
    }
  }

  // Verify Impact Map completeness and traceability (applies to all schemas)
  const osYamlPath = path.join(dir, '.openspec.yaml');
  const skipSpecs = fs.existsSync(osYamlPath) &&
    /^skip_specs:\s*true\s*$/m.test(fs.readFileSync(osYamlPath, 'utf8'));
  const tasksPath = path.join(dir, 'tasks.md');
  if (fs.existsSync(propPath)) {
    const propText = fs.readFileSync(propPath, 'utf8');
    const impactSection = propText.match(/## Impact Map[^\n]*\n([\s\S]*?)(?:\n## |$)/)?.[1] || '';
    const requiredFiles = new Set();

    for (const line of impactSection.split('\n')) {
      if (!line.trim().startsWith('|') || line.includes(':---')) continue;
      const trimmedRow = line.trim().replace(/^\|/, '').replace(/\|$/, '');
      const cols = trimmedRow.split(/(?<!\\)\|/).map(c => c.trim());
      if (/^Target Symbol/i.test(cols[0] || '')) continue;
      if (cols.length < 5) {
        console.error(`FAIL [${entry}]: Impact Map row has ${cols.length} columns (expected 5: Symbol | File | Role | Action | Rationale)`);
        process.exit(1);
      }
      const action = cols[3].replace(/^`|`$/g, '').trim();
      if (/^(create|add|update|migrate)$/i.test(action)) {
        const fileRef = cols[1].replace(/^`|`$/g, '').replace(/:\d+(?:-\d+)?$/, '').trim();
        if (fileRef && !fileRef.startsWith('<')) requiredFiles.add(fileRef);
      }
    }

    if (requiredFiles.size === 0 && !skipSpecs) {
      console.error(`FAIL [${entry}]: Impact Map in proposal.md has no valid create/update/migrate targets`);
      process.exit(1);
    }

    if (fs.existsSync(tasksPath)) {
      const tasksText = fs.readFileSync(tasksPath, 'utf8');
      for (const reqFile of requiredFiles) {
        const escFile = reqFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const inTasks = new RegExp('(?:^|[\\s`(|])' + escFile + '(?:$|[\\s`)|,;:])', 'm').test(tasksText);
        if (!inTasks) {
          console.error(`FAIL [${entry}]: Impact Map target "${reqFile}" (create/update/migrate) is missing from tasks.md`);
          process.exit(1);
        }
      }
    }
  }

  if (skipSpecs) continue; // change без дельт (docs/tooling/refactor): exemption по skip_specs: true

  const tasksArt = (statusObj.artifacts || []).find(a => a.id === 'tasks');
  // Наличие файла первично: статус артефакта может быть blocked при существующем tasks.md
  const hasTasks = fs.existsSync(path.join(dir, 'tasks.md')) || tasksArt?.status === 'done';
  const reviewPath = path.join(dir, 'review.xml');

  if ((hasTasks || hasStagedCode) && !fs.existsSync(reviewPath)) {
    console.error(`FAIL [${entry}]: missing required review.xml`);
    process.exit(1);
  }
  if (!fs.existsSync(reviewPath)) continue;

  try {
    execFileSync('xmllint', ['--noout', '--schema', 'scripts/ovd/hooks/ovd-review.xsd', reviewPath], { stdio: 'inherit' });
  } catch (e) {
    if (e.code === 'ENOENT') {
      console.error('FAIL: xmllint not found in PATH (install libxml2-utils / libxml2)');
    } else {
      console.error(`FAIL [${entry}]: review.xml failed XSD validation against scripts/ovd/hooks/ovd-review.xsd`);
    }
    process.exit(1);
  }

  const rawXml = fs.readFileSync(reviewPath, 'utf8');
  const cleanXml = rawXml.replace(/<!--[\s\S]*?-->/g, '');
  const status = cleanXml.match(/<review\b[^>]*status=["'](READY|NEEDS_REVISION)["']/)?.[1];
  const verdict = cleanXml.match(/<verdict>(READY|NEEDS_REVISION)<\/verdict>/)?.[1];

  if (!status || status !== verdict) {
    console.error(`FAIL [${entry}]: status (${status}) != verdict (${verdict})`);
    process.exit(1);
  }
  if ((hasTasks || hasStagedCode) && verdict !== 'READY') {
    console.error(`FAIL [${entry}]: commit blocked — verdict=${verdict} (READY required)`);
    process.exit(1);
  }
  if (verdict === 'READY' && /<finding\b[^>]*\bseverity=["']CRITICAL["']/.test(cleanXml)) {
    console.error(`FAIL [${entry}]: verdict=READY is invalid when CRITICAL findings exist`);
    process.exit(1);
  }

  const reqTags = [...cleanXml.matchAll(/<requirement\b([^>]*)>/g)].map(m => m[1]);
  // Пустой review.xml — покрытие «пустотой истинно», гейт не должен пропускать такой READY
  if (verdict === 'READY' && reqTags.length === 0 && !skipSpecs) {
    console.error(`FAIL [${entry}]: verdict=READY with zero <requirement> elements (vacuous coverage); changes without spec deltas must set skip_specs: true`);
    process.exit(1);
  }
  // Defensive-дубликат XSD-капа (top-level finding maxOccurs=2): считаем findings вне <requirement>
  {
    const reqRe = /<requirement\b[^>]*\/>|<requirement\b[\s\S]*?<\/requirement>/g;
    let reqEnd = 0, m;
    while ((m = reqRe.exec(cleanXml)) !== null) reqEnd = m.index + m[0].length;
    const verdictPos = cleanXml.indexOf('<verdict');
    const tail = cleanXml.slice(reqEnd, verdictPos === -1 ? cleanXml.length : verdictPos);
    const topLevelFindings = (tail.match(/<finding\b/g) || []).length;
    if (topLevelFindings > 2) {
      console.error(`FAIL [${entry}]: ${topLevelFindings} top-level <finding> elements (XSD maxOccurs=2) — group related defects into one finding`);
      process.exit(1);
    }
  }
  if (verdict === 'READY' && reqTags.some(attrs => /\bcovered=["'](false|0)["']/.test(attrs))) {
    console.error(`FAIL [${entry}]: verdict=READY is invalid when uncovered requirements exist (covered="false")`);
    process.exit(1);
  }

  // Грамматика REQ-ID каноническая и должна совпадать с ovd-review.xsd (REQ-[A-Z0-9]+(-[A-Z0-9]+)*)
  const reqIdRe = /\b(REQ-[A-Z0-9]+(?:-[A-Z0-9]+)*)\b/g;
  const xmlReqIds = new Set(
    reqTags.map(attrs => attrs.match(/\breq_id=["'](REQ-[A-Z0-9]+(?:-[A-Z0-9]+)*)["']/)?.[1]).filter(Boolean)
  );

  const specReqs = new Set();
  const retiredReqs = new Set(); // REQ из дельта-секций REMOVED/RENAMED — только для них допустимо covered="n/a"
  const specsDir = path.join(dir, 'specs');
  if (!fs.existsSync(specsDir)) {
    if (!skipSpecs) {
      console.error(`FAIL [${entry}]: specs/ directory is missing (intent-driven requires delta specs; set skip_specs: true in .openspec.yaml for doc/tooling changes)`);
      process.exit(1);
    }
  } else {
    for (const f of listMarkdownFiles(specsDir)) {
      const cleanSpec = fs.readFileSync(f, 'utf8')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/```[\s\S]*?```/g, '');
      let section = '';
      for (const line of cleanSpec.split('\n')) {
        const h = line.match(/^##\s+(.*)$/);
        if (h) { section = h[1].trim().toUpperCase(); continue; }
        for (const m of line.matchAll(reqIdRe)) {
          specReqs.add(m[1]);
          if (section.startsWith('REMOVED') || section.startsWith('RENAMED')) retiredReqs.add(m[1]);
          if (!xmlReqIds.has(m[1])) {
            console.error(`FAIL [${entry}]: ${m[1]} from specs/ is not covered by <requirement> in review.xml`);
            process.exit(1);
          }
        }
      }
    }
    if (specReqs.size === 0 && !skipSpecs) {
      console.error(`FAIL [${entry}]: specs/ contains no REQ-XXX identifiers (set skip_specs: true if no deltas)`);
      process.exit(1);
    }
  }

  for (const id of xmlReqIds) {
    if (!specReqs.has(id)) {
      console.error(`FAIL [${entry}]: stale req_id="${id}" in review.xml not found in specs/`);
      process.exit(1);
    }
  }

  if (verdict === 'READY') {
    for (const attrs of reqTags) {
      const id = attrs.match(/\breq_id=["'](REQ-[A-Z0-9]+(?:-[A-Z0-9]+)*)["']/)?.[1];
      const covered = attrs.match(/\bcovered=["']([^"']+)["']/)?.[1];
      if (covered === 'n/a' && id && !retiredReqs.has(id)) {
        console.error(`FAIL [${entry}]: covered="n/a" on ${id} is only valid for REMOVED/RENAMED delta requirements`);
        process.exit(1);
      }
    }
  }
}
