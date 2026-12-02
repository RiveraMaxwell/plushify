/**
 * Deployment helper for the VPS MCP server (see VPS-readme.md).
 *
 *   node vps.mjs steps.json
 *
 * Everything comes from files because cmd.exe mangles quoting: paths, JSON and file contents never
 * touch the command line. Credentials live in cloud/.vps.json (gitignored) or VPS_MCP_URL/TOKEN.
 *
 * Steps, in order:
 *   {"push": "local/path", "to": "/remote/path"}   upload a file (contents read here, not by shell)
 *   {"read": "/remote/path"}                       print a file
 *   {"ls": "/remote/dir"}                          list a directory
 *   {"run": "command"}                             shell on the VPS
 *   {"service": {"unit": "caddy", "action": "status"}}
 *   {"health": true}
 */
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const config = JSON.parse(await readFile(process.env.VPS_MCP_CONFIG ?? join(here, '.vps.json'), 'utf8'))
const base = (process.env.VPS_MCP_URL ?? config.url).replace(/\/+$/, '')
const token = process.env.VPS_MCP_TOKEN ?? config.token
const stepsPath = process.argv[2]
if (!stepsPath) {
  console.error('usage: node vps.mjs steps.json')
  process.exit(2)
}
const steps = JSON.parse(await readFile(stepsPath, 'utf8'))

const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }
let session

async function rpc(method, params) {
  const response = await fetch(`${base}/mcp`, {
    method: 'POST',
    headers: session ? { ...headers, 'mcp-session-id': session } : headers,
    body: JSON.stringify({ jsonrpc: '2.0', id: Math.floor(Math.random() * 1e6), method, ...(params ? { params } : {}) }),
  })
  session = response.headers.get('mcp-session-id') ?? session
  const text = await response.text()
  if (!response.ok) throw new Error(`${method} -> ${response.status} ${text.slice(0, 400)}`)
  const payload = text.includes('data:') ? text.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim()).join('') : text
  return payload ? JSON.parse(payload) : undefined
}

async function call(name, args) {
  const result = await rpc('tools/call', { name, arguments: args })
  const text = result.result?.content?.map((part) => part.text).join('\n') ?? JSON.stringify(result, null, 2)
  if (result.error) throw new Error(`${name}: ${result.error.message}`)
  return text
}

async function ping() {
  const response = await fetch(`${base}/health`)
  return `${response.status} ${(await response.text()).trim()}`
}

await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'riverify-deploy', version: '1.0.0' } })
await rpc('notifications/initialized')
console.log(`endpoint ${await ping()}`)

for (const step of steps) {
  if (step.push) {
    const content = await readFile(join(here, step.push), 'utf8')
    const result = await call('write_file', { path: step.to, content })
    console.log(`push ${step.push} -> ${step.to} (${content.length} bytes)\n${result}`)
  } else if (step.read) {
    console.log(`read ${step.read}\n${await call('read_file', { path: step.read, ...(step.offset ? { offset: step.offset } : {}), ...(step.limit ? { limit: step.limit } : {}) })}`)
  } else if (step.ls) {
    console.log(`ls ${step.ls}\n${await call('list_dir', { path: step.ls })}`)
  } else if (step.run) {
    console.log(`run ${step.run}\n${await call('run_command', { command: step.run, timeout: step.timeout ?? 120 })}`)
  } else if (step.service) {
    console.log(`service ${step.service.unit} ${step.service.action}\n${await call('service', step.service)}`)
  } else if (step.health) {
    console.log(`health\n${await call('health', {})}`)
  } else {
    console.log(`skip unknown step ${JSON.stringify(step)}`)
  }
}
