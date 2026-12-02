import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Served from https://<user>.github.io/goose-health/ on GitHub Pages.
// Override with VITE_BASE if the repo is renamed or a custom domain is used.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/goose-health/',
  plugins: [react()],
})
