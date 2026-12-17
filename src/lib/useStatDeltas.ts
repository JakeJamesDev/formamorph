import { useCallback, useEffect, useMemo, useRef } from 'react';
import { partOf, scopedEntries, type OwnerId } from './scope';
import type { SliceAccess } from './sliceStore';
import {
  deltasAdded, deltasDropped, deltasHeld, deltasSettled, deltasShown, NO_DELTAS, NO_STAT_DELTAS,
  type Changes, type ScopedStatDeltas, type StatDeltaState,
} from './statDeltaState';

export { NO_DELTAS, type ScopedStatDeltas } from './statDeltaState';

/** Each entity owner's change this turn, by its id. */
export type FollowedStatDeltas = Readonly<Record<string, Changes>>;

/** How long a turn's change chip stays up once the stat response lands. */
export const CHIP_MS = 10000;
/** How long the chips take to fade out when a new turn starts. */
export const FADE_MS = 350;
/** How long the bands take to drain at a submit (matches `.stat-delta-drain`). */
export const DRAIN_MS = 550;

/** The bands and chips as they stood, for `restore`. */
export interface StatDeltasCapture {
  state: StatDeltaState;
  /** The chips were on their 10 s clear. */
  timed: boolean;
}

export interface StatDeltas extends Omit<StatDeltaState, 'chipsOpen'> {
  /** The stat response landed: `owner`'s chips become `changes`, its bands take them, and the chips time out. */
  show: (owner: OwnerId, changes: Record<string, number>) => void;
  /** Add `changes` to `owner`'s chips and bands. */
  add: (owner: OwnerId, changes: Record<string, number>) => void;
  /** Replace `owner`'s bands. */
  hold: (owner: OwnerId, changes: Record<string, number>) => void;
  /** Stop a chip fade, because the turn's changes are landing. */
  settle: () => void;
  /** A turn starts: every band drains and every chip fades. */
  drain: () => void;
  /** A turn is abandoned: every chip and band goes, with no motion. */
  drop: () => void;
  /** The bands and chips as they stand. */
  capture: () => StatDeltasCapture;
  /** Put a captured state back. Timed chips take their 10 s again; a drain or fade under way then does not. */
  restore: (captured: StatDeltasCapture) => void;
  /** A full load: nothing shows for anyone, and no timer is left. */
  clear: () => void;
}

/** Where the bar deltas live. */
export type StatDeltaCell = SliceAccess<{ statDeltas: StatDeltaState }>;

const anyMoved = (deltas: ScopedStatDeltas) => scopedEntries(deltas).some(([, changes]) => Object.keys(changes).length > 0);

/** `deltas` with each followed owner's part replaced by its total. */
const following = (deltas: ScopedStatDeltas, followed: FollowedStatDeltas): ScopedStatDeltas =>
  ({ ...deltas, owners: { ...deltas.owners, ...followed } });

/** What the rows read: a followed owner's band is its total, and so is its chip while the chips are open. */
const shown = (s: StatDeltaState, followed: FollowedStatDeltas) => ({
  recent: s.chipsOpen ? following(s.recent, followed) : s.recent,
  held: following(s.held, followed),
});

/**
 * The live change feedback of every scope's stat rows: the chip, the held band and the draining band, with
 * their timers. The state is `cell`'s, and `state` is it as this render holds it. Event scopes (global scope) write through the calls. Followed owners take `followed`, each
 * owner's change this turn, as their band, and as their chip while a chip write keeps the chips open. Read in
 * the render that moves them, so a followed row never paints a frame behind its value.
 */
