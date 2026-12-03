// C judge: compile with gcc, run each test under isolate (if installed) or a prlimit fallback.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, copyFileSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const HAS_ISOLATE = spawnSync('which', ['isolate']).status === 0 && process.env.JUDGE_BACKEND !== 'prlimit';
const USE_CG = process.env.ISOLATE_CG === '1'; // cgroup mode needs systemd + delegated cgroups; default uses rlimits
export const BACKEND = HAS_ISOLATE ? 'isolate' : 'prlimit';
const OUT_CAP = 8 * 1024 * 1024; // legit answers can be large (1e5 lines); infinite spam still hits this fast

const norm = (s) => s.replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').replace(/\n+$/, '');

function run(cmd, args, { input = '', timeoutMs = 10000, cwd, cap = OUT_CAP } = {}) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn(cmd, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '', killed = null, size = 0;
    const kill = (why) => { if (!killed) { killed = why; p.kill('SIGKILL'); } };
    const timer = setTimeout(() => kill('timeout'), timeoutMs);
    p.stdout.on('data', (d) => { size += d.length; if (size > cap) kill('output'); else out += d; });
    p.stderr.on('data', (d) => { if (err.length < 8192) err += d; });
    p.stdin.on('error', () => {});
    p.stdin.end(input);
    p.on('close', (code, signal) => { clearTimeout(timer); resolve({ code, signal, out, err, killed, ms: Date.now() - t0 }); });
    p.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, signal: null, out, err: String(e), killed, ms: 0 }); });
  });
}

export async function compile(code, dir) {
  const src = path.join(dir, 'main.c');
  writeFileSync(src, code);
  const r = await run('gcc', ['-O2', '-std=c17', '-w', '-o', path.join(dir, 'main'), src, '-lm'], { timeoutMs: 15000, cwd: dir });
  if (r.code !== 0) return { ok: false, log: (r.err || 'compile failed').slice(0, 2000).replaceAll(dir + '/', '') };
  return { ok: true };
}

async function runOne(dir, input, { cpu, memMb, boxId }) {
  if (BACKEND === 'isolate') {
    const base = ['--box-id=' + boxId, ...(USE_CG ? ['--cg'] : [])];
    spawnSync('isolate', [...base, '--cleanup']);
    const init = spawnSync('isolate', [...base, '--init'], { encoding: 'utf8' });
    const box = path.join(init.stdout.trim(), 'box');
    copyFileSync(path.join(dir, 'main'), path.join(box, 'main'));
    spawnSync('chmod', ['755', path.join(box, 'main')]);
    const meta = path.join(dir, 'meta');
    const r = await run('isolate', [...base, `--time=${cpu}`, `--wall-time=${cpu * 2 + 1}`, (USE_CG ? `--cg-mem=${memMb * 1024}` : `--mem=${memMb * 1024}`),
      '--processes=1', '--fsize=1024', `--meta=${meta}`, '--run', '--', './main'], { input, timeoutMs: (cpu * 2 + 3) * 1000 });
    const m = Object.fromEntries(existsSync(meta) ? readFileSync(meta, 'utf8').trim().split('\n').map((l) => l.split(':')) : []);
    spawnSync('isolate', [...base, '--cleanup']);
    const st = m.status;
    return {
      out: r.out, ms: Math.round(parseFloat(m.time || 0) * 1000),
      verdict: r.killed === 'output' ? 'OLE' : st === 'TO' ? 'TLE' : st === 'SG' || st === 'RE' ? (m['cg-oom-killed'] ? 'MLE' : 'RE') : st === 'XX' ? 'IE' : 'OK',
    };
  }
  // fallback (dev only, weaker isolation): prlimit CPU/address-space/fsize + wall timer
  const r = await run('prlimit', [`--cpu=${cpu}`, `--as=${(memMb + 64) * 1024 * 1024}`, '--fsize=1048576', '--core=0',
    path.join(dir, 'main')], { input, timeoutMs: cpu * 2000 + 500, cwd: dir });
  let verdict = 'OK';
  if (r.killed === 'timeout' || r.signal === 'SIGXCPU' || (r.signal === 'SIGKILL' && r.ms >= cpu * 900)) verdict = 'TLE';
  else if (r.killed === 'output') verdict = 'OLE';
  else if (r.signal || r.code !== 0) verdict = /memory|alloc/i.test(r.err) ? 'MLE' : 'RE';
  return { out: r.out, ms: r.ms, verdict };
}

/** tests: [{input, output}]. Stops at first failure. Returns {verdict, passed, total, ms, log} */
export async function judge(code, tests, { cpu = 2, memMb = 256, boxId = 0, stopOnFail = true } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'cj-'));
  try {
    const c = await compile(code, dir);
    if (!c.ok) return { verdict: 'CE', passed: 0, total: tests.length, ms: 0, log: c.log, results: [] };
    let passed = 0, maxMs = 0, verdict = 'AC';
    const results = [];
    for (const t of tests) {
      const r = await runOne(dir, t.input, { cpu, memMb, boxId });
      maxMs = Math.max(maxMs, r.ms);
      let v = r.verdict;
      if (v === 'OK') v = norm(r.out) === norm(t.output) ? 'AC' : 'WA';
      results.push({ verdict: v, ms: r.ms, out: r.out.slice(0, 2000) });
      if (v === 'AC') passed++;
      else { if (verdict === 'AC') verdict = v; if (stopOnFail) break; }
    }
    return { verdict, passed, total: tests.length, ms: maxMs, log: '', results };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
