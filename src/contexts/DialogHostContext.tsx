import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LazyNamespaceGate } from '@/i18n/LazyNamespaces';
import { useSettings } from '@/contexts/SettingsContext';
import { SettingsModal } from '@/components/modals/SettingsModal';
import LlmSetupGuide from '@/components/modals/LlmSetupGuide';
import { AiSetupGate, type GateReason } from '@/components/AiSetupGate';
import { BackupRestoreDialog, type BackupSide, type BackupStart, type RestoreSource } from '@/components/menu/BackupRestoreDialog';
import { RestoreOfferDialog } from '@/components/menu/RestoreOfferDialog';
import { useAutoBackupState } from '@/lib/autoBackup/appAutoBackup';
import type { BackupFile } from '@/lib/autoBackup/target';
import { profileMergeBridge } from '@/lib/profileMerge/bridge';
import { asSettingsTab, type SettingsTabId } from '@/components/modals/settingsTabs';
import { useAiReachable, type AiReachable } from '@/lib/useAiReachable';
import { useDevRoute, type DevRoute } from '@/lib/devRouter';
import type { DevView } from '@/lib/devRoutes';
import { settingsLanding, useSurfaceNav } from '@/lib/surface/useSurfaceOpenRequest';
import { opensInHelpWindow, resolveSurface, stepTab, type SurfaceSteps } from '@/lib/surface/surfaceRoute';
import type { TokenValues } from '@/lib/promptValues';
import type { ToolSnapshot } from '@/lib/tools/toolSnapshot';
import { useSession } from '@/contexts/SessionContext';
import { useCommunityCounts } from '@/contexts/CommunityCountsContext';
import { useCommunityEntry, type ListingRef } from '@/contexts/CommunityEntryContext';
import { useUserProfile } from '@/contexts/userProfileStore';
import { useAccountDeletion } from '@/contexts/AccountDeletionContext';
import { useAgeGate } from '@/contexts/AgeGateContext';
import { useLibraryStore } from '@/contexts/LibraryStoreContext';
import { useWorldEntry } from '@/contexts/WorldEntryContext';
import { useScreens, useScreensState } from '@/contexts/ScreensContext';
import AuthService from '@/services/AuthService';
import { toast } from 'react-toastify';
import { COMMUNITY_ENABLED } from '@/lib/featureFlags';
import { requestSignIn } from '@/lib/signInStore';
import { readDeletedDefaultWorlds } from '@/lib/defaultWorlds';
import { isContestEvent } from '@/lib/serverEvents';
import type { ServerEvent } from '@/types';
import { AuthModals } from '@/components/menu/AuthModals';
import type { ProfileTab } from '@/components/menu/profileTabs';
import { FeedbackHubDialog } from '@/components/menu/FeedbackHubDialog';
import { CorrectionsDialog } from '@/components/menu/CorrectionsDialog';
import { isCorrectionsTab } from '@/components/corrections/CorrectionsScreen';
import type { FeedbackTab } from '@/components/menu/feedbackTabs';
import { toastFeedbackNotify } from '@/lib/feedbackToast';
import { WhatsNewHost } from '@/components/whatsNew/WhatsNewHost';
import { FirstRunStep, type SetupSample } from '@/components/FirstRunStep';
import { EventAckModal } from '@/components/events/EventAckModal';
import { BackupReminderHost } from '@/components/menu/BackupReminder';
import { CudaNoticeHost } from '@/components/menu/CudaNotice';
import { SemanticModelNoticeHost, type SemanticNoticeState } from '@/components/menu/SemanticModelNotice';
import { TranslationNoticeHost, useDueTranslationNotice } from '@/components/menu/TranslationNotice';
import { ProfileMergeHost } from '@/components/menu/ProfileMergeHost';
import { DOUBLE_CLICK_GUARD_MS, useLingering } from '@/lib/useLingering';
import { useStartupSequence } from './useStartupSequence';
import { i18n } from '@/i18n/instance';

/** How a view answers the requests the host leaves to it. */
export interface ViewRequests {
  /** Lands steps on this view: its tabs, its own dialogs, its screens. */
  open: (steps: SurfaceSteps) => void;
  /** Asks to leave this view for the main menu. `then` runs once it has left; `cancel` on a refusal. */
  leave?: (then: () => void, cancel: () => void) => void;
}

