// Автоматический пересчёт чисел из backtick-команд tasks.md (P4) БЕЗ шелла.
// Угроза: команды в tasks.md/specs/Coverage Map — непроверенный текст (чужой PR,
// сгенерированная спека). Поэтому: (1) любые metacharacters → команда не исполняется;
// (2) исполняются только команды из строгого allowlist-грамматики (wc -l, rg -c,
// node|bash|sh <allowlisted script>) через execFileSync(argv) без shell.
// Отклонённые команды — WARN (reason в warnings[]), никогда не молчаливый FAIL.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseTasks } from './ovd-task-classes.mjs';

// Shell-мета и обратные кавычки/переносы: наличие любого символа — команду пропускаем.
const UNSAFE = /[;|&$`()<>{}\\\n]/;

// Разрешённые бинари для execFileSync. node — только скрипты из RECOUNT_ALLOW_SCRIPTS
// (доверенный config, не markdown). Никаких остальных бинарей.
function allowScripts() {
  return (process.env.RECOUNT_ALLOW_SCRIPTS || '').split(/\s+/).filter(Boolean);
}

// Токенизация по пробелам с простыми кавычками; метасимволы уже отфильтрованы.
export function tokenize(s) {
  const out = [];
  let cur = '';
  let q = null;
  for (const ch of s) {
    if (q) { if (ch === q) q = null; else cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; continue; }
    if (/\s/.test(ch)) { if (cur) { out.push(cur); cur = ''; } continue; }
    cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

function parseCount(stdout) {
  const m = stdout.match(/(\d+)/);
  return m ? Number(m[1]) : null;
}

// Файловые ссылки в backticks (`src/foo.ts`) — не команды: кандидатом считается токен
// с пробелом (похож на команду) либо с shell-метасимволом (ловит pipe-инъекции от
// исполняемого бинаря). Одиночные слова без пробелов молча игнорируются — они не матчат
// грамматику и не исполняются ни при каком раскладе.
const CANDIDATE = /\s|[;|&$`()<>{}]/;

// Кандидат обязан НАЧИНАТЬСЯ с бинаря грамматики classify (wc|rg|node|bash|sh): спан,
// начинающийся с другого токена, не исполняется ни при каком раскладе, и предупреждение
// о нём — только шум, тонущий реальные отказ-причины (проверено прогоном guide/06 §6.2:
// `applyDiscount(items, rule)`, `{kind, value}` и т.п. давали ~40 WARN на зелёный план).
const EXEC_START = /^(wc|rg|node|bash|sh)\b/;

// Извлекает backtick-команды из блока каждой задачи tasks.md.
function extractCommands(tasks) {
  const cmds = [];
  for (const t of tasks) {
    const text = t.block.join('\n').replace(/<!--[\s\S]*?-->/g, '');
    for (const m of text.matchAll(/`([^`\n]+)`/g)) {
      const command = m[1].trim();
      if (EXEC_START.test(command) && CANDIDATE.test(command)) cmds.push({ task: t.id, command });
    }
  }
  return cmds;
}

// Проверка грамматики и argv для исполнения. Возвращает [bin, args] либо {reject: reason}.
function classify(cmd, root) {
  if (UNSAFE.test(cmd)) return { reject: 'unsafe command skipped (shell metacharacters)' };
  const tokens = tokenize(cmd);
  const bin = tokens[0];
  if (bin === 'wc' && tokens.length === 3 && tokens[1] === '-l') {
    if (!fs.existsSync(path.resolve(root, tokens[2]))) return { reject: `wc: path not found: ${tokens[2]}` };
    return ['wc', ['-l', path.resolve(root, tokens[2])]];
  }
  if (bin === 'rg' && (tokens[1] === '-c' || tokens[1] === '--count') && tokens.length === 4) {
    if (!fs.existsSync(path.resolve(root, tokens[3]))) return { reject: `rg: path not found: ${tokens[3]}` };
    return ['rg', [tokens[1], tokens[2], path.resolve(root, tokens[3])]];
  }
  // `bash <скрипт>` — та же доверенная область, что и `node <скрипт>`: каркасные гейты пишутся
  // и на шелле (ovd-resolve-base.sh, ovd-check-scope.sh, ovd-run-residual.sh), а задача обязана
  // ссылаться ровно на ту команду, которую действительно прогнали. Иначе единственный способ
  // закрыть `check:local` — квитанция от посторонней команды.
  if ((bin === 'node' || bin === 'bash' || bin === 'sh') && tokens.length >= 2) {
    const script = tokens[1];
    const allowed = allowScripts().map(s => path.resolve(root, s));
    if (!allowed.includes(path.resolve(root, script))) {
      return { reject: `${bin} script not in RECOUNT_ALLOW_SCRIPTS: ${script}` };
    }
    return [bin, [path.resolve(root, script), ...tokens.slice(2)]];
  }
  return { reject: 'command not in allowlist (allowed: wc -l <file>, rg -c <pattern> <file>, node|bash|sh <allowlisted-script>)' };
}

export function recountNumbers(changeDir, { root = process.cwd() } = {}) {
  const results = [];
  const warnings = [];
  const tasksPath = path.join(changeDir, 'tasks.md');
  if (!fs.existsSync(tasksPath)) return { results, warnings };
  const tasks = parseTasks(fs.readFileSync(tasksPath, 'utf8'));
  for (const { task, command } of extractCommands(tasks)) {
    const cls = classify(command, root);
    if (cls.reject) {
      warnings.push({ task, command, reason: cls.reject });
      continue;
    }
    const [bin, args] = cls;
    try {
      const out = execFileSync(bin, args, { encoding: 'utf8', shell: false, timeout: 30000, cwd: root });
      results.push({ task, command, exit_code: 0, value: parseCount(out) });
    } catch (e) {
      // rg/wc с нулём совпадений / nonzero exit — внешний сигнал, значение берём из stdout, если есть
      const out = typeof e.stdout === 'string' ? e.stdout : '';
      results.push({ task, command, exit_code: e.status ?? 1, value: parseCount(out) });
    }
  }
  return { results, warnings };
}

// Расхождение с записанным в квитанции значением (счётчик не «протух», а изменился).
export function recountDiff(results, receipts) {
  const out = [];
  for (const r of results) {
    if (r.value === null) continue;
    const rs = receipts.filter(x => x.task === r.task && x.result && typeof x.result.value === 'number');
    if (!rs.length) continue;
    const last = rs[rs.length - 1];
    if (last.result.value !== r.value) {
      out.push({ task: r.task, expected: last.result.value, actual: r.value, reason: 'recount mismatch vs recorded receipt' });
    }
  }
  return out;
}
