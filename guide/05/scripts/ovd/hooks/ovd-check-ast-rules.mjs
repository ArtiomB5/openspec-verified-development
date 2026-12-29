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

// Как и ovd-validate-review.mjs: сверяем cwd с корнем репозитория. Иначе из подкаталога
// монорепо относительный openspec/ast-rules не найдётся и гейт молча даст ложный зелёный exit 0.
let topLevel = '';
try {
  topLevel = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
} catch {}
try { if (topLevel) topLevel = fs.realpathSync(topLevel); } catch {}   // cwd может быть через симлинк (/tmp → /private/tmp)
let cwdReal = process.cwd();
try { cwdReal = fs.realpathSync(cwdReal); } catch {}
if ((topLevel && topLevel !== cwdReal) || (!fs.existsSync('openspec') && !fs.existsSync('.git'))) {
  console.error('FAIL: run ovd-check-ast-rules.mjs from the repository root');
  process.exit(1);
}

const rulesDir = 'openspec/ast-rules';
if (!fs.existsSync(rulesDir)) process.exit(0);

const files = fs.readdirSync(rulesDir).filter(f => f.endsWith('.yml') || f.endsWith('.yaml'));
let missingBin = false;
for (const file of files) {
  const rulePath = path.join(rulesDir, file);
  const ruleContent = fs.readFileSync(rulePath, 'utf8');
  // Конвенция гайда: правило обязано задавать верхнеуровневый фильтр `files:` (без него
  // ast-grep сканирует весь репозиторий и замедляет хук). advisory — WARN в обоих режимах.
  if (!/^files:\s*(?:#.*)?$/m.test(ruleContent) && !/^files:\s*\[/m.test(ruleContent)) {
    console.warn(`WARN [ast-rule ${file}]: missing top-level "files:" filter (scans entire repo)`);
  }
  // `severity` — ключ ВЕРХНЕГО УРОВНЯ правила: форма со списком (`rules:` → `- severity: …`) или
  // отступ ast-grep отклоняет сам (exit != 0), и ниже это даёт FAIL [ast-rule]: ast-grep error —
  // то есть проверка не «проглатывает» такое правило молча. Регулярка намеренно без отступа.
  // Оба утверждения про коды выхода ast-grep (здесь и ниже про severity: error) проверены
  // локально на 0.51.4 — offline docs do not list exit codes (см. шаблон proposal.md, блок Residual check).
  const severities = [...ruleContent.matchAll(/^severity:\s*['"]?([A-Za-z_]+)['"]?\s*(?:#.*)?$/gm)].map(m => m[1].toLowerCase());
  if (severities.some(s => s !== 'hint')) {
    console.error(`FAIL [ast-rule ${file}]: only severity: hint is allowed (severity: error makes ast-grep scan exit non-zero on matches and breaks drift reporting); found: ${severities.join(', ')}`);
    process.exit(1);
  }
  let out;
  // На Windows shell:true обязателен (глобальный npm-бинарь — это ast-grep.cmd; Node ≥ 18.20/20.12/22
  // отказывается спавнить .cmd без shell — CVE-2024-27980). Но при shell:true Node НЕ экранирует
  // аргументы — путь к правилу (корень проекта с пробелами/кириллицей) кавычим сами.
  // cmd.exe не экранирует " обратным слэшем, а в NTFS символ " запрещён — явно отвергаем опасные символы.
  if (process.platform === 'win32' && /["%!]/.test(rulePath)) {
    console.error(`FAIL [ast-rule ${file}]: unsafe shell character in Windows rule path: ${rulePath}`);
    process.exit(1);
  }
  const shellRulePath = process.platform === 'win32' ? `"${rulePath}"` : rulePath;
  if (missingBin) continue;
  try {
    out = execFileSync('ast-grep', ['scan', '--rule', shellRulePath, '--json=compact'], {
      encoding: 'utf8',
      shell: process.platform === 'win32'
    });
  } catch (e) {
    const notFound = e.code === 'ENOENT' || /not recognized|не является/i.test(String(e.stderr || e.message));
    if (notFound) {
      if (strictMode) {
        console.error('FAIL: ast-grep not found in PATH (pinned install: npm install -g @ast-grep/cli@0.51.4 — см. Шаг 1, brew не используем ради пина версии)');
        process.exit(1);
      }
      // вне --strict отсутствие бинаря не даёт DRIFT (предупреждающий режим; ср. отсутствие
      // openspec CLI, которое валидатор считает допустимым); сканирование пропускается для всех правил,
      // но статические проверки (files:, severity: error) дочитываются до конца цикла
      console.warn('WARN: ast-grep not found in PATH — drift checks skipped (pinned install: npm install -g @ast-grep/cli@0.51.4 — см. Шаг 1)');
      missingBin = true;
      continue;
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
  // Конвенция негативного правила: имя файла forbid-*.{yml,yaml} ИЛИ строка-комментарий "# max_matches: 0".
  // Это маркер для этого скрипта, а не поле rule-schema ast-grep.
  // Хвостовой комментарий после 0 допустим («# max_matches: 0 # до миграции Go»): без (?:#.*)?$
  // такое правило молча переходило бы в позитивные и давало exit 0 при живых запрещённых вхождениях.
  const isNegativeRule = /^#\s*max_matches:\s*0\s*(?:#[^\n]*)?$/m.test(ruleContent) || file.startsWith('forbid-');
  if (isNegativeRule) {
    if (matches.length > 0) {
      reportDrift(`[ast-rule ${file}]: forbidden pattern still has ${matches.length} occurrence(s)`);
    }
  } else if (matches.length === 0) {
    reportDrift(`[ast-rule ${file}]: rule matched 0 symbols in code (check symbol or files: filter)`);
  }
}

if (hasDrift) process.exit(1);
