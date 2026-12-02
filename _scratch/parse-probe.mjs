// Scratch: how does SvgNest.parsesvg expose parts, and are the `id` attributes kept?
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

const expr = `(async () => {
  const svgStr = '<svg xmlns="http://www.w3.org/2000/svg"><path id="p0" d="M0 0 L10 0 L10 10 Z"/><path id="p1" d="M20 0 L30 0 L30 10 Z"/><rect id="bin" x="0" y="0" width="100" height="100"/></svg>';
  const parsed = SvgNest.parsesvg(svgStr);
  return JSON.stringify({
    root: parsed.tagName + '#' + (parsed.id || '(no id)'),
    childIds: [...parsed.querySelectorAll('path')].map((p) => p.id || '(no id)'),
    rectId: parsed.querySelector('rect')?.id ?? '(none)',
  });
})()`;
console.log(await evaluate(expr));
socket.close();
