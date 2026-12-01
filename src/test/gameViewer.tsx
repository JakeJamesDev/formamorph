// Storage is real (in-memory): the providers and the game view open IndexedDB on mount. Must be imported
// before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { useEffect, useState, type ReactNode } from 'react';
import { act, render } from '@testing-library/react';
import { onTestFinished, vi } from 'vitest';
import { stubReachableEndpoint } from '@/test/endpointProbe';
import { ThemeProvider } from '@/components/theme-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SurfaceLayer, SurfaceReporterContext, type SurfaceReporter } from '@/components/ui/surface';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { GameDataProvider, useGameDataActions } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { UserProfileProvider } from '@/contexts/UserProfileContext';
import { AgeGateProvider } from '@/contexts/AgeGateContext';
import { PrivacyPolicyProvider } from '@/contexts/PrivacyPolicyContext';
import { AccountDeletionProvider } from '@/contexts/AccountDeletionContext';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { DialogHost } from '@/contexts/DialogHostContext';
import { LibraryStoreProvider } from '@/contexts/LibraryStoreContext';
import { AppOwners } from '@/contexts/AppOwners';
import { WorldEntryProvider } from '@/contexts/WorldEntryContext';
import { CommunityEntryProvider } from '@/contexts/CommunityEntryContext';
import { ScreensProvider } from '@/contexts/ScreensContext';
import GameViewer from '@/views/GameViewer';
import type { PersonaPick } from '@/lib/persona';
import type { Dictionary, Entity, PlayerStat, World } from '@/types';

/** A one-location world, for tests that play a turn. `entities` and `stats` fill what the test reads. */
export function harborWorld({ stats = [], entities = [] }: { stats?: PlayerStat[]; entities?: Entity[] } = {}): World {
  return {
    id: 'w1',
    worldOverview: {
      name: 'Sedge Landing', description: '', author: '', thumbnail: null, bgm: null,
      systemPrompt: '', tags: [],
    },
    stats, locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }], entities, traits: [], statUpdates: [],
  } as unknown as World;
}

/** Loads the world into GameData first, the way the main menu does before it enters the game. */
// eslint-disable-next-line react-refresh/only-export-components -- test-only module; nothing is hot-reloaded
function WithWorld({ world, children }: { world: World; children: ReactNode }) {
  const { loadWorldData } = useGameDataActions();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    loadWorldData(world);
    setReady(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, as an entry does
  return ready ? children : null;
}

/** Holds the game view, so a test can unmount it while the providers around it stay. */
// eslint-disable-next-line react-refresh/only-export-components -- test-only module; nothing is hot-reloaded
function ViewGate({ gate, children }: { gate: { hide: () => void }; children: ReactNode }) {
  const [shown, setShown] = useState(true);
  gate.hide = () => setShown(false);
  return shown ? children : null;
}

/**
 * Render the real game view under the real app providers, in `App.tsx`'s order, on a loaded world.
 * The calling file mocks what jsdom cannot run: `@/views/VRMViewer` and the toast module.
 * The AI probe gets a reachable answer, so no test reaches a real server.
 */
export function renderGameViewer(
  world: World,
  { onExitToMenu = () => {}, registry = null, children, inGameplay, initialSaveId, initialTraits, initialPersona, initialOwnedTraits, initialDictionaries }: {
    onExitToMenu?: () => void;
    /** A save record's id to enter on, as the main menu's Load does. */
    initialSaveId?: string;
    /** The trait ids the player picked at setup. */
    initialTraits?: string[];
    /** The persona the player picked at setup. */
    initialPersona?: PersonaPick;
    /** Each entity's owned trait picks at setup, by entity id. */
    initialOwnedTraits?: Record<string, string[]>;
    /** The books the player left on at setup, as Enter World's selection hands them over. */
    initialDictionaries?: Dictionary[];
    registry?: SurfaceReporter | null;
    children?: ReactNode;
    /** Rendered beside the game view, inside its Gameplay provider, so a probe can read play state. It stays
     *  mounted after `unmountView`. */
    inGameplay?: ReactNode;
  } = {},
) {
  stubReachableEndpoint();
  onTestFinished(() => { vi.unstubAllGlobals(); });
  const gate = { hide: () => {} };
  const rendered = render(
    <ThemeProvider>
      <TooltipProvider>
        <SettingsProvider>
          <GameDataProvider>
            <PlaceholderSessionProvider>
              <UserProfileProvider>
                <AgeGateProvider>
                  <AccountDeletionProvider>
                    <PrivacyPolicyProvider>
                      {children}
                      <WithWorld world={world}>
                        <SurfaceReporterContext.Provider value={registry}>
                        <LibraryStoreProvider>
                        <AppOwners announcementHeld>
                        <WorldEntryProvider onStartGame={() => {}} gameShowing>
                        <ScreensProvider>
                        <CommunityEntryProvider held>
                        <DialogHost view="gameViewer">
                          <SurfaceLayer id="gameViewer" screen>
                            <GameplayProvider>
                              <ViewGate gate={gate}>
                                <GameViewer initialCharacterData={null} onExitToMenu={onExitToMenu} initialSaveId={initialSaveId} initialTraits={initialTraits} initialPersona={initialPersona} initialOwnedTraits={initialOwnedTraits} initialDictionaries={initialDictionaries} />
                              </ViewGate>
                              {inGameplay}
                            </GameplayProvider>
                          </SurfaceLayer>
                        </DialogHost>
                        </CommunityEntryProvider>
                        </ScreensProvider>
                        </WorldEntryProvider>
                        </AppOwners>
                        </LibraryStoreProvider>
                        </SurfaceReporterContext.Provider>
                      </WithWorld>
                    </PrivacyPolicyProvider>
                  </AccountDeletionProvider>
                </AgeGateProvider>
              </UserProfileProvider>
            </PlaceholderSessionProvider>
          </GameDataProvider>
        </SettingsProvider>
      </TooltipProvider>
    </ThemeProvider>,
  );
  return { ...rendered, unmountView: () => act(() => gate.hide()) };
}
