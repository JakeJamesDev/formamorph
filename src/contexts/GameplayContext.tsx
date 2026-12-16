import { randomUUID } from "@/lib/uuid";
import {
  createContext, useContext, useState, useRef, useCallback, useEffect, useMemo, useLayoutEffect, type ReactNode, type SetStateAction,
} from 'react';
import {
  createPlaythroughStore, NO_BODIES, NO_CODE_PINS, NO_ITEM_EFFECTS, NO_ITEM_INSTANCES, NO_MEDIA_OVERRIDES, NO_RUNTIME_ITEMS,
  type PlaythroughStore,
} from '@/lib/playthroughState';
import { putSaveRecord, getSaveRecord, getAllSaveRecords, deleteSaveRecord } from '../components/modals/dbUtils';
import { autosaveName, autosavesToTrim } from '../lib/autosave';
import { toast } from 'react-toastify';
import { toastError } from '@/lib/linkToast';
import { toastAutosaveFailure } from '@/lib/saveFailureToast';
import { convertSaveFile, terminateWorker } from '../lib/saveConversionWorkerUtils';
import { useTtsPlayback } from '../lib/useTtsPlayback';
import { useStableCallback } from '@/lib/useStableCallback';
import {
  buildSaveRecord, buildStateSnapshot, decodeSave, liveValuesOf, storedFormOf,
  type DecodedSave, type FitEntity, type FlattenSave, type LoadNotice, type LoadedPlaythrough, type SaveWorld,
} from '@/lib/saveCodec';
import { offerContentUpdate } from '../lib/needsVersion';
import { loreEntries, NO_LORE_TOGGLES, playthroughBooks } from '../lib/loreToggles';
import { NO_WORLD_OPTION_VALUES } from '../lib/worldOptions';
import { getGameplayText, setGameplayText } from '../lib/gameplayTextStore';
import { turnActivity } from '../lib/turnActivity';
import { setLiveReasoning } from '../lib/reasoningStreamStore';
import { usePlaceholderSession } from './PlaceholderSessionContext';
import { parseTurnContent, serializeTurnContent } from '../lib/turnDigest';
import type { LookStats, LookTraits } from '../lib/avatarLook';
import { correctedMentionReadings } from '../lib/coref/mentionCorrections';
import { NO_ITEM_REDOS } from '../lib/inventory/edit';
import { matchChoicesToAction, CONTINUE_CHOICE } from '../lib/choices';
import { pageStatDeltas } from '../lib/statChanges';
import { pageAssistantIndex, pageNextActionIndex, placeSnapshot } from '../lib/turnHistory';
import { isWeatherKind } from '@/lib/weather';
import { appliedValuesOf, withTraitCopies } from '../lib/traitCopies';
import { backfillEntityStats, entityStatDeltas, withEntityStatValue } from '../lib/entityStats';
import { NO_HIDES, withHide, withStateHides } from '../lib/entityHides';
import { withHideRead } from '../lib/turnPipeline/scriptBook';
import { movedPositions, runtimePositions, withRuntimePositions, type FollowerState } from '../lib/entityFollowing';
import { followerIds, placeAll, waitingIds, type PositionWorld } from '../lib/positionPlay';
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
import type {
  Entity,
  Connection,
  GenericStates,
  EntityStatChanges,
  EntityStatValues,
  EntityPositions,
  ImageAttachment,
  Item,
  Effect,
  GameLocation,
  Stat,
  PlayerStat,
  ChatMessage,
  GameState,
  WeatherKind,
  SaveObject,
  SaveRecord,
  Choice,
  DiscoveredEntity,
  Dictionary,
  PersonaRef,
  TraitsPanelView,
  OwnedTraitStates,
  WorldVrmStore,
  AITurnResult,
} from '@/types';
import WorldStorageService from '../services/WorldStorageService';
import { i18n } from '@/i18n/instance';

/** The log line of a loaded save; a save with no name has sentences of its own. */
function loadedLine(name: string | undefined, withErrors: boolean): string {
  if (name == null) {
    return withErrors ? i18n.t(($) => $.game.gameLog.loadedWithErrorsUnnamed) : i18n.t(($) => $.game.gameLog.loadedFromUnnamed);
  }
  return withErrors ? i18n.t(($) => $.game.gameLog.loadedWithErrors, { name }) : i18n.t(($) => $.game.gameLog.loadedFrom, { name });
}

