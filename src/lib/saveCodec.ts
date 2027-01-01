// The Save Codec: playthrough values in, a save record out, and a stored record back to a playthrough fitted to the
// open world. It reads no clock, makes no id and calls no storage.

import { NO_STAT_DELTAS } from '@/lib/statDeltaState';
import {
  isActionSnapshot, mapLiveSnapshots, mapSentSnapshots, restoreLive, restoreSent, type ActionSnapshot,
} from './actionList';
import { pageTurnId, restoreAttachments } from './actionAttachments';
import { lockedFormat } from './contentFormat';
import { restoreMentionCorrections } from './coref/mentionCorrections';
import { restoreMentionReadings } from './coref/mentionReadings';
import { readOpeningKey } from './drawnOpening';
import { readOpeningRecord } from './openingRecord';
import { convertTimedRows } from './effectMigration';
import { runtimePositions, withRuntimePositions } from './entityFollowing';
import { castCourses, type RoutineEntity } from './entityKind';
import { positionedCast } from './entityPresence';
import { backfillGameStateEntityStats, entityStatDeltas, withoutEntityCodeBounds } from './entityStats';
import { storyMinute } from './gameClock';
import { migrateGlobalFields, savedCascadeOff } from './globalSaveFields';
import { hasAnyGate } from './inPlayGates';
import { withoutTraitGrants } from './grantRows';
import { settleHeldItems, withoutOrphanInstances, type OwnerStatTraits } from './inventory';
import { NO_ITEM_REDOS } from './inventory/edit';
import { parseRuntimeItems } from './items';
import { remapChosenVrm } from './legacyVrm';
import { heldEntityIds, withHeldOwners } from './ownedTraitState';
import { emptyPlaythrough, NO_BOX_SHARE, NO_EARLY_GO, NO_MODIFIERS, NO_OPENING_RECORD, type PlaythroughState } from './playthroughState';
import type { SliceAccess } from './sliceStore';
import { unpackSave } from './savePack';
import { positionWorld, reconcileBook } from './positionPlay';
import { restoreTells } from './scriptTells';
import { normalizeVisibleEntities } from './sceneEntities';
import { backfillGameStateStats, refreshGameStateBindings } from './statBackfill';
import { appliedValuesOf, withTraitCopies, withoutTraitCopies } from './traitCopies';
import { activeTraits, recoverStatBases, type AppliedTraitValues } from './traitRuntime';
import { pageOneLocationId } from './turnDigest';
import { regenerateState } from './turnHistory';
import { OPENING_STAND_IN } from './turnPipeline/turnPasses';
import {
  APP_VERSION, isSaveEnvelope, migrateLegacySaveState, migrateSave, migrateSnapshotAiMax, migrateSnapshotTraitRows, stripSnapshotHistory,
} from './version';
import { isWeatherKind, savedWeather } from './weather';
import type {
  Connection, Dictionary, Effect, Entity, GameLocation, GameState, ImageAttachment, Item, ModifierLedger, OpeningBefore, OpeningRecord,
  PersonaRef, PlaceholderRolls, PlayerStat, SaveObject, SaveRecord, SceneEntity, Stat, StatGroup, SupporterCopyMarker, WeatherKind, WorldVrmStore,
} from '@/types';

/** What a snapshot takes from outside the store. */
export interface SnapshotMoment {
  /** ISO time the snapshot is stamped with. */
  timestamp: string;
  /** The gameplay text store's content. */
  gameplayText: string;
  /** The history page on show; the snapshot records the state before it. */
  currentPage: number;
}

/** The per-save slices a save writes beside its states. */
const PER_SAVE_SLICES = [
  'runtimeDictionaries', 'memoryPins', 'entityVisualPreference', 'personaRef', 'turnTextEdits', 'memoryNotes',
  'sceneImages', 'actionAttachments', 'scriptTells', 'mentionReadings', 'mentionCorrections', 'sentActions', 'actionList', 'openingAction',
  'drawnOpening', 'playthroughSeed', 'openingRecord',
] as const satisfies readonly (keyof PlaythroughState)[];

/** The values a save holds beside its states: the store's per-save slices and the session's placeholder rolls. */
export type PerSaveValues = Pick<PlaythroughState, (typeof PER_SAVE_SLICES)[number]> & { placeholderRolls: PlaceholderRolls };

/** `keys` of `values`, each as it is. */
const pick = <S extends object, K extends keyof S>(values: S, keys: readonly K[]): Pick<S, K> =>
  Object.fromEntries(keys.map((key) => [key, values[key]])) as Pick<S, K>;

/** The per-save values of the store's state `s`. */
export const perSaveOf = (s: Readonly<PlaythroughState>, placeholderRolls: PlaceholderRolls): PerSaveValues =>
  ({ ...pick(s, PER_SAVE_SLICES), placeholderRolls });

// The state snapshot's one field list: the save, the Listed Action projection and the load all read it.

/** What a field loads from beside the saved state. */
interface LoadFrom {
  live: LiveStateValues;
  /** A new playthrough's state, whose value a field the save left out loads as. */
  empty: PlaythroughState;
  locations: readonly GameLocation[];
}

