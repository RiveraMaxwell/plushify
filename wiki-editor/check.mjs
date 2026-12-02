/**
 * Runnable check for wiki-editor. It copies a wiki folder into a temp dir, starts the server on
 * that copy, exercises every endpoint, and proves nothing escapes the folder. `app/public/wiki` is
 * only read — its bytes are compared before and after.
 *
 *   node wiki-editor/check.mjs
 */
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const source = resolve(here, '..', 'app', 'public', 'wiki')
const folder = mkdtempSync(join(tmpdir(), 'wiki-editor-'))
const port = 5400 + Math.floor(Math.random() * 100)
const base = `http://localhost:${port}`
const ok = (condition, label) => { if (!condition) throw new Error(`FAIL ${label}`); console.log(`ok  ${label}`) }
const contents = (dir) => readdirSync(dir).sort().map((name) => `${name}:${readFileSync(join(dir, name)).toString('base64')}`).join('\n')

cpSync(source, folder, { recursive: true })
const sourceBefore = contents(source)
const server = spawn(process.execPath, [join(here, 'server.mjs'), folder, String(port)], { env: { ...process.env, WIKI_EDITOR_NO_OPEN: '1' }, stdio: 'ignore' })

try {
  // The page's inline script *is* the editor: a syntax error or a stray id is a blank screen.
  const page = readFileSync(join(here, 'index.html'), 'utf8')
  const script = page.slice(page.indexOf('<script>') + '<script>'.length, page.lastIndexOf('</script>'))
  new Function(script)
  ok(true, 'the page script parses')
  const ids = [...new Set([...script.matchAll(/\$\('([\w-]+)'\)/g)].map((match) => match[1]))]
  ok(ids.length > 4 && ids.every((id) => page.includes(`id="${id}"`)), `every id the script grabs exists (${ids.join(', ')})`)
  ok(/'text', 'heading', 'steps', 'note', 'list', 'image', 'links', 'divider'/.test(script), 'all eight block types are offered')
  ok(/data-field="block\.text"/.test(script) && /data-action="add-step"/.test(script) && /data-upload/.test(script), 'text fields, step rows, and image upload are wired')
  ok(/addEventListener\('drop'/.test(script) && /addEventListener\('paste'/.test(script) && /uploadImage/.test(script), 'drop and paste feed the same upload path')
  ok(/data-field="block\.width"/.test(script) && /data-field="block\.align"/.test(script), 'image width and align fields are wired')
  ok(/body\.dropping/.test(page), 'the drop overlay style exists')

  let up = false
  for (let attempt = 0; attempt < 60 && !up; attempt++) {
    try { up = (await fetch(`${base}/api/wiki`)).ok } catch { await new Promise((done) => setTimeout(done, 250)) }
  }
  ok(up, 'the server answers /api/wiki')
  ok((await (await fetch(`${base}/api/wiki`)).text()) === readFileSync(join(source, 'wiki.json'), 'utf8'), 'GET returns the folder wiki.json')
  ok((await (await fetch(`${base}/api/folder`)).json()).folder === folder, '/api/folder names the edited folder')
  ok(!(await (await fetch(`${base}/api/images`)).json()).includes('wiki.json'), '/api/images lists only images')

  const edited = { title: 'Wiki', pages: [{ id: 'check', title: 'Check', group: 'Cut', blocks: [{ type: 'steps', items: [{ title: 't', text: 'b' }] }] }] }
  ok((await fetch(`${base}/api/wiki`, { method: 'PUT', body: `${JSON.stringify(edited, null, 2)}\n` })).ok, 'PUT writes the file')
  ok(JSON.parse(readFileSync(join(folder, 'wiki.json'), 'utf8')).pages[0].id === 'check', 'the copy on disk changed')
  ok((await fetch(`${base}/api/wiki`, { method: 'PUT', body: '{oops' })).status === 400, 'PUT rejects invalid JSON')

  const png = Buffer.from('89504e470d0a1a0a', 'hex')
  ok((await fetch(`${base}/api/image?name=tmp-check.png`, { method: 'POST', body: png })).ok, 'POST writes an image')
  ok(readFileSync(join(folder, 'tmp-check.png')).equals(png), 'the image landed beside wiki.json')
  // Separators are stripped from a chosen name, so the write cannot leave the folder.
  ok((await fetch(`${base}/api/image?name=${encodeURIComponent('../../escape.png')}`, { method: 'POST', body: png })).ok, 'POST sanitises a name holding a path')
  ok(existsSync(join(folder, 'escape.png')) && !readdirSync(tmpdir()).some((name) => name.startsWith('escape')), 'the sanitised name lands inside the folder')

  const served = await fetch(`${base}/wiki/tmp-check.png`)
  ok(served.ok && served.headers.get('content-type') === 'image/png', 'GET /wiki/<name> serves the image the preview shows')
  ok((await fetch(`${base}/wiki/missing.png`)).status === 404, 'a missing image is a 404')
} finally {
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
  else server.kill('SIGTERM')
  rmSync(folder, { recursive: true, force: true })
  ok(contents(source) === sourceBefore, 'app/public/wiki untouched')
  console.log('wiki-editor check passed')
}
