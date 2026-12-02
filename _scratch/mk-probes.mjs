// Scratch: bisect where main.mjs's evaluation stalls, by generating probe modules.
import { readFileSync, writeFileSync } from 'node:fs';
const lab = 'd:/source_code/plushify/sdd-workspace/nesting-lab/';
const main = readFileSync(lab + 'main.mjs', 'utf8');

// 1) just the imports, 2) the whole file minus the boot call.
writeFileSync(lab + '_probe-imports.mjs', main.split('\n').slice(0, 11).join('\n') + "\nwindow.__probeImports = 'ok';\n");
const head = main.replace(/\nvoid boot\(\);\s*$/, "\nwindow.__reachedEnd = 'ok';\n");
if (head === main) throw new Error('could not strip the boot call — check the file tail');
writeFileSync(lab + '_probe-head.mjs', head);
console.log('probes written; tail of _probe-head.mjs:', JSON.stringify(head.slice(-80)));
