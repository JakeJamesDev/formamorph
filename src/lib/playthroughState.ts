import { NO_LORE_TOGGLES } from '@/lib/loreToggles';
import { NO_WORLD_OPTION_VALUES } from '@/lib/worldOptions';
import { NO_HIDES } from '@/lib/entityHides';
import { NO_ITEM_REDOS, type ItemRedos } from '@/lib/inventory/edit';
import { createSliceStore, type SliceStore } from '@/lib/sliceStore';
import type { SceneImageMap } from '@/lib/sceneImages';
import type { StrangerLabels } from '@/lib/locationContext';
import type { AttachmentMap } from '@/lib/actionAttachments';
import type { TellMap } from '@/lib/scriptTells';
import type { MentionReadingMap } from '@/lib/coref/mentionReadings';
import type { MentionCorrectionMap } from '@/lib/coref/mentionCorrections';
import type { ActionSnapshot, ListedAction, SentActionMap } from '@/lib/actionList';
import type { AppliedTraitValues } from '@/lib/traitRuntime';
import type { MemoryPinMap } from '@/lib/milestoneMemory';
import type { MemoryNote } from '@/lib/memoryOverrides';
import type { TurnTextEdits } from '@/lib/turnTextEdits';
import type { OpeningKey } from '@/lib/drawnOpening';
import type { WorldWrites } from '@/lib/statCodeExecutor';
import type { PlayerChanges } from '@/lib/scriptMemory';
import { NO_STAT_DELTAS, type StatDeltaState } from '@/lib/statDeltaState';
import type { TraitCascade } from '@/lib/cascadeReason';
import type {
  BodyRuntime, CascadeOffTraitIds, CharacterData, ChatMessage, Choice, CodePins, Dictionary, DiscoveredEntity, EntityHides,
  EntityPositions, EntityStatValues, EntityVisualPreference, GameLocation, GameState, GenericStates, ItemEffectLedger, ItemInstance,
  LogEntry, LoreToggles, MediaOverrides, ModifierLedger, OpeningPlacement, OpeningRecord, OwnedTraitStates, PersonaRef, PlayerStat, RuntimeItem,
  SceneEntity, SkillCooldowns, SupporterCopyMarker, Trait, UniqueStates, WeatherKind, WorldOptionValues,
} from '@/types';

// Shared empties: a slice reset to one keeps its identity, so effects that depend on it stay still.
export const NO_CODE_PINS: CodePins = {};
export const NO_SKILL_COOLDOWNS: SkillCooldowns = {};
export const NO_MEDIA_OVERRIDES: MediaOverrides = {};
export const NO_ITEM_INSTANCES: readonly ItemInstance[] = [];
export const NO_ITEM_EFFECTS: ItemEffectLedger = {};
export const NO_BODIES: BodyRuntime = {};
export const NO_RUNTIME_ITEMS: readonly RuntimeItem[] = [];
/** The live Modifier ledger of a playthrough that holds none. */
export const NO_MODIFIERS: ModifierLedger = {};
/** The record of a playthrough that has none. */
export const NO_OPENING_RECORD: OpeningRecord = {};
/** No share of the runs before the AI on the bars. */
export const NO_BOX_SHARE: Readonly<Record<string, number>> = {};

