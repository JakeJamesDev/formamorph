import { lazy, Suspense, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { ThemeProvider } from "./components/theme-provider";
import { AndroidBackHandler } from './components/AndroidBackHandler';
import { recordView } from './lib/backAction';
import { watchSessionForClaim } from './lib/anonymousLikeClaim';
import { watchSupporterContent } from './lib/supporterContent';
import { watchSupporterCopies } from './lib/supporterCopyWatch';
import { watchSupporterMascots } from './components/formaquestion/supporterMascots';
import { COMMUNITY_ENABLED } from './lib/featureFlags';
import { HOSTED_AI_AVAILABLE } from './lib/hostedAi/hostedUrls';
import { RoadSceneHost } from './components/road/RoadSceneHost';
import { useDevRoute, installDevRouter, registerDevHook } from './lib/devRouter';
import { installViewportHeightVar, APP_HEIGHT_VAR } from './lib/viewportHeight';
import { type DevView } from './lib/devRoutes';
import { surfaceRegistry } from './lib/surface/surfaceRegistry';
import { SurfaceLayer, SurfaceReporterContext } from './components/ui/surface';
import { DevFixtureLoader } from './components/DevFixtureLoader';
import { ViewportReadout } from './components/ViewportReadout';
import { UiLanguageDevRoute } from './components/UiLanguageDevRoute';
import { RootErrorBoundary } from './components/RootErrorBoundary';
import { GameDataProvider } from './contexts/GameDataContext';
import { UserProfileProvider } from './contexts/UserProfileContext';
import { SettingsProvider } from './contexts/SettingsContext';
import { useCharacterMentionsSync } from './lib/coref/characterMentionsApp';
import { useDownloadsSync } from './lib/downloads/downloadsApp';
import { GameplayProvider } from './contexts/GameplayContext';
import { AutoBackupStarter } from './components/AutoBackupStarter';
import { LibraryStoreProvider, useLibraryStore } from './contexts/LibraryStoreContext';
import { AppOwners } from './contexts/AppOwners';
import { PlaceholderSessionProvider, usePlaceholderSession } from './contexts/PlaceholderSessionContext';
import { AgeGateProvider } from './contexts/AgeGateContext';
import { PrivacyPolicyProvider } from './contexts/PrivacyPolicyContext';
import { AccountDeletionProvider } from './contexts/AccountDeletionContext';
import { UpdateRequiredGate } from './components/modals/UpdateRequiredDialog';
import { HostedAiStateSync } from './components/HostedAiStateSync';
import { DailyInstallSender } from './components/DailyInstallSender';
import { UsernameRenameGate } from './components/modals/UsernameRenameDialog';
import { SignInHost } from './components/SignInHost';
import { ThemedToastContainer } from './components/ThemedToastContainer';
import { EXIT_TO_MENU_PROMPT } from './lib/leavePrompts';
import { LocalEngineManager } from './components/LocalEngineManager';
import { IntroSequence } from './components/IntroSequence';
import { DialogHost } from './contexts/DialogHostContext';
import { CorrectionPickHost } from './components/menu/CorrectionPickHost';
import { Formaquestion } from './components/formaquestion/Formaquestion';
import { TooltipProvider } from './components/ui/tooltip';
import { LazyNamespaceGate, preloadLazyNamespaces } from './i18n/LazyNamespaces';
import type { LazyNamespace } from './i18n/instance';
import GameViewer from './views/GameViewer';
import MainMenu from './views/MainMenu';
import { WorldEntryFlow, WorldEntryProvider } from './contexts/WorldEntryContext';
import { CommunityEntryProvider } from './contexts/CommunityEntryContext';
import { ScreensProvider } from './contexts/ScreensContext';
import { MenuScreens } from './views/MenuScreens';
import type { CharacterData, Dictionary, Entity, OwnedTraitPicks, WorldOptionValues } from '@/types';
import type { PersonaPick } from '@/lib/persona';

// eslint-disable-next-line no-restricted-syntax -- namespace ids
const HELP_NAMESPACES: readonly LazyNamespace[] = ['help', 'settings'];

const DesignSystemShowcase = import.meta.env.DEV
  ? lazy(() => import('./views/DesignSystemShowcase'))
  : null;
const ModifierDisplayPrototype = import.meta.env.DEV
  ? lazy(() => import('./views/ModifierDisplayPrototype'))
  : null;
const DevPaneRoutes = import.meta.env.DEV
  ? lazy(() => import('./components/dev/DevPaneRoutes'))
  : null;

/** Set once the first-run welcome intro has played, so it never auto-plays again on this device. */
const INTRO_SEEN_KEY = 'FORMAMORPH_introSeen';

/** The view switch and the enter-world handoff. Inside the providers, so it can drive the world session. */
function AppViews() {
  const [currentView, setCurrentView] = useState<DevView>('mainMenu');
  const devRoute = useDevRoute();
  const { beginSession, endSession } = usePlaceholderSession();
  useCharacterMentionsSync();
  useDownloadsSync();

  // The trail of views this run has passed through, oldest first, so the Android back button knows
  // whether there is anywhere to go back to. Returning to a view already in the trail pops back to it.
  const [viewHistory, setViewHistory] = useState<DevView[]>([currentView]);
  useEffect(() => {
    setViewHistory((trail) => recordView(trail, currentView));
  }, [currentView]);

  // First-run welcome intro: cinematic on the first ever launch (kicker + slow reveal), snappy on replay.
  // Suppressed when a dev-router hash is steering the app somewhere specific, so verification isn't blocked.
  const [introPace, setIntroPace] = useState<'cine' | 'snap' | null>(() => {
    if (typeof window === 'undefined') return null;
    if (window.location.hash.includes('dev')) return null;
    try { return localStorage.getItem(INTRO_SEEN_KEY) ? null : 'cine'; } catch { return null; }
  });
  // The record as launch found it: the intro writes it when it ends, and a replay must not make the first-run step due.
  // A dev-router hash counts as seen, so a steered session never meets the step unasked.
  const [introSeenAtLaunch] = useState(() => {
    if (typeof window === 'undefined' || window.location.hash.includes('dev')) return true;
    try { return localStorage.getItem(INTRO_SEEN_KEY) !== null; } catch { return true; }
  });
  // The intro waits for the world library, so first-run seeding stays out of the animation.
  const { libraryReady, refreshWorlds } = useLibraryStore();
  const handleIntroDone = () => {
    setIntroPace(null);
    try { localStorage.setItem(INTRO_SEEN_KEY, '1'); } catch { /* private mode — just don't persist */ }
  };
  // DEV: `#dev?modal=intro` replays the cinematic intro so it can be verified in one jump.
  useEffect(() => {
    if (import.meta.env.DEV && devRoute?.modal === 'intro') setIntroPace('cine');
  }, [devRoute?.modal]);

  // Ask the browser to keep our IndexedDB (worlds, saves, library) exempt from eviction. Hosted/web builds
  // — notably the itch app's HTML wrapper — can otherwise clear non-persisted storage. Best-effort: the
  // desktop build's app://local origin is already durable, and a denied request is harmless.
  useEffect(() => {
    navigator.storage?.persist?.().catch(() => {});
  }, []);

  // DEV dev-router: install `window.__fmDev` and let a `#dev?view=…` hash drive the top-level screen so
  // preview verification can land in one call (see `devRouter.ts`). No-op / tree-shaken in production.
  useEffect(() => installDevRouter(), []);

  // Move the likes given before sign-in onto the account that just arrived. Here rather than in the
  // community browser, because signing in happens on the menu and in another tab, and a guest who never
  // opens the browser again would otherwise lose the hearts they filled.
  useEffect(() => {
    if (!COMMUNITY_ENABLED) return;
    return watchSessionForClaim();
  }, []);

  // The Supporter content check runs at each start and again when the signed-in account changes.
  useEffect(() => {
    if (!COMMUNITY_ENABLED) return;
    const stopMascots = watchSupporterMascots();
    const stopCopies = watchSupporterCopies();
    const stopContent = watchSupporterContent();
    return () => { stopContent(); stopCopies(); stopMascots(); };
  }, []);

  // Track the visual viewport into `--app-h` so full-height screens shrink for the on-screen keyboard
  // (see `viewportHeight.ts`). The DEV hook fakes the iOS case — a keyboard the layout viewport doesn't
  // know about — so the layout side is verifiable without a device; clearing it is what Chrome looks like.
  useEffect(() => installViewportHeightVar(), []);
  // The screen groups' text loads once the first screen is up; each group's gate waits for its own.
  useEffect(() => { void preloadLazyNamespaces(); }, []);
  useEffect(() => registerDevHook('simulateKeyboard', ((px: number) => {
    const style = document.documentElement.style;
    // eslint-disable-next-line i18next/no-literal-string -- a CSS length
    if (px > 0) style.setProperty(APP_HEIGHT_VAR, `${document.documentElement.clientHeight - px}px`);
    else installViewportHeightVar();
  }) as (...args: never[]) => unknown), []);
  useEffect(() => {
    if (import.meta.env.DEV && devRoute?.view) setCurrentView(devRoute.view as DevView);
  }, [devRoute?.view]);
  // DEV: `window.__fmDev.surface()` reads what the surface registry holds.
  // eslint-disable-next-line i18next/no-literal-string -- a dev hook name
  useEffect(() => registerDevHook('surface', surfaceRegistry.get), []);
  const [selectedTraits, setSelectedTraits] = useState<string[]>([]);
  const [initialOwnedTraits, setInitialOwnedTraits] = useState<OwnedTraitPicks>({});
  const [initialOptionValues, setInitialOptionValues] = useState<WorldOptionValues>({});
  const [initialCharacterData, setInitialCharacterData] = useState<CharacterData | null>(null);
  const [initialLocationId, setInitialLocationId] = useState<string | null>(null);
  const [initialDictionaries, setInitialDictionaries] = useState<Dictionary[] | null>(null);
  const [initialCharacters, setInitialCharacters] = useState<Entity[] | null>(null);
  const [initialPersona, setInitialPersona] = useState<PersonaPick | null>(null);
  const [initialSaveId, setInitialSaveId] = useState<string | null>(null);

  const handleStartGame = (
    traits: string[],
    customCharacterData: CharacterData | null,
    _isNewGame?: boolean,
    startingLocationId?: string | null,
    dictionaries?: Dictionary[] | null,
    characters?: Entity[] | null,
    persona?: PersonaPick | null,
    ownedTraits?: OwnedTraitPicks,
    optionValues?: WorldOptionValues,
  ) => {
    setSelectedTraits(traits);
    setInitialOwnedTraits(ownedTraits ?? {});
    setInitialOptionValues(optionValues ?? {});
    setInitialCharacterData(customCharacterData);
    setInitialLocationId(startingLocationId ?? null);
    setInitialDictionaries(dictionaries ?? null);
    setInitialCharacters(characters ?? null);
    setInitialPersona(persona ?? null);
    setInitialSaveId(null); // a fresh game, not a cold-loaded save
    // Quick Start reaches here without passing through the enter-world flow, so it opens the session itself.
    // Already-open is a no-op that keeps the flow's rolls, which is what makes the normal path idempotent.
    beginSession();
    setCurrentView('gameViewer');
  };

  // Cold-load a save from the main menu: its world is loaded into GameData first (by MainMenu), then we
  // enter the game view with the save id so GameViewer restores it on mount instead of starting fresh.
  const handleLoadSaveGame = (saveId: string) => {
    setInitialSaveId(saveId);
    // The save's own rolls arrive with the restore, a beat later. Opening empty is right: priming preserves
    // whatever rolls exist, so the restored values win and are then topped up with any placement the save
    // predates.
    beginSession();
    setCurrentView('gameViewer');
  };

  const handleExitToMenu = () => {
    // Ends the playthrough's rolls too — the next world entry draws its own.
    endSession();
    setCurrentView('mainMenu');
  };

  // One view back, for the hardware back button. Leaving the game ends its session, exactly as the
  // in-game Exit does.
  const handleBackOneView = () => {
    const previous = viewHistory[viewHistory.length - 2];
    if (!previous) return;
    if (currentView === 'gameViewer') handleExitToMenu();
    else setCurrentView(previous);
  };

  return (
    // The one-time unread toast waits out a game and shows when the menu returns.
    <AppOwners announcementHeld={currentView === 'gameViewer'}>
      <WorldEntryProvider onStartGame={handleStartGame} gameShowing={currentView === 'gameViewer'}>
      <ScreensProvider gameShowing={currentView === 'gameViewer'}>
      <CommunityEntryProvider held={currentView === 'gameViewer'}>
      {/* The shared dialogs and the request router, above every view. */}
      <DialogHost
        view={currentView}
        onWorldsRestored={() => { void refreshWorlds(); }}
        introActive={introPace !== null}
        introSeenAtLaunch={introSeenAtLaunch}
      >
      <DevFixtureLoader onPicked={setInitialCharacters} />
      <LocalEngineManager bootHeld={introPace !== null} />
      <AutoBackupStarter />
      {/* Correct Text on a right-clicked or held catalog text, on every view. */}
      <CorrectionPickHost />
      {/* Android only: elsewhere there is no hardware back button and the plugin has nothing to send.
          The DEV route mounts it anyway, so the exit prompt's copy is reachable without a phone. */}
      {(Capacitor.isNativePlatform() || (import.meta.env.DEV && devRoute?.modal === 'exitApp')) && (
        <AndroidBackHandler
          viewHistory={viewHistory}
          onGoBack={handleBackOneView}
          // Leaving the game costs the turn in hand, so back asks the same thing the in-game Exit does.
          confirmGoBack={currentView === 'gameViewer' ? EXIT_TO_MENU_PROMPT : undefined}
        />
      )}
      {import.meta.env.DEV && devRoute?.probe === 'viewport' && <ViewportReadout />}
      {import.meta.env.DEV && <UiLanguageDevRoute route={devRoute} />}
      {DevPaneRoutes && devRoute?.modal && <Suspense fallback={null}><DevPaneRoutes /></Suspense>}
      {/* One help window for every view, so it stays open with its state across a view swap. The welcome
          animation covers the screen and takes no input, so help stands down while it plays. */}
      {/* The help window also shows endpoint and prompt fields from Settings. It sits beside every screen, so a failed load hides it. */}
      <LazyNamespaceGate namespaces={HELP_NAMESPACES} hideOnFailure>
        <Formaquestion suspended={currentView === 'mainMenu' && introPace !== null} />
      </LazyNamespaceGate>
      {/* Each view reports itself as the open screen. Its tabs and dialogs report from inside it. */}
      {/* Outside the menu's Activity, so entry runs while its Character Customization screen hides the menu. */}
      {currentView === 'mainMenu' && <WorldEntryFlow />}
      {currentView === 'mainMenu' && (
        <MenuScreens
          menu={(
            <SurfaceLayer id="mainMenu" screen>
              <MainMenu
                onLoadSaveGame={handleLoadSaveGame}
                onReplayIntro={() => setIntroPace('snap')}
              />
            </SurfaceLayer>
          )}
        />
      )}
      {currentView === 'mainMenu' && introPace && (
        <SurfaceLayer id="intro">
          <IntroSequence pace={introPace} ready={libraryReady} onComplete={handleIntroDone} />
        </SurfaceLayer>
      )}
      {currentView === 'gameViewer' && (
        <SurfaceLayer id="gameViewer" screen>
          <GameplayProvider>
            <LazyNamespaceGate namespaces={['play']}>
              <GameViewer
                initialTraits={selectedTraits}
                initialOwnedTraits={initialOwnedTraits}
                initialOptionValues={initialOptionValues}
                initialCharacterData={initialCharacterData}
                initialLocationId={initialLocationId}
                initialDictionaries={initialDictionaries}
                initialCharacters={initialCharacters}
                initialPersona={initialPersona}
                initialSaveId={initialSaveId}
                onExitToMenu={handleExitToMenu}
              />
            </LazyNamespaceGate>
          </GameplayProvider>
        </SurfaceLayer>
      )}
      </DialogHost>
      </CommunityEntryProvider>
      </ScreensProvider>
      </WorldEntryProvider>
    </AppOwners>
  );
}

function App() {
  const devRoute = useDevRoute();
  const showDesignSystem = import.meta.env.DEV && devRoute?.modal === 'designSystem';
  const showModifierDisplay = import.meta.env.DEV && devRoute?.modal === 'modifierDisplay';

  // The reference stays outside app providers so it cannot start storage, account, or endpoint work.
  const DevPage = showModifierDisplay ? ModifierDisplayPrototype : showDesignSystem ? DesignSystemShowcase : null;
  if (DevPage) {
    return (
      <ThemeProvider defaultTheme="system" storageKey="vite-ui-theme">
        <TooltipProvider>
          {/* eslint-disable-next-line i18next/no-literal-string -- the fallback of a dev-only page */}
          <Suspense fallback={<main className="min-h-screen bg-background p-8 text-foreground">Loading…</main>}>
            <DevPage />
          </Suspense>
        </TooltipProvider>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider defaultTheme="system" storageKey="vite-ui-theme">
      {/* Above every provider but the theme, so a crash anywhere below shows the recovery screen. */}
      <RootErrorBoundary>
      {/* Above everything that opens a dialog: screens, dialogs and tabs report what is open to the
          surface registry. */}
      <SurfaceReporterContext.Provider value={surfaceRegistry}>
      {/* One tooltip provider for the app: it owns the popup every tip shares, and the open delay and
          instant-open window, so no screen can time its own differently. */}
      <TooltipProvider>
        <SettingsProvider>
          <GameDataProvider>
            {/* Above the view switch: a playthrough's placeholder rolls are drawn in the enter-world flow
                and read again by the game view. */}
            <PlaceholderSessionProvider>
              {/* One profile dialog for the whole app: names are clicked from inside other dialogs, and a
                  nested one would inherit their scroll lock and their width. */}
              <UserProfileProvider>
                {/* The age attestation that stands in front of every community surface. Above the view
                    switch because it also answers at boot, before anything is opened. */}
                <AgeGateProvider>
                  {/* Inside the age gate: both raise a blocking dialog, and the attestation is the one
                      that decides whether the community server is talked to at all. */}
                  {/* Outside the privacy prompt, which raises the deletion flow from its third button —
                      and so needs the flow mounted above it. */}
                  <AccountDeletionProvider>
                    <PrivacyPolicyProvider>
                      {/* Beside the privacy prompt, and before the views: a route can refuse a request
                          made from either screen, and sibling effects run in order — so the header this
                          installs is on `fetch` before any screen's mount effect asks for anything. */}
                      <UpdateRequiredGate />
                      {/* After the gate above, so the client header is on `fetch` before its first send. */}
                      <DailyInstallSender />
                      <HostedAiStateSync />
                      {COMMUNITY_ENABLED && <UsernameRenameGate />}
                      {/* One sign-in for every view, inside the age gate and the privacy prompt it
                          answers to. A view swap never remounts it. */}
                      {COMMUNITY_ENABLED && <SignInHost />}
                      {HOSTED_AI_AVAILABLE && <RoadSceneHost />}
                      {/* The one toast container and its dialog hosts, for every view. Before the views, so it
                          is listening when their mount effects toast. */}
                      <ThemedToastContainer />
                      {/* Above the view switch: the libraries load and seed once per launch, whatever view shows. */}
                      <LibraryStoreProvider>
                        <AppViews />
                      </LibraryStoreProvider>
                    </PrivacyPolicyProvider>
                  </AccountDeletionProvider>
                </AgeGateProvider>
              </UserProfileProvider>
            </PlaceholderSessionProvider>
          </GameDataProvider>
        </SettingsProvider>
      </TooltipProvider>
      </SurfaceReporterContext.Provider>
      </RootErrorBoundary>
    </ThemeProvider>
  );
}

export default App;
