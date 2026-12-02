/**
 * Runnable check for credits-editor. It copies a credits folder into a temp dir, starts the server
 * on that copy, exercises every endpoint, and proves nothing escapes the folder. `app/public/credits`
 * is only read — its bytes are compared before and after.
 *
 *   node credits-editor/check.mjs
 */
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const source = resolve(here, '..', 'app', 'public', 'credits')
const folder = mkdtempSync(join(tmpdir(), 'credits-editor-'))
const port = 5300 + Math.floor(Math.random() * 100)
const base = `http://localhost:${port}`
const ok = (condition, label) => { if (!condition) throw new Error(`FAIL ${label}`); console.log(`ok  ${label}`) }
const contents = (dir) => readdirSync(dir).sort().map((name) => `${name}:${readFileSync(join(dir, name)).toString('base64')}`).join('\n')

cpSync(source, folder, { recursive: true })
const sourceBefore = contents(source)
const server = spawn(process.execPath, [join(here, 'server.mjs'), folder, String(port)], { env: { ...process.env, CREDITS_EDITOR_NO_OPEN: '1' }, stdio: 'ignore' })

try {
  // The page's inline script *is* the editor: a syntax error or a stray id is a blank screen.
  const page = readFileSync(join(here, 'index.html'), 'utf8')
  const script = page.slice(page.indexOf('<script>') + '<script>'.length, page.lastIndexOf('</script>'))
  new Function(script)
  ok(true, 'the page script parses')
  const ids = [...new Set([...script.matchAll(/\$\('([\w-]+)'\)/g)].map((match) => match[1]))]
  ok(ids.length > 4 && ids.every((id) => page.includes(`id="${id}"`)), `every id the script grabs exists (${ids.join(', ')})`)
  ok(/field: 'section\.licenseUrl'/.test(script) && /<a class="license"/.test(script), 'the licence field, its link field, and the preview chip are wired')
  ok(/img\.thumb \{[^}]*object-fit:contain/.test(page), 'form and preview thumbs letterbox the image inside a fixed frame')
  ok(!/class="eyebrow"/.test(page) && !/field: 'eyebrow'/.test(script), 'the editor has no eyebrow field or preview eyebrow')

  let up = false
  for (let attempt = 0; attempt < 60 && !up; attempt++) {
    try { up = (await fetch(`${base}/api/credits`)).ok } catch { await new Promise((done) => setTimeout(done, 250)) }
  }
  ok(up, 'the server answers /api/credits')
  ok((await (await fetch(`${base}/api/credits`)).text()) === readFileSync(join(source, 'credits.json'), 'utf8'), 'GET returns the folder credits.json')
  ok((await (await fetch(`${base}/api/folder`)).json()).folder === folder, '/api/folder names the edited folder')
  ok((await (await fetch(`${base}/api/images`)).json()).includes('poly.pizza_u_madtrollstudio.png'), '/api/images lists the images in the folder')
  ok((await (await fetch(`${base}/`)).text()).includes('Credits editor'), 'the editor page is served')

  const edited = { title: 'Credits', sections: [{ heading: 'Check', text: 'temporary' }] }
  ok((await fetch(`${base}/api/credits`, { method: 'PUT', body: `${JSON.stringify(edited, null, 2)}\n` })).ok, 'PUT writes the file')
  ok(JSON.parse(readFileSync(join(folder, 'credits.json'), 'utf8')).sections[0].heading === 'Check', 'the copy on disk changed')
  ok((await fetch(`${base}/api/credits`, { method: 'PUT', body: '{oops' })).status === 400, 'PUT rejects invalid JSON')

  const png = Buffer.from('89504e470d0a1a0a', 'hex')
  ok((await fetch(`${base}/api/image?name=tmp-check.png`, { method: 'POST', body: png })).ok, 'POST writes an image')
  ok(readFileSync(join(folder, 'tmp-check.png')).equals(png), 'the image landed beside credits.json')
  // Separators are stripped from a chosen name, so the write cannot leave the folder.
  ok((await fetch(`${base}/api/image?name=${encodeURIComponent('../../escape.png')}`, { method: 'POST', body: png })).ok, 'POST sanitises a name holding a path')
  ok(existsSync(join(folder, 'escape.png')) && !readdirSync(tmpdir()).some((name) => name.startsWith('escape')), 'the sanitised name lands inside the folder')

  const served = await fetch(`${base}/credits/tmp-check.png`)
  ok(served.ok && served.headers.get('content-type') === 'image/png', 'GET /credits/<name> serves the image the preview shows')
  ok((await fetch(`${base}/credits/missing.png`)).status === 404, 'a missing image is a 404')
} finally {
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
  else server.kill('SIGTERM')
  rmSync(folder, { recursive: true, force: true })
  ok(contents(source) === sourceBefore, 'app/public/credits untouched')
  console.log('credits-editor check passed')
}
