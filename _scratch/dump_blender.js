const fs = require('fs');
const lines = fs.readFileSync('d:/source_code/plushify/blender/riverify_scene.py', 'utf8').split(/\r?\n/);
const start = Number(process.argv[2] || 1), end = Number(process.argv[3] || lines.length);
lines.slice(start - 1, end).forEach((s, i) => console.log((i + start) + '| ' + s));
