// Poll loop for the PlushSim dev server; starts it detached when it is not up yet.
// Exists because "Launch Chromium for PlushSim" is often pressed on its own, without the
// companion dev-server configuration.
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const port = process.env.PLUSHSIM_PORT ?? '5174'
// Vite binds `localhost`, which is ::1 on Windows but 127.0.0.1 for some resolvers: try all three.
const urls = [`http://127.0.0.1:${port}/`, `http://localhost:${port}/`, `http://[::1]:${port}/`]

async function ready() {
  for (const url of urls) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) })
      if (response.ok) return url
    } catch {
      // not up yet
    }
  }
  return undefined
}

let serving = await ready()
if (!serving) {
  const child = spawn(`npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`, {
    cwd: root,
    shell: true,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  })
  child.unref()
  console.log(`PlushSim: starting dev server (pid ${child.pid}) on port ${port}`)
  for (let attempt = 0; attempt < 60 && !serving; attempt++) {
    await sleep(1000)
    serving = await ready()
  }
}

if (!serving) {
  console.error(`PlushSim: nothing serving port ${port} after 60 s. Run "npm run dev" in plushsim and read its output.`)
  process.exit(1)
}
console.log(`PlushSim: server ready at ${serving}`)
