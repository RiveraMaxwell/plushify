import { setTimeout } from 'node:timers/promises';

const url = process.argv[2] || 'http://localhost:5173';
const maxAttempts = 60;

for (let i = 0; i < maxAttempts; i++) {
  try {
    const res = await fetch(url);
    if (res.ok) {
      console.log('Server ready');
      process.exit(0);
    }
  } catch {}
  await setTimeout(1000);
}
console.error('Server not ready after 60s');
process.exit(1);
