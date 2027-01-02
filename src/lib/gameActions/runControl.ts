import type { Named } from '@/lib/characterIds';
import type { ActionSnapshot, ListedAction, SentActionMap } from '@/lib/actionList';
import { NO_ENTITY_OFFER, type EntityMoveOffer } from '@/lib/entityFollowing';
import type { CastNames } from '@/lib/castNames';
import type { OldNames } from '@/lib/oldNames';
import type { DirectorCastMember } from '@/lib/stagedPlanning';
import type { DrawnOpening } from '@/lib/openings';
import type { DictionaryDebug } from '@/lib/turnPipeline/narrationPrompt';
import type { DraftLanding } from '@/lib/turnPipeline/landTarget';
import type { RunningTurn } from '@/lib/turnPipeline/runningTurn';
import type { StatRerollHandle } from '@/lib/turnPipeline/turnReplay';
import type { EntityHides, ImageAttachment } from '@/types';
import { createOutsideActions, type OutsideActions } from './outsideActions';

/** A queued scene image click: the turn to draw and how. */
export interface PendingSceneImage { turnId: string; tags?: string; tagsOnly?: boolean }

/** The sent turn's live list, sent lists, box contents and Hides from before its send, which come back if it never lands. */
export interface UnlandedList {
  turnId: string;
  list: ListedAction<ActionSnapshot>[];
  sent: SentActionMap<ActionSnapshot>;
  box: { text: string; images: ImageAttachment[] } | null;
  hides?: Readonly<EntityHides>;
}

/** What one playthrough remembers about its openings. Session state only, so a save never carries it. */
export interface OpeningSession {
  /** The row drawn last, its text unresolved. */
  drawn: DrawnOpening | null;
  /** Shown-list keys, newest last, so a page-one regenerate draws an opening not yet seen. */
  shown: string[];
  /** The Opening Action the legacy "START GAME" sentinel stands for when the draw was a narration. */
  cue: DrawnOpening | null;
  /** Where a new game started. Null on a loaded save, which reads it off the stored page one. */
  startLocationId: string | null;
}

export const newOpeningSession = (): OpeningSession => ({
  drawn: null, shown: [], cue: null, startLocationId: null,
});

/** The names a dropped turn gave its characters, and the history that stands without it. */
export interface ReplacedNames {
  names: readonly Named[];
  length: number;
  lastTurnId?: string;
  /** Aborted once another playthrough took this one's place. */
  signal: AbortSignal;
}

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
  /** The running stat re-roll's draft, while it is open. */
  rerollDraft: Handle<DraftLanding | null>;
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
  /** The scene list's inputs for this turn's narration: the planner cast, the prior narration, the hidden ids and the names. */
  sceneListContext: Handle<{ cast: DirectorCastMember[] | null; prior: string; hidden?: readonly string[]; names?: CastNames; old?: OldNames }>;
  /** The running turn's id, stamped into its assistant message. */
  currentTurnId: Handle<string>;
  /** The slash-command preview's pending replay step. */
  commandTimer: Handle<ReturnType<typeof setTimeout> | null>;
  /** Bumped per command run, so a stopped run's pending drain cannot commit into the next one. */
  commandRun: Handle<number>;
  /** The sent turn's list and box, until the cleanup between turns sees whether it landed. */
  unlandedList: Handle<UnlandedList | null>;
  /** The sent turn whose landing clears Redo. */
  redoTurn: Handle<string | null>;
  /** Bumped when a listed action is undone, so item runs it started land nothing. */
  itemRunGeneration: Handle<number>;
  /** The turn a `player.tell` belongs to while a sent turn runs; between turns a tell joins the latest one (Q53). */
  tellTurn: Handle<string | null>;
  /** The running turn's user message is in the history. */
  userTurnAdded: Handle<boolean>;
  /** The opening text the player last sent, which a regenerate of page one puts back in the box. */
  openingAction: Handle<string>;
  /** The names a re-rolled turn gave, for the send that takes its place. */
  replacedNames: Handle<ReplacedNames | null>;
  /** By turn id, the replaced names that a re-rolled turn was read with. */
  keptNames: Handle<Map<string, readonly Named[]>>;
  /** The playthrough's openings: a new game draws at seed, a loaded save on first need. */
  openingSession: Handle<OpeningSession>;
  /** The panel actions that wait while a Script Landing runs (Q6). */
  outsideActions: OutsideActions;
}

/** The play's end signal. Work captures it at its start and lands nothing after a loaded save replaced the play. */
export const playSignalOf = (run: Pick<RunControl, 'playController'>): AbortSignal =>
  (run.playController.current ??= new AbortController()).signal;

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
  rerollDraft: { current: null },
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
  unlandedList: { current: null },
  redoTurn: { current: null },
  itemRunGeneration: { current: 0 },
  tellTurn: { current: null },
  userTurnAdded: { current: false },
  openingAction: { current: '' },
  replacedNames: { current: null },
  keptNames: { current: new Map() },
  openingSession: { current: newOpeningSession() },
  outsideActions: createOutsideActions(),
});
