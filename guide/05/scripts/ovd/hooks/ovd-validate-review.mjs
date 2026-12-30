import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { lockClasses } from './ovd-task-classes.mjs';
import { buildTaskState } from './ovd-receipts.mjs';

// Флаги (контракт — guide/05a, Шаг 8, п. 13):
//   --task-state    после проверки review.xml/specs собирает JSON task-state в stdout;
//                   exit 0 только при ready:true (open пуст + целостность чиста) — строгий финальный гейт;
//   --allow-open    только с --task-state: непустой open допускается (промежуточные коммиты/индикатор),
//                   exit 0 при чистой целостности;
//   --lock-classes  единственная пишущая команда: замораживает .task-classes.json (P5);
//   --verify-ci     разрешает gh run view для run_id квитанций (P8); вне флага gh не вызывается.
// Без флагов поведение идентично прежнему (read-only валидатор review.xml/specs/Impact Map).
const argv = process.argv.slice(2);
const TASK_STATE = argv.includes('--task-state');
const ALLOW_OPEN = argv.includes('--allow-open');
const LOCK_CLASSES = argv.includes('--lock-classes');
const VERIFY_CI = argv.includes('--verify-ci');
if (ALLOW_OPEN && !TASK_STATE) {
  console.error('FAIL: --allow-open is valid only with --task-state');
  process.exit(1);
}

function listMarkdownFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listMarkdownFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

// По контракту openspec status --all --json (OpenSpec docs/agent-contract.md §4.4 — source 117 of the guide): load-invalid change contributes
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
    const notFound = e.code === 'ENOENT' || /not recognized|не является/i.test(String(e.stderr || e.message));
    if (notFound) {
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
    // Semgrep — отдельный инструмент: его конфиг в .semgrep/ не относится к openspec/
    filePath.startsWith('.semgrep/') ||
    filePath.startsWith('.agents/') ||
    filePath.startsWith('.qwen/') ||
    filePath.startsWith('.claude/') ||
    filePath.startsWith('.cursor/') ||
    filePath.startsWith('.github/') ||
    filePath.startsWith('docs/') ||
    // QA-отчёты /qa-check коммитятся как evidence (Раздел 3.7) — это не код фичи
    filePath.startsWith('qa-explore/reports/') ||
    // корневой конфиг OSV (Раздел 4) — не код фичи; синхронно с NONCODE_RE в pre-commit
    ['AGENTS.md', 'CLAUDE.md', 'QWEN.md', '.gitignore', 'README.md', 'THREAT-MODEL.md', 'LICENSE', 'LICENSE.md', 'osv-scanner.toml', 'osv-scanner.toml.example'].includes(filePath)
  );
}

let topLevel = '';
try {
  topLevel = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
} catch {}
// сравнение через realpath с обеих сторон: cwd может быть задан через симлинк
// (/tmp → /private/tmp на macOS), строковое сравнение дало бы ложный FAIL
try { if (topLevel) topLevel = fs.realpathSync(topLevel); } catch {}
let cwdReal = process.cwd();
try { cwdReal = fs.realpathSync(cwdReal); } catch {}
if ((topLevel && topLevel !== cwdReal) || (!fs.existsSync('openspec') && !fs.existsSync('.git'))) {
  // вложенный клон из подкаталога: относительные пути (openspec/changes, XSD) молча разошлись бы
  console.error('FAIL: run ovd-validate-review.mjs from the repository root');
  process.exit(1);
}

// Контракт каркаса — запуск из корня проекта, где лежит scripts/ovd/hooks/ovd-review.xsd;
// если относительно cwd файла нет, берём соседний с модулем путь (копии хуков вне дерева).
function resolveXsd() {
  if (fs.existsSync('scripts/ovd/hooks/ovd-review.xsd')) return 'scripts/ovd/hooks/ovd-review.xsd';
  return path.join(path.dirname(fileURLToPath(import.meta.url)), 'ovd-review.xsd');
}

const changesDir = 'openspec/changes';
// Раннего выхода при отсутствии каталога нет: getStatusAll() вызывает CLI напрямую,
// а staged-код без активного change должен попасть на fail-closed ветку ниже.

