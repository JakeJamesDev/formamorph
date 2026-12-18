// DEV only: the Worker spike's main-thread end; replies match requests by id and each post is timed.

import type { SpikeHostData, SpikeInMessage, SpikeOutMessage, SpikeTimings } from './devWorkerSpike.worker';

export interface SpikeRunResult {
  ok: boolean;
  result: unknown;
  error: string | null;
  consoleOutput: string;
  resultBytes: number;
  timings: SpikeTimings;
  /** How long `postMessage` blocked the main thread: the structured clone of the shipped data. */
  mainPostMs: number;
  /** Post to reply, on the main thread's clock. */
  roundTripMs: number;
  /** The reply's post to its arrival. */
  returnMs: number;
}

type AnswerPrompt = (request: string, name: string, seq: number) => Promise<string | null> | string | null;

export interface SpikeRequest {
  engine: 'sync' | 'async';
  program: string;
  data: SpikeHostData;
  /** Answers a prompt the Worker posts; the default answers null at once. */
  answerPrompt?: AnswerPrompt;
}

const wall = () => performance.timeOrigin + performance.now();

/** A sync run that finishes while an Asyncify run waits on a prompt, each reply matched by its request id. */
export async function runChannelTest(createWorker: () => Worker) {
  const worker = createSpikeClient(createWorker());
  try {
    await worker.load();
    const hook = '__spikeAsk';
    const base = { readHook: '__spikeRead', reads: [], promptHooks: [hook] };
    let release: (answer: string) => void = () => undefined;
    let asked: () => void = () => undefined;
    const promptOpen = new Promise<void>((resolve) => { asked = resolve; });
    const order: string[] = [];
    const asyncRun = worker.run({
      engine: 'async', program: `['A', ${hook}('question')]`, data: { ...base, calls: { [hook]: [null] } },
      answerPrompt: (request) => new Promise((resolve) => {
        order.push(`prompt:${request}`);
        release = resolve;
        asked();
      }),
    }).then((result) => { order.push('A done'); return result; });
    await promptOpen;
    const syncRun = await worker.run({ engine: 'sync', program: "['B', 1 + 1]", data: { ...base, calls: {} } });
    order.push('B done');
    release('yes');
    const a = await asyncRun;
    return { order, a: a.result, b: syncRun.result, bFinishedWhileAWaited: order.indexOf('B done') < order.indexOf('A done') };
  } finally {
    worker.terminate();
  }
}

export function createSpikeClient(worker: Worker) {
  let nextId = 1;
  const pending = new Map<number, {
    resolve: (result: SpikeRunResult) => void; answerPrompt: AnswerPrompt; mainPostMs: number; startedAt: number;
  }>();
  let loaded: ((syncMs: number, asyncMs: number) => void) | null = null;

  worker.addEventListener('message', (event: MessageEvent<SpikeOutMessage>) => {
    const message = event.data;
    if (message.kind === 'loaded') {
      loaded?.(message.syncMs, message.asyncMs);
    } else if (message.kind === 'prompt') {
      const request = pending.get(message.id);
      if (!request) return;
      void Promise.resolve(request.answerPrompt(message.request, message.name, message.seq)).then((answer) => {
        const reply: SpikeInMessage = { kind: 'promptReply', id: message.id, seq: message.seq, answer };
        worker.postMessage(reply);
      });
    } else {
      const request = pending.get(message.id);
      if (!request) return;
      pending.delete(message.id);
      request.resolve({
        ok: message.ok, result: message.result, error: message.error, consoleOutput: message.consoleOutput, resultBytes: message.resultBytes,
        timings: message.timings, mainPostMs: request.mainPostMs, roundTripMs: performance.now() - request.startedAt,
        returnMs: wall() - message.timings.repliedAt,
      });
    }
  });

  return {
    /** Loads both engines in the Worker; resolves with each load time in ms. */
    load: () => new Promise<{ syncMs: number; asyncMs: number }>((resolve) => {
      loaded = (syncMs, asyncMs) => resolve({ syncMs, asyncMs });
      worker.postMessage({ kind: 'load' } satisfies SpikeInMessage);
    }),
    /** Makes the Worker write one line to its own console. */
    log: (token: string) => worker.postMessage({ kind: 'log', token } satisfies SpikeInMessage),
    run: ({ engine, program, data, answerPrompt = () => null }: SpikeRequest) => new Promise<SpikeRunResult>((resolve) => {
      const id = nextId;
      nextId += 1;
      const startedAt = performance.now();
      const postedAt = wall();
      const message: SpikeInMessage = { kind: 'run', id, engine, program, data, postedAt };
      worker.postMessage(message);
      pending.set(id, { resolve, answerPrompt, mainPostMs: performance.now() - startedAt, startedAt });
    }),
    terminate: () => worker.terminate(),
  };
}
