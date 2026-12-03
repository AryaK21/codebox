import Fastify from 'fastify';
import fstatic from '@fastify/static';
import { Server } from 'socket.io';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { q, one, pool, migrate } from './db.js';
import { problems, publicProblem } from './problems.js';
import { leaderboard } from './scoring.js';
import { enqueue, queueDepth, QUEUE_MAX, BACKEND } from './queue.js';

const PROD = process.env.NODE_ENV === 'production';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || (PROD ? '' : 'admin');
if (PROD && (ADMIN_PASSWORD.length < 8 || ADMIN_PASSWORD === 'admin')) { console.error('Refusing to start: set ADMIN_PASSWORD (8+ chars) in production'); process.exit(1); }
const PORT = +process.env.PORT || 3000;
const MAX_CODE = 50_000;
const CORS = process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : false; // same-origin by default
const now = () => Date.now();

await migrate();
const app = Fastify({ logger: { level: PROD ? 'warn' : 'error' }, bodyLimit: 200_000, trustProxy: process.env.TRUST_PROXY === '1' });
const io = new Server(app.server, { cors: CORS ? { origin: CORS } : undefined, maxHttpBufferSize: 1e5 });

// ---------- helpers & caches ----------
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const fail = (reply, code, error) => reply.code(code).send({ error });
const contests = new Map();   // code -> contest row (single-instance cache, invalidated on every admin write)
const tokens = new Map();     // token -> {user, at}
async function getContest(code, fresh = false) {
  code = String(code || '').toUpperCase().slice(0, 16); if (!code) return null;
  if (!fresh && contests.has(code)) return contests.get(code);
  const c = await one('SELECT * FROM contests WHERE code=$1', [code]);
  if (c) contests.set(code, c); else contests.delete(code);
  return c || null;
}
async function userByToken(t) {
  if (typeof t !== 'string' || t.length !== 32) return null;
  const hit = tokens.get(t); if (hit && now() - hit.at < 30_000) return hit.user;
  const u = await one('SELECT * FROM users WHERE token=$1 AND NOT kicked', [t]);
  if (u) tokens.set(t, { user: u, at: now() }); else tokens.delete(t);
  return u || null;
}
const contestView = (c) => ({ code: c.code, name: c.name, state: c.state, startedAt: c.started_at, endsAt: c.ends_at, frozen: c.frozen, durationMin: c.duration_min, serverNow: now() });
const isAdmin = (v) => typeof v === 'string' && ADMIN_PASSWORD && safeEq(v, ADMIN_PASSWORD);

// tiny in-memory rate limiter: key -> [count, windowStart]
const hits = new Map();
const limited = (key, max, windowMs) => { const t = now(), h = hits.get(key); if (!h || t - h[1] > windowMs) { hits.set(key, [1, t]); return false; } return ++h[0] > max; };
setInterval(() => { const t = now(); for (const [k, h] of hits) if (t - h[1] > 120_000) hits.delete(k); for (const [k, v] of tokens) if (t - v.at > 60_000) tokens.delete(k); }, 60_000).unref();

// ---------- timers / broadcasting ----------
const active = new Map(); // running contest code -> endsAt
for (const c of await q("SELECT code,ends_at FROM contests WHERE state='running'")) active.set(c.code, c.ends_at);
setInterval(async () => {
  for (const [code, endsAt] of active) if (now() >= endsAt) {
    active.delete(code);
    try { await q("UPDATE contests SET state='ended' WHERE code=$1", [code]); const c = await getContest(code, true); broadcastState(c); await sendBoard(c); } catch (e) { console.error('tick', e.message); active.set(code, endsAt); }
  }
}, 1000).unref();

const frozenAt = new Map();
async function boardFor(c, live) {
  if (c.frozen && !live) { if (!frozenAt.has(c.code)) frozenAt.set(c.code, now()); return leaderboard(c, { upTo: frozenAt.get(c.code) }); }
  frozenAt.delete(c.code); return leaderboard(c);
}
async function sendBoard(c) {
  c = await getContest(c.code, true); if (!c) return;
  const probs = c.problems, frozen = c.frozen;
  io.to('c:' + c.code).emit('board', { rows: await boardFor(c, false), frozen, probs });
  if (io.sockets.adapter.rooms.has('admin:' + c.code)) io.to('admin:' + c.code).emit('board', { rows: await boardFor(c, true), frozen, probs, admin: true });
}
const boardTimers = new Map();
function broadcastBoard(c) { // coalesce bursts of verdicts into one recompute per 400ms
  if (boardTimers.has(c.code)) return;
  boardTimers.set(c.code, setTimeout(() => { boardTimers.delete(c.code); sendBoard(c).catch((e) => console.error('board', e.message)); }, 400));
}
const broadcastState = (c) => io.to('c:' + c.code).to('admin:' + c.code).emit('state', contestView(c));
const lobbyList = async (code) => (await q('SELECT name FROM users WHERE contest=$1 AND NOT kicked ORDER BY joined_at', [code])).map((u) => u.name);
const broadcastLobby = async (code) => io.to('c:' + code).to('admin:' + code).emit('lobby', await lobbyList(code));

