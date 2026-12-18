import { expect, test, type Page } from '@playwright/test';
import { openApp } from '../app';

/**
 * The Worker spike's measurements (Script Landing Freeze, ticket 09). Per generated fixture it plays a warm turn, then
 * a turn with the capture on: each real run keeps its program and every HOST_READ answer built up front. A real module
 * Worker then replays each run, and the table states what shipping costs the main thread per run, per engine. It also
 * checks that a Worker's own console line reaches the page's log and that a sync run finishes while an Asyncify run
 * waits on a prompt. It gates nothing but those two checks and the Worker's results equalling the main thread's.
 *
 *   $env:E2E_PERF = '1'; npx playwright test e2e/perf/worker-spike.spec.ts --project=desktop
 *
 * Off unless `E2E_PERF` is set, so the normal e2e run skips it.
 */

interface Row {
  engine: 'sync' | 'async';
  programBytes: number; slots: number; shippedBytes: number; readBytes: number; readSlots: number;
  buildAllMs: number; demandBuildMs: number; slotErrors: number; mainEvalMs: number; same: boolean;
  worker: {
    ok: boolean; error: string | null; mainPostMs: number; roundTripMs: number; returnMs: number; resultBytes: number;
    timings: { transitMs: number; loadMs: number; evalMs: number; waitMs: number; readMs: number };
  };
}
interface Replay { load: { syncMs: number; asyncMs: number }; rows: Row[] }
interface Channel { order: string[]; a: unknown; b: unknown; bFinishedWhileAWaited: boolean }

const K = 15;
const REPLY = Array.from({ length: K }, (_, i) => `The forest holds still for step ${i + 1}.`).join(' ');

const SETTINGS = {
  FORMAMORPH_endpointUrl: 'http://127.0.0.1:5190/v1/chat/completions',
  FORMAMORPH_thinkingMode: 'off', FORMAMORPH_choicesEnabled: false,
  FORMAMORPH_locationChangeEnabled: false, FORMAMORPH_memoryDigests: false, FORMAMORPH_aiClock: false,
};

async function mockModel(page: Page) {
  await page.route('**/api/v0/models', (route) => route.fulfill({ status: 404 }));
  await page.route('**/v1/models', (route) => route.fulfill({ json: { data: [{ id: 'e2e-model' }] } }));
  await page.route('**/chat/completions', async (route) => {
    const { messages } = route.request().postDataJSON();
    const system = messages.find((message: { role: string }) => message.role === 'system')?.content ?? '';
    const text = system.includes('stat tracker') ? 'Coin: +0' : REPLY;
    await route.fulfill({
      contentType: 'text/event-stream',
      body: `data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: null }] })}\n\ndata: [DONE]\n\n`,
    });
  });
}

type Dev = {
  setWorkerSpike(s: object): void; resetWorkerSpike(): void; workerSpikeReplay(): Promise<Replay>; workerSpikeChannel(): Promise<Channel>;
  workerSpikeLog(token: string): void;
};

const f = (n: number) => n.toFixed(1);
const kb = (n: number) => f(n / 1024);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const avg = (values: number[]) => (values.length ? sum(values) / values.length : 0);
const max = (values: number[]) => (values.length ? Math.max(...values) : 0);

function report(label: string, replay: Replay): string {
  const lines = [`${label}: ${replay.rows.length} runs; Worker engine load sync ${f(replay.load.syncMs)} ms, Asyncify ${f(replay.load.asyncMs)} ms`];
  for (const engine of ['sync', 'async'] as const) {
    const rows = replay.rows.filter((row) => row.engine === engine);
    if (!rows.length) continue;
    // The main thread's share: building every answer, then the clone inside `postMessage`.
    const gross = rows.map((row) => row.buildAllMs + row.worker.mainPostMs);
    const net = rows.map((row) => row.buildAllMs - row.demandBuildMs + row.worker.mainPostMs);
    lines.push(
      `  ${engine} (${rows.length} runs): program ${kb(avg(rows.map((r) => r.programBytes)))} KB; shipped ${kb(avg(rows.map((r) => r.shippedBytes)))} KB in ${f(avg(rows.map((r) => r.slots)))} slots`
      + ` (the run read ${kb(avg(rows.map((r) => r.readBytes)))} KB in ${f(avg(rows.map((r) => r.readSlots)))})`,
      `    main thread per run: build all ${f(avg(rows.map((r) => r.buildAllMs)))} ms (of it, the slots the run reads: ${f(avg(rows.map((r) => r.demandBuildMs)))}), post ${f(avg(rows.map((r) => r.worker.mainPostMs)))} ms`
      + ` -> gross ${f(avg(gross))} (max ${f(max(gross))}), net of today's reads ${f(avg(net))} (max ${f(max(net))})`,
      `    moved off per run: evaluation on main ${f(avg(rows.map((r) => r.mainEvalMs)))} ms (max ${f(max(rows.map((r) => r.mainEvalMs)))});`
      + ` in the Worker: evaluation ${f(avg(rows.map((r) => r.worker.timings.evalMs)))} ms, transit ${f(avg(rows.map((r) => r.worker.timings.transitMs)))} ms (clone included), result read ${f(avg(rows.map((r) => r.worker.timings.readMs)))} ms, result ${kb(avg(rows.map((r) => r.worker.resultBytes)))} KB, return ${f(avg(rows.map((r) => r.worker.returnMs)))} ms`,
      `    gross over the bar: ${rows.filter((r) => r.buildAllMs + r.worker.mainPostMs > 50).length} runs over 50 ms, ${rows.filter((r) => r.buildAllMs + r.worker.mainPostMs > r.mainEvalMs).length} runs over their moved-off evaluation`,
    );
  }
  return lines.join('\n');
}

