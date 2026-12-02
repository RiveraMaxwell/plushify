// Prints matching lines of a file with line numbers, searching several needles at once.
const fs = require('fs')
const [, , file, ...needles] = process.argv
fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, index) => {
  if (needles.some((needle) => line.includes(needle))) console.log(`${String(index + 1).padStart(5)}: ${line.trim()}`)
})