export function useStatDeltas(cell: StatDeltaCell, state: StatDeltaState, followed: FollowedStatDeltas): StatDeltas {
  const followedRef = useRef(followed);
  followedRef.current = followed;
  // One timer for the chips: the 10 s clear or the submit fade, whichever was set last.
  const chipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drainTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const write = useCallback((update: (s: StatDeltaState) => StatDeltaState) => cell.set('statDeltas', update), [cell]);
  const stopChipTimer = () => { if (chipTimer.current) clearTimeout(chipTimer.current); chipTimer.current = null; };
  const stopDrainTimer = () => { if (drainTimer.current) clearTimeout(drainTimer.current); drainTimer.current = null; };
  const startChipTimer = useCallback(() => {
    stopChipTimer();
    chipTimer.current = setTimeout(() => {
      chipTimer.current = null;
      write((s) => ({ ...s, recent: NO_DELTAS, chipsOpen: false }));
    }, CHIP_MS);
  }, [write]);

  useEffect(() => () => { stopChipTimer(); stopDrainTimer(); }, []);

  const show = useCallback((owner: OwnerId, changes: Record<string, number>) => {
    write((s) => deltasShown(s, owner, changes));
    startChipTimer();
  }, [write, startChipTimer]);

  const add = useCallback((owner: OwnerId, changes: Record<string, number>) => write((s) => deltasAdded(s, owner, changes)), [write]);

  const hold = useCallback((owner: OwnerId, changes: Record<string, number>) => write((s) => deltasHeld(s, owner, changes)), [write]);

  const settle = useCallback(() => write(deltasSettled), [write]);

  const drain = useCallback(() => {
    // The totals as this render read them, before the turn's new baseline zeroes them.
    const totals = followedRef.current;
    const now = shown(cell.get('statDeltas'), totals);
    if (anyMoved(now.held)) {
      write((prev) => ({ ...prev, draining: shown(prev, totals).held, held: NO_DELTAS }));
      stopDrainTimer();
      drainTimer.current = setTimeout(() => {
        drainTimer.current = null;
        write((prev) => ({ ...prev, draining: NO_DELTAS }));
      }, DRAIN_MS);
    }
    if (anyMoved(now.recent)) {
      // The chips freeze as they stand, so followed owners' chips fade too.
      write((prev) => ({ ...prev, recent: shown(prev, totals).recent, fading: true, chipsOpen: false }));
      stopChipTimer();
      chipTimer.current = setTimeout(() => {
        chipTimer.current = null;
        write((prev) => ({ ...prev, recent: NO_DELTAS, fading: false, chipsOpen: false }));
      }, FADE_MS);
    }
  }, [cell, write]);

  const drop = useCallback(() => write(deltasDropped), [write]);

  const capture = useCallback((): StatDeltasCapture => ({ state: cell.get('statDeltas'), timed: chipTimer.current !== null }), [cell]);

  const restore = useCallback(({ state: s, timed }: StatDeltasCapture) => {
    stopChipTimer();
    stopDrainTimer();
    // A fade had its chips on the way out.
    write(() => ({ ...s, draining: NO_DELTAS, fading: false, ...(s.fading ? { recent: NO_DELTAS, chipsOpen: false } : {}) }));
    if (timed && !s.fading) startChipTimer();
  }, [write, startChipTimer]);

  const clear = useCallback(() => {
    stopChipTimer();
    stopDrainTimer();
    write(() => NO_STAT_DELTAS);
  }, [write]);

  const { recent, held } = useMemo(() => shown(state, followed), [state, followed]);
  const { fading, draining } = state;
  return useMemo(
    () => ({ recent, fading, held, draining, show, add, hold, settle, drain, drop, capture, restore, clear }),
    [recent, fading, held, draining, show, add, hold, settle, drain, drop, capture, restore, clear],
  );
}

const NONE: Record<string, number> = {};

/** One scope's changes, with a stable empty value. */
export const deltasOf = (deltas: ScopedStatDeltas, owner: OwnerId): Changes => partOf(deltas, owner) ?? NONE;

/**
 * The delta props of one stat row. `past` is the viewed turn's recorded change, or null while live; a past
 * turn's band grows in and never drains.
 */
export function rowDelta(deltas: StatDeltas, owner: OwnerId, key: string, past: number | null) {
  if (past !== null) return { change: past, barDelta: past, draining: false, fading: deltas.fading };
  const held = partOf(deltas.held, owner)?.[key] || 0;
  const drainingBy = partOf(deltas.draining, owner)?.[key] || 0;
  return {
    change: partOf(deltas.recent, owner)?.[key] || 0,
    barDelta: held || drainingBy,
    draining: !held && !!drainingBy,
    fading: deltas.fading,
  };
}
