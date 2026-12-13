#!/usr/bin/env node
// Probe Viewer server: lists the runs and serves the page.
// Usage: npm run probe-viewer [-- --port 5360] [-- --sample]
//        npm run probe-viewer -- --star <run id> <case> "<reason>" [--arm <arm>]
//        npm run probe-viewer -- --export <run id> [--out <file>]
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { RUNS_DIR } from '../harness/runRecord.mjs';
import { exportRun } from './exportRun.mjs';
import { fillTokens, listRuns, runFiles, starCase } from './runStore.mjs';
import { writeSampleRun } from './sampleRun.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : fallback;
};
const port = Number(arg('--port', process.env.PORT ?? 5360));
if (!Number.isInteger(port) || port <= 0) throw new Error(`probe-viewer: --port needs a port number, got ${arg('--port', process.env.PORT)}`);
const root = arg('--runs', RUNS_DIR);

if (process.argv.includes('--sample')) console.log(`probe-viewer: wrote sample run ${writeSampleRun({ root }).id}`);

/** The `count` values right after a flag; null when one is missing or is itself a flag. */
const values = (flag, count) => {
  const list = process.argv.slice(process.argv.indexOf(flag) + 1, process.argv.indexOf(flag) + 1 + count);
  return list.length === count && list.every((v) => !v.startsWith('--')) ? list : null;
};
/** Runs one command-line action, prints its line, and exits; an error prints one line and exits 1. */
async function command(action) {
  try {
    console.log(`probe-viewer: ${await action()}`);
    process.exit(0);
  } catch (error) {
    console.error(`probe-viewer: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}

if (process.argv.includes('--star'))
  await command(() => {
    const given = values('--star', 3);
    if (!given) throw new Error('--star needs <run id> <case> "<reason>"');
    const [id, caseId, note] = given;
    const arm = process.argv.includes('--arm') ? values('--arm', 1)?.[0] : undefined;
    if (process.argv.includes('--arm') && !arm) throw new Error('--arm needs an arm id');
    const stars = starCase(root, id, { case: caseId, ...(arm === undefined ? {} : { arm }), note });
    return `starred ${caseId}${arm ? ` arm ${arm}` : ''} in ${id} (${stars.length} stars)`;
  });
if (process.argv.includes('--export'))
  await command(async () => {
    const id = values('--export', 1)?.[0];
    if (!id) throw new Error('--export needs <run id>');
    const out = process.argv.includes('--out') ? values('--out', 1)?.[0] : undefined;
    if (process.argv.includes('--out') && !out) throw new Error('--out needs a file path');
    return `exported ${id} to ${await exportRun(root, id, { out })}`;
  });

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
      const run = runFiles(root, decodeURIComponent(pathname.slice('/api/run/'.length)));
      return run ? send(res, 200, 'application/json', JSON.stringify(run)) : send(res, 404, 'text/plain', 'No such run');
    }
    if (pathname.startsWith('/api/tokens/')) {
      const tokens = await fillTokens(root, decodeURIComponent(pathname.slice('/api/tokens/'.length)));
      return tokens ? send(res, 200, 'application/json', JSON.stringify(tokens)) : send(res, 404, 'text/plain', 'No such run');
    }
    if (STATIC[pathname]) return send(res, 200, STATIC[pathname][1], file(STATIC[pathname][0]));
    if (pathname === '/' || pathname.startsWith('/run/')) return send(res, 200, 'text/html', file('index.html'));
    return send(res, 404, 'text/plain', 'Not found');
  } catch (error) {
    console.error(error);
    return send(res, 500, 'text/plain', error instanceof Error ? error.message : String(error));
  }
}).listen(port, '127.0.0.1', () => console.log(`probe-viewer: http://localhost:${port}/`));
