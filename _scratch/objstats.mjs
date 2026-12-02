import fs from 'node:fs'
const path = 'app/public/samples/sample-plush.obj'
const text = fs.readFileSync(path, 'utf8')
const lines = text.split(/\r?\n/)
const counts = { v: 0, vt: 0, f: 0, o: 0, g: 0, quads: 0 }
for (const line of lines) {
  const key = line.trim().split(/\s+/)[0]
  if (key === 'v') counts.v++
  else if (key === 'vt') counts.vt++
  else if (key === 'o') counts.o++
  else if (key === 'g') counts.g++
  else if (key === 'f') { counts.f++; if (line.trim().split(/\s+/).length - 1 === 4) counts.quads++ }
}
console.log({ ...counts, bytes: fs.statSync(path).size, kb: Math.round(fs.statSync(path).size / 1024) })
const glb = fs.statSync('app/public/models/human.glb')
console.log('human.glb bytes', glb.size)
const scenesDir = 'app/src/assets/scenes'
if (fs.existsSync(scenesDir)) for (const f of fs.readdirSync(scenesDir)) console.log(scenesDir + '/' + f, fs.statSync(scenesDir + '/' + f).size)
