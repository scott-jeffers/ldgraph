import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

// The site is served from the root of its custom domain, so every build uses '/'.
// BASE_PATH can still override it, e.g. to preview under a subpath.
const base = process.env.BASE_PATH ?? '/'

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    VitePWA({
      // New versions are applied at a moment that can't disturb work, or when the person presses Update.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'LDGraph',
        short_name: 'LDGraph',
        description: 'Free, open-source scientific graphing and statistics. Runs on your computer and never uploads your data.',
        theme_color: '#1e1c3b',
        background_color: '#ecebf3',
        display: 'standalone',
        start_url: base,
        scope: base,
        id: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // The installed app opens LDGraph projects from the computer.
        file_handlers: [
          {
            action: base,
            accept: {
              'application/x-ldgraph+json': ['.ldgraph'],
            },
          },
        ],
        launch_handler: { client_mode: ['focus-existing', 'auto'] },
        categories: ['education', 'productivity', 'utilities'],
      } as Record<string, unknown>,
      workbox: {
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,ttf,pzfx,txt}'],
        // Parts of the PDF library that graph export never loads.
        globIgnores: ['**/html2canvas-*.js', '**/purify.es-*.js', '**/index.es-*.js'],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        // React and the d3 helpers change far less often than LDGraph itself, so they get
        // their own files: after an update the browser only fetches the app's own code again.
        codeSplitting: {
          groups: [
            { name: 'react', test: (id: string) => /node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id) && !/server/.test(id), priority: 20 },
            { name: 'd3', test: /node_modules[\\/]d3-[a-z]+[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
})
