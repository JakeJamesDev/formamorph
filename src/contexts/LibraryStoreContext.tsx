import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { toast } from 'react-toastify';
import type { DictionaryMetadata, EntityMetadata } from '@/types';
import type { WorldRecord } from '@/components/WorldDetails';
import WorldStorageService from '@/services/WorldStorageService';
import EntityStorageService from '@/services/EntityStorageService';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import { DEFAULT_WORLDS, readDeletedDefaultWorlds } from '@/lib/defaultWorlds';
import { bundledWorlds } from '@/lib/bundledWorldText';
import { toastError } from '@/lib/linkToast';
import { onWorldSavedHere } from '@/lib/worldChangeSignal';
import { useMountedRef } from '@/lib/useMountedRef';
import { i18n } from '@/i18n/instance';
import { formatList } from '@/i18n/formatLocale';

/** The worlds, entities and dictionaries libraries, owned above every view. */
export interface LibraryStore {
  worlds: WorldRecord[];
  setWorlds: Dispatch<SetStateAction<WorldRecord[]>>;
  /** True until the first world list arrives; the skeleton shows meanwhile. */
  isLoadingWorlds: boolean;
  /** One blank record per stored world id, drawn before the metadata arrives. */
  skeletonWorlds: WorldRecord[];
  entities: EntityMetadata[];
  setEntities: Dispatch<SetStateAction<EntityMetadata[]>>;
  isLoadingEntities: boolean;
  dictionaries: DictionaryMetadata[];
  setDictionaries: Dispatch<SetStateAction<DictionaryMetadata[]>>;
  isLoadingDictionaries: boolean;
  /** Set once default worlds are seeded and the world list has loaded. The intro waits for it. */
  libraryReady: boolean;
  /** Re-read the world list; resolves with the list it set. */
  refreshWorlds: () => Promise<WorldRecord[]>;
  refreshEntities: () => Promise<unknown>;
  refreshDictionaries: () => Promise<unknown>;
  /** Re-read all three lists, without seeding. */
  refresh: () => void;
}

const LibraryStoreContext = createContext<LibraryStore | null>(null);

/**
 * One stored list. Its first load runs once, started by whoever asks first (a child's mount effect runs
 * before the provider's); every later read waits for it. Only the newest read sets the list.
 */
