// Extract exact raw rule text around the 3 bug sites for display.
import { readFileSync } from 'node:fs'
const src = readFileSync('d:/source_code/plushify/app/src/App.css', 'utf8')
const lines = src.split('\n')
for (const chunk of lines[97].split('}.')) {
  if (/legend-marking|legend-selected-marking/.test(chunk)) console.log('L98 rule: ' + chunk.slice(0, 220) + '}')
}
for (const n of [425, 426, 427, 428, 429]) console.log('L' + (n + 1) + ': ' + lines[n].slice(0, 300))