// Архивированный change проверяется на тех же правах, что и активный: перенос каталога
// в archive/ не должен выключать гейт — иначе «архивируй незакрытое» становится легальным
// обходом Stop-хука (проверено прогоном guide/06 §6.1: после mv stop-gate давал exit 0).
// `openspec status --all` архивные каталоги не перечисляет, поэтому статус синтезируется
// вызывающим кодом, а наличие файлов определяется по самому каталогу.
function resolveChangeDir(entry) {
  const active = path.join(changesDir, entry);
  if (fs.existsSync(active)) return { dir: active, archived: false };
  const archiveRoot = path.join(changesDir, 'archive');
  if (!fs.existsSync(archiveRoot)) return { dir: active, archived: false };
  const esc = entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const archRe = new RegExp(`^(\\d{4}-\\d{2}-\\d{2}-)?${esc}$`);
  for (const d of fs.readdirSync(archiveRoot, { withFileTypes: true })) {
    if (d.isDirectory() && archRe.test(d.name)) {
      const full = path.join(archiveRoot, d.name);
      if (fs.existsSync(path.join(full, 'tasks.md')) || fs.existsSync(path.join(full, 'review.xml'))) {
        return { dir: full, archived: true };
      }
    }
  }
  return { dir: active, archived: false };
}

