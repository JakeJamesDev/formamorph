import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { _electron as electron, expect, test, type Page } from '@playwright/test';

/**
 * The Worker spike's standalone check page (Script Landing Freeze, ticket 09), on the web build's origin shape and inside
 * Electron over `app://local`. The page runs both QuickJS engines in a module Worker and writes PASS or FAIL per check
 * into `window.__spikeResults`. The Android APK runs the same page by hand (see the ticket).
 *
 *   node scripts/workerSpike/build.mjs
 *   node scripts/workerSpike/build.mjs dist     (Electron serves dist; the build is the page only)
 *   $env:E2E_PERF = '1'; npx playwright test e2e/perf/worker-spike-page.spec.ts --project=desktop
 *
 * Off unless `E2E_PERF` is set.
 */

const WEB_DIR = resolve('.scratch/worker-spike');
const MIME: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css' };

interface Results { failures: string[]; results: Record<string, unknown> }

async function results(page: Page): Promise<Results> {
  await page.waitForFunction(() => '__spikeResults' in window, undefined, { timeout: 60_000 });
  return page.evaluate(() => (window as unknown as { __spikeResults: Results }).__spikeResults);
}

function watchLogs(page: Page) {
  const lines: string[] = [];
  page.on('console', (message) => lines.push(`page: ${message.text()}`));
  page.on('worker', (worker) => worker.on('console', (message) => lines.push(`worker: ${message.text()}`)));
  return lines;
}

test.describe('Worker spike check page', () => {
  // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructuring first argument.
  test.beforeEach(({}, testInfo) => {
    test.skip(!process.env.E2E_PERF, 'A measurement, not a check: set E2E_PERF=1');
    test.skip(testInfo.project.name !== 'desktop', 'One viewport is enough');
  });

  test('web: both engines in a module Worker, channel by request id, Worker console reaches the log', async ({ page }) => {
    test.skip(!existsSync(join(WEB_DIR, 'index.html')), 'Run node scripts/workerSpike/build.mjs first');
    const server: Server = createServer((request, response) => {
      const path = join(WEB_DIR, request.url === '/' ? 'index.html' : decodeURIComponent((request.url ?? '').split('?')[0]));
      if (!existsSync(path)) { response.writeHead(404).end(); return; }
      response.writeHead(200, { 'content-type': MIME[extname(path)] ?? 'application/octet-stream' }).end(readFileSync(path));
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    try {
      const lines = watchLogs(page);
      await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
      const { failures, results: found } = await results(page);
      console.log(`\nweb page results: ${JSON.stringify(found, null, 1)}\nlog lines: ${lines.filter((line) => /spike/.test(line)).join(' | ')}`);
      expect(failures).toEqual([]);
      expect(lines.some((line) => line.startsWith('worker: [spike worker] page check'))).toBe(true);
    } finally {
      server.close();
    }
  });

  test('Electron: the same page over app://local', async () => {
    test.setTimeout(180_000);
    test.skip(!existsSync(resolve('dist/index.html')), 'Run node scripts/workerSpike/build.mjs dist first');
    const profile = mkdtempSync(join(tmpdir(), 'fm-ws-'));
    const app = await electron.launch({ args: ['.', `--user-data-dir=${profile}`], env: { ...process.env, VITE_DEV_SERVER_URL: '' } as Record<string, string> });
    try {
      const page = await app.firstWindow();
      const lines = watchLogs(page);
      // The window may have loaded the page already; a reload makes the console listeners see every line.
      await page.reload();
      const { failures, results: found } = await results(page);
      console.log(`\nElectron page results (${page.url()}): ${JSON.stringify(found, null, 1)}\nlog lines: ${lines.filter((line) => /spike/.test(line)).join(' | ')}`);
      expect(page.url().startsWith('app://local')).toBe(true);
      expect(failures).toEqual([]);
      expect(lines.some((line) => line.startsWith('worker: [spike worker] page check'))).toBe(true);
    } finally {
      await app.close();
    }
  });
});
