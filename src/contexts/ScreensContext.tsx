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

/** The screens that open over the main menu. */
export type ScreenName = 'worldEditor' | 'community' | 'characterCustomization';

/** A screen's leave step: runs `then` once the screen may close, or never when the player stays. */
export type LeaveStep = (then: () => void) => void;

type Phases = Partial<Record<ScreenName, ScreenPhase>>;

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
  /** Opens a screen with its zoom. A closing screen opened again swaps back in place, with no zoom. */
  openScreen: (name: ScreenName) => void;
  /** Starts a screen's close zoom. */
  closeScreen: (name: ScreenName) => void;
  openWorldEditor: (options?: WorldEditorOptions) => void;
  /** Runs the active screen's leave step, closes it, then runs `then`. With no screen open, runs `then`. */
  leaveScreen: (then: () => void) => void;
  /** Loads a blank world and opens the editor on the Authoring Tour, after the open screen's leave step. */
  startAuthoringTour: () => void;
  /** A screen's zoom has ended: `opening` becomes `open`, `closing` unmounts the screen. */
  zoomEnded: (name: ScreenName) => void;
  /** Lands a request's row from above the menu, for a screen that opens over it and hides it. */
  landAboveMenu: (steps: SurfaceSteps) => void;
}

interface ScreensState {
  /** Each mounted screen's zoom phase. Two are mounted while one closes and another opens. */
  phases: Phases;
  /** The menu's phase: `open` while any screen is fully open, else any screen's zoom, else null. */
  phase: ScreenPhase | null;
  /** The screen in front and not closing. */
  active: ScreenName | null;
  editor: EditorRun | null;
  /** A screen is open and not closing. */
  screenOpen: boolean;
}

interface WorldEditorScreenWiring {
  leaveRef: MutableRefObject<LeaveStep | null>;
  nav: ReturnType<typeof useSurfaceNav>;
  close: () => void;
  play: (worldId: string) => void;
}

type LeaveRefs = Record<ScreenName, MutableRefObject<LeaveStep | null>>;

const ActionsContext = createContext<ScreensActions | null>(null);
const StateContext = createContext<ScreensState | null>(null);
const EditorWiringContext = createContext<WorldEditorScreenWiring | null>(null);
const LeaveRefsContext = createContext<LeaveRefs | null>(null);

/** The dev routes that open the World Editor on the world in hand. */
const EDITOR_ROUTES: ReadonlySet<string> = new Set([
  'worldEditor', 'replaceSource', 'imageReplace', 'codeRename', 'replaceAll', 'savedElsewhere', 'deletedElsewhere',
  'deleteWorldAvatar', 'deleteMediaEntry', 'weatherMaskEditor', 'appearancePreview', 'statAppearancePreview', 'helperPrompt', 'helperPromptCompare',
]);

function menuPhase(phases: Phases): ScreenPhase | null {
  const all = Object.values(phases);
  if (all.includes('open')) return 'open';
  if (all.includes('opening')) return 'opening';
  return all.includes('closing') ? 'closing' : null;
}

/** The last screen opened that is not closing. */
function activeScreen(order: readonly ScreenName[], phases: Phases): ScreenName | null {
  for (let i = order.length - 1; i >= 0; i--) {
    const phase = phases[order[i]];
    if (phase && phase !== 'closing') return order[i];
  }
  return null;
}

/** A new screen zooms open; a closing one opened again swaps back in place, with no zoom. */
const openedPhase = (prev: ScreenPhase | undefined): ScreenPhase =>
  (prev === undefined || prev === 'opening' ? 'opening' : 'open');

const bringToFront = (order: readonly ScreenName[], name: ScreenName) => [...order.filter((n) => n !== name), name];

