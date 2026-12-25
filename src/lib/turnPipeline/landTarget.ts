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
const isThenable = (value: unknown): boolean => typeof (value as { then?: unknown } | null)?.then === 'function';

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
        if (isThenable(out)) throw new Error('A land step must be synchronous');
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

/** A draft held across awaits, the stat re-roll's (Q10a): where its steps land, and its close. */
export interface DraftLanding {
  /**
   * While the draft is open, each land step writes it whole or not at all, and reads see it. After a commit, a step
   * lands on the store's latest state; after a drop or a `replace`, a step lands nothing (Q31).
   */
  readonly target: LandTarget;
  isOpen(): boolean;
  /** Rethrows a queued outside write's throw once the draft and the queue landed (Q21). */
  commit(): void;
  /** Does nothing on a closed draft. */
  drop(): void;
}


/** Opens a draft on `store` and lands through it. */
export function openDraftLanding(store: PlaythroughStore): DraftLanding {
  const draft = store.draft();
  const latest = storeLandTarget(store);
  let committed = false;
  let starts: (() => void)[] | null = null;
  // Each draft write bumps this, so a read keeps one value until the next write, as a store snapshot does.
  let writes = 0;
  let view: { base: PlaythroughState; writes: number; state: PlaythroughState } | null = null;
  const frozenState = (): PlaythroughState => {
    const base = store.snapshot();
    if (view?.base !== base || view.writes !== writes) {
      const state = {} as Record<keyof PlaythroughState, unknown>;
      for (const key of Object.keys(base) as (keyof PlaythroughState)[]) state[key] = draft.get(key);
      view = { base, writes, state: Object.freeze(state as PlaythroughState) };
    }
    return view.state;
  };
  const putBack = <K extends keyof PlaythroughState>(before: Partial<PlaythroughState>, key: K) => {
    writes += 1;
    draft.set(key, before[key] as PlaythroughState[K]);
  };
  const target: LandTarget = {
    state: () => (draft.isOpen() ? frozenState() : store.snapshot()),
    land: (fn) => {
      if (committed) return latest.land(fn);
      if (!draft.isOpen()) return undefined;
      const before: Partial<PlaythroughState> = {};
      const step: LandStep = {
        get: draft.get,
        set: (key, update) => {
          if (!(key in before)) Object.assign(before, { [key]: draft.get(key) });
          writes += 1;
          draft.set(key, update);
        },
        written: () => Object.freeze({ ...before }),
        state: playStateOf(draft, store.snapshot()),
      };
      const mine: (() => void)[] = [];
      const outer = starts;
      starts = mine;
      try {
        if (isThenable(fn(step))) throw new Error('A land step must be synchronous');
      } catch (error) {
        if (draft.isOpen()) for (const key of Object.keys(before) as (keyof PlaythroughState)[]) putBack(before, key);
        throw error;
      } finally {
        starts = outer;
      }
      startAll(mine);
      return step.written();
    },
    afterLand: (fn) => {
      if (starts) starts.push(fn);
      else fn();
    },
  };
  return {
    target,
    isOpen: () => draft.isOpen(),
    commit: () => {
      committed = true;
      draft.commit();
    },
    drop: () => { draft.drop(); },
  };
}

/** `base`, or the target `held` names while it names one: a stat re-roll's, while its draft is open (Q31). */
export function routedLandTarget(base: LandTarget, held: () => LandTarget | null): LandTarget & { pinned(): LandTarget } {
  const now = () => held() ?? base;
  return {
    state: () => now().state(),
    land: (fn) => now().land(fn),
    afterLand: (fn) => now().afterLand(fn),
    /** The target it routes to now, for a detached run that must not land past a dropped draft. */
    pinned: now,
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
