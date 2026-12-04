/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config'
import { searchForWorkspaceRoot } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { readFileSync, realpathSync } from 'fs'
import { createRequire } from 'module'
import { releasedMinorChangelog } from './src/lib/docs/changelogSlice.ts'
import { recentChanges } from './scripts/recentChangesSlice.mjs'
import { shipBundledWorlds } from './scripts/shipBundledWorlds.mjs'
import { stripSeededWorlds } from './scripts/stripSeededWorlds.mjs'
import { bundledWorldHashes } from './scripts/bundledWorldHashes.mjs'
import { shipNotices } from './scripts/shipNotices.mjs'
import { bundledAvatarCheck } from './scripts/bundledAvatarCheck.mjs'
import { bundledWorldImportCheck } from './scripts/bundledWorldImportCheck.mjs'
import { espeakCheck } from './scripts/espeakCheck.mjs'
import { corefDevManifest } from './scripts/corefDevManifest.mjs'
import { remoteOrtRuntime } from './scripts/remoteOrtRuntime.mjs'
import { stashSourceMaps } from './scripts/stashSourceMaps.mjs'

const pkg = JSON.parse(readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf-8'))
// The ONNX runtime's dist folder, which its package exports do not expose (src/lib/embeddingWorker.ts).
const ortDist = path.dirname(createRequire(import.meta.url).resolve('onnxruntime-web'))
// Test builds: FORMAMORPH_ORT=native swaps the runtime's JSEP WebGPU build for its native one, entry and files.
const nativeOrtAliases = process.env.FORMAMORPH_ORT === 'native'
  ? [
      { find: /^onnxruntime-web-dist\/ort-wasm-simd-threaded\.jsep\.(mjs|wasm)\?url$/, replacement: `${ortDist.replace(/\\/g, '/')}/ort-wasm-simd-threaded.asyncify.$1?url` },
      { find: /^onnxruntime-web$/, replacement: path.join(ortDist, 'ort.webgpu.bundle.min.mjs') },
    ]
  : []
const syncAppOrigin = process.env.E2E_SYNC_APP_ORIGIN
// Worktrees link node_modules to the main checkout, so each checkout and port gets its own dep cache.
const portArg = process.argv.findIndex((arg) => arg === '--port' || arg.startsWith('--port='))
const cachePort = portArg < 0 ? '5173' : process.argv[portArg].split('=')[1] ?? process.argv[portArg + 1]
const devCacheDir = path.resolve(import.meta.dirname, 'node_modules/.vite', `${path.basename(import.meta.dirname)}-${cachePort}`)
// A worktree's linked node_modules resolves outside its root, where Vite refuses files such as the QuickJS wasm.
const servedRoots = [searchForWorkspaceRoot(process.cwd()), realpathSync(path.resolve(import.meta.dirname, 'node_modules'))]

const directSyncAppModules = {
  name: 'direct-sync-app-modules',
  enforce: 'post',
  transformIndexHtml(html) {
    if (!syncAppOrigin) return html
    return html.replace(/src="(\/play\/(?:@vite\/client|src\/main\.tsx))"/g, `src="${syncAppOrigin}$1"`)
  },
}

// The fs module cache keys a file by its own source, so a cached glob misses added and removed files.
// Vitest skips only the literal `import.meta.glob(`, which a type argument (`glob<string>(`) slips past.
const uncacheGlobImporters = {
  name: 'uncache-glob-importers',
  configureVitest({ defineCacheKeyGenerator }) {
    defineCacheKeyGenerator(({ sourceCode }) => (/import\.meta\.glob\b/.test(sourceCode) ? false : undefined))
  },
}

// VITE_FM_HOLD_UPDATES=1: queue every HMR update and full reload per page until that page sends
// fm:apply-held (the banner in src/lib/dev/heldUpdatesBanner.ts).
const holdUpdates = {
  name: 'hold-updates',
  apply: 'serve',
  configureServer(server) {
    if (!process.env.VITE_FM_HOLD_UPDATES) return
    const send = server.ws.send.bind(server.ws)
    /** @type {WeakMap<object, { updates: Map<string, object>, reload: boolean }>} */
    const queues = new WeakMap()
    const queueOf = (client) => {
      if (!queues.has(client)) queues.set(client, { updates: new Map(), reload: false })
      return queues.get(client)
    }
    const announce = (client) => {
      const q = queueOf(client)
      const files = [...new Set([...q.updates.values()].map((u) => u.path))]
      client.send({ type: 'custom', event: 'fm:held', data: { files, reload: q.reload } })
    }
    server.ws.send = (payload, ...rest) => {
      const held = typeof payload === 'object' && (payload.type === 'update' || payload.type === 'full-reload')
      // A dep re-optimization (path '*', no triggering file) deletes the chunks the page holds, so it always reloads.
      const depsRebuilt = held && payload.type === 'full-reload' && payload.path === '*' && !payload.triggeredBy
      if (!held || depsRebuilt) return send(payload, ...rest)
      server.config.logger.info(`${payload.type} held`, { timestamp: true })
      for (const client of server.ws.clients) {
        const q = queueOf(client)
        if (payload.type === 'full-reload') q.reload = true
        else for (const u of payload.updates) q.updates.set(`${u.type}:${u.path}:${u.acceptedPath}`, u)
        announce(client)
      }
    }
    server.ws.on('fm:apply-held', (_data, client) => {
      const q = queueOf(client)
      if (!q.reload && q.updates.size > 0) client.send({ type: 'update', updates: [...q.updates.values()] })
      queues.delete(client)
      announce(client)
    })
  },
}

// `docs/<Page>.md?docs-index`: the page as a string for the Docs Index, with the changelog cut to its
// newest released minor series (src/lib/docs/bundledDocsIndex.ts).
const docsIndexMarkdown = {
  name: 'docs-index-markdown',
  enforce: 'pre',
  load(id) {
    const [file, query] = id.split('?')
    if (query === undefined || !new URLSearchParams(query).has('docs-index')) return null
    this.addWatchFile(file)
    const markdown = readFileSync(file, 'utf-8')
    const text = path.basename(file) === 'Changelog.md' ? releasedMinorChangelog(markdown) : markdown
    return `export default ${JSON.stringify(text)}`
  },
}

// `virtual:whats-new-summary`: the installed version's Release Summary text, or null when the build has none.
// Only that one file ships (src/components/whatsNew/WhatsNewHost.tsx).
const WHATS_NEW_ID = 'virtual:whats-new-summary'
const whatsNewSummary = {
  name: 'whats-new-summary',
  resolveId(id) {
    return id === WHATS_NEW_ID ? `\0${WHATS_NEW_ID}` : null
  },
  load(id) {
    if (id !== `\0${WHATS_NEW_ID}`) return null
    const file = path.resolve(import.meta.dirname, 'docs/whats-new', `${pkg.version}.md`)
    this.addWatchFile(file)
    let text = null
    try { text = readFileSync(file, 'utf-8') } catch { /* no summary for this version */ }
    return `export default ${JSON.stringify(text)}`
  },
}

// `virtual:whats-new-recent`: the Recent Changes tab's markdown, cut from the changelog for the installed
// version and the two releases before it (scripts/recentChangesSlice.mjs).
const RECENT_ID = 'virtual:whats-new-recent'
const whatsNewRecent = {
  name: 'whats-new-recent',
  resolveId(id) {
    return id === RECENT_ID ? `\0${RECENT_ID}` : null
  },
  load(id) {
    if (id !== `\0${RECENT_ID}`) return null
    const file = path.resolve(import.meta.dirname, 'docs/Changelog.md')
    this.addWatchFile(file)
    return `export default ${JSON.stringify(recentChanges(readFileSync(file, 'utf-8'), pkg.version))}`
  },
}

// Pure CommonJS files that main and the renderer both load. Dev serves a .cjs raw, so wrap each as an ES
// module with the names from its `module.exports = { ... }` statement.
const SHARED_CJS = ['/electron/cacheTypes.cjs', '/electron/engineDevice.cjs']
const sharedCjs = {
  name: 'shared-cjs',
  apply: 'serve',
  enforce: 'pre',
  transform(code, id) {
    const file = SHARED_CJS.find((f) => id.split('?')[0].endsWith(f))
    if (!file) return null
    const names = /module\.exports\s*=\s*\{([^}]*)\}/.exec(code)?.[1].split(',').map((n) => n.trim()).filter(Boolean) ?? []
    if (names.length === 0) this.error(`${file} must end in \`module.exports = { a, b }\``)
    const exports = names.map((n) => `export const ${n} = shared.${n};`).join('\n')
    return { moduleType: 'js', code: `const shared = (() => {\nconst module = { exports: {} };\n${code}\nreturn module.exports;\n})();\nexport default shared;\n${exports}\n` }
  },
}