/** One playthrough's runtime state as named slices. The spec's slice table classes each one. */
export interface PlaythroughState {
  // Saved state.
  characterData: CharacterData | null;
  visibleEntities: SceneEntity[];
  discoveredEntities: DiscoveredEntity[];
  /** Names the player deleted from the discovered cast; blocks re-discovery via every path. */
  suppressedCharacterNames: string[];
  logEntries: LogEntry[];
  gameTime: number;
  /** Null until the opening-time pass answers, and for a game that started without it. */
  startHour: number | null;
  weather: WeatherKind;
  playerStartLocationId: string | undefined;
  openingPlacement: OpeningPlacement | undefined;
  currentLocation: GameLocation | null;
  globalStats: PlayerStat[];
  globalTraits: Trait[];
  /** Chosen traits the player switched off mid-play, as ids, so `globalTraits` stays the full chosen set. */
  disabledTraitIds: string[];
  /** What each active trait's stat changes moved, so switching one off gives back what it took. */
  appliedTraitValues: AppliedTraitValues;
  cascadeOffTraitIds: CascadeOffTraitIds;
  ownedTraits: OwnedTraitStates;
  entityStats: EntityStatValues;
  /** Where each world Unique entity stands. */
  entityPositions: EntityPositions;
  /** The position engine's state per Unique entity, runtime characters included. */
  uniqueStates: UniqueStates;
  /** The position engine's state per Generic entity, one record per Start. */
  genericStates: GenericStates;
  entityHides: Readonly<EntityHides>;
  metEntities: readonly string[];
  /** Null: a save from before the record, read at the next persona switch. */
  seededOwnerIds: readonly string[] | null;
  playedLibraryPersonaIds: readonly string[];
  strangerAliases: StrangerLabels;
  codePins: CodePins;
  loreToggles: LoreToggles;
  mediaOverrides: MediaOverrides;
  worldOptionValues: WorldOptionValues;
  itemInstances: readonly ItemInstance[];
  /** What item effects have applied, beside the Item Instances they follow. */
  itemEffects: ItemEffectLedger;
  modifiers: ModifierLedger;
  /** When each holder can use each Skill again. */
  skillCooldowns: SkillCooldowns;
  bodies: BodyRuntime;
  /** The items the Inventory pass made, which runtime Item Instances point at. */
  runtimeItems: readonly RuntimeItem[];
  choices: Choice[];
  isGameStarted: boolean;
  fullMessageHistory: ChatMessage[];
  gameStates: GameState[];
  playerNotes: string;
  // Per-save values.
  /** The dictionary set chosen at world entry or restored from a save. */
  runtimeDictionaries: Dictionary[];
  /** The Supporter Copy marker a loaded save carried. */
  carriedSupporterCopy: SupporterCopyMarker | null;
  /** Player pins by turn id: 'keep' brings back a dropped digest, 'drop' removes a kept one. */
  memoryPins: MemoryPinMap;
  /** Which of an entity's two pictures the player would rather open on; undo leaves it. */
  entityVisualPreference: EntityVisualPreference;
  /** Who the player plays; undo leaves it. */
  personaRef: PersonaRef | undefined;
  /** The player's changes to AI-written turn text; the turn's own text stays as written. */
  turnTextEdits: TurnTextEdits;
  memoryNotes: MemoryNote[];
  /** Scene images by turn id, beside the history so no walk of the messages parses them. */
  sceneImages: SceneImageMap;
  /** The images each sent action carried, by turn id, beside the history like scene images. */
  actionAttachments: AttachmentMap;
  /** What scripts told the player, by turn id, beside the history so no request carries it. */
  scriptTells: TellMap;
  /** Each turn's Mention Reading, by turn id. */
  mentionReadings: MentionReadingMap;
  /** The player's corrections to those readings, by turn id. */
  mentionCorrections: MentionCorrectionMap;
  /** The player's panel actions since the last turn, each with the state from just before it. */
  actionList: ListedAction<ActionSnapshot>[];
  /** The list each turn was sent with, by turn id; only the newest keeps its snapshots. */
  sentActions: SentActionMap<ActionSnapshot>;
  /** The opening turn's `turn.action`; null until a playthrough opens, and on a save that lacks it. */
  openingAction: string | null;
  /** The Drawn Opening's key; null for the default opening. */
  drawnOpening: OpeningKey | null;
  /** What the cast's opening places and every Skill Use's roll come from; null until a playthrough opens. */
  playthroughSeed: string | null;
  /** The setup picks and the state from before page one; no restore of a turn touches it. */
  openingRecord: OpeningRecord;
  // Unsaved runtime state.
  /** The memories the last real turn sent as its digest band. */
  contextMemoryIds: string[];
  /** The memories the last real turn sent as full prose. */
  rehydratedMemoryIds: string[];
  /** The entity stats as this turn found them, which the turn's entity deltas count from. */
  entityStatBaseline: EntityStatValues;
  /** The item edits undone from the Action List, which the item's popup can redo. */
  itemRedos: ItemRedos;
  isWaitingForAI: boolean;
  /** The writes of runs that ended while a turn ran, which land on the latest turn once it ends. */
  heldWrites: WorldWrites | undefined;
  /** What the player changed under the stat re-roll the held writes came from. */
  heldChanges: PlayerChanges | undefined;
  /** The bar deltas: the change chips and the held and draining bands. */
  statDeltas: StatDeltaState;
  /** What the turn's runs before the AI moved on the bars, which the commit lays over the bar deltas again. */
  beforeBoxShare: Readonly<Record<string, number>>;
  /** The banner naming what the last settle or selection turned off; null when none shows. */
  traitCascade: TraitCascade | null;
  /** The story time an Effect application starts at, while a landing sets one; null reads the clock (R31). */
  effectTime: number | null;
  /** Every runtime character id seen this session, so a follower write tells their positions from the world entities'. */
  runtimeCharacterIds: readonly string[];
  /** The offer's Go taken while its turn still commits: `pending` from the offer to the commit, `to` once Go lands. */
  earlyGo: EarlyGo;
}

