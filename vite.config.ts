import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { cpSync } from 'node:fs'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'allow-vite-development-client',
      apply: 'serve',
      transformIndexHtml(html) {
        return html.replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/, '')
      },
    },
    {
      name: 'pdfjs-resources',
      buildStart() {
        for (const name of ['cmaps', 'standard_fonts', 'wasm', 'iccs'])
          cpSync('node_modules/pdfjs-dist/' + name, 'public/pdfjs/' + name, { recursive: true })
      },
    },
  ],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
})
