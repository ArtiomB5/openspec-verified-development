import fs from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';

const cmd = process.argv[2] || process.env.TEST_CMD;
if (!cmd) {
  console.error('FAIL: set TEST_CMD (e.g., TEST_CMD="npm test")');
  process.exit(1);
}

const rawSec = Number(process.env.TEST_TIMEOUT_SEC);
const timeoutMs = (Number.isFinite(rawSec) && rawSec > 0 ? rawSec : 300) * 1000;
const junitPath = process.env.TEST_JUNIT_XML || '';
const traceFile = process.env.TEST_TRACE_FILE || 'test-trace.jsonl';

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

const child = spawn(cmd, {
  shell: true,
  detached: process.platform !== 'win32',
  stdio: ['inherit', 'pipe', 'pipe']
});

let stdout = '', stderr = '', timedOut = false;

child.stdout.on('data', d => {
  process.stdout.write(d);
  stdout = (stdout + d).slice(-8000);
});
child.stderr.on('data', d => {
  process.stderr.write(d);
  stderr = (stderr + d).slice(-8000);
});

const timer = setTimeout(() => {
  timedOut = true;
  killTree(child.pid);
}, timeoutMs);

const onSignal = sig => {
  killTree(child.pid);
  process.exit(sig === 'SIGINT' ? 130 : 143);
};
process.once('SIGINT', onSignal);
process.once('SIGTERM', onSignal);

child.on('close', code => {
  clearTimeout(timer);
  const records = [];
  const ts = new Date().toISOString();

  if (junitPath && fs.existsSync(junitPath)) {
    const xml = fs.readFileSync(junitPath, 'utf8');
    for (const m of xml.matchAll(/<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)) {
      const body = m[2];
      if (!body) continue;

      const attrs = m[1];
      const name = attrs.match(/\bname=["']([^"']+)["']/)?.[1] || 'unknown';
      const classname = attrs.match(/\bclassname=["']([^"']+)["']/)?.[1] || '';
      const testId = classname ? `${classname}::${name}` : name;

      const fail = body.match(/<(failure|error)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/);
      if (fail) {
        const failAttrs = fail[2] || '';
        const failBody = (fail[3] || '').trim().replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1').trim();
        const msg = failAttrs.match(/\bmessage=["']([^"']*)["']/)?.[1]
          || failBody.split('\n')[0]
          || fail[1];
        records.push(JSON.stringify({
          test_id: testId,
          status: 'FAIL',
          observed: msg,
          stack: failBody.slice(0, 1500),
          timestamp: ts
        }));
      }
    }
  }

  if (code !== 0 && records.length === 0) {
    records.push(JSON.stringify({
      test_id: 'test-suite',
      status: 'FAIL',
      exit_code: code,
      timed_out: timedOut,
      tail_stderr: stderr.trim().slice(-1500),
      tail_stdout: stdout.trim().slice(-1500),
      timestamp: ts
    }));
  }

  if (records.length > 0) {
    fs.writeFileSync(traceFile, records.join('\n') + '\n');
    process.exit(timedOut ? 124 : (code && code !== 0 ? code : 1));
  }

  if (fs.existsSync(traceFile)) fs.unlinkSync(traceFile);
  process.exit(timedOut ? 124 : (code ?? 0));
});
