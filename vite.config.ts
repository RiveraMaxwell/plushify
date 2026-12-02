import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Scene preset packages (`src/assets/scenes/*.zip`) are static assets: without this Vite tries to
  // parse a dropped zip as JavaScript. See src/assets/scenes/README.md.
  assetsInclude: ['**/*.zip'],
})
