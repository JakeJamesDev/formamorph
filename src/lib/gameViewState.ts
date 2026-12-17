import { createSliceStore, type SliceStore } from '@/lib/sliceStore';
import type { LookStats, LookTraits } from '@/lib/avatarLook';
import type { SoundValue } from '@/lib/mediaSounds';
import type { ImageAttachment, TraitsPanelView } from '@/types';

const NO_LOOK_STATS: LookStats = { stats: [], authored: [] };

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
  /** Turns whose snapshot has committed this session; a save load does not count. */
  committedTurns: number;
  // Read-aloud playback, written by the engine.
  ttsPosition: number;
  ttsDuration: number;
  ttsPaused: boolean;
  ttsEnded: boolean;
  /** Sentence at the playhead, -1 when no audio. */
  ttsActiveSentenceIndex: number;
  /** Spoken (markdown-stripped) text per sentence index. */
  ttsSentenceTexts: string[];
}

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
  committedTurns: 0,
  ttsPosition: 0,
  ttsDuration: 0,
  ttsPaused: true,
  ttsEnded: false,
  ttsActiveSentenceIndex: -1,
  ttsSentenceTexts: [],
});

/** One mounted game's UI store. */
export const createGameViewStore = (initial: GameViewState = emptyGameView()): GameViewStore => createSliceStore(initial);