/** One state snapshot field: its entries as the store writes them, and the slices a saved state loads back. */
interface SnapshotField {
  /** Every slice `load` can write. */
  readonly slices: readonly (keyof PlaythroughState)[];
  /** The field's snapshot entries; none when the snapshot leaves it out. */
  readonly save: (s: Readonly<PlaythroughState>, at: SnapshotMoment) => Partial<GameState>;
  /** The loaded slices; a slice it leaves out keeps its live value. */
  readonly load: (state: GameState, from: LoadFrom) => Partial<PlaythroughState>;
}

/** The slices a snapshot key of the same name holds as they are. */
type Mirrored = {
  [K in keyof PlaythroughState & keyof GameState]-?: PlaythroughState[K] extends GameState[K]
    ? (NonNullable<GameState[K]> extends PlaythroughState[K] ? K : never) : never;
}[keyof PlaythroughState & keyof GameState];

const hasKeys = (value: unknown): boolean => Object.keys(value as object).length > 0;

/** The read-only list slices a snapshot key of the same name holds as a copy. */
type CopiedList = {
  [K in keyof PlaythroughState & keyof GameState]-?: PlaythroughState[K] extends readonly (infer T)[]
    ? (T[] extends NonNullable<GameState[K]> ? (NonNullable<GameState[K]> extends PlaythroughState[K] ? K : never) : never) : never;
}[keyof PlaythroughState & keyof GameState];

// A computed key widens to an index signature, so each helper casts its entry once; `Mirrored` checks the types.

/** A field every snapshot holds, loaded as saved. */
const saved = <K extends Mirrored>(slice: K): SnapshotField => ({
  slices: [slice],
  save: (s) => ({ [slice]: s[slice] }) as Partial<GameState>,
  load: (state) => ({ [slice]: state[slice] }) as Partial<PlaythroughState>,
});

/** A field every snapshot holds; a state without it loads the empty value. */
const savedOrEmpty = <K extends Mirrored>(slice: K): SnapshotField => ({
  ...saved(slice),
  load: (state, { empty }) => ({ [slice]: state[slice] ?? empty[slice] }) as Partial<PlaythroughState>,
});

/** A field the snapshot holds only when it is set; a state without it loads the empty value. */
const savedWhenSet = <K extends Mirrored>(slice: K, isSet: (value: PlaythroughState[K]) => boolean = hasKeys): SnapshotField => ({
  ...savedOrEmpty(slice),
  save: (s) => (isSet(s[slice]) ? { [slice]: s[slice] } as Partial<GameState> : {}),
});

/** A list the snapshot holds as a copy when it has entries; a state without it loads the empty value. */
const copiedWhenSet = <K extends CopiedList>(slice: K): SnapshotField => ({
  slices: [slice],
  save: (s) => ((s[slice] as readonly unknown[]).length ? { [slice]: [...(s[slice] as readonly unknown[])] } as Partial<GameState> : {}),
  load: (state, { empty }) => ({ [slice]: state[slice] ?? empty[slice] }) as Partial<PlaythroughState>,
});

/** A field every snapshot holds, loaded as `liveValuesOf` reads it. */
const savedFromLive = <K extends Mirrored & keyof LiveStateValues>(slice: K): SnapshotField => ({
  ...saved(slice),
  load: (_, { live }) => ({ [slice]: live[slice] }) as Partial<PlaythroughState>,
});

/** Snapshot entries no slice loads from. */
const snapshotOnly = (save: SnapshotField['save']): SnapshotField => ({ slices: [], save, load: () => ({}) });

const isSetValue = (value: unknown) => value !== undefined;

