import { randomUUID } from "@/lib/uuid";
import {
  createContext, useContext, useState, useRef, useCallback, useEffect, useMemo, useLayoutEffect, type ReactNode,
} from 'react';
import { createPlaythroughStore, type PlaythroughState, type PlaythroughStore } from '@/lib/playthroughState';
import { putSaveRecord, getSaveRecord, getAllSaveRecords, deleteSaveRecord } from '../components/modals/dbUtils';
import { autosaveName, autosavesToTrim } from '../lib/autosave';
import { toast } from 'react-toastify';
import { toastError } from '@/lib/linkToast';
import { toastAutosaveFailure } from '@/lib/saveFailureToast';
import { convertSaveFile, terminateWorker } from '../lib/saveConversionWorkerUtils';
import { useTtsPlayback, type TtsEngine } from '../lib/useTtsPlayback';
import { createGameViewStore, type GameViewStore } from '@/lib/gameViewState';
import { GameViewStoreContext } from './GameViewStoreContext';
import { useStableCallback } from '@/lib/useStableCallback';
import {
  buildSaveRecord, buildStateSnapshot, decodeSave, KEPT_ON_TURN_RESTORE, loadedStoreState, perSaveOf, stateSlicesOf, storedFormOf, writeSlices,
  type DecodedSave, type FitEntity, type FlattenSave, type LoadNotice, type LoadedPlaythrough, type SaveWorld,
} from '@/lib/saveCodec';
import { offerContentUpdate } from '../lib/needsVersion';
import { getGameplayText, setGameplayText } from '../lib/gameplayTextStore';
import { turnActivity } from '../lib/turnActivity';
import { setLiveReasoning } from '../lib/reasoningStreamStore';
import { usePlaceholderSession } from './PlaceholderSessionContext';
import { useStoreSlice } from './storeSlice';
import { pageOn } from '../lib/turnHistory';
import { isWeatherKind } from '@/lib/weather';
import { backfillEntityStats, entityStatDeltas } from '../lib/entityStats';
import { useShownStatDeltas, useStatDeltaTimers, type FollowedStatDeltas, type StatDeltaCalls, type StatDeltas } from '../lib/useStatDeltas';
import { logTo } from '../lib/playthroughWrites';
import { trackRuntimeIds } from '../lib/followerBook';
import { registerDevHook } from '../lib/devRouter';
import { useLibraryEntity } from '../lib/useLibraryEntity';
import { bindCarriedBlueprints, blueprintBindWorld } from '../lib/blueprintTravel';
import { playLibraryStats } from '../lib/portableStats';
import { useGameData } from './GameDataContext';
import { addedCharacters } from '../lib/ownedTraitsInPlay';
import { libraryBooksInPlay } from '../lib/dictionarySelection';
import type {
  Entity,
  Connection,
  Item,
  Effect,
  GameLocation,
  Stat,
  GameState,
  WeatherKind,
  SaveObject,
  SaveRecord,
  PersonaRef,
  WorldVrmStore,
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

const EMPTY_STATS = {};

/** The provider's store, for one mounted game; the state reads and writes go through it (ADR-0023). */
function useOwnPlaythroughStore(): PlaythroughStore {
  const [store] = useState(() => createPlaythroughStore());
  useEffect(() => () => store.dispose(), [store]);
  // Every runtime character id seen this session joins the slice the follower writers read.
  useLayoutEffect(() => trackRuntimeIds(store), [store]);
  return store;
}

/** The provider's Game View Store, for one mounted game. */
function useOwnGameViewStore(): GameViewStore {
  const [store] = useState(() => createGameViewStore());
  useEffect(() => () => store.dispose(), [store]);
  return store;
}

/** One slice of the provider's own store. */
const useOwnSlice = <K extends keyof PlaythroughState>(store: PlaythroughStore, key: K) => useStoreSlice(store, key) as PlaythroughState[K];

/** The library persona, read live: its copies bind to this world's blueprints, its stat Links resolve against them. */
function useProvideLibraryPersona(store: PlaythroughStore) {
  const personaRef = useOwnSlice(store, 'personaRef');
  const { entity: storedPersona, pending: personaPending } = useLibraryEntity(
    personaRef?.source === 'library' ? personaRef.entityId : null,
  );
  const { worldPlaceholders, placeholderGroups, stats: worldStats, statGroups: worldStatGroups } = useGameData();
  const { setPersona: setSessionPersona } = usePlaceholderSession();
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
    // A subscription, not a slice read, so a stat write renders no provider.
    let seen: PlaythroughState['entityStats'];
    // An updater, so a write queued behind an open draft backfills the stats that draft lands.
    const backfill = () => {
      store.set('entityStats', (prev) => backfillEntityStats(prev, [libraryPersona]));
      seen = store.get('entityStats');
    };
    backfill();
    return store.subscribe(() => { if (store.get('entityStats') !== seen) backfill(); });
  }, [store, personaRef, libraryPersona]);
  return useMemo(() => ({ libraryPersona, personaPending }), [libraryPersona, personaPending]);
}

