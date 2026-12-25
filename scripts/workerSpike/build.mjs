// Builds the Worker spike's check page. `node scripts/workerSpike/build.mjs [outDir]`.
// The default out dir is `.scratch/worker-spike`; pass `dist` to have Electron serve it over app://local.

import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { build } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = resolve(process.argv[2] ?? '.scratch/worker-spike');
await build({
  configFile: false,
  root,
  base: './',
  logLevel: 'warn',
  worker: { format: 'es' },
  build: { outDir, emptyOutDir: true, target: 'es2022', minify: false },
});
console.log(`Built the Worker spike page into ${outDir}`);