const SNAPSHOT_FIELDS: readonly SnapshotField[] = [
  savedFromLive('globalStats'),
  { ...saved('globalTraits'), save: (s) => ({ globalTraits: withoutTraitGrants(s.globalTraits) }) },
  savedWhenSet('disabledTraitIds'),
  {
    slices: ['cascadeOffTraitIds'],
    save: (s) => {
      const cascade = savedCascadeOff(s.cascadeOffTraitIds);
      return cascade ? { cascadeOffTraitIds: cascade } : {};
    },
    load: (state, { empty }) => ({ cascadeOffTraitIds: state.cascadeOffTraitIds ?? empty.cascadeOffTraitIds }),
  },
  savedWhenSet('ownedTraits'),
  {
    // A load starts the turn's entity deltas over.
    slices: ['entityStats', 'entityStatBaseline'],
    save: (s) => (hasKeys(s.entityStats) ? { entityStats: s.entityStats } : {}),
    load: (state, { empty }) => {
      const stats = state.entityStats ?? empty.entityStats;
      return { entityStats: stats, entityStatBaseline: stats };
    },
  },
  savedWhenSet('entityPositions'),
  savedWhenSet('uniqueStates'),
  savedWhenSet('genericStates'),
  {
    slices: ['entityHides'],
    save: (s) => (hasKeys(s.entityHides) ? { entityHides: s.entityHides } : {}),
    load: (state, { empty }) => ({ entityHides: state.entityHides ?? empty.entityHides }),
  },
  copiedWhenSet('metEntities'),
  {
    slices: ['seededOwnerIds'],
    save: (s) => (s.seededOwnerIds ? { seededOwnerIds: [...s.seededOwnerIds] } : {}),
    load: (state, { empty }) => ({ seededOwnerIds: state.seededOwnerIds ?? empty.seededOwnerIds }),
  },
  copiedWhenSet('playedLibraryPersonaIds'),
  {
    slices: ['strangerAliases'],
    save: (s) => (hasKeys(s.strangerAliases) ? { strangerAliases: { ...s.strangerAliases } } : {}),
    load: (state, { empty }) => ({ strangerAliases: state.strangerAliases ?? empty.strangerAliases }),
  },
  snapshotOnly((s) => {
    const changes = entityStatDeltas(s.entityStats, s.entityStatBaseline);
    return hasKeys(changes) ? { entityStatChanges: changes } : {};
  }),
  savedWhenSet('codePins'),
  savedWhenSet('loreToggles'),
  savedWhenSet('mediaOverrides'),
  savedWhenSet('worldOptionValues'),
  copiedWhenSet('itemInstances'),
  copiedWhenSet('runtimeItems'),
  savedWhenSet('itemEffects'),
  {
    // Trait records ride as trait copies in the ledger.
    // eslint-disable-next-line no-restricted-syntax -- a slice name
    slices: ['modifiers', 'appliedTraitValues'],
    save: (s) => {
      const ledger = withTraitCopies(s.modifiers, s.appliedTraitValues);
      return ledger ? { modifiers: ledger } : {};
    },
    load: (_, { live }) => ({ modifiers: live.modifiers, appliedTraitValues: live.appliedTraitValues }),
  },
  savedWhenSet('skillCooldowns'),
  // eslint-disable-next-line no-restricted-syntax -- a slice name
  savedWhenSet('bodies'),
  savedFromLive('visibleEntities'),
  savedOrEmpty('discoveredEntities'),
  savedOrEmpty('suppressedCharacterNames'),
  saved('logEntries'),
  snapshotOnly((_, at) => ({ gameplayText: at.gameplayText })),
  {
    // A location the world lacks keeps the live one.
    slices: ['currentLocation'],
    save: (s) => ({ locationId: s.currentLocation?.id }),
    load: (state, { locations }) => {
      const location = state.locationId ? locations.find((l) => l.id === state.locationId) : undefined;
      return location ? { currentLocation: location } : {};
    },
  },
  saved('gameTime'),
  {
    slices: ['startHour'],
    save: (s) => (s.startHour !== null ? { startHour: s.startHour } : {}),
    load: (state, { empty }) => ({ startHour: state.startHour ?? empty.startHour }),
  },
  {
    // eslint-disable-next-line no-restricted-syntax -- a slice name
    slices: ['weather'],
    save: (s) => {
      const weather = savedWeather(s.weather);
      return weather ? { weather } : {};
    },
    load: (_, { live }) => ({ weather: live.weather }),
  },
  savedWhenSet('playerStartLocationId', isSetValue),
  savedWhenSet('openingPlacement', isSetValue),
  savedOrEmpty('fullMessageHistory'),
  saved('characterData'),
  // eslint-disable-next-line no-restricted-syntax -- a slice name
  saved('choices'),
  saved('isGameStarted'),
  snapshotOnly((_, at) => ({ timestamp: at.timestamp, worldName: null })), // the save record names the world
  savedFromLive('playerNotes'),
  snapshotOnly((_, at) => ({ previousStateIndex: at.currentPage > 1 ? at.currentPage - 2 : null, stateVersion: 2 })),
  {
    // Only a nested legacy state holds rollback states of its own.
    slices: ['gameStates'],
    save: () => ({}),
    load: (state) => (state.gameStates ? { gameStates: state.gameStates } : {}),
  },
];

/** Every slice a saved state loads. */
export const SNAPSHOT_SLICES: readonly (keyof PlaythroughState)[] = SNAPSHOT_FIELDS.flatMap((field) => field.slices);

/** The slices a saved state sets, resolving `locationId` against `locations`. Throws on a state it cannot read. */
export function stateSlicesOf(state: GameState, locations: readonly GameLocation[]): Partial<PlaythroughState> {
  const from: LoadFrom = { live: liveValuesOf(state), empty: emptyPlaythrough(), locations };
  return Object.assign({}, ...SNAPSHOT_FIELDS.map((field) => field.load(state, from))) as Partial<PlaythroughState>;
}

/** The slices a turn restore (rollback, regenerate, undo) leaves live: what the player wrote after the snapshot froze. */
export const KEPT_ON_TURN_RESTORE = [
  // The player's cast edits and deletions; the rewind handlers prune the cast to the surviving turns.
  'discoveredEntities', 'suppressedCharacterNames',
  // The player's post-turn narration and notes edits; the rewind handlers slice the history themselves.
  'fullMessageHistory', 'playerNotes',
  // The look is a viewing preference.
  'characterData',
] as const satisfies readonly (keyof PlaythroughState)[];

/** `state` as the opening record keeps it, sent as `persona`: without what a turn restore leaves live. */
export function openingBeforeOf(state: GameState, persona: PersonaRef | null): OpeningBefore {
  const live: ReadonlySet<string> = new Set(KEPT_ON_TURN_RESTORE);
  return { state: Object.fromEntries(Object.entries(state).filter(([key]) => !live.has(key))) as Omit<GameState, (typeof KEPT_ON_TURN_RESTORE)[number]>, persona };
}

/** The whole state from before page one, its left-out slices taken from `live`. */
export const stateBeforeOpening = (before: OpeningBefore, live: Pick<GameState, (typeof KEPT_ON_TURN_RESTORE)[number]>): GameState =>
  ({ ...pick(live, KEPT_ON_TURN_RESTORE), ...before.state });