/** The legacy notices show as the conversion ends, before the state restore; the rest after it. */
const shownBeforeRestore = (notice: LoadNotice): boolean => notice.kind === 'legacyConverted' || notice.kind === 'conversionFailed';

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
const NO_GENERIC_STATES: GenericStates = {};

const EMPTY_ENTITY_STATS: EntityStatValues = {};

/** The provider's store, for one mounted game; the state reads and writes go through it (ADR-0023). */
function useOwnPlaythroughStore(): PlaythroughStore {
  const [store] = useState(() => createPlaythroughStore());
  useEffect(() => () => store.dispose(), [store]);
  return store;
}

/** The store's state as React state: a write schedules its render as a `setState` would, never a forced sync one. */
function useStoreState(store: PlaythroughStore) {
  const [state, setState] = useState(store.getSnapshot);
  useLayoutEffect(() => {
    const read = () => setState(store.getSnapshot());
    // A child's mount effect may have written before this subscribed.
    read();
    return store.subscribe(read);
  }, [store]);
  return state;
}

function useProvideGameplay(store: PlaythroughStore) {
  const {
    characterData, visibleEntities, discoveredEntities, suppressedCharacterNames, logEntries, contextMemoryIds, rehydratedMemoryIds, gameTime,
    startHour, weather, playerStartLocationId, openingPlacement, currentLocation, globalStats, globalTraits, disabledTraitIds, appliedTraitValues,
    cascadeOffTraitIds, ownedTraits, entityStats, entityPositions, uniqueStates, genericStates, entityHides, metEntities, seededOwnerIds,
    playedLibraryPersonaIds, strangerAliases, entityStatBaseline, codePins, loreToggles, mediaOverrides, worldOptionValues, itemInstances,
    itemEffects, modifiers, bodies, runtimeItems, runtimeDictionaries, carriedSupporterCopy, memoryPins, entityVisualPreference, personaRef,
    milestoneSelection, turnTextEdits, memoryNotes, sceneImages, actionAttachments, scriptTells, mentionReadings, mentionCorrections, actionList,
    itemRedos, sentActions, openingAction, drawnOpening, choices, isGameStarted, isWaitingForAI, fullMessageHistory, gameStates, playerNotes,
  } = useStoreState(store);
  const {
    characterData: setCharacterData, visibleEntities: setVisibleEntities, discoveredEntities: setDiscoveredEntities,
    suppressedCharacterNames: setSuppressedCharacterNames, logEntries: setLogEntries, contextMemoryIds: setContextMemoryIds,
    rehydratedMemoryIds: setRehydratedMemoryIds, gameTime: setGameTime, startHour: setStartHour, weather: setWeather,
    playerStartLocationId: setPlayerStartLocationId, openingPlacement: setOpeningPlacement, currentLocation: setCurrentLocation,
    globalStats: setGlobalStats, globalTraits: setGlobalTraits, disabledTraitIds: setDisabledTraitIds, appliedTraitValues: setAppliedTraitValues,
    cascadeOffTraitIds: setCascadeOffTraitIds, ownedTraits: setOwnedTraits, entityStats: setEntityStats, entityPositions: setEntityPositions,
    uniqueStates: setUniqueStates, genericStates: setGenericStates, entityHides: setEntityHides, metEntities: setMetEntities,
    seededOwnerIds: setSeededOwnerIds, playedLibraryPersonaIds: setPlayedLibraryPersonaIds, strangerAliases: setStrangerAliases,
    entityStatBaseline: setEntityStatBaseline, codePins: setCodePins, loreToggles: setLoreToggles, mediaOverrides: setMediaOverrides,
    worldOptionValues: setWorldOptionValues, itemInstances: setItemInstances, itemEffects: setItemEffects, modifiers: setModifiers,
    bodies: setBodies, runtimeItems: setRuntimeItems, runtimeDictionaries: setRuntimeBooks, carriedSupporterCopy: setCarriedSupporterCopy,
    memoryPins: setMemoryPins, entityVisualPreference: setEntityVisualPreference, personaRef: setPersonaRef,
    milestoneSelection: setMilestoneSelection, turnTextEdits: setTurnTextEdits, memoryNotes: setMemoryNotes, sceneImages: setSceneImages,
    actionAttachments: setActionAttachments, scriptTells: setScriptTells, mentionReadings: setMentionReadings,
    mentionCorrections: setMentionCorrections, actionList: setActionList, itemRedos: setItemRedos, sentActions: setSentActions,
    openingAction: setOpeningAction, drawnOpening: setDrawnOpening, choices: setChoices, isGameStarted: setIsGameStarted,
    isWaitingForAI: setIsWaitingForAI, fullMessageHistory: setFullMessageHistory, gameStates: setGameStates, playerNotes: setPlayerNotes,
  } = store.setters;
  const set = store.setters;
  // The single object every clock reader passes to gameClock. Undefined while the story has no measured
  // opening, which is what makes "never asked" and "asked before this feature existed" the same code path
  // as the shipped default rather than a special case at each call site.
  const calendar = useMemo<WorldCalendar | undefined>(
    () => (startHour !== null ? { startHour } : undefined),
    [startHour],
  );
  const entityFollowers = useMemo(() => followerIds(uniqueStates), [uniqueStates]);
  const entityWaiting = useMemo(() => waitingIds(uniqueStates), [uniqueStates]);
  /** The followers as the latest write left them, ahead of the render. */
  const currentFollowers = useCallback(() => followerIds(store.get('uniqueStates')), [store]);
  // The runtime character ids, so a join can tell their positions from the world entities'. A join adds its
  // peeled ids at once, so a move in the same batch reads them.
  const runtimeIdsRef = useRef<ReadonlySet<string>>(new Set());
  runtimeIdsRef.current = new Set([...runtimeIdsRef.current, ...discoveredEntities.map((d) => d.entity.id)]);
  /** Writes `moved` over the live positions: a runtime character's onto its anchor, `added` ones included. */
  const placeMoved = useCallback((moved: Readonly<EntityPositions>, added: readonly DiscoveredEntity[] = []) => {
    if (added.length) runtimeIdsRef.current = new Set([...runtimeIdsRef.current, ...added.map((d) => d.entity.id)]);
    const runtimeIds = runtimeIdsRef.current;
    const world = Object.fromEntries(Object.entries(moved).filter(([id]) => !runtimeIds.has(id)));
    if (Object.keys(world).length) setEntityPositions((positions) => ({ ...positions, ...world }));
    if (added.length || Object.keys(world).length < Object.keys(moved).length) {
      setDiscoveredEntities((prev) => {
        const fresh = added.filter((d) => !prev.some((known) => known.entity.id === d.entity.id));
        return withRuntimePositions(fresh.length ? [...prev, ...fresh] : prev, moved);
      });
    }
  }, [setEntityPositions, setDiscoveredEntities]);
  /** Where every Unique entity and Generic Entity Instance stands and its engine state, as the latest write left them. */
  const currentBook = useCallback((): FollowerState => ({
    positions: { ...runtimePositions(store.get('discoveredEntities')), ...store.get('entityPositions') },
    uniques: store.get('uniqueStates'),
    generics: store.get('genericStates'),
    hides: store.get('entityHides'),
  }), [store]);
  /** Puts a book in place: its engine state, and the positions that differ from the live ones. */
  const applyFollowerState = useCallback((state: FollowerState) => {
    const live = currentBook();
    setUniqueStates(state.uniques);
    if (state.generics !== live.generics) setGenericStates(state.generics);
    if (state.hides !== live.hides) setEntityHides(state.hides);
    const moved = movedPositions(state.positions, live.positions);
    const gone = Object.keys(live.positions).filter((id) => !(id in state.positions) && !runtimeIdsRef.current.has(id));
    if (gone.length) setEntityPositions((positions) => Object.fromEntries(Object.entries(positions).filter(([id]) => !gone.includes(id))));
    if (Object.keys(moved).length) placeMoved(moved);
  }, [currentBook, setUniqueStates, setGenericStates, setEntityHides, setEntityPositions, placeMoved]);
  /** Every Unique entity placed by the engine for `world`: the clock moved or the player did. */
  const placeCast = useCallback((world: PositionWorld) => {
    applyFollowerState(placeAll(currentBook(), world));
  }, [applyFollowerState, currentBook]);
  const entityStatChanges = useMemo(() => entityStatDeltas(entityStats, entityStatBaseline), [entityStats, entityStatBaseline]);
  /** Put the entity stats back to `values`, as a turn that moved nothing yet. */
  const resetEntityStats = useCallback((values: EntityStatValues) => {
    setEntityStats(values);
    setEntityStatBaseline(values);
  }, [setEntityStats, setEntityStatBaseline]);
  // Seeding a new playthrough's books drops the carried marker; a load sets its own.
  const setRuntimeDictionaries = useCallback((books: SetStateAction<Dictionary[]>) => {
    setCarriedSupporterCopy(null);
    setRuntimeBooks(books);
  }, [setCarriedSupporterCopy, setRuntimeBooks]);
  // Frozen placeholder rolls for this playthrough (see lib/placeholders). Owned by the world session, which
  // opens before this provider mounts so the pre-game pickers share these values; re-exposed here because
  // the save envelope carries them and every gameplay reader already goes through this context.
  const {
    rolls: placeholderRolls, setRolls: setPlaceholderRolls, setPersona: setSessionPersona, setLibraryAdditions: setSessionLibraryAdditions,
  } = usePlaceholderSession();
  // Which picture of each entity's gallery is on screen, keyed by entity id. Runtime-only and deliberately
  // absent from the save envelope: where you had paged to is a property of looking at something, not of the
  // playthrough, so a load starts every entity back at its primary.
  const [entityImageIndex, setEntityImageIndex] = useState<Record<string, number>>({});
  // The same for each location's backdrop, keyed by location id.
  const [locationImageIndex, setLocationImageIndex] = useState<Record<string, number>>({});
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
  }, [personaRef, libraryPersona, entityStats, setEntityStats]);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    return registerDevHook('setPersona', (ref: PersonaRef | undefined) => setPersonaRef(ref));
  }, [setPersonaRef]);
  // DEV: `__fmDev.weather()` reads the World Weather; `__fmDev.weather('storm')` sets it.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    // eslint-disable-next-line i18next/no-literal-string -- a dev hook name
    return registerDevHook('weather', (next?: WeatherKind) => {
      if (next !== undefined && isWeatherKind(next)) setWeather(next);
      return next ?? store.get('weather');
    });
  }, [store, setWeather]);
  // The images waiting in the action box.
  const [pendingAttachments, setPendingAttachments] = useState<ImageAttachment[]>([]);
  // The Mention Readings with the player's corrections overlaid.
  const correctedReadings = useMemo(() => correctedMentionReadings(mentionReadings, mentionCorrections), [mentionReadings, mentionCorrections]);
  // The books in play: the save's, plus the world's shipped-off books a script may switch on.
  const playthroughDictionaries = useMemo(() => playthroughBooks(runtimeDictionaries, worldBooks), [runtimeDictionaries, worldBooks]);
  // The enabled entries the injection pipeline reads, with the lore overlay applied.
  const runtimeDictionary = useMemo(() => loreEntries(playthroughDictionaries, loreToggles), [playthroughDictionaries, loreToggles]);
  const libraryDictionaries = useMemo(() => libraryBooksInPlay(runtimeDictionaries, worldBooks), [runtimeDictionaries, worldBooks]);
  const added = useMemo(() => addedCharacters(discoveredEntities), [discoveredEntities]);
  // Added characters' and library books' placeholders join the session's set, and their Wildcards are drawn.
  useEffect(() => { setSessionLibraryAdditions(added, libraryDictionaries); }, [added, libraryDictionaries, setSessionLibraryAdditions]);
  // Every live chip and band. Entity rows follow the turn's entity deltas; the global ones are written.
  // A stats updater runs at its write, so a regen `add` after it reads the changes it filled.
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
  const [playerInput, setPlayerInput] = useState('');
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
  const [displayedMessages, setDisplayedMessages] = useState<ChatMessage[]>([]);
  // The page the player has deliberately paged back to; null means "follow the latest turn".
  const [userPage, setUserPage] = useState<number | null>(null);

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
  }, [gameTime, setLogEntries]);

  /** Log something that happened in the story — it carries an in-world timestamp. */
  const addLogEntry = useCallback((entry: string) => pushLogEntry(entry, 'world'), [pushLogEntry]);

  /** Log something that happened to the app rather than in the story (saves, load failures, aborted
   *  requests). Shown without a timestamp: story time has nothing to say about when you pressed save. */
  const addSystemLogEntry = useCallback((entry: string) => pushLogEntry(entry, 'system'), [pushLogEntry]);

  const changeLocation = useCallback((newLocation: GameLocation) => {
    setCurrentLocation(newLocation);
    addLogEntry(i18n.t(($) => $.game.gameLog.enteredLocation, { name: newLocation.name }));
  }, [addLogEntry, setCurrentLocation]);

  // Note: flattenNestedGameStates has been moved to a web worker to prevent UI freezing

  const snapshotThisRender = useCallback((): GameState => buildStateSnapshot({
    globalStats, globalTraits, disabledTraitIds, appliedTraitValues, cascadeOffTraitIds, ownedTraits, entityStats, entityStatChanges,
    entityPositions, uniqueStates, genericStates, entityHides, metEntities, seededOwnerIds, playedLibraryPersonaIds, strangerAliases, codePins,
    loreToggles, mediaOverrides, worldOptionValues, itemInstances, runtimeItems, itemEffects, modifiers, bodies, visibleEntities,
    discoveredEntities, suppressedCharacterNames, logEntries, currentLocation, gameTime, startHour, weather, playerStartLocationId,
    openingPlacement, fullMessageHistory, characterData, choices, isGameStarted, playerNotes,
  }, { timestamp: new Date().toISOString(), gameplayText: getGameplayText(), currentPage }), [globalStats, globalTraits, disabledTraitIds, appliedTraitValues, cascadeOffTraitIds, ownedTraits, entityStats, entityPositions, uniqueStates, genericStates, entityHides, metEntities, seededOwnerIds, playedLibraryPersonaIds, strangerAliases, entityStatChanges, codePins, loreToggles, mediaOverrides, worldOptionValues, itemInstances, runtimeItems, itemEffects, modifiers, bodies, visibleEntities, discoveredEntities, suppressedCharacterNames, logEntries,
      currentLocation, gameTime, startHour, weather, playerStartLocationId, openingPlacement, fullMessageHistory, characterData, choices, isGameStarted, playerNotes, currentPage]);
  /** Snapshot the live gameplay state through the Save Codec.
   *
   *  One identity for the session, reading the latest committed state. Call it on demand only: no eager memo
   *  or effect may depend on it to follow state. */
  const saveCurrentGameState = useStableCallback(snapshotThisRender);

  /** Restore a `GameState` into the live gameplay state through the Save Codec's live values, resolving
   *  `locationId` against `locations`. Returns false and toasts on failure. */
  const loadGameState = useCallback((gameState: GameState, locations: GameLocation[], opts?: { keepLiveHistory?: boolean }) => {
    try {
      const live = liveValuesOf(gameState);
      set.globalStats(live.globalStats);
      set.globalTraits(gameState.globalTraits);
      set.disabledTraitIds(gameState.disabledTraitIds ?? []);
      set.appliedTraitValues(live.appliedTraitValues);
      set.cascadeOffTraitIds(gameState.cascadeOffTraitIds ?? {});
      set.ownedTraits(gameState.ownedTraits ?? {});
      resetEntityStats(gameState.entityStats ?? {});
      set.entityPositions(gameState.entityPositions ?? {});
      set.uniqueStates(gameState.uniqueStates ?? {});
      set.genericStates(gameState.genericStates ?? {});
      set.entityHides(gameState.entityHides ?? NO_HIDES);
      set.metEntities(gameState.metEntities ?? []);
      set.seededOwnerIds(gameState.seededOwnerIds ?? null);
      set.playedLibraryPersonaIds(gameState.playedLibraryPersonaIds ?? []);
      set.strangerAliases(gameState.strangerAliases ?? {});
      set.codePins(gameState.codePins ?? NO_CODE_PINS);
      set.loreToggles(gameState.loreToggles ?? NO_LORE_TOGGLES);
      set.mediaOverrides(gameState.mediaOverrides ?? NO_MEDIA_OVERRIDES);
      set.worldOptionValues(gameState.worldOptionValues ?? NO_WORLD_OPTION_VALUES);
      set.itemInstances(gameState.itemInstances ?? NO_ITEM_INSTANCES);
      set.itemEffects(gameState.itemEffects ?? NO_ITEM_EFFECTS);
      set.modifiers(live.modifiers);
      set.bodies(gameState.bodies ?? NO_BODIES);
      set.runtimeItems(gameState.runtimeItems ?? NO_RUNTIME_ITEMS);
      set.visibleEntities(live.visibleEntities);
      // Rollback / regenerate also keep the live discovered cast + suppressed names (they carry the
      // player's edits and deletions, which land after the snapshot froze); the rewind handlers prune
      // the cast to the surviving turns themselves.
      if (!opts?.keepLiveHistory) {
        // A loaded save is another playthrough: the old pick may name an entity this one never met.
        setSelectedEntityId(undefined);
        clearStatDeltas();
        setLiveReasoning({ text: "", ms: 0, active: false });
        set.discoveredEntities(gameState.discoveredEntities ?? []);
        set.suppressedCharacterNames(gameState.suppressedCharacterNames ?? []);
      }
      set.logEntries(gameState.logEntries);
      setGameplayText(gameState.gameplayText);
      set.gameTime(gameState.gameTime);
      set.startHour(gameState.startHour ?? null);
      set.weather(live.weather);
      set.playerStartLocationId(gameState.playerStartLocationId);
      set.openingPlacement(gameState.openingPlacement);
      // Rollback / regenerate keep the live narration + notes (they carry the player's post-turn edits) and
      // rewind the flat history themselves; the snapshot's frozen copies would revert those edits.
      if (!opts?.keepLiveHistory) {
        set.fullMessageHistory(gameState.fullMessageHistory ?? []);
      }
      // The look is a viewing preference: rollback / regenerate keep the live one, a loaded save restores its own.
      if (!opts?.keepLiveHistory) {
        set.characterData(gameState.characterData);
      }
      set.choices(gameState.choices);
      set.isGameStarted(gameState.isGameStarted);

      if (!opts?.keepLiveHistory) set.playerNotes(live.playerNotes);

      // Restore gameStates array for rollback feature
      if (gameState.gameStates) {
        set.gameStates(gameState.gameStates);
      }

      // Handle location separately since we need to find the full location object
      if (gameState.locationId && locations) {
        const fullLocation = locations.find(loc => loc.id === gameState.locationId);
        if (fullLocation) {
          set.currentLocation(fullLocation);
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
  }, [addSystemLogEntry, resetEntityStats, clearStatDeltas, set]);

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
      draft = buildSaveRecord(gameState, gameStates, {
        runtimeDictionaries, placeholderRolls, memoryPins, entityVisualPreference, personaRef, milestoneSelection, turnTextEdits, memoryNotes,
        sceneImages, actionAttachments, scriptTells, mentionReadings, mentionCorrections, sentActions, actionList, openingAction, drawnOpening,
      }, { id: saveId ?? randomUUID(), name: saveName, worldName, worldId, isAutosave, includeSceneImages: opts?.includeSceneImages ?? false });
    } catch (error) {
      return () => Promise.resolve(failed(error));
    }
    const record = draft;
    // A save holds its world's books, so a save of a Supporter Copy keeps the marker after the world is gone.
    // The open world's answer stands only once read and only for that world; otherwise ask the store.
    const carried = store.get('carriedSupporterCopy');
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
  }, [saveCurrentGameState, gameStates, runtimeDictionaries, placeholderRolls, memoryPins, entityVisualPreference, personaRef, milestoneSelection, turnTextEdits, memoryNotes, sceneImages, actionAttachments, scriptTells, mentionReadings, mentionCorrections, sentActions, actionList, openingAction, drawnOpening, addSystemLogEntry, worldSupporterCopy, openWorldId, store]);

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

  /** Restores a decoded save: the state first, then, when that succeeds, the rollback states and every per-save value. */
  const applyLoaded = useCallback(({ state, rollbackStates, perSave }: LoadedPlaythrough, locations: GameLocation[]): boolean => {
    if (!loadGameState(state, locations)) return false;
    set.gameStates(rollbackStates);
    const {
      runtimeDictionaries: books, carriedSupporterCopy: marker, placeholderRolls: rolls, memoryPins: pins, entityVisualPreference: visuals,
      entityImageIndex: imageIndex, locationImageIndex: locationIndex, personaRef: persona, milestoneSelection: selection, turnTextEdits: textEdits, memoryNotes: notes,
      sceneImages: images, actionAttachments: attachments, scriptTells: tells, mentionReadings: readings, mentionCorrections: corrections,
      sentActions: sent, openingAction: opening, drawnOpening: drawn, pendingAttachments: pending, actionList: listed, ...missed
    } = perSave;
    // A per-save value the decode gains must be set below.
    missed satisfies Record<string, never>;
    // A save that holds no dictionaries keeps the entry-seeded set.
    if (books) set.runtimeDictionaries(books);
    set.carriedSupporterCopy(marker);
    setPlaceholderRolls(rolls);
    set.memoryPins(pins);
    set.entityVisualPreference(visuals);
    setEntityImageIndex(imageIndex);
    setLocationImageIndex(locationIndex);
    set.personaRef(persona);
    set.milestoneSelection(selection);
    set.turnTextEdits(textEdits);
    set.memoryNotes(notes);
    set.sceneImages(images);
    set.actionAttachments(attachments);
    set.scriptTells(tells);
    set.mentionReadings(readings);
    set.mentionCorrections(corrections);
    set.sentActions(sent);
    set.openingAction(opening);
    set.drawnOpening(drawn);
    setPendingAttachments(pending);
    set.actionList(listed);
    set.itemRedos(NO_ITEM_REDOS);
    return true;
  }, [loadGameState, setPlaceholderRolls, set]);

  /** Shows what a load reported. */
  const showLoadNotice = useCallback((notice: LoadNotice) => {
    switch (notice.kind) {
      case 'lockedFormat': offerContentUpdate('save', notice.format); return;
      case 'orphansRemoved': addSystemLogEntry(i18n.t(($) => $.game.gameLog.removedOrphans, { count: notice.count })); return;
      case 'legacyConverted':
        toast.success(i18n.t(($) => $.game.gameLog.converted), {
          position: "top-right", autoClose: 3000, hideProgressBar: false, closeOnClick: true, pauseOnHover: true, draggable: true,
        });
        return;
      case 'conversionFailed':
        console.error('Error converting old save format:', notice.error);
        toastError(notice.error, { headline: i18n.t(($) => $.game.gameLog.convertFailedToast) });
        return;
      case 'rawLoadFailed': {
        console.error('Error loading game after conversion failure:', notice.error);
        const loadFailed = i18n.t(($) => $.game.gameLog.loadFailed);
        toastError(notice.error, { headline: loadFailed });
        addSystemLogEntry(loadFailed);
        return;
      }
      default: notice satisfies never;
    }
  }, [addSystemLogEntry]);

  /** Load a save by its record `id` from IndexedDB, decode it through the Save Codec against the open world, and
   *  apply it. Returns success. The arguments after `saveId` are the codec's world values; `entityOn` picks the
   *  entities the engine places: the In-Play World's. */
  const loadGame = useCallback(async (
    saveId: string, locations: GameLocation[], worldStats: Stat[] = [], worldEntities?: readonly FitEntity[],
    vrmStore?: WorldVrmStore, items?: readonly Item[], ownerStatTraits?: SaveWorld['ownerStatTraits'],
    connections: readonly Connection[] = [], entityOn: (entity: Pick<Entity, 'id'>) => boolean = () => true, effects: readonly Effect[] = [],
  ) => {
    const world: SaveWorld = {
      locations, worldStats, worldEntities, vrmStore, items, ownerStatTraits, connections, entityOn, effects, statGroups: worldStatGroups,
    };
    try {
      // IndexedDB returns dynamically-shaped data; the codec reads its form.
      const savedData = await getSaveRecord(saveId) as SaveObject | null;

      if (!savedData) {
        addSystemLogEntry(i18n.t(($) => $.game.gameLog.noSaveData));
        return false;
      }
      const form = storedFormOf(savedData);
      const recordName = (savedData as SaveRecord).name;
      if (form.kind !== 'locked') {
        const saveName = recordName ?? i18n.t(($) => $.game.gameLog.defaultSaveName);
        // Loading the autosave leaves the Save box empty (it's a system slot you can't manually overwrite).
        setLastSaveName((savedData as SaveRecord).isAutosave ? '' : saveName);
      }
      // A legacy record converts in the worker, which can take a while on a large save.
      const progressToast = form.kind === 'legacy'
        ? toast.info(i18n.t(($) => $.game.gameLog.processingSave), {
          position: "top-right", autoClose: false, hideProgressBar: false, closeOnClick: false, pauseOnHover: true, draggable: false,
          progress: undefined,
        })
        : undefined;
      let decoded: DecodedSave;
      try {
        // The worker client returns its result untyped; the worker resolves to the flatten step's shape.
        decoded = await decodeSave(savedData, world, convertSaveFile as FlattenSave);
      } finally {
        if (progressToast !== undefined) toast.dismiss(progressToast);
      }
      const { playthrough, notices } = decoded;
      notices.filter(shownBeforeRestore).forEach(showLoadNotice);
      const shownAfterRestore = notices.filter((n) => !shownBeforeRestore(n));
      if (!playthrough) {
        shownAfterRestore.forEach(showLoadNotice);
        return false;
      }
      const success = applyLoaded(playthrough, locations);
      if (success) {
        addSystemLogEntry(loadedLine(recordName, notices.some((n) => n.kind === 'conversionFailed')));
        shownAfterRestore.forEach(showLoadNotice);
        setSaveLoads((n) => n + 1);
      }
      return success;
    } catch (error) {
      console.error('Error loading game:', error);
      const loadFailed = i18n.t(($) => $.game.gameLog.loadFailed);
      toastError(error, { headline: loadFailed });
      addSystemLogEntry(loadFailed);
      return false;
    }
  }, [applyLoaded, showLoadNotice, addSystemLogEntry, worldStatGroups]);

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
  const viewCodePins = viewedSnapshot ? (viewedSnapshot.codePins ?? NO_CODE_PINS) : codePins;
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
  // Rewrites one page's stored turn.
  const patchPageTurn = useCallback((page: number, patch: (turn: AITurnResult) => AITurnResult) => {
    const idx = pageAssistantIndex(page, messagesPerPage);
    setFullMessageHistory((prev) => {
      const msg = prev[idx];
      if (!msg || msg.role !== 'assistant') return prev;
      // Bail if the turn JSON doesn't parse — writing a stub would wipe its narration/choices/turnId.
      const parsed = parseTurnContent(msg.content);
      if (!parsed) return prev;
      const next = [...prev];
      next[idx] = { ...msg, content: serializeTurnContent(patch(parsed)) };
      return next;
    });
  }, [messagesPerPage, setFullMessageHistory]);
  // Route a notes edit to the right place: the live scratchpad on the current page, else patch the viewed
  // turn's assistant message so the edit sticks to that turn only.
  const setViewNotes = useCallback((text: string) => {
    if (currentPage >= totalPages) { setPlayerNotes(text); return; }
    patchPageTurn(currentPage, (turn) => ({ ...turn, notes: text }));
  }, [currentPage, totalPages, patchPageTurn, setPlayerNotes]);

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
  }, [currentPage, setGlobalStats, setGameStates]);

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
  }, [currentPage, entityStatChanges, setEntityStats, setEntityStatBaseline, setGameStates]);

  /** Hides `entityId` where the player stands, or shows it. The page's snapshot takes it too, so a re-roll of the next
   *  turn keeps it, and the page's own turn keeps the Hide its scripts read. A page snapshotted somewhere else is left
   *  alone. */
  const setEntityHidden = useCallback((entityId: string, hidden: boolean) => {
    const at = currentLocation?.id;
    if (!at) return;
    setEntityHides(withHide(store.get('entityHides'), entityId, hidden ? at : null));
    const idx = currentPage - 1;
    const page = gameStates[idx];
    if (page?.locationId !== at) return;
    setGameStates((prev) => (prev[idx]
      ? placeSnapshot(prev, idx, withStateHides(prev[idx], withHide(prev[idx].entityHides ?? NO_HIDES, entityId, hidden ? at : null)))
      : prev));
    const was = page.entityHides?.[entityId];
    patchPageTurn(currentPage, (turn) => ({ ...turn, scriptBook: withHideRead(turn.scriptBook, entityId, was) }));
  }, [store, currentLocation, currentPage, gameStates, patchPageTurn, setEntityHides, setGameStates]);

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
  }, [currentPage, setGameStates]);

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
    entityHides,
    setEntityHides,
    setEntityHidden,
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
    itemRedos,
    setItemRedos,
    sentActions,
    setSentActions,
    setSceneImages,
    memoryPins,
    setMemoryPins,
    entityVisualPreference,
    carriedSupporterCopy,
    setEntityVisualPreference,
    entityImageIndex,
    setEntityImageIndex,
    locationImageIndex,
    setLocationImageIndex,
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

const PlaythroughStoreContext = createContext<PlaythroughStore | null>(null);

/** The mounted game's Playthrough Store. Throws outside a `GameplayProvider`. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const usePlaythroughStore = (): PlaythroughStore => {
  const store = useContext(PlaythroughStoreContext);
  if (!store) {
    throw new Error('usePlaythroughStore must be used within a GameplayProvider');
  }
  return store;
};

/** Provides the live gameplay state (see `useGameplay`) and its store; terminates the save-conversion worker on unmount. */
export const GameplayProvider = ({ children }: { children: ReactNode }) => {
  const store = useOwnPlaythroughStore();
  const value = useProvideGameplay(store);

  return (
    <PlaythroughStoreContext.Provider value={store}>
      <GameplayContext.Provider value={value}>
        {children}
      </GameplayContext.Provider>
    </PlaythroughStoreContext.Provider>
  );
};
