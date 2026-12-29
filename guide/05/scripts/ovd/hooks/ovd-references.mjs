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
// Ведущий '/' — имя слэш-команды клиента (/ovd-goldfish-review, /openspec-archive-change):
// план пишет их в бэктиках штатно, резолв от корня давал ложные broken_refs
// (проверено прогоном guide/06 §6.2). Настоящие absolute-пути в tasks.md не приняты;
// если такой всё же нужен и существует — проверка его просто пропустит (lenient-направление).
function looksLikePath(tok) {
  return tok.includes('/') && !tok.startsWith('/') && !/\s/.test(tok) && !URLISH.test(tok) && !VERSIONLIKE.test(tok) && !PLACEHOLDER.test(tok) && /\S/.test(tok);
}

// Символьная ссылка ClassName.method — проверка существования метода по его имени
// (rg находит объявление и в классе, и в object literal; отсутствующий метод = broken).
function looksLikeSymbol(tok) {
  return /^[A-Z]\w*\.[a-z]\w*$/.test(tok) && !tok.includes('/');
}

// Поиск символа — только по коду: tasks.md/specs/README сами содержат упоминания,
// и rg без скоупов находил бы имя метода в самой задаче → ложный «чисто».
const SCOPE_GLOBS = ['-g', '!.git/**', '-g', '!**/*.md', '-g', '!openspec/**', '-g', '!node_modules/**', '-g', '!.tmp/**'];

function rgFinds(pattern, root) {
  try {
    execFileSync('rg', ['-l', '--quiet', ...SCOPE_GLOBS, pattern, '.'], { cwd: root, stdio: ['ignore', 'ignore', 'ignore'], timeout: 30000 });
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
  // Ссылка на собственный файл change (`openspec/changes/<id>/evidence/index.json`) обязана
  // жить вместе с каталогом: после переноса в `archive/2026-MM-DD-<id>/` путь из задачи
  // становится битым, и Stop-хук навечно блокировал бы корректно заархивированный change
  // (поймано прогоном guide/06 §6.1: `broken_refs` на уже закрытом change).
  const selfName = path.basename(changeDir).replace(/^\d{4}-\d{2}-\d{2}-/, '');

  const checkPath = (taskId, tok, ctxLine) => {
    if (ctxLine && DELETED.test(ctxLine)) return;          // намеренная ссылка на удаляемое
    if (!looksLikePath(tok)) return;
    let abs = path.resolve(root, tok);
    if (!fs.existsSync(abs)) {
      // `openspec/changes/<id>/…` и `openspec/changes/archive/[<date>-]<id>/…` — один и тот же
      // файл change: после переноса каталога ссылка остаётся живой.
      const self = tok.match(/^openspec\/changes\/(?:archive\/)?([^/]+)\/(.+)$/) ||
                   tok.match(/^openspec\/changes\/archive\/[^/]+\/([^/]+)\/(.+)$/);
      if (self && self[1].replace(/^\d{4}-\d{2}-\d{2}-/, '') === selfName) abs = path.join(changeDir, self[2]);
    }
    if (!fs.existsSync(abs)) {
      // часть путей план пишет относительно каталога change (`specs/pricing/spec.md`) —
      // второй кандидат, иначе живая ссылка даёт ложный broken_refs (прогон guide/06 §6.2).
      abs = path.resolve(changeDir, tok);
    }
    if (/[?*[\]]/.test(tok) && typeof fs.globSync === 'function') {
      // glob-ссылка (`src/g/*.ts`): живая, если маска раскрывается хотя бы в один файл
      let hits = [];
      try { hits = fs.globSync(abs); } catch {}
      if (!hits.length) broken.push({ task: taskId, ref: tok, reason: 'glob matches no file' });
      return;
    }
    if (!fs.existsSync(abs)) broken.push({ task: taskId, ref: tok, reason: 'file not found' });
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
      if (looksLikePath(tok)) checkPath(row.req, tok, row.note);
      else if (looksLikeSymbol(tok)) {
        const method = tok.split('.').pop();
        const found = rgFinds(`\\b${method}\\b`, root);
        if (found === false) broken.push({ task: row.req, ref: tok, reason: 'symbol not found by rg (Coverage Map)' });
      }
    }
  }

  for (const w of warnRg) console.warn(`WARN [references]: ${w.ref} — ${w.reason}`);
  return broken;
}