/** The recorded state from before page one, with the characters page one did not discover. Null when none was recorded. */
export function stateBeforePageOne(state: Readonly<PlaythroughState>): GameState | null {
  const { before } = state.openingRecord;
  if (!before) return null;
  const turnId = pageTurnId(state.fullMessageHistory, 1);
  const discoveredEntities = state.discoveredEntities.filter((d) => !turnId || d.sourceTurnId !== turnId);
  return stateBeforeOpening(before, { ...state, discoveredEntities, fullMessageHistory: [] });
}

/** The state the turn on `page` was sent from, its listed actions applied; null when the save holds none. */
export const stateAtSend = (state: Readonly<PlaythroughState>, page: number): GameState | null => {
  const turnId = pageTurnId(state.fullMessageHistory, page);
  return (turnId && state.sentActions[turnId]?.after?.state) || regenerateState(state.gameStates, stateBeforePageOne(state), page);
};

/** Writes each of `slices` into `at`, except the `kept` ones. */
export function writeSlices(
  at: Pick<SliceAccess<PlaythroughState>, 'set'>, slices: Partial<PlaythroughState>, kept: readonly (keyof PlaythroughState)[] = [],
): void {
  const skip: ReadonlySet<keyof PlaythroughState> = new Set(kept);
  // A present key holds the slice's own value, so an `undefined` there is one the slice allows.
  const write = <K extends keyof PlaythroughState>(key: K) => at.set(key, slices[key] as PlaythroughState[K]);
  for (const key of Object.keys(slices) as (keyof PlaythroughState)[]) {
    if (!skip.has(key)) write(key);
  }
}

/** The slices a loaded save leaves at their live values. */
export const KEPT_ON_LOAD = [
  // The next real turn sends its own digest band.
  'contextMemoryIds',
  // The next real turn sends its own full-prose memories.
  'rehydratedMemoryIds',
  // The turn under way clears it when it ends.
  'isWaitingForAI',
  // Kept only when the save holds no dictionaries: the entry-seeded set stays.
  'runtimeDictionaries',
  // Kept only when the world lacks the saved location.
  'currentLocation',
  // The banner stays until a settle of the loaded save writes its own, or the player dismisses it.
  'traitCascade',
  // Ids seen this session stay runtime ids, so a later follower write never files them as world entities.
  'runtimeCharacterIds',
] as const satisfies readonly (keyof PlaythroughState)[];

/** Unsaved runtime state a load starts over. Held writes belong to the playthrough they came from. */
const LOAD_RESETS: Pick<PlaythroughState, 'itemRedos' | 'heldWrites' | 'heldChanges' | 'statDeltas' | 'beforeBoxShare' | 'effectTime' | 'earlyGo'> = {
  itemRedos: NO_ITEM_REDOS, heldWrites: undefined, heldChanges: undefined, statDeltas: NO_STAT_DELTAS, beforeBoxShare: NO_BOX_SHARE, effectTime: null,
  // The load aborts the landing that a Go taken during it would join.
  earlyGo: NO_EARLY_GO,
};

/** The per-save slices a load sets, each at its default when the save holds none; the dictionaries apart. */
const LOADED_PER_SAVE = [
  ...PER_SAVE_SLICES.filter((slice): slice is Exclude<(typeof PER_SAVE_SLICES)[number], 'runtimeDictionaries'> => slice !== 'runtimeDictionaries'),
  'carriedSupporterCopy',
] as const;

/** The store's whole state after loading `playthrough` over `live`. Throws on a state it cannot read. */
export function loadedStoreState(
  live: Readonly<PlaythroughState>, { state, rollbackStates, perSave }: LoadedPlaythrough, locations: readonly GameLocation[],
): PlaythroughState {
  return {
    ...pick(live, KEPT_ON_LOAD),
    ...stateSlicesOf(state, locations),
    ...pick(perSave, LOADED_PER_SAVE),
    ...(perSave.runtimeDictionaries && { runtimeDictionaries: perSave.runtimeDictionaries }),
    gameStates: rollbackStates,
    ...LOAD_RESETS,
  } as PlaythroughState; // the slice-coverage test proves every slice is set
}

/** One save write: its record id, its names and how it was asked for. */
export interface SaveWrite {
  id: string;
  name: string;
  worldName: string;
  worldId: string | undefined;
  isAutosave: boolean;
  /** The player asked for scene images on this save; an autosave never carries them. */
  includeSceneImages: boolean;
}

/** The store's state `s` as one state snapshot, with no rollback states: the save's and the Listed Action
 *  projection. Empty fields are left out. */
export function buildStateSnapshot(s: Readonly<PlaythroughState>, at: SnapshotMoment): GameState {
  // The fields' entries in list order; the byte tests pin every required key.
  return Object.assign({}, ...SNAPSHOT_FIELDS.map((field) => field.save(s, at))) as GameState;
}

const historyFree = (snapshot: ActionSnapshot): ActionSnapshot => ({ ...snapshot, state: stripSnapshotHistory(snapshot.state) });

/** The flat-envelope save record of `state`. One flat history at the top; every snapshot under it is stripped of
 *  its own copy. Empty per-save values are left out. */