/** What the active view lends Settings. */
export interface SettingsExtras {
  /** The live prompt values, built when Settings asks. */
  readPreviewValues?: () => TokenValues;
  /** Calls the listener when what `readPreviewValues` builds may have changed. */
  subscribePreviewValues?: (listener: () => void) => () => void;
  toolWorld?: () => ToolSnapshot;
}

interface DialogHostActions {
  openSettings: (tab?: SettingsTabId, endpointTab?: string) => void;
  requestGate: (reason: GateReason) => void;
  openLlmGuide: () => void;
  registerView: (view: DevView, requests: ViewRequests) => () => void;
  setSettingsExtras: (extras: SettingsExtras | null) => void;
  /** Profile for a signed-in player, Sign In for a guest. */
  openProfile: () => void;
  openFeedbackHub: () => void;
}

interface DialogHostState {
  settingsOpen: boolean;
  gateOpen: boolean;
  /** The configured AI's reachability, probed once for the gate and every reader. */
  ai: AiReachable;
  /** The menu tutorial waits for the startup steps before it. */
  tutorialHeld: boolean;
  /** Counts the profile merges this launch, so the menu re-reads the lists it owns. */
  merges: number;
}

/** DEV: the step, the answer (`subtab`) and the download state (`fixture`) that `#dev?modal=firstRun&tab=…` asks for. */
function devSetupStep({ tab, subtab, fixture }: DevRoute): SetupSample | undefined {
  if (tab !== 'model' && tab !== 'wait' && tab !== 'world') return undefined;
  return { step: tab, later: tab === 'world' && !fixture, wait: subtab === 'demoAI' || subtab === 'wait' ? subtab : null };
}

/** The bundled world the first-run step starts. */
// eslint-disable-next-line no-restricted-syntax -- a bundled world id
const FIRST_RUN_WORLD_ID = 'emberwatch';

// eslint-disable-next-line no-restricted-syntax -- dialog ids
const HOST_DIALOGS: ReadonlySet<string> = new Set(['settings', 'backup', 'aiSetup', 'profile', 'auth', 'feedbackHub', 'corrections']);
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
  const { readPreviewValues, subscribePreviewValues, toolWorld } = extras;
  useEffect(
    () => { setSettingsExtras({ readPreviewValues, subscribePreviewValues, toolWorld }); },
    [setSettingsExtras, readPreviewValues, subscribePreviewValues, toolWorld],
  );
  useEffect(() => () => setSettingsExtras(null), [setSettingsExtras]);
}

/**
 * The one dialog layer above every view: Settings, the AI setup gate, the LLM setup guide, Backup and Restore,
 * Profile, the Feedback hub, What's New and the startup steps. It answers Settings and surface requests, and
 * hands the landings it does not own to the view.
 */
