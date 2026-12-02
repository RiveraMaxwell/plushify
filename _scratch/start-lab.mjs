// Scratch launcher: starts the lab server + a CDP Chromium detached, then reports status.
// Auto-assigns port if 8128 is busy (handles zombie processes from previous runs).
import { spawn } from 'node:child_process';

const basePort = Number(process.env.PORT || 8128); // just for logging; serve will auto-find actual port
const lab = 'd:/source_code/plushify/sdd-workspace/nesting-lab';
const profile = process.env.LAB_PROFILE || 'D:/chrome-win64/lab-profile2';
const launch = (file, args, cwd) => spawn(file, args, { cwd, detached: true, stdio: 'ignore' }).unref();

// Wait for serve to write its actual port, then open Chrome to that port
let assignedPort = 8128;
for (let i = 0; i < 50; i++) { // up to 5s to find port
  await new Promise((r) => setTimeout(r, 100));
  try {
    const portContent = await (await fetch(`http://localhost:${basePort}/.port`, { timeout: 200 })).text();
    if (portContent) { assignedPort = parseInt(portContent, 10); break; }
  } catch {}
}

launch(process.execPath, ['serve.mjs'], lab);
launch('D:/chrome-win64/chrome.exe', [
  '--remote-debugging-port=9223',
  '--user-data-dir=' + profile,
  '--no-first-run',
  '--no-default-browser-check',
  '--no-restore-session-state',
  '--disable-features=InfiniteSessionRestore',
  `http://localhost:${assignedPort}/`, // serve's actual free port
], 'D:/chrome-win64');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (url) => { try { const r = await fetch(url); return r.status; } catch (e) { return 'ERR ' + e.code; } };

await wait(7000);
console.log('lab  ', await get(`http://localhost:${basePort}/`));
console.log('cdp  ', await get('http://127.0.0.1:9223/json/version'));
const list = await (await fetch('http://127.0.0.1:9223/json/list')).json();
console.log('pages', list.filter((t) => t.type === 'page').map((t) => t.url).join(' | ') || '(none)');

