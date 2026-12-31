import { createSliceStore, type SliceStore } from '@/lib/sliceStore';
import type { LookStats, LookTraits } from '@/lib/avatarLook';
import type { SoundValue } from '@/lib/mediaSounds';
import type { ModifierCalloutView } from '@/components/game/modifiers/types';
import type { BodyPicks } from '@/lib/bodies';
import type { BackgroundPassKind } from '@/lib/backgroundPassQueue/backgroundPassQueue';
import type { LiveQuotes } from '@/lib/coref/streamingQuotes';
import { NO_SHOWS, type ScriptImageTell } from '@/lib/scriptTells';
import type { BandCounts } from '@/lib/turnBanding';
import type { AiRequestRecord } from '@/lib/aiContext/requestRecord';
import type { AIRequestType, GameLocation, ImageAttachment, TraitsPanelView } from '@/types';

/** A slash-command preview's choices: the list so far, and whether its scripted turn has ended. */
export interface CommandChoices {
  list: string[];
  settled: boolean;
}

/** Chunks of a read-aloud generation done, out of the total. */
export type TTSProgress = { done: number; total: number };

const NO_LOOK_STATS: LookStats = { stats: [], authored: [] };

/** One turn of the AI-context viewer: the action and every request captured for it. A narration request carries
 *  its dictionary activation, so the viewer marks real matches even on turns whose live state has moved on. */
export interface DebugTurn {
  action: string;
  requests: AiRequestRecord[];
  /** Ties this turn to its assistant message, so the viewer can show its memory digest. */
  turnId?: string;
  /** A regenerate of the same action superseded this turn. */
  regenerated?: boolean;
  /** A rollback to an earlier page discarded this turn. */
  pruned?: boolean;
  /** A Stop ended this turn before any narration landed. */
  aborted?: boolean;
}

/** One mounted game's UI state as named slices: what the panels show that no save records (ADR-0023). */
export interface GameViewState {
  /** Which picture of each entity's gallery is on screen, by entity id. A load resets it to the save's. */
  entityImageIndex: Record<string, number>;
  /** The same for each location's backdrop, by location id. */
  locationImageIndex: Record<string, number>;
  /** The images waiting in the action box. */
  pendingAttachments: ImageAttachment[];
  activeTab: string;
  /** An entity id, null for (None), undefined before any pick. */
  selectedEntityId: string | null | undefined;
  /** The Traits tab's arrangement, kept out of the panel because the panel unmounts with its tab. */
  traitsView: TraitsPanelView;
  /** The player's stats that drive the played Avatar, on the turn on screen. */
  playerLookStats: LookStats;
  /** Each entity's stats switched on or off under its own traits, on the turn on screen, by entity id. */
  viewEntityStatEnabled: Readonly<Record<string, Record<string, boolean>>>;
  /** Each entity's own active traits for its Avatar, on the turn on screen, by entity id. */
  viewEntityLookTraits: Readonly<Record<string, LookTraits>>;
  /** The ambient sound of the location on screen. */
  ambientSound: SoundValue;
  isFlashing: boolean;
  isEditMode: boolean;
  playerInput: string;
  /** True only while the narration streams into the reveal; `isWaitingForAI` spans the whole turn. */
  isRevealingNarration: boolean;
  /** False from a turn's start until its narration's last word has faded in. */
  narrationSettled: boolean;
  /** The page the player paged back to; null follows the latest turn. */
  userPage: number | null;
  /** The save the player is "in": the Save dialog's prefill. */
  lastSaveName: string;
  /** Successful save loads, so the view settles once per load. */
  saveLoads: number;
  /** True from a load until its turns have their character ids; new turns, re-rolls and the background passes wait. */
  idsPending: boolean;
  /** Turns whose snapshot has committed this session; a save load does not count. */
  committedTurns: number;
  /** Sent turns that landed this session; a re-roll, a stopped turn and a save load do not count. */
  landedTurns: number;
  // Read-aloud playback, written by the engine.
  ttsPosition: number;
  ttsDuration: number;
  ttsPaused: boolean;
  ttsEnded: boolean;
  /** Sentence at the playhead, -1 when no audio. */
  ttsActiveSentenceIndex: number;
  /** Spoken (markdown-stripped) text per sentence index. */
  ttsSentenceTexts: string[];
  /** Which half of the scene pipeline is running, or null. */
  sceneImageJob: 'tags' | 'image' | null;
  sceneImageProgress: number | null;
  /** The provider's live in-progress frame. */
  sceneImagePreview: string | null;
  /** The sent turn's id while it runs, before its narration is in the history. */
  liveTurnId: string | undefined;
  /** The running reply's During AI Output images, until the reply lands. */
  liveShows: readonly ScriptImageTell[];
  /** The live turn's quotes read while it streams. */
  liveQuotes: LiveQuotes | null;
  /** True once a turn's choices are ready, ahead of the turn's end. */
  choicesReady: boolean;
  aiRequestType: AIRequestType | null;
  /** The Tool lookups of the running turn's rounds. */
  toolLookups: readonly (readonly string[])[];
  /** The characters in the last prompt the narration sent. */
  lastPromptChars: number;
  /** The memory bar's reading; null before the first. */
  memoryReading: MemoryReading | null;
  /** Whether a slash command's preview is on show. */
  commandPreview: boolean;
  /** The preview's choices, or null when it shows narration only. */
  commandChoices: CommandChoices | null;
  /** Changes per preview run. */
  commandRunId: number;
  /** The place the AI offered to move the player to. */
  suggestedLocation: GameLocation | null;
  /** The read-aloud model's load, generation and progress. */
  voiceLoaded: boolean;
  voiceGenerating: boolean;
  voiceProgress: TTSProgress | null;
  /** Whether an Action List run is going; null until the game's runner exists. */
  listBusy: boolean | null;
  /** The background passes running. */
  passesRunning: ReadonlySet<BackgroundPassKind>;
  /** Whether the AI setup gate is due; null until the AI's reach is known. */
  aiGateDue: boolean | null;
  /** The stat callouts in view, by stat row. */
  statCallouts: ReadonlyMap<string, ModifierCalloutView>;
  /** Each owner's winning Body Modifier pick, as the live game stands. */
  bodyPicks: BodyPicks;
  /** The ids the mention cards offer a pick list before a turn's own narrowing. */
  mentionPickBase: ReadonlySet<string>;
  /** The AI-context viewer's turns, the last 50. */
  debugTurns: DebugTurn[];
  /** What the AI context dialog's reader set, kept across closing it. Only the dialog body reads or writes it. */
  aiContextView: AiContextViewState;
  /** The right rail's tabs whose view changed while out of sight. */
  rightDots: ReadonlySet<string>;
  /** The turns whose sent actions line is open in Chat. It outlives the narration list's remounts. */
  openSentLists: ReadonlySet<string>;
  /** The tab the open right panel or drawer shows. */
  shownRightTab: string | null;
  /** Whether the right rail takes dots: the side is collapsed on a desktop layout. */
  dotsWatching: boolean;
}

