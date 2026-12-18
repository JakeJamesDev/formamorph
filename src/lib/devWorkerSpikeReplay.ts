// DEV only: replays captured runs in a real module Worker; loaded on first use so no production build reaches its `new Worker`.

import type { CapturedRun, Summary } from './devWorkerSpike';
import { createSpikeClient, runChannelTest, type SpikeRunResult } from './devWorkerSpikeClient';

const makeWorker = () => new Worker(new URL('./devWorkerSpike.worker.ts', import.meta.url), { type: 'module' });

export interface ReplayRow extends Summary {
  worker: SpikeRunResult;
  /** The Worker's result equals the main thread's. */
  same: boolean;
}

let client: ReturnType<typeof createSpikeClient> | null = null;
const getClient = () => (client ??= createSpikeClient(makeWorker()));

/** Replays the runs in a real Worker, one at a time so no neighbor adds load; a prompt gets the captured player's answer. */
export async function replay(runs: readonly CapturedRun[], summaryOf: (run: CapturedRun) => Summary): Promise<{ load: { syncMs: number; asyncMs: number }; rows: ReplayRow[] }> {
  const spike = getClient();
  const load = await spike.load();
  const rows: ReplayRow[] = [];
  for (const run of runs) {
    const result = await spike.run({
      engine: run.engine, program: run.program, data: run.data, answerPrompt: (_request, name, seq) => run.data.calls[name][seq] ?? null,
    });
    rows.push({ ...summaryOf(run), worker: result, same: JSON.stringify(result.result) === JSON.stringify(run.result) });
  }
  return { load, rows };
}

export const channelTest = () => runChannelTest(makeWorker);
export const log = (token: string) => getClient().log(token);
