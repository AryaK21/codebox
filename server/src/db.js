import pg from 'pg';

// bigint (int8, COUNT) -> JS number. All our ids / epoch-ms values are far below 2^53.
pg.types.setTypeParser(20, (v) => Number(v));

const url = process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL is required (Postgres / Supabase connection string)'); process.exit(1); }
const local = /@(localhost|127\.0\.0\.1|postgres|db)(:|\/)/.test(url);
const useSsl = process.env.PGSSL ? process.env.PGSSL !== '0' : !local; // Supabase requires TLS
export const pool = new pg.Pool({
  connectionString: url, max: +process.env.PG_POOL_MAX || 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000,
  ssl: useSsl ? { rejectUnauthorized: process.env.PGSSL_STRICT === '1' } : undefined,
});
pool.on('error', (e) => console.error('pg pool error', e.message));

export const q = async (text, params) => (await pool.query(text, params)).rows;
export const one = async (text, params) => (await pool.query(text, params)).rows[0];

export async function migrate() {
  await pool.query(`
CREATE TABLE IF NOT EXISTS contests(
  code TEXT PRIMARY KEY, name TEXT NOT NULL, duration_min INT NOT NULL, problems JSONB NOT NULL,
  state TEXT NOT NULL DEFAULT 'lobby', started_at BIGINT, ends_at BIGINT, frozen BOOLEAN NOT NULL DEFAULT FALSE, created_at BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS users(
  id BIGSERIAL PRIMARY KEY, contest TEXT NOT NULL REFERENCES contests(code) ON DELETE CASCADE, name TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE, kicked BOOLEAN NOT NULL DEFAULT FALSE, joined_at BIGINT NOT NULL, UNIQUE(contest, name));
CREATE TABLE IF NOT EXISTS submissions(
  id BIGSERIAL PRIMARY KEY, contest TEXT NOT NULL REFERENCES contests(code) ON DELETE CASCADE, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  problem TEXT NOT NULL, code TEXT NOT NULL, verdict TEXT NOT NULL DEFAULT 'JUDGING', passed INT NOT NULL DEFAULT 0, total INT NOT NULL DEFAULT 0,
  ms INT NOT NULL DEFAULT 0, log TEXT NOT NULL DEFAULT '', created_at BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS sub_contest_idx ON submissions(contest, user_id, problem);
CREATE INDEX IF NOT EXISTS sub_user_idx ON submissions(user_id, id DESC);
CREATE INDEX IF NOT EXISTS sub_pending_idx ON submissions(verdict) WHERE verdict = 'JUDGING';
CREATE TABLE IF NOT EXISTS drafts(user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, problem TEXT NOT NULL, code TEXT NOT NULL, PRIMARY KEY(user_id, problem));

-- Supabase exposes the public schema through its REST API. Lock every table: RLS on with no policies,
-- and no grants to the API roles. Our server connects as the table owner (postgres), which is unaffected.
ALTER TABLE contests ENABLE ROW LEVEL SECURITY; ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions ENABLE ROW LEVEL SECURITY; ALTER TABLE drafts ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON contests, users, submissions, drafts FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON contests, users, submissions, drafts FROM authenticated; END IF;
END $$;`);
}
