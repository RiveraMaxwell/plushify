import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import type { Plugin } from 'vite'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const ROOT = fileURLToPath(new URL('.', import.meta.url))
const LAB_MARKING_SRC = path.resolve(ROOT, '../lab-marking/src')

const FIXTURE_DIR = fileURLToPath(new URL('../test_file', import.meta.url))
const FIXTURE_ROUTE = '/__lab/fixtures'

/**
 * Dev-only: serves the `.riverify` files in `test_file/` to `/lab`, so heatmap testing uses the
 * real fixtures instead of whatever happens to be saved in this browser. A production build has no
 * such route; `/lab` then falls back to saved projects. Reintroduced from the archived nesting lab.
 */
function stretchLabFixtures(): Plugin {
  return {
    name: 'stretch-lab-fixtures',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', 'http://localhost')
        if (url.pathname !== FIXTURE_ROUTE) return next()
        const name = url.searchParams.get('name')
        if (!name) {
          const names = readdirSync(FIXTURE_DIR)
            .filter((entry) => entry.endsWith('.riverify'))
            .map((entry) => entry.replace(/\.riverify$/, ''))
            .sort()
          response.setHeader('content-type', 'application/json')
          response.end(JSON.stringify(names))
          return
        }
        if (!/^[\w.-]+$/.test(name)) { response.statusCode = 400; response.end('bad fixture name'); return }
        try {
          response.setHeader('content-type', 'application/octet-stream')
          response.end(readFileSync(path.join(FIXTURE_DIR, `${name}.riverify`)))
        } catch {
          response.statusCode = 404
          response.end('fixture not found')
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), stretchLabFixtures()],
  resolve: {
    alias: { '@lab-marking': LAB_MARKING_SRC },
  },
  // Scene preset packages (`src/assets/scenes/*.zip`) are static assets: without this Vite tries to
  // parse a dropped zip as JavaScript. See src/assets/scenes/README.md.
  assetsInclude: ['**/*.zip'],
})

