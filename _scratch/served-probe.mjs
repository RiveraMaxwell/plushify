// Scratch: where do the __stage markers live in the SERVED main.mjs, and what surrounds
// the boot() call? Prints the served source, not the disk copy.
const list = await (await fetch('http://127.0.0.1:9223/json/list')).json();
const target = list.find((t) => t.type === 'page' && t.url.includes('localhost:8128'));
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => socket.addEventListener('open', r));
let id = 0;
const pending = new Map();
socket.addEventListener('message', ({ data }) => { const m = JSON.parse(data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); socket.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
await send('Runtime.enable');

const src = await evaluate(`(async () => (await (await fetch('/main.mjs' + '?' + Date.now())).text()))()`);
const lines = src.split('\n');
console.log('--- served tail lines 336-366');
for (let i = 335; i < Math.min(lines.length, 366); i++) console.log(`${i + 1}: ${lines[i]}`);
console.log('total lines:', lines.length);
socket.close();
