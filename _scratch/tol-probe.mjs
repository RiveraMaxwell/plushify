// Scratch: run one fixture at a given curveTolerance and report pass/fail + wall time.
// Proves whether the tolerance fix clears the gap/overlap/outside failures, and what it costs.
//   FIXTURE=agumon BUDGET=2500 TOL=0.05 node _scratch/tol-probe.mjs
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
const evaluate = async (expression) => {
  const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  return result.exceptionDetails ? 'THREW ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text) : result.result?.value;
};
await send('Runtime.enable');

const fixture = process.env.FIXTURE || 'agumon';
const budget = process.env.BUDGET || '2500';

// Budget drives the per-yard GA stop; the page walks baseline→1 yards, so total ≈ yards × budget.
await evaluate(`document.getElementById('budget').value = '${budget}'; document.getElementById('seed').value = '7'; window.__labSelect(${JSON.stringify(fixture)});`);
const started = Date.now();
const payload = await evaluate(`window.__labSettle(${JSON.stringify(fixture)})`);
console.log(`elapsed(total) ${((Date.now() - started) / 1000).toFixed(1)}s`);
console.log('payload:', JSON.stringify(payload, null, 1));
console.log('metric :', await evaluate('document.getElementById("nest-metric").textContent'));
console.log('debug  :', JSON.stringify(await evaluate('window.__labDebug')));
socket.close();
process.exit(0);
