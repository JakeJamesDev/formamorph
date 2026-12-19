import { createWorkerClient, WorkerFailedError, WorkerMessageError } from './createWorkerClient';
import { sliceRecorder } from './devScriptSlices';
import type { DataSlots, SandboxAnswer, ShippedState } from './sandboxRules';
import {
  createSandboxRunner, errorRecord, type LoadFailedReply, type RunMessage, type RunProgress, type RunReply, type SandboxEngine, type SandboxInMessage,
  type SandboxOutMessage, type SandboxResult,
} from './sandboxRunner';

export type { SandboxAnswer } from './sandboxRules';
export type { SandboxEngine, SandboxResult, SandboxValue } from './sandboxRunner';

/** A run's host hooks, each a global the program calls, by how it crosses to the host. Every argument and answer
 *  is plain data. The run's time budget pauses during every hook call (Q49). */
export interface SandboxHooks {
  /** Shipped state: a rule the sandbox side runs over state that ships with the run; its settled state comes back. */
  state?: Readonly<Record<string, ShippedState>>;
  /** Shipped data: answers built before the run, read by slot. */
  data?: Readonly<Record<string, DataSlots>>;
  /** Round trips: the host answers and the program waits, with no `await`. The async engine only. */
  roundTrips?: Readonly<Record<string, (request: string) => Promise<SandboxAnswer>>>;
  /** Notify: one-way calls the program never waits on. */
  notify?: Readonly<Record<string, (message: string) => void>>;
}

export interface SandboxRun {
  program: string;
  engine?: SandboxEngine;
  hooks?: SandboxHooks;
}

/** The sandbox itself failed (see {@link request}). No Script's own catch takes it; the landing stops. */
export class SandboxFailed extends Error {
  override name = 'SandboxFailed';
}

export const isSandboxFailed = (error: unknown): error is SandboxFailed => error instanceof SandboxFailed;

type WorkerEventName = 'message' | 'error' | 'messageerror';

/** The sandbox side run in this thread, behind the Worker interface the client uses. `fail` and `failMessage` fire a Worker's failure events. */
export class InProcessSandboxWorker {
  private readonly listeners = new Map<WorkerEventName, ((event: unknown) => void)[]>();
  private stopped = false;
  // Each message is cloned and delivered a microtask later, as a Worker's crosses its boundary.
  private readonly runner = createSandboxRunner((message: SandboxOutMessage) => {
    const data = structuredClone(message);
    queueMicrotask(() => this.emit('message', { data }));
  });

  addEventListener(type: WorkerEventName, listener: (event: unknown) => void): void {
    this.listeners.set(type, [...this.listeners.get(type) ?? [], listener]);
  }

  postMessage(message: SandboxInMessage): void {
    const data = structuredClone(message);
    queueMicrotask(() => { if (!this.stopped) this.runner.receive(data); });
  }

  terminate(): void {
    this.stopped = true;
  }

  fail(message: string): void {
    this.emit('error', { message });
  }

  failMessage(): void {
    this.emit('messageerror', {});
  }

  private emit(type: WorkerEventName, event: unknown): void {
    if (this.stopped) return;
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

// A Worker on the page; in a Worker scope (the Test Bench) or where none exists (Vitest), the run stays in-process.
const pageWorker = (): Worker => (typeof Worker !== 'undefined' && typeof document !== 'undefined'
  ? new Worker(new URL('./sandboxWorker.ts', import.meta.url), { type: 'module' })
  // The in-process side answers the same messages through the Worker members the client calls.
  : new InProcessSandboxWorker() as unknown as Worker);

// A lost reply can leave a run waiting in the Worker and hold the Asyncify queue, so an unreadable one stops the Worker.
const sandboxClient = (create: () => Worker) => createWorkerClient(create, { dropOnMessageError: true });

let client = sandboxClient(pageWorker);

/** Routes every later run to the worker `create` builds; the result puts the page's back. For tests. */
export function setSandboxWorker(create: () => Worker): () => void {
  client.terminate();
  client = sandboxClient(create);
  return () => {
    client.terminate();
    client = sandboxClient(pageWorker);
  };
}

const isLoadFailed = (reply: unknown): reply is LoadFailedReply => typeof reply === 'object' && reply !== null && 'loadFailed' in reply;

/** `request` on the client, with a crashed, unstartable or unreadable Worker, or an engine that failed to load, as {@link SandboxFailed}. */
async function request<T extends RunReply | null>(message: Record<string, unknown>, onProgress?: (progress: unknown) => void): Promise<T> {
  let reply: unknown;
  try {
    reply = await client.run(message, onProgress);
  } catch (error) {
    if (error instanceof WorkerFailedError || error instanceof WorkerMessageError) throw new SandboxFailed(error.message);
    throw error;
  }
  if (isLoadFailed(reply)) throw new SandboxFailed(reply.loadFailed);
  return reply as T;
}

/** Starts loading the engines ahead of the first run: the sync one, and the Asyncify one when `withAsync`. Resolves
 *  once both loaded; a failed load surfaces at the first run. */
export function preloadSandbox(withAsync: boolean): Promise<void> {
  return request<null>({ kind: 'load', async: withAsync }).then(() => undefined, () => undefined);
}

/** Evaluate `run.program` in a fresh sandbox with `console.log` and the run's hooks as its only host globals. */
// eslint-disable-next-line no-restricted-syntax -- an engine id
export async function runInSandbox({ program, engine = 'sync', hooks = {} }: SandboxRun): Promise<SandboxResult> {
  // The chain that entered this run, taken before the first await.
  const slices = import.meta.env.DEV ? sliceRecorder.take() : undefined;
  slices?.touch();
  const notify = hooks.notify ?? {};
  const roundTrips = hooks.roundTrips ?? {};
  const message: RunMessage = {
    kind: 'run', program, engine, state: hooks.state ?? {}, data: hooks.data ?? {},
    notify: Object.keys(notify), roundTrips: Object.keys(roundTrips),
  };
  const onProgress = (progress: unknown) => {
    const step = progress as RunProgress;
    const hosted = slices?.hostCall();
    if (step.kind === 'notify') {
      try {
        notify[step.name]?.(step.message);
      } finally {
        hosted?.();
      }
      return;
    }
    const { run, call } = step;
    // Called in this task: a wait it records goes to this run's chain.
    let asked: Promise<SandboxAnswer>;
    try {
      asked = Promise.resolve(roundTrips[step.name]?.(step.request));
    } catch (error) {
      asked = Promise.reject(error);
    }
    void asked
      .catch((error: unknown): SandboxAnswer => ({ error: errorRecord(error) }))
      .then((answer) => {
        hosted?.();
        // A run the sandbox failed waits on nothing; its answer would only start a fresh Worker.
        if (!settled) client.send({ kind: 'answer', run, call, answer });
      });
  };
  let settled = false;
  const { result, evalMs, loadMs } = await request<RunReply>({ ...message }, onProgress).finally(() => { settled = true; });
  if (loadMs) slices?.engineLoad(loadMs);
  slices?.evaluated(evalMs);
  return result;
}
