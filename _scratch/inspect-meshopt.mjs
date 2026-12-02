import fs from 'node:fs'

const lockPath = 'app/package-lock.json'
const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
const packages = lock.packages ?? {}
console.log('== packages whose name/keys mention meshopt ==')
for (const [key, value] of Object.entries(packages)) {
  if (/meshopt/i.test(key) || /meshopt/i.test(JSON.stringify(value))) {
    console.log(key, '=>', value.version ?? '(no version)')
  }
}
console.log('== peer deps on meshoptimizer ==')
for (const [key, value] of Object.entries(packages)) {
  const peers = value.peerDependencies ?? {}
  const optional = value.peerDependenciesMeta ?? {}
  if (peers.meshoptimizer) console.log(key, peers.meshoptimizer, JSON.stringify(optional))
}
console.log('== three peer deps ==')
console.log(JSON.stringify(packages['node_modules/three']?.peerDependencies ?? {}, null, 2))
console.log(JSON.stringify(packages['node_modules/three']?.peerDependenciesMeta ?? {}, null, 2))
console.log('== resolved meshoptimizer entry ==')
console.log(JSON.stringify(packages['node_modules/meshoptimizer'] ?? null, null, 2))
console.log('== on disk ==')
for (const p of ['app/node_modules/meshoptimizer', 'node_modules/meshoptimizer', 'app/node_modules/three/examples/jsm/libs']) {
  console.log(p, fs.existsSync(p))
}
if (fs.existsSync('app/node_modules/meshoptimizer')) console.log(fs.readdirSync('app/node_modules/meshoptimizer'))
