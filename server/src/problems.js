import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'problems');
export const problems = {};
for (const d of readdirSync(root)) {
  if (!statSync(path.join(root, d)).isDirectory()) continue;
  const meta = JSON.parse(readFileSync(path.join(root, d, 'meta.json'), 'utf8'));
  problems[d] = { ...meta, statement: readFileSync(path.join(root, d, 'problem.md'), 'utf8'), tests: JSON.parse(readFileSync(path.join(root, d, 'tests.json'), 'utf8')) };
}
export const publicProblem = (p) => ({ slug: p.slug, title: p.title, points: p.points, difficulty: p.difficulty, statement: p.statement,
  samples: p.tests.filter((t) => t.sample).map(({ input, output }) => ({ input, output })) });