const FIXTURES = [
  { name: 'many-runs', fixture: 'scriptLandingMany', prompts: false },
  { name: 'few-huge-Scripts (second fixture)', fixture: 'scriptLandingBig', prompts: true },
] as const;

test.describe('Worker spike', () => {
  // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructuring first argument.
  test.beforeEach(({}, testInfo) => {
    test.skip(!process.env.E2E_PERF, 'A measurement, not a check: set E2E_PERF=1');
    test.skip(testInfo.project.name !== 'desktop', 'One viewport is enough for a main-thread measure');
  });

  for (const { name, fixture, prompts } of FIXTURES) {
    test(`${name}: shipped-data cost, replay in a Worker`, async ({ page }) => {
      test.setTimeout(900_000);
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      await mockModel(page);
      await openApp(page, SETTINGS, { url: `/#dev?view=gameViewer&fixture=${fixture}` });
      await page.waitForFunction(() => '__baseline' in window && 'setWorkerSpike' in (window as unknown as { __fmDev: object }).__fmDev);
      if (prompts) {
        await page.waitForFunction(() => 'autoAnswerPrompts' in (window as unknown as { __fmDev: object }).__fmDev);
        await page.evaluate(() => (window as unknown as { __fmDev: { autoAnswerPrompts(): void } }).__fmDev.autoAnswerPrompts());
      }
      const play = (text: string) => page.evaluate((action) => (window as unknown as { __baseline: { runScript(a: string[]): Promise<void> } }).__baseline.runScript([action]), text);
      await play('I walk on.');
      await page.evaluate(() => (window as unknown as { __fmDev: Dev }).__fmDev.setWorkerSpike({ capture: true }));
      await page.evaluate(() => (window as unknown as { __fmDev: Dev }).__fmDev.resetWorkerSpike());
      await play('I walk on again.');
      await page.evaluate(() => (window as unknown as { __fmDev: Dev }).__fmDev.setWorkerSpike({ capture: false }));
      const replay = await page.evaluate(() => (window as unknown as { __fmDev: Dev }).__fmDev.workerSpikeReplay());
      console.log(`\n${report(name, replay)}`);
      expect(problems).toEqual([]);
      expect(replay.rows.length).toBeGreaterThan(0);
      expect(replay.rows.filter((row) => !row.worker.ok).map((row) => row.worker.error)).toEqual([]);
      expect(replay.rows.filter((row) => !row.same).length).toBe(0);
    });
  }

  test('a Worker console line reaches the page log, and a sync run finishes while an Asyncify run waits', async ({ page }) => {
    const logged: string[] = [];
    const workerLogged: string[] = [];
    page.on('console', (message) => logged.push(message.text()));
    page.on('worker', (worker) => worker.on('console', (message) => workerLogged.push(message.text())));
    await openApp(page, SETTINGS, { url: '/#dev?view=mainMenu' });
    await page.waitForFunction(() => 'setWorkerSpike' in (window as unknown as { __fmDev: object }).__fmDev);
    const channel = await page.evaluate(() => (window as unknown as { __fmDev: Dev }).__fmDev.workerSpikeChannel());
    await page.evaluate(() => (window as unknown as { __fmDev: Dev }).__fmDev.workerSpikeLog('hello from the worker'));
    await expect.poll(() => [...logged, ...workerLogged].some((line) => line.includes('hello from the worker'))).toBe(true);
    console.log(`channel: ${JSON.stringify(channel)}\nworker log seen by the page: ${logged.some((line) => line.includes('hello from the worker'))}, by the Worker handle: ${workerLogged.some((line) => line.includes('hello from the worker'))}`);
    expect(channel).toEqual({ order: ['prompt:question', 'B done', 'A done'], a: ['A', 'yes'], b: ['B', 2], bFinishedWhileAWaited: true });
  });
});