/** The play effects that follow the store: the turn activity, the library additions and the dev hooks. */
function usePlayFollowers(store: PlaythroughStore) {
  const discoveredEntities = useOwnSlice(store, 'discoveredEntities');
  const runtimeDictionaries = useOwnSlice(store, 'runtimeDictionaries');
  const { dictionaries: worldBooks } = useGameData();
  const { setLibraryAdditions: setSessionLibraryAdditions } = usePlaceholderSession();
  const added = useMemo(() => addedCharacters(discoveredEntities), [discoveredEntities]);
  const libraryDictionaries = useMemo(() => libraryBooksInPlay(runtimeDictionaries, worldBooks), [runtimeDictionaries, worldBooks]);
  // Added characters' and library books' placeholders join the session's set, and their Wildcards are drawn.
  useEffect(() => { setSessionLibraryAdditions(added, libraryDictionaries); }, [added, libraryDictionaries, setSessionLibraryAdditions]);
  // Formaquestion holds its Send while a turn generates. Leaving the game ends the turn.
  useEffect(() => {
    const follow = () => turnActivity.set(store.get('isWaitingForAI'));
    follow();
    const stop = store.subscribe(follow);
    return () => { stop(); turnActivity.set(false); };
  }, [store]);
  // The live thought is module state; the next game must not open on this one's.
  useEffect(() => () => setLiveReasoning({ text: "", ms: 0, active: false }), []);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    return registerDevHook('setPersona', (ref: PersonaRef | undefined) => store.set('personaRef', ref));
  }, [store]);
  // DEV: `__fmDev.weather()` reads the World Weather; `__fmDev.weather('storm')` sets it.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    // eslint-disable-next-line i18next/no-literal-string -- a dev hook name
    return registerDevHook('weather', (next?: WeatherKind) => {
      if (next !== undefined && isWeatherKind(next)) store.set('weather', next);
      return next ?? store.get('weather');
    });
  }, [store]);
}

/** Each entity owner's change this turn, from the held entity stats over the turn's baseline. */
const followedDeltas = (entityStats: PlaythroughState['entityStats'], baseline: PlaythroughState['entityStatBaseline']): FollowedStatDeltas =>
  entityStatDeltas(entityStats ?? EMPTY_STATS, baseline ?? EMPTY_STATS);

