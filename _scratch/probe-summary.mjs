// Read the lab page's summary + readings over CDP (diagnostic).
const PORT = Number(process.env.CDP_PORT || 9224);
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page');
if (!page?.webSocketDebuggerUrl) throw new Error(`no CDP page on ${PORT}`);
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
const { result, exceptionDetails } = await send('Runtime.evaluate', {
  expression: `JSON.stringify({
    summary: document.getElementById('summary').textContent,
    nest: document.getElementById('nest-metric').textContent,
    rows: Array.from(document.querySelectorAll('#nest-piece-*, #nest-group-*')).length
  })`,
  returnByValue: true,
});
if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
socket.close();
console.log(JSON.parse(result.value).summary || '(summary empty)');
