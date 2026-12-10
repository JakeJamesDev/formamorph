// Bakes one run into a single self-contained HTML file: the page, its loader, its styles and the packed run data.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packRun } from './runLoader.mjs';
import { readRun, runFolder } from './runStore.mjs';

const source = (name) => readFileSync(fileURLToPath(new URL(name, import.meta.url)), 'utf8');
const LOADER_IMPORT = /^import \{[^}]*\} from '\.\/runLoader\.mjs';\n/m;

/** One inline module script: the loader without its `export` keywords, then the page without its loader import. */
function inlineScript() {
  const page = source('page.mjs');
  if (!LOADER_IMPORT.test(page)) throw new Error('exportRun: page.mjs no longer imports the loader in one line');
  const loader = source('runLoader.mjs').replace(/^export /gm, '');
  return `${loader}\n${page.replace(LOADER_IMPORT, '')}`.replace(/<\/script/gi, '<\\/script');
}

/** JSON that is safe inside a script element. */
const scriptJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

/** The export's HTML for run data as `readRun` returns it. */
export function exportHtml(data) {
  const title = `${data.id} · Probe Viewer`.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="dark" />
<title>${title}</title>
<style>
${source('viewer.css')}
</style>
</head>
<body>
<div id="app"><p class="empty">Loading…</p></div>
<script>window.PROBE_EXPORT = ${scriptJson(packRun(data))};</script>
<script type="module">
${inlineScript()}
</script>
</body>
</html>
`;
}

/** Writes one run as a self-contained HTML file, `<run folder>/export.html` unless `out` names another, and returns its path. */
export async function exportRun(root, id, { out, ...readOptions } = {}) {
  const dir = runFolder(root, id);
  const data = dir && (await readRun(root, id, readOptions));
  if (!dir || !data) throw new Error(`No run ${id}`);
  const file = path.resolve(out ?? path.join(dir, 'export.html'));
  writeFileSync(file, exportHtml(data));
  return file;
}
