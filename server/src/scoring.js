import { q } from './db.js';
import { problems } from './problems.js';
const PENALTY_MIN = 5;

/** Best submission per (user, problem). Partial credit = passed/total. Penalty = minutes to best + 5 per wrong attempt on solved problems. */
export async function leaderboard(contest, { upTo = Number.MAX_SAFE_INTEGER } = {}) {
  const [users, subs] = await Promise.all([
    q('SELECT id,name FROM users WHERE contest=$1 AND NOT kicked', [contest.code]),
    q("SELECT user_id,problem,verdict,passed,total,created_at FROM submissions WHERE contest=$1 AND verdict NOT IN ('JUDGING','IE') AND created_at<=$2 ORDER BY id", [contest.code, upTo]),
  ]);
  const per = new Map(users.map((u) => [u.id, { id: u.id, name: u.name, points: 0, penalty: 0, last: 0, probs: {} }]));
  const allowed = new Set(contest.problems);
  for (const s of subs) {
    const row = per.get(s.user_id); if (!row || !allowed.has(s.problem)) continue;
    const cur = (row.probs[s.problem] ||= { best: 0, solved: false, wrong: 0, tried: 0, at: 0 });
    if (cur.solved) continue;
    cur.tried++;
    const frac = s.total ? s.passed / s.total : 0;
    if (s.verdict === 'AC') { cur.solved = true; cur.best = 1; cur.at = s.created_at; }
    else { cur.wrong++; if (s.verdict !== 'CE' && frac > cur.best) { cur.best = frac; cur.at = s.created_at; } }
  }
  const rows = [...per.values()].map((r) => {
    for (const [slug, c] of Object.entries(r.probs)) {
      r.points += Math.round((problems[slug]?.points ?? 100) * c.best);
      if (c.best > 0) { r.penalty += (c.at - contest.started_at) / 60000 + (c.solved ? c.wrong * PENALTY_MIN : 0); r.last = Math.max(r.last, c.at); }
      r.probs[slug] = { best: +c.best.toFixed(2), solved: c.solved, tried: c.tried };
    }
    r.penalty = Math.round(r.penalty * 10) / 10;
    return r;
  });
  rows.sort((a, b) => b.points - a.points || a.penalty - b.penalty || a.last - b.last || a.name.localeCompare(b.name));
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}
