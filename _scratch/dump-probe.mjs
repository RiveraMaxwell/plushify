// Scratch: dump the page's full summary + debug state after a fresh reload + one run.
//   FIXTURE=agumon BUDGET=20000 node _scratch/dump-probe.mjs
const fixture = process.env.FIXTURE || 'agumon';
const budget = process.env.BUDGET || '20000';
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
const evaluate = async (expression, timeoutMs = 30000) => {
  const raced = await Promise.race([
    send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
    new Promise((r) => setTimeout(() => r('BUSY'), timeoutMs)),
  ]);
  if (raced === 'BUSY') return 'BUSY';
  const box = raced.result;
  return box?.exceptionDetails ? 'THREW ' + (box.exceptionDetails.exception?.description || box.exceptionDetails.text) : box?.result?.value;
};
await send('Runtime.enable');
await send('Page.enable');
await send('Page.reload', { ignoreCache: true });
for (let i = 0; i < 60 && !(await evaluate('window.__labReady === true', 5000)); i++) await new Promise((r) => setTimeout(r, 500));
console.log('ready:', await evaluate('window.__labReady'));

// The initial run is already queued by loadFixtures→selectFixture. Wait it out.
const t0 = Date.now();
for (let i = 0; i < 600; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  const done = await evaluate('document.getElementById("progress").textContent === "" && document.getElementById("summary").textContent.length > 0', 8000);
  if (done === true) { console.log(`first run done at t+${i + 1}s (page's own budget ${budget} default)`); break; }
  if (i % 20 === 19) console.log(`  t+${i + 1}s still running…`);
}
console.log('elapsed:', ((Date.now() - t0) / 1000).toFixed(1) + 's');
console.log('--- SUMMARY ---');
console.log(await evaluate('document.getElementById("summary").textContent', 10000));
console.log('--- metric ---');
console.log(await evaluate('document.getElementById("nest-metric").textContent', 10000));
console.log('--- debug ---');
console.log(JSON.stringify(await evaluate('window.__labDebug', 10000)));
console.log('--- readings ---', await evaluate('window.__labReadings ? window.__labReadings.size : "?"', 10000));
socket.close();
process.exit(0);
