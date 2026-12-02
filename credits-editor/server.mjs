#!/usr/bin/env node
/**
 * Credits editor — a standalone viewer/editor for a `credits.json` folder, deliberately outside the
 * app: no build step, no dependencies beyond node, so `app/public/credits` can be swapped or copied
 * to another deployment. It edits the folder directly on disk.
 *
 *   node credits-editor/server.mjs [creditsDir] [port]
 *
 * `creditsDir` defaults to `app/public/credits` at the repo root, i.e. exactly what the site ships.
 * It writes the two things that folder holds: `credits.json` and any image dropped in the form.
 */
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const folder = resolve(process.argv[2] ?? join(here, '..', 'app', 'public', 'credits'))
const port = Number(process.argv[3] ?? 5199)
const IMAGES = /^[\w.-]+\.(png|jpe?g|webp|gif|svg|avif)$/i
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', avif: 'image/avif' }

/** A chosen file name is user input: keep it inside the folder and image-shaped. */
const imageName = (name) => {
  const cleaned = name.replace(/[^\w.-]+/g, '-').replace(/^[.-]+/, '')
  return IMAGES.test(cleaned) ? cleaned : `${cleaned || 'image'}.png`
}

const collect = (request) => new Promise((done) => {
  const chunks = []
  request.on('data', (chunk) => chunks.push(chunk))
  request.on('end', () => done(Buffer.concat(chunks)))
})

const send = (response, status, payload, type = 'text/plain; charset=utf-8') => {
  response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' })
  response.end(payload)
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://credits')
  const creditFile = join(folder, 'credits.json')
  try {
    if (url.pathname === '/' || url.pathname === '/index.html') return send(response, 200, readFileSync(join(here, 'index.html')), 'text/html; charset=utf-8')
    if (url.pathname === '/api/credits' && request.method === 'GET') return send(response, 200, readFileSync(creditFile, 'utf8'), 'application/json')
    if (url.pathname === '/api/folder' && request.method === 'GET') return send(response, 200, JSON.stringify({ folder }), 'application/json')
    if (url.pathname === '/api/credits' && request.method === 'PUT') {
      const text = (await collect(request)).toString('utf8')
      JSON.parse(text) // never write a file the page cannot read back
      writeFileSync(creditFile, text)
      return send(response, 200, JSON.stringify({ written: creditFile }), 'application/json')
    }
    // Image names offered to the form's datalist: reuse what the folder already has.
    if (url.pathname === '/api/images' && request.method === 'GET') return send(response, 200, JSON.stringify(readdirSync(folder).filter((name) => IMAGES.test(name))), 'application/json')
    if (url.pathname === '/api/image' && request.method === 'POST') {
      const name = imageName(url.searchParams.get('name') ?? '')
      writeFileSync(join(folder, name), await collect(request))
      return send(response, 200, JSON.stringify({ url: `/credits/${name}` }), 'application/json')
    }
    // Images come from the same folder, so previews work with the app not running.
    if (url.pathname.startsWith('/credits/') && request.method === 'GET') {
      const name = imageName(url.pathname.slice('/credits/'.length))
      if (!existsSync(join(folder, name))) return send(response, 404, 'credits-editor: no such image')
      return send(response, 200, readFileSync(join(folder, name)), TYPES[name.split('.').pop().toLowerCase()])
    }
    send(response, 404, 'credits-editor: nothing at that path')
  } catch (error) {
    send(response, 400, `credits-editor: ${error.message}`)
  }
})

server.listen(port, () => {
  const address = `http://localhost:${port}/`
  console.log(`credits-editor: ${folder}\n  ${address}`)
  if (process.env.CREDITS_EDITOR_NO_OPEN === '1') return
  const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', address]]
    : process.platform === 'darwin' ? ['open', [address]] : ['xdg-open', [address]]
  execFile(command, args, () => {})
})
