#!/usr/bin/env node
// Probe Viewer server: lists the runs and serves the page. Usage: npm run probe-viewer [-- --port 5360] [-- --sample]
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { RUNS_DIR } from '../harness/runRecord.mjs';
import { listRuns, readRun } from './runStore.mjs';
import { writeSampleRun } from './sampleRun.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
};
const port = Number(arg('--port', process.env.PORT ?? 5360));
if (!Number.isInteger(port) || port <= 0) throw new Error(`probe-viewer: --port needs a port number, got ${arg('--port', process.env.PORT)}`);
const root = arg('--runs', RUNS_DIR);

if (process.argv.includes('--sample')) console.log(`probe-viewer: wrote sample run ${writeSampleRun({ root }).id}`);

const STATIC = {
  '/page.mjs': ['page.mjs', 'text/javascript'],
  '/runLoader.mjs': ['runLoader.mjs', 'text/javascript'],
  '/viewer.css': ['viewer.css', 'text/css'],
};
const file = (name) => readFileSync(fileURLToPath(new URL(name, import.meta.url)));

const send = (res, status, type, body) => {
  res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' });
  res.end(body);
};

createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');
    if (pathname === '/api/runs') return send(res, 200, 'application/json', JSON.stringify(listRuns(root)));
    if (pathname.startsWith('/api/run/')) {
      const run = await readRun(root, decodeURIComponent(pathname.slice('/api/run/'.length)));
      return run ? send(res, 200, 'application/json', JSON.stringify(run)) : send(res, 404, 'text/plain', 'No such run');
    }
    if (STATIC[pathname]) return send(res, 200, STATIC[pathname][1], file(STATIC[pathname][0]));
    if (pathname === '/' || pathname.startsWith('/run/')) return send(res, 200, 'text/html', file('index.html'));
    return send(res, 404, 'text/plain', 'Not found');
  } catch (error) {
    console.error(error);
    return send(res, 500, 'text/plain', error instanceof Error ? error.message : String(error));
  }
}).listen(port, '127.0.0.1', () => console.log(`probe-viewer: http://localhost:${port}/`));