/** The move offer's Go while its turn still commits. */
export interface EarlyGo {
  pending: boolean;
  to?: GameLocation;
}

/** No Go waits on a commit. */
export const NO_EARLY_GO: EarlyGo = { pending: false };

/** A new playthrough's state, before a start or a load writes it. */
export const emptyPlaythrough = (): PlaythroughState => ({
  characterData: null,
  visibleEntities: [],
  discoveredEntities: [],
  suppressedCharacterNames: [],
  logEntries: [],
  gameTime: 0,
  startHour: null,
  weather: 'clear',
  playerStartLocationId: undefined,
  openingPlacement: undefined,
  currentLocation: null,
  globalStats: [],
  globalTraits: [],
  disabledTraitIds: [],
  appliedTraitValues: {},
  cascadeOffTraitIds: {},
  ownedTraits: {},
  entityStats: {},
  entityPositions: {},
  uniqueStates: {},
  genericStates: {},
  entityHides: NO_HIDES,
  metEntities: [],
  seededOwnerIds: null,
  playedLibraryPersonaIds: [],
  strangerAliases: {},
  codePins: NO_CODE_PINS,
  loreToggles: NO_LORE_TOGGLES,
  mediaOverrides: NO_MEDIA_OVERRIDES,
  worldOptionValues: NO_WORLD_OPTION_VALUES,
  itemInstances: NO_ITEM_INSTANCES,
  itemEffects: NO_ITEM_EFFECTS,
  modifiers: NO_MODIFIERS,
  skillCooldowns: NO_SKILL_COOLDOWNS,
  bodies: NO_BODIES,
  runtimeItems: NO_RUNTIME_ITEMS,
  choices: [],
  isGameStarted: false,
  fullMessageHistory: [],
  gameStates: [],
  playerNotes: '',
  runtimeDictionaries: [],
  carriedSupporterCopy: null,
  memoryPins: {},
  entityVisualPreference: {},
  personaRef: undefined,
  turnTextEdits: {},
  memoryNotes: [],
  sceneImages: {},
  actionAttachments: {},
  scriptTells: {},
  mentionReadings: {},
  mentionCorrections: {},
  actionList: [],
  sentActions: {},
  openingAction: null,
  drawnOpening: null,
  playthroughSeed: null,
  openingRecord: NO_OPENING_RECORD,
  contextMemoryIds: [],
  rehydratedMemoryIds: [],
  entityStatBaseline: {},
  itemRedos: NO_ITEM_REDOS,
  isWaitingForAI: false,
  heldWrites: undefined,
  heldChanges: undefined,
  statDeltas: NO_STAT_DELTAS,
  beforeBoxShare: NO_BOX_SHARE,
  traitCascade: null,
  effectTime: null,
  runtimeCharacterIds: [],
  earlyGo: NO_EARLY_GO,
});

export type PlaythroughStore = SliceStore<PlaythroughState>;

/** One playthrough's store, for one mounted game, test or Test Bench run. */
export const createPlaythroughStore = (initial: PlaythroughState = emptyPlaythrough()): PlaythroughStore => createSliceStore(initial);
