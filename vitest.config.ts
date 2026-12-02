import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { defineConfig } from 'vitest/config'

const LAB_MARKING_SRC = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../lab-marking/src')

export default defineConfig({
  resolve: { alias: { '@lab-marking': LAB_MARKING_SRC } },
  // Scene preset packages are static assets here too, so a test that imports the provider resolves
  // a dropped zip instead of trying to parse it as JavaScript.
  assetsInclude: ['**/*.zip'],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
})