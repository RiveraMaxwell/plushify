// Scratch: are SVGnest's Parallel web workers actually spawning, or is it falling back to the
// synchronous main-thread path (parallel.js:229 `else if (that.options.synchronous)`)?
// The fallback blocks the event loop, which is why budgetMs never bounded a run.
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
const evaluate = async (expression, timeoutMs = 20000) => {
  const raced = await Promise.race([
    send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
    new Promise((r) => setTimeout(() => r('BUSY (main thread blocked)'), timeoutMs)),
  ]);
  if (typeof raced === 'string') return raced;
  const { result } = raced;
  return result.exceptionDetails ? 'THREW ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text) : result.result?.value;
};
await send('Runtime.enable');
await send('Page.enable');
await send('Page.reload', { ignoreCache: true });
for (let i = 0; i < 60 && !(await evaluate('window.__labReady === true', 5000)); i++) await new Promise((r) => setTimeout(r, 500));

console.log('Worker type     :', await evaluate('typeof Worker'));
console.log('hardwareConc    :', await evaluate('navigator.hardwareConcurrency'));
console.log('parallel _supports:', await evaluate('typeof Parallel'));
// evalPath used by svgnest.js:338 is the relative 'util/eval.js' — resolvable from the page root.
console.log('eval.js status  :', await evaluate(`fetch('/util/eval.js').then((r) => r.status + ' ' + r.headers.get('content-type'))`));

// Spawn a bare worker the way parallel.js does, and see whether it can load and reply.
const workerTest = `new Promise((resolve) => {
  try {
    const w = new Worker('util/eval.js');
    const timer = setTimeout(() => { w.terminate(); resolve('TIMEOUT — no reply'); }, 8000);
    w.onmessage = (e) => { clearTimeout(timer); w.terminate(); resolve('replied: ' + JSON.stringify(e.data).slice(0, 80)); };
    w.onerror = (e) => { clearTimeout(timer); resolve('ERROR: ' + (e.message || 'unknown')); };
    w.postMessage('self.postMessage("hello from worker")');
  } catch (e) { resolve('THREW: ' + e.message); }
})`;
console.log('bare worker     :', await evaluate(workerTest, 15000));

// Does a Blob-URL worker (the other branch parallel.js can take) work?
const blobTest = `new Promise((resolve) => {
  try {
    const url = URL.createObjectURL(new Blob(['self.onmessage = () => self.postMessage("blob ok")'], { type: 'text/javascript' }));
    const w = new Worker(url);
    const timer = setTimeout(() => { w.terminate(); resolve('TIMEOUT'); }, 8000);
    w.onmessage = (e) => { clearTimeout(timer); w.terminate(); resolve('replied: ' + e.data); };
    w.onerror = (e) => { clearTimeout(timer); resolve('ERROR: ' + (e.message || 'unknown')); };
    w.postMessage('go');
  } catch (e) { resolve('THREW: ' + e.message); }
})`;
console.log('blob worker     :', await evaluate(blobTest, 15000));
socket.close();
process.exit(0);
