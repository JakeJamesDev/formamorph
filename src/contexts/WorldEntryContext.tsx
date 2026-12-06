import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type RefObject, type SetStateAction } from 'react';
import { toast } from 'react-toastify';
import type { World } from '@/types';
import type { WorldRecord } from '@/components/WorldDetails';
import { useGameDataActions } from '@/contexts/GameDataContext';
import { useLibraryStore } from '@/contexts/LibraryStoreContext';
import { useSession } from '@/contexts/SessionContext';
import { useScreensState } from '@/contexts/ScreensContext';
import EnterWorldFlow, { type EnterWorldFlowHandle, type StartGame } from '@/views/EnterWorldFlow';
import { CharacterCustomizationScreen } from '@/views/CharacterCustomizationScreen';
import WorldStorageService from '@/services/WorldStorageService';
import { DEFAULT_WORLDS, seedWorldData } from '@/lib/defaultWorlds';
import { bundledWorlds } from '@/lib/bundledWorldText';
import { coverData } from '@/lib/mediaImages';
import { toastError } from '@/lib/linkToast';
import { offerNewerContentUpdate } from '@/lib/needsVersion';
import { isWorldOptimizing } from '@/lib/worldOptimizeProgress';
import { readSourceCheck } from '@/lib/sourceCheckStore';
import { linkedSourceCopies, sourceBlockReason } from '@/lib/sourceChecks';
import { clearDefaultPersona, readDefaultPersona, setDefaultPersona as storeDefaultPersona } from '@/lib/personaPick';
import { useReadmeVisibility } from '@/lib/useReadmeVisibility';
import { useStableCallback } from '@/lib/useStableCallback';
import { useMountedRef } from '@/lib/useMountedRef';
import { APP_VERSION } from '@/lib/version';
import { i18n } from '@/i18n/instance';

/** What `WorldStorageService.getWorldData` rejects with for an id it holds no record of. */
// eslint-disable-next-line no-restricted-syntax -- the rejection value WorldStorageService sends for a missing world
const WORLD_NOT_FOUND = 'World not found';

/** The selected world and the way into it, owned above every view. */
export interface WorldEntry {
  selectedWorld: WorldRecord | null;
  setSelectedWorld: Dispatch<SetStateAction<WorldRecord | null>>;
  /** Why the selected world cannot be entered, from its last recorded source check. */
  sourceBlock: string | null;
  /** The selected world's details dialog. A blocked entry opens it, since it carries the repair. */
  detailsOpen: boolean;
  setDetailsOpen: (open: boolean) => void;
  /** Load a library world into the editor's store, select it and open its details. */
  selectWorld: (worldId: string) => Promise<void>;
  /** Enter World: the setup steps, or the details when a source blocks it. */
  startEntry: () => void;
  /** Start the selected world on its authored defaults. */
  quickStart: () => void;
  /** Select a bundled world, from the library or its bundled copy, and Quick Start it. */
  quickStartWorld: (worldId: string) => Promise<void>;
  /** The World Editor closed: re-read the library, follow the selected world into it, and re-run the source check. */
  editorClosed: () => Promise<void>;
  /** Play from the World Editor: as `editorClosed`, then enter the world. */
  playFromEditor: (worldId: string) => Promise<void>;
  showReadme: (worldId: string | null | undefined) => boolean;
  setShowReadme: (worldId: string | null | undefined, show: boolean) => void;
  /** The global default persona: a library entity id, device-local. */
  defaultPersona: string | undefined;
  /** Set or clear the default persona, on this device. */
  chooseDefaultPersona: (id: string | undefined) => void;
  /** Open Character Customization on the default avatar, for a request from outside world entry. */
  requestAvatar: () => void;
}

interface WorldEntryInternals {
  flowRef: RefObject<EnterWorldFlowHandle | null>;
  /** The entry's Avatar step. */
  avatarOpen: boolean;
  setAvatarOpen: (open: boolean) => void;
  /** The entry's Introduction, which the Avatar step waits behind. */
  introOpen: boolean;
  setIntroOpen: (open: boolean) => void;
  /** Character Customization is open for an avatar request, not for an entry. */
  avatarRequested: boolean;
  setAvatarRequested: (requested: boolean) => void;
  onStartGame: StartGame;
}

const WorldEntryContext = createContext<(WorldEntry & WorldEntryInternals) | null>(null);

interface WorldEntryProviderProps {
  onStartGame: StartGame;
  /** A game shows. The menu meets the player after it with no world selected. */
  gameShowing?: boolean;
  children: ReactNode;
}

