// Dump the page's accumulated readings (window.__labReadings) over CDP.
//   CDP_PORT=9224 node _scratch/dump-readings.mjs
const PORT = Number(process.env.CDP_PORT || 9224);
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page');
if (!page?.webSocketDebuggerUrl) throw new Error(`no CDP page on ${PORT}`);

const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
let id = 0;
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const myId = ++id;
    const onMsg = ({ data }) => {
      const msg = JSON.parse(data);
      if (msg.id !== myId) return;
      socket.removeEventListener('message', onMsg);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    };
    socket.addEventListener('message', onMsg);
    socket.send(JSON.stringify({ id: myId, method, params }));
  });

await send('Runtime.enable');
const { result, exceptionDetails } = await send('Runtime.evaluate', {
  expression: 'JSON.stringify(Array.from(window.__labReadings?.values() ?? []))',
  returnByValue: true,
});
if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
if (!result.value) throw new Error('window.__labReadings is empty — reload/re-run');
const rows = JSON.parse(result.value);
socket.close();

const YARD_CM = 91.44;
for (const r of rows) {
  const usable = (r.bolt - 2) * YARD_CM;
  console.log(`\n### ${r.fixture} — ${r.pieces} pieces, bolt ${r.bolt} cm`);
  console.log(`  baseline  ${r.baseline.yards} yd · util ${(r.baseline.utilization * 100).toFixed(1)}%`);
  console.log(`  svg-nest  ${r.nest.yards} yd · util ${(r.nest.utilization * 100).toFixed(1)}%` +
    ` · bin ${r.nest.binW}×${r.nest.binH} cm · ${r.nest.elapsedMs} ms`);
  const c = r.checks;
  console.log(`  checks    overlap ${c.overlaps} · outside ${c.outside} · minGap ${c.minGap.toFixed(3)} cm` +
    ` (gapOk ${c.gapOk}) · audited ${c.audited ?? c.count}/${r.pieces} · unmapped ${c.unmapped} · bins ${c.bins} · widthMatch ${c.widthMatch}`);
  const minByArea = Math.ceil((c.cutArea ?? 0) / usable) || 'n/a';
  console.log(`  area      ${c.cutArea ?? 'n/a'} cm2 / ${usable.toFixed(1)} cm2 per usable yard -> >= ${minByArea} yd by area alone`);
  console.log(`  saving    ${r.baseline.yards - r.nest.yards} yd (${(((r.baseline.yards - r.nest.yards) / r.baseline.yards) * 100).toFixed(0)}% less fabric)`);
}
