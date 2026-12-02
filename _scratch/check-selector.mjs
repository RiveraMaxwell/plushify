// Verify a CSS selector parses and matches, on the live lab page over CDP.
const PORT = Number(process.env.CDP_PORT || 9224);
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page');
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { socket.addEventListener('open', res, { once: true }); socket.addEventListener('error', rej, { once: true }); });
let id = 0;
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const myId = ++id;
  const onMsg = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id !== myId) return;
    socket.removeEventListener('message', onMsg);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  };
  socket.addEventListener('message', onMsg);
  socket.send(JSON.stringify({ id: myId, method, params }));
});
await send('Runtime.enable');
const expr = `(() => {
  const sel = "[id^=nest-group], [id^=nest-piece]";
  try {
    const els = document.querySelectorAll(sel);
    return JSON.stringify({ ok: true, count: els.length, first: els[0]?.id ?? null });
  } catch (e) { return JSON.stringify({ ok: false, error: e.message }); }
})()`;
const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
console.log(result.value);
socket.close();
