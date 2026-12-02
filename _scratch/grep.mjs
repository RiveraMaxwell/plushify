// Scratch grep: node grep.mjs <root> <regex> [exts]
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, extname } from 'node:path'
const [root, patternArg, extArg] = process.argv.slice(2)
// cmd.exe passes the surrounding quotes through, so `grep.mjs x "a|b"` arrives as '"a|b"'.
const pattern = patternArg.replace(/^"(.*)"$/, '$1')
const rx = new RegExp(pattern, 'g')
const exts = (extArg || '.ts,.tsx,.css,.html,.json,.mjs,.cjs,.md,.toml,.bat').split(',')
const out = []
;(function walk(dir) {
  for (const n of readdirSync(dir)) {
    if (['node_modules', 'dist', '.git'].includes(n)) continue
    const p = join(dir, n)
    if (statSync(p).isDirectory()) walk(p)
    else if (exts.includes(extname(p))) {
      const lines = readFileSync(p, 'utf8').split(/\r?\n/)
      lines.forEach((l, i) => { if (new RegExp(pattern, 'i').test(l)) out.push(`${relative(root, p)}:${i + 1}: ${l.trim().slice(0, 140)}`) })
    }
  }
})(root)
console.log(out.length ? out.join('\n') : `NO MATCHES for /${pattern}/ under ${root}`)
