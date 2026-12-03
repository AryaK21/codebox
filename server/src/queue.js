import { judge, BACKEND } from '../../judge/judge.js';
import { problems } from './problems.js';
import os from 'node:os';

const WORKERS = +process.env.JUDGE_WORKERS || Math.max(1, os.cpus().length - 1);
const hi = [], lo = []; let active = 0;
console.log(`judge backend=${BACKEND} workers=${WORKERS}`);
export const queueDepth = () => hi.length + lo.length + active;
export const QUEUE_MAX = +process.env.QUEUE_MAX || 2000;
export { BACKEND };
if (process.env.NODE_ENV === 'production' && BACKEND !== 'isolate' && process.env.ALLOW_UNSAFE_JUDGE !== '1') {
  console.error('Refusing to start: isolate sandbox not found. Student code would run unsandboxed. Install isolate (see Dockerfile) or set ALLOW_UNSAFE_JUDGE=1 on a throwaway machine.'); process.exit(1);
}

/** kind 'run' (samples, high priority) or 'submit' (all tests). Resolves with judge result. */
export function enqueue(kind, slug, code) {
  return new Promise((resolve, reject) => { (kind === 'run' ? hi : lo).push({ kind, slug, code, resolve, reject }); pump(); });
}
const free = Array.from({ length: WORKERS }, (_, i) => i + 10);
async function pump() {
  while (free.length && (hi.length || lo.length)) {
    const job = hi.shift() || lo.shift(); const boxId = free.pop(); active++;
    (async () => {
      try {
        const p = problems[job.slug];
        const tests = job.kind === 'run' ? p.tests.filter((t) => t.sample) : p.tests;
        job.resolve(await judge(job.code, tests, { cpu: p.cpu, memMb: p.memMb, boxId, stopOnFail: job.kind === 'submit' }));
      } catch (e) { job.reject(e); } finally { active--; free.push(boxId); pump(); }
    })();
  }
}