export function buildSaveRecord(state: GameState, rollbackStates: readonly GameState[], perSave: PerSaveValues, write: SaveWrite): SaveRecord {
  const p = perSave;
  const current: GameState = { ...state, worldName: write.worldName };
  const keepSceneImages = !write.isAutosave && write.includeSceneImages;
  return {
    id: write.id,
    name: write.name,
    worldId: write.worldId,
    messageHistory: current.fullMessageHistory ?? [],
    currentState: stripSnapshotHistory(current),
    stateHistory: rollbackStates.map(stripSnapshotHistory),
    version: APP_VERSION, // a legacy envelope carries numeric 2 (≙ v1.2)
    dictionaries: p.runtimeDictionaries,
    ...(p.placeholderRolls.world || p.placeholderRolls.unique ? { placeholderRolls: p.placeholderRolls } : {}),
    ...(Object.keys(p.memoryPins).length ? { memoryPins: p.memoryPins } : {}),
    ...(Object.keys(p.entityVisualPreference).length ? { entityVisualPreference: p.entityVisualPreference } : {}),
    ...(p.personaRef ? { persona: p.personaRef } : {}),
    ...(Object.keys(p.turnTextEdits).length ? { turnTextEdits: p.turnTextEdits } : {}),
    ...(p.memoryNotes.length ? { memoryNotes: p.memoryNotes } : {}),
    ...(keepSceneImages && Object.keys(p.sceneImages).length ? { sceneImages: p.sceneImages } : {}),
    ...(Object.keys(p.actionAttachments).length ? { actionAttachments: p.actionAttachments } : {}),
    ...(Object.keys(p.scriptTells).length ? { scriptTells: p.scriptTells } : {}),
    ...(Object.keys(p.mentionReadings).length ? { mentionReadings: p.mentionReadings } : {}),
    ...(Object.keys(p.mentionCorrections).length ? { mentionCorrections: p.mentionCorrections } : {}),
    ...(Object.keys(p.sentActions).length ? { sentActions: mapSentSnapshots(p.sentActions, historyFree) } : {}),
    ...(p.actionList.length ? { actionList: mapLiveSnapshots(p.actionList, historyFree) } : {}),
    ...(p.openingAction !== null ? { openingAction: p.openingAction } : {}),
    ...(p.drawnOpening ? { drawnOpening: p.drawnOpening } : {}),
    ...(p.playthroughSeed ? { playthroughSeed: p.playthroughSeed } : {}),
    ...(p.openingRecord.setup || p.openingRecord.before ? { openingRecord: p.openingRecord } : {}),
    ...(write.isAutosave ? { isAutosave: true } : {}),
  };
}

/** The live values a saved state converts to. The state restore takes its other fields as saved. */
export interface LiveStateValues {
  /** Each stat with its bases; a save written before bases recovers them from the traits in force. */
  globalStats: PlayerStat[];
  appliedTraitValues: AppliedTraitValues;
  /** The saved ledger without its trait copies. */
  modifiers: ModifierLedger;
  visibleEntities: SceneEntity[];
  weather: WeatherKind;
  /** The state's notes, else the newest nested state's, else empty. */
  playerNotes: string;
}

/** The live values of the saved `state`. */
export function liveValuesOf(state: GameState): LiveStateValues {
  return {
    globalStats: recoverStatBases(state.globalStats, activeTraits(state.globalTraits, state.disabledTraitIds ?? [])),
    appliedTraitValues: appliedValuesOf(state.modifiers),
    modifiers: withoutTraitCopies(state.modifiers) ?? NO_MODIFIERS,
    visibleEntities: normalizeVisibleEntities(state.visibleEntities),
    weather: isWeatherKind(state.weather) ? state.weather : 'clear',
    playerNotes: notesOf(state),
  };
}

/** The notes of `state`, or of its newest nested state that holds some. */
function notesOf(state: GameState): string {
  if (state.playerNotes !== undefined) return state.playerNotes;
  const newest = [...(state.gameStates ?? [])].reverse().find((s) => s && s.playerNotes !== undefined);
  return newest ? newest.playerNotes : '';
}

// Read

/** An authored entity as the world fit reads it. */
export type FitEntity = RoutineEntity & Pick<Entity, 'locations' | 'customPersona' | 'stats' | 'enabledWhen'>;

/** The open world a save loads against. An absent optional value skips the fit steps that need it. */
export interface SaveWorld {
  locations: readonly GameLocation[];
  worldStats: Stat[];
  /** Given, the fit drops the owned trait state and stats of entities the playthrough no longer holds, backfills
   *  each entity's stats and places the cast. */
  worldEntities?: readonly FitEntity[];
  /** The Avatar store a pre-per-entity-Avatar save's chosen Avatar remaps against. */
  vrmStore?: WorldVrmStore;
  items?: readonly Item[];
  ownerStatTraits?: (state: GameState, persona?: PersonaRef) => OwnerStatTraits;
  connections: readonly Connection[];
  /** The entities the engine places: the In-Play World's. */
  entityOn: (entity: Pick<Entity, 'id'>) => boolean;
  /** The world's effects, which a save's timed item rows become copies of. */
  effects: readonly Effect[];
  /** The stat groups the provider holds, which stat bindings re-read against. */
  statGroups: readonly StatGroup[];
}

/** The stored form of a save record, picked by shape. */
export type StoredForm = { kind: 'locked'; format: number } | { kind: 'envelope'; record: SaveObject } | { kind: 'legacy' };

