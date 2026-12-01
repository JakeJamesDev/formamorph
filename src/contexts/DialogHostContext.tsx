import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSettings } from '@/contexts/SettingsContext';
import { SettingsModal } from '@/components/modals/SettingsModal';
import LlmSetupGuide from '@/components/modals/LlmSetupGuide';
import { AiSetupGate, type GateReason } from '@/components/AiSetupGate';
import { BackupRestoreDialog, type BackupStart } from '@/components/menu/BackupRestoreDialog';
import { asSettingsTab, type SettingsTabId } from '@/components/modals/settingsTabs';
import { useAiReachable, type AiReachable } from '@/lib/useAiReachable';
import { useDevRoute } from '@/lib/devRouter';
import type { DevView } from '@/lib/devRoutes';
import { landsOnPage, settingsLanding, useSurfaceNav } from '@/lib/surface/useSurfaceOpenRequest';
import { opensInHelpWindow, resolveSurface, type SurfaceSteps } from '@/lib/surface/surfaceRoute';
import type { TokenValues } from '@/lib/promptValues';
import type { ToolSnapshot } from '@/lib/tools/toolSnapshot';

/** How a view answers the requests the host leaves to it. */
export interface ViewRequests {
  /** Lands steps on this view: its tabs, its own dialogs, its screens. */
  open: (steps: SurfaceSteps) => void;
  /** Asks to leave this view for the main menu. `then` runs once it has left; `cancel` on a refusal. */
  leave?: (then: () => void, cancel: () => void) => void;
}

/** The main menu's World Editor, reached through the menu until the editor is a screen of its own. */
export interface EditorBridge {
  isOpen: () => boolean;
  /** Runs the editor's unsaved-changes step, closes the editor, then runs `then`. */
  leave: (then: () => void) => void;
  /** Loads a blank world and opens the editor on the Authoring Tour. */
  startTour: () => void;
}

/** What the active view lends Settings. */
export interface SettingsExtras {
  previewValues?: TokenValues;
  toolWorld?: () => ToolSnapshot;
}

interface DialogHostActions {
  openSettings: (tab?: SettingsTabId, endpointTab?: string) => void;
  requestGate: (reason: GateReason) => void;
  openLlmGuide: () => void;
  registerView: (view: DevView, requests: ViewRequests) => () => void;
  registerEditor: (bridge: EditorBridge) => () => void;
  setSettingsExtras: (extras: SettingsExtras | null) => void;
}

interface DialogHostState {
  settingsOpen: boolean;
  gateOpen: boolean;
  /** The configured AI's reachability, probed once for the gate and every reader. */
  ai: AiReachable;
}

const HOST_DIALOGS: ReadonlySet<string> = new Set(['settings', 'backup', 'aiSetup']);
const isHostDialog = (steps: SurfaceSteps) => steps.dialog !== null && HOST_DIALOGS.has(steps.dialog);

const ActionsContext = createContext<DialogHostActions | null>(null);
const StateContext = createContext<DialogHostState | null>(null);

export function useDialogHost(): DialogHostActions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error('useDialogHost needs a DialogHost above it');
  return actions;
}

export function useDialogHostState(): DialogHostState {
  const state = useContext(StateContext);
  if (!state) throw new Error('useDialogHostState needs a DialogHost above it');
  return state;
}

/** Registers the view's answers to requests while it is mounted. The latest render's answers run. */
export function useViewRequests(view: DevView, requests: ViewRequests): void {
  const { registerView } = useDialogHost();
  const latest = useRef(requests);
  latest.current = requests;
  const leaves = requests.leave !== undefined;
  useEffect(() => registerView(view, {
    open: (steps) => latest.current.open(steps),
    ...(leaves && { leave: (then, cancel) => latest.current.leave?.(then, cancel) }),
  }), [registerView, view, leaves]);
}

/** Lends Settings the active view's extras while it is mounted. */
export function useSettingsExtras(extras: SettingsExtras): void {
  const { setSettingsExtras } = useDialogHost();
  const { previewValues, toolWorld } = extras;
  useEffect(() => { setSettingsExtras({ previewValues, toolWorld }); }, [setSettingsExtras, previewValues, toolWorld]);
  useEffect(() => () => setSettingsExtras(null), [setSettingsExtras]);
}

