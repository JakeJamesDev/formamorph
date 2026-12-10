// The Save Codec: playthrough values in, a save record out. It reads no clock, makes no id and calls no storage.

import { mapLiveSnapshots, mapSentSnapshots, type ActionSnapshot, type ListedAction, type SentActionMap } from './actionList';
import type { AttachmentMap } from './actionAttachments';
import type { MentionCorrectionMap } from './coref/mentionCorrections';
import type { MentionReadingMap } from './coref/mentionReadings';
import type { OpeningKey } from './drawnOpening';
import { savedCascadeOff } from './globalSaveFields';
import type { StrangerLabels } from './locationContext';
import type { MemoryNote } from './memoryOverrides';
import type { MemoryPinMap } from './milestoneMemory';
import type { SceneImageMap } from './sceneImages';
import type { TellMap } from './scriptTells';
import { normalizeVisibleEntities } from './sceneEntities';
import { appliedValuesOf, withTraitCopies, withoutTraitCopies } from './traitCopies';
import { activeTraits, recoverStatBases, type AppliedTraitValues } from './traitRuntime';
import type { TurnTextEdits } from './turnTextEdits';
import { APP_VERSION, stripSnapshotHistory } from './version';
import { isWeatherKind, savedWeather } from './weather';
import type {
  BodyRuntime, CascadeOffTraitIds, CharacterData, ChatMessage, Choice, CodePins, Dictionary, DiscoveredEntity, EntityPositions,
  EntityStatChanges, EntityStatValues, EntityVisualPreference, GameLocation, GameState, GenericStates, ItemEffectLedger, ItemInstance,
  LogEntry, LoreToggles, MediaOverrides, ModifierLedger, OpeningPlacement, OwnedTraitStates, PersonaRef, PlaceholderRolls, PlayerStat,
  RuntimeItem, SaveRecord, SceneEntity, Trait, UniqueStates, WeatherKind, WorldOptionValues,
} from '@/types';

/** The live playthrough values a state snapshot holds, by the gameplay provider's names. */
export interface PlaythroughValues {
  globalStats: PlayerStat[];
  globalTraits: Trait[];
  disabledTraitIds: string[];
  appliedTraitValues: AppliedTraitValues;
  cascadeOffTraitIds: CascadeOffTraitIds;
  ownedTraits: OwnedTraitStates;
  entityStats: EntityStatValues;
  entityStatChanges: EntityStatChanges;
  entityPositions: EntityPositions;
  uniqueStates: UniqueStates;
  genericStates: GenericStates;
  metEntities: readonly string[];
  seededOwnerIds: readonly string[] | null;
  playedLibraryPersonaIds: readonly string[];
  strangerAliases: StrangerLabels;
  codePins: CodePins;
  loreToggles: LoreToggles;
  mediaOverrides: MediaOverrides;
  worldOptionValues: WorldOptionValues;
  itemInstances: readonly ItemInstance[];
  runtimeItems: readonly RuntimeItem[];
  itemEffects: ItemEffectLedger;
  modifiers: ModifierLedger;
  bodies: BodyRuntime;
  visibleEntities: SceneEntity[];
  discoveredEntities: DiscoveredEntity[];
  suppressedCharacterNames: string[];
  logEntries: LogEntry[];
  currentLocation: GameLocation | null;
  gameTime: number;
  startHour: number | null;
  weather: WeatherKind;
  playerStartLocationId: string | undefined;
  openingPlacement: OpeningPlacement | undefined;
  fullMessageHistory: ChatMessage[];
  characterData: CharacterData | null;
  choices: Choice[];
  isGameStarted: boolean;
  playerNotes: string;
}

/** What a snapshot takes from outside the playthrough values. */
export interface SnapshotMoment {
  /** ISO time the snapshot is stamped with. */
  timestamp: string;
  /** The gameplay text store's content. */
  gameplayText: string;
  /** The history page on show; the snapshot records the state before it. */
  currentPage: number;
}

