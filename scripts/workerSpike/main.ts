// The Worker spike's standalone check page: the same Worker and client the dev probe uses, with no app around them, so
// it runs the same on the web, in Electron and in the Android WebView. Every result goes on screen and into
// `window.__spikeResults`.

import { createSpikeClient, runChannelTest } from '../../src/lib/devWorkerSpikeClient';

const out = document.querySelector('#out') as HTMLElement;
const statusEl = document.querySelector('#status') as HTMLElement;
const results: Record<string, unknown> = {};
const failures: string[] = [];

const say = (line: string) => {
  out.textContent += `${line}\n`;
  console.log(`[spike page] ${line}`);
};
const f = (n: number) => n.toFixed(1);
const makeWorker = () => new Worker(new URL('../../src/lib/devWorkerSpike.worker.ts', import.meta.url), { type: 'module' });

async function step(name: string, body: () => Promise<unknown>) {
  try {
    const value = await body();
    results[name] = value;
    say(`PASS ${name}: ${JSON.stringify(value)}`);
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    failures.push(name);
    results[name] = { error: text };
    say(`FAIL ${name}: ${text}`);
  }
}

async function main() {
  say(`origin ${location.origin}; ${navigator.userAgent}`);
  say(`crossOriginIsolated ${String(self.crossOriginIsolated)}; hardwareConcurrency ${navigator.hardwareConcurrency}`);
  const worker = new Worker(new URL('../../src/lib/devWorkerSpike.worker.ts', import.meta.url), { type: 'module' });
  worker.addEventListener('error', (event) => say(`Worker error event: ${event.message}`));
  const client = createSpikeClient(worker);
  const hooks = { readHook: '__spikeRead', promptHooks: [] as string[] };

  await step('engines load in the Worker', async () => {
    const { syncMs, asyncMs } = await client.load();
    return { syncMs: Number(f(syncMs)), asyncMs: Number(f(asyncMs)) };
  });

  await step('sync run, shipped data, QuickJS console', async () => {
    const run = await client.run({
      engine: 'sync',
      program: "let s = 0; for (let i = 0; i < 1000000; i += 1) s += i; console.log('sync console line'); [s, JSON.parse(__spikeRead(0)).length]",
      data: { ...hooks, reads: [JSON.stringify('x'.repeat(1000))], calls: {} },
    });
    if (!run.ok || JSON.stringify(run.result) !== '[499999500000,1000]') throw new Error(`wrong result ${JSON.stringify(run.result)} ${run.error}`);
    if (run.consoleOutput !== 'sync console line\n') throw new Error(`console output ${JSON.stringify(run.consoleOutput)}`);
    // The main thread logs the returned output, as the app does.
    console.log('Console output:', run.consoleOutput);
    return { evalMs: Number(f(run.timings.evalMs)), roundTripMs: Number(f(run.roundTripMs)) };
  });

  await step('Asyncify run, prompt answered by the main thread', async () => {
    const run = await client.run({
      engine: 'async',
      program: "console.log('async console line'); [__spikeAsk('q'), JSON.parse(__spikeRead(0))]",
      data: { readHook: '__spikeRead', promptHooks: ['__spikeAsk'], reads: ['"data"'], calls: { __spikeAsk: [null] } },
      answerPrompt: (request) => Promise.resolve(`reply to ${request}`),
    });
    if (!run.ok || JSON.stringify(run.result) !== '["reply to q","data"]') throw new Error(`wrong result ${JSON.stringify(run.result)} ${run.error}`);
    if (run.consoleOutput !== 'async console line\n') throw new Error(`console output ${JSON.stringify(run.consoleOutput)}`);
    return { evalMs: Number(f(run.timings.evalMs)), waitMs: Number(f(run.timings.waitMs)), roundTripMs: Number(f(run.roundTripMs)) };
  });

  await step('a sync run finishes while an Asyncify run waits (request ids)', async () => {
    const channel = await runChannelTest(makeWorker);
    if (!channel.bFinishedWhileAWaited || JSON.stringify(channel.a) !== '["A","yes"]' || JSON.stringify(channel.b) !== '["B",2]') {
      throw new Error(JSON.stringify(channel));
    }
    return channel;
  });

  await step('shipping cost by payload size', async () => {
    const rows: Record<string, unknown>[] = [];
    for (const kilobytes of [50, 200, 800]) {
      // 100 slots of equal size, as a run's answers are many strings.
      const reads = Array.from({ length: 100 }, () => JSON.stringify('y'.repeat(Math.round((kilobytes * 1024) / 100))));
      const run = await client.run({ engine: 'sync', program: 'JSON.parse(__spikeRead(0)).length', data: { ...hooks, reads, calls: {} } });
      rows.push({
        kilobytes, mainPostMs: Number(f(run.mainPostMs)), transitMs: Number(f(run.timings.transitMs)), evalMs: Number(f(run.timings.evalMs)),
      });
    }
    return rows;
  });

  await step('Worker console line (read it in the log of this build)', async () => {
    client.log('page check');
    return 'sent; look for "[spike worker] page check" in the log';
  });

  client.terminate();
}

void main().then(() => {
  statusEl.textContent = failures.length ? `FAIL: ${failures.join('; ')}` : 'PASS';
  document.title = failures.length ? 'spike failed' : 'spike passed';
  (window as unknown as { __spikeResults: unknown }).__spikeResults = { failures, results };
});
