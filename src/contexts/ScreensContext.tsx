import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { useGameDataActions } from '@/contexts/GameDataContext';
import { useWorldEntry } from '@/contexts/WorldEntryContext';
import { newBlankWorld } from '@/lib/blankWorld';
import { registerDevHook, useDevRoute } from '@/lib/devRouter';
import { useMountedRef } from '@/lib/useMountedRef';
import { useSurfaceNav } from '@/lib/surface/useSurfaceOpenRequest';
import type { SurfaceSteps } from '@/lib/surface/surfaceRoute';
import WorldStorageService from '@/services/WorldStorageService';
import type { World } from '@/types';

/** Where a screen is in its zoom. The menu shows under `opening` and `closing`, and hides under `open`. */
export type ScreenPhase = 'opening' | 'open' | 'closing';

/** The World Editor screen's run: a new run is a fresh editor. */
export interface EditorRun {
  run: number;
  newWorld: boolean;
  tour: boolean;
}

export interface WorldEditorOptions {
  /** The open world is one New World just made. */
  newWorld?: boolean;
  /** The Authoring Tour starts as the editor opens. */
  tour?: boolean;
  /** A surface request's steps, which land the editor's tabs and row. */
  steps?: SurfaceSteps;
}

interface ScreensActions {
  openWorldEditor: (options?: WorldEditorOptions) => void;
  /** Runs the open screen's leave step, closes it, then runs `then`. With no screen open, runs `then`. */
  leaveScreen: (then: () => void) => void;
  /** Loads a blank world and opens the editor on the Authoring Tour, after the open screen's leave step. */
  startAuthoringTour: () => void;
  /** The zoom has ended: `opening` becomes `open`, `closing` unmounts the screen. */
  zoomEnded: () => void;
}

interface ScreensState {
  phase: ScreenPhase | null;
  editor: EditorRun | null;
  /** A screen is open and not closing. */
  screenOpen: boolean;
}

interface WorldEditorScreenWiring {
  leaveRef: MutableRefObject<((then: () => void) => void) | null>;
  nav: ReturnType<typeof useSurfaceNav>;
  close: () => void;
  play: (worldId: string) => void;
}

const ActionsContext = createContext<ScreensActions | null>(null);
const StateContext = createContext<ScreensState | null>(null);
const EditorWiringContext = createContext<WorldEditorScreenWiring | null>(null);

/** The dev routes that open the World Editor on the world in hand. */
const EDITOR_ROUTES: ReadonlySet<string> = new Set([
  'worldEditor', 'replaceSource', 'imageReplace', 'codeRename', 'replaceAll', 'savedElsewhere', 'deletedElsewhere',
  'deleteWorldAvatar', 'deleteMediaEntry', 'weatherMaskEditor', 'appearancePreview', 'statAppearancePreview',
]);