// ---------- hooks ----------
app.addHook('onSend', async (req, reply) => { reply.header('x-content-type-options', 'nosniff').header('x-frame-options', 'DENY').header('referrer-policy', 'same-origin'); if (req.url.startsWith('/api')) reply.header('cache-control', 'no-store'); });
app.addHook('preHandler', async (req, reply) => {
  if (!req.url.startsWith('/api/admin')) return;
  if (limited('adminfail:' + req.ip, 10, 60_000)) return fail(reply, 429, 'Too many attempts');
  if (!isAdmin(req.headers['x-admin'])) return fail(reply, 401, 'Bad admin password');
  hits.delete('adminfail:' + req.ip);
});
app.setErrorHandler((err, req, reply) => { if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: err.message }); console.error(req.method, req.url, err); reply.code(500).send({ error: 'Server error' }); });

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const auth = async (req, reply) => { const u = await userByToken(req.headers['x-token']); if (!u) { fail(reply, 401, 'Session expired'); return null; } return u; };

// ---------- public / player API ----------
app.get('/healthz', async (req, reply) => { try { await pool.query('SELECT 1'); return { ok: true, judge: BACKEND, queue: queueDepth() }; } catch { return fail(reply, 503, 'db down'); } });

app.post('/api/join', async (req, reply) => {
  if (limited('join:' + req.ip, +process.env.JOIN_PER_MIN || 60, 60_000)) return fail(reply, 429, 'Too many joins from this network, wait a minute');
  const c = await getContest(str(req.body?.code, 16)); if (!c) return fail(reply, 404, 'Room code not found');
  const nm = str(req.body?.name, 24).replace(/\s+/g, ' ').trim(); if (nm.length < 2) return fail(reply, 400, 'Enter a name (2+ chars)');
  if (c.state === 'ended') return fail(reply, 400, 'Contest already ended');
  const token = randomBytes(16).toString('hex');
  try { await q('INSERT INTO users(contest,name,token,joined_at) VALUES($1,$2,$3,$4)', [c.code, nm, token, now()]); }
  catch (e) { if (e.code === '23505') return fail(reply, 409, 'That name is taken in this room'); throw e; }
  broadcastLobby(c.code); broadcastBoard(c);
  return { token, name: nm, contest: contestView(c) };
});

app.get('/api/me', async (req, reply) => { const u = await auth(req, reply); if (!u) return; return { name: u.name, contest: contestView(await getContest(u.contest)) }; });

app.get('/api/problems', async (req, reply) => {
  const u = await auth(req, reply); if (!u) return;
  const c = await getContest(u.contest);
  if (c.state === 'lobby') return fail(reply, 403, 'Contest has not started');
  const drafts = Object.fromEntries((await q('SELECT problem,code FROM drafts WHERE user_id=$1', [u.id])).map((d) => [d.problem, d.code]));
  return { problems: c.problems.map((s) => publicProblem(problems[s])), drafts };
});

app.put('/api/draft', async (req, reply) => {
  const u = await auth(req, reply); if (!u) return;
  const { problem, code } = req.body || {}; if (!problems[problem] || typeof code !== 'string' || code.length > MAX_CODE) return fail(reply, 400, 'Bad draft');
  await q('INSERT INTO drafts(user_id,problem,code) VALUES($1,$2,$3) ON CONFLICT(user_id,problem) DO UPDATE SET code=EXCLUDED.code', [u.id, problem, code]);
  return { ok: true };
});

async function guard(req, reply, kind) {
  const u = await auth(req, reply); if (!u) return null;
  const c = await getContest(u.contest);
  if (c.state !== 'running' || now() > c.ends_at) { fail(reply, 403, c.state === 'lobby' ? 'Contest has not started' : 'Contest is over'); return null; }
  const { problem, code } = req.body || {};
  if (typeof problem !== 'string' || !c.problems.includes(problem) || typeof code !== 'string' || !code.trim()) { fail(reply, 400, 'Bad request'); return null; }
  if (code.length > MAX_CODE) { fail(reply, 400, 'Code too long'); return null; }
  const gap = kind === 'run' ? 3000 : 8000;
  if (limited(`${kind}:${u.id}`, 1, gap)) { fail(reply, 429, `Wait ${gap / 1000}s between ${kind}s`); return null; }
  if (queueDepth() > QUEUE_MAX) { fail(reply, 503, 'Judge is busy, try again in a few seconds'); return null; }
  return { u, c, problem, code };
}

