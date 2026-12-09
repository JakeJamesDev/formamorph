import { randomUUID } from "@/lib/uuid";
import { createContext, useContext, useState, useRef, useCallback, useEffect, useMemo, type ReactNode, type SetStateAction } from 'react';
import { putSaveRecord, getSaveRecord, getAllSaveRecords, deleteSaveRecord } from '../components/modals/dbUtils';
import { autosaveName, autosavesToTrim } from '../lib/autosave';
import { toast } from 'react-toastify';
import { toastError } from '@/lib/linkToast';
import { toastAutosaveFailure } from '@/lib/saveFailureToast';
import { convertSaveFile, terminateWorker } from '../lib/saveConversionWorkerUtils';
import { useTtsPlayback } from '../lib/useTtsPlayback';
import { useStableCallback } from '@/lib/useStableCallback';
import { APP_VERSION, isSaveEnvelope, migrateSave, migrateLegacySaveState, migrateSnapshotAiMax, migrateSnapshotTraitRows, stripSnapshotHistory } from '../lib/version';
import { lockedFormat } from '../lib/contentFormat';
import { offerContentUpdate } from '../lib/needsVersion';
import { loreEntries, NO_LORE_TOGGLES, playthroughBooks } from '../lib/loreToggles';
import { NO_WORLD_OPTION_VALUES } from '../lib/worldOptions';
import { getGameplayText, setGameplayText } from '../lib/gameplayTextStore';
import { turnActivity } from '../lib/turnActivity';
import { setLiveReasoning } from '../lib/reasoningStreamStore';
import { usePlaceholderSession } from './PlaceholderSessionContext';
import { pageOneLocationId, parseTurnContent, serializeTurnContent } from '../lib/turnDigest';
import type { SceneImageMap } from '../lib/sceneImages';
import type { LookStats, LookTraits } from '../lib/avatarLook';
import type { StrangerLabels } from '../lib/locationContext';
import { restoreAttachments, type AttachmentMap } from '../lib/actionAttachments';
import { restoreTells, type TellMap } from '../lib/scriptTells';
import { restoreMentionReadings, type MentionReadingMap } from '../lib/coref/mentionReadings';
import { correctedMentionReadings, restoreMentionCorrections, type MentionCorrectionMap } from '../lib/coref/mentionCorrections';
import {
  isActionSnapshot, mapLiveSnapshots, mapSentSnapshots, restoreLive, restoreSent,
  type ActionSnapshot, type ListedAction, type SentActionMap,
} from '../lib/actionList';
import { matchChoicesToAction, CONTINUE_CHOICE } from '../lib/choices';
import { pageStatDeltas } from '../lib/statChanges';
import { activeTraits, recoverStatBases, type AppliedTraitValues } from '../lib/traitRuntime';
import { settleHeldItems, withoutOrphanInstances, type OwnerStatTraits } from '../lib/inventory';
import { convertTimedRows } from '../lib/effectMigration';
import { heldEntityIds, withHeldOwners } from '../lib/ownedTraitState';
import { pageAssistantIndex, pageNextActionIndex, placeSnapshot } from '../lib/turnHistory';
import { backfillGameStateStats, refreshGameStateBindings } from '../lib/statBackfill';
import { isWeatherKind, savedWeather } from '@/lib/weather';
import { migrateGlobalFields, savedCascadeOff } from '../lib/globalSaveFields';
import { appliedValuesOf, withTraitCopies, withoutTraitCopies } from '../lib/traitCopies';
import { backfillEntityStats, backfillGameStateEntityStats, entityStatDeltas, withEntityStatValue, withoutEntityCodeBounds } from '../lib/entityStats';
import { positionedCast } from '../lib/entityPresence';
import { movedPositions, runtimePositions, withRuntimePositions, type FollowerState } from '../lib/entityFollowing';
import { castCourses, type RoutineEntity } from '../lib/entityKind';
import { followerIds, placeAll, positionWorld, reconcileBook, waitingIds, type PositionWorld } from '../lib/positionPlay';
import { hasAnyGate } from '../lib/inPlayGates';
import { storyMinute } from '../lib/gameClock';
import { deltasOf, useStatDeltas } from '../lib/useStatDeltas';

import { normalizeVisibleEntities } from '../lib/sceneEntities';
import { appendLogEntry, type LogKind } from '../lib/playLog';
import { registerDevHook } from '../lib/devRouter';
import { useLibraryEntity } from '../lib/useLibraryEntity';
import { bindCarriedBlueprints, blueprintBindWorld } from '../lib/blueprintTravel';
import { playLibraryStats } from '../lib/portableStats';
import { useGameData } from './GameDataContext';
import { addedCharacters } from '../lib/ownedTraitsInPlay';
import { libraryBooksInPlay } from '../lib/dictionarySelection';
import type { WorldCalendar } from '../lib/gameClock';
import type { MemoryPinMap } from '../lib/milestoneMemory';
import type { MemoryNote } from '../lib/memoryOverrides';
import type { TurnTextEdits } from '../lib/turnTextEdits';
import type {
  CharacterData,
  CodePins,
  LoreToggles,
  MediaOverrides,
  WorldOptionValues,
  Entity,
  Connection,
  UniqueStates,
  GenericStates,
  EntityStatChanges,
  EntityStatValues,
  EntityPositions,
  OpeningPlacement,
  ImageAttachment,
  Item,
  ItemInstance,
  RuntimeItem,
  ItemEffectLedger,
  Effect,
  ModifierLedger,
  BodyRuntime,
  LogEntry,
  GameLocation,
  Stat,
  PlayerStat,
  Trait,
  ChatMessage,
  GameState,
  WeatherKind,
  SaveObject,
  SaveRecord,
  Choice,
  DiscoveredEntity,
  Dictionary,
  SceneEntity,
  EntityVisualPreference,
  PersonaRef,
  TraitsPanelView,
  CascadeOffTraitIds,
  OwnedTraitStates,
  WorldVrmStore,
  SupporterCopyMarker,
} from '@/types';
import { remapChosenVrm } from '../lib/legacyVrm';
import { readOpeningKey, type OpeningKey } from '../lib/drawnOpening';
import WorldStorageService from '../services/WorldStorageService';
import { i18n } from '@/i18n/instance';

/** The log line of a loaded save; a save with no name has sentences of its own. */
function loadedLine(name: string | undefined, withErrors: boolean): string {
  if (name == null) {
    return withErrors ? i18n.t(($) => $.game.gameLog.loadedWithErrorsUnnamed) : i18n.t(($) => $.game.gameLog.loadedFromUnnamed);
  }
  return withErrors ? i18n.t(($) => $.game.gameLog.loadedWithErrors, { name }) : i18n.t(($) => $.game.gameLog.loadedFrom, { name });
}

const historyFree = (snapshot: ActionSnapshot): ActionSnapshot => ({ ...snapshot, state: stripSnapshotHistory(snapshot.state) });

/** A save write's outcome; a failure carries what the write rejected with. */
type SaveWriteResult = { ok: true } | { ok: false; error: unknown };

// Frozen empties for the `view*` fallbacks: a literal `[]` there is a new identity per render, which
// leaks into consumers' dependency arrays and can drive a render loop while viewing a past page.
const EMPTY_IDS: string[] = [];

const EMPTY_OWNED: OwnedTraitStates = {};
const EMPTY_ENTITY_CHANGES: EntityStatChanges = {};
const EMPTY_CHOICES: Choice[] = [];
const NO_LOOK_STATS: LookStats = { stats: [], authored: [] };
const EMPTY_INDICES: number[] = [];
const EMPTY_PINS: CodePins = {};
const NO_ITEM_INSTANCES: readonly ItemInstance[] = [];
const NO_ITEM_EFFECTS: ItemEffectLedger = {};
const NO_MODIFIERS: ModifierLedger = {};
const NO_BODIES: BodyRuntime = {};
const NO_MEDIA_OVERRIDES: MediaOverrides = {};
const NO_GENERIC_STATES: GenericStates = {};
const NO_RUNTIME_ITEMS: readonly RuntimeItem[] = [];

const EMPTY_ENTITY_STATS: EntityStatValues = {};

