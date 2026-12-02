import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Scene preset packages are static assets here too, so a test that imports the provider resolves
  // a dropped zip instead of trying to parse it as JavaScript.
  assetsInclude: ['**/*.zip'],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
})