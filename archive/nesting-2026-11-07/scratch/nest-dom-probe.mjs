// Scratch: inspect the rendered nest sheet in the live page (why did the audit see 0 polygons?).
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

console.log('nest-metric   ', await evaluate('document.getElementById("nest-metric").textContent'));
console.log('nest svg?     ', await evaluate('!!document.getElementById("nest-svg")'));
console.log('children      ', await evaluate('[...(document.getElementById("nest-svg")?.children ?? [])].map(c => c.tagName + (c.id ? "#" + c.id : "") + "[" + c.children.length + "]").join(" ")'));
console.log('groups        ', await evaluate('document.querySelectorAll("#nest-svg g").length'));
console.log('g>path ids    ', await evaluate('[...document.querySelectorAll("#nest-svg g > path")].slice(0, 6).map(p => p.id || "(no id)").join(",")'));
console.log('all path ids  ', await evaluate('[...document.querySelectorAll("#nest-svg path")].slice(0, 6).map(p => p.id || "(no id)").join(",")'));
console.log('rects in nest ', await evaluate('document.querySelectorAll("#nest-svg rect").length'));
console.log('summary tail  ', await evaluate('document.getElementById("summary").textContent.split("\\n").slice(0, 12).join(" | ")'));
socket.close();