app.post('/api/run', async (req, reply) => {
  const g = await guard(req, reply, 'run'); if (!g) return;
  const r = await enqueue('run', g.problem, g.code);
  const samples = problems[g.problem].tests.filter((t) => t.sample);
  return { verdict: r.verdict, log: r.log, results: r.results.map((x, i) => ({ verdict: x.verdict, ms: x.ms, out: x.out, expected: samples[i]?.output })) };
});

function judgeSubmission(sub) {
  return enqueue('submit', sub.problem, sub.code).then(async (r) => {
    await q('UPDATE submissions SET verdict=$1,passed=$2,total=$3,ms=$4,log=$5 WHERE id=$6', [r.verdict, r.passed, r.total, r.ms, r.log, sub.id]);
    io.to('u:' + sub.user_id).emit('verdict', { id: sub.id, problem: sub.problem, verdict: r.verdict, passed: r.passed, total: r.total, ms: r.ms, log: r.log });
    const c = await getContest(sub.contest); if (c) broadcastBoard(c);
  }).catch(async (e) => {
    console.error('judge error', sub.id, e.message);
    await q("UPDATE submissions SET verdict='IE' WHERE id=$1", [sub.id]).catch(() => {});
    io.to('u:' + sub.user_id).emit('verdict', { id: sub.id, problem: sub.problem, verdict: 'IE', passed: 0, total: 0, ms: 0, log: 'Judge error, please resubmit' });
  });
}

app.post('/api/submit', async (req, reply) => {
  const g = await guard(req, reply, 'submit'); if (!g) return;
  const row = await one("INSERT INTO submissions(contest,user_id,problem,code,verdict,created_at) VALUES($1,$2,$3,$4,'JUDGING',$5) RETURNING id", [g.c.code, g.u.id, g.problem, g.code, now()]);
  judgeSubmission({ id: row.id, contest: g.c.code, user_id: g.u.id, problem: g.problem, code: g.code });
  return { id: row.id };
});
// crash recovery: anything left JUDGING by a previous process is judged again
for (const s of await q("SELECT id,contest,user_id,problem,code FROM submissions WHERE verdict='JUDGING' ORDER BY id")) judgeSubmission(s);

app.get('/api/submissions', async (req, reply) => { const u = await auth(req, reply); if (!u) return; return q('SELECT id,problem,verdict,passed,total,ms,created_at FROM submissions WHERE user_id=$1 ORDER BY id DESC LIMIT 100', [u.id]); });
app.get('/api/board/:code', async (req, reply) => {
  const c = await getContest(req.params.code); if (!c) return fail(reply, 404, 'No such room');
  return { rows: await boardFor(c, false), frozen: c.frozen, probs: c.problems, contest: contestView(c) };
});