const shippedWorlds = shipBundledWorlds(import.meta.dirname)
const notices = shipNotices(import.meta.dirname)

export default defineConfig({
  plugins: [react(), directSyncAppModules, holdUpdates, uncacheGlobImporters, docsIndexMarkdown, whatsNewSummary, whatsNewRecent, sharedCjs, shippedWorlds, stripSeededWorlds(), bundledWorldHashes(shippedWorlds.api.shippedText), notices, stashSourceMaps(), bundledAvatarCheck(), bundledWorldImportCheck(), espeakCheck(), corefDevManifest(import.meta.dirname), remoteOrtRuntime(ortDist, process.env.FORMAMORPH_BUILD === 'web')],
  cacheDir: process.env.E2E_SYNC_APP ? path.resolve(import.meta.dirname, 'node_modules/.vite-sync-app') : devCacheDir,
  base: './',
  // Maps for reading crash stacks; stashSourceMaps moves them out of the shipped output.
  build: { sourcemap: 'hidden' },
  // Expose the package.json version to the app (single source of truth for the app/world/save stamp).
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    // Build-type class, set per target by the release workflow (FORMAMORPH_BUILD): 'portable' | 'installed'
    // | 'web' | 'android'. Empty (a local build) is treated as 'dev'. Mostly a label — the desktop userData
    // redirect keys off the runtime PORTABLE_EXECUTABLE_DIR/APPIMAGE vars, not this — but 'android' also
    // decides the platform the client header reports, because the desktop bridge is absent in the WebView.
    __BUILD_TARGET__: JSON.stringify(process.env.FORMAMORPH_BUILD ?? ''),
    // Which Avatar files the build holds: 'nsfw' from the release steps that copy them in, 'none' for no file, unset for the tracked default alone.
    __AVATAR_SET__: JSON.stringify(process.env.FORMAMORPH_AVATARS ?? ''),
  },
  resolve: {
    // Modal menus and dialogs must share the body pointer-lock registry.
    dedupe: ['@radix-ui/react-dismissable-layer'],
    alias: [
      ...nativeOrtAliases,
      { find: '@', replacement: path.resolve(import.meta.dirname, './src') },
      { find: 'onnxruntime-web-dist', replacement: ortDist },
    ],
  },
  optimizeDeps: {
    // The scanner can't follow `new Worker(new URL(...))`; scanning workers keeps their deps out of mid-session rebuilds.
    entries: ['index.html', 'src/lib/*Worker.ts'],
    // Listed too because `entries` isn't in the cache hash; this makes existing caches rebuild once.
    include: ['@huggingface/transformers'],
    // Dev-mode pre-bundling rewrites these into .vite/deps, breaking their import.meta.url-relative
    // .wasm lookup (the QuickJS engine file). Serving them unbundled keeps the wasm path resolvable.
    // Pre-bundling also breaks the ONNX runtime's `?url` imports.
    exclude: [
      'quickjs-emscripten', '@jitl/quickjs-wasmfile-release-sync', '@jitl/quickjs-wasmfile-release-asyncify',
      'wasm-webp', 'onnxruntime-web-dist',
    ],
  },
  worker: {
    plugins: () => [notices.api.workerPlugin(), remoteOrtRuntime(ortDist, process.env.FORMAMORPH_BUILD === 'web')],
    // The image-encode worker lazily `import()`s wasm-webp; under the default iife worker format that dynamic
    // import would force code-splitting (unsupported for iife). Inlining folds it into the single worker chunk.
    // No-op for the other workers (they have no dynamic imports).
    rolldownOptions: { output: { codeSplitting: false } },
  },
  server: {
    fs: { allow: servedRoots },
    // When the baseline harness spawns the dev server (BASELINE_NO_WATCH=1) it disables watching and HMR
    // entirely: the harness reads source once at page load and never needs live reload, so a developer editing
    // ANY file (src included) while a long scripted run is in flight can't restart the page under it. A normal
    // `npm run dev` leaves both on and keeps the ignore list below.
    ...(process.env.BASELINE_NO_WATCH
      ? { hmr: false, watch: null }
      : {
          watch: {
            // Paths the app never imports. Watching them costs a full page reload every time a background tool
            // rewrites one — `graphify watch` regenerates graphify-out/graph.html on any source change, and the
            // baseline harness writes dumps, profiles and docs of its own. A reload mid-run kills the scripted
            // turn it was driving ("Execution context was destroyed" / "__baseline is undefined").
            // Worktrees and build output too: a ticket's `npm run build` holds files in its dist/, and a watch
            // on a held file throws EBUSY, which kills the main checkout's dev server. The worktree ignore is
            // anchored to this config's own folder: a `**/` form also matches a worktree server's own sources.
            ignored: [
              '**/graphify-out/**',
              '**/testing/**',
              '**/graph.json',
              '**/GRAPH_REPORT.md',
              path.resolve(import.meta.dirname, '.claude/worktrees/**').replace(/\\/g, '/'),
              '**/.scratch/**',
              '**/.stryker-tmp/**',
              '**/dist/**',
              '**/sourcemaps/**',
            ],
          },
        }),
  },
  test: {
    // e2e/ belongs to Playwright; .scratch/ contains untracked working copies and experiments; marketing/ packages run their own checks.
    exclude: ['**/node_modules/**', '**/dist/**', 'e2e/**', '.scratch/**', '.stryker-tmp/**', '.claude/worktrees/**', 'marketing/**'],
    setupFiles: ['./src/test/setup.ts'],
    // A change to one of these makes `--changed` and `related` run the full suite. They replace vitest's `**/`
    // defaults, which can't match inside a ticket worktree: picomatch's `**` skips the `.claude` folder.
    forceRerunTriggers: [
      'package.json',
      'package-lock.json',
      'vite.config.js',
      'src/lib/docs/changelogSlice.ts',
      'scripts/recentChangesSlice.mjs',
      'scripts/bundledAvatarCheck.mjs',
      'scripts/bundledWorldImportCheck.mjs',
      'scripts/espeakCheck.mjs',
      'scripts/corefDevManifest.mjs',
      'scripts/remoteOrtRuntime.mjs',
      'scripts/stashSourceMaps.mjs',
      'scripts/shipBundledWorlds.mjs',
      'scripts/stripSeededWorlds.mjs',
      'scripts/shipNotices.mjs',
      'scripts/noticesList.mjs',
      'src/lib/noticesFormat.ts',
      'scripts/bundledWorldHashes.mjs',
      'src/lib/contentHash.ts',
      'scripts/stripWorldImages.mjs',
      'tsconfig*.json',
      '.env*',
    ].map((file) => path.resolve(import.meta.dirname, file).replace(/\\/g, '/')),
    css: false,
    // Vitest clears this folder when the lockfile hash differs, and its keys include the root, so checkouts can't share it.
    fsModuleCachePath: path.resolve(import.meta.dirname, 'node_modules/.vite', `${path.basename(import.meta.dirname)}-vitest`),
    // One fork per hardware thread halves each test's speed for the same throughput: on 32 threads the
    // 5-second tests ran 4.6 s idle and timed out under a peer's load. Half the threads keeps the wall
    // time and gives every fork a thread of its own.
    maxWorkers: '50%',
    // Timeouts catch hangs, not slowness: load stretches a test, and the slow-test report flags it.
    // A fake-timer test's `waitFor` never expires on its own, so this is also how long its miss takes.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    expect: { poll: { timeout: 10_000 } },
    slowTestThreshold: 2000,
    reporters: ['default', './scripts/slowTestReporter.mjs'],
    // A new jsdom per file is a large share of the suite's CPU, so plain .ts tests run in node. A .ts test
    // that needs the DOM opts in with `// @vitest-environment jsdom`.
    projects: [
      { extends: true, test: { name: 'dom', include: ['**/*.test.{tsx,mjs}'], environment: 'jsdom' } },
      { extends: true, test: { name: 'node', include: ['**/*.test.ts'], environment: 'node' } },
    ],
  },
})
