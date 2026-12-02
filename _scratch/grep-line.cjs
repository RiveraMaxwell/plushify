// Finds every line matching a substring in a file, with 1-based line numbers.
const fs = require('fs')
const [, , file, needle] = process.argv
fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, index) => {
  if (line.includes(needle)) console.log(String(index + 1).padStart(5), line.trim())
})
