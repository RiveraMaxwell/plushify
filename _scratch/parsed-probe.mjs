// Scratch: list every script Chrome actually parsed for this page, and whether each
// source contains the __stage marker. Distinguishes "our file isn't executed" from "it threw".
const list = await (await fetch('http://127.0.0.1:9223/json/list')).json();
const target = list.find((t) => t.type === 'page' && t.url.includes('localhost:8128'));
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => socket.addEventListener('open', r));
let id = 0;
const pending = new Map();
const scripts = [];
socket.addEventListener('message', ({ data }) => {
  const m = JSON.parse(data);
  if (m.method === 'Debugger.scriptParsed') scripts.push(m.params);
  if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); socket.send(JSON.stringify({ id: i, method, params })); });

await send('Debugger.enable');
await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: `http://localhost:8128/?src=${Date.now()}` });
await new Promise((r) => setTimeout(r, 6000));

const ofInterest = scripts.filter((s) => s.url.includes('localhost:8128') && (s.url.endsWith('.mjs') || s.url.endsWith('svgnest.js')));
for (const s of ofInterest) {
  const { result } = await send('Debugger.getScriptSource', { scriptId: s.scriptId });
  const scriptSource = result?.scriptSource ?? '';
  console.log(`${s.url.split('/').pop().padEnd(16)} len=${String(scriptSource.length).padEnd(6)} stage=${scriptSource.includes('__stage')} boot=${scriptSource.includes('void boot')} runs=${scriptSource.includes('__labRuns')} settle=${scriptSource.includes('__labSettle')}`);
}
console.log('total parsed scripts:', scripts.length);
socket.close();
