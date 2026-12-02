// Dump every rule touching the 3 bug sites, in HEAD (pre-Option-A) vs worktree.
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const head = execSync('git show HEAD:app/src/App.css', { cwd: 'd:/source_code/plushify', encoding: 'utf8', maxBuffer: 1 << 22 })
const cur = readFileSync('d:/source_code/plushify/app/src/App.css', 'utf8')
const rx = /(^|[^\w-])\.(pattern-face|legend-marking|legend-selected-marking|seam|marking-seam|piece-preview-seam|piece-preview-face)([^\w-]|$)/
for (const [name, txt] of [['HEAD', head], ['WORKTREE', cur]]) {
  console.log('===== ' + name + ' (' + txt.length + 'b) =====')
  txt.split('\n').forEach((line, i) => {
    for (const chunk of line.split('}')) {
      if (rx.test(chunk)) console.log('L' + (i + 1) + ': ...' + chunk.slice(-300).replace(/\r/g, ''))
    }
  })
}
