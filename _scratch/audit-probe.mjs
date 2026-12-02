// Scratch: run one A/B in the page, then audit the rendered nest SVG independently
// (importing the lab's own geometry module) to see why the built-in audit saw < 2 polygons.
const list = await (await fetch('http://127.0.0.1:9223/json/list')).json();
const target = list.filter((t) => t.type === 'page' && t.url.includes('localhost:8128'))[0];
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => socket.addEventListener('open', r));
let id = 0;
const pending = new Map();
socket.addEventListener('message', ({ data }) => { const m = JSON.parse(data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); socket.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  const d = r.result;
  return d.exceptionDetails ? 'THREW ' + (d.exceptionDetails.exception?.description || d.exceptionDetails.text) : d.result?.value;
};
await send('Runtime.enable');

// Small budget: enough for a real placement, fast enough to iterate.
await evaluate(`document.getElementById('budget').value = '1200'; document.getElementById('fixture').value = 'agumon'; window.__labRun();`);
for (let i = 0; i < 24 && !(await evaluate('window.__labReadings?.size ?? 0')); i++) await new Promise((r) => setTimeout(r, 1000));

console.log('--- summary');
console.log(await evaluate('document.getElementById("summary").textContent'));
console.log('--- independent audit of the rendered SVG');
console.log(await evaluate(`(async () => {
  const g = await import('/geometry.mjs');
  const svg = document.getElementById('nest-svg');
  if (!svg) return 'no #nest-svg';
  const groups = [...svg.querySelectorAll('g')].filter((el) => el.querySelector('path'));
  const entries = groups.map((el) => {
    const path = el.querySelector('path');
    const t = g.parseTransform(el.getAttribute('transform'));
    return { id: path.id || '(none)', rotation: t.rotation, points: g.placedPolygon(
      (path.getAttribute('d').match(/-?\\d+(?:\\.\\d+)?/g) || []).map(Number).reduce((acc, n, i, arr) => (i % 2 ? acc : acc.concat([[n, arr[i + 1]]])), []),
      t) };
  });
  const audit = g.auditLayout(entries, { gapCm: 0.5, bin: { width: 150, height: 4 * 91.44 } });
  return JSON.stringify({ groups: groups.length, ids: entries.slice(0, 4).map((e) => e.id), overlap: audit.overlaps, minGap: audit.minGap, outside: audit.outside, gapOk: audit.gapOk });
})()`));
socket.close();
