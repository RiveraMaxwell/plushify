// Scratch: inspect a fixture's contour point counts (the GA's cost driver).
import { readFileSync } from 'node:fs';
const file = process.argv[2] || 'sdd-workspace/nesting-lab/fixtures/agumon.json';
const json = JSON.parse(readFileSync(file, 'utf8'));
console.log('top keys:', Object.keys(json).join(', '));
const cuts = json.cuts ?? json.pieces;
console.log('pieces  :', cuts.length);
console.log('piece keys:', Object.keys(cuts[0]).join(', '));
const first = cuts[0].outer;
console.log('outer is array:', Array.isArray(first), 'len', first.length);
console.log('outer[0]     :', JSON.stringify(first[0]));
console.log('outer[1]     :', JSON.stringify(first[1]));
const contours = cuts.map((p) => p.outer ?? p.points);
const counts = contours.map((c) => c.length);
console.log('points  :', counts.join(','));
console.log('total   :', counts.reduce((a, b) => a + b, 0));
