// Scratch: poll the page's progress text, so a long run is observable without blocking.
//   SECONDS=300 node _scratch/watch-probe.mjs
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
const evaluate = async (expression, timeoutMs = 8000) => {
  const raced = await Promise.race([
    send('Runtime.evaluate', { expression, returnByValue: true }),
    new Promise((r) => setTimeout(() => r('BUSY'), timeoutMs)),
  ]);
  if (raced === 'BUSY') return 'BUSY';
  const box = raced.result;
  return box?.exceptionDetails ? 'THREW' : box?.result?.value;
};
await send('Runtime.enable');

const seconds = Number(process.env.SECONDS || 240);
for (let i = 0; i < seconds; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  const readings = await evaluate('window.__labReadings ? window.__labReadings.size : "?"');
  const progress = await evaluate('document.getElementById("progress").textContent');
  if (i % 10 === 0 || readings === 1) console.log(`t+${i + 1}s readings=${readings} | ${String(progress).slice(0, 80)}`);
  if (readings === 1) { console.log('DONE at t+' + (i + 1) + 's'); break; }
}
console.log('summary:', String(await evaluate('document.getElementById("summary").textContent')).replace(/\n/g, ' | ').slice(0, 600));
console.log('metric :', await evaluate('document.getElementById("nest-metric").textContent'));
socket.close();
process.exit(0);
