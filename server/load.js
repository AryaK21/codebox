// Usage: node load.js [baseUrl] [users=200] [subsPerUser=3]. Needs a running server. Checks sockets + judge throughput.
import { io } from '../web/node_modules/socket.io-client/build/esm/index.js';
import { readFileSync } from 'node:fs';
const B = process.argv[2] || 'http://localhost:3000', N = +process.argv[3] || 200, SUBS = +process.argv[4] || 3, A = process.env.ADMIN_PASSWORD || 'admin';
const j = async (m, u, body, h = {}) => { const r = await fetch(B + u, { method: m, headers: { 'content-type': 'application/json', ...h }, body: body && JSON.stringify(body) }); return { s: r.status, ...(await r.json().catch(() => ({}))) }; };
const ad = { 'x-admin': A };
const c = await j('POST', '/api/admin/contests', { name: 'load', durationMin: 10, problems: ['array-sum', 'count-primes', 'max-subarray'] }, ad);
const users = await Promise.all(Array.from({ length: N }, (_, i) => j('POST', '/api/join', { code: c.code, name: 'u' + i })));
const bad = users.filter((u) => !u.token).length; if (bad) { console.error(bad + ' joins failed (' + users.find((u) => !u.token).error + '). Start server with JOIN_PER_MIN=100000 for load tests.'); process.exit(1); }
let boards = 0, verdicts = 0; const lat = [];
const socks = users.map((u) => { const s = io(B, { auth: { token: u.token, room: c.code }, transports: ['websocket'] }); s.on('board', () => boards++); s.on('verdict', (v) => { verdicts++; lat.push(Date.now() - s.t0); }); return s; });
await new Promise((r) => setTimeout(r, 1500));
await j('POST', `/api/admin/contests/${c.code}/start`, {}, ad);
const ref = (s) => readFileSync(`../problems/${s}/ref.c`, 'utf8'), probs = ['array-sum', 'count-primes', 'max-subarray'];
const t0 = Date.now(); let rl = 0;
await Promise.all(users.map(async (u, i) => { for (let k = 0; k < SUBS; k++) {
  const p = probs[(i + k) % 3]; socks[i].t0 = Date.now();
  const r = await j('POST', '/api/submit', { problem: p, code: i % 4 === 0 ? '#include <stdio.h>\nint main(){puts("0");}' : ref(p) }, { 'x-token': u.token });
  if (r.s !== 200) { rl++; (globalThis.st ||= {})[r.s + ' ' + r.error] = (globalThis.st[r.s + ' ' + r.error] || 0) + 1; } await new Promise((x) => setTimeout(x, 8100)); } }));
await new Promise((r) => setTimeout(r, 8000));
lat.sort((a, b) => a - b);
console.log({ users: N, verdicts, expected: N * SUBS - rl, rateLimited: rl, boardsPushed: boards, p50ms: lat[lat.length >> 1], p95ms: lat[Math.floor(lat.length * 0.95)], totalSec: ((Date.now() - t0) / 1000) | 0 });
const b = await j('GET', `/api/board/${c.code}`); console.log('non-200:', globalThis.st); console.log('top3', b.rows.slice(0, 3).map((r) => r.name + ':' + r.points));
socks.forEach((s) => s.close()); process.exit(0);
