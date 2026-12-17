import { NO_ENTITY_OFFER, type EntityMoveOffer } from '@/lib/entityFollowing';
import type { RunningTurn } from '@/lib/turnPipeline/runningTurn';
import type { StatRerollHandle } from '@/lib/turnPipeline/turnReplay';

/** A mutable handle that nothing renders. */
export interface Handle<T> { current: T }

/**
 * The mutable run-control handles of one mounted game: abort controllers, the running turn, the re-roll
 * handles and the held choices. Game Actions own it; it is not a store and nothing renders from it.
 */
export interface RunControl {
  /** Aborts the turn's AI requests. */
  abortController: Handle<AbortController | null>;
  /** The live turn whose landing runs. A Stop leaves it running and the game busy until it ends. */
  landingController: Handle<AbortController | null>;
  /** Aborts when a loaded save replaces the play. */
  playController: Handle<AbortController | null>;
  /** The scene image job's controller. */
  sceneImageAbort: Handle<AbortController | null>;
  /** The turn in flight, live or a stat re-roll. Null between turns. */
  runningTurn: Handle<RunningTurn | null>;
  /** The running stat re-roll. */
  reroll: Handle<StatRerollHandle | null>;
  /** The running choices re-roll. */
  choicesReroll: Handle<{ abandon: () => void; restore: () => void } | null>;
  /** The turn holds its choices from its start until its narration lands. */
  choicesHeld: Handle<boolean>;
  /** The followers the location offer lets come along; the turn writes it, Go reads it. */
  entityOffer: Handle<EntityMoveOffer>;
}

export const createRunControl = (): RunControl => ({
  abortController: { current: null },
  landingController: { current: null },
  playController: { current: null },
  sceneImageAbort: { current: null },
  runningTurn: { current: null },
  reroll: { current: null },
  choicesReroll: { current: null },
  choicesHeld: { current: false },
  entityOffer: { current: NO_ENTITY_OFFER },
});
