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

function getStatusAll() {
  try {
    const raw = execFileSync('openspec', ['status', '--all', '--json'], {
      encoding: 'utf8',
      shell: process.platform === 'win32'
    });
    return JSON.parse(raw).changes || [];
  } catch (e) {
    console.error(`FAIL: unable to run "openspec status --all --json": ${e.message}`);
    process.exit(1);
  }
}

function isNonCodeFile(filePath) {
  return (
    filePath.startsWith('openspec/') ||
    filePath.startsWith('.agents/') ||
    filePath.startsWith('.qwen/') ||
    filePath.startsWith('.claude/') ||
    filePath.startsWith('.cursor/') ||
    filePath.startsWith('scripts/ovd/') ||
    ['AGENTS.md', 'CLAUDE.md', 'QWEN.md', '.gitignore'].includes(filePath)
  );
}

if (!fs.existsSync('openspec') && !fs.existsSync('.git')) {
  console.error('FAIL: run ovd-validate-review.mjs from the repository root');
  process.exit(1);
}

const changesDir = 'openspec/changes';
if (!fs.existsSync(changesDir)) process.exit(0);

const activeStatuses = getStatusAll();
if (activeStatuses.length === 0) process.exit(0);

const statusByName = new Map(activeStatuses.map(c => [c.changeName, c]));
const activeChanges = [...statusByName.keys()];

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

  // Verify Impact Map completeness and traceability (applies to all schemas, including quick-fix)
  const tasksPath = path.join(dir, 'tasks.md');
  if (fs.existsSync(propPath) && fs.existsSync(tasksPath)) {
    const propText = fs.readFileSync(propPath, 'utf8');
    const impactSection = propText.match(/## Impact Map[^\n]*\n([\s\S]*?)(?:\n## |$)/)?.[1] || '';
    const requiredFiles = new Set();

    for (const line of impactSection.split('\n')) {
      if (!line.trim().startsWith('|') || line.includes(':---')) continue;
      const cols = line.split('|').map(c => c.trim()).filter(Boolean);
      // Columns: [Target Symbol, Consumer File/Location, Role, Action, Rationale]
      if (cols.length >= 4 && /^(update|migrate)$/i.test(cols[3])) {
        const fileRef = cols[1].replace(/^`|`$/g, '').split(':')[0].trim();
        if (fileRef && !fileRef.startsWith('<')) requiredFiles.add(fileRef);
      }
    }

    // Changes with `skip_specs: true` (docs/tooling-only) are exempt from the non-empty-map
    // requirement; for quick-fix a code change is mandatory, so the exemption never applies.
    const osYamlPath = path.join(dir, '.openspec.yaml');
    const skipSpecs = statusObj.schemaName !== 'quick-fix' && fs.existsSync(osYamlPath) &&
      /^skip_specs:\s*true\s*$/m.test(fs.readFileSync(osYamlPath, 'utf8'));

    if (requiredFiles.size === 0 && !skipSpecs) {
      console.error(`FAIL [${entry}]: Impact Map in proposal.md has no valid update/migrate targets`);
      process.exit(1);
    }

    const tasksText = fs.readFileSync(tasksPath, 'utf8');
    for (const reqFile of requiredFiles) {
      if (!tasksText.includes(reqFile)) {
        console.error(`FAIL [${entry}]: Impact Map target "${reqFile}" (update/migrate) is missing from tasks.md`);
        process.exit(1);
      }
    }
  }

  if (statusObj.schemaName === 'quick-fix') continue;

  const tasksArt = (statusObj.artifacts || []).find(a => a.id === 'tasks');
  const hasTasks = tasksArt ? tasksArt.status === 'done' : fs.existsSync(path.join(dir, 'tasks.md'));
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
  if (verdict === 'READY' && reqTags.some(attrs => /\bcovered=["'](false|0)["']/.test(attrs))) {
    console.error(`FAIL [${entry}]: verdict=READY is invalid when uncovered requirements exist (covered="false")`);
    process.exit(1);
  }

  const xmlReqIds = new Set(
    reqTags.map(attrs => attrs.match(/\breq_id=["'](REQ-\d+)["']/)?.[1]).filter(Boolean)
  );

  const specReqs = new Set();
  const specsDir = path.join(dir, 'specs');
  if (fs.existsSync(specsDir)) {
    for (const f of listMarkdownFiles(specsDir)) {
      for (const m of fs.readFileSync(f, 'utf8').matchAll(/\b(REQ-\d+)\b/g)) {
        specReqs.add(m[1]);
        if (!xmlReqIds.has(m[1])) {
          console.error(`FAIL [${entry}]: ${m[1]} from specs/ is not covered by <requirement> in review.xml`);
          process.exit(1);
        }
      }
    }
  }

  for (const id of xmlReqIds) {
    if (!specReqs.has(id)) {
      console.error(`FAIL [${entry}]: stale req_id="${id}" in review.xml not found in specs/`);
      process.exit(1);
    }
  }
}
