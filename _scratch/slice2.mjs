import fs from 'fs'
const [path, from = 1, to = 0] = process.argv.slice(2)
const lines = fs.readFileSync(path, 'utf8').split(/\r?\n/)
console.log(lines.slice(Number(from) - 1, to ? Number(to) : undefined).join('\n'))
