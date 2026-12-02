// Scratch: run one fixture via the page's own hooks, then dump the audit detail
// (out-of-bounds intrusion amounts + the closest pair) for the winning yard count.
const list = await (await fetch('http://127.0.0.1:9223/json/list')).json();
const tabs = list.filter((t) => t.type === 'page' && t.url.includes('localhost:8128'));
for (const tab of tabs.slice(1)) await fetch(`http://127.0.0.1:9223/json/close/${tab.id}`);
const target = tabs[0];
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

const fixture = process.env.FIXTURE || 'agumon';
const budget = process.env.BUDGET || '2500';
await evaluate(`document.getElementById('budget').value = '${budget}'; document.getElementById('seed').value = '7'; window.__labSelect(${JSON.stringify(fixture)});`);
console.log('settled:', JSON.stringify(await evaluate(`window.__labSettle(${JSON.stringify(fixture)})`)).slice(0, 200));
console.log('metric :', await evaluate('document.getElementById("nest-metric").textContent'));
console.log('debug  :', JSON.stringify(await evaluate('window.__labDebug'), null, 1));
socket.close();

await evaluate(`document.getElementById('budget').value = '2500'; document.getElementById('fixture').value = 'agumon'; document.getElementById('run').click();`);
for (let i = 0; i < 90 && !(await evaluate('!!document.getElementById("nest-svg") || document.getElementById("nest-metric").textContent.includes("did not fit")')); i++) await new Promise((r) => setTimeout(r, 1000));
console.log('ran (nest svg present):', await evaluate('!!document.getElementById("nest-svg")'));
console.log('--- audit debug');
console.log(await evaluate('JSON.stringify(window.__labDebug?.outside ?? "none")'));
console.log('bin            ', await evaluate('JSON.stringify(window.__labDebug?.bin ?? null)'));
console.log('metric         ', await evaluate('document.getElementById("nest-metric").textContent'));

console.log(await evaluate(`(() => {
  const svg = document.getElementById('nest-svg');
  if (!svg) return 'still nested…';
  const bin = [...svg.querySelectorAll('rect')].map((r) => [r.id, r.getAttribute('x'), r.getAttribute('y'), r.getAttribute('width'), r.getAttribute('height'), r.getAttribute('transform')].join(' '));
  const groups = [...svg.querySelectorAll('g')].filter((el) => el.querySelector('path'));
  const info = groups.slice(0, 5).map((el) => {
    const p = el.querySelector('path');
    const nums = (p.getAttribute('d').match(/-?[\\d.]+/g) || []).map(Number);
    const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
    return { t: el.getAttribute('transform'), dMin: [Math.min(...xs), Math.min(...ys)], dMax: [Math.max(...xs), Math.max(...ys)], parentT: el.parentElement?.getAttribute('transform') ?? null, parentTag: el.parentElement?.tagName };
  });
  const all = groups.map((el) => {
    const p = el.querySelector('path');
    const t = (el.getAttribute('transform').match(/translate\\(([-\\d.]+) ([-\\d.]+)\\)/) || []);
    return [Number(t[1]), Number(t[2])];
  });
  return JSON.stringify({
    viewBox: svg.getAttribute('viewBox'), width: svg.getAttribute('width'), height: svg.getAttribute('height'),
    bin, groups: groups.length,
    xs: [Math.min(...all.map((a) => a[0])), Math.max(...all.map((a) => a[0]))],
    ys: [Math.min(...all.map((a) => a[1])), Math.max(...all.map((a) => a[1]))],
    sample: info,
  }, null, 1);
})()`));
console.log('--- summary');
console.log(await evaluate('document.getElementById("summary").textContent.split("\\n").slice(12, 24).join("\\n")'));
socket.close();
