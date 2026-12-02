// Scratch: single-session check that the lab page boots (avoids the multi-tab confusion:
// /json/list order is not stable, so separate probes can talk to different tabs).
const list = await (await fetch('http://127.0.0.1:9223/json/list')).json();
const labTabs = list.filter((t) => t.type === 'page' && t.url.includes('localhost:8128'));
console.log(`lab tabs: ${labTabs.length} — closing extras`);
// Close every lab tab except the first, so the probe and the gate cannot talk to different pages.
for (const tab of labTabs.slice(1)) await fetch(`http://127.0.0.1:9223/json/close/${tab.id}`);
const target = labTabs[0];
console.log('driving  ', target.url);
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => socket.addEventListener('open', r));
let id = 0;
const pending = new Map();
socket.addEventListener('message', ({ data }) => { const m = JSON.parse(data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); socket.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression, awaitPromise = true) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
  const d = r.result;
  return d.exceptionDetails ? 'THREW ' + (d.exceptionDetails.exception?.description || d.exceptionDetails.text) : d.result?.value;
};

const events = [];
socket.addEventListener('message', ({ data }) => {
  const m = JSON.parse(data);
  if (m.method === 'Runtime.exceptionThrown') events.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') events.push('LOG ' + m.params.entry.text);
});

await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
await send('Page.navigate', { url: `http://localhost:8128/?probe=${Date.now()}` });
for (let i = 0; i < 8; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  const ready = await evaluate('window.__labReady');
  const stage = await evaluate('window.__stage');
  console.log(`t+${i + 1}s ready=${ready} stage=${stage} options=${await evaluate('document.querySelectorAll("#fixture option").length')} runsActive=${await evaluate('document.getElementById("progress").textContent.slice(0, 60)')}`);
  if (ready === true) break;
}
console.log('--- events');
console.log(events.join('\n') || '(none)');
console.log('--- isolation (same session)');
// Fire-and-forget: if the module hangs, awaiting the import would hang this probe too.
await evaluate(`window.__probe = ['pending']; import('/main.mjs?iso=' + Date.now()).then(() => window.__probe.push('ok:stage=' + typeof window.__stage + ',ready=' + window.__labReady), (e) => window.__probe.push('THREW: ' + (e && (e.stack || e.message)))); true`, false);
console.log('probe:', await evaluate('JSON.stringify(window.__probe)'));
await new Promise((r) => setTimeout(r, 6000));
console.log('probe after 6s:', await evaluate('JSON.stringify(window.__probe)'));
console.log('marker seen       ', events.some((e) => e.includes('stage-markers v2')));
console.log('main.mjs length   ', await evaluate(`(async () => (await (await fetch('/main.mjs')).text()).length)()`));
console.log('stage marker in text', await evaluate(`(async () => (await (await fetch('/main.mjs')).text()).includes('stage-markers v2'))()`));
socket.close();