/** The screens that open over the main menu, owned above every view. */
export function ScreensProvider({ gameShowing = false, children }: {
  /** A game shows. It replaces the menu and its screens at once, with no close zoom. */
  gameShowing?: boolean;
  children: ReactNode;
}) {
  const { loadWorldData } = useGameDataActions();
  const { editorClosed, playFromEditor } = useWorldEntry();
  // `order` is opening order, last in front.
  const [{ phases, order, editor }, setScreen] = useState<{ phases: Phases; order: readonly ScreenName[]; editor: EditorRun | null }>(
    { phases: {}, order: [], editor: null },
  );
  if (gameShowing && order.length > 0) setScreen({ phases: {}, order: [], editor: null });
  const nav = useSurfaceNav();
  const worldEditorLeave = useRef<LeaveStep | null>(null);
  const communityLeave = useRef<LeaveStep | null>(null);
  const characterCustomizationLeave = useRef<LeaveStep | null>(null);
  const leaveRefs = useMemo<LeaveRefs>(() => ({
    worldEditor: worldEditorLeave, community: communityLeave, characterCustomization: characterCustomizationLeave,
  }), []);

  const openScreen = useCallback((name: ScreenName) => {
    setScreen((prev) => {
      const current = prev.phases[name];
      if (current === 'opening' || current === 'open') return prev;
      return { ...prev, phases: { ...prev.phases, [name]: openedPhase(current) }, order: bringToFront(prev.order, name) };
    });
  }, []);

  const closeScreen = useCallback((name: ScreenName) => {
    setScreen((prev) => {
      const current = prev.phases[name];
      // eslint-disable-next-line i18next/no-literal-string -- screen phase ids
      return current && current !== 'closing' ? { ...prev, phases: { ...prev.phases, [name]: 'closing' } } : prev;
    });
  }, []);

  const { land } = nav;
  const openWorldEditor = useCallback((options: WorldEditorOptions = {}) => {
    if (options.steps) land(options.steps);
    setScreen((prev) => {
      const current = prev.phases.worldEditor;
      // An open editor keeps its world; the landing re-selects its tabs.
      if (!options.newWorld && prev.editor && current && current !== 'closing') return prev;
      return {
        phases: { ...prev.phases, worldEditor: openedPhase(current) },
        order: bringToFront(prev.order, 'worldEditor'),
        editor: { run: (prev.editor?.run ?? 0) + 1, newWorld: !!options.newWorld, tour: !!options.tour },
      };
    });
  }, [land]);

  /** The editor's own exit: close it and follow the open world into the reloaded library. */
  const close = useCallback(() => {
    closeScreen('worldEditor');
    void editorClosed();
  }, [closeScreen, editorClosed]);

  const play = useCallback((worldId: string) => {
    closeScreen('worldEditor');
    void playFromEditor(worldId);
  }, [closeScreen, playFromEditor]);

  const active = activeScreen(order, phases);
  const activeRef = useRef(active);
  activeRef.current = active;
  const leaveScreen = useCallback((then: () => void) => {
    const name = activeRef.current;
    if (name === null) { then(); return; }
    const exit = () => {
      if (name === 'worldEditor') close(); else closeScreen(name);
      then();
    };
    const leave = leaveRefs[name].current;
    if (leave) leave(exit); else exit();
  }, [close, closeScreen, leaveRefs]);

  const startAuthoringTour = useCallback(() => leaveScreen(() => {
    // Not stored until Save World, so backing out leaves no stray blank world.
    loadWorldData(newBlankWorld(), true);
    openWorldEditor({ newWorld: true, tour: true });
  }), [leaveScreen, loadWorldData, openWorldEditor]);

  const zoomEnded = useCallback((name: ScreenName) => {
    setScreen((prev) => {
      const current = prev.phases[name];
      // eslint-disable-next-line i18next/no-literal-string -- screen phase ids
      if (current === 'opening') return { ...prev, phases: { ...prev.phases, [name]: 'open' } };
      if (current !== 'closing') return prev;
      const rest = { ...prev.phases };
      delete rest[name];
      return {
        phases: rest,
        order: prev.order.filter((n) => n !== name),
        editor: name === 'worldEditor' ? null : prev.editor,
      };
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
    () => ({ openScreen, closeScreen, openWorldEditor, leaveScreen, startAuthoringTour, zoomEnded, landAboveMenu: land }),
    [openScreen, closeScreen, openWorldEditor, leaveScreen, startAuthoringTour, zoomEnded, land],
  );
  const state = useMemo<ScreensState>(
    () => ({ phases, phase: menuPhase(phases), active, editor, screenOpen: active !== null }),
    [phases, active, editor],
  );
  const wiring = useMemo<WorldEditorScreenWiring>(
    () => ({ leaveRef: worldEditorLeave, nav, close, play }),
    [nav, close, play],
  );

  return (
    <ActionsContext.Provider value={actions}>
      <StateContext.Provider value={state}>
        <LeaveRefsContext.Provider value={leaveRefs}>
          <EditorWiringContext.Provider value={wiring}>{children}</EditorWiringContext.Provider>
        </LeaveRefsContext.Provider>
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

/** The ref a screen sets to its leave step. A screen with none just closes. */
export function useScreenLeaveRef(name: ScreenName): MutableRefObject<LeaveStep | null> {
  const refs = useContext(LeaveRefsContext);
  if (!refs) throw new Error('useScreenLeaveRef needs a ScreensProvider above it');
  return refs[name];
}

/** What the World Editor screen is wired to. */
export function useWorldEditorScreenWiring(): WorldEditorScreenWiring {
  const wiring = useContext(EditorWiringContext);
  if (!wiring) throw new Error('useWorldEditorScreenWiring needs a ScreensProvider above it');
  return wiring;
}