// Нормализация targets.txt — та же, что в AGENTS.md rule 5, pre-commit и apply-loop.
function readTargets(dir) {
  const p = path.join(dir, 'targets.txt');
  if (!fs.existsSync(p)) return null;
  return new Set(fs.readFileSync(p, 'utf8')
    .split('\n')
    .map(l => l.replace(/\r$/, '').trim())
    .filter(l => l && !l.startsWith('#'))
    .map(l => l.replace(/^\.\//, '')));
}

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
const explicitChange = process.env.OPENSPEC_CHANGE;
const explicitArchived = explicitChange ? resolveChangeDir(explicitChange).archived : false;
if (explicitChange && !activeStatuses.some(c => c.changeName === explicitChange) && !explicitArchived) {
  // Явно запрошенный change отсутствует или не загрузился (load-invalid — см. WARN выше):
  // молча проходить самопроверку нельзя, иначе OPENSPEC_CHANGE на битом change = false pass.
  // Если WARN не напечатан — change вообще не виден CLI (`openspec status --all` не перечисляет его каталог)
  if (!fs.existsSync(path.join(changesDir, explicitChange))) {
    console.error(`FAIL: change "${explicitChange}" not found under ${changesDir}/`);
  } else {
    console.error(`FAIL: change "${explicitChange}" failed to load — fix its .openspec.yaml/specs (see WARN), the gate cannot verify it`);
  }
  process.exit(1);
}
if (activeStatuses.length === 0) {
  // Fail-closed: код в индексе без активного change — незадекларированная правка
  if (hasStagedCode) {
    console.error('FAIL: staged code with no active OpenSpec change. Create one in chat (`/openspec-propose <id>`) or commit docs/artifacts separately.');
    process.exit(1);
  }
  // Архивированный change под OPENSPEC_CHANGE — единственный случай, когда проверку нужно
  // продолжить при пустом списке активных (см. resolveChangeDir).
  if (!explicitArchived) process.exit(0);
}

const statusByName = new Map(activeStatuses.map(c => [c.changeName, c]));
const activeChanges = [...statusByName.keys()];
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
  // В CI индекс пуст, а «все активные changes» валят CI несвязанного PR из-за любого
  // незавершённого change: валидируем только тот, которого касается дифф ветки от BASE.
  const quiet = { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] };
  let baseRef = process.env.BASE_REF || '';
  if (baseRef) {
    // BASE_REF матчится с HEAD через merge-base: коммиты, появившиеся на основной ветке
    // после ответвления, иначе попали бы в дифф как удаления (ложный hasBranchCode)
    try { baseRef = execFileSync('git', ['merge-base', baseRef, 'HEAD'], quiet).trim() || baseRef; } catch {}
  } else {
    for (const ref of ['origin/main', 'origin/master', 'main', 'master']) {
      try {
        baseRef = execFileSync('git', ['merge-base', ref, 'HEAD'], quiet).trim();
        break;
      } catch {}
    }
  }
  let branchFiles = null;
  if (baseRef) {
    try {
      branchFiles = execFileSync('git', ['-c', 'core.quotePath=false', 'diff', '--name-only', baseRef, 'HEAD'], quiet)
        .split('\n').filter(Boolean).concat(stagedFiles);
    } catch {}
  }
  if (branchFiles === null) {
    // базу вычислить не удалось (depth-1 checkout без main/origin/main, битый BASE_REF) —
    // консервативно валидируем все активные (fail-closed); в CI явно задавайте BASE_REF
    targetChanges = activeChanges;
  } else {
    const touched = new Set();
    let hasBranchCode = false;
    for (const f of branchFiles) {
      const m = f.match(/^openspec\/changes\/([^/]+)\//);
      if (m && m[1] !== 'archive') touched.add(m[1]);
      if (!isNonCodeFile(f)) hasBranchCode = true;
    }
    if (hasBranchCode) {
      // CI-режим: код ветки обязан быть отнесён к change (индекс пуст, смотрим дифф ветки)
      if (activeChanges.length === 1) targetChanges = [activeChanges[0]];
      else {
        console.error(`FAIL: CI branch diff contains code with ${activeChanges.length} active changes (${activeChanges.join(', ')}). Set OPENSPEC_CHANGE=<id>.`);
        process.exit(1);
      }
    } else {
      targetChanges = activeChanges.filter(id => touched.has(id));
    }
  }
}

// --lock-classes: явная команда заморозки, не часть валидации (см. P5 в guide/05a).
// В task/lock-режимах без staged-кода (stop-gate, apply-loop, ручной запуск) целевой change —
// единственный активный: прежний staged-driven выбор здесь дал бы пустой набор и молчаливый no-op.
if ((TASK_STATE || LOCK_CLASSES) && targetChanges.length === 0 && activeChanges.length === 1) {
  targetChanges = [activeChanges[0]];
}
if (LOCK_CLASSES) {
  if (targetChanges.length !== 1) {
    console.error('FAIL [lock-classes]: ровно один change (OPENSPEC_CHANGE=<id>) — multiple or none active');
    process.exit(1);
  }
  const snap = lockClasses(resolveChangeDir(targetChanges[0]).dir);
  if (!snap) process.exit(1);
  console.log(JSON.stringify(snap, null, 2));
  process.exit(0);
}

for (const entry of targetChanges) {
  const resolved = resolveChangeDir(entry);
  const dir = resolved.dir;
  // Для архивного change статус синтезируется: CLI его не перечисляет, а `hasTasks` ниже
  // определяется существованием tasks.md, поэтому пустой artifacts-набор безопасен.
  const statusObj = statusByName.get(entry) || (resolved.archived ? { changeName: entry, artifacts: [] } : undefined);
  if (!statusObj || !fs.existsSync(dir)) {
    console.error(`FAIL: change "${entry}" not found in active changes`);
    process.exit(1);
  }

  // Гигиена каталога change. apply-loop и стадия B исключают весь `openspec/changes/<id>/`
  // из обратного coverage (иначе тики, квитанции и снимок классов считались бы дрейфом),
  // поэтому мусор, осевший внутри каталога, не ловится больше нигде — прогон guide/06 §6.1
  // показал, что `proposal.md.bak` от пробника уехал в коммит молча.
  {
    const KNOWN = new Set(['proposal.md', 'tasks.md', 'design.md', 'review.xml', 'targets.txt', 'clarify.md',
      '.openspec.yaml', '.task-classes.json', 'checks.json', 'README.md']);
    const KNOWN_DIRS = new Set(['specs', 'evidence', 'fixtures', 'proofs', 'qa']);
    const JUNK_RE = /\.(bak|orig|rej|tmp|swp)$/i;
    const walk = (d, rel = '') => {
      const files = [];
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) files.push(...walk(path.join(d, e.name), r));
        else if (e.isFile()) files.push(r);
      }
      return files;
    };
    const files = walk(dir);
    const junk = files.filter(f => JUNK_RE.test(f) || f.endsWith('~'));
    if (junk.length) {
      console.error(`FAIL [${entry}]: в каталоге change лежат служебные файлы редактора/бэкапов: ${junk.join(', ')} — удалите их (внутри openspec/changes/<id>/ их не видит ни один coverage-гейт)`);
      process.exit(1);
    }
    const extra = files.filter(f => {
      const top = f.split('/')[0];
      if (f.includes('/')) return !KNOWN_DIRS.has(top);
      return !KNOWN.has(f);
    });
    if (extra.length) {
      console.warn(`WARN [artifacts ${entry}]: файлы change вне известного набора артефактов: ${extra.join(', ')} — если это не артефакт схемы, вынесите в .tmp/`);
    }
  }

  const propPath = path.join(dir, 'proposal.md');
  // Наличие proposal.md не гейтится: CLI по графу requires проверяет только наличие
  // файлов артефактов, а содержимое (parent_epic, Impact Map) валидатор читает при наличии файла.
  if (fs.existsSync(propPath)) {
    // `^[ \t]*` — ключ может быть сдвинут (пустая строка/отступ в front-matter); без этого
    // parent_epic молча не читается и проверка «родитель существует» не выполняется вовсе
    const rawParent = fs.readFileSync(propPath, 'utf8')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/```[\s\S]*?```/g, '')
      .replace(/~~~[\s\S]*?~~~/g, '')
      .match(/^[ \t]*parent_epic:\s*([^#\n]+)/m)?.[1]?.trim();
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
    /^skip_specs:\s*(?:true|["']true["'])\s*$/m.test(fs.readFileSync(osYamlPath, 'utf8'));
  const tasksPath = path.join(dir, 'tasks.md');
  if (fs.existsSync(propPath)) {
    // Чистим proposal.md перед разбором Impact Map — иначе закомментированная или приведённая
    // в ``` … ``` / ~~~ … ~~~ как пример строка таблицы дала бы ложную обязательную цель
    // (или `FAIL: Impact Map row has N columns`). То же, что делает cleanSpec ниже для specs/.
    const propText = fs.readFileSync(propPath, 'utf8')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/```[\s\S]*?```/g, '')
      .replace(/~~~[\s\S]*?~~~/g, '');
    // Берём ВСЕ секции `## Impact Map`: вторая таблица с тем же заголовком не должна ускользать
    // от гейта (иначе её create/update/migrate-узлы не требуются ни в tasks.md, ни в review.xml).
    const impactSections = [];
    const headingRe = /^## Impact Map[^\n]*/gm;
    let heading;
    while ((heading = headingRe.exec(propText)) !== null) {
      const rest = propText.slice(heading.index + heading[0].length);
      const next = rest.search(/^## /m);
      impactSections.push(next === -1 ? rest : next > 0 ? rest.slice(0, next) : '');
      if (headingRe.lastIndex <= heading.index) headingRe.lastIndex = heading.index + heading[0].length;
    }
    if (impactSections.length > 1) {
      console.warn(`WARN [impact-map ${entry}]: ${impactSections.length} секции «## Impact Map» в proposal.md — объедините их в одну`);
    }
    const requiredFiles = new Set();
    const mapRows = [];

    for (const line of impactSections.join('\n').split('\n')) {
      const impactRow = line.trim();
      if (!impactRow.startsWith('|') || /^\|(?:\s*:?-+:?\s*\|)+$/.test(impactRow)) continue;
      const trimmedRow = line.trim().replace(/^\|/, '').replace(/\|$/, '');
      const cols = trimmedRow.split(/(?<!\\)\|/).map(c => c.trim());
      if (/^(?:Target\s+)?Symbol\b/i.test(cols[0] || '')) continue;
      // «strictly 5 columns» из config.yaml (Шаг 3) и 06_praktika: 6+ колонок — тоже ошибка
      // (шестая колонка молча выпадала бы из гейта, а Action в cols[3] перестал бы быть Action).
      if (cols.length !== 5) {
        console.error(`FAIL [${entry}]: Impact Map row has ${cols.length} columns (exactly 5 required: Target Symbol / Contract | Consumer File / Location | Role | Action | Rationale)`);
        process.exit(1);
      }
      // `\|` — экранированная вертикальная черта внутри ячейки: снимаем escape после split.
      // Снимаем обрамляющие обёртки (` " ' и **bold**): путь в Impact Map может быть выделен жирным,
      // как и в tasks.md (см. inTasks ниже), иначе **src/foo.ts** дал бы ложный FAIL.
      // Суффикс `:line` убираем и ДО, и ПОСЛЕ снятия обёрток: в записи вида `path`:42 closing-бэктик
      // оказывается в середине после снятия ведущего, и одиночный проход оставил бы `path\``.
      const unquote = (s) => s
        .replace(/:\d+(?:-\d+)?$/, '')
        .replace(/^\*\*|\*\*$/g, '')
        .replace(/^[`"']+|[`"']+$/g, '')
        .replace(/\\\|/g, '|')
        .replace(/:\d+(?:-\d+)?$/, '')
        .trim()
        .replace(/^\.\//, '');
      const role = unquote(cols[2]).toLowerCase();
      const action = unquote(cols[3]).toLowerCase();
      const fileRef = unquote(cols[1]);
      // Enum колонок: колонка Role перечислена в шаблоне proposal.md и config.rules.proposal,
      // но раньше не проверялась — `define`/`вызов` проходили гейт, и строка переставала
      // читаться как доказательство аудита потребителя (проверено прогоном guide/06 §6.1).
      if (role && !/^(?:def|call-site|impl|dto|schema|test|config)$/.test(role)) {
        console.error(`FAIL [${entry}]: Impact Map row "${fileRef}" has role "${cols[2]}" — allowed: def/call-site/impl/dto/schema/test/config`);
        process.exit(1);
      }
      if (action && !/^(?:create|update|migrate|unchanged)$/.test(action)) {
        console.error(`FAIL [${entry}]: Impact Map row "${fileRef}" has action "${cols[3]}" — allowed: create/update/migrate/unchanged`);
        process.exit(1);
      }
      if (fileRef && !fileRef.startsWith('<')) mapRows.push({ file: fileRef, role, action });
      if (/^(create|update|migrate)$/i.test(action) && fileRef && !fileRef.startsWith('<')) requiredFiles.add(fileRef);
    }

    if (requiredFiles.size === 0 && !skipSpecs) {
      console.error(`FAIL [${entry}]: Impact Map in proposal.md has no valid create/update/migrate targets`);
      process.exit(1);
    }

    // Границы правки (`targets.txt`) и карта потребителей сверяются МЕЖДУ СОБОЙ, а не только
    // с tasks.md. До этого картотека и границы были независимыми: update-строка карты могла
    // отсутствовать в targets.txt (её правку никто не требовал), в targets.txt мог лежать
    // несуществующий путь или файл, которого в карте нет вовсе (проверено прогоном guide/06 §6.1:
    // все четыре подмены давали exit 0). Сверка имеет смысл только когда карта заполнена:
    // change со skip_specs и пустой картой остаются на прежнем exemption.
    const targets = readTargets(dir);
    if (mapRows.length > 0 && targets !== null) {
      const mapFiles = new Set(mapRows.map(r => r.file));
      const changeIsNew = new Set(mapRows.filter(r => r.action === 'create').map(r => r.file));
      for (const r of mapRows) {
        if ((r.action === 'create' || r.action === 'update' || r.action === 'migrate') && !targets.has(r.file)) {
          console.error(`FAIL [${entry}]: Impact Map target "${r.file}" (action ${r.action}) is missing from targets.txt — границы правки расширяются через /openspec-update-change, а не молча`);
          process.exit(1);
        }
        // `unchanged` — это запись аудита («потребитель проверен, правки не требует»), а не цель
        // правки. Если такой путь попадает в targets.txt, прямое покрытие (targets ⊆ изменённое)
        // в apply-loop/стадии B валит прогон на файле, который менять не нужно.
        if (r.action === 'unchanged' && targets.has(r.file)) {
          console.error(`FAIL [${entry}]: Impact Map row "${r.file}" is marked unchanged but the path is listed in targets.txt — удалите его из границ правки (apply требует, чтобы каждая цель была изменена)`);
          process.exit(1);
        }
      }
      for (const t of targets) {
        if (!mapFiles.has(t)) {
          console.error(`FAIL [${entry}]: targets.txt path "${t}" has no Impact Map row — каждая цель границы обязана быть описана в карте (Role + Action)`);
          process.exit(1);
        }
        // Файл мог отсутствовать только потому, что его создаёт этот change (create-цель);
        // опечатка в пути иначе всплывала бы только как «цель не тронута» в coverage-гейте.
        if (!changeIsNew.has(t) && !fs.existsSync(t)) {
          console.error(`FAIL [${entry}]: targets.txt path "${t}" does not exist in the working tree and is not a create-target — проверьте опечатку в границах правки`);
          process.exit(1);
        }
      }
    } else if (mapRows.length > 0 && targets === null) {
      console.error(`FAIL [${entry}]: proposal.md описывает Impact Map, но ${dir}/targets.txt отсутствует — норматив границ правки (AGENTS.md rule 1) обязателен до генерации tasks.md`);
      process.exit(1);
    }

    if (fs.existsSync(tasksPath)) {
      // Та же очистка, что для propText/cleanSpec: путь, упомянутый только в `<!-- … -->`
      // или внутри fenced-блока (пример, закомментированная задача), не закрывает цель Impact Map.
      const tasksText = fs.readFileSync(tasksPath, 'utf8')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/```[\s\S]*?```/g, '')
        .replace(/~~~[\s\S]*?~~~/g, '');
      for (const reqFile of requiredFiles) {
        const escFile = reqFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // Границы включают обёртки `* " '` — путь в tasks.md может быть выделен жирным (**path**) или взят в кавычки
        const inTasks = new RegExp('(?:^|[\\s`(\\[|*"\'])' + escFile + '(?:$|[\\s`)|,;:*"\'\\]]|\\.(?:[\\s)]|$))', 'm').test(tasksText);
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
    execFileSync('xmllint', ['--noout', '--schema', resolveXsd(), reviewPath], { stdio: 'inherit' });
  } catch (e) {
    const notFound = e.code === 'ENOENT' || /not recognized|не является/i.test(String(e.stderr || e.message));
    if (notFound) {
      console.error('FAIL: xmllint not found in PATH (install libxml2-utils / libxml2)');
    } else {
      console.error(`FAIL [${entry}]: review.xml failed XSD validation against scripts/ovd/hooks/ovd-review.xsd`);
    }
    process.exit(1);
  }

  const rawXml = fs.readFileSync(reviewPath, 'utf8');
  const cleanXml = rawXml.replace(/<!--[\s\S]*?-->/g, '');
  const status = cleanXml.match(/<review\b[^>]*status\s*=\s*["'](READY|NEEDS_REVISION)["']/)?.[1];
  const verdict = cleanXml.match(/<verdict>\s*(READY|NEEDS_REVISION)\s*<\/verdict>/)?.[1];

  if (!status || !verdict) {
    console.error(`FAIL [${entry}]: missing status or <verdict> (READY|NEEDS_REVISION required in both; got status (${status ?? 'absent'}), verdict (${verdict ?? 'absent'}))`);
    process.exit(1);
  }
  if (status !== verdict) {
    console.error(`FAIL [${entry}]: status (${status}) != verdict (${verdict})`);
    process.exit(1);
  }
  if ((hasTasks || hasStagedCode) && verdict !== 'READY') {
    console.error(`FAIL [${entry}]: plan not READY — verdict=${verdict} (READY required to pass the stop-gate and pipeline gates; committing the plan itself is not blocked — pre-commit is indicator-only)`);
    process.exit(1);
  }
  if (verdict === 'READY' && /<finding\b[^>]*\bseverity=["']CRITICAL["']/.test(cleanXml)) {
    console.error(`FAIL [${entry}]: verdict=READY is invalid when CRITICAL findings exist`);
    process.exit(1);
  }

  const reqTags = [...cleanXml.matchAll(/<requirement\b([^>]*)>/g)].map(m => m[1]);
  // Пустой review.xml — покрытие «вакуумно истинно» (vacuous coverage), гейт не должен пропускать такой READY
  if (verdict === 'READY' && reqTags.length === 0) {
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
    // Считаем подстроку, не DOM: литерал "<finding" в тексте/CDATA допустимого finding тоже попадёт в счётчик
    // (редкий край; схемный cap maxOccurs=2 остаётся авторитетной проверкой через xmllint выше).
    const topLevelFindings = (tail.match(/<finding\b/g) || []).length;
    if (topLevelFindings > 2) {
      console.error(`FAIL [${entry}]: ${topLevelFindings} top-level <finding> elements (XSD maxOccurs=2) — group related defects into one finding`);
      process.exit(1);
    }
  }
  if (verdict === 'READY' && reqTags.some(attrs => /\bcovered=["']false["']/.test(attrs))) {
    console.error(`FAIL [${entry}]: verdict=READY is invalid when uncovered requirements exist (covered="false")`);
    process.exit(1);
  }

  // Грамматика REQ-ID каноническая и должна совпадать с ovd-review.xsd (REQ-[A-Z0-9]+(-[A-Z0-9]+)*)
  const reqIdRe = /\b(REQ-[A-Z0-9]+(?:-[A-Z0-9]+)*)\b/g;
  const xmlReqIds = new Set(
    reqTags.map(attrs => attrs.match(/\breq_id=["'](REQ-[A-Z0-9]+(?:-[A-Z0-9]+)*)["']/)?.[1]).filter(Boolean)
  );

  const specReqs = new Set();
  const retiredReqs = new Set(); // REQ из REMOVED и "- FROM:" (старое имя) дельты RENAMED — только для них допустимо covered="n/a" ("- TO:" — новое имя — живое обязательство)
  const specsDir = path.join(dir, 'specs');
  if (!fs.existsSync(specsDir)) {
    // до этого места skip_specs-change уже пропущен (continue выше), поэтому отсутствие specs/ — всегда FAIL
    console.error(`FAIL [${entry}]: specs/ directory is missing (intent-driven requires delta specs; set skip_specs: true in .openspec.yaml for doc/tooling changes)`);
    process.exit(1);
  } else {
    for (const f of listMarkdownFiles(specsDir)) {
      const cleanSpec = fs.readFileSync(f, 'utf8')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/```[\s\S]*?```/g, '')
        .replace(/~~~[\s\S]*?~~~/g, '');
      let section = '';
      let headingIds = 0;
      for (const line of cleanSpec.split('\n')) {
        const h = line.match(/^##\s+(.*)$/);
        if (h) { section = h[1].trim().toUpperCase(); continue; }
        // REQ-ID объявляется ТОЛЬКО в заголовке требования (и в `- FROM:`/`- TO:` секции RENAMED).
        // Произвольный текст спеки (пояснения, примеры, ссылки на другие спеки) не создаёт
        // требование: иначе вступительная фраза шаблона или упоминание REQ из другой capability
        // требовали бы покрытия в review.xml этого change.
        const isHeading = /^###\s+Requirement:/i.test(line);
        const isRenamedPair = section.startsWith('RENAMED') && /^-\s*(FROM|TO):\s*/i.test(line);
        if (!isHeading && !isRenamedPair) continue;
        const isRetired = section.startsWith('REMOVED') || (section.startsWith('RENAMED') && /^-\s*FROM:/i.test(line));
        // Строка объявляет РОВНО одно требование: ID — первый REQ-XXX сразу после маркера.
        // \b(…)+\b в reqIdRe вылавливал и упоминания: `### Requirement: REQ-002 Supersedes REQ-001`
        // регистрировал бы REQ-001 и требовал для него <requirement> в review.xml этого change.
        // без флага i: канон grammar — верхний регистр (ovd-review.xsd); «### Requirement: req-001»
        // должен получить FAIL про позицию маркера ниже, а не тихо попасть в specReqs и сорвать
        // сравнение с review.xml с дезориентирующим сообщением о покрытии
        const idMatch = isHeading
          ? line.match(/^###\s+Requirement:\s*(REQ-[A-Z0-9]+(?:-[A-Z0-9]+)*)\b/)
          : line.match(/^-\s*(?:FROM|TO):\s*(?:###\s+Requirement:\s*)?(REQ-[A-Z0-9]+(?:-[A-Z0-9]+)*)\b/);
        if (!idMatch) {
          // Маркер есть, а ID не на канонической позиции — молча проглотить нельзя:
          // требование выпало бы из гейта покрытия (см. шаблон spec.md: "### Requirement: REQ-XXX <title>").
          console.error(`FAIL [${entry}]: "${line.trim()}" — маркер ${isHeading ? '"### Requirement:"' : '"- FROM:"/"- TO:"'} обязан нести REQ-XXX сразу после себя (форма "### Requirement: REQ-001 <title>"; REQ-ID — в верхнем регистре грамматики ovd-review.xsd)`);
          process.exit(1);
        }
        const reqId = idMatch[1];
        headingIds++;
        specReqs.add(reqId);
        if (isRetired) retiredReqs.add(reqId);
        if (!xmlReqIds.has(reqId)) {
          console.error(`FAIL [${entry}]: ${reqId} from specs/ is not covered by <requirement> in review.xml`);
          process.exit(1);
        }
      }
      // Регрессия против тихого ослабления гейта: REQ-ID есть в тексте, но ни один не объявлен
      // заголовком — требование не формализовано, покрытие нельзя проверить.
      if (headingIds === 0 && reqIdRe.test(cleanSpec)) {
        console.error(`FAIL [${entry}]: specs/ mentions REQ-XXX only in prose — every requirement must be declared as "### Requirement: REQ-XXX <title>"`);
        process.exit(1);
      }
      reqIdRe.lastIndex = 0;
    }
    if (specReqs.size === 0) {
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
        console.error(`FAIL [${entry}]: covered="n/a" on ${id} is only valid for REMOVED requirements and "- FROM:" (old-name) entries of RENAMED deltas`);
        process.exit(1);
      }
    }
  }
}

// --task-state: сборка после успешной review-валидации (FAIL выше уже привёл к выходу).
// Контракт JSON — guide/05a Шаг 8 п. 13; все массивы ошибок — объекты {task, reason, ...}.
if (TASK_STATE) {
  // Переменные проекта (RECOUNT_ALLOW_SCRIPTS, TEST_JUNIT_XML, BASE_REF …) читаются из
  // openspec/project-checks.env через тот же загрузчик, что у stop-gate и apply-loop. Без
  // этого ручной `--task-state` (не из Stop-хука) не знает allowlist-скриптов и сыпет
  // WARN «bash script not in RECOUNT_ALLOW_SCRIPTS» на корректно настроенный проект —
  // агент начинает чинить то, что уже починко (поймано прогоном guide/06 §6.1).
  // Окружение имеет приоритет над файлом — та же семантика, что у ovd-load-env.sh.
  if (fs.existsSync('scripts/ovd/hooks/ovd-load-env.sh') && fs.existsSync('openspec/project-checks.env')) {
    const KEYS = ['RECOUNT_ALLOW_SCRIPTS', 'TEST_CMD', 'TYPECHECK_CMD', 'RESIDUAL_CMD', 'TEST_JUNIT_XML',
      'TEST_TIMEOUT_SEC', 'BASE_REF', 'HIDDEN_TESTS_DIR', 'HIDDEN_TEST_CMD'];
    try {
      const script = 'source scripts/ovd/hooks/ovd-load-env.sh >/dev/null 2>&1 || exit 0; ' +
        KEYS.map(k => "printf '%s\\0%s\\0' '" + k + "' \"${" + k + ":-}\"").join('; ');
      const dump = execFileSync('bash', ['-c', script], { encoding: 'utf8' });
      const pairs = dump.split('\0');
      for (let i = 0; i + 1 < pairs.length; i += 2) {
        const k = pairs[i], v = pairs[i + 1];
        if (k && v !== '' && process.env[k] === undefined) process.env[k] = v;
      }
    } catch { /* нет bash/env-файла — работаем с текущим окружением (fail-open только для подсказок) */ }
  }
  if (targetChanges.length !== 1) {
    console.error('FAIL [task-state]: ровно один change (OPENSPEC_CHANGE=<id>)');
    process.exit(1);
  }
  const state = buildTaskState(resolveChangeDir(targetChanges[0]).dir, { verifyCi: VERIFY_CI });
  console.log(JSON.stringify(state, null, 2));
  const integrityClean =
    state.missing_receipt.length === 0 && state.stale.length === 0 &&
    state.broken_refs.length === 0 && state.reclassified.length === 0 &&
    state.recount_diff.length === 0 && state.gate.length === 0 &&
    state.audit_mismatch.length === 0 && state.fail_to_pass.length === 0;
  if (ALLOW_OPEN) process.exit(integrityClean ? 0 : 1);
  process.exit(integrityClean && state.open.length === 0 ? 0 : 1);
}