/** The game's save and load calls; the playthrough lives in the Playthrough Store and the UI state in the Game View Store. */
function useProvideGameplay(store: PlaythroughStore, view: GameViewStore, clearStatDeltas: () => void) {
  const { setRolls: setPlaceholderRolls, rolls: placeholderRolls } = usePlaceholderSession();
  const { statGroups: worldStatGroups, supporterCopy: worldSupporterCopy, worldId: openWorldId } = useGameData();
  const logsEndRef = useRef<HTMLDivElement>(null);

  /** Log something that happened to the app rather than in the story; shown without a timestamp. `at` is the clock
   *  it carries, the store's when omitted. */
  const addSystemLogEntry = useStableCallback((entry: string, at: number = store.get('gameTime')) => logTo(store, entry, 'system', at));

  /** The state snapshot of the store's state `s`, stamped now, on the page `s` shows. */
  const snapshotOf = useStableCallback((s: Readonly<PlaythroughState>): GameState => buildStateSnapshot(s, {
    timestamp: new Date().toISOString(), gameplayText: getGameplayText(), currentPage: pageOn(s.fullMessageHistory.length, view.get('userPage')),
  }));
  /** Snapshot the store's latest state through the Save Codec.
   *
   *  One identity for the session. Call it on demand only: no eager memo or effect may depend on it to follow state. */
  const saveCurrentGameState = useCallback(() => snapshotOf(store.snapshot()), [snapshotOf, store]);

  /** Fails a restore: logs, toasts and returns false. */
  const restoreFailed = useCallback((error: unknown) => {
    console.error('Error loading game state:', error);
    const loadStateFailed = i18n.t(($) => $.game.gameLog.loadStateFailed);
    toastError(error, { headline: loadStateFailed });
    addSystemLogEntry(loadStateFailed);
    return false;
  }, [addSystemLogEntry]);

  /** What a restore does outside the store: the gameplay text, and for a loaded playthrough a fresh view. */
  const afterRestore = useCallback((gameState: GameState, freshView: boolean) => {
    if (freshView) {
      // A loaded save is another playthrough: the old pick may name an entity this one never met.
      view.set('selectedEntityId', undefined);
      clearStatDeltas();
      setLiveReasoning({ text: "", ms: 0, active: false });
    }
    setGameplayText(gameState.gameplayText);
  }, [view, clearStatDeltas]);

  /** Restore a `GameState` into the store through the Save Codec's field list, resolving `locationId` against
   *  `locations`. `keepLiveHistory` (rollback, regenerate, undo) keeps what the player wrote since the snapshot.
   *  Returns false and toasts on failure. */
  const loadGameState = useCallback((gameState: GameState, locations: GameLocation[], opts?: { keepLiveHistory?: boolean }) => {
    let slices: Partial<PlaythroughState>;
    try {
      slices = stateSlicesOf(gameState, locations);
    } catch (error) {
      return restoreFailed(error);
    }
    writeSlices(store, slices, opts?.keepLiveHistory ? KEPT_ON_TURN_RESTORE : []);
    afterRestore(gameState, !opts?.keepLiveHistory);
    return true;
  }, [store, restoreFailed, afterRestore]);

  /** Persist the current turn to IndexedDB as a flat envelope (`currentState` + `stateHistory` +
   *  `APP_VERSION`), stamping `worldName`/`worldId` for per-world folders. A fresh `id` creates a new save;
   *  passing `saveId` overwrites that record in place (the dup-name "overwrite" path). Returns success. */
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
    const s = store.snapshot();
    let draft: SaveRecord;
    try {
      draft = buildSaveRecord(snapshotOf(s), s.gameStates, perSaveOf(s, placeholderRolls), {
        id: saveId ?? randomUUID(), name: saveName, worldName, worldId, isAutosave, includeSceneImages: opts?.includeSceneImages ?? false,
      });
    } catch (error) {
      return () => Promise.resolve(failed(error));
    }
    const record = draft;
    // A save holds its world's books, so a save of a Supporter Copy keeps the marker after the world is gone.
    // The open world's answer stands only once read and only for that world; otherwise ask the store.
    const carried = s.carriedSupporterCopy;
    const known = worldId === openWorldId && worldSupporterCopy !== undefined;
    return async () => {
      try {
        const supporterCopy = carried ?? (known || !worldId
          ? worldSupporterCopy ?? null
          : await Promise.resolve().then(() => WorldStorageService.getSupporterCopy(worldId)).catch(() => null));
        await putSaveRecord(supporterCopy ? { ...record, supporterCopy } : record);
        // Autosave is silent and doesn't become the "current slot": no prefill name, no log line, no toast.
        if (!isAutosave) {
          view.set('lastSaveName', saveName);
          addSystemLogEntry(i18n.t(($) => $.game.gameLog.savedAs, { name: saveName }));
        }
        return { ok: true };
      } catch (error) {
        return failed(error);
      }
    };
  }, [snapshotOf, placeholderRolls, addSystemLogEntry, worldSupporterCopy, openWorldId, store, view]);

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

  /** Restores a decoded save: the store replaced whole, then the session's rolls and the view's per-save values. */
  const applyLoaded = useCallback((playthrough: LoadedPlaythrough, locations: GameLocation[]): boolean => {
    let next: PlaythroughState;
    try {
      next = loadedStoreState(store.snapshot(), playthrough, locations);
    } catch (error) {
      return restoreFailed(error);
    }
    store.replace(next);
    afterRestore(playthrough.state, true);
    const { placeholderRolls: rolls, entityImageIndex: imageIndex, locationImageIndex: locationIndex, pendingAttachments: pending } = playthrough.perSave;
    setPlaceholderRolls(rolls);
    view.land((draft) => {
      draft.set('entityImageIndex', imageIndex);
      draft.set('locationImageIndex', locationIndex);
      draft.set('pendingAttachments', pending);
    });
    return true;
  }, [store, view, restoreFailed, afterRestore, setPlaceholderRolls]);

  /** Shows what a load reported; a log line carries the clock `at`. */
  const showLoadNotice = useCallback((notice: LoadNotice, at: number) => {
    switch (notice.kind) {
      case 'lockedFormat': offerContentUpdate('save', notice.format); return;
      case 'orphansRemoved': addSystemLogEntry(i18n.t(($) => $.game.gameLog.removedOrphans, { count: notice.count }), at); return;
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
        addSystemLogEntry(loadFailed, at);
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
    // The load's log lines carry the clock the game had when the load started.
    const clock = store.get('gameTime');
    try {
      // IndexedDB returns dynamically-shaped data; the codec reads its form.
      const savedData = await getSaveRecord(saveId) as SaveObject | null;

      if (!savedData) {
        addSystemLogEntry(i18n.t(($) => $.game.gameLog.noSaveData), clock);
        return false;
      }
      const form = storedFormOf(savedData);
      const recordName = (savedData as SaveRecord).name;
      if (form.kind !== 'locked') {
        const saveName = recordName ?? i18n.t(($) => $.game.gameLog.defaultSaveName);
        // Loading the autosave leaves the Save box empty (it's a system slot you can't manually overwrite).
        view.set('lastSaveName', (savedData as SaveRecord).isAutosave ? '' : saveName);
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
      const show = (notice: LoadNotice) => showLoadNotice(notice, clock);
      notices.filter(shownBeforeRestore).forEach(show);
      const shownAfterRestore = notices.filter((n) => !shownBeforeRestore(n));
      if (!playthrough) {
        shownAfterRestore.forEach(show);
        return false;
      }
      const success = applyLoaded(playthrough, locations);
      if (success) {
        addSystemLogEntry(loadedLine(recordName, notices.some((n) => n.kind === 'conversionFailed')), clock);
        shownAfterRestore.forEach(show);
        view.set('saveLoads', (n) => n + 1);
      }
      return success;
    } catch (error) {
      console.error('Error loading game:', error);
      const loadFailed = i18n.t(($) => $.game.gameLog.loadFailed);
      toastError(error, { headline: loadFailed });
      addSystemLogEntry(loadFailed, clock);
      return false;
    }
  }, [store, view, applyLoaded, showLoadNotice, addSystemLogEntry, worldStatGroups]);

  useEffect(() => terminateWorker, []);

  // The calls read the latest render's values when they run, so each keeps one identity for the game's life.
  const stableSaveGame = useStableCallback(saveGame);
  const stableAutosaveGame = useStableCallback(autosaveGame);
  const stableLoadGame = useStableCallback(loadGame);
  const stableLoadGameState = useStableCallback(loadGameState);
  const stableRestoreFailed = useStableCallback(restoreFailed);

  return useMemo(() => ({
    restoreFailed: stableRestoreFailed,
    logsEndRef,
    saveGame: stableSaveGame,
    autosaveGame: stableAutosaveGame,
    loadGame: stableLoadGame,
    saveCurrentGameState,
    loadGameState: stableLoadGameState,
  }), [stableRestoreFailed, stableSaveGame, stableAutosaveGame, stableLoadGame, saveCurrentGameState, stableLoadGameState]);
}

type GameplayContextValue = ReturnType<typeof useProvideGameplay>;

const GameplayContext = createContext<GameplayContextValue | null>(null);

/** The game's save and load calls and the log's end ref, each with one identity for the game's life. The playthrough
 *  lives in the Playthrough Store and the UI state in the Game View Store. Throws outside a `GameplayProvider`. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useGameplay = () => {
  const context = useContext(GameplayContext);
  if (!context) {
    throw new Error('useGameplay must be used within a GameplayProvider');
  }
  return context;
};

/** The game's calls, or null outside a `GameplayProvider`, such as in the World Editor. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useGameplayOptional = () => useContext(GameplayContext);

const TtsEngineContext = createContext<TtsEngine | null>(null);

/** The read-aloud engine's calls; its values are Game View Store fields. Throws outside a `GameplayProvider`. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useTtsEngine = (): TtsEngine => {
  const engine = useContext(TtsEngineContext);
  if (!engine) throw new Error('useTtsEngine must be used within a GameplayProvider');
  return engine;
};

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

/** The mounted game's Playthrough Store, or null outside a `GameplayProvider`. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const usePlaythroughStoreOptional = () => useContext(PlaythroughStoreContext);

type LibraryPersona = ReturnType<typeof useProvideLibraryPersona>;
const LibraryPersonaContext = createContext<LibraryPersona | null>(null);

/** The played library persona, bound to this world, and whether its entry is still loading. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useLibraryPersona = (): LibraryPersona => {
  const value = useContext(LibraryPersonaContext);
  if (!value) throw new Error('useLibraryPersona must be used within a GameplayProvider');
  return value;
};

const StatDeltaCallsContext = createContext<StatDeltaCalls | null>(null);

/** The bar delta calls, for a reader that shows no delta. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useStatDeltaCalls = (): StatDeltaCalls => {
  const value = useContext(StatDeltaCallsContext);
  if (!value) throw new Error('useStatDeltaCalls must be used within a GameplayProvider');
  return value;
};

/** The bar deltas as the rows read them, and their calls. The reader follows the delta slices itself. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useStatDeltaBars = (): StatDeltas => {
  const store = usePlaythroughStore();
  const calls = useStatDeltaCalls();
  const state = useOwnSlice(store, 'statDeltas');
  const entityStats = useOwnSlice(store, 'entityStats');
  const baseline = useOwnSlice(store, 'entityStatBaseline');
  const followed = useMemo(() => followedDeltas(entityStats, baseline), [entityStats, baseline]);
  return useShownStatDeltas(state, followed, calls);
};

/** Provides the game's stores, its calls (see `useGameplay`) and the owners the stores cannot hold; terminates the
 *  save-conversion worker on unmount. */
export const GameplayProvider = ({ children }: { children: ReactNode }) => {
  const store = useOwnPlaythroughStore();
  const viewStore = useOwnGameViewStore();
  const ttsEngine = useTtsPlayback(viewStore);
  const libraryPersona = useProvideLibraryPersona(store);
  usePlayFollowers(store);
  // A drain reads the totals when it runs.
  const statDeltaCalls = useStatDeltaTimers(store, () => followedDeltas(store.get('entityStats'), store.get('entityStatBaseline')));
  const value = useProvideGameplay(store, viewStore, statDeltaCalls.clear);

  return (
    <PlaythroughStoreContext.Provider value={store}>
      <GameViewStoreContext.Provider value={viewStore}>
        <LibraryPersonaContext.Provider value={libraryPersona}>
          <StatDeltaCallsContext.Provider value={statDeltaCalls}>
            <TtsEngineContext.Provider value={ttsEngine}>
              <GameplayContext.Provider value={value}>
                {children}
              </GameplayContext.Provider>
            </TtsEngineContext.Provider>
          </StatDeltaCallsContext.Provider>
        </LibraryPersonaContext.Provider>
      </GameViewStoreContext.Provider>
    </PlaythroughStoreContext.Provider>
  );
};
