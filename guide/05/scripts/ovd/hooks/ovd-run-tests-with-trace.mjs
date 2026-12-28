import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';

const cmd = process.argv[2] || process.env.TEST_CMD;
if (!cmd) {
  console.error('FAIL: set TEST_CMD (e.g., TEST_CMD="npm test")');
  process.exit(1);
}

const rawSec = Number(process.env.TEST_TIMEOUT_SEC);
const timeoutMs = (Number.isFinite(rawSec) && rawSec > 0 ? rawSec : 300) * 1000;
const junitPath = process.env.TEST_JUNIT_XML || '';
const traceFile = process.env.TEST_TRACE_FILE || 'test-trace.jsonl';

function decodeXmlEntities(s) {
  return String(s)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function killTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      execFileSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      process.kill(-pid, 'SIGKILL');
    }
  } catch {}
}

if (junitPath && fs.existsSync(junitPath)) {
  try { fs.unlinkSync(junitPath); } catch {}
}
// каталог трейса создаётся до спавна: signal/error-хэндчеры пишут append без mkdir,
// иначе запись о провале теряется молча (контракт «провал фиксируется» нарушался)
try {
  const traceDir = path.dirname(traceFile);
  if (traceDir && traceDir !== '.') fs.mkdirSync(traceDir, { recursive: true });
} catch {}
// старый trace прошлых прогонов не должен смешиваться с записями текущего
try { fs.unlinkSync(traceFile); } catch {}

const child = spawn(cmd, {
  shell: true,
  detached: process.platform !== 'win32',
  stdio: ['inherit', 'pipe', 'pipe']
});

let stdout = '', stderr = '', timedOut = false;
const stdoutDec = new StringDecoder('utf8');
const stderrDec = new StringDecoder('utf8');

child.stdout?.on('data', d => {
  process.stdout.write(d);
  stdout = (stdout + stdoutDec.write(d)).slice(-8000);
});
child.stderr?.on('data', d => {
  process.stderr.write(d);
  stderr = (stderr + stderrDec.write(d)).slice(-8000);
});

const timer = setTimeout(() => {
  timedOut = true;
  killTree(child.pid);
}, timeoutMs);

const onSignal = sig => {
  killTree(child.pid);
  // close-колбэк не отработает (process.exit останавливает событийный цикл) —
  // запись провала по контракту guide/05a создаём здесь, exit_code всегда int
  const exitCode = sig === 'SIGINT' ? 130 : 143;
  try {
    fs.appendFileSync(traceFile, JSON.stringify({
      test_id: 'test-suite',
      status: 'FAIL',
      exit_code: exitCode,
      signal: sig,
      timed_out: false,
      tail_stderr: stderr.trim().slice(-1500),
      tail_stdout: stdout.trim().slice(-1500),
      timestamp: new Date().toISOString()
    }) + '\n');
  } catch {}
  process.exit(exitCode);
};
process.once('SIGINT', onSignal);
process.once('SIGTERM', onSignal);

child.on('error', e => {
  // Неспособность запустить сам shell (spawn error) — контракт «провал фиксируется в
  // test-trace.jsonl» должен выполняться и здесь, а не uncaught-стэком в stderr
  try {
    fs.appendFileSync(traceFile, JSON.stringify({
      test_id: 'test-suite', status: 'FAIL', exit_code: 127, timed_out: false,
      tail_stderr: `spawn error: ${e.message}`, tail_stdout: '', timestamp: new Date().toISOString()
    }) + '\n');
  } catch {}
  process.exit(127);
});

function extractXmlBody(raw) {
  let out = '';
  let last = 0;
  for (const cm of raw.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g)) {
    out += decodeXmlEntities(raw.slice(last, cm.index));
    out += cm[1];
    last = cm.index + cm[0].length;
  }
  out += decodeXmlEntities(raw.slice(last));
  return out.trim();
}

// Значения атрибутов могут содержать кавычку другого вида (message="...property 'foo'...") — матчим только парные
function getXmlAttr(attrs, attr) {
  const m = attrs.match(new RegExp(`\\b${attr}=(?:"([^"]*)"|'([^']*)')`));
  return m ? (m[1] ?? m[2]) : undefined;
}

child.on('close', code => {
  clearTimeout(timer);
  stdout = (stdout + stdoutDec.end()).slice(-8000);
  stderr = (stderr + stderrDec.end()).slice(-8000);
  const records = [];
  const ts = new Date().toISOString();

  if (junitPath && fs.existsSync(junitPath)) {
    const xml = fs.readFileSync(junitPath, 'utf8');
    for (const m of xml.matchAll(/<testcase\b((?:[^>"']|"[^"]*"|'[^']*')*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)) {
      const body = m[2];
      if (!body) continue;

      const attrs = m[1];
      const name = getXmlAttr(attrs, 'name') || 'unknown';
      const classname = getXmlAttr(attrs, 'classname') || '';
      const testId = classname ? `${classname}::${name}` : name;

      for (const fail of body.matchAll(/<(failure|error)\b((?:[^>"']|"[^"]*"|'[^']*')*?)(?:\/>|>([\s\S]*?)<\/\1>)/g)) {
        const failAttrs = fail[2] || '';
        const failBody = extractXmlBody(fail[3] || '');
        const rawMsg = getXmlAttr(failAttrs, 'message');
        const msg = rawMsg !== undefined
          ? decodeXmlEntities(rawMsg)
          : (failBody.split('\n')[0] || fail[1]);
        records.push(JSON.stringify({
          test_id: testId,
          status: 'FAIL',
          observed: msg,
          stack: failBody.slice(0, 1500),
          timestamp: ts
        }));
      }
    }
    // TEST_JUNIT_XML задан, тесты «зелёные», но отчёт пуст/битый — конфигурация репортёра сломана
    if (code === 0 && records.length === 0 && !/<testcase\b/.test(xml)) {
      console.warn(`WARN [test-trace]: JUnit XML at ${junitPath} contains no <testcase> elements — check TEST_JUNIT_XML or the test reporter`);
    }
  }

  if (code !== 0 && records.length === 0) {
    records.push(JSON.stringify({
      test_id: 'test-suite',
      status: 'FAIL',
      // killTree шлёт SIGKILL — close приходит с code=null; контракт обещает int
      exit_code: code === null ? (timedOut ? 124 : 1) : code,
      timed_out: timedOut,
      tail_stderr: stderr.trim().slice(-1500),
      tail_stdout: stdout.trim().slice(-1500),
      timestamp: ts
    }));
  }

  if (records.length > 0) {
    // append + mkdir: signal/error-хэндчеры могли записать строку раньше close-хэндчера;
    // провал записи не должен тонуть uncaught-исключением (контракт — внешний сигнал в stderr)
    try {
      const traceDir = path.dirname(traceFile);
      if (traceDir && traceDir !== '.') fs.mkdirSync(traceDir, { recursive: true });
      fs.appendFileSync(traceFile, records.join('\n') + '\n');
    } catch (e) {
      console.error(`WARN [test-trace]: cannot write ${traceFile}: ${e.message}`);
    }
    process.exit(timedOut ? 124 : (code && code !== 0 ? code : 1));
  }

  if (fs.existsSync(traceFile)) fs.unlinkSync(traceFile);
  process.exit(timedOut ? 124 : (code ?? 0));
});
