// Scratch: which await in boot() hangs?
const list = await (await fetch('http://127.0.0.1:9223/json/list')).json();
const target = list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost:8128'));
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => socket.addEventListener('open', r));
let id = 0;
const pending = new Map();
socket.addEventListener('message', ({ data }) => { const m = JSON.parse(data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); socket.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  const d = r.result;
  return d.exceptionDetails ? 'THREW ' + (d.exceptionDetails.exception?.description || d.exceptionDetails.text) : JSON.stringify(d.result?.value);
};
await send('Runtime.enable');

console.log('readyState        ', await evaluate('document.readyState'));
console.log('fetch status      ', await evaluate(`(async () => { const r = await fetch('/fixtures/index.json'); return r.status; })()`));
console.log('index length      ', await evaluate(`(async () => { const l = await (await fetch('/fixtures/index.json')).json(); return l.length; })()`));
console.log('toPieces(agumon)  ', await evaluate(`(async () => { const m = await import('/fixture.mjs'); const d = await (await fetch('/fixtures/agumon.json')).json(); return m.toPieces(d).length; })()`));
console.log('fitYardLayout     ', await evaluate(`(async () => { const m = await import('/baseline.mjs'); const f = await import('/fixture.mjs'); const d = await (await fetch('/fixtures/agumon.json')).json(); return m.fitYardLayout(f.toPieces(d), 150).yards; })()`));
console.log('SvgNest present   ', await evaluate('typeof window.SvgNest'));
console.log('summary           ', JSON.stringify(await evaluate('document.getElementById("summary").textContent')));
console.log('progress          ', JSON.stringify(await evaluate('document.getElementById("progress").textContent')));
console.log('stage             ', await evaluate('window.__stage'));
console.log('markers           ', await evaluate('[typeof window.__labRun, typeof window.__labSettle, typeof window.__labReady, typeof window.__stage].join(",")'));
console.log('served has __stage', await evaluate(`(async () => { const t = await (await fetch('/main.mjs')).text(); return JSON.stringify({ len: t.length, stage: t.includes('__stage'), bootCalls: (t.match(/void boot/g) || []).length, settle: t.includes('__labSettle'), runsTail: (t.match(/window\\.__labRuns/g) || []).length }); })()`));
console.log('option count      ', await evaluate('document.querySelectorAll("#fixture option").length'));
socket.close();