/**
 * The one dialog layer above every view: Settings, the AI setup gate, the LLM setup guide and Backup and
 * Restore. It answers Settings and surface requests, and hands the landings it does not own to the view.
 */
export function DialogHost({ view, onWorldsRestored, children }: {
  view: DevView;
  /** Re-reads the library after Restore Default Worlds. */
  onWorldsRestored?: () => void;
  children: ReactNode;
}) {
  const settings = useSettings();
  const { settingsRequest, clearSettingsRequest, surfaceRequest, clearSurfaceRequest } = settings;
  const devRoute = useDevRoute();

  // --- Settings ------------------------------------------------------------------------------------
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTabId | undefined>(undefined);
  const [endpointTab, setEndpointTab] = useState<string | undefined>(undefined);
  const [extras, setSettingsExtras] = useState<SettingsExtras | null>(null);
  const nav = useSurfaceNav();
  const openSettings = useCallback((tab?: SettingsTabId, endpoint?: string) => {
    if (tab) setSettingsTab(tab);
    if (endpoint) setEndpointTab(endpoint);
    setSettingsOpen(true);
  }, []);
  useEffect(() => {
    if (!settingsRequest) return;
    openSettings(settingsRequest.tab, settingsRequest.endpointTab);
    clearSettingsRequest();
  }, [settingsRequest, clearSettingsRequest, openSettings]);

  // --- AI setup gate -------------------------------------------------------------------------------
  const ai = useAiReachable();
  const [gate, setGate] = useState<GateReason | null>(null);
  // DEV: a faked VRAM read or class shows the gate's local walk.
  const devLocalGate = import.meta.env.DEV && !!(devRoute?.vram || devRoute?.vramClass);
  const [guideOpen, setGuideOpen] = useState(false);

  // --- Backup and Restore --------------------------------------------------------------------------
  const [backupOpen, setBackupOpen] = useState(false);
  const [backupStart, setBackupStart] = useState<BackupStart>({ kind: 'backup' });
  const showBackup = useCallback((start: BackupStart) => { setBackupStart(start); setBackupOpen(true); }, []);

  // --- Views ---------------------------------------------------------------------------------------
  const views = useRef(new Map<DevView, ViewRequests>());
  // Bumps on each registration, so a request waiting for its view runs once the view is there.
  const [registered, setRegistered] = useState(0);
  const registerView = useCallback((name: DevView, requests: ViewRequests) => {
    views.current.set(name, requests);
    setRegistered((n) => n + 1);
    return () => { if (views.current.get(name) === requests) views.current.delete(name); };
  }, []);
  const editor = useRef<EditorBridge | null>(null);
  const [editorBridged, setEditorBridged] = useState(false);
  const registerEditor = useCallback((bridge: EditorBridge) => {
    editor.current = bridge;
    setEditorBridged(true);
    return () => {
      if (editor.current !== bridge) return;
      editor.current = null;
      setEditorBridged(false);
    };
  }, []);

  // Backup leaves a game first: a restore can overwrite the world being played.
  const openBackup = (start: BackupStart) => {
    const game = view === 'gameViewer' ? views.current.get('gameViewer') : undefined;
    if (game?.leave) game.leave(() => showBackup(start), () => {});
    else showBackup(start);
  };
  const startTour = editorBridged && view === 'mainMenu'
    ? () => {
      setSettingsOpen(false);
      const bridge = editor.current;
      if (!bridge) return;
      if (bridge.isOpen()) bridge.leave(bridge.startTour);
      else bridge.startTour();
    }
    : undefined;

  // --- Requests ------------------------------------------------------------------------------------
  /** Opens steps on the view in front, the host's own dialogs here and the rest through the view. */
  const deliver = (steps: SurfaceSteps, requests: ViewRequests | undefined) => {
    switch (steps.dialog) {
      case 'settings': {
        nav.land(steps);
        const landing = settingsLanding(steps);
        openSettings(landing.tab, landing.endpointTab);
        return;
      }
      // Backup and Restore start from the Settings Data tab's buttons.
      case 'backup': openSettings('data'); return;
      case 'aiSetup': setGate('firstRun'); return;
    }
    requests?.open(steps);
  };
  const answer = (steps: SurfaceSteps, requests: ViewRequests | undefined) => {
    const bridge = editor.current;
    // Settings and the World Editor open over the editor; anything the page lands closes it first.
    if (view === 'mainMenu' && bridge?.isOpen() && landsOnPage(steps)) bridge.leave(() => deliver(steps, requests));
    else deliver(steps, requests);
  };
  const answerRef = useRef(answer);
  answerRef.current = answer;
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!surfaceRequest) return;
    const steps = resolveSurface(surfaceRequest.id, surfaceRequest.target);
    // The help window opens its own.
    if (steps && opensInHelpWindow(steps)) return;
    const clear = () => clearSurfaceRequest(surfaceRequest.nonce);
    if (!steps) { clear(); return; }
    const requests = views.current.get(view);
    // A main-menu surface asks to leave the game; leaving keeps the request for the menu to answer.
    const leaves = view === 'gameViewer' && steps.view === 'mainMenu';
    // The host's own dialogs need no view; the rest wait for the view in front to register.
    if (!requests && (leaves || !isHostDialog(steps))) return;
    const key = `${surfaceRequest.nonce}:${view}`;
    if (handled.current === key) return;
    handled.current = key;
    if (leaves) {
      if (requests?.leave) requests.leave(() => {}, clear);
      else clear();
      return;
    }
    clear();
    answerRef.current(steps, requests);
  }, [surfaceRequest, clearSurfaceRequest, view, registered]);

  // DEV dev-router: open a host dialog when the hash asks. Tree-shaken in prod.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const modal = devRoute?.modal;
    if (modal === 'settings' || modal === 'settingsCompare' || modal === 'chipOptions') setSettingsOpen(true);
    if (modal === 'aiSetup') setGate('firstRun');
    if (modal === 'backup') setSettingsTab('data');
    if (modal !== 'backup') return;
    // Backup opens with Settings closed. It waits a task, so Settings hides the page before it opens and
    // never hides Backup and Restore itself.
    setSettingsOpen(true);
    const timer = setTimeout(() => showBackup({ kind: 'backup' }), 0);
    return () => clearTimeout(timer);
  }, [devRoute?.modal, showBackup]);

  const actions = useMemo<DialogHostActions>(() => ({
    openSettings,
    requestGate: setGate,
    openLlmGuide: () => setGuideOpen(true),
    registerView,
    registerEditor,
    setSettingsExtras,
  }), [openSettings, registerView, registerEditor]);
  const gateOpen = gate !== null;
  // The probe returns a new object each render; its fields keep the readers still.
  const { reachable, mode, blocker, recheck, revalidate } = ai;
  const state = useMemo<DialogHostState>(
    () => ({ settingsOpen, gateOpen, ai: { reachable, mode, blocker, recheck, revalidate } }),
    [settingsOpen, gateOpen, reachable, mode, blocker, recheck, revalidate],
  );

  return (
    <ActionsContext.Provider value={actions}>
      <StateContext.Provider value={state}>
        {children}
        <SettingsModal
          isOpen={settingsOpen}
          onOpenChange={(open) => {
            setSettingsOpen(open);
            if (!open) { setSettingsTab(undefined); setEndpointTab(undefined); }
          }}
          previewValues={extras?.previewValues}
          toolWorld={extras?.toolWorld}
          initialTab={settingsTab ?? asSettingsTab(devRoute?.tab)}
          initialEndpointTab={endpointTab}
          initialPromptTab={nav.settings?.promptTab ?? devRoute?.subtab}
          initialPromptSurface={nav.settings?.promptSurface ?? devRoute?.surface}
          initialTarget={nav.target}
          requestKey={nav.key}
          onWorldsRestored={onWorldsRestored}
          onStartAuthoringTour={startTour}
          onOpenBackup={openBackup}
        />
        <AiSetupGate
          open={gateOpen}
          reason={gate ?? 'firstRun'}
          mode={devLocalGate ? 'local' : ai.mode}
          blocker={devLocalGate ? 'noModel' : ai.blocker}
          reachable={ai.reachable}
          recheck={ai.recheck}
          onOpenChange={(open) => { if (!open) setGate(null); }}
          onOpenSettings={() => { setGate(null); openSettings('endpoints'); }}
          onReady={() => setGate(null)}
        />
        <LlmSetupGuide open={guideOpen} onOpenChange={setGuideOpen} endpointUrl={settings.activeEndpointUrl} />
        <BackupRestoreDialog open={backupOpen} start={backupStart} onOpenChange={setBackupOpen} />
      </StateContext.Provider>
    </ActionsContext.Provider>
  );
}
