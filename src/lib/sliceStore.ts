/** A slice's next value, or an updater from its current one. Slice values are never functions. */
export type SliceUpdate<T> = T | ((prev: T) => T);

/** Each slice a draft wrote, with its value from before the draft first wrote it. */
export type WrittenSlices<S> = Readonly<Partial<S>>;

/** A write to one slice. */
export type SliceSetter<T> = (update: SliceUpdate<T>) => void;

/** One setter per slice, each with one identity for the store's life. */
export type SliceSetters<S> = { readonly [K in keyof S]-?: SliceSetter<S[K]> };

/** Reads and writes over named slices; a write applies at once and the next read sees it. */
export interface SliceAccess<S> {
  get<K extends keyof S>(key: K): S[K];
  set<K extends keyof S>(key: K, update: SliceUpdate<S[K]>): void;
}

/** A transaction over the store. Reads see its own writes; the store sees nothing until `commit`. */
export interface StoreDraft<S> extends SliceAccess<S> {
  /** The written-slice record so far. */
  written(): WrittenSlices<S>;
  /** Applies every write at once, with one notification, then runs the queued outside writes. Rethrows a queued step's throw after the queue. */
  commit(): WrittenSlices<S>;
  /** Discards every write, then runs the queued outside writes as `commit` does. Does nothing on a closed draft. */
  drop(): WrittenSlices<S>;
  /** False once a commit, a drop or a `replace` closed it. */
  isOpen(): boolean;
}

/** A short land draft as its step sees it. */
export type LandDraft<S> = SliceAccess<S> & Pick<StoreDraft<S>, 'written'>;

export interface SliceStore<S> extends SliceAccess<S> {
  readonly setters: SliceSetters<S>;
  /** For `useSyncExternalStore`. */
  subscribe(listener: () => void): () => void;
  /** The committed state; a new identity after each change, for `useSyncExternalStore`. */
  getSnapshot(): Readonly<S>;
  /** The committed state as an immutable value. */
  snapshot(): Readonly<S>;
  /** Sets the whole state. Drops an open draft and empties its queue first. */
  replace(state: S): void;
  /** Opens a draft. Throws while one is open. While it is open, an outside write to a slice it wrote, and every outside
   *  land step, queue in call order; any other outside write applies at once. */
  draft(): StoreDraft<S>;
  /** Runs synchronous `fn` on a short draft and commits it. While another draft is open, queues `fn` and returns nothing. */
  land(fn: (draft: LandDraft<S>) => void): WrittenSlices<S> | undefined;
  /** Drops an open draft, empties the queue and forgets every listener. */
  dispose(): void;
}

export const applyUpdate = <T>(update: SliceUpdate<T>, prev: T): T =>
  (typeof update === 'function' ? (update as (prev: T) => T)(prev) : update);

const isThenable = (value: unknown): boolean =>
  typeof value === 'object' && value !== null && typeof (value as { then?: unknown }).then === 'function';

/** A store of named slices outside React, with drafts and an outside-write queue (ADR-0023). */
export function createSliceStore<S extends object>(initial: S): SliceStore<S> {
  let state: Readonly<S> = Object.freeze({ ...initial });
  const listeners = new Set<() => void>();
  let open: { overlay: Partial<S>; before: Partial<S> } | null = null;
  let queue: (() => void)[] = [];

  const notify = () => { for (const listener of [...listeners]) listener(); };

  // A queued step that throws stops no later one; its throw reaches the caller once the queue is through.
  const flush = () => {
    let failure: { error: unknown } | null = null;
    while (!open && queue.length) {
      try {
        queue.shift()!();
      } catch (error) {
        failure ??= { error };
      }
    }
    if (failure) throw failure.error;
  };

  // Only a slice the open draft wrote waits for it; any other outside write applies at once (Q31).
  const write = <K extends keyof S>(key: K, update: SliceUpdate<S[K]>) => {
    if (open && key in open.overlay) {
      queue.push(() => write(key, update));
      return;
    }
    const next = applyUpdate(update, state[key]);
    if (Object.is(next, state[key])) return;
    state = Object.freeze({ ...state, [key]: next });
    notify();
  };

  const draft = (): StoreDraft<S> => {
    if (open) throw new Error('A store draft is already open');
    const mine = { overlay: {} as Partial<S>, before: {} as Partial<S> };
    open = mine;
    const live = () => {
      if (open !== mine) throw new Error('This store draft is closed');
    };
    const read = <K extends keyof S>(key: K): S[K] => (key in mine.overlay ? mine.overlay[key] as S[K] : state[key]);
    const record = () => Object.freeze({ ...mine.before });
    return {
      get: (key) => { live(); return read(key); },
      set: (key, update) => {
        live();
        const prev = read(key);
        const next = applyUpdate(update, prev);
        if (Object.is(next, prev)) return;
        if (!(key in mine.before)) mine.before[key] = state[key];
        mine.overlay[key] = next;
      },
      written: record,
      isOpen: () => open === mine,
      commit: () => {
        live();
        open = null;
        const changed = (Object.keys(mine.overlay) as (keyof S)[]).filter((key) => !Object.is(mine.overlay[key], state[key]));
        if (changed.length) {
          state = Object.freeze({ ...state, ...Object.fromEntries(changed.map((key) => [key, mine.overlay[key]])) });
          notify();
        }
        flush();
        return record();
      },
      drop: () => {
        // A `replace` may have dropped it already.
        if (open !== mine) return record();
        open = null;
        flush();
        return record();
      },
    };
  };

  const land = (fn: (draft: LandDraft<S>) => void): WrittenSlices<S> | undefined => {
    if (open) {
      queue.push(() => { land(fn); });
      return undefined;
    }
    const step = draft();
    try {
      // An async land step would hold the draft across an await (Q5).
      if (isThenable(fn(step) as unknown)) throw new Error('A land step must be synchronous');
    } catch (error) {
      step.drop();
      throw error;
    }
    return step.commit();
  };

  // fromEntries loses the per-key types; one setter per key of `initial` matches SliceSetters<S>.
  const setters = Object.freeze(Object.fromEntries(
    Object.keys(initial).map((key) => [key, (update: SliceUpdate<S[keyof S]>) => write(key as keyof S, update)]),
  )) as unknown as SliceSetters<S>;

  return {
    get: (key) => state[key],
    set: write,
    setters,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => state,
    snapshot: () => state,
    replace: (next) => {
      open = null;
      queue = [];
      if (Object.is(next, state)) return;
      state = Object.freeze({ ...next });
      notify();
    },
    draft,
    land,
    dispose: () => {
      open = null;
      queue = [];
      listeners.clear();
    },
  };
}
