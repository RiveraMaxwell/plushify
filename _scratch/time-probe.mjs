// Scratch: time a real A/B at a given budget, after a reload, with a hard wall clock.
// Answers: does the run complete at all, and is the cost a cliff?
//   FIXTURE=agumon BUDGET=500 node _scratch/time-probe.mjs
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
const evaluate = async (expression, timeoutMs = 15000) => {
  const raced = await Promise.race([
    send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
    new Promise((r) => setTimeout(() => r('BUSY'), timeoutMs)),
  ]);
  if (raced === 'BUSY') return 'BUSY (main thread blocked)';
  const box = raced.result;
  if (!box) return 'NO RESULT (' + JSON.stringify(raced).slice(0, 120) + ')';
  return box.exceptionDetails ? 'THREW ' + (box.exceptionDetails.exception?.description || box.exceptionDetails.text) : box.result?.value;
};
await send('Runtime.enable');
await send('Page.enable');

const fixture = process.env.FIXTURE || 'agumon';
const budget = process.env.BUDGET || '500';
const wall = Number(process.env.WALL || 90);

await send('Page.reload', { ignoreCache: true });
for (let i = 0; i < 40 && !(await evaluate('window.__labReady === true', 5000)); i++) await new Promise((r) => setTimeout(r, 500));
console.log('ready     :', await evaluate('window.__labReady'));

await evaluate(`document.getElementById('budget').value = '${budget}'; document.getElementById('seed').value = '7'; window.__labSelect(${JSON.stringify(fixture)});`);
console.log('started   :', fixture, 'budget', budget + 'ms', 'wall', wall + 's');

const t0 = Date.now();
let payload = null;
for (let i = 0; i < wall; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  const state = await evaluate('window.__labReadings && window.__labReadings.size', 4000);
  const progress = await evaluate('document.getElementById("progress").textContent', 4000);
  if (i % 5 === 0 || state === 1) console.log(`t+${i + 1}s readings=${state} progress=${String(progress).slice(0, 70)}`);
  if (state === 1) {
    payload = await evaluate(`window.__labSettle(${JSON.stringify(fixture)})`, 5000);
    break;
  }
}
console.log(`elapsed   : ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log('payload   :', JSON.stringify(payload));
console.log('metric    :', await evaluate('document.getElementById("nest-metric").textContent', 5000));
console.log('attempts  :', await evaluate('document.getElementById("summary").textContent', 5000).then((s) => String(s).split('\n').filter((l) => l.includes('yard ')).join(' // ')));
socket.close();
process.exit(0);
