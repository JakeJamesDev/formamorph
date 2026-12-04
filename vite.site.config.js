/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from 'tailwindcss'
import autoprefixer from 'autoprefixer'
import path from 'path'
import { readFileSync } from 'fs'
import { shipNotices } from './scripts/shipNotices.mjs'
import { ENGLISH, renderLandingPage } from './landing/generate.mjs'
import { sharedCjs } from './scripts/sharedCjs.mjs'

const pkg = JSON.parse(readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf-8'))
const appProxy = process.env.E2E_APP_PROXY_URL
const notices = shipNotices(import.meta.dirname)

const readPrivacyPage = () => readFileSync(path.resolve(import.meta.dirname, 'hosting/privacy/index.html'), 'utf-8')

const landingPreview = {
  name: 'landing-preview',
  configureServer(server) {
    server.middlewares.use((request, _response, next) => {
      if (request.url === '/site-app/header.js') request.url = '/header.tsx'
      next()
    })
    server.middlewares.use(async (request, response, next) => {
      const pathname = request.url?.split('?')[0]
      // `/landing/` is the English page, `/landing/<tag>/` another language's.
      const landing = /^\/landing\/(?:([^/]+)\/)?$/.exec(pathname ?? '')
      const page = landing && landing[1] !== ENGLISH ? () => renderLandingPage(landing[1] ?? ENGLISH)
        : pathname === '/privacy' || pathname === '/privacy/' ? readPrivacyPage : null
      if (!page) return next()
      try {
        // Built on each request, so a template or catalog edit shows on the next reload.
        const html = page()
        if (html === undefined) return next()
        response.setHeader('Content-Type', 'text/html; charset=utf-8')
        response.end(await server.transformIndexHtml(request.url, html))
      } catch (error) { next(error) }
    })
  },
}

/**
 * The formamorph.ai account pages: a second entry, separate from the game bundle.
 *
 * It reuses `src/` through the same `@` alias — AuthService, the shadcn primitives, the shared types —
 * but never imports a game view, so a visitor opening /login downloads a login page rather than the app.
 * The deploy lays its output over the tracked hosting directory at /site-app/, and `hosting/_redirects`
 * rewrites the account routes onto its index.html.
 */
export default defineConfig(({ command }) => ({
  plugins: [react(), landingPreview, notices, sharedCjs],
  root: 'site',
  cacheDir: path.resolve(import.meta.dirname, 'node_modules/.vite-site'),
  // The shared API endpoints live beside both Vite configs, not under the site entry's root.
  envDir: path.resolve(import.meta.dirname),
  // Absolute for the build, because a nested route such as /u/<username> is served the same index.html
  // and a relative asset URL would resolve one level too deep. The dev server keeps '/' so the routes
  // are reachable at the paths they ship at.
  base: command === 'build' ? '/site-app/' : '/',
  // The tracked hosting directory holds the site's public files. The deploy lays it over the build, so
  // the build must copy none of it — but the dev server serves it, so /site/icon.png resolves locally
  // exactly as it does live. The landing page itself is generated at /landing/ by the plugin above.
  publicDir: command === 'build' ? false : path.resolve(import.meta.dirname, 'hosting'),
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TARGET__: JSON.stringify(process.env.FORMAMORPH_BUILD ?? ''),
    __AVATAR_SET__: JSON.stringify(process.env.FORMAMORPH_AVATARS ?? ''),
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  // Its own Tailwind config, scanned over the site entry rather than all of `src/`. The root
  // postcss.config.js would otherwise put every class the game uses into a login page's stylesheet.
  css: {
    postcss: {
      plugins: [
        tailwindcss({ config: path.resolve(import.meta.dirname, 'tailwind.site.config.js') }),
        autoprefixer(),
      ],
    },
  },
  server: {
    // Same seam as the game config: the e2e runner sets BASELINE_NO_WATCH so a save elsewhere in the tree
    // cannot reload the page under a running spec.
    ...(process.env.BASELINE_NO_WATCH ? { hmr: false, watch: null } : {}),
    ...(appProxy ? { proxy: { '/play': { target: appProxy, changeOrigin: true, ws: true } } } : {}),
  },
  build: {
    outDir: path.resolve(import.meta.dirname, 'site-dist'),
    emptyOutDir: true,
    rolldownOptions: {
      input: { main: path.resolve(import.meta.dirname, 'site/index.html'), header: path.resolve(import.meta.dirname, 'site/header.tsx') },
      output: { entryFileNames: chunk => chunk.name === 'header' ? 'header.js' : 'assets/[name]-[hash].js' },
    },
  },
  // The lazy community route reaches the shared image worker. A code-split site build must emit that
  // worker as an ES module; Vite's IIFE default cannot coexist with the route chunk.
  worker: {
    format: 'es',
    plugins: () => [notices.api.workerPlugin()],
  },
}))