/** The AI context dialog's own controls. */
export interface AiContextViewState {
  search: string;
  /** 1-based page, an index into the visible turns. */
  page: number;
  /** The visible turn count and newest turn id the page last followed. */
  pagedTo: string;
  collapsed: Record<string | number, boolean>;
  highlightMode: 'dictionary' | 'hydrations';
  disabledHighlights: Record<string, boolean>;
  disabledHydrations: Record<string, boolean>;
  /** Hides the regenerated, rolled-back and aborted turns. */
  currentContextOnly: boolean;
}

/** What the memory bar shows: the history numbers hold while a turn runs; the window and the reserve stay live. */
export interface MemoryReading {
  promptTokens: number;
  /** Messages the trimmed history kept. */
  trimmedLength: number;
  bandCounts: BandCounts | null;
  historyTokens: number;
  contextWindow: number;
  reserveTokens: number;
}

const NO_PASSES: ReadonlySet<BackgroundPassKind> = new Set();
const NO_DOTS: ReadonlySet<string> = new Set();

export type GameViewStore = SliceStore<GameViewState>;

/** A game view that has shown nothing yet. */
export const emptyGameView = (): GameViewState => ({
  entityImageIndex: {},
  locationImageIndex: {},
  pendingAttachments: [],
  // eslint-disable-next-line i18next/no-literal-string -- a tab id
  activeTab: 'stats',
  selectedEntityId: undefined,
  traitsView: { query: '', keys: null, open: new Set(), openDisabled: new Set(), expanded: new Set() },
  playerLookStats: NO_LOOK_STATS,
  viewEntityStatEnabled: {},
  viewEntityLookTraits: {},
  ambientSound: null,
  isFlashing: false,
  isEditMode: false,
  playerInput: '',
  isRevealingNarration: false,
  narrationSettled: true,
  userPage: null,
  lastSaveName: '',
  saveLoads: 0,
  idsPending: false,
  committedTurns: 0,
  landedTurns: 0,
  ttsPosition: 0,
  ttsDuration: 0,
  ttsPaused: true,
  ttsEnded: false,
  ttsActiveSentenceIndex: -1,
  ttsSentenceTexts: [],
  sceneImageJob: null,
  sceneImageProgress: null,
  sceneImagePreview: null,
  liveTurnId: undefined,
  liveShows: NO_SHOWS,
  liveQuotes: null,
  choicesReady: false,
  aiRequestType: null,
  toolLookups: [],
  lastPromptChars: 0,
  memoryReading: null,
  commandPreview: false,
  commandChoices: null,
  commandRunId: 0,
  suggestedLocation: null,
  voiceLoaded: false,
  voiceGenerating: false,
  voiceProgress: null,
  listBusy: null,
  passesRunning: NO_PASSES,
  aiGateDue: null,
  statCallouts: new Map(),
  bodyPicks: {},
  mentionPickBase: new Set(),
  openSentLists: new Set(),
  debugTurns: [],
  aiContextView: {
    search: '', page: 1, pagedTo: '', collapsed: {}, highlightMode: 'dictionary',
    disabledHighlights: {}, disabledHydrations: {}, currentContextOnly: true,
  },
  rightDots: NO_DOTS,
  shownRightTab: null,
  dotsWatching: false,
});

/** One mounted game's UI store. */
export const createGameViewStore = (initial: GameViewState = emptyGameView()): GameViewStore => createSliceStore(initial);
