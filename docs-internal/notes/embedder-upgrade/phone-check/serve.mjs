// Builds the phone check and serves it with the model files to the local network.
// Usage, from the repo root: node docs-internal/notes/embedder-upgrade/phone-check/serve.mjs [--port 5270] [--without <model id>]
// --without hides one model's files, to prove that a model that does not load shows as a fail.
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { MODELS } from './models.js';

const here = import.meta.dirname;
const root = path.resolve(here, '../../../..');
const out = path.join(root, '.scratch/phone-check');
const site = path.join(out, 'site');
const modelRoot = path.join(root, 'node_modules/@huggingface/transformers/.cache');
const MODEL_IDS = MODELS.map((model) => model.id);

const option = (name) => {
  const at = process.argv.indexOf(name);
  return at < 0 ? undefined : process.argv[at + 1];
};
const port = Number(option('--port') ?? 5270);
const hidden = option('--without');

for (const id of MODEL_IDS) {
  if (!existsSync(path.join(modelRoot, id, 'onnx/model_quantized.onnx'))) {
    throw new Error(`${id} is not in the Transformers.js cache. Load it once in Node with dtype q8, then start again.`);
  }
}

await build({
  configFile: false,
  root: here,
  logLevel: 'warn',
  // The app's own ONNX runtime, which its package exports do not expose (see vite.config.js).
  resolve: { alias: { 'onnxruntime-web-dist': path.dirname(createRequire(import.meta.url).resolve('onnxruntime-web')) } },
  worker: { format: 'es' },
  build: { outDir: site, emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 4000 },
});

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm' };

/** The file a URL names, or null when it is outside the built site and the two models. */
function fileFor(pathname) {
  const model = MODEL_IDS.find((id) => pathname.startsWith(`/models/${id}/`));
  if (model === hidden && model) return null;
  const base = model ? path.join(modelRoot, model) : site;
  const rest = model ? pathname.slice(`/models/${model}/`.length) : pathname === '/' ? 'index.html' : pathname.slice(1);
  const file = path.resolve(base, rest);
  return file.startsWith(base + path.sep) && existsSync(file) && statSync(file).isFile() ? file : null;
}

async function saveResult(request, response) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 200_000) return response.writeHead(413).end();
  }
  const { text, summaries, runs } = JSON.parse(body);
  mkdirSync(path.join(out, 'results'), { recursive: true });
  const file = path.join(out, 'results', `${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(file, JSON.stringify({ text, summaries, runs }));
  console.log(`\nResult saved to ${file}\n${text}`);
  response.writeHead(204).end();
}

http.createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, 'http://local').pathname);
  if (request.method === 'POST' && pathname === '/result') {
    saveResult(request, response).catch(() => response.writeHead(400).end());
    return;
  }
  const file = fileFor(pathname);
  if (!file) return response.writeHead(404).end();
  response.writeHead(200, {
    'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
    'content-length': statSync(file).size,
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
}).listen(port, '0.0.0.0', () => {
  const addresses = Object.values(networkInterfaces()).flat().filter((entry) => entry.family === 'IPv4' && !entry.internal);
  console.log(['localhost', ...addresses.map((entry) => entry.address)].map((host) => `http://${host}:${port}/`).join('\n'));
});
