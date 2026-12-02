// Scratch: run main.mjs's module-scope statements one by one IN the page, to find the one
// that throws (module eval aborts at the first throw, before the boot() call at the end).
const list = await (await fetch('http://127.0.0.1:9223/json/list')).json();
const target = list.find((t) => t.type === 'page' && t.url.includes('localhost:8128'));
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => socket.addEventListener('open', r));
let id = 0;
const pending = new Map();
socket.addEventListener('message', ({ data }) => { const m = JSON.parse(data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); socket.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: false, returnByValue: true });
  const d = r.result;
  return d.exceptionDetails ? 'THREW ' + (d.exceptionDetails.exception?.description || d.exceptionDetails.text).split('\n')[0] : JSON.stringify(d.result?.value);
};
await send('Runtime.enable');

const statements = {
  'revs5/6': `JSON.stringify({ rev5: window.__rev5, rev6: window.__rev6 })`,
  'revs': `JSON.stringify({ rev1: window.__rev1, rev3: window.__rev3, rev4: window.__rev4, revBoot: window.__revBoot, revBootDone: window.__revBootDone, stage: window.__stage, ready: window.__labReady, loadLen: (window.__probeLoad = typeof loadFixtures) })`,
  'descriptor global': `JSON.stringify(Object.getOwnPropertyDescriptor(window, 'global')?.writable ?? 'absent')`,
};
for (const [label, expression] of Object.entries(statements)) {
  console.log(label.padEnd(18), await evaluate(expression));
}
socket.close();
