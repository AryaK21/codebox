// Verifies each problem's ref.c is accepted and a few bad programs get the right verdicts.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { judge, BACKEND } from './judge.js';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'problems');
console.log('backend:', BACKEND);
let bad = 0;
for (const slug of readdirSync(root).filter((d) => statSync(path.join(root, d)).isDirectory())) {
  const tests = JSON.parse(readFileSync(path.join(root, slug, 'tests.json'), 'utf8'));
  const r = await judge(readFileSync(path.join(root, slug, 'ref.c'), 'utf8'), tests);
  console.log(slug, r.verdict, `${r.passed}/${r.total}`, r.ms + 'ms'); if (r.verdict !== 'AC') bad++;
}
const t = JSON.parse(readFileSync(path.join(root, 'array-sum', 'tests.json'), 'utf8')).slice(0, 2);
const cases = {
  CE: 'int main(){ return }', WA: '#include <stdio.h>\nint main(){puts("0");}',
  TLE: 'int main(){for(;;);}', RE: 'int main(){int*p=0;*p=1;}',
  RE2: '#include <stdlib.h>\n#include <string.h>\nint main(){volatile char*p=malloc(2000000000);for(long i=0;i<2000000000;i+=4096)p[i]=1;return 0;}',
  OLE: '#include <stdio.h>\nint main(){for(;;)puts("xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx");}',
};
for (const [want, code] of Object.entries(cases)) {
  const r = await judge(code, t); console.log(want.padEnd(4), '->', r.verdict, (r.verdict === want || (want === 'RE2' && ['RE','MLE'].includes(r.verdict))) ? 'ok' : 'MISMATCH'); if (r.verdict !== want && !(want === 'RE2' && ['RE','MLE'].includes(r.verdict))) bad++;
}
process.exit(bad ? 1 : 0);
