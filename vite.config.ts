import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin, type ViteDevServer } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { APP_PATH } from './src/brand.ts'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

// The site is served from the root of its custom domain, so every build uses '/'.
// BASE_PATH can still override it, e.g. to preview under a subpath.
const base = process.env.BASE_PATH ?? '/'

type DocFile = { path: string; html: string }
const DOCS_FONTS = [400, 500, 600, 700].map((w) => ({ from: `node_modules/@fontsource/instrument-sans/files/instrument-sans-latin-${w}-normal.woff2`, to: `fonts/instrument-sans-${w}.woff2` }))

/**
 * The documentation site at /docs: static pages written from the in-app help topics
 * (src/docs/site.ts). Built after the app, and served live by the dev server.
 */
function docsSite(): Plugin {
  let outDir = 'dist'
  return {
    name: 'ldgraph-docs',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir)
    },
    configureServer(server: ViteDevServer) {
      server.middlewares.use('/docs', async (req, res, next) => {
        try {
          const name = (req.url ?? '/').split('?')[0].replace(/^\//, '') || 'index.html'
          const font = DOCS_FONTS.find((f) => f.to === name)
          if (font) {
            res.setHeader('Content-Type', 'font/woff2')
            return res.end(readFileSync(font.from))
          }
          const mod = (await server.ssrLoadModule('/src/docs/site.ts')) as { buildDocs: (v: string) => DocFile[] }
          const file = mod.buildDocs(pkg.version).find((f) => f.path === name)
          if (!file) return next()
          res.setHeader('Content-Type', name.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8')
          res.end(file.html)
        } catch (err) {
          next(err)
        }
      })
    },
    async closeBundle() {
      if (process.env.LDGRAPH_DOCS_INNER || this.environment?.name === 'ssr') return
      const { build } = await import('vite')
      const tmp = resolve('node_modules/.tmp/docs-build')
      process.env.LDGRAPH_DOCS_INNER = '1'
      try {
        await build({ configFile: false, logLevel: 'warn', publicDir: false, build: { ssr: 'src/docs/site.ts', outDir: tmp, emptyOutDir: true } })
      } finally {
        delete process.env.LDGRAPH_DOCS_INNER
      }
      const entry = readdirSync(tmp).find((f) => /^site\.m?js$/.test(f))
      if (!entry) throw new Error('Docs build produced no site.js')
      const mod = (await import(pathToFileURL(join(tmp, entry)).href)) as { buildDocs: (v: string) => DocFile[] }
      const dir = join(outDir, 'docs')
      mkdirSync(join(dir, 'fonts'), { recursive: true })
      for (const f of mod.buildDocs(pkg.version)) writeFileSync(join(dir, f.path), f.html)
      for (const f of DOCS_FONTS) copyFileSync(f.from, join(dir, f.to))
    },
  }
}

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    docsSite(),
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
        // The site root is the landing page and the app lives at /app/. The id stays the
        // site root so copies installed before the move remain the same app and update in place.
        start_url: base + APP_PATH,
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
            action: base + APP_PATH,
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
        // Offline, any address under /app/ opens the app. The landing page and the
        // documentation are precached pages of their own, never the app.
        navigateFallback: base + APP_PATH + 'index.html',
        navigateFallbackAllowlist: [new RegExp('^' + base + APP_PATH)],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,ttf,pzfx,ldgraph,txt}'],
        // Parts of the PDF library that graph export never loads.
        // Carlito ships unsubset (its license reserves the name), so it is fetched only when a PDF needs it.
        globIgnores: ['**/html2canvas-*.js', '**/purify.es-*.js', '**/index.es-*.js', '**/fonts/carlito/**'],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      // Two pages: the landing page at the site root and the app at /app/.
      input: { landing: resolve('index.html'), app: resolve('app/index.html') },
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
