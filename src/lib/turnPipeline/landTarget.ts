/**
 * Where a run lands (ADR-0023, Q10b): one short draft per land step, with no await inside it. Play lands on the
 * store; a stat re-roll passes its open draft.
 */
import { playStateOf, type PlayState } from '@/lib/playReads';
import type { PlaythroughState, PlaythroughStore } from '@/lib/playthroughState';
import type { LandDraft, WrittenSlices } from '@/lib/sliceStore';

/** One land step's reads and writes. `state` reads the step's own writes. */
export interface LandStep extends LandDraft<PlaythroughState> {
  readonly state: PlayState;
}

export interface LandTarget {
  /** The state a run reads before it lands. */
  state(): PlayState;
  /** Runs synchronous `fn` as one land step. Hands back the slices it wrote, once it landed. */
  land(fn: (step: LandStep) => void): WrittenSlices<PlaythroughState> | undefined;
  /** Starts `fn` once the land step running now has landed; outside a land step, at once. */
  afterLand(fn: () => void): void;
}

const startAll = (starts: readonly (() => void)[]) => {
  for (const start of starts) start();
};

/** Lands on `store`: each land step is a short draft, and what it starts begins after the draft commits. */
export function storeLandTarget(store: PlaythroughStore): LandTarget {
  let starts: (() => void)[] | null = null;
  return {
    state: () => store.snapshot(),
    land: (fn) => {
      const mine: (() => void)[] = [];
      let ran = false;
      let calling = true;
      const written = store.land((draft) => {
        const outer = starts;
        starts = mine;
        let out: unknown;
        try {
          out = fn({ get: draft.get, set: draft.set, written: draft.written, state: playStateOf(draft, store.snapshot()) });
        } finally {
          starts = outer;
        }
        // The store drops the draft on this throw: an async step would hold it across an await (Q10).
        if (typeof (out as { then?: unknown } | null)?.then === 'function') throw new Error('A land step must be synchronous');
        ran = true;
        // A step queued behind another draft lands inside that draft's commit, so it starts its runs after it.
        if (!calling) queueMicrotask(() => startAll(mine));
      });
      calling = false;
      if (ran) startAll(mine);
      return written;
    },
    afterLand: (fn) => {
      if (starts) starts.push(fn);
      else fn();
    },
  };
}

/** Runs `fn` as one land step on `target`; resolves with what it returned once the step landed, also after a queue. */
export function landed<T>(target: LandTarget, fn: (step: LandStep) => T): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    target.land((step) => {
      try {
        const out = fn(step);
        target.afterLand(() => resolve(out));
      } catch (error) {
        reject(error);
        throw error;
      }
    });
  });
}