export function WorldEntryProvider({ onStartGame: startGame, gameShowing = false, children }: WorldEntryProviderProps) {
  const onStartGame = useStableCallback(startGame);
  const mountedRef = useMountedRef();
  const { loadWorldData, readWorldData, readSavedWorld } = useGameDataActions();
  const { worlds, refreshWorlds } = useLibraryStore();
  const { showReadme, setShowReadme } = useReadmeVisibility();
  const [selectedWorld, setSelectedWorld] = useState<WorldRecord | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [defaultPersona, setDefaultPersona] = useState(readDefaultPersona);
  const chooseDefaultPersona = useCallback((id: string | undefined) => {
    if (id) storeDefaultPersona(id); else clearDefaultPersona();
    setDefaultPersona(id);
  }, []);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [introOpen, setIntroOpen] = useState(false);
  const [avatarRequested, setAvatarRequested] = useState(false);
  const requestAvatar = useCallback(() => setAvatarRequested(true), []);
  const flowRef = useRef<EnterWorldFlowHandle>(null);
  const [gameWasShowing, setGameWasShowing] = useState(gameShowing);
  if (gameShowing !== gameWasShowing) {
    setGameWasShowing(gameShowing);
    if (gameShowing) {
      setSelectedWorld(null);
      setDetailsOpen(false);
      setAvatarOpen(false);
      setIntroOpen(false);
      setAvatarRequested(false);
    }
  }

  // Read from the last recorded check alone, so opening the menu asks the server nothing. A check runs in
  // the World Editor and writes the record without touching the world; the editor's close replaces the
  // selected world, which re-reads it.
  const sourceBlock = useMemo(() => {
    if (!selectedWorld) return null;
    const record = readSourceCheck(selectedWorld.id);
    return sourceBlockReason(linkedSourceCopies(selectedWorld.data, record.required), record.results);
  }, [selectedWorld]);

  const selectWorld = useStableCallback(async (worldId: string) => {
    // Its stored copy is about to be rewritten with the re-encoded images.
    if (isWorldOptimizing(worldId)) return;
    try {
      const worldData = await WorldStorageService.getWorldData(worldId);
      if (!mountedRef.current) return;
      const record = worlds.find(w => w.id === worldId);
      if (worldData && record) {
        // The migrated world, so duplicate and the Avatar checks see the current shape.
        const { world: migrated } = loadWorldData(worldData as World, true, { stored: true });
        setSelectedWorld({ ...record, data: migrated });
        setDetailsOpen(true);
      }
    } catch (error) {
      if (!offerNewerContentUpdate(error)) console.error('Error loading world data:', error);
    }
  });

  const startEntry = useStableCallback(() => {
    if (sourceBlock) {
      setDetailsOpen(true);
      return;
    }
    setDetailsOpen(false);
    flowRef.current?.start();
  });
  const quickStart = useStableCallback(() => flowRef.current?.quickStart());

  // Entry waits for the render that holds the world it is for, so it reads that world's source block.
  const [entryAfterSelect, setEntryAfterSelect] = useState<{ worldId: string; quick: boolean } | null>(null);
  useEffect(() => {
    if (!entryAfterSelect || selectedWorld?.id !== entryAfterSelect.worldId) return;
    setEntryAfterSelect(null);
    if (entryAfterSelect.quick) quickStart();
    else startEntry();
  }, [entryAfterSelect, selectedWorld, quickStart, startEntry]);

  // A world the seeder hasn't stored yet loads from the bundled copy under the same id, so a save of
  // that game belongs to the world the seeder stores next.
  const quickStartWorld = useStableCallback(async (worldId: string) => {
    const seed = DEFAULT_WORLDS.find((w) => w.id === worldId);
    if (!seed) return;
    try {
      let stored = true;
      let data: World;
      try {
        data = await WorldStorageService.getWorldData(worldId) as World;
      } catch (error) {
        // Only an absent world falls back; a stored copy that won't read is a real failure.
        if (error !== WORLD_NOT_FOUND) throw error;
        stored = false;
        data = seedWorldData(JSON.parse(await bundledWorlds.read(worldId)), seed);
      }
      if (!mountedRef.current) return;
      const { world: migrated } = loadWorldData(data, true, { stored });
      const now = new Date().toISOString();
      setSelectedWorld({
        id: worldId,
        name: migrated.worldOverview?.name || seed.defaultName,
        description: migrated.worldOverview?.description || '',
        thumbnail: coverData(migrated.worldOverview),
        createdAt: now,
        lastAccessed: now,
        data: migrated,
      });
      setEntryAfterSelect({ worldId, quick: true });
    } catch (error) {
      console.error('Could not start the world:', error);
      toastError(error, { headline: i18n.t(($) => $.game.worldEntry.startFailed) });
    }
  });

  /**
   * Bring the world's card up to date with the editor's committed world.
   *
   * The record comes from the fresh metadata; `data` is the editor's committed world, from the store at call
   * time unless given.
   */
  const resync = useCallback((list: WorldRecord[], worldId: string, data: Omit<World, 'id' | 'version'> = readWorldData()) => {
    const record = list.find(w => w.id === worldId);
    // A world the list no longer holds keeps its card, with its source check read again.
    setSelectedWorld((held) => (record ? { ...record, data } : held && { ...held }));
  }, [readWorldData]);

  // Read at close: a load in the same handler, such as the Authoring Tour's blank world, replaces the store.
  const editorClosed = useStableCallback(async () => {
    const held = selectedWorld;
    if (!held) { await refreshWorlds(); return; }
    const closed = readSavedWorld();
    if (closed.worldId !== held.id || !closed.data) {
      // The editor held another world: the store takes the selected world back, so entry starts it.
      loadWorldData({ ...held.data, id: held.id, version: APP_VERSION }, true, { stored: true });
      await refreshWorlds();
      return;
    }
    const list = await refreshWorlds();
    if (mountedRef.current) resync(list, held.id, closed.data);
  });

  const playFromEditor = useStableCallback(async (worldId: string) => {
    const list = await refreshWorlds();
    if (!mountedRef.current) return;
    if (!list.some((w) => w.id === worldId)) {
      toast.error(i18n.t(($) => $.game.worldEntry.savedOpenFromLibrary));
      return;
    }
    resync(list, worldId);
    setEntryAfterSelect({ worldId, quick: false });
  });

  const value = useMemo(() => ({
    selectedWorld, setSelectedWorld, sourceBlock, detailsOpen, setDetailsOpen, selectWorld, startEntry, quickStart,
    quickStartWorld, editorClosed, playFromEditor, showReadme, setShowReadme, defaultPersona, chooseDefaultPersona,
    requestAvatar, avatarOpen, setAvatarOpen, introOpen, setIntroOpen, avatarRequested, setAvatarRequested, flowRef,
    onStartGame,
  }), [
    selectedWorld, sourceBlock, detailsOpen, selectWorld, startEntry, quickStart, quickStartWorld, editorClosed,
    playFromEditor, showReadme, setShowReadme, defaultPersona, chooseDefaultPersona, requestAvatar, avatarOpen,
    introOpen, avatarRequested, onStartGame,
  ]);

  return <WorldEntryContext.Provider value={value}>{children}</WorldEntryContext.Provider>;
}