export function DialogHost({ view, onWorldsRestored, introActive = false, introSeenAtLaunch = true, children }: {
  view: DevView;
  /** Re-reads the library after Restore Default Worlds. */
  onWorldsRestored?: () => void;
  /** The welcome intro is playing. */
  introActive?: boolean;
  /** The intro-seen record as the app launched with it; the intro writes it when it ends, so a live read can't tell. */
  introSeenAtLaunch?: boolean;
  children: ReactNode;
}) {
  const settings = useSettings();
  const { settingsRequest, clearSettingsRequest, surfaceRequest, clearSurfaceRequest } = settings;
  const devRoute = useDevRoute();
  const translationNotice = useDueTranslationNotice();
  // A launch that owes the translation notice shows no backup reminder: a second click on
  // Got It would hit its buttons.
  const [translationOwed, setTranslationOwed] = useState(false);
  const translationDue = COMMUNITY_ENABLED && translationNotice !== null;
  if (translationDue && !translationOwed) setTranslationOwed(true);
  // The Semantic Model notice goes after the event poster and the translation and CUDA cards, and holds the cards back while it is open.
  // It keeps the backup reminder away for the launch too.
  const [cudaDue, setCudaDue] = useState(false);
  const [posterDue, setPosterDue] = useState(false);
  const [semanticNotice, setSemanticNotice] = useState<SemanticNoticeState>('unknown');
  const [semanticOwed, setSemanticOwed] = useState(false);
  if ((semanticNotice === 'owed' || semanticNotice === 'open') && !semanticOwed) setSemanticOwed(true);
  const semanticHolds = useLingering(semanticNotice === 'open', DOUBLE_CLICK_GUARD_MS);

  // --- Settings ------------------------------------------------------------------------------------
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Settings mounts on its first open, since its body is costly to run while closed. It then stays, so it keeps its place.
  const [settingsMounted, setSettingsMounted] = useState(false);
  if (settingsOpen && !settingsMounted) setSettingsMounted(true);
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
  const devSetupState = import.meta.env.DEV && devRoute?.modal === 'aiSetup' ? devRoute.fixture : undefined;
  const devLocalGate = import.meta.env.DEV && !!(devRoute?.vram || devRoute?.vramClass || devSetupState);
  // DEV: one step of first-time setup in a canned state. A route with no `tab` runs the real one.
  const devSetupSample = import.meta.env.DEV && devRoute?.modal === 'firstRun' ? devSetupStep(devRoute) : undefined;
  const devSetupKey = devSetupSample && `${devRoute?.tab}:${devRoute?.subtab}:${devRoute?.fixture}`;
  const [guideOpen, setGuideOpen] = useState(false);

  // --- Backup and Restore --------------------------------------------------------------------------
  const [backupOpen, setBackupOpen] = useState(false);
  const [backupStart, setBackupStart] = useState<BackupStart>({ kind: 'backup' });
  const showBackup = useCallback((start: BackupStart) => { setBackupStart(start); setBackupOpen(true); }, []);
  // The offer to restore the newest auto backup into an empty library. The profile merge offer goes first, and a merge
  // fills the library, so there is nothing left to offer.
  const autoBackup = useAutoBackupState();
  const [mergePending, setMergePending] = useState(() => profileMergeBridge() !== null);
  const [merges, setMerges] = useState(0);
  const [offerAnswer, setOfferAnswer] = useState<'accepted' | 'declined' | null>(null);
  const [devBackups, setDevBackups] = useState<{ source: RestoreSource; offer: BackupFile | null } | null>(null);
  const [devBackupSide, setDevBackupSide] = useState<BackupSide | null>(null);
  const offer = devBackups?.offer ?? autoBackup?.offer ?? null;
  const offerDue = offer !== null && offerAnswer === null && merges === 0;

  // --- Views ---------------------------------------------------------------------------------------
  const views = useRef(new Map<DevView, ViewRequests>());
  // Bumps on each registration, so a request waiting for its view runs once the view is there.
  const [registered, setRegistered] = useState(0);
  const registerView = useCallback((name: DevView, requests: ViewRequests) => {
    views.current.set(name, requests);
    setRegistered((n) => n + 1);
    return () => { if (views.current.get(name) === requests) views.current.delete(name); };
  }, []);
  const screens = useScreens();
  const { screenOpen, active: activeScreen } = useScreensState();
  // A screen covers the menu.
  const screenInFront = view === 'mainMenu' && screenOpen;

  // --- Profile and the Feedback hub ----------------------------------------------------------------
  const { isAuthenticated, currentUser, sessionGeneration, rereadUser } = useSession();
  const { setUnreadMessages, notificationsRead, bugsChanged, announceable } = useCommunityCounts();
  const community = useCommunityEntry();
  const [profileOpen, setProfileOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  // A sign-out anywhere closes Profile, adjusted during render.
  const [profileGeneration, setProfileGeneration] = useState(sessionGeneration);
  if (profileGeneration !== sessionGeneration) {
    setProfileGeneration(sessionGeneration);
    setProfileOpen(false);
  }
  const openProfile = useCallback(() => {
    if (isAuthenticated) setProfileOpen(true);
    else requestSignIn();
  }, [isAuthenticated]);
  const openFeedbackHub = useCallback(() => setFeedbackOpen(true), []);
  const [correctionsOpen, setCorrectionsOpen] = useState(false);
  // The corrections screen takes the Feedback window's place, so two modal dialogs never share the focus.
  const openCorrections = useCallback(() => {
    setFeedbackOpen(false);
    setCorrectionsOpen(true);
  }, []);
  const logout = () => {
    AuthService.logout();
    toast.success(i18n.t(($) => $.game.dialogHost.loggedOut));
  };

  // A listing link steps Profile and the hub aside; in a game it asks to leave first, and a refusal keeps nothing.
  const { openListing } = community;
  const viewRef = useRef(view);
  viewRef.current = view;
  /** Runs `then` here, or after the game's leave prompt when a game shows. A refusal runs nothing. */
  const leaveGameThen = useCallback((then: () => void) => {
    const game = viewRef.current === 'gameViewer' ? views.current.get('gameViewer') : undefined;
    if (game?.leave) game.leave(then, () => {});
    else then();
  }, []);
  const openListingHere = useCallback((listing: ListingRef) => {
    const show = () => openListing(listing, {
      before: () => { setProfileOpen(false); setFeedbackOpen(false); },
    });
    leaveGameThen(show);
  }, [openListing, leaveGameThen]);
  // Lent to the App-level profile and deletion dialogs on every view.
  const { setListingOpener } = useUserProfile();
  useEffect(() => {
    setListingOpener(openListingHere);
    return () => setListingOpener(null);
  }, [setListingOpener, openListingHere]);
  const { setFeedbackOpener } = useAccountDeletion();
  useEffect(() => {
    setFeedbackOpener(openFeedbackHub);
    return () => setFeedbackOpener(null);
  }, [setFeedbackOpener, openFeedbackHub]);

  // --- Startup sequence ----------------------------------------------------------------------------
  const { gateOpen: ageGateOpen } = useAgeGate();
  // A screen covers the menu, so the steps wait for it to show.
  const menuShowing = view === 'mainMenu' && !screenInFront;
  const startup = useStartupSequence({
    introActive,
    introSeenAtLaunch,
    menuShowing,
    ageGateOpen,
    aiGateOpen: gate !== null,
    ai,
    restore: {
      unknown: autoBackup !== null && !autoBackup.startChecked,
      mergePending,
      due: offerDue,
      restoring: offerAnswer === 'accepted' && backupOpen,
    },
    devFirstRun: import.meta.env.DEV && devRoute?.modal === 'firstRun',
  });
  const semanticQueued = useLingering((posterDue && !startup.posterHeld) || translationDue || cudaDue, DOUBLE_CLICK_GUARD_MS);
  const { quickStartWorld } = useWorldEntry();
  const { openCommunity } = community;
  /** Takes the player to where an event's content lives: the contest tab, for a contest. */
  const openEvent = useCallback((event: ServerEvent) => {
    openCommunity(isContestEvent(event) ? 'contest' : undefined);
  }, [openCommunity]);

  // --- Profile merge -------------------------------------------------------------------------------
  const { refresh: refreshLibrary } = useLibraryStore();
  const onMerged = useCallback(() => {
    refreshLibrary();
    setMerges((n) => n + 1);
  }, [refreshLibrary]);

  // Backup leaves a game first: a restore can overwrite the world being played.
  const openBackup = (start: BackupStart) => leaveGameThen(() => showBackup(start));
  const startTour = view === 'mainMenu'
    ? () => { setSettingsOpen(false); screens.startAuthoringTour(); }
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
      case 'aiSetup': setGate('request'); return;
      case 'profile': nav.land(steps); openProfile(); return;
      case 'auth': if (!isAuthenticated) requestSignIn(); return;
      case 'feedbackHub': nav.land(steps); openFeedbackHub(); return;
      case 'corrections': nav.land(steps); openCorrections(); return;
      // The entry owner asks the age gate, then leaves another screen.
      case 'community': nav.land(steps); openCommunity(stepTab(steps, 'community')); return;
    }
    requests?.open(steps);
  };
  // Steps for the menu, held from a screen's leave step until the menu shows and registers again.
  const afterLeave = useRef<SurfaceSteps | null>(null);
  const answer = (steps: SurfaceSteps, requests: ViewRequests | undefined) => {
    if (screenInFront && !isHostDialog(steps) && steps.dialog !== 'community') {
      // The editor's own landings stay on it; anything else leaves the screen first.
      if (steps.dialog === 'worldEditor' && activeScreen === 'worldEditor') { screens.openWorldEditor({ steps }); return; }
      screens.leaveScreen(() => { afterLeave.current = steps; setRegistered((n) => n + 1); });
      return;
    }
    deliver(steps, requests);
  };
  const answerRef = useRef(answer);
  answerRef.current = answer;
  // After every commit: the menu registers again a commit or more after the screen lets go.
  useEffect(() => {
    const steps = afterLeave.current;
    const requests = views.current.get(view);
    if (!steps || !requests || screenInFront) return;
    afterLeave.current = null;
    deliver(steps, requests);
  });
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
    // The host's own dialogs need no view, nor does a screen that answers first; the rest wait for the view in front.
    if (!requests && (leaves || !(isHostDialog(steps) || screenInFront))) return;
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
    if (modal === 'aiSetup') setGate('request');
    if (modal === 'profile') setProfileOpen(true);
    if (modal === 'feedbackHub') setFeedbackOpen(true);
    if (modal === 'corrections') setCorrectionsOpen(true);
    const restoreSide = modal === 'backup' && devRoute?.fixture === 'autoBackups';
    if (modal === 'restoreOffer' || restoreSide) {
      let live = true;
      void import('@/lib/devAutoBackupSample').then(({ DEV_BACKUPS, devRestoreSource }) => {
        if (!live) return;
        setOfferAnswer(null);
        setDevBackups({ source: devRestoreSource, offer: restoreSide ? null : DEV_BACKUPS[0] });
        if (restoreSide) showBackup({ kind: 'restoreList' });
      });
      return () => { live = false; };
    }
    if (modal === 'backup' && devRoute?.fixture?.startsWith('leftOut')) {
      const fixture = devRoute.fixture;
      let live = true;
      void import('@/lib/devBackupLeftOutSample').then(({ DEV_LEFT_OUT }) => {
        if (!live || !DEV_LEFT_OUT[fixture]) return;
        setDevBackupSide(DEV_LEFT_OUT[fixture].side);
        showBackup(DEV_LEFT_OUT[fixture].start);
      });
      return () => { live = false; };
    }
    setDevBackupSide(null);
    if (modal === 'backup') setSettingsTab('data');
    if (modal !== 'backup') return;
    // Backup opens with Settings closed. It waits a task, so Settings hides the page before it opens and
    // never hides Backup and Restore itself.
    setSettingsOpen(true);
    const timer = setTimeout(() => showBackup({ kind: 'backup' }), 0);
    return () => clearTimeout(timer);
  }, [devRoute?.modal, devRoute?.fixture, showBackup]);

  const actions = useMemo<DialogHostActions>(() => ({
    openSettings,
    requestGate: setGate,
    openLlmGuide: () => setGuideOpen(true),
    registerView,
    setSettingsExtras,
    openProfile,
    openFeedbackHub,
  }), [openSettings, registerView, openProfile, openFeedbackHub]);
  const gateOpen = gate !== null;
  // DEV: a canned download state. It follows the opening, which clears the last one.
  useEffect(() => {
    if (!import.meta.env.DEV || !devSetupState || !gateOpen) return;
    void import('@/lib/devAiSetupSample').then(({ showDevAiSetup }) => showDevAiSetup(devSetupState));
  }, [devSetupState, gateOpen]);
  const devSetupShows = devSetupSample !== undefined && startup.firstRunOpen;
  const devSetupFixture = devRoute?.fixture;
  useEffect(() => {
    if (!import.meta.env.DEV || !devSetupShows) return;
    void import('@/lib/devAiSetupSample').then(({ showDevAiSetup }) => showDevAiSetup(devSetupFixture ?? ''));
  }, [devSetupShows, devSetupKey, devSetupFixture]);
  // The probe returns a new object each render; its fields keep the readers still.
  const { reachable, mode, blocker, recheck, revalidate } = ai;
  const { tutorialHeld } = startup;
  const state = useMemo<DialogHostState>(
    () => ({ settingsOpen, gateOpen, ai: { reachable, mode, blocker, recheck, revalidate }, tutorialHeld, merges }),
    [settingsOpen, gateOpen, reachable, mode, blocker, recheck, revalidate, tutorialHeld, merges],
  );

  return (
    <ActionsContext.Provider value={actions}>
      <StateContext.Provider value={state}>
        {/* The footer's version buttons open What's New through its context. */}
        <WhatsNewHost open={startup.whatsNewOpen} onOpenChange={startup.changeWhatsNewOpen}>
          {children}
        </WhatsNewHost>
        {COMMUNITY_ENABLED && (
          <>
            {/* Profile and its account dialogs. Sign-in is the app-wide SignInHost. */}
            <AuthModals
              showProfileDialog={profileOpen}
              setShowProfileDialog={setProfileOpen}
              currentUser={currentUser}
              onAvatarChanged={rereadUser}
              onLogout={logout}
              onUnreadChange={setUnreadMessages}
              onNotificationsRead={notificationsRead}
              onOpenListing={openListingHere}
              onOpenFeedback={() => settings.requestSurface({ id: 'feedbackHub.questions' })}
              initialTab={nav.tab('profile') ?? (devRoute?.modal === 'profile' ? (devRoute.tab as ProfileTab | undefined) : undefined)}
              requestKey={nav.key}
            />
            {/* One-time poster for an event that has just started or ended, after the startup steps. */}
            <EventAckModal
              events={announceable}
              isAuthenticated={isAuthenticated}
              onOpenEvent={openEvent}
              held={startup.posterHeld}
              onDueChange={setPosterDue}
            />
            {/* One-time new-translation notice; the CUDA offer waits for it. */}
            <TranslationNoticeHost
              notice={translationNotice}
              held={startup.cudaHeld || semanticHolds}
              onOpenCorrections={openCorrections}
              onOpenAppLanguage={() => openSettings('display')}
            />
            {/* One-time CUDA engine offer; it also waits for any open modal dialog. */}
            <CudaNoticeHost held={startup.cudaHeld || !!translationNotice || semanticHolds} onDueChange={setCudaDue} />
          </>
        )}
        <FirstRunStep
          key={devSetupKey}
          sample={devSetupSample}
          open={startup.firstRunOpen}
          start={startup.firstRunStart ?? 'world'}
          mode={ai.mode}
          canPlay={!readDeletedDefaultWorlds().has(FIRST_RUN_WORLD_ID)}
          onPlay={() => { startup.closeFirstRun(); void quickStartWorld(FIRST_RUN_WORLD_ID); }}
          onBrowse={startup.closeFirstRun}
        />
        {/* One-time Semantic Model notice. DEV: a route to it starts a new one. */}
        <SemanticModelNoticeHost
          key={devRoute?.modal === 'semanticModelNotice' ? `dev:${devRoute.downloads}` : 'app'}
          introSeenAtLaunch={introSeenAtLaunch}
          menuShowing={menuShowing}
          held={startup.cudaHeld}
          queued={semanticQueued}
          onStateChange={setSemanticNotice}
        />
        <BackupReminderHost held={startup.cudaHeld || translationOwed || cudaDue || semanticOwed || semanticNotice === 'unknown'} onBackUp={() => openBackup({ kind: 'backup' })} />
        <FeedbackHubDialog
          open={feedbackOpen}
          onOpenChange={setFeedbackOpen}
          initialTab={nav.tab('feedbackHub') ?? (devRoute?.modal === 'feedbackHub' ? (devRoute.tab as FeedbackTab | undefined) : undefined)}
          requestKey={nav.key}
          onChanged={bugsChanged}
          notify={toastFeedbackNotify}
          onOpenCorrections={openCorrections}
        />
        <CorrectionsDialog
          open={correctionsOpen}
          onOpenChange={setCorrectionsOpen}
          initialTab={nav.tab('corrections') ?? (devRoute?.modal === 'corrections' && isCorrectionsTab(devRoute.tab) ? devRoute.tab : undefined)}
        />
        <ProfileMergeHost onMerged={onMerged} onPendingChange={setMergePending} held={startup.mergeHeld} autosaveEnabled={settings.autosaveEnabled} autosavesKept={settings.autosaveSlots} />
        <LazyNamespaceGate namespaces={['settings']}>
          {settingsMounted && <SettingsModal
            isOpen={settingsOpen}
            onOpenChange={(open) => {
              setSettingsOpen(open);
              if (!open) { setSettingsTab(undefined); setEndpointTab(undefined); }
            }}
            readPreviewValues={extras?.readPreviewValues}
            subscribePreviewValues={extras?.subscribePreviewValues}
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
          />}
        </LazyNamespaceGate>
        <AiSetupGate
          open={gateOpen}
          reason={gate ?? 'request'}
          mode={devLocalGate ? 'local' : ai.mode}
          blocker={devLocalGate ? 'noModel' : ai.blocker}
          reachable={ai.reachable}
          recheck={ai.recheck}
          onOpenChange={(open) => { if (!open) setGate(null); }}
          onOpenSettings={() => { setGate(null); openSettings('endpoints'); }}
          onReady={() => setGate(null)}
        />
        <LlmSetupGuide open={guideOpen} onOpenChange={setGuideOpen} endpointUrl={settings.activeEndpointUrl} />
        {offer && (
          <RestoreOfferDialog
            open={startup.restoreOfferOpen}
            backup={offer}
            onRestore={() => { setOfferAnswer('accepted'); showBackup({ kind: 'restoreAuto', name: offer.name }); }}
            onDecline={() => setOfferAnswer('declined')}
          />
        )}
        <BackupRestoreDialog open={backupOpen} start={backupStart} onOpenChange={setBackupOpen} autosaveEnabled={settings.autosaveEnabled} autosavesKept={settings.autosaveSlots} devSource={devBackups?.source} devSide={devBackupSide} />
      </StateContext.Provider>
    </ActionsContext.Provider>
  );
}
