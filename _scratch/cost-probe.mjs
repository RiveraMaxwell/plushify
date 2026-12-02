// Scratch: measure how curveTolerance affects retained contour complexity, using the page's
// own ClipperLib + SvgNest.cleanPolygon (the real code path), so we can pick a tolerance that
// is both safe against the gap and cheap enough for the GA.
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
const evaluate = async (expression, timeoutMs = 20000) => {
  const call = send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  const raced = await Promise.race([call, new Promise((r) => setTimeout(() => r('TIMEOUT (main thread busy)'), timeoutMs))]);
  if (typeof raced === 'string') return raced;
  const { result } = raced;
  return result.exceptionDetails ? 'THREW ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text) : result.result?.value;
};
await send('Runtime.enable');

console.log('busy      :', await evaluate('document.getElementById("progress").textContent'));
console.log('readings  :', await evaluate('window.__labReadings ? window.__labReadings.size : "n/a"'));

// Unstick: the killed gate left a run in flight; a reload cancels it.
await send('Page.enable');
await send('Page.reload', { ignoreCache: true });
for (let i = 0; i < 40 && !(await evaluate('window.__labReady === true', 3000)); i++) await new Promise((r) => setTimeout(r, 500));
console.log('reloaded  :', await evaluate('window.__labReady'));

// cleanPolygon reads the module-level `config.curveTolerance`, so it must be set, not passed.
// `outer` in the fixture JSON is an SVG path *string*, so it must go through the same parser
// the page uses (SvgParser.polygonify), else the point counts are meaningless.
const probe = `(async () => {
  const fixture = await (await fetch('/fixtures/agumon.json')).json();
  const svg = '<svg xmlns="http://www.w3.org/2000/svg">'
    + fixture.pieces.map((p, i) => '<path id="c' + i + '" d="' + p.outer + '"/>').join('')
    + '</svg>';
  const parsed = window.SvgNest.parsesvg(svg);
  const paths = [...parsed.querySelectorAll('path')];
  const out = [];
  for (const tol of [0.3, 0.25, 0.2, 0.15, 0.1, 0.05]) {
    window.SvgNest.config({ curveTolerance: tol });
    let before = 0, after = 0;
    for (const path of paths) {
      const raw = window.SvgParser.polygonify(path);
      before += raw.length;
      const clean = window.SvgNest.cleanPolygon(raw);
      after += clean ? clean.length : 0;
    }
    out.push(tol + ': ' + after + '/' + before + ' (' + Math.round(100 * after / before) + '%)');
  }
  return out.join(' | ');
})()`;
console.log('tolerance :', await evaluate(probe, 120000));
socket.close();
process.exit(0);
