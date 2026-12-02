// Scratch: run one fixture at high budget to capture REAL readings (not NO READING) for REPORT.md.
import { dirname, join } from 'node:path';
const fixture = process.env.FIXTURE || 'agumon';
const budget = Number(process.env.BUDGET || 30000);
console.log('Fixture:', fixture, 'Budget:', budget + 'ms');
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
const evaluate = async (expression, timeoutMs = 180000) => {
  const raced = await Promise.race([
    send('Runtime.evaluate', { expression, returnByValue: true }),
    new Promise((r) => setTimeout(() => r('TIMEOUT'), timeoutMs)),
  ]);
  if (raced === 'TIMEOUT') return 'TIMEOUT';
  const box = raced.result;
  return box?.exceptionDetails ? 'THREW' : box?.result?.value;
};
await send('Runtime.enable');
await send('Page.reload', { ignoreCache: true });
for (let i = 0; i < 60 && !(await evaluate('window.__labReady === true', 5000)); i++) await new Promise((r) => setTimeout(r, 500));

// Set generous budget to allow multiple GA generations
await evaluate(`document.getElementById('budget').value = '${budget}'; document.getElementById('seed').value = '7'; window.__labSelect(${JSON.stringify(fixture)});`);
const t0 = Date.now();
let reading = null;
for (let sec = 0; sec < 600; sec++) {
  await new Promise((r) => setTimeout(r, 1000));
  const nreadings = await evaluate('window.__labReadings ? window.__labReadings.size : "?"');
  if (nreadings === 1) {
    reading = await evaluate(`window.__labSettle(${JSON.stringify(fixture)})`);
    console.log('Found reading at t+' + (sec + 1) + 's:');
    console.log(JSON.stringify(reading, null, 1).slice(0, 500));
    break;
  }
  if (sec % 10 === 0) console.log(`Waiting: ${nreadings === 1 ? 'done' : (sec + 1) + 's ...'}`);
}
if (!reading) {
  console.log('NO READING after 600s');
  const summary = String(await evaluate('document.getElementById("summary").textContent')).replace(/\n/g, ' | ');
  console.log('Summary snippet:', summary.slice(0, 1000));
  socket.close();
  process.exit(1);
} else {
  console.log('SUCCESSFUL reading:');
  console.log(JSON.stringify(reading, null, 1).slice(0, 1000));
  console.log('Metric:', await evaluate('document.getElementById("nest-metric").textContent'));
  console.log('Summary:', String(await evaluate('document.getElementById("summary").textContent')).replace(/\n/g, ' | ').slice(0, 1500));
  socket.close();
  process.exit(0);
}
