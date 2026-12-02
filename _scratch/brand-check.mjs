// Self-check: brand-mark.svg is back to its original CorelDraw export.
// Run: node _scratch/brand-check.mjs
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const buf = readFileSync('d:/source_code/plushify/app/public/brand-mark.svg')
assert.deepEqual([buf[0], buf[1]], [0xff, 0xfe], 'must be UTF-16LE with BOM')
const text = buf.toString('utf16le').replace(/^\uFEFF/, '')
assert.ok(text.startsWith('<?xml version="1.0" encoding="UTF-16"?>'), 'UTF-16 declaration restored')
assert.ok(text.includes('\r\n'), 'CRLF line endings kept')
assert.equal((text.match(/#373435/g) || []).length, 2, '.str0 stroke + .fil2 fill are dark again')
assert.ok(!text.includes('#FFFFFF'), 'no white left over')
for (const hex of ['#FEFEFE', '#FE6902', '#FEC28E']) assert.ok(text.includes(hex), `${hex} still present`)
assert.ok(text.includes('viewBox="0 0 14081.17 16606.9"'), 'viewBox unchanged')

const classes = (text.match(/<path[^>]*class="([^"]+)"/g) || []).map((p) => p.match(/class="([^"]+)"/)[1])
assert.deepEqual(classes, ['fil0', 'fil1', 'fil2', 'fil3', 'fil1', 'fil4 str0', 'fil1', 'fil4 str0', 'fil1', 'fil4 str0'], 'path list unchanged')

// First coordinates of every path, as read from the pre-change file.
const heads = ['M7040.57 5264.25', 'M11502.39 7563.08', 'M6770.55 12990.8', 'M7455.82 13741.49', 'M2578.76 7563.08', 'M5194.46 14085.77', 'M8104.56 7545.54', 'M8886.68 14085.77', 'M5976.58 7545.54', 'M4858.97 102.77']
const ds = (text.match(/<path[^>]*d="([^"]+)"/g) || []).map((p) => p.match(/d="([^"]+)"/)[1])
assert.equal(ds.length, 10)
ds.forEach((d, i) => assert.ok(d.startsWith(heads[i]), `path ${i} geometry changed: ${d.slice(0, 24)}`))

console.log('brand-mark.svg reverted OK:', buf.length, 'bytes,', ds.length, 'paths, dark refs', (text.match(/#373435/g) || []).length)