/** The stored form of `record`. A stamp newer than this app reads locks every form. */
export function storedFormOf(record: unknown): StoredForm {
  const format = lockedFormat('save', record);
  if (format !== undefined) return { kind: 'locked', format };
  return isSaveEnvelope(record) ? { kind: 'envelope', record } : { kind: 'legacy' };
}

/** An imported save file as stored: a flat envelope migrated under its own name and this app's version, else as it is. */
export function importedSaveShape(record: SaveRecord): Omit<SaveRecord, 'id'> {
  const form = storedFormOf(record);
  if (form.kind !== 'envelope') return record;
  return { ...migrateSave(form.record), name: record.name, version: APP_VERSION };
}

/** What a load reports beside the playthrough. */
export type LoadNotice =
  | { kind: 'orphansRemoved'; count: number }
  | { kind: 'lockedFormat'; format: number }
  | { kind: 'legacyConverted' }
  /** The legacy flatten, migration or world fit threw; the load fell back to the raw form. */
  | { kind: 'conversionFailed'; error: unknown }
  /** The raw form threw too; nothing loads. */
  | { kind: 'rawLoadFailed'; error: unknown };

/** The per-save values a load sets, each at its default when the save holds none. */
export interface LoadedPerSave extends Omit<PerSaveValues, 'runtimeDictionaries'> {
  /** Null when the save holds none: the playthrough keeps the dictionaries it has. */
  runtimeDictionaries: Dictionary[] | null;
  carriedSupporterCopy: SupporterCopyMarker | null;
  entityImageIndex: Record<string, number>;
  locationImageIndex: Record<string, number>;
  pendingAttachments: ImageAttachment[];
}

/** One save fitted to the open world, ready to apply. */
export interface LoadedPlaythrough {
  /** The current state, with the save's flat message history. */
  state: GameState;
  rollbackStates: GameState[];
  perSave: LoadedPerSave;
}

/** A decoded save and what its load reported. */
export interface DecodedSave {
  playthrough: LoadedPlaythrough | null;
  notices: LoadNotice[];
}

/** The legacy flatten step: the conversion worker in play, a direct call in tests. */
export type FlattenSave = (record: unknown) => Promise<{ convertedData: GameState; flattenedStates: GameState[] }>;

/** `state` with its chosen Avatar remapped against the world's Avatar store. */
const withChosenVrmRemapped = (state: GameState, vrmStore: WorldVrmStore | undefined): GameState => (state.characterData
  ? { ...state, characterData: remapChosenVrm(state.characterData, vrmStore) }
  : state);

/** `raw` without Item Instances whose item, owner entity or location the playthrough no longer holds, and its item
 *  effects settled, the dropped ones reversed. Each dropped id goes into `orphans`. */
function withoutOrphans(raw: GameState, world: SaveWorld, orphans: Set<string>, persona?: PersonaRef): GameState {
  const { worldEntities, items, effects, ownerStatTraits } = world;
  const entityIds = worldEntities ? heldEntityIds(worldEntities.map((e) => e.id), raw, persona) : null;
  const player = { ...(persona && { persona }), ...(worldEntities && { entities: worldEntities }) };
  const converted = items ? convertTimedRows(raw, { items, effects, ...player }, (id) => !entityIds || entityIds.has(id)) : { state: raw, dropped: [] };
  // eslint-disable-next-line i18next/no-literal-string -- an orphan id
  for (const key of converted.dropped) orphans.add(`timed:${key}`);
  const state = converted.state;
  if (!items || !worldEntities || !entityIds || (!state.itemInstances?.length && !state.modifiers)) return state;
  const { instances, dropped } = withoutOrphanInstances(state.itemInstances ?? [], {
    itemIds: new Set(items.map((item) => item.id)), entityIds, locationIds: new Set(world.locations.map((l) => l.id)),
    runtimeItemIds: new Set((state.runtimeItems ?? []).map((r) => r.id)),
  });
  for (const instance of dropped) orphans.add(instance.id);
  // Without the owners' traits the bounds can't derive; the next settle brings the ledger in line.
  if (!ownerStatTraits) return dropped.length ? { ...state, itemInstances: [...instances] } : state;
  // Settled on every load, so the held copies follow the world's current rows.
  const settled = settleHeldItems(
    { instances, entityStats: state.entityStats ?? {}, modifiers: state.modifiers, now: state.gameTime ?? 0 },
    { items, effects, entities: worldEntities, ...(persona && { persona }) },
    ownerStatTraits(state, persona),
  );
  const { modifiers: _was, ...rest } = state;
  return {
    ...rest, ...(dropped.length && { itemInstances: [...instances] }), entityStats: settled.entityStats,
    ...(Object.keys(settled.ledger).length && { modifiers: settled.ledger }),
  };
}

/** `state` with every Unique entity placed by the engine for its own clock, the save's positions and engine state
 *  kept against the world, and followers from before the engine joining as Following. */
