const fs = require('fs');
const files = [
  'd:/source_code/plushify/sdd-workspace/nesting-lab/main.mjs',
  'd:/source_code/plushify/sdd-workspace/nesting-lab/check.mjs',
  'd:/source_code/plushify/sdd-workspace/nesting-lab/geometry.mjs',
  'd:/source_code/plushify/sdd-workspace/nesting-lab/REPORT.md',
];
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  const st = fs.statSync(f);
  const comp = /const EROSION_COMPENSATION_CM = ([\d.]+)/.exec(s);
  const tol = /curveTolerance:\s*([\d.]+)/.exec(s);
  const sp = /spacing:\s*([\d.]+)\s*\+/.exec(s);
  console.log(f.split('/').pop().padEnd(14), 'mtime=' + st.mtime.toISOString(),
    'bytes=' + String(s.length).padStart(6),
    comp ? `comp=${comp[1]}` : '',
    sp ? `requested=${Number(sp[1]) + Number(comp ? comp[1] : 0)}` : '',
    tol ? `tol=${tol[1]}` : '');
}
