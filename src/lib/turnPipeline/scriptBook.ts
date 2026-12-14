/** The cast book a turn's scripts read, and how the stored turn keeps it: as its difference from the page's snapshot. */
import { runtimePositions, type FollowerState } from '@/lib/entityFollowing';
import type { GameState, SavedScriptBook } from '@/types';

/** A key of what scripts read of one entity's engine state: everything but the engine's own clocks. */
function scriptReadKey(state: object | undefined): string {
  // The two state types have no index signature.
  const { lastRun: _run, idleEnd: _idle, stop: _stop, ...read } = { ...state } as Record<string, unknown>;
  return JSON.stringify(Object.entries(read).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** `book`'s entries that differ from `base`'s by `same`, null for an entry only `base` holds. Undefined when none do. */
function differing<T>(book: Readonly<Record<string, T>>, base: Readonly<Record<string, T>>, same: (a: T, b: T) => boolean): Record<string, T | null> | undefined {
  const out: Record<string, T | null> = {};
  for (const [id, entry] of Object.entries(book)) if (base[id] === undefined || !same(entry, base[id])) out[id] = entry;
  for (const id of Object.keys(base)) if (book[id] === undefined) out[id] = null;
  return Object.keys(out).length ? out : undefined;
}

/** `base` with `difference` laid over it. */
function withDifference<T>(base: Readonly<Record<string, T>>, difference: Readonly<Record<string, T | null>> = {}): Record<string, T> {
  const out = { ...base };
  for (const [id, entry] of Object.entries(difference)) {
    if (entry === null) delete out[id];
    else out[id] = entry;
  }
  return out;
}

/** How `book` differs from `base` in what scripts read. Undefined when it does not. */
export function scriptBookDifference(book: FollowerState, base: FollowerState): SavedScriptBook | undefined {
  const positions = differing(book.positions, base.positions, (a, b) => a === b);
  const uniques = differing(book.uniques, base.uniques, (a, b) => scriptReadKey(a) === scriptReadKey(b));
  const generics = differing(book.generics, base.generics, (a, b) => !differing(a, b, (x, y) => scriptReadKey(x) === scriptReadKey(y)));
  const hides = differing(book.hides, base.hides, (a, b) => a === b);
  return positions || uniques || generics || hides
    ? { ...(positions ? { positions } : {}), ...(uniques ? { uniques } : {}), ...(generics ? { generics } : {}), ...(hides ? { hides } : {}) }
    : undefined;
}

/** `base` with a stored turn's difference laid over it. */
export const withScriptBook = (base: FollowerState, saved: SavedScriptBook | undefined): FollowerState => (saved ? {
  positions: withDifference(base.positions, saved.positions),
  uniques: withDifference(base.uniques, saved.uniques),
  generics: withDifference(base.generics, saved.generics),
  hides: withDifference(base.hides, saved.hides),
} : base);

/** `saved` for a page whose hide of `entityId` is about to change from `was`, so the turn's scripts still read `was`. */
export const withHideRead = (saved: SavedScriptBook | undefined, entityId: string, was: string | undefined): SavedScriptBook =>
  (saved?.hides && entityId in saved.hides ? saved : { ...saved, hides: { ...saved?.hides, [entityId]: was ?? null } });

/** The book a snapshot holds. The characters `turnId` discovered are left out: they joined after its scripts read it. */
export function snapshotBook(state: Pick<GameState, 'entityPositions' | 'uniqueStates' | 'genericStates' | 'entityHides' | 'discoveredEntities'>, turnId?: string): FollowerState {
  const runtime = (state.discoveredEntities ?? []).filter((d) => turnId === undefined || d.sourceTurnId !== turnId);
  return {
    positions: { ...runtimePositions(runtime), ...state.entityPositions },
    uniques: state.uniqueStates ?? {},
    generics: state.genericStates ?? {},
    hides: state.entityHides ?? {},
  };
}