function withPlacedCast(state: GameState, world: SaveWorld, cast: readonly RoutineEntity[], held: ReadonlySet<string>): GameState {
  const discovered = state.discoveredEntities ?? [];
  const now = storyMinute(state.gameTime ?? 0, state.startHour != null ? { startHour: state.startHour } : undefined);
  // A save from before the field resolves where page one took place, else where the player stands.
  const playerStart = state.playerStartLocationId ?? pageOneLocationId(state.fullMessageHistory ?? []) ?? state.locationId;
  const positioned = positionWorld(
    castCourses(cast, discovered.filter((d) => world.entityOn(d.entity))), now, state.locationId, world.locations, world.connections, undefined, playerStart,
  );
  const { entityFollowers: legacy, ...rest } = state as GameState & { entityFollowers?: string[] };
  const book = reconcileBook(
    {
      positions: { ...runtimePositions(discovered), ...(state.entityPositions ?? {}) },
      uniques: state.uniqueStates ?? {}, generics: state.genericStates ?? {}, hides: state.entityHides ?? {},
    },
    positioned, legacy ?? [], held,
  );
  const runtimeIds = new Set(discovered.map((d) => d.entity.id));
  const positions = Object.fromEntries(Object.entries(book.positions).filter(([id]) => !runtimeIds.has(id)));
  const { entityPositions: _p, uniqueStates: _u, genericStates: _g, entityHides: _h, ...base } = rest;
  return {
    ...base,
    ...(playerStart !== undefined && { playerStartLocationId: playerStart }),
    ...(Object.keys(positions).length && { entityPositions: positions }),
    ...(Object.keys(book.uniques).length && { uniqueStates: book.uniques }),
    ...(Object.keys(book.generics).length && { genericStates: book.generics }),
    ...(Object.keys(book.hides).length && { entityHides: book.hides }),
    discoveredEntities: withRuntimePositions([...discovered], book.positions),
  };
}

/** A loaded save's runtime items, with a malformed Slot Rule dropped. */
const withParsedRuntimeItems = (state: GameState): GameState =>
  (state.runtimeItems === undefined ? state : { ...state, runtimeItems: parseRuntimeItems(state.runtimeItems) });

/** `raw` fitted to the open world: its chosen Avatar remapped, orphan items dropped into `orphans`, every stat the
 *  world has since added backfilled with its bindings re-read, no entity stat carrying stored code bounds, and the
 *  cast placed. The held-owner step is apart: the envelope form runs it, the nested form does not. */
function fitToWorld(raw: GameState, world: SaveWorld, orphans: Set<string>, persona?: PersonaRef): GameState {
  const { worldStats, worldEntities } = world;
  const state = withoutOrphans(withChosenVrmRemapped(withParsedRuntimeItems(raw), world.vrmStore), world, orphans, persona);
  const players = refreshGameStateBindings(
    backfillGameStateStats(withoutEntityCodeBounds(state), worldStats), worldStats, worldEntities, world.statGroups,
  );
  if (!worldEntities) return players;
  // A gated entity's stored places and engine state stay as saved until play reads its gates (Q38).
  const held = new Set(worldEntities.filter((e) => hasAnyGate(e) || !world.entityOn(e)).map((e) => e.id));
  return withPlacedCast(
    backfillGameStateEntityStats(players, worldEntities), world, positionedCast(worldEntities.filter(world.entityOn), persona), held,
  );
}

/** `state` without the owned trait state of entities the playthrough no longer holds. Skips itself with no entities. */
const withHeld = (state: GameState, world: SaveWorld, persona: PersonaRef | undefined): GameState => (world.worldEntities
  ? withHeldOwners(state, heldEntityIds(world.worldEntities.map((e) => e.id), state, persona))
  : state);

/** The saved opening action; a started game saved before it was kept holds only the stand-in. */
const openingActionOf = (saved: unknown, state: GameState): string | null =>
  typeof saved === 'string' ? saved : (state.fullMessageHistory?.length ?? 0) > 0 ? OPENING_STAND_IN : null;

/** The saved opening record, its `before` fitted over the slices the fitted current `state` holds. A part without its
 *  shape reads as absent. */
function loadedOpeningRecord(
  saved: unknown, state: GameState, fit: (state: GameState, own: PersonaRef | undefined) => GameState,
): OpeningRecord {
  const { setup, before } = readOpeningRecord(saved);
  if (!setup && !before) return NO_OPENING_RECORD;
  return {
    ...(setup && { setup }),
    ...(before && { before: openingBeforeOf(fit(stateBeforeOpening(before, state), before.persona ?? undefined), before.persona) }),
  };
}

