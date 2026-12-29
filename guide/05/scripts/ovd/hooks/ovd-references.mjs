// Проверка ссылок tasks.md / Coverage Map на существующие цели (P3).
// Ложные срабатывания — главный риск: поэтому ссылки берутся ТОЛЬКО из явных мест
// (backticks в задачах и колонки Code File / Test / Proof), пути проверяются через
// fs.existsSync (не через rg --files -g), а символы — через rg по идентификатору
// (ast-grep --pattern ClassName.method не находит объявление метода внутри класса).
// Проверяются только ЗАКРЫТЫЕ задачи: у незакрытых create-цели ещё могут не существовать.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseTasks, parseCoverageMap } from './ovd-task-classes.mjs';

const PLACEHOLDER = /^</;                     // <src/path> — шаблонный плейсхолдер
const VERSIONLIKE = /^v?\d+(\.\d+)*$/;        // v1.0, 4.1.8
const URLISH = /^[a-z][a-z0-9+.-]*:\/\//i;    // http(s)://, ftp://
const DELETED = /delet|remov/i;               // REMOVED-требования ссылаются на несуществующее

function stripRef(raw) {
  return raw
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/^[`"'[]+|[`"'\]]+$/g, '')
    .replace(/:\d+(?:-\d+)?$/, '')
    .trim();
}

// Кандидат пути: содержит '/' и одно слово (путь). Токены с пробелами — команды
// ("rm -rf /"), не пути; без слэша — не пути (Node.js, package.json допускаем только
// если лежат в корне — см. exists).
function looksLikePath(tok) {
  return tok.includes('/') && !/\s/.test(tok) && !URLISH.test(tok) && !VERSIONLIKE.test(tok) && !PLACEHOLDER.test(tok) && /\S/.test(tok);
}

// Символьная ссылка ClassName.method — проверка существования метода по его имени
// (rg находит объявление и в классе, и в object literal; отсутствующий метод = broken).
function looksLikeSymbol(tok) {
  return /^[A-Z]\w*\.[a-z]\w*$/.test(tok) && !tok.includes('/');
}

function rgFinds(pattern, root) {
  try {
    execFileSync('rg', ['-l', '--quiet', pattern, '.'], { cwd: root, stdio: ['ignore', 'ignore', 'ignore'], timeout: 30000 });
    return true;
  } catch (e) {
    if (e.code === 'ENOENT') return null;  // rg отсутствует — проверку пропускаем явно
    return false;                          // nonzero = не найдено
  }
}

export function checkReferences(changeDir, { root = process.cwd() } = {}) {
  const tasksPath = path.join(changeDir, 'tasks.md');
  if (!fs.existsSync(tasksPath)) return [];
  const raw = fs.readFileSync(tasksPath, 'utf8');
  const broken = [];
  const warnRg = [];

  const checkPath = (taskId, tok, ctxLine) => {
    if (ctxLine && DELETED.test(ctxLine)) return;          // намеренная ссылка на удаляемое
    if (!looksLikePath(tok)) return;
    const p = path.resolve(root, tok);
    if (!fs.existsSync(p)) broken.push({ task: taskId, ref: tok, reason: 'file not found' });
  };
  const checkSymbol = (taskId, tok) => {
    const method = tok.split('.').pop();
    const found = rgFinds(`\\b${method}\\b`, root);
    if (found === null) warnRg.push({ task: taskId, ref: tok, reason: 'symbol check skipped: rg not found in PATH' });
    else if (!found) broken.push({ task: taskId, ref: tok, reason: 'symbol not found by rg' });
  };

  // 1) backticks в закрытых задачах
  for (const t of parseTasks(raw)) {
    if (!t.checked) continue;
    for (const line of t.block) {
      for (const m of line.matchAll(/`([^`\n]+)`/g)) {
        const tok = stripRef(m[1]);
        if (looksLikePath(tok)) checkPath(t.id, tok, line);
        else if (looksLikeSymbol(tok)) checkSymbol(t.id, tok);
      }
    }
  }

  // 2) Coverage Map: колонки Code File / Test / Proof (кроме Not applicable)
  for (const row of parseCoverageMap(raw)) {
    for (const cell of [row.codeFile, row.testProof]) {
      if (!cell || /not applicable/i.test(row.assurance) || /not checked/i.test(cell)) continue;
      const tok = stripRef(cell);
      if (looksLikePath(tok)) {
        if (!fs.existsSync(path.resolve(root, tok)) && !DELETED.test(row.note)) {
          broken.push({ task: row.req, ref: tok, reason: 'file not found (Coverage Map)' });
        }
      } else if (looksLikeSymbol(tok)) {
        const method = tok.split('.').pop();
        const found = rgFinds(`\\b${method}\\b`, root);
        if (found === false) broken.push({ task: row.req, ref: tok, reason: 'symbol not found by rg (Coverage Map)' });
      }
    }
  }

  for (const w of warnRg) console.warn(`WARN [references]: ${w.ref} — ${w.reason}`);
  return broken;
}
