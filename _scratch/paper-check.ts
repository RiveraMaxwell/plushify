/** What paper each fixture's own production profile asks for, and whether it overrides the print defaults. */
import { fixtureNames, fixtureSource } from '../app/src/features/lab/sources'

const local = globalThis.fetch
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
  local(typeof input === 'string' && input.startsWith('/') ? `http://localhost:5199${input}` : input, init)) as typeof fetch

for (const name of await fixtureNames()) {
  const profile = (await fixtureSource(name).load()).productionProfile
  const advanced = profile.advanced
  console.log(`${name.padEnd(10)} ${profile.paper}  margin ${advanced?.marginMm ?? 'default'} mm  overlap ${advanced?.tileOverlapMm ?? 'default'} mm  orientation ${advanced?.orientation ?? 'default'}  bolt ${profile.fabricWidthCm ?? 'default'}`)
}
