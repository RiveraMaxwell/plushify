import fs from 'node:fs'
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
for (const pkg of ['app/node_modules/@types/three/package.json', 'app/node_modules/three-stdlib/package.json']) {
  if (!fs.existsSync(pkg)) { console.log(pkg, 'MISSING'); continue }
  const json = read(pkg)
  console.log(pkg, json.version, 'deps:', JSON.stringify(json.dependencies ?? {}), 'peer:', JSON.stringify(json.peerDependencies ?? {}))
}
const dirs = ['app/node_modules/three-stdlib/libs', 'app/node_modules/three-stdlib/loaders']
for (const dir of dirs) {
  if (!fs.existsSync(dir)) { console.log(dir, 'MISSING'); continue }
  console.log(dir, fs.readdirSync(dir).filter((f) => /meshopt|draco/i.test(f)))
}
const gltfjs = 'app/node_modules/three-stdlib/loaders/GLTFLoader.cjs'
for (const file of ['app/node_modules/three-stdlib/loaders/GLTFLoader.js', 'app/node_modules/three-stdlib/loaders/GLTFLoader.cjs']) {
  if (!fs.existsSync(file)) continue
  const src = fs.readFileSync(file, 'utf8')
  console.log(file, 'meshopt mentions:', src.split('meshopt').length - 1, '| imports meshoptimizer:', /from\s*['"]meshoptimizer['"]/.test(src) || /require\(['"]meshoptimizer['"]\)/.test(src))
}
