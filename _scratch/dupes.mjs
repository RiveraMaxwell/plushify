// Scratch: count duplicate top-level declarations in main.mjs (a later duplicate would
// silently shadow the marked copy, making markers invisible).
import { readFileSync } from 'node:fs';
const src = readFileSync('d:/source_code/plushify/sdd-workspace/nesting-lab/main.mjs', 'utf8');
const names = [...src.matchAll(/(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)].map((m) => m[1]);
const counts = new Map();
for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
console.log('functions:', [...counts.entries()].map(([n, c]) => `${n}×${c}`).join(' '));
console.log('duplicates:', [...counts.entries()].filter(([, c]) => c > 1).map(([n]) => n).join(', ') || '(none)');
console.log('void boot occurrences:', (src.match(/void boot/g) || []).length);
console.log('__stage occurrences:', (src.match(/__stage/g) || []).length);
console.log('loadFixtures defs:', (src.match(/function loadFixtures/g) || []).length);
console.log('boot defs:', (src.match(/function boot/g) || []).length);
console.log('tail:', JSON.stringify(src.slice(-200)));
