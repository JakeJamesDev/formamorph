import { NO_ENTITY_OFFER, type EntityMoveOffer } from '@/lib/entityFollowing';
import type { DirectorCastMember } from '@/lib/stagedPlanning';
import type { DictionaryDebug } from '@/lib/turnPipeline/narrationPrompt';
import type { RunningTurn } from '@/lib/turnPipeline/runningTurn';
import type { StatRerollHandle } from '@/lib/turnPipeline/turnReplay';

/** A queued scene image click: the turn to draw and how. */
export interface PendingSceneImage { turnId: string; tags?: string; tagsOnly?: boolean }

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
  /** A scene image click made while a turn runs, replayed once the turn ends. */
  pendingSceneImage: Handle<PendingSceneImage | null>;
  /** Image tags derived for a subject the author never tagged, by entity or location id. One game's guesses. */
  derivedSceneTags: Handle<Map<string, string>>;
  /** The shipped tag vocabulary, loaded on the first tag pass. */
  knownSceneTags: Handle<ReadonlySet<string> | null>;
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
  /** Counts turn starts, so a late reveal of an older turn lands nothing. */
  turnSeq: Handle<number>;
  /** The turn end being landed: its turn and the promise the second caller awaits. */
  landing: Handle<{ turn: number; landed: Promise<void> } | null>;
  /** The world's After the AI scripts may change this turn's choices, so the narration does not release them. */
  choicesScripted: Handle<boolean>;
  /** The latest streamed choices, held until the turn end lands. */
  heldChoices: Handle<string[] | null>;
  /** The turn's reasoning and think time, which the committed turn stores. */
  turnReasoning: Handle<{ text: string; ms: number }>;
  /** The turn's dictionary activation, which the narration request's capture carries. */
  pendingDictionaryDebug: Handle<DictionaryDebug | null>;
  /** The scene list's inputs for this turn's narration: the planner cast, the prior narration, the hidden ids. */
  sceneListContext: Handle<{ cast: DirectorCastMember[] | null; prior: string; hidden?: readonly string[] }>;
  /** The running turn's id, stamped into its assistant message. */
  currentTurnId: Handle<string>;
  /** The slash-command preview's pending replay step. */
  commandTimer: Handle<ReturnType<typeof setTimeout> | null>;
  /** Bumped per command run, so a stopped run's pending drain cannot commit into the next one. */
  commandRun: Handle<number>;
}

export const createRunControl = (): RunControl => ({
  abortController: { current: null },
  landingController: { current: null },
  playController: { current: null },
  sceneImageAbort: { current: null },
  pendingSceneImage: { current: null },
  derivedSceneTags: { current: new Map() },
  knownSceneTags: { current: null },
  runningTurn: { current: null },
  reroll: { current: null },
  choicesReroll: { current: null },
  choicesHeld: { current: false },
  entityOffer: { current: NO_ENTITY_OFFER },
  turnSeq: { current: 0 },
  landing: { current: null },
  choicesScripted: { current: false },
  heldChoices: { current: null },
  turnReasoning: { current: { text: '', ms: 0 } },
  pendingDictionaryDebug: { current: null },
  sceneListContext: { current: { cast: null, prior: '' } },
  currentTurnId: { current: '' },
  commandTimer: { current: null },
  commandRun: { current: 0 },
});
