import fs from 'node:fs'
const lock = JSON.parse(fs.readFileSync('app/package-lock.json', 'utf8'))
for (const [key, value] of Object.entries(lock.packages)) {
  const dep = value.dependencies?.meshoptimizer
  const opt = value.optionalDependencies?.meshoptimizer
  const peer = value.peerDependencies?.meshoptimizer
  if (dep || opt || peer) console.log(key, { dep, opt, peer, optional: value.peerDependenciesMeta?.meshoptimizer, dev: value.dev })
}
console.log('meshoptimizer entry:', JSON.stringify(lock.packages['node_modules/meshoptimizer']))
