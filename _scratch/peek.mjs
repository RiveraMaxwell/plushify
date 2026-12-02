// Show old vs new text for the tricky shared-selector rules.
import { readFileSync } from 'node:fs'
const css = readFileSync('d:/source_code/plushify/app/src/App.css', 'utf8')
const out = readFileSync('d:/source_code/plushify/_scratch/App.preview.css', 'utf8')
for (const key of ['.editor-info-content :is', '.size-guide, .measurement-card', '.phase-label', '.dimension-inputs b', '.print-number input']) {
  const a = css.indexOf(key), b = out.indexOf(key)
  console.log('\n=== ' + key)
  console.log('OLD: ' + JSON.stringify(css.slice(a, a + 300).split('{')[0]))
  console.log('NEW: ' + JSON.stringify(out.slice(b, b + 300).split('{')[0]) + (b < 0 ? '  (gone)' : ''))
}
// any place where the new file's rule heads contain a stray double comma or trailing comma
const bad = [...out.matchAll(/[^{}]*\{/g)].map((m) => m[0]).filter((h) => /,\s*[,{]|\(\s*_|,\)|\(\s*\)/.test(h.replace(/[^,(){}]*\{/, '{')))
console.log('\nsuspicious selector heads in NEW: ' + bad.length)
bad.slice(0, 6).forEach((x) => console.log('  ' + JSON.stringify(x.slice(0, 160))))