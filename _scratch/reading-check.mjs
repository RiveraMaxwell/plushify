// Scratch: exercise record-reading's writeReadings (upsert, header, marker safety).
import { readFileSync, writeFileSync } from 'node:fs';
import { writeReadings } from 'file:///d:/source_code/plushify/sdd-workspace/nesting-lab/record-reading.mjs';

const report = 'd:/source_code/plushify/sdd-workspace/nesting-lab/REPORT.md';
const before = readFileSync(report, 'utf8');
const payload = (fixture, yards) => ({
  fixture, pieces: 24, bolt: 150, yards,
  baseline: { yards: 4, utilization: 0.361 },
  nest: { yards, binW: 150, binH: yards * 91.44, utilization: 0.42, elapsedMs: 1234 },
  checks: { overlaps: 0, outside: 0, minGap: 0.51, gapOk: true, named: 24, unmapped: 0, bins: 1, widthMatch: true },
});

console.log('1st write', writeReadings([payload('agumon', 3), payload('miltank', 4)]));
console.log('2nd write (upsert, not append)', writeReadings([payload('agumon', 2)]));
const after = readFileSync(report, 'utf8');
const table = after.split('<!-- readings:start -->')[1].split('<!-- readings:end -->')[0];
console.log('--- table');
console.log(table.trim());
console.log('agumon rows:', (table.match(/\| agumon \|/g) || []).length, '(expect 1)');
console.log('miltank preserved:', table.includes('miltank'));
console.log('checklists preserved:', after.includes('Strictly better on') && after.includes('proceed to Phase 2'));
writeFileSync(report, before); // restore
console.log('restored');
