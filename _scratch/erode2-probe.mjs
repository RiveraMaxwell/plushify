// Scratch: measure the *inward* distortion (erosion) that SVGnest's cleanPolygon introduces.
//
// Why it matters: svgnest.js nests `offset(clean(P), +spacing/2)` but *renders* the original
// path elements (applyPlacement clones `parts[]`, not `tree[]`). So the gap between two rendered
// pieces is `spacing − erosion_A − erosion_B`. Erosion is what turns a requested 0.5 cm gap into
// the measured 0.18 cm. An outward deviation is harmless (it only widens the gap), so measuring
// unsigned |deviation| would overstate the damage and waste material — this probe counts only
// source vertices that ended up INSIDE the cleaned boundary.
const list = await (await fetch('http://127.0.0.1:9223/json/list')).json();
const pages = list.filter((t) => t.type === 'page');
const target = pages.find((t) => t.url.includes('8128')) || pages[0];
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => socket.addEventListener('open', r));
let id = 0;
const pending = new Map();
socket.addEventListener('message', ({ data }) => {
  const m = JSON.parse(data);
  const entry = pending.get(m.id);
  if (entry) { pending.delete(m.id); entry(m); }
});
const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); socket.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression, timeoutMs = 180000) => {
  const raced = await Promise.race([
    send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
    new Promise((r) => setTimeout(() => r('TIMEOUT'), timeoutMs)),
  ]);
  if (raced === 'TIMEOUT') return 'TIMEOUT (main thread busy)';
  const { result } = raced;
  return result.exceptionDetails ? 'THREW ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text) : result.result?.value;
};
await send('Runtime.enable');
await send('Page.enable');
await send('Page.reload', { ignoreCache: true });
for (let i = 0; i < 60 && !(await evaluate('window.__labReady === true', 5000)); i++) await new Promise((r) => setTimeout(r, 500));

const probe = `(async () => {
  const list = await (await fetch('/fixtures/index.json')).json();
  const segDist = (p, a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)) : 0;
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  };
  const toBoundary = (p, poly) => {
    let best = Infinity;
    for (let i = 0; i < poly.length; i++) best = Math.min(best, segDist(p, poly[i], poly[(i + 1) % poly.length]));
    return best;
  };
  const inside = (p, poly) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
    }
    return hit;
  };

  const out = [];
  for (const entry of list) {
    const fx = await (await fetch('/fixtures/' + entry.name + '.json')).json();
    const svg = '<svg xmlns="http://www.w3.org/2000/svg">'
      + fx.pieces.map((p, i) => '<path id="c' + i + '" d="' + p.outer + '"/>').join('') + '</svg>';
    const paths = [...window.SvgNest.parsesvg(svg).querySelectorAll('path')];
    const rows = [];
    for (const tol of [0.3, 0.2, 0.15, 0.1, 0.05]) {
      window.SvgNest.config({ curveTolerance: tol });
      let before = 0, after = 0, maxErode = 0, sumErode = 0, eroded = 0, total = 0;
      for (const path of paths) {
        const raw = window.SvgParser.polygonify(path);
        const clean = window.SvgNest.cleanPolygon(raw);
        if (!clean) continue;
        before += raw.length; after += clean.length;
        for (const v of raw) {
          total++;
          if (!inside(v, clean)) continue;
          const d = toBoundary(v, clean);
          if (d > 1e-9) eroded++;
          sumErode += d; if (d > maxErode) maxErode = d;
        }
      }
      rows.push('    tol ' + tol + ': pts ' + Math.round(100 * after / before) + '% | maxErode ' + maxErode.toFixed(4)
        + ' | meanErode ' + (sumErode / total).toFixed(4) + ' | eroding ' + Math.round(100 * eroded / total) + '% of pts');
    }
    out.push('  ' + entry.name + ' (' + fx.pieces.length + ' pieces):\\n' + rows.join('\\n'));
  }
  return out.join('\\n');
})()`;
console.log(await evaluate(probe));
socket.close();
process.exit(0);