// ---------- admin API ----------
app.get('/api/admin/problems', async () => Object.values(problems).map((p) => ({ slug: p.slug, title: p.title, points: p.points, difficulty: p.difficulty })));
app.get('/api/admin/contests', async () => (await q("SELECT c.*, (SELECT COUNT(*) FROM users u WHERE u.contest=c.code AND NOT u.kicked) AS players FROM contests c ORDER BY created_at DESC LIMIT 50")).map((c) => ({ ...contestView(c), problems: c.problems, players: c.players })));
app.post('/api/admin/contests', async (req, reply) => {
  const { name, durationMin = 30, problems: ps } = req.body || {};
  if (!Array.isArray(ps) || !ps.length || ps.length > 20 || ps.some((s) => !problems[s]) || new Set(ps).size !== ps.length) return fail(reply, 400, 'Pick valid, distinct problems');
  const dur = Math.min(600, Math.max(1, Math.floor(+durationMin) || 30));
  let code; do { code = Array.from(randomBytes(4), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join(''); } while (await getContest(code, true));
  await q('INSERT INTO contests(code,name,duration_min,problems,created_at) VALUES($1,$2,$3,$4,$5)', [code, str(name, 60) || 'Clash of Coders', dur, JSON.stringify(ps), now()]);
  return contestView(await getContest(code, true));
});
app.post('/api/admin/contests/:code/kick', async (req, reply) => {
  const c = await getContest(req.params.code, true); if (!c) return fail(reply, 404, 'No such room');
  await q('UPDATE users SET kicked=TRUE WHERE contest=$1 AND name=$2', [c.code, str(req.body?.name, 24)]); tokens.clear();
  broadcastLobby(c.code); broadcastBoard(c); return { ok: true };
});
app.post('/api/admin/contests/:code/:action', async (req, reply) => {
  const c = await getContest(req.params.code, true); if (!c) return fail(reply, 404, 'No such room');
  const a = req.params.action, t = now();
  if (a === 'start') { if (c.state !== 'lobby') return fail(reply, 400, 'Already started'); await q("UPDATE contests SET state='running',started_at=$1,ends_at=$2 WHERE code=$3", [t, t + c.duration_min * 60000, c.code]); }
  else if (a === 'end') await q("UPDATE contests SET state='ended',ends_at=LEAST($1::bigint, COALESCE(ends_at,$1::bigint)) WHERE code=$2", [t, c.code]);
  else if (a === 'extend') { if (c.state !== 'running') return fail(reply, 400, 'Not running'); await q('UPDATE contests SET ends_at=ends_at+60000*$1 WHERE code=$2', [Math.min(60, Math.max(1, Math.floor(+req.body?.minutes) || 5)), c.code]); }
  else if (a === 'freeze') await q('UPDATE contests SET frozen=NOT frozen WHERE code=$1', [c.code]);
  else return fail(reply, 400, 'Unknown action');
  const n = await getContest(c.code, true);
  if (n.state === 'running') active.set(n.code, n.ends_at); else active.delete(n.code);
  broadcastState(n); await sendBoard(n); return contestView(n);
});
const csvCell = (v) => { v = String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replaceAll('"', '""') + '"'; }; // defuse spreadsheet formula injection
app.get('/api/admin/contests/:code/export.csv', async (req, reply) => {
  const c = await getContest(req.params.code, true); if (!c) return fail(reply, 404, 'No such room');
  const rows = await leaderboard(c);
  const csv = [['rank', 'name', 'points', 'penalty_min', ...c.problems].map(csvCell).join(','), ...rows.map((r) => [r.rank, r.name, r.points, r.penalty, ...c.problems.map((p) => (r.probs[p]?.solved ? 'AC' : r.probs[p] ? Math.round(r.probs[p].best * 100) + '%' : '-'))].map(csvCell).join(','))].join('\n');
  return reply.header('content-type', 'text/csv').header('content-disposition', `attachment; filename=${c.code}.csv`).send(csv);
});
app.get('/api/admin/stats', async () => ({ queue: queueDepth(), judge: BACKEND }));

// ---------- sockets ----------
io.on('connection', async (sock) => {
  try {
    const { token, admin, room } = sock.handshake.auth || {};
    const c = await getContest(room); if (!c) return sock.disconnect(true);
    const code = c.code;
    if (admin !== undefined) {
      if (!isAdmin(admin)) return sock.disconnect(true);
      sock.join('admin:' + code); sock.emit('lobby', await lobbyList(code)); sock.emit('state', contestView(c));
      return sock.emit('board', { rows: await boardFor(c, true), frozen: c.frozen, probs: c.problems, admin: true });
    }
    const u = token ? await userByToken(token) : null;
    sock.join('c:' + code); // no token = spectator (big screen) gets the public view
    if (u && u.contest === code) sock.join('u:' + u.id);
    sock.emit('lobby', await lobbyList(code)); sock.emit('state', contestView(c));
    sock.emit('board', { rows: await boardFor(c, false), frozen: c.frozen, probs: c.problems });
  } catch (e) { console.error('socket', e.message); sock.disconnect(true); }
});

// ---------- static web ----------
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'web', 'dist');
if (existsSync(dist)) {
  await app.register(fstatic, { root: dist, maxAge: '1h', setHeaders: (res, p) => { if (p.endsWith('index.html')) res.setHeader('cache-control', 'no-cache'); } });
  app.setNotFoundHandler((req, reply) => (req.url.startsWith('/api') ? fail(reply, 404, 'Not found') : reply.sendFile('index.html')));
}
await app.listen({ port: PORT, host: '0.0.0.0' });
console.log(`Clash of Coders on :${PORT} | judge=${BACKEND} | ${Object.keys(problems).length} problems | admin password ${ADMIN_PASSWORD === 'admin' ? "is the DEFAULT 'admin'" : 'set'}`);

// ---------- graceful shutdown ----------
let closing = false;
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, async () => {
  if (closing) return; closing = true; console.log('shutting down');
  setTimeout(() => process.exit(1), 10_000).unref();
  try { io.close(); await app.close(); await pool.end(); } catch {}
  process.exit(0);
});
process.on('unhandledRejection', (e) => console.error('unhandledRejection', e));
