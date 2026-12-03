// Generates problems/<slug>/{meta.json,problem.md,ref.c,tests.json}. Run: node problems/gen.js
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import MORE from './more.js';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
let seed = 12345; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };

const P = [
{ slug: 'array-sum', title: 'Array Sum', points: 100,
  md: `Read \`n\`, then \`n\` integers. Print their sum.\n\n**Input:** first line \`n\` (1 ≤ n ≤ 100000), second line \`n\` integers (|a[i]| ≤ 10^9).\n\n**Output:** the sum (fits in \`long long\`).`,
  ref: `#include <stdio.h>\nint main(){int n;scanf("%d",&n);long long s=0,x;while(n--){scanf("%lld",&x);s+=x;}printf("%lld\\n",s);}`,
  samples: ['3\n1 2 3\n', '4\n-5 10 -3 7\n'],
  gen: () => { const n = 1 + rnd(100000); return n + '\n' + Array.from({ length: n }, () => rnd(2000000001) - 1000000000).join(' ') + '\n'; },
  solve: (s) => { const [n, ...a] = s.trim().split(/\s+/).map(BigInt); return String(a.reduce((x, y) => x + y, 0n)); } },
{ slug: 'reverse-words', title: 'Reverse Words', points: 100,
  md: `Read one line of words separated by single spaces. Print the words in reverse order, separated by single spaces.\n\n**Input:** one line, at most 1000 characters.\n\n**Output:** the reversed line.`,
  ref: `#include <stdio.h>\n#include <string.h>\nint main(){char s[2048];fgets(s,2048,stdin);s[strcspn(s,"\\n")]=0;char*w[1100];int c=0;for(char*t=strtok(s," ");t;t=strtok(0," "))w[c++]=t;for(int i=c-1;i>=0;i--)printf("%s%c",w[i],i?' ':'\\n');}`,
  samples: ['hello world\n', 'c is fun to code\n'],
  gen: () => Array.from({ length: 1 + rnd(120) }, () => Array.from({ length: 1 + rnd(7) }, () => 'abcdefxyz'[rnd(9)]).join('')).join(' ') + '\n',
  solve: (s) => s.trim().split(' ').reverse().join(' ') },
{ slug: 'count-primes', title: 'Count Primes', points: 100,
  md: `Given \`n\`, print how many primes are ≤ \`n\`.\n\n**Input:** one integer \`n\` (1 ≤ n ≤ 5000000).\n\n**Output:** the count.`,
  ref: `#include <stdio.h>\n#include <stdlib.h>\nint main(){int n;scanf("%d",&n);char*c=calloc(n+1,1);int k=0;for(int i=2;i<=n;i++){if(!c[i]){k++;for(long long j=(long long)i*i;j<=n;j+=i)c[j]=1;}}printf("%d\\n",k);}`,
  samples: ['10\n', '100\n'],
  gen: () => [1, 2, 3, 97, 1000, 99991, 1000000, 4999999, 5000000, 123456][rnd(10)] + '\n',
  solve: (s) => { const n = +s; const c = new Uint8Array(n + 1); let k = 0; for (let i = 2; i <= n; i++) if (!c[i]) { k++; for (let j = i * i; j <= n; j += i) c[j] = 1; } return String(k); } },
{ slug: 'max-subarray', title: 'Maximum Subarray', points: 100,
  md: `Find the maximum sum of a non-empty contiguous subarray.\n\n**Input:** \`n\` (1 ≤ n ≤ 200000), then \`n\` integers (|a[i]| ≤ 10^9).\n\n**Output:** the maximum sum.`,
  ref: `#include <stdio.h>\nint main(){int n;scanf("%d",&n);long long best=-4e18,cur=0,x;for(int i=0;i<n;i++){scanf("%lld",&x);cur=cur>0?cur+x:x;if(cur>best)best=cur;}printf("%lld\\n",best);}`,
  samples: ['5\n-2 1 -3 4 -1\n', '3\n-5 -2 -9\n'],
  gen: () => { const n = 1 + rnd(200000); return n + '\n' + Array.from({ length: n }, () => rnd(2000000001) - 1000000000).join(' ') + '\n'; },
  solve: (s) => { const [n, ...a] = s.trim().split(/\s+/).map(BigInt); let best = null, cur = 0n; for (const x of a) { cur = cur > 0n ? cur + x : x; if (best === null || cur > best) best = cur; } return String(best); } },
{ slug: 'fib-mod', title: 'Fibonacci Mod', points: 100,
  md: `Print F(n) mod 1000000007 where F(0)=0, F(1)=1.\n\n**Input:** one integer \`n\` (0 ≤ n ≤ 10^18).\n\n**Output:** F(n) mod 1e9+7. (Hint: fast doubling or matrix power.)`,
  ref: `#include <stdio.h>\ntypedef unsigned long long u;const u M=1000000007ULL;\nvoid f(u n,u*a,u*b){if(!n){*a=0;*b=1;return;}u x,y;f(n/2,&x,&y);u c=x*((2*y%M+M-x)%M)%M,d=(x*x+y*y)%M;if(n&1){*a=d;*b=(c+d)%M;}else{*a=c;*b=d;}}\nint main(){u n,a,b;scanf("%llu",&n);f(n,&a,&b);printf("%llu\\n",a);}`,
  samples: ['10\n', '1000000000000000000\n'],
  gen: () => ['0', '1', '2', '50', '1000', '1000000', '987654321987', '1000000000000000000', '999999999999999999', '123456789012345678'][rnd(10)] + '\n',
  solve: (s) => { const M = 1000000007n; const f = (n) => { if (n === 0n) return [0n, 1n]; const [a, b] = f(n / 2n); const c = a * ((2n * b - a) % M + M) % M, d = (a * a + b * b) % M; return n % 2n ? [d, (c + d) % M] : [c, d]; }; return String(f(BigInt(s.trim()))[0]); } },
];

const DIFF = { 'array-sum': 'easy', 'reverse-words': 'easy', 'count-primes': 'medium', 'max-subarray': 'medium', 'fib-mod': 'hard' };
for (const p of [...P, ...MORE]) {
  const dir = path.join(here, p.slug); mkdirSync(dir, { recursive: true });
  const tests = p.samples.map((i) => ({ input: i, output: p.solve(i) + '\n', sample: true }));
  for (let i = 0; i < 12; i++) { const input = p.gen(i); tests.push({ input, output: p.solve(input) + '\n', sample: false }); }
  writeFileSync(path.join(dir, 'tests.json'), JSON.stringify(tests));
  writeFileSync(path.join(dir, 'problem.md'), p.md);
  writeFileSync(path.join(dir, 'ref.c'), p.ref + '\n');
  writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ slug: p.slug, title: p.title, points: p.points, difficulty: p.difficulty || DIFF[p.slug], cpu: 2, memMb: 256 }, null, 1));
}
console.log('generated', P.length + MORE.length);
