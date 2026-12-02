// Scratch: reload the lab page over CDP and report console/exception output + readiness.
import { once } from 'node:events';
import { writeFileSync } from 'node:fs';

const list = await (await fetch('http://127.0.0.1:9223/json/list')).json();
const target = list.find((t) => t.type === 'page' && t.url.startsWith('http://localhost:8128'));
if (!target) throw new Error('no lab tab; tabs: ' + list.filter((t) => t.type === 'page').map((t) => t.url).join(', '));
console.log('target', target.url);

const socket = new WebSocket(target.webSocketDebuggerUrl);
await once(socket, 'open');
const pending = new Map();
const events = [];
let id = 0;
socket.addEventListener('message', ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
  if (msg.method === 'Runtime.exceptionThrown') events.push('EXC ' + JSON.stringify(msg.params.exceptionDetails?.exception?.description ?? msg.params.exceptionDetails?.text));
  if (msg.method === 'Runtime.consoleAPICalled') events.push('CONSOLE ' + msg.params.args.map((a) => a.value ?? a.description).join(' '));
  if (msg.method === 'Log.entryAdded') events.push('LOG ' + msg.params.entry.level + ' ' + msg.params.entry.text);
});
const send = (method, params) => new Promise((resolve) => { const i = ++id; pending.set(i, resolve); socket.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;

await send('Runtime.enable');
await send('Log.enable');
await send('Network.enable');
await send('Page.enable');
// Trap every failure mode before the module runs.
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `window.__errs = [];
    addEventListener('error', (e) => window.__errs.push('error: ' + (e.message || e.error?.stack || e.target?.src)));
    addEventListener('unhandledrejection', (e) => window.__errs.push('rejection: ' + (e.reason?.stack || e.reason)));
    window.addEventListener('DOMContentLoaded', () => window.__errs.push('domcontentloaded'));`,
});
socket.addEventListener('message', ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) events.push(`HTTP ${msg.params.response.status} ${msg.params.response.url}`);
});
await send('Page.reload', { ignoreCache: true });
await new Promise((r) => setTimeout(r, 8000));

console.log('ready      ', await evaluate('window.__labReady'));
console.log('typeof run ', await evaluate('typeof window.__labRun'));
console.log('fixtureOpts', await evaluate('[...document.querySelectorAll("#fixture option")].map((o) => o.value).join(",")'));
console.log('progress   ', await evaluate('document.getElementById("progress").textContent'));
console.log('summary    ', JSON.stringify(await evaluate('document.getElementById("summary").textContent')));
console.log('errors     ', JSON.stringify(await evaluate('window.__errs')));
console.log('--- events');
console.log(events.join('\n') || '(none)');
writeFileSync('d:/source_code/plushify/_scratch/probe.log', events.join('\n'));
socket.close();