function useProvideGameplay() {
  const [characterData, setCharacterData] = useState<CharacterData | null>(null);
  const [visibleEntities, setVisibleEntities] = useState<SceneEntity[]>([]);
  const [discoveredEntities, setDiscoveredEntities] = useState<DiscoveredEntity[]>([]);
  // Names the player deleted from the discovered cast; blocks re-discovery via every path.
  const [suppressedCharacterNames, setSuppressedCharacterNames] = useState<string[]>([]);
  const [logEntries, setLogEntries] = useState<LogEntry[]>([]);
  // What the last real turn actually sent: the memories that made the digest band, and the ones sent as
  // full prose instead. Derived from the request, so deliberately not persisted — a loaded save reports
  // nothing until its first turn rather than replaying a stale band.
  const [contextMemoryIds, setContextMemoryIds] = useState<string[]>([]);
  const [rehydratedMemoryIds, setRehydratedMemoryIds] = useState<string[]>([]);
  const [gameTime, setGameTime] = useState(0);
  // Hour of day the story opened at (see GameState.startHour). Null until the opening-time pass answers,
  // and null forever for a game that started without it — both read as DEFAULT_START_HOUR downstream.
  const [startHour, setStartHour] = useState<number | null>(null);
  // The World Weather (see GameState.weather). Clear until a start or a later turn sets it.
  const [weather, setWeather] = useState<WeatherKind>('clear');
  // Where the player began (see GameState.playerStartLocationId). Set once at New Game.
  const [playerStartLocationId, setPlayerStartLocationId] = useState<string | undefined>(undefined);
  // Where the cast stood when the game opened (see GameState.openingPlacement). Set once at New Game.
  const [openingPlacement, setOpeningPlacement] = useState<OpeningPlacement | undefined>(undefined);
  // The single object every clock reader passes to gameClock. Undefined while the story has no measured
  // opening, which is what makes "never asked" and "asked before this feature existed" the same code path
  // as the shipped default rather than a special case at each call site.
  const calendar = useMemo<WorldCalendar | undefined>(
    () => (startHour !== null ? { startHour } : undefined),
    [startHour],
  );
  const [currentLocation, setCurrentLocation] = useState<GameLocation | null>(null);
  const [globalStats, setGlobalStats] = useState<PlayerStat[]>([]);
  const [globalTraits, setGlobalTraits] = useState<Trait[]>([]);
  // Chosen traits the player has switched off mid-play. Kept as ids so `globalTraits` stays the full chosen
  // set and a trait can go back on; snapshotted per turn, so a rewind restores the switch positions too.
  const [disabledTraitIds, setDisabledTraitIds] = useState<string[]>([]);
  // What each active trait's stat changes actually moved, so switching one off gives back what it took
  // rather than what it asked for. Snapshotted per turn alongside the switch positions.
  const [appliedTraitValues, setAppliedTraitValues] = useState<AppliedTraitValues>({});
  // Owner id → the traits a gate cascade turned off and that may still return. Snapshotted per turn too.
  const [cascadeOffTraitIds, setCascadeOffTraitIds] = useState<CascadeOffTraitIds>({});
  // Entity id → its owned traits chosen and switched off. Snapshotted per turn too.
  const [ownedTraits, setOwnedTraits] = useState<OwnedTraitStates>({});
  // Entity id → its stat values. Snapshotted per turn too.
  const [entityStats, setEntityStats] = useState<EntityStatValues>({});
  // Entity id → where it stands, for each world Unique entity. Snapshotted per turn too. The ref is read by a write
  // made in the same batch as another.
  const [entityPositions, setPositionsState] = useState<EntityPositions>({});
  const entityPositionsRef = useRef<EntityPositions>({});
  const setEntityPositions = useCallback((next: EntityPositions | ((prev: EntityPositions) => EntityPositions)) => {
    const value = typeof next === 'function' ? next(entityPositionsRef.current) : next;
    entityPositionsRef.current = value;
    setPositionsState(value);
  }, []);
  // The position engine's state per Unique entity, runtime characters included. Snapshotted per turn too.
  const [uniqueStates, setUniqueStatesState] = useState<UniqueStates>({});
  const uniqueStatesRef = useRef<UniqueStates>({});
  const setUniqueStates = useCallback((next: UniqueStates) => {
    uniqueStatesRef.current = next;
    setUniqueStatesState(next);
  }, []);
  // The position engine's state per Generic entity, one record per Start. Snapshotted per turn too.
  const [genericStates, setGenericStatesState] = useState<GenericStates>({});
  const genericStatesRef = useRef<GenericStates>({});
  const setGenericStates = useCallback((next: GenericStates) => {
    genericStatesRef.current = next;
    setGenericStatesState(next);
  }, []);
  const entityFollowers = useMemo(() => followerIds(uniqueStates), [uniqueStates]);
  const entityWaiting = useMemo(() => waitingIds(uniqueStates), [uniqueStates]);
  /** The followers as the latest write left them, ahead of the render. */
  const currentFollowers = useCallback(() => followerIds(uniqueStatesRef.current), []);
  // The ids of the entities the player has met. Snapshotted per turn too.
  const [metEntities, setMetEntities] = useState<readonly string[]>([]);
  // The owners whose start has been given. Null: a save from before the record, read at the next persona switch.
  const [seededOwnerIds, setSeededOwnerIds] = useState<readonly string[] | null>(null);
  // The library personas this playthrough has played, the current one included once recorded.
  const [playedLibraryPersonaIds, setPlayedLibraryPersonaIds] = useState<readonly string[]>([]);
  // The latest alias each stranger was seen under, by entity id. Snapshotted per turn too.
  const [strangerAliases, setStrangerAliases] = useState<StrangerLabels>({});
  // The runtime character ids, so a join can tell their positions from the world entities'. A join adds its
  // peeled ids at once, so a move in the same batch reads them.
  const runtimeIdsRef = useRef<ReadonlySet<string>>(new Set());
  runtimeIdsRef.current = new Set([...runtimeIdsRef.current, ...discoveredEntities.map((d) => d.entity.id)]);
  const discoveredRef = useRef<readonly DiscoveredEntity[]>(discoveredEntities);
  discoveredRef.current = discoveredEntities;
  /** Writes `moved` over the live positions: a runtime character's onto its anchor, `added` ones included. */
  const placeMoved = useCallback((moved: Readonly<EntityPositions>, added: readonly DiscoveredEntity[] = []) => {
    if (added.length) runtimeIdsRef.current = new Set([...runtimeIdsRef.current, ...added.map((d) => d.entity.id)]);
    const runtimeIds = runtimeIdsRef.current;
    const world = Object.fromEntries(Object.entries(moved).filter(([id]) => !runtimeIds.has(id)));
    if (Object.keys(world).length) setEntityPositions((positions) => ({ ...positions, ...world }));
    const runtimeMoved = Object.keys(moved).filter((id) => runtimeIds.has(id));
    if (runtimeMoved.length) discoveredRef.current = withRuntimePositions([...discoveredRef.current], moved);
    if (added.length || Object.keys(world).length < Object.keys(moved).length) {
      setDiscoveredEntities((prev) => {
        const fresh = added.filter((d) => !prev.some((known) => known.entity.id === d.entity.id));
        return withRuntimePositions(fresh.length ? [...prev, ...fresh] : prev, moved);
      });
    }
  }, [setEntityPositions]);
  /** Where every Unique entity and Generic Entity Instance stands and its engine state, as the latest write left them. */
  const currentBook = useCallback((): FollowerState => ({
    positions: { ...runtimePositions(discoveredRef.current), ...entityPositionsRef.current },
    uniques: uniqueStatesRef.current,
    generics: genericStatesRef.current,
  }), []);
  /** Puts a book in place: its engine state, and the positions that differ from the live ones. */
  const applyFollowerState = useCallback((state: FollowerState) => {
    const live = currentBook();
    setUniqueStates(state.uniques);
    if (state.generics !== live.generics) setGenericStates(state.generics);
    const moved = movedPositions(state.positions, live.positions);
    const gone = Object.keys(live.positions).filter((id) => !(id in state.positions) && !runtimeIdsRef.current.has(id));
    if (gone.length) setEntityPositions((positions) => Object.fromEntries(Object.entries(positions).filter(([id]) => !gone.includes(id))));
    if (Object.keys(moved).length) placeMoved(moved);
  }, [currentBook, setUniqueStates, setGenericStates, setEntityPositions, placeMoved]);
  /** Every Unique entity placed by the engine for `world`: the clock moved or the player did. */
  const placeCast = useCallback((world: PositionWorld) => {
    applyFollowerState(placeAll(currentBook(), world));
  }, [applyFollowerState, currentBook]);
  // The entity stats as this turn found them, which the turn's entity deltas count from. Runtime only.
  const [entityStatBaseline, setEntityStatBaseline] = useState<EntityStatValues>({});
  const entityStatChanges = useMemo(() => entityStatDeltas(entityStats, entityStatBaseline), [entityStats, entityStatBaseline]);
  /** Put the entity stats back to `values`, as a turn that moved nothing yet. */
  const resetEntityStats = useCallback((values: EntityStatValues) => {
    setEntityStats(values);
    setEntityStatBaseline(values);
  }, []);
  // Placeholder id → the text stat code pinned it to. Snapshotted per turn, so undo and re-roll restore it.
  const [codePins, setCodePins] = useState<CodePins>(EMPTY_PINS);
  // What scripts switched on dictionary entries. Snapshotted per turn, so undo and re-roll restore it.
  const [loreToggles, setLoreToggles] = useState<LoreToggles>(NO_LORE_TOGGLES);
  // The Media Entries scripts set. Snapshotted per turn, so undo and re-roll restore it.
  const [mediaOverrides, setMediaOverrides] = useState<MediaOverrides>(NO_MEDIA_OVERRIDES);
  // The playthrough's World Option values; an Option missing here reads its default.
  const [worldOptionValues, setWorldOptionValues] = useState<WorldOptionValues>(NO_WORLD_OPTION_VALUES);
  // Every Item Instance in play. Snapshotted per turn, so undo and re-roll restore it.
  const [itemInstances, setItemInstances] = useState<readonly ItemInstance[]>(NO_ITEM_INSTANCES);
  // What item effects have applied, beside the Item Instances they follow.
  const [itemEffects, setItemEffects] = useState<ItemEffectLedger>(NO_ITEM_EFFECTS);
  // The Modifier copies each holder holds.
  const [modifiers, setModifiers] = useState<ModifierLedger>(NO_MODIFIERS);
  // The Body state beyond the authored picks. Snapshotted per turn, so undo and re-roll restore it.
  const [bodies, setBodies] = useState<BodyRuntime>(NO_BODIES);
  // The runtime items the Inventory pass made, which runtime Item Instances point at.
  const [runtimeItems, setRuntimeItems] = useState<readonly RuntimeItem[]>(NO_RUNTIME_ITEMS);
  // Per-playthrough dictionary set chosen at world entry (or restored from a save). Runtime-only: the
  // authored world's books live in GameDataContext and are never mutated by gameplay.
  const [runtimeDictionaries, setRuntimeBooks] = useState<Dictionary[]>([]);
  // The Supporter Copy marker a loaded save carried. Its books came from that world, whatever world plays them now.
  const carriedSupporterCopy = useRef<SupporterCopyMarker | null>(null);
  // Reactive mirror of the ref, for surfaces that gate on the carried marker.
  const [carriedMarker, setCarriedMarker] = useState<SupporterCopyMarker | null>(null);
  const setCarriedSupporterCopy = useCallback((marker: SupporterCopyMarker | null) => {
    carriedSupporterCopy.current = marker;
    setCarriedMarker(marker);
  }, []);
  // Seeding a new playthrough's books drops the carried marker; a load sets its own.
  const setRuntimeDictionaries = useCallback((books: SetStateAction<Dictionary[]>) => {
    setCarriedSupporterCopy(null);
    setRuntimeBooks(books);
  }, [setCarriedSupporterCopy]);
  // Frozen placeholder rolls for this playthrough (see lib/placeholders). Owned by the world session, which
  // opens before this provider mounts so the pre-game pickers share these values; re-exposed here because
  // the save envelope carries them and every gameplay reader already goes through this context.
  const {
    rolls: placeholderRolls, setRolls: setPlaceholderRolls, setPersona: setSessionPersona, setLibraryAdditions: setSessionLibraryAdditions,
  } = usePlaceholderSession();
  // Milestone-memory player pins, keyed by turn id ('keep' resurrects a dropped digest, 'drop' removes a
  // kept one). Persisted in the save envelope.
  const [memoryPins, setMemoryPins] = useState<MemoryPinMap>({});
  // Which of an entity's two pictures the player would rather open on, keyed by entity id. A viewing
  // preference, not story state, so it lives here rather than in the per-turn snapshot and an undo leaves
  // it alone. Persisted in the save envelope.
  const [entityVisualPreference, setEntityVisualPreference] = useState<EntityVisualPreference>({});
  // Which picture of each entity's gallery is on screen, keyed by entity id. Runtime-only and deliberately
  // absent from the save envelope: where you had paged to is a property of looking at something, not of the
  // playthrough, so a load starts every entity back at its primary.
  const [entityImageIndex, setEntityImageIndex] = useState<Record<string, number>>({});
  // Who the player plays (see lib/persona). Envelope state beside the dictionaries, so an undo leaves it.
  const [personaRef, setPersonaRef] = useState<PersonaRef | undefined>(undefined);
  // A library persona is a live read, never a copy. Its copies bind to this world's blueprints, and its stat
  // Links resolve into stats against this world's Blueprints.
  const { entity: storedPersona, pending: personaPending } = useLibraryEntity(
    personaRef?.source === 'library' ? personaRef.entityId : null,
  );
  const { worldPlaceholders, placeholderGroups, dictionaries: worldBooks, stats: worldStats, statGroups: worldStatGroups, supporterCopy: worldSupporterCopy, worldId: openWorldId } = useGameData();
  const libraryPersona = useMemo(
    () => storedPersona && bindCarriedBlueprints(
      playLibraryStats(storedPersona, { stats: worldStats, statGroups: worldStatGroups }),
      blueprintBindWorld({ placeholders: worldPlaceholders, placeholderGroups }),
    ).entity,
    [storedPersona, worldStats, worldStatGroups, worldPlaceholders, placeholderGroups],
  );
  // A library persona's placeholders join the session's set, and its Wildcards are drawn when it lands.
  useEffect(() => {
    if (personaPending) return;
    setSessionPersona(personaRef?.source === 'library' ? libraryPersona : null);
  }, [personaRef, libraryPersona, personaPending, setSessionPersona]);
  // The library persona is read live, so its stats backfill whenever its entry or the values change, as a
  // load backfills the world's.
  useEffect(() => {
    if (personaRef?.source !== 'library' || !libraryPersona) return;
    setEntityStats((prev) => backfillEntityStats(prev, [libraryPersona]));
  }, [personaRef, libraryPersona, entityStats]);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    return registerDevHook('setPersona', (ref: PersonaRef | undefined) => setPersonaRef(ref));
  }, []);
  // DEV: `__fmDev.weather()` reads the World Weather; `__fmDev.weather('storm')` sets it.
  const weatherRef = useRef(weather);
  weatherRef.current = weather;
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    // eslint-disable-next-line i18next/no-literal-string -- a dev hook name
    return registerDevHook('weather', (next?: WeatherKind) => {
      if (next !== undefined && isWeatherKind(next)) setWeather(next);
      return next ?? weatherRef.current;
    });
  }, []);
  // The accumulated milestone verdicts (T4: incremental, sticky): which candidate turn ids the
  // selector has judged and which it kept (`selected` null = a legacy malformed full-vote → keep
  // everything). Persisted in the save envelope so verdicts survive load.
  const [milestoneSelection, setMilestoneSelection] = useState<{ seen: string[]; selected: string[] | null } | null>(null);
  // The player's changes to AI-written turn text (lib/turnTextEdits) and hand-written memories. The AI's own
  // text stays untouched on its turn, so every change is reversible. Both persist in the save envelope.
  const [turnTextEdits, setTurnTextEdits] = useState<TurnTextEdits>({});
  const [memoryNotes, setMemoryNotes] = useState<MemoryNote[]>([]);
  // Scene images by turn id. Held beside the history rather than inside the turns: everything that walks
  // the message list parses it, and a megabyte of base64 in a turn made the narration reveal crawl for the
  // rest of the session (see lib/sceneImages). Persisted only when the player opts in on the Save dialog.
  const [sceneImages, setSceneImages] = useState<SceneImageMap>({});
  // The images each sent action carried, by turn id, and the ones waiting in the action box. Held beside the
  // history for the same reason as scene images (see lib/actionAttachments).
  const [actionAttachments, setActionAttachments] = useState<AttachmentMap>({});
  const [pendingAttachments, setPendingAttachments] = useState<ImageAttachment[]>([]);
  // What scripts told the player, by turn id, beside the history so no request carries it (Q23).
  const [scriptTells, setScriptTells] = useState<TellMap>({});
  // Each turn's Mention Reading, by turn id, beside the history like the tells (Q42).
  const [mentionReadings, setMentionReadings] = useState<MentionReadingMap>({});
  // The player's corrections to those readings, by turn id, and the readings with them overlaid.
  const [mentionCorrections, setMentionCorrections] = useState<MentionCorrectionMap>({});
  const correctedReadings = useMemo(() => correctedMentionReadings(mentionReadings, mentionCorrections), [mentionReadings, mentionCorrections]);
  // The player's panel actions since the last turn, each with the state from just before it (Q6).
  const [actionList, setActionList] = useState<ListedAction<ActionSnapshot>[]>([]);
  // The list each turn was sent with, by turn id; only the newest keeps its snapshots (Q34).
  const [sentActions, setSentActions] = useState<SentActionMap<ActionSnapshot>>({});
  // The opening turn's `turn.action`; null until a playthrough opens, and on a save that lacks it.
  const [openingAction, setOpeningAction] = useState<string | null>(null);
  // The Drawn Opening's key; null for the default opening and on a save that lacks it.
  const [drawnOpening, setDrawnOpening] = useState<OpeningKey | null>(null);
  // The books in play: the save's, plus the world's shipped-off books a script may switch on.
  const playthroughDictionaries = useMemo(() => playthroughBooks(runtimeDictionaries, worldBooks), [runtimeDictionaries, worldBooks]);
  // The enabled entries the injection pipeline reads, with the lore overlay applied.
  const runtimeDictionary = useMemo(() => loreEntries(playthroughDictionaries, loreToggles), [playthroughDictionaries, loreToggles]);
  const libraryDictionaries = useMemo(() => libraryBooksInPlay(runtimeDictionaries, worldBooks), [runtimeDictionaries, worldBooks]);
  const added = useMemo(() => addedCharacters(discoveredEntities), [discoveredEntities]);
  // Added characters' and library books' placeholders join the session's set, and their Wildcards are drawn.
  useEffect(() => { setSessionLibraryAdditions(added, libraryDictionaries); }, [added, libraryDictionaries, setSessionLibraryAdditions]);
  // Every live chip and band. Entity rows follow the turn's entity deltas; the global ones are written.
  // After `globalStats` in hook order, so a regen `add` reads the changes the stats updater just filled.
  const statDeltas = useStatDeltas(entityStatChanges);
  const clearStatDeltas = statDeltas.clear;
  // eslint-disable-next-line i18next/no-literal-string -- a tab id
  const [activeTab, setActiveTab] = useState("stats");
  // The entity the entity view and the stat panel both show: an id, null for (None), undefined before any
  // pick. Runtime-only, like the gallery position. An id that matches no entity reads as no pick.
  const [selectedEntityId, setSelectedEntityId] = useState<string | null | undefined>(undefined);
  // The Traits tab's arrangement lives out here for the same reason `activeTab` does: the panel is unmounted
  // the moment the player looks at another tab.
  const [traitsView, setTraitsView] = useState<TraitsPanelView>({
    query: '', keys: null, open: new Set(), openDisabled: new Set(), expanded: new Set(),
  });
  // The player's stats that drive the played Avatar, on the turn on screen.
  const [playerLookStats, setPlayerLookStats] = useState<LookStats>(NO_LOOK_STATS);
  // Each entity's stats switched on or off under its own traits, on the turn on screen, by entity id.
  const [viewEntityStatEnabled, setViewEntityStatEnabled] = useState<Readonly<Record<string, Record<string, boolean>>>>({});
  // Each entity's own active traits for its Avatar, on the turn on screen, by entity id.
  const [viewEntityLookTraits, setViewEntityLookTraits] = useState<Readonly<Record<string, LookTraits>>>({});
  const [isFlashing, setIsFlashing] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [isGameStarted, setIsGameStarted] = useState(false);
  const [playerInput, setPlayerInput] = useState('');
  const [isWaitingForAI, setIsWaitingForAI] = useState(false);
  // True only while the narration is actively streaming into the reveal — distinct from isWaitingForAI,
  // which is true across the whole turn (setup/thinking/aux). The reveal view keys on this so the stale
  // last-turn text can't animate during setup (e.g. the regenerate flash).
  const [isRevealingNarration, setIsRevealingNarration] = useState(false);
  // False from a turn's start until its narration's last word has faded in; the turn card's action row
  // opens then, ahead of the choices.
  const [narrationSettled, setNarrationSettled] = useState(true);
  // Formaquestion holds its Send while a turn generates. Leaving the game ends the turn.
  useEffect(() => { turnActivity.set(isWaitingForAI); }, [isWaitingForAI]);
  useEffect(() => () => turnActivity.set(false), []);
  // The live thought is module state; the next game must not open on this one's.
  useEffect(() => () => setLiveReasoning({ text: "", ms: 0, active: false }), []);
  const [fullMessageHistory, setFullMessageHistory] = useState<ChatMessage[]>([]);
  const [displayedMessages, setDisplayedMessages] = useState<ChatMessage[]>([]);
  // The page the player has deliberately paged back to; null means "follow the latest turn".
  const [userPage, setUserPage] = useState<number | null>(null);
  const [gameStates, setGameStates] = useState<GameState[]>([]);
  const [playerNotes, setPlayerNotes] = useState('');

  const messagesPerPage = 2;
  const totalPages = Math.max(1, Math.ceil(fullMessageHistory.length / messagesPerPage));
  // `currentPage` follows the latest turn unless the player has paged back (`userPage`). Deriving it —
  // rather than syncing it through an effect — keeps it from lagging `totalPages` by a frame when a new
  // turn is appended, which would transiently flag "viewing history" and flicker the panels. Clamped into
  // range so a shrunk history (rollback) can't strand it past the end.
  const currentPage = userPage === null ? totalPages : Math.min(Math.max(1, userPage), totalPages);

  // Web Audio engine for progressive (gapless) TTS playback as sentences generate.
  const ttsPlayback = useTtsPlayback();

  const logsEndRef = useRef<HTMLDivElement>(null);

  const pushLogEntry = useCallback((entry: string, kind: LogKind) => {
    setLogEntries(prev => appendLogEntry(prev, entry, gameTime, kind));
  }, [gameTime]);

  /** Log something that happened in the story — it carries an in-world timestamp. */
  const addLogEntry = useCallback((entry: string) => pushLogEntry(entry, 'world'), [pushLogEntry]);

  /** Log something that happened to the app rather than in the story (saves, load failures, aborted
   *  requests). Shown without a timestamp: story time has nothing to say about when you pressed save. */
  const addSystemLogEntry = useCallback((entry: string) => pushLogEntry(entry, 'system'), [pushLogEntry]);

  const changeLocation = useCallback((newLocation: GameLocation) => {
    setCurrentLocation(newLocation);
    addLogEntry(i18n.t(($) => $.game.gameLog.enteredLocation, { name: newLocation.name }));
  }, [addLogEntry]);

  // Note: flattenNestedGameStates has been moved to a web worker to prevent UI freezing

  const snapshotThisRender = useCallback((): GameState => {
    // The save keeps the trait records as trait copies in the one Modifier ledger.
    const savedModifiers = withTraitCopies(modifiers, appliedTraitValues);
    const savedCascade = savedCascadeOff(cascadeOffTraitIds);
    // Create a state object without the gameStates array
    return {
      globalStats: globalStats,
      globalTraits: globalTraits,
      ...(disabledTraitIds.length ? { disabledTraitIds } : {}),
      ...(savedCascade ? { cascadeOffTraitIds: savedCascade } : {}),
      ...(Object.keys(ownedTraits).length ? { ownedTraits } : {}),
      ...(Object.keys(entityStats).length ? { entityStats } : {}),
      ...(Object.keys(entityPositions).length ? { entityPositions } : {}),
      ...(Object.keys(uniqueStates).length ? { uniqueStates } : {}),
      ...(Object.keys(genericStates).length ? { genericStates } : {}),
      ...(metEntities.length ? { metEntities: [...metEntities] } : {}),
      ...(seededOwnerIds ? { seededOwnerIds: [...seededOwnerIds] } : {}),
      ...(playedLibraryPersonaIds.length ? { playedLibraryPersonaIds: [...playedLibraryPersonaIds] } : {}),
      ...(Object.keys(strangerAliases).length ? { strangerAliases: { ...strangerAliases } } : {}),
      ...(Object.keys(entityStatChanges).length ? { entityStatChanges } : {}),
      ...(Object.keys(codePins).length ? { codePins } : {}),
      ...(Object.keys(loreToggles).length ? { loreToggles } : {}),
      ...(Object.keys(mediaOverrides).length ? { mediaOverrides } : {}),
      ...(Object.keys(worldOptionValues).length ? { worldOptionValues } : {}),
      ...(itemInstances.length ? { itemInstances: [...itemInstances] } : {}),
      ...(runtimeItems.length ? { runtimeItems: [...runtimeItems] } : {}),
      ...(Object.keys(itemEffects).length ? { itemEffects } : {}),
      ...(savedModifiers ? { modifiers: savedModifiers } : {}),
      ...(Object.keys(bodies).length ? { bodies } : {}),
      visibleEntities,
      discoveredEntities,
      suppressedCharacterNames,
      logEntries,
      gameplayText: getGameplayText(),
      locationId: currentLocation?.id,
      gameTime,
      ...(startHour !== null ? { startHour } : {}),
      ...(savedWeather(weather) ? { weather: savedWeather(weather) } : {}),
      ...(playerStartLocationId !== undefined ? { playerStartLocationId } : {}),
      ...(openingPlacement !== undefined ? { openingPlacement } : {}),
      fullMessageHistory,
      characterData,
      choices,
      isGameStarted,
      timestamp: new Date().toISOString(),
      worldName: null, // Will be set by GameViewer when saving
      playerNotes,
      // Add a reference to the previous state index instead of the full array
      previousStateIndex: currentPage > 1 ? currentPage - 2 : null,
      // Add a version flag for backward compatibility
      stateVersion: 2
    };
  }, [globalStats, globalTraits, disabledTraitIds, appliedTraitValues, cascadeOffTraitIds, ownedTraits, entityStats, entityPositions, uniqueStates, genericStates, metEntities, seededOwnerIds, playedLibraryPersonaIds, strangerAliases, entityStatChanges, codePins, loreToggles, mediaOverrides, worldOptionValues, itemInstances, runtimeItems, itemEffects, modifiers, bodies, visibleEntities, discoveredEntities, suppressedCharacterNames, logEntries,
      currentLocation, gameTime, startHour, weather, playerStartLocationId, openingPlacement, fullMessageHistory, characterData, choices, isGameStarted, playerNotes, currentPage]);
  /** Snapshot the live gameplay state into a single `GameState` (stamped `stateVersion: 2`), deliberately
   *  omitting the `gameStates` history array and instead recording `previousStateIndex`; `worldName` is left
   *  null for the caller (GameViewer) to fill at save time.
   *
   *  One identity for the session, reading the latest committed state. Call it on demand only: no eager memo
   *  or effect may depend on it to follow state. */
  const saveCurrentGameState = useStableCallback(snapshotThisRender);

  /** Restore a `GameState` into the live gameplay state, resolving `locationId` against `locations` and
   *  recovering `playerNotes` from the newest nested state when the top-level field is absent (legacy saves).
   *  Returns false and toasts on failure. */
  const loadGameState = useCallback((gameState: GameState, locations: GameLocation[], opts?: { keepLiveHistory?: boolean }) => {
    try {
      // Restore all state
      // A save written before bounds were derived carries no bases; recover them from the traits that were active
      // when it was written, so re-deriving reproduces its own numbers rather than rebalancing them.
      setGlobalStats(recoverStatBases(gameState.globalStats, activeTraits(gameState.globalTraits, gameState.disabledTraitIds ?? [])));
      setGlobalTraits(gameState.globalTraits);
      setDisabledTraitIds(gameState.disabledTraitIds ?? []);
      setAppliedTraitValues(appliedValuesOf(gameState.modifiers));
      setCascadeOffTraitIds(gameState.cascadeOffTraitIds ?? {});
      setOwnedTraits(gameState.ownedTraits ?? {});
      resetEntityStats(gameState.entityStats ?? {});
      setEntityPositions(gameState.entityPositions ?? {});
      setUniqueStates(gameState.uniqueStates ?? {});
      setGenericStates(gameState.genericStates ?? {});
      setMetEntities(gameState.metEntities ?? []);
      setSeededOwnerIds(gameState.seededOwnerIds ?? null);
      setPlayedLibraryPersonaIds(gameState.playedLibraryPersonaIds ?? []);
      setStrangerAliases(gameState.strangerAliases ?? {});
      setCodePins(gameState.codePins ?? EMPTY_PINS);
      setLoreToggles(gameState.loreToggles ?? NO_LORE_TOGGLES);
      setMediaOverrides(gameState.mediaOverrides ?? NO_MEDIA_OVERRIDES);
      setWorldOptionValues(gameState.worldOptionValues ?? NO_WORLD_OPTION_VALUES);
      setItemInstances(gameState.itemInstances ?? NO_ITEM_INSTANCES);
      setItemEffects(gameState.itemEffects ?? NO_ITEM_EFFECTS);
      setModifiers(withoutTraitCopies(gameState.modifiers) ?? NO_MODIFIERS);
      setBodies(gameState.bodies ?? NO_BODIES);
      setRuntimeItems(gameState.runtimeItems ?? NO_RUNTIME_ITEMS);
      setVisibleEntities(normalizeVisibleEntities(gameState.visibleEntities));
      // Rollback / regenerate also keep the live discovered cast + suppressed names (they carry the
      // player's edits and deletions, which land after the snapshot froze); the rewind handlers prune
      // the cast to the surviving turns themselves.
      if (!opts?.keepLiveHistory) {
        // A loaded save is another playthrough: the old pick may name an entity this one never met.
        setSelectedEntityId(undefined);
        clearStatDeltas();
        setLiveReasoning({ text: "", ms: 0, active: false });
        setDiscoveredEntities(gameState.discoveredEntities ?? []);
        setSuppressedCharacterNames(gameState.suppressedCharacterNames ?? []);
      }
      setLogEntries(gameState.logEntries);
      setGameplayText(gameState.gameplayText);
      setGameTime(gameState.gameTime);
      setStartHour(gameState.startHour ?? null);
      setWeather(isWeatherKind(gameState.weather) ? gameState.weather : 'clear');
      setPlayerStartLocationId(gameState.playerStartLocationId);
      setOpeningPlacement(gameState.openingPlacement);
      // Rollback / regenerate keep the live narration + notes (they carry the player's post-turn edits) and
      // rewind the flat history themselves; the snapshot's frozen copies would revert those edits.
      if (!opts?.keepLiveHistory) {
        setFullMessageHistory(gameState.fullMessageHistory ?? []);
      }
      // The look is a viewing preference: rollback / regenerate keep the live one, a loaded save restores its own.
      if (!opts?.keepLiveHistory) {
        setCharacterData(gameState.characterData);
      }
      setChoices(gameState.choices);
      setIsGameStarted(gameState.isGameStarted);

      // Load notes from the game state or from the latest game state if available
      if (!opts?.keepLiveHistory) {
        if (gameState.playerNotes !== undefined) {
          setPlayerNotes(gameState.playerNotes);
        } else if (gameState.gameStates && gameState.gameStates.length > 0) {
          // Find the latest game state with notes
          const latestStateWithNotes = [...gameState.gameStates].reverse().find(state => state && state.playerNotes !== undefined);
          if (latestStateWithNotes) {
            setPlayerNotes(latestStateWithNotes.playerNotes);
          } else {
            setPlayerNotes('');
          }
        } else {
          setPlayerNotes('');
        }
      }

      // Restore gameStates array for rollback feature
      if (gameState.gameStates) {
        setGameStates(gameState.gameStates);
      }

      // Handle location separately since we need to find the full location object
      if (gameState.locationId && locations) {
        const fullLocation = locations.find(loc => loc.id === gameState.locationId);
        if (fullLocation) {
          setCurrentLocation(fullLocation);
        }
      }

      return true;
    } catch (error) {
      console.error('Error loading game state:', error);
      const loadStateFailed = i18n.t(($) => $.game.gameLog.loadStateFailed);
      toastError(error, { headline: loadStateFailed });
      addSystemLogEntry(loadStateFailed);
      return false;
    }
  }, [addSystemLogEntry, resetEntityStats, clearStatDeltas, setEntityPositions, setUniqueStates, setGenericStates]);

  /** Persist the current turn to IndexedDB as a flat envelope (`currentState` + `stateHistory` +
   *  `APP_VERSION`), stamping `worldName`/`worldId` for per-world folders. A fresh `id` creates a new save;
   *  passing `saveId` overwrites that record in place (the dup-name "overwrite" path). Returns success. */
  // The name of the save the player is currently "in" this session (last loaded or saved). Not persisted —
  // used to prefill the Save dialog so re-saving over the same slot is one step. Cleared per fresh session.
  const [lastSaveName, setLastSaveName] = useState('');
  // Counts successful save loads, so the view settles traits against its world once per load.
  const [saveLoads, setSaveLoads] = useState(0);

  /** Captures the save record now and returns its write, so a later write still holds this moment's state. */
  const prepareSave = useCallback((saveName: string, worldName: string, worldId?: string, saveId?: string, opts?: { isAutosave?: boolean; includeSceneImages?: boolean }): () => Promise<SaveWriteResult> => {
    const isAutosave = opts?.isAutosave ?? false;
    // Scene images ride along only when the player asked for them on this save (autosave never carries
    // them): each is around a megabyte of base64, so a long illustrated session would otherwise write a
    // save an order of magnitude larger than the story in it.
    const keepSceneImages = !isAutosave && (opts?.includeSceneImages ?? false);
    const failed = (error: unknown): SaveWriteResult => {
      console.error('Error saving game:', error);
      if (!isAutosave) {
        const saveFailed = i18n.t(($) => $.game.gameLog.saveFailed);
        toastError(error, { headline: saveFailed });
        addSystemLogEntry(saveFailed);
      }
      return { ok: false, error };
    };
    let draft: SaveRecord;
    try {
      const gameState = saveCurrentGameState();
      gameState.worldName = worldName;
      draft = {
        id: saveId ?? randomUUID(),
        name: saveName,
        worldId,
        // The one canonical flat history; snapshots below are stripped of their own copies (O(N²) on disk).
        messageHistory: gameState.fullMessageHistory ?? [],
        currentState: stripSnapshotHistory(gameState),
        stateHistory: gameStates.map(stripSnapshotHistory), // per-turn snapshots, history-free
        version: APP_VERSION, // stamp the current app version (legacy envelopes used numeric 2 ≙ v1.2)
        dictionaries: runtimeDictionaries, // the player's per-playthrough dictionary set, restored on load
        ...(placeholderRolls.world || placeholderRolls.unique ? { placeholderRolls } : {}),
        ...(Object.keys(memoryPins).length ? { memoryPins } : {}),
        ...(Object.keys(entityVisualPreference).length ? { entityVisualPreference } : {}),
        ...(personaRef ? { persona: personaRef } : {}),
        ...(milestoneSelection ? { milestoneSelection } : {}),
        ...(Object.keys(turnTextEdits).length ? { turnTextEdits } : {}),
        ...(memoryNotes.length ? { memoryNotes } : {}),
        ...(keepSceneImages && Object.keys(sceneImages).length ? { sceneImages } : {}),
        ...(Object.keys(actionAttachments).length ? { actionAttachments } : {}),
        ...(Object.keys(scriptTells).length ? { scriptTells } : {}),
        ...(Object.keys(mentionReadings).length ? { mentionReadings } : {}),
        ...(Object.keys(mentionCorrections).length ? { mentionCorrections } : {}),
        ...(Object.keys(sentActions).length ? { sentActions: mapSentSnapshots(sentActions, historyFree) } : {}),
        ...(actionList.length ? { actionList: mapLiveSnapshots(actionList, historyFree) } : {}),
        ...(openingAction !== null ? { openingAction } : {}),
        ...(drawnOpening ? { drawnOpening } : {}),
        ...(isAutosave ? { isAutosave: true } : {}),
      };
    } catch (error) {
      return () => Promise.resolve(failed(error));
    }
    const record = draft;
    // A save holds its world's books, so a save of a Supporter Copy keeps the marker after the world is gone.
    // The open world's answer stands only once read and only for that world; otherwise ask the store.
    const carried = carriedSupporterCopy.current;
    const known = worldId === openWorldId && worldSupporterCopy !== undefined;
    return async () => {
      try {
        const supporterCopy = carried ?? (known || !worldId
          ? worldSupporterCopy ?? null
          : await Promise.resolve().then(() => WorldStorageService.getSupporterCopy(worldId)).catch(() => null));
        await putSaveRecord(supporterCopy ? { ...record, supporterCopy } : record);
        // Autosave is silent and doesn't become the "current slot": no prefill name, no log line, no toast.
        if (!isAutosave) {
          setLastSaveName(saveName);
          addSystemLogEntry(i18n.t(($) => $.game.gameLog.savedAs, { name: saveName }));
        }
        return { ok: true };
      } catch (error) {
        return failed(error);
      }
    };
  }, [saveCurrentGameState, gameStates, runtimeDictionaries, placeholderRolls, memoryPins, entityVisualPreference, personaRef, milestoneSelection, turnTextEdits, memoryNotes, sceneImages, actionAttachments, scriptTells, mentionReadings, mentionCorrections, sentActions, actionList, openingAction, drawnOpening, addSystemLogEntry, worldSupporterCopy, openWorldId]);

  const saveGame = useCallback(async (...args: Parameters<typeof prepareSave>) => (await prepareSave(...args)()).ok, [prepareSave]);

  // Autosave has failed at least once this session — used to toast only once, re-armed on a later success.
  const autosaveFailedRef = useRef(false);
  /** The autosave in flight, so each one trims against the store its predecessor left. */
  const autosaveQueue = useRef<Promise<unknown>>(Promise.resolve());

  /** Write this turn as a new autosave, then delete the world's oldest past `slots`, so the last `slots` turns
   *  can always be gone back to. `turn` names the save, and a regenerate replaces its turn's autosave. Silent
   *  on success; toasts once per session on failure and keeps trying on later turns. */
  const autosaveGame = useCallback((worldName: string, worldId?: string, turn?: number, slots?: number) => {
    const write = prepareSave(autosaveName(turn), worldName, worldId, undefined, { isAutosave: true });
    const run = autosaveQueue.current.then(async () => {
      const trim = autosavesToTrim(await getAllSaveRecords(), worldName, worldId, slots, turn);
      const result = await write();
      if (result.ok) {
        for (const id of trim) await deleteSaveRecord(id);
        autosaveFailedRef.current = false;
      } else if (!autosaveFailedRef.current) {
        autosaveFailedRef.current = true;
        toastAutosaveFailure(result.error);
      }
      return result.ok;
    });
    autosaveQueue.current = run.catch(() => undefined);
    return run;
  }, [prepareSave]);

  /** Load a save by its record `id` from IndexedDB and restore it. A flat envelope (`isSaveEnvelope`, current or
   *  legacy numeric version) loads directly; an older nested shape is flattened off-thread via the
   *  `convertSaveFile` worker, with a best-effort raw load if conversion throws. Returns success.
   *  `worldEntities` given, the owned trait state and stat values of an entity the playthrough no longer holds
   *  are dropped, and each authored entity's missing stats are backfilled. `vrmStore` is the world's Avatar
   *  store, which a pre-per-entity-Avatar save's chosen Avatar remaps against. `entityOn` picks the entities the
   *  engine places: the In-Play World's. `effects` are the world's, which a save's timed item rows become copies of. */
  const loadGame = useCallback(async (
    saveId: string, locations: GameLocation[], worldStats: Stat[] = [], worldEntities?: readonly (RoutineEntity & Pick<Entity, 'locations' | 'customPersona' | 'stats' | 'enabledWhen'>)[],
    vrmStore?: WorldVrmStore, items?: readonly Item[], ownerStatTraits?: (state: GameState, persona?: PersonaRef) => OwnerStatTraits,
    connections: readonly Connection[] = [], entityOn: (entity: Pick<Entity, 'id'>) => boolean = () => true, effects: readonly Effect[] = [],
  ) => {
    const locationIds = locations.map((l) => l.id);
    const orphanIds = new Set<string>();
    /** The state without Item Instances whose item, owner entity or location the playthrough no longer holds, and its
     *  item effects settled, the dropped ones reversed (Q60). */
    const withoutOrphans = (raw: GameState, persona?: PersonaRef): GameState => {
      const entityIds = worldEntities ? heldEntityIds(worldEntities.map((e) => e.id), raw, persona) : null;
      const player = { ...(persona && { persona }), ...(worldEntities && { entities: worldEntities }) };
      const converted = items ? convertTimedRows(raw, { items, effects, ...player }, (id) => !entityIds || entityIds.has(id)) : { state: raw, dropped: [] };
      // eslint-disable-next-line i18next/no-literal-string -- an orphan id
      for (const key of converted.dropped) orphanIds.add(`timed:${key}`);
      const state = converted.state;
      if (!items || !worldEntities || !entityIds || (!state.itemInstances?.length && !state.modifiers)) return state;
      const { instances, dropped } = withoutOrphanInstances(state.itemInstances ?? [], {
        itemIds: new Set(items.map((item) => item.id)), entityIds, locationIds: new Set(locationIds),
        runtimeItemIds: new Set((state.runtimeItems ?? []).map((r) => r.id)),
      });
      for (const instance of dropped) orphanIds.add(instance.id);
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
    };
    /** One log line for every orphan the load dropped, across the state and its history. */
    const logOrphans = () => {
      if (!orphanIds.size) return;
      addSystemLogEntry(i18n.t(($) => $.game.gameLog.removedOrphans, { count: orphanIds.size }));
    };
    /** The state with its chosen Avatar remapped against the world's Avatar store. */
    const withChosenVrmRemapped = (raw: GameState) => (raw.characterData
      ? { ...raw, characterData: remapChosenVrm(raw.characterData, vrmStore) }
      : raw);
    /** The state with every stat the world has since added, global and each entity's, each stat's bindings re-read
     *  from the world, no entity stat carrying stored code bounds, each position checked against the world, and its
     *  chosen Avatar remapped. */
    const backfilled = (raw: GameState, persona?: PersonaRef) => {
      const state = withoutOrphans(withChosenVrmRemapped(raw), persona);
      const players = refreshGameStateBindings(
        backfillGameStateStats(withoutEntityCodeBounds(state), worldStats), worldStats, worldEntities, worldStatGroups,
      );
      if (!worldEntities) return players;
      // A gated entity's stored places and engine state stay as saved until play reads its gates (Q38).
      const held = new Set(worldEntities.filter((e) => hasAnyGate(e) || !entityOn(e)).map((e) => e.id));
      return withPlacedCast(backfillGameStateEntityStats(players, worldEntities), positionedCast(worldEntities.filter(entityOn), persona), held);
    };
    /** The state with every Unique entity placed by the engine for its own clock, the save's positions and engine
     *  state kept against the world, and followers from before the engine joining as Following. */
    const withPlacedCast = (state: GameState, cast: readonly RoutineEntity[], held: ReadonlySet<string>): GameState => {
      const discovered = state.discoveredEntities ?? [];
      const now = storyMinute(state.gameTime ?? 0, state.startHour != null ? { startHour: state.startHour } : undefined);
      // A save from before the field resolves where page one took place, else where the player stands.
      const playerStart = state.playerStartLocationId ?? pageOneLocationId(state.fullMessageHistory ?? []) ?? state.locationId;
      const world = positionWorld(castCourses(cast, discovered.filter((d) => entityOn(d.entity))), now, state.locationId, locations, connections, undefined, playerStart);
      const { entityFollowers: legacy, ...rest } = state as GameState & { entityFollowers?: string[] };
      const book = reconcileBook(
        {
          positions: { ...runtimePositions(discovered), ...(state.entityPositions ?? {}) },
          uniques: state.uniqueStates ?? {}, generics: state.genericStates ?? {},
        },
        world, legacy ?? [], held,
      );
      const runtimeIds = new Set(discovered.map((d) => d.entity.id));
      const positions = Object.fromEntries(Object.entries(book.positions).filter(([id]) => !runtimeIds.has(id)));
      const { entityPositions: _p, uniqueStates: _u, genericStates: _g, ...base } = rest;
      return {
        ...base,
        ...(playerStart !== undefined && { playerStartLocationId: playerStart }),
        ...(Object.keys(positions).length && { entityPositions: positions }),
        ...(Object.keys(book.uniques).length && { uniqueStates: book.uniques }),
        ...(Object.keys(book.generics).length && { genericStates: book.generics }),
        discoveredEntities: withRuntimePositions([...discovered], book.positions),
      };
    };
    try {
      // IndexedDB returns dynamically-shaped data; narrowed by the runtime checks below.
      const savedData = await getSaveRecord(saveId) as SaveObject | null;

      if (!savedData) {
        addSystemLogEntry(i18n.t(($) => $.game.gameLog.noSaveData));
        return false;
      }
      const locked = lockedFormat('save', savedData);
      if (locked !== undefined) {
        offerContentUpdate('save', locked);
        return false;
      }
      const recordName = (savedData as SaveRecord).name;
      const saveName = recordName ?? i18n.t(($) => $.game.gameLog.defaultSaveName);
      // Loading the autosave leaves the Save box empty (it's a system slot you can't manually overwrite).
      setLastSaveName((savedData as SaveRecord).isAutosave ? '' : saveName);

      // Flat envelope (legacy numeric `2` or current APP_VERSION) — detected by shape, not version.
      if (isSaveEnvelope(savedData)) {
        // Migrate a legacy v1.2 envelope to the current shape (no-op for a save already stamped with
        // APP_VERSION). Same migrateSave the import boundary runs, so both stay in lockstep.
        const migrated = migrateSave(savedData);
        const held = (state: GameState, persona = migrated.persona) => (worldEntities
          ? withHeldOwners(state, heldEntityIds(worldEntities.map((e) => e.id), state, persona))
          : state);
        // Snapshots are history-free post-migration; reconstitute the live current state with the canonical
        // top-level history so loadGameState restores narration/rollback correctly. Backfill any stat the
        // world has since added (e.g. an updated default world) so an older save shows it — additive only.
        const success = loadGameState(
          held(backfilled({ ...migrated.currentState, fullMessageHistory: migrated.messageHistory ?? [] }, migrated.persona)),
          locations,
        );
        if (success) {
          setGameStates(migrated.stateHistory.map((s) => held(backfilled(s, migrated.persona))));
          // Restore the per-playthrough dictionary set; older saves lack it, so keep the entry-seeded set.
          if (Array.isArray(migrated.dictionaries)) setRuntimeBooks(migrated.dictionaries);
          setCarriedSupporterCopy((savedData as SaveRecord).supporterCopy ?? null);
          setPlaceholderRolls(migrated.placeholderRolls ?? {});
          setMemoryPins(migrated.memoryPins ?? {});
          // Absent on saves written before the preference existed ⇒ every entity opens on its image.
          setEntityVisualPreference(migrated.entityVisualPreference ?? {});
          setEntityImageIndex({});
          // Absent on saves written before personas ⇒ no persona, never the player's default.
          setPersonaRef(migrated.persona);
          // Restore accumulated verdicts (T4: sticky, never re-voted); older saves lack the field —
          // the loaded history is then judged fresh in one incremental batch on the next idle tick.
          setMilestoneSelection(migrated.milestoneSelection ?? null);
          // Older saves lack both ⇒ pure AI memory, unchanged behavior.
          setTurnTextEdits(migrated.turnTextEdits ?? {});
          setMemoryNotes(migrated.memoryNotes ?? []);
          // Absent whenever the save was written without images — the story loads with its tag lines and
          // no pictures, which is the default.
          setSceneImages(migrated.sceneImages ?? {});
          // Absent on a save written with no attachments ⇒ none.
          setActionAttachments(restoreAttachments(migrated.actionAttachments));
          setScriptTells(restoreTells(migrated.scriptTells));
          setMentionReadings(restoreMentionReadings(migrated.mentionReadings));
          setMentionCorrections(restoreMentionCorrections(migrated.mentionCorrections));
          // Snapshots load like stateHistory, held against their own persona; undo keeps the live history.
          const loadedSnapshot = ({ state, persona }: ActionSnapshot): ActionSnapshot => ({
            state: held(backfilled(state, persona ?? undefined), persona ?? undefined), persona,
          });
          setSentActions(mapSentSnapshots(restoreSent(migrated.sentActions, isActionSnapshot), loadedSnapshot));
          setOpeningAction(typeof migrated.openingAction === 'string' ? migrated.openingAction : null);
          setDrawnOpening(readOpeningKey(migrated.drawnOpening));
          setPendingAttachments([]);
          setActionList(mapLiveSnapshots(restoreLive(migrated.actionList, isActionSnapshot), loadedSnapshot));
          addSystemLogEntry(loadedLine(recordName, false));
          logOrphans();
          setSaveLoads((n) => n + 1);
        }
        return success;
      }
      // Handle legacy format (version 1 or unversioned)
      else {
        /** Sets every per-save value from a legacy save, or its default, so nothing of the playthrough before it stays. */
        const applyLegacyPerSave = () => {
          const legacy = savedData as SaveRecord;
          // A save that holds no dictionaries keeps the entry-seeded set, as the envelope load does.
          if (Array.isArray(legacy.dictionaries)) setRuntimeBooks(legacy.dictionaries);
          setCarriedSupporterCopy(legacy.supporterCopy ?? null);
          setPlaceholderRolls({});
          setMemoryPins({});
          setEntityVisualPreference({});
          setEntityImageIndex({});
          setPersonaRef(undefined);
          setMilestoneSelection(null);
          setTurnTextEdits({});
          setMemoryNotes([]);
          setSceneImages({});
          setActionAttachments({});
          setScriptTells({});
          setMentionReadings({});
          setMentionCorrections({});
          setSentActions({});
          setOpeningAction(null);
          setDrawnOpening(null);
          setPendingAttachments([]);
          setActionList([]);
        };
        // Show a loading toast for large save files
        const loadingToastId = toast.info(i18n.t(($) => $.game.gameLog.processingSave), {
          position: "top-right",
          autoClose: false,
          hideProgressBar: false,
          closeOnClick: false,
          pauseOnHover: true,
          draggable: false,
          progress: undefined,
        });
        try {
          // Use web worker to convert old save format to prevent UI freezing
          const { convertedData, flattenedStates } = await convertSaveFile(savedData) as { convertedData: GameState; flattenedStates: GameState[] };

          // Close the loading toast
          toast.dismiss(loadingToastId);

          // migrateLegacySaveState brings each snapshot's frozen trait/stat copies up to the current shape (trait
          // aiDescription, body-stat morphBindings, discoveredEntities), as migrateSave does for the envelope.
          const rollbackStates = (flattenedStates ?? []).map((s) => backfilled(migrateLegacySaveState(s)));
          if (rollbackStates.length > 0) {
            // Show toast message for successful conversion
            toast.success(i18n.t(($) => $.game.gameLog.converted), {
              position: "top-right",
              autoClose: 3000,
              hideProgressBar: false,
              closeOnClick: true,
              pauseOnHover: true,
              draggable: true
            });

            addSystemLogEntry(i18n.t(($) => $.game.gameLog.converted));
          }

          const success = loadGameState(backfilled(migrateLegacySaveState(convertedData)), locations);
          if (success) {
            // After the state restore, which sets the raw nested array the converted states replace.
            setGameStates(rollbackStates);
            applyLegacyPerSave();
            addSystemLogEntry(loadedLine(recordName, false));
            logOrphans();
            setSaveLoads((n) => n + 1);
          }
          return success;
        } catch (error) {
          console.error('Error converting old save format:', error);
          toast.dismiss(loadingToastId);
          toastError(error, { headline: i18n.t(($) => $.game.gameLog.convertFailedToast) });

          addSystemLogEntry(i18n.t(($) => $.game.gameLog.convertFailed));

          // Try to load the save anyway (legacy shape, best-effort)
          try {
            // The state restore replaces these only when the save holds rollback states.
            setGameStates([]);
            const success = loadGameState(withChosenVrmRemapped(migrateSnapshotAiMax(migrateSnapshotTraitRows(migrateGlobalFields(savedData as unknown as GameState)))), locations);
            if (success) {
              applyLegacyPerSave();
              addSystemLogEntry(loadedLine(recordName, true));
              setSaveLoads((n) => n + 1);
            }
            return success;
          } catch (loadError) {
            console.error('Error loading game after conversion failure:', loadError);
            const loadFailed = i18n.t(($) => $.game.gameLog.loadFailed);
            toastError(loadError, { headline: loadFailed });
            addSystemLogEntry(loadFailed);
            return false;
          }
        }
      }
    } catch (error) {
      console.error('Error loading game:', error);
      const loadFailed = i18n.t(($) => $.game.gameLog.loadFailed);
      toastError(error, { headline: loadFailed });
      addSystemLogEntry(loadFailed);
      return false;
    }
  }, [loadGameState, addSystemLogEntry, setPlaceholderRolls, worldStatGroups, setCarriedSupporterCopy]);

  // Cleanup web worker when component unmounts
  useEffect(() => {
    return () => {
      // Terminate the web worker when the component unmounts
      terminateWorker();
    };
  }, []);

  // --- Per-page "viewed" state (immersive time-travel) ---
  // Paging back to an earlier turn shows that turn's whole state read-only, without mutating the live
  // (latest-turn) state. Every `view*` field aliases the live value when you're on the latest page, so
  // normal play is unchanged; only when `isViewingPast` do they read the paged snapshot instead.
  // A page counts as "history" only when it has a mechanical snapshot to show. On a save whose snapshots
  // are short of the page count (e.g. a converted deep-nested legacy save), paging back would otherwise
  // flag history mode while every view* silently fell back to the LIVE latest turn — banner + disabled
  // controls contradicting live stats/location. No snapshot ⇒ not viewing past (panels stay live).
  const viewedSnapshot = currentPage < totalPages ? (gameStates[currentPage - 1] ?? null) : null;
  const isViewingPast = viewedSnapshot !== null;
  const viewStats = viewedSnapshot?.globalStats ?? globalStats;
  const viewTraits = viewedSnapshot?.globalTraits ?? globalTraits;
  // Every `view*` below must keep a STABLE identity across renders while the viewed page doesn't change.
  // A fresh `[]` (or a fresh derived array) on each render propagates into consumers' useMemo/useEffect
  // deps — `viewDisabledTraitIds` feeds GameViewer's `viewActiveStats`, whose effect writes state, which
  // re-renders this provider and mints the next fresh array: an unbreakable render loop that only exists
  // on a past page, since the live branch returns the state values themselves.
  const viewDisabledTraitIds = viewedSnapshot ? (viewedSnapshot.disabledTraitIds ?? EMPTY_IDS) : disabledTraitIds;
  const viewOwnedTraits = viewedSnapshot ? (viewedSnapshot.ownedTraits ?? EMPTY_OWNED) : ownedTraits;
  const viewedLedger = viewedSnapshot?.modifiers;
  const pastApplied = useMemo(() => appliedValuesOf(viewedLedger), [viewedLedger]);
  const viewAppliedTraitValues = viewedSnapshot ? pastApplied : appliedTraitValues;
  const viewEntityStats = viewedSnapshot ? (viewedSnapshot.entityStats ?? EMPTY_ENTITY_STATS) : entityStats;
  const viewBodies = viewedSnapshot ? (viewedSnapshot.bodies ?? NO_BODIES) : bodies;
  // The shown turn's Modifier copies, the traits' value copies included.
  const liveModifiers = useMemo(() => withTraitCopies(modifiers, appliedTraitValues), [modifiers, appliedTraitValues]);
  const viewModifiers = viewedSnapshot ? viewedLedger : liveModifiers;
  const viewItemInstances = viewedSnapshot ? (viewedSnapshot.itemInstances ?? NO_ITEM_INSTANCES) : itemInstances;
  const viewItemEffects = viewedSnapshot ? (viewedSnapshot.itemEffects ?? NO_ITEM_EFFECTS) : itemEffects;
  // What the shown turn moved each entity stat: live, this turn's; on a past page, that turn's record.
  const viewEntityStatChanges = viewedSnapshot ? (viewedSnapshot.entityStatChanges ?? EMPTY_ENTITY_CHANGES) : entityStatChanges;
  const viewCodePins = viewedSnapshot ? (viewedSnapshot.codePins ?? EMPTY_PINS) : codePins;
  const viewWorldOptionValues = viewedSnapshot ? (viewedSnapshot.worldOptionValues ?? NO_WORLD_OPTION_VALUES) : worldOptionValues;
  const viewMediaOverrides = viewedSnapshot ? (viewedSnapshot.mediaOverrides ?? NO_MEDIA_OVERRIDES) : mediaOverrides;
  const viewGenericStates = viewedSnapshot ? (viewedSnapshot.genericStates ?? NO_GENERIC_STATES) : genericStates;
  const viewEntityFollowers: readonly string[] = useMemo(
    () => (viewedSnapshot ? followerIds(viewedSnapshot.uniqueStates ?? {}) : entityFollowers), [viewedSnapshot, entityFollowers],
  );
  const viewCharacterData = viewedSnapshot?.characterData ?? characterData;
  const viewVisibleEntities = useMemo(
    () => (viewedSnapshot ? normalizeVisibleEntities(viewedSnapshot.visibleEntities) : visibleEntities),
    [viewedSnapshot, visibleEntities],
  );
  const viewGameTime = viewedSnapshot?.gameTime ?? gameTime;
  // A past page shows the World Weather its turn recorded; a snapshot omits Clear.
  const viewWeather: WeatherKind = viewedSnapshot ? (viewedSnapshot.weather ?? 'clear') : weather;
  const viewLocationId = viewedSnapshot?.locationId ?? currentLocation?.id;
  // Parse the paged turn's assistant message once — choices and notes both live on it.
  const viewedTurn = useMemo(
    () => (viewedSnapshot
      ? parseTurnContent(fullMessageHistory[pageAssistantIndex(currentPage, messagesPerPage)]?.content ?? '')
      : null),
    [viewedSnapshot, fullMessageHistory, currentPage, messagesPerPage],
  );
  // Choices already live on each turn's message JSON; read the paged turn's, else the live choices.
  const viewChoices: Choice[] = viewedSnapshot ? (viewedTurn?.choices ?? EMPTY_CHOICES) : choices;
  // On a past page, infer which of that turn's choices the player acted on by fuzzy-matching the next
  // turn's action (the user message right after this page) against the choice list; [] = custom action.
  // Multiple indices when the action stacked several choices (shift+click).
  const viewSelectedChoice = useMemo(
    () => (viewedSnapshot
      ? matchChoicesToAction(fullMessageHistory[pageNextActionIndex(currentPage, messagesPerPage)]?.content ?? '', viewChoices)
      : EMPTY_INDICES),
    [viewedSnapshot, fullMessageHistory, currentPage, messagesPerPage, viewChoices],
  );
  // Whether the action taken from a past page was the hard-coded continue pseudo-choice, so that page can
  // show it back as the picked option. An exact match, unlike the fuzzy choice inference above.
  const viewContinueUsed = viewedSnapshot
    ? (fullMessageHistory[pageNextActionIndex(currentPage, messagesPerPage)]?.content ?? '').includes(CONTINUE_CHOICE)
    : false;
  // Stat deltas: while live, the animated last-turn changes; while viewing the past, the change this turn
  // made — vs the previous page's stats, or (on the opening turn, which has no predecessor) vs each stat's
  // starting value, so turn 1 still shows its deltas.
  const liveGlobalChips = deltasOf(statDeltas.recent, null);
  const viewStatChanges: Readonly<Record<string, number>> = useMemo(
    () => (viewedSnapshot
      ? pageStatDeltas(viewStats, gameStates[currentPage - 2]?.globalStats)
      : liveGlobalChips),
    [viewedSnapshot, viewStats, gameStates, currentPage, liveGlobalChips],
  );
  // Per-turn player notes: on the current page the live scratchpad; on a past page that turn's frozen notes
  // (from its assistant message), falling back to the snapshot's global notes for pre-per-turn-notes saves.
  const viewNotes = viewedSnapshot
    ? (viewedTurn?.notes ?? viewedSnapshot.playerNotes ?? '')
    : playerNotes;
  // Route a notes edit to the right place: the live scratchpad on the current page, else patch the viewed
  // turn's assistant message so the edit sticks to that turn only.
  const setViewNotes = useCallback((text: string) => {
    if (currentPage >= totalPages) { setPlayerNotes(text); return; }
    const idx = pageAssistantIndex(currentPage, messagesPerPage);
    setFullMessageHistory((prev) => {
      const msg = prev[idx];
      if (!msg || msg.role !== 'assistant') return prev;
      // Bail if the turn JSON doesn't parse — writing a stub would wipe its narration/choices/turnId.
      const parsed = parseTurnContent(msg.content);
      if (!parsed) return prev;
      const next = [...prev];
      next[idx] = { ...msg, content: serializeTurnContent({ ...parsed, notes: text }) };
      return next;
    });
  }, [currentPage, totalPages, messagesPerPage]);

  // A manual stat edit (the in-game slider) is authoritative post-turn state, so it must also update the
  // current page's snapshot — the mechanical baseline a later regenerate of the *next* turn restores from
  // (regenerateState reads gameStates[nextPage - 2] = this page's snapshot). Without this the edit lives
  // only in `globalStats` and gets reverted on the next regenerate. Editing is disabled while viewing the
  // past, so this always targets the latest snapshot; guarded so a not-yet-captured slot is left alone.
  const commitManualStatEdit = useCallback((newStats: PlayerStat[]) => {
    setGlobalStats(newStats);
    const idx = currentPage - 1;
    setGameStates((prev) => (idx >= 0 && idx < prev.length
      ? placeSnapshot(prev, idx, { ...prev[idx], globalStats: newStats })
      : prev));
  }, [currentPage]);

  // The same for an entity's stat. The baseline moves with it, so the edit is not counted as the turn's change.
  // Every write is absolute, so a burst of slider moves between renders lands on the last value without drift.
  const commitManualEntityStatEdit = useCallback((ownerId: string, statId: string, value: number) => {
    const turnChange = entityStatChanges[ownerId]?.[statId] ?? 0;
    setEntityStats((prev) => withEntityStatValue(prev, ownerId, statId, value));
    setEntityStatBaseline((prev) => withEntityStatValue(prev, ownerId, statId, value - turnChange));
    const idx = currentPage - 1;
    setGameStates((prev) => (idx >= 0 && idx < prev.length && prev[idx].entityStats
      ? placeSnapshot(prev, idx, { ...prev[idx], entityStats: withEntityStatValue(prev[idx].entityStats, ownerId, statId, value) })
      : prev));
  }, [currentPage, entityStatChanges]);

  // An undone manual edit puts the old value back into the current page's snapshot, which the edit patched.
  const revertManualStatEditPage = useCallback((ownerId: string | null, statId: string, value: number) => {
    const idx = currentPage - 1;
    setGameStates((prev) => {
      const page = prev[idx];
      if (!page) return prev;
      if (ownerId === null) {
        return placeSnapshot(prev, idx, { ...page, globalStats: page.globalStats.map((s) => (s.id === statId ? { ...s, value } : s)) });
      }
      return page.entityStats ? placeSnapshot(prev, idx, { ...page, entityStats: withEntityStatValue(page.entityStats, ownerId, statId, value) }) : prev;
    });
  }, [currentPage]);

  const value = {
    characterData,
    setCharacterData,
    playerLookStats,
    setPlayerLookStats,
    viewEntityStatEnabled,
    setViewEntityStatEnabled,
    viewEntityLookTraits,
    setViewEntityLookTraits,
    visibleEntities,
    setVisibleEntities,
    discoveredEntities,
    setDiscoveredEntities,
    suppressedCharacterNames,
    setSuppressedCharacterNames,
    logEntries,
    setLogEntries,
    addLogEntry,
    addSystemLogEntry,
    contextMemoryIds,
    setContextMemoryIds,
    rehydratedMemoryIds,
    setRehydratedMemoryIds,
    gameTime,
    setGameTime,
    startHour,
    setStartHour,
    weather,
    setWeather,
    playerStartLocationId,
    setPlayerStartLocationId,
    openingPlacement,
    setOpeningPlacement,
    calendar,
    currentLocation,
    setCurrentLocation,
    changeLocation,
    globalStats,
    setGlobalStats,
    commitManualStatEdit,
    commitManualEntityStatEdit,
    revertManualStatEditPage,
    globalTraits,
    setGlobalTraits,
    disabledTraitIds,
    setDisabledTraitIds,
    appliedTraitValues,
    setAppliedTraitValues,
    cascadeOffTraitIds,
    setCascadeOffTraitIds,
    ownedTraits,
    setOwnedTraits,
    entityStats,
    setEntityStats,
    entityStatBaseline,
    setEntityStatBaseline,
    resetEntityStats,
    entityPositions,
    setEntityPositions,
    entityFollowers,
    entityWaiting,
    uniqueStates,
    setUniqueStates,
    genericStates,
    setGenericStates,
    currentBook,
    applyFollowerState,
    placeCast,
    currentFollowers,
    viewEntityFollowers,
    metEntities,
    setMetEntities,
    seededOwnerIds,
    setSeededOwnerIds,
    playedLibraryPersonaIds,
    setPlayedLibraryPersonaIds,
    strangerAliases,
    setStrangerAliases,
    codePins,
    setCodePins,
    loreToggles,
    setLoreToggles,
    mediaOverrides,
    setMediaOverrides,
    worldOptionValues,
    setWorldOptionValues,
    itemInstances,
    setItemInstances,
    itemEffects,
    setItemEffects,
    modifiers,
    setModifiers,
    bodies,
    setBodies,
    runtimeItems,
    setRuntimeItems,
    runtimeDictionaries,
    setRuntimeDictionaries,
    libraryDictionaries,
    playthroughDictionaries,
    placeholderRolls,
    setPlaceholderRolls,
    sceneImages,
    actionAttachments,
    setActionAttachments,
    scriptTells,
    setScriptTells,
    mentionReadings,
    setMentionReadings,
    mentionCorrections,
    setMentionCorrections,
    correctedReadings,
    openingAction,
    setOpeningAction,
    drawnOpening,
    setDrawnOpening,
    pendingAttachments,
    setPendingAttachments,
    actionList,
    setActionList,
    sentActions,
    setSentActions,
    setSceneImages,
    memoryPins,
    setMemoryPins,
    entityVisualPreference,
    carriedSupporterCopy: carriedMarker,
    setEntityVisualPreference,
    entityImageIndex,
    setEntityImageIndex,
    personaRef,
    setPersonaRef,
    libraryPersona,
    personaPending,
    milestoneSelection,
    setMilestoneSelection,
    turnTextEdits,
    setTurnTextEdits,
    memoryNotes,
    setMemoryNotes,
    runtimeDictionary,
    statDeltas,
    activeTab,
    setActiveTab,
    traitsView,
    setTraitsView,
    selectedEntityId,
    setSelectedEntityId,
    logsEndRef,
    isFlashing,
    setIsFlashing,
    isEditMode,
    setIsEditMode,
    ttsPlayback,
    choices,
    setChoices,
    isGameStarted,
    setIsGameStarted,
    playerInput,
    setPlayerInput,
    isWaitingForAI,
    setIsWaitingForAI,
    isRevealingNarration,
    setIsRevealingNarration,
    narrationSettled,
    setNarrationSettled,
    fullMessageHistory,
    setFullMessageHistory,
    displayedMessages,
    setDisplayedMessages,
    currentPage,
    setUserPage,
    totalPages,
    isViewingPast,
    viewStats,
    viewTraits,
    viewDisabledTraitIds,
    viewOwnedTraits,
    viewAppliedTraitValues,
    viewEntityStats,
    viewBodies,
    viewModifiers,
    viewItemInstances,
    viewItemEffects,
    viewEntityStatChanges,
    viewCodePins,
    viewWorldOptionValues,
    viewMediaOverrides,
    viewGenericStates,
    viewCharacterData,
    viewVisibleEntities,
    viewGameTime,
    viewWeather,
    viewLocationId,
    viewChoices,
    viewSelectedChoice,
    viewContinueUsed,
    viewStatChanges,
    viewNotes,
    setViewNotes,
    gameStates,
    setGameStates,
    playerNotes,
    setPlayerNotes,
    saveGame,
    autosaveGame,
    loadGame,
    saveLoads,
    lastSaveName,
    saveCurrentGameState,
    loadGameState
  };

  return value;
}

type GameplayContextValue = ReturnType<typeof useProvideGameplay>;

const GameplayContext = createContext<GameplayContextValue | null>(null);

/** Access the live playthrough state — character, stats, traits, log, location, message history, choices,
 *  TTS playback, edit/wait flags — plus save/load and state-snapshot callbacks. Throws if called outside
 *  a `GameplayProvider`. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useGameplay = () => {
  const context = useContext(GameplayContext);
  if (!context) {
    throw new Error('useGameplay must be used within a GameplayProvider');
  }
  return context;
};

/** The live playthrough state, or null outside a `GameplayProvider`, such as in the World Editor. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useGameplayOptional = () => useContext(GameplayContext);

/** Provides the live gameplay state (see `useGameplay`); terminates the save-conversion worker on unmount. */
export const GameplayProvider = ({ children }: { children: ReactNode }) => {
  const value = useProvideGameplay();

  return (
    <GameplayContext.Provider value={value}>
      {children}
    </GameplayContext.Provider>
  );
};