/** The loaded playthrough of a flat envelope: migrated, then each state fitted under its own persona. */
function decodeEnvelope(record: SaveObject, world: SaveWorld, orphans: Set<string>): LoadedPlaythrough {
  const migrated = migrateSave(record);
  const persona = migrated.persona;
  // A state with no persona of its own takes the save's for its held owners, not for the rest of the fit.
  const fit = (state: GameState, own: PersonaRef | undefined) => withHeld(fitToWorld(state, world, orphans, own), world, own ?? persona);
  // Snapshots are history-free; the current state takes the save's one flat history.
  const state = fit({ ...migrated.currentState, fullMessageHistory: migrated.messageHistory ?? [] }, persona);
  const rollbackStates = migrated.stateHistory.map((s) => fit(s, persona));
  const loadedSnapshot = ({ state: s, persona: own }: ActionSnapshot): ActionSnapshot => ({ state: fit(s, own ?? undefined), persona: own });
  return {
    state,
    rollbackStates,
    perSave: {
      runtimeDictionaries: Array.isArray(migrated.dictionaries) ? migrated.dictionaries : null,
      carriedSupporterCopy: (record as SaveRecord).supporterCopy ?? null,
      placeholderRolls: migrated.placeholderRolls ?? {},
      memoryPins: migrated.memoryPins ?? {},
      entityVisualPreference: migrated.entityVisualPreference ?? {},
      entityImageIndex: {},
      locationImageIndex: {},
      personaRef: persona,
      turnTextEdits: migrated.turnTextEdits ?? {},
      memoryNotes: migrated.memoryNotes ?? [],
      sceneImages: migrated.sceneImages ?? {},
      actionAttachments: restoreAttachments(migrated.actionAttachments),
      scriptTells: restoreTells(migrated.scriptTells),
      mentionReadings: restoreMentionReadings(migrated.mentionReadings),
      mentionCorrections: restoreMentionCorrections(migrated.mentionCorrections),
      sentActions: mapSentSnapshots(restoreSent(migrated.sentActions, isActionSnapshot), loadedSnapshot),
      openingAction: openingActionOf(migrated.openingAction, state),
      drawnOpening: readOpeningKey(migrated.drawnOpening),
      playthroughSeed: typeof migrated.playthroughSeed === 'string' && migrated.playthroughSeed ? migrated.playthroughSeed : null,
      openingRecord: loadedOpeningRecord(migrated.openingRecord, state, fit),
      pendingAttachments: [],
      actionList: mapLiveSnapshots(restoreLive(migrated.actionList, isActionSnapshot), loadedSnapshot),
    },
  };
}

/** Decodes the stored `record` into one playthrough fitted to `world`, with its notices. A locked format loads
 *  nothing. `flatten` converts the nested legacy form; a throw in that path loads the record raw. */
export async function decodeSave(record: unknown, world: SaveWorld, flatten: FlattenSave): Promise<DecodedSave> {
  const form = storedFormOf(record);
  if (form.kind === 'locked') return { playthrough: null, notices: [{ kind: 'lockedFormat', format: form.format }] };
  if (form.kind === 'legacy') return decodeLegacy(record, world, flatten);
  const orphans = new Set<string>();
  // Only a damaged packed record is still packed here, and this throws its DamagedSaveError.
  const playthrough = decodeEnvelope(unpackSave(form.record), world, orphans);
  return { playthrough, notices: orphans.size ? [{ kind: 'orphansRemoved', count: orphans.size }] : [] };
}

/** The per-save values of a legacy record: its dictionaries and Supporter Copy marker, every other value at its default. */
function legacyPerSave(record: unknown, state: GameState): LoadedPerSave {
  const legacy = record as Partial<SaveRecord>;
  return {
    runtimeDictionaries: Array.isArray(legacy.dictionaries) ? legacy.dictionaries : null,
    carriedSupporterCopy: legacy.supporterCopy ?? null,
    placeholderRolls: {},
    memoryPins: {},
    entityVisualPreference: {},
    entityImageIndex: {},
    locationImageIndex: {},
    personaRef: undefined,
    turnTextEdits: {},
    memoryNotes: [],
    sceneImages: {},
    actionAttachments: {},
    scriptTells: {},
    mentionReadings: {},
    mentionCorrections: {},
    sentActions: {},
    openingAction: openingActionOf(undefined, state),
    drawnOpening: null,
    playthroughSeed: null,
    openingRecord: NO_OPENING_RECORD,
    pendingAttachments: [],
    actionList: [],
  };
}

/** A nested record flattened, each state migrated and fitted to the world. Skips the held-owner step. A throw
 *  anywhere here takes the raw load. */
async function decodeLegacy(record: unknown, world: SaveWorld, flatten: FlattenSave): Promise<DecodedSave> {
  const orphans = new Set<string>();
  const notices: LoadNotice[] = [];
  try {
    const { convertedData, flattenedStates } = await flatten(record);
    const fit = (state: GameState) => fitToWorld(migrateLegacySaveState(state), world, orphans);
    const rollbackStates = (flattenedStates ?? []).map(fit);
    // Reported before the current state's fit, which can still send the load to the raw form.
    if (rollbackStates.length) notices.push({ kind: 'legacyConverted' });
    const state = fit(convertedData);
    if (orphans.size) notices.push({ kind: 'orphansRemoved', count: orphans.size });
    return { playthrough: { state, rollbackStates, perSave: legacyPerSave(record, state) }, notices };
  } catch (error) {
    return decodeRaw(record, world, [...notices, { kind: 'conversionFailed', error }]);
  }
}

/** The record loaded best-effort as one state, migrated without a flatten. Skips the world fit, the held-owner
 *  step and the orphan count; only the chosen Avatar is remapped. Its rollback states are its own nested ones. */
function decodeRaw(record: unknown, world: SaveWorld, notices: LoadNotice[]): DecodedSave {
  try {
    const migrated = migrateSnapshotAiMax(migrateSnapshotTraitRows(migrateGlobalFields(record as GameState)));
    const state = withChosenVrmRemapped(migrated, world.vrmStore);
    return { playthrough: { state, rollbackStates: state.gameStates ?? [], perSave: legacyPerSave(record, state) }, notices };
  } catch (error) {
    return { playthrough: null, notices: [...notices, { kind: 'rawLoadFailed', error }] };
  }
}
