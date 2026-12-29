/**
 * The bar deltas as store state (Q1): the change chips, the held and draining bands, and the fade. Each write is
 * a pure step over the state; the timers that end a chip or a drain live with the view.
 */
import { partOf, scoped, withPart, type OwnerId, type Scoped } from './scope';

/** One scope's signed stat changes, by the key its rows read. */
export type Changes = Readonly<Record<string, number>>;

/** Signed stat changes: global scope's, and each entity owner's by its id. */
export type ScopedStatDeltas = Scoped<Changes>;

/** No change anywhere. */
export const NO_DELTAS: ScopedStatDeltas = scoped({});

export interface StatDeltaState {
  /** The change chips. */
  recent: ScopedStatDeltas;
  /** The chips are on their way out, because a new turn started. */
  fading: boolean;
  /** The bands, held until the next turn. */
  held: ScopedStatDeltas;
  /** Last turn's bands, collapsing at a submit. */
  draining: ScopedStatDeltas;
  /** A chip write landed since the last close, so followed owners show their chips too. */
  chipsOpen: boolean;
}

export const NO_STAT_DELTAS: StatDeltaState = { recent: NO_DELTAS, fading: false, held: NO_DELTAS, draining: NO_DELTAS, chipsOpen: false };

const sum = (a: Changes | undefined, b: Changes) => {
  const out = { ...a };
  for (const [key, value] of Object.entries(b)) out[key] = (out[key] || 0) + value;
  return out;
};

/** The stat response landed: `owner`'s chips become `changes` and its bands take them. */
export const deltasShown = (s: StatDeltaState, owner: OwnerId, changes: Changes): StatDeltaState => ({
  ...s,
  recent: withPart(NO_DELTAS, owner, changes),
  held: withPart(s.held, owner, { ...partOf(s.held, owner), ...changes }),
  chipsOpen: true,
});

/** `changes` added to `owner`'s chips and bands. */
export const deltasAdded = (s: StatDeltaState, owner: OwnerId, changes: Changes): StatDeltaState => ({
  ...s,
  recent: withPart(s.recent, owner, sum(partOf(s.recent, owner), changes)),
  held: withPart(s.held, owner, sum(partOf(s.held, owner), changes)),
  chipsOpen: true,
});

/** What the player's bands gained from `before` to `after`. */
export const changesSince = (before: ScopedStatDeltas, after: ScopedStatDeltas): Changes => {
  const was = partOf(before, null) ?? {};
  return Object.fromEntries(Object.entries(partOf(after, null) ?? {})
    .map(([key, value]): [string, number] => [key, value - (was[key] ?? 0)]).filter(([, moved]) => moved !== 0));
};

/** `owner`'s bands replaced by `changes`. */
export const deltasHeld = (s: StatDeltaState, owner: OwnerId, changes: Changes): StatDeltaState =>
  ({ ...s, held: withPart(s.held, owner, changes) });

/** A chip fade stopped, because the turn's changes are landing. */
export const deltasSettled = (s: StatDeltaState): StatDeltaState => (s.fading ? { ...s, fading: false } : s);

/** Every chip and band gone, with no motion. */
export const deltasDropped = (s: StatDeltaState): StatDeltaState => ({ ...s, recent: NO_DELTAS, held: NO_DELTAS, chipsOpen: false });