function useWorldEntryInternals() {
  const entry = useContext(WorldEntryContext);
  if (!entry) throw new Error('useWorldEntry needs a WorldEntryProvider');
  return entry;
}

// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export function useWorldEntry(): WorldEntry {
  return useWorldEntryInternals();
}

/**
 * The world-entry flow, beside the main menu and outside its Activity, so it keeps running while a screen
 * hides the menu. Its draft lives in the flow.
 */
export function WorldEntryFlow() {
  const {
    flowRef, selectedWorld, defaultPersona, showReadme, setShowReadme, introOpen, setIntroOpen, avatarOpen,
    setAvatarOpen, avatarRequested, setAvatarRequested, onStartGame,
  } = useWorldEntryInternals();
  const endAvatarRequest = useCallback(() => setAvatarRequested(false), [setAvatarRequested]);
  const { entities, dictionaries } = useLibraryStore();
  const { currentUser } = useSession();
  const { active, phases } = useScreensState();
  const [running, setRunning] = useState(false);
  const readableEntities = useMemo(() => entities.filter((entity) => entity.lockedFormat === undefined), [entities]);
  const readableDictionaries = useMemo(() => dictionaries.filter((book) => book.lockedFormat === undefined), [dictionaries]);
  // The flow reads the whole world store, so it leaves while the World Editor edits it and no entry needs it.
  if (active === 'worldEditor' && !running && !phases.characterCustomization) return null;
  return (
    <EnterWorldFlow
      ref={flowRef}
      world={selectedWorld}
      libraryEntities={readableEntities}
      libraryDictionaries={readableDictionaries}
      signedInId={String(currentUser?.id ?? '') || undefined}
      defaultPersona={defaultPersona}
      showReadme={showReadme}
      setShowReadme={setShowReadme}
      introOpen={introOpen}
      setIntroOpen={setIntroOpen}
      avatarOpen={avatarOpen}
      setAvatarOpen={setAvatarOpen}
      avatarRequested={avatarRequested}
      onAvatarRequestEnd={endAvatarRequest}
      AvatarFrame={CharacterCustomizationScreen}
      onStartGame={onStartGame}
      onRunningChange={setRunning}
    />
  );
}
