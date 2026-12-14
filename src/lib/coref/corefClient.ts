/**
 * The Coref Host's main-thread side: loads one model into the coref worker and resolves passages there.
 * The caller (the Coref Model Store) supplies the model's files.
 */
import { createWorkerClient } from '@/lib/createWorkerClient';
import type { TokenizerJson } from './bpe';
import type { CorefCluster, CorefHostConfig } from './corefHost';
import type { CorefDevice } from './corefWorker';

export type { CorefDevice };
export { COREF_GRAPH_CONTRACT, type CorefCluster, type CorefHostConfig, type CharSpan } from './corefHost';

/** One model's files, as the manifest lists them. The graph buffers move to the worker. */
export interface CorefModelFiles {
  config: CorefHostConfig;
  tokenizer: TokenizerJson;
  graphA: ArrayBuffer;
  graphB: ArrayBuffer;
}

/** A read this long is hung; the slowest supported device finishes well inside it. */
export const RESOLVE_TIMEOUT_MS = 60_000;
/** How long a dispose may take before the worker is stopped anyway. */
export const DISPOSE_TIMEOUT_MS = 10_000;

/** The worker holds no model: it crashed, a read hung and the worker was stopped, or a load failed. Load again to read. */
export class CorefModelLostError extends Error {
  override name = 'CorefModelLostError';
}

/** The host calls over one worker client. Requests run one at a time: overlapping WebGPU runs fail and can hang
 *  the runtime for good. Each timeout starts when its request is sent, not while it waits. */
export function createCorefClient(client: ReturnType<typeof createWorkerClient>) {
  let tail: Promise<unknown> = Promise.resolve();
  let held = false;
  // A crash can come while no request runs, so only the worker itself tells.
  const isLoaded = () => held && client.isRunning();
  const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
    const result = tail.then(job);
    tail = result.catch(() => {});
    return result;
  };
  return {
    /** Whether the worker holds a model that loaded. */
    isLoaded,
    /** Load a model, replacing any loaded one. */
    load: (files: CorefModelFiles, device: CorefDevice): Promise<void> => enqueue(async () => {
      held = false;
      await client.run({ cmd: 'load', ...files, device }, undefined, [files.graphA, files.graphB]);
      held = true;
    }),
    /** The loaded model's clusters for one finished passage. An aborted `signal` drops a read still waiting. */
    resolve: (text: string, signal?: AbortSignal): Promise<CorefCluster[]> => enqueue(async () => {
      signal?.throwIfAborted();
      if (!isLoaded()) throw new CorefModelLostError();
      try {
        return (await client.run({ cmd: 'resolve', text }, undefined, [], { timeoutMs: RESOLVE_TIMEOUT_MS })) as CorefCluster[];
      } catch (error) {
        if (isLoaded()) throw error;
        throw new CorefModelLostError();
      }
    }),
    /** Free the model's sessions and stop the worker. */
    dispose: (): Promise<void> => enqueue(async () => {
      held = false;
      try {
        await client.run({ cmd: 'dispose' }, undefined, [], { timeoutMs: DISPOSE_TIMEOUT_MS });
      } finally {
        client.terminate();
      }
    }),
  };
}

const coref = createCorefClient(
  createWorkerClient(() => new Worker(new URL('./corefWorker.ts', import.meta.url), { type: 'module' })),
);
export const { load: loadCorefModel, resolve: resolveCoreference, dispose: disposeCoref, isLoaded: isCorefLoaded } = coref;