function useStoredList<T>(label: string, read: () => Promise<T[]>, beforeFirst?: () => Promise<void>) {
  const mountedRef = useMountedRef();
  const [list, setList] = useState<T[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const reads = useRef(0);
  const readList = useCallback(async (): Promise<T[]> => {
    const at = ++reads.current;
    try {
      const fresh = await read();
      if (mountedRef.current && at === reads.current) setList(fresh);
      return fresh;
    } catch (error) {
      console.error(`Error loading ${label}:`, error);
      return [];
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  }, [label, read, mountedRef]);
  const firstLoad = useRef<Promise<T[]> | null>(null);
  const loadFirst = useCallback(() => firstLoad.current ??= (async () => {
    await beforeFirst?.();
    return readList();
  })(), [beforeFirst, readList]);
  const refresh = useCallback(async () => {
    if (!firstLoad.current) return loadFirst();
    await firstLoad.current;
    return readList();
  }, [loadFirst, readList]);
  return { list, setList, isLoading, loadFirst, refresh };
}

const readWorldList = async (): Promise<WorldRecord[]> => {
  await WorldStorageService.initialize();
  return (await WorldStorageService.getWorldMetadata()).map(world => ({
    ...world,
    isLoading: false,
    defaultName: DEFAULT_WORLDS.find(dw => dw.id === world.id)?.defaultName || world.name,
  }));
};
const readEntityList = async () => {
  await EntityStorageService.initialize();
  return EntityStorageService.getEntityMetadata();
};
const readDictionaryList = async () => {
  await DictionaryStorageService.initialize();
  return DictionaryStorageService.getDictionaryMetadata();
};

/** Seeds default worlds once per launch and keeps the three library lists. */
export function LibraryStoreProvider({ children }: { children: ReactNode }) {
  const mountedRef = useMountedRef();
  const [skeletonWorlds, setSkeletonWorlds] = useState<WorldRecord[]>([]);
  const [libraryReady, setLibraryReady] = useState(false);

  // Seeds missing default worlds and updates unedited ones; only a first run or a real update toasts.
  const seed = useCallback(async () => {
    try {
      await WorldStorageService.initialize();
      // Ids alone: they answer "is the library empty" and arrive early enough to draw the skeleton.
      const existingIds = await WorldStorageService.getWorldIds();
      if (mountedRef.current) setSkeletonWorlds(existingIds.map((id) => ({ id, isLoading: true })));
      const firstRun = existingIds.length === 0;
      const libraryHasEntity = await EntityStorageService.hasEntities();
      const { failed, errors, updated } = await WorldStorageService.loadDefaultWorlds(DEFAULT_WORLDS, bundledWorlds, { libraryHasEntity });
      if (!mountedRef.current) return;
      if (firstRun) {
        if (failed.length === 0) toast.success(i18n.t(($) => $.game.libraryStore.defaultWorldsLoaded));
        else toastError(new AggregateError(errors, "Default worlds failed to load"), {
          headline: failed.length < DEFAULT_WORLDS.length
            ? i18n.t(($) => $.game.libraryStore.someDefaultWorldsFailed, { ids: formatList(failed, 'unit') })
            : i18n.t(($) => $.game.libraryStore.defaultWorldsFailed),
        });
      }
      if (updated.length > 0) {
        toast.info(i18n.t(($) => $.game.libraryStore.defaultWorldsUpdated, { count: updated.length, names: formatList(updated, 'unit') }));
      }
    } catch (error) {
      console.error('Error seeding default worlds:', error);
    }
  }, [mountedRef]);

  // eslint-disable-next-line i18next/no-literal-string -- a list name for the console
  const worlds = useStoredList('worlds', readWorldList, seed);
  // eslint-disable-next-line i18next/no-literal-string -- a list name for the console
  const entities = useStoredList('characters', readEntityList);
  // eslint-disable-next-line i18next/no-literal-string -- a list name for the console
  const dictionaries = useStoredList('dictionaries', readDictionaryList);
  const { refresh: refreshWorlds, loadFirst: loadWorlds } = worlds;
  const { refresh: refreshEntities, loadFirst: loadEntities } = entities;
  const { refresh: refreshDictionaries, loadFirst: loadDictionaries } = dictionaries;

  const refresh = useCallback(() => {
    void refreshWorlds();
    void refreshEntities();
    void refreshDictionaries();
  }, [refreshWorlds, refreshEntities, refreshDictionaries]);

  useEffect(() => {
    void loadWorlds().then(() => { if (mountedRef.current) setLibraryReady(true); });
    void loadEntities();
    void loadDictionaries();
  }, [mountedRef, loadWorlds, loadEntities, loadDictionaries]);

  // A new world joins the list. Saves of listed worlds are edits, so autosave never redraws the library.
  const worldIdsRef = useRef(new Set<string>());
  worldIdsRef.current = new Set(worlds.list.map((world) => world.id as string));
  useEffect(() => onWorldSavedHere((worldId) => {
    if (!worldIdsRef.current.has(worldId)) void refreshWorlds();
  }), [refreshWorlds]);

  // The first entity stored in the library seeds the worlds that wait for one.
  useEffect(() => EntityStorageService.subscribe(() => {
    void (async () => {
      const deleted = readDeletedDefaultWorlds();
      const stored = new Set(await WorldStorageService.getWorldIds());
      const waiting = DEFAULT_WORLDS.filter((w) => w.needsLibraryEntity && !stored.has(w.id) && !deleted.has(w.id));
      if (waiting.length === 0 || !(await EntityStorageService.hasEntities())) return;
      await WorldStorageService.loadDefaultWorlds(waiting, bundledWorlds);
      if (mountedRef.current) await refreshWorlds();
    })().catch((error: unknown) => console.error('Error seeding default worlds:', error));
  }), [mountedRef, refreshWorlds]);

  const value = useMemo<LibraryStore>(() => ({
    worlds: worlds.list, setWorlds: worlds.setList, isLoadingWorlds: worlds.isLoading, skeletonWorlds,
    entities: entities.list, setEntities: entities.setList, isLoadingEntities: entities.isLoading,
    dictionaries: dictionaries.list, setDictionaries: dictionaries.setList, isLoadingDictionaries: dictionaries.isLoading,
    libraryReady, refreshWorlds, refreshEntities, refreshDictionaries, refresh,
  }), [worlds.list, worlds.setList, worlds.isLoading, skeletonWorlds,
    entities.list, entities.setList, entities.isLoading,
    dictionaries.list, dictionaries.setList, dictionaries.isLoading,
    libraryReady, refreshWorlds, refreshEntities, refreshDictionaries, refresh]);

  return <LibraryStoreContext.Provider value={value}>{children}</LibraryStoreContext.Provider>;
}

/** The App-level library store. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export function useLibraryStore(): LibraryStore {
  const store = useContext(LibraryStoreContext);
  if (!store) throw new Error('useLibraryStore needs a LibraryStoreProvider above it');
  return store;
}
