import { defineConfig } from 'vite'

export default defineConfig({
  // Relative asset URLs: the build can be served from any sub-path, not just site root.
  base: './',
  build: { target: 'es2022' },
})
