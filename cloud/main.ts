import { startServer } from './server.ts'
import { notify } from './telegram.ts'

const server = await startServer({
  port: Number(process.env.PORT ?? 8787),
  invite: process.env.CLOUD_INVITE,
  origin: process.env.CLOUD_ORIGIN,
  sweep: true,
})
const storage = process.env.TELEGRAM_BOT_TOKEN ? 'telegram' : 'memory'
console.log(`cloud saves listening on ${server.url} (${storage} storage)`)
void notify('log', `riverify-cloud up on ${server.url} — ${storage} storage, retention ${process.env.CLOUD_RETENTION_DAYS ?? 30}d`)