/** The screens that open over the main menu, owned above every view. */
export function ScreensProvider({ children }: { children: ReactNode }) {
  const { loadWorldData } = useGameDataActions();
  const { editorClosed, playFromEditor } = useWorldEntry();
  const [{ phase, editor }, setScreen] = useState<{ phase: ScreenPhase | null; editor: EditorRun | null }>({ phase: null, editor: null });
  const nav = useSurfaceNav();
  const leaveRef = useRef<((then: () => void) => void) | null>(null);

  const { land } = nav;
  const openWorldEditor = useCallback((options: WorldEditorOptions = {}) => {
    if (options.steps) land(options.steps);
    setScreen((prev) => {
      // An open editor keeps its world; the landing re-selects its tabs.
      if (!options.newWorld && prev.editor && prev.phase !== 'closing') return prev;
      return {
        // A closing editor opened again swaps in place, with no zoom.
        phase: prev.phase === null ? 'opening' : prev.phase === 'opening' ? 'opening' : 'open',
        editor: { run: (prev.editor?.run ?? 0) + 1, newWorld: !!options.newWorld, tour: !!options.tour },
      };
    });
  }, [land]);

  const closeEditor = useCallback(() => {
    setScreen((prev) => (prev.editor && prev.phase !== 'closing' ? { ...prev, phase: 'closing' } : prev));
  }, []);

  /** The editor's own exit: close it and follow the open world into the reloaded library. */
  const close = useCallback(() => {
    closeEditor();
    void editorClosed();
  }, [closeEditor, editorClosed]);

  const play = useCallback((worldId: string) => {
    closeEditor();
    void playFromEditor(worldId);
  }, [closeEditor, playFromEditor]);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const leaveScreen = useCallback((then: () => void) => {
    if (phaseRef.current === null || phaseRef.current === 'closing') { then(); return; }
    const exit = () => { close(); then(); };
    const leave = leaveRef.current;
    if (leave) leave(exit); else exit();
  }, [close]);

  const startAuthoringTour = useCallback(() => leaveScreen(() => {
    // Not stored until Save World, so backing out leaves no stray blank world.
    loadWorldData(newBlankWorld(), true);
    openWorldEditor({ newWorld: true, tour: true });
  }), [leaveScreen, loadWorldData, openWorldEditor]);

  const zoomEnded = useCallback(() => {
    setScreen((prev) => {
      if (prev.phase === 'opening') return { ...prev, phase: 'open' };
      if (prev.phase === 'closing') return { phase: null, editor: null };
      return prev;
    });
  }, []);

  // DEV: routes that open the editor or load a world run once per route change.
  const devRoute = useDevRoute();
  useEffect(() => {
    if (!import.meta.env.DEV || !devRoute?.modal) return;
    if (EDITOR_ROUTES.has(devRoute.modal)) {
      // The Authoring Tour always runs on a world of its own.
      if (devRoute.modal === 'worldEditor' && devRoute.tour) loadWorldData(newBlankWorld(), true);
      openWorldEditor();
      return;
    }
    if (devRoute.modal !== 'layeredEditor') return;
    // The Layered Image editor opens on a new world that holds a rig; `fixture=layeredPerf` is the eight-Layer probe rig.
    openWorldEditor();
    let live = true;
    const world = devRoute.fixture === 'layeredPerf'
      ? import('@/lib/devLayeredPerf').then(({ devLayeredPerfWorld }) => devLayeredPerfWorld(newBlankWorld()))
      : import('@/lib/devFixtures').then(({ devLayeredWorld }) => devLayeredWorld(newBlankWorld()));
    void world.then((w) => { if (live) loadWorldData(w, true); });
    return () => { live = false; };
  }, [devRoute, loadWorldData, openWorldEditor]);

  // DEV: open the World Editor on a stored world.
  const mountedRef = useMountedRef();
  useEffect(() => registerDevHook('editWorld', async (id: string) => {
    const world = await WorldStorageService.getWorldData(id) as World;
    if (!mountedRef.current) return;
    loadWorldData(world, false, { stored: true });
    openWorldEditor();
  }), [loadWorldData, openWorldEditor, mountedRef]);

  const actions = useMemo<ScreensActions>(
    () => ({ openWorldEditor, leaveScreen, startAuthoringTour, zoomEnded }),
    [openWorldEditor, leaveScreen, startAuthoringTour, zoomEnded],
  );
  const state = useMemo<ScreensState>(
    () => ({ phase, editor, screenOpen: phase === 'opening' || phase === 'open' }),
    [phase, editor],
  );
  const wiring = useMemo<WorldEditorScreenWiring>(() => ({ leaveRef, nav, close, play }), [nav, close, play]);

  return (
    <ActionsContext.Provider value={actions}>
      <StateContext.Provider value={state}>
        <EditorWiringContext.Provider value={wiring}>{children}</EditorWiringContext.Provider>
      </StateContext.Provider>
    </ActionsContext.Provider>
  );
}

export function useScreens(): ScreensActions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error('useScreens needs a ScreensProvider above it');
  return actions;
}

export function useScreensState(): ScreensState {
  const state = useContext(StateContext);
  if (!state) throw new Error('useScreensState needs a ScreensProvider above it');
  return state;
}

/** What the World Editor screen is wired to. */
export function useWorldEditorScreenWiring(): WorldEditorScreenWiring {
  const wiring = useContext(EditorWiringContext);
  if (!wiring) throw new Error('useWorldEditorScreenWiring needs a ScreensProvider above it');
  return wiring;
}