/** The values a save holds beside its states, by the gameplay provider's names. */
export interface PerSaveValues {
  runtimeDictionaries: Dictionary[];
  placeholderRolls: PlaceholderRolls;
  memoryPins: MemoryPinMap;
  entityVisualPreference: EntityVisualPreference;
  personaRef: PersonaRef | undefined;
  milestoneSelection: SaveRecord['milestoneSelection'] | null;
  turnTextEdits: TurnTextEdits;
  memoryNotes: MemoryNote[];
  sceneImages: SceneImageMap;
  actionAttachments: AttachmentMap;
  scriptTells: TellMap;
  mentionReadings: MentionReadingMap;
  mentionCorrections: MentionCorrectionMap;
  sentActions: SentActionMap<ActionSnapshot>;
  actionList: ListedAction<ActionSnapshot>[];
  openingAction: string | null;
  drawnOpening: OpeningKey | null;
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

/** The playthrough as one state snapshot, with no rollback states. Empty fields are left out; trait records
 *  ride as trait copies in the Modifier ledger. */
export function buildStateSnapshot(v: PlaythroughValues, at: SnapshotMoment): GameState {
  const savedModifiers = withTraitCopies(v.modifiers, v.appliedTraitValues);
  const savedCascade = savedCascadeOff(v.cascadeOffTraitIds);
  return {
    globalStats: v.globalStats,
    globalTraits: v.globalTraits,
    ...(v.disabledTraitIds.length ? { disabledTraitIds: v.disabledTraitIds } : {}),
    ...(savedCascade ? { cascadeOffTraitIds: savedCascade } : {}),
    ...(Object.keys(v.ownedTraits).length ? { ownedTraits: v.ownedTraits } : {}),
    ...(Object.keys(v.entityStats).length ? { entityStats: v.entityStats } : {}),
    ...(Object.keys(v.entityPositions).length ? { entityPositions: v.entityPositions } : {}),
    ...(Object.keys(v.uniqueStates).length ? { uniqueStates: v.uniqueStates } : {}),
    ...(Object.keys(v.genericStates).length ? { genericStates: v.genericStates } : {}),
    ...(v.metEntities.length ? { metEntities: [...v.metEntities] } : {}),
    ...(v.seededOwnerIds ? { seededOwnerIds: [...v.seededOwnerIds] } : {}),
    ...(v.playedLibraryPersonaIds.length ? { playedLibraryPersonaIds: [...v.playedLibraryPersonaIds] } : {}),
    ...(Object.keys(v.strangerAliases).length ? { strangerAliases: { ...v.strangerAliases } } : {}),
    ...(Object.keys(v.entityStatChanges).length ? { entityStatChanges: v.entityStatChanges } : {}),
    ...(Object.keys(v.codePins).length ? { codePins: v.codePins } : {}),
    ...(Object.keys(v.loreToggles).length ? { loreToggles: v.loreToggles } : {}),
    ...(Object.keys(v.mediaOverrides).length ? { mediaOverrides: v.mediaOverrides } : {}),
    ...(Object.keys(v.worldOptionValues).length ? { worldOptionValues: v.worldOptionValues } : {}),
    ...(v.itemInstances.length ? { itemInstances: [...v.itemInstances] } : {}),
    ...(v.runtimeItems.length ? { runtimeItems: [...v.runtimeItems] } : {}),
    ...(Object.keys(v.itemEffects).length ? { itemEffects: v.itemEffects } : {}),
    ...(savedModifiers ? { modifiers: savedModifiers } : {}),
    ...(Object.keys(v.bodies).length ? { bodies: v.bodies } : {}),
    visibleEntities: v.visibleEntities,
    discoveredEntities: v.discoveredEntities,
    suppressedCharacterNames: v.suppressedCharacterNames,
    logEntries: v.logEntries,
    gameplayText: at.gameplayText,
    locationId: v.currentLocation?.id,
    gameTime: v.gameTime,
    ...(v.startHour !== null ? { startHour: v.startHour } : {}),
    ...(savedWeather(v.weather) ? { weather: savedWeather(v.weather) } : {}),
    ...(v.playerStartLocationId !== undefined ? { playerStartLocationId: v.playerStartLocationId } : {}),
    ...(v.openingPlacement !== undefined ? { openingPlacement: v.openingPlacement } : {}),
    fullMessageHistory: v.fullMessageHistory,
    characterData: v.characterData,
    choices: v.choices,
    isGameStarted: v.isGameStarted,
    timestamp: at.timestamp,
    worldName: null, // the save record names the world
    playerNotes: v.playerNotes,
    previousStateIndex: at.currentPage > 1 ? at.currentPage - 2 : null,
    stateVersion: 2,
  };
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
    version: APP_VERSION, // legacy envelopes used numeric 2 ≙ v1.2
    dictionaries: p.runtimeDictionaries,
    ...(p.placeholderRolls.world || p.placeholderRolls.unique ? { placeholderRolls: p.placeholderRolls } : {}),
    ...(Object.keys(p.memoryPins).length ? { memoryPins: p.memoryPins } : {}),
    ...(Object.keys(p.entityVisualPreference).length ? { entityVisualPreference: p.entityVisualPreference } : {}),
    ...(p.personaRef ? { persona: p.personaRef } : {}),
    ...(p.milestoneSelection ? { milestoneSelection: p.milestoneSelection } : {}),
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
    ...(write.isAutosave ? { isAutosave: true } : {}),
  };
}

/** The live Modifier ledger of a playthrough that holds none. */
export const NO_MODIFIERS: ModifierLedger = {};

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
