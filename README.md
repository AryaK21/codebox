# Clash of Coders

Live C coding contest: Kahoot-style join code, lobby and live leaderboard, with a LeetCode-style editor (Run samples / Submit against hidden tests).
16 problems (easy → hard), server-side timer, freeze, podium, CSV export, big-screen view.

## Architecture (and what Supabase can host)
```
players / host / projector ──HTTPS+WebSocket──▶  Node server + judge (gcc + isolate)  ──▶  Postgres (Supabase)
```
- **Supabase hosts the database only.** It cannot run gcc, the isolate sandbox, or a long-lived WebSocket server.
- The **server + judge run on any machine that can run a privileged Docker container**: a VPS (Hetzner, DigitalOcean, EC2), Fly.io, or a laptop on the event LAN.
- Run **one instance only.** Rate limits, caches, the judge queue and Socket.IO rooms are in memory. Scale up by giving that one machine more cores (`JUDGE_WORKERS`).
- Tables have row-level security on with no policies, so Supabase's public API (anon key) cannot read code, tokens or names. The server connects with the `postgres` role, which is unaffected.

## Quick start (local, no Docker)
Needs Node 24+, `gcc`, and a Postgres.
```
docker run -d --name cb-pg -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=codebox -p 5432:5432 postgres:16-alpine
(cd server && npm i) && (cd web && npm i && npx vite build) && (cd problems && node gen.js)
DATABASE_URL=postgres://postgres:pw@localhost:5432/codebox ADMIN_PASSWORD=admin node server/src/index.js
```
Open http://localhost:3000. Without `isolate`, the judge falls back to `prlimit` (CPU/memory/file limits only, no isolation). That is fine for local preview and **refused when `NODE_ENV=production`**.

## Deploy with Supabase
1. Supabase → New project. Settings → Database → Connection string → copy the **Session pooler** URI (port 5432).
2. On the server machine: `cp .env.example .env`, fill `ADMIN_PASSWORD` (8+ chars) and `DATABASE_URL`.
3. `docker compose up -d --build` (privileged container, `isolate` sandbox). Tables are created on first start.
4. Put HTTPS in front (the admin password travels in a header). Fly/Render/Railway give TLS; on a VPS use Caddy (`reverse_proxy localhost:3000`) and set `TRUST_PROXY=1`.
5. Check `https://<host>/healthz` returns `{"ok":true,"judge":"isolate",...}`. If it says `prlimit`, the sandbox is not active.

Event on a college LAN with no internet: run the same compose with `--profile localdb` (local Postgres container) and give players `http://<host-LAN-IP>:3000`. The editor is bundled and needs no CDN.

## Event flow
1. Host opens `/admin`, logs in, picks problems (default 1 easy + 2 medium + 2 hard) and duration, creates a room.
2. Projector: `/screen/<CODE>`. Players: `http://<host>` → code + name.
3. **Start**. Timer is server-side; late submissions are rejected. Host can +5 min, freeze the board, end, kick, export CSV.

## Operations
- Crash-safe: submissions left `JUDGING` by a crash are re-judged on restart. Players' drafts are saved to the DB.
- `GET /healthz` for monitors. SIGTERM shuts down cleanly.
- Per-user limits: 1 run / 3 s, 1 submit / 8 s. Per-IP: 60 joins / min (`JOIN_PER_MIN`). Admin login: 10 tries / min / IP.
- Sizing: one submission costs ~0.3 s of CPU (gcc dominates). Measured on 8 cores with the DB and load generator on the same box: ~9 judged submissions/s. A 200-user burst of simultaneous submits drains in 20-30 s. Real contests are much less bursty; use 8+ cores for 200 players.

## Problems
`problems/gen.js` + `problems/more.js` define problems, reference solutions and generate tests from a fixed seed (`tests.json` is git-ignored and built in the Docker image). Add a problem by adding an entry with `slug,title,points,difficulty,md,ref,samples,gen,solve`, then `node problems/gen.js && node judge/selftest.js` (checks every reference solution passes and bad programs get the right verdict).

## Checks
`node judge/selftest.js` · `DATABASE_URL=... node server/src/index.js` then `node server/e2e.js <url>` · `JOIN_PER_MIN=100000` on the server + `node server/load.js <url> 200 3`
