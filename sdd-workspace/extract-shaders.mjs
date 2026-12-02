// Pulls GLSL out of a minified bundle: every backtick-delimited string containing "void main".
// The real Plushify renderer keeps its shaders as template literals, so minification does not
// hide them. usage: node extract-shaders.mjs <bundle.js>
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('usage: node extract-shaders.mjs <bundle.js>');
  process.exit(2);
}
const src = readFileSync(file, 'utf8');
const found = [];
for (let i = 0; i < src.length; i++) {
  if (src[i] !== '`') continue;
  // Skip template literals with substitutions - shaders here are plain strings.
  let j = i + 1;
  let ok = true;
  while (j < src.length) {
    if (src[j] === '\\') { j += 2; continue; }
    if (src[j] === '`') break;
    if (src[j] === '$' && src[j + 1] === '{') { ok = false; break; }
    j++;
  }
  if (!ok || j >= src.length) { continue; }
  const body = src.slice(i + 1, j);
  if (body.includes('void main') && (body.includes('gl_Position') || body.includes('gl_FragColor'))) {
    found.push({ at: i, body });
    i = j;
  }
}
for (const [n, s] of found.entries()) {
  const kind = /gl_FragColor|discard/.test(s.body) ? 'fragment' : 'vertex';
  console.log(`\n/* ===== shader ${n} (${kind}, offset ${s.at}) ===== */`);
  console.log(s.body);
}
console.log(`\n// ${found.length} shaders found in ${file}`);
