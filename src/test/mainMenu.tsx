// Storage is real (in-memory): MainMenu's libraries, the world context and the caches all open
// IndexedDB on mount. Must be imported before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import type { ReactNode } from 'react';
import { render } from '@testing-library/react';
import { SurfaceLayer, SurfaceReporterContext, type SurfaceReporter } from '@/components/ui/surface';
import { ThemeProvider } from '@/components/theme-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { UserProfileProvider } from '@/contexts/UserProfileContext';
import { AgeGateProvider } from '@/contexts/AgeGateContext';
import { PrivacyPolicyProvider } from '@/contexts/PrivacyPolicyContext';
import { AccountDeletionProvider } from '@/contexts/AccountDeletionContext';
import { LibraryStoreProvider } from '@/contexts/LibraryStoreContext';
import { SignInHost } from '@/components/SignInHost';
import { AppOwners } from '@/contexts/AppOwners';
import { DialogHost } from '@/contexts/DialogHostContext';
import { COMMUNITY_ENABLED } from '@/lib/featureFlags';
import MainMenu from '@/views/MainMenu';
import type { StartGame } from '@/views/EnterWorldFlow';
import { WorldEntryFlow, WorldEntryProvider } from '@/contexts/WorldEntryContext';
import { CommunityEntryProvider } from '@/contexts/CommunityEntryContext';
import { ScreensProvider } from '@/contexts/ScreensContext';
import { MenuScreens } from '@/views/MenuScreens';

/** The menu's props, plus the entry's start and the intro facts App hands the dialog host. */
type MenuHarnessProps = Partial<React.ComponentProps<typeof MainMenu> & {
  onStartGame: StartGame;
  introActive: boolean;
  introSeenAtLaunch: boolean;
}>;

const menuPropsOnly = ({ onStartGame: _start, introActive: _intro, introSeenAtLaunch: _seen, ...rest }: MenuHarnessProps) => rest;

/**
 * Render the real main menu under the real app providers — the same stack `App.tsx` puts up, in the same
 * order, so a surface reached from here behaves as it does in the app.
 *
 * `registry` receives what the menu reports as open; `children` mount inside the providers, beside the menu.
 *
 * Nothing here is stubbed. Anything a case needs to hold still (the events poll, the toast container) is
 * `vi.mock`ed by the calling test file, because mocks hoist per file and cannot live in a helper.
 */
export function renderMainMenu(
  props: MenuHarnessProps = {},
  { registry = null, children }: { registry?: SurfaceReporter | null; children?: ReactNode } = {},
) {
  const tree = (menuProps: typeof props) => (
    <ThemeProvider>
      <TooltipProvider>
        <SettingsProvider>
          <GameDataProvider>
            <PlaceholderSessionProvider>
              <UserProfileProvider>
                <AgeGateProvider>
                  <AccountDeletionProvider>
                  <PrivacyPolicyProvider>
                  {COMMUNITY_ENABLED && <SignInHost />}
                  <AppOwners>
                  {children}
                  <LibraryStoreProvider>
                  <WorldEntryProvider onStartGame={menuProps.onStartGame ?? (() => {})}>
                  <ScreensProvider>
                  <CommunityEntryProvider held={false}>
                  <SurfaceReporterContext.Provider value={registry}>
                  <DialogHost view="mainMenu" introActive={menuProps.introActive ?? false} introSeenAtLaunch={menuProps.introSeenAtLaunch ?? true}>
                    <MenuScreens
                      menu={(
                        <SurfaceLayer id="mainMenu" screen>
                          <WorldEntryFlow />
                          <MainMenu
                            onLoadSaveGame={() => {}}
                            onReplayIntro={() => {}}
                            {...menuPropsOnly(menuProps)}
                          />
                        </SurfaceLayer>
                      )}
                    />
                  </DialogHost>
                  </SurfaceReporterContext.Provider>
                  </CommunityEntryProvider>
                  </ScreensProvider>
                  </WorldEntryProvider>
                  </LibraryStoreProvider>
                  </AppOwners>
                  </PrivacyPolicyProvider>
                  </AccountDeletionProvider>
                </AgeGateProvider>
              </UserProfileProvider>
            </PlaceholderSessionProvider>
          </GameDataProvider>
        </SettingsProvider>
      </TooltipProvider>
    </ThemeProvider>
  );
  const view = render(tree(props));
  /** Re-render the same menu with new props, as App does when the intro ends. */
  const rerenderMenu = (next: typeof props) => view.rerender(tree({ ...props, ...next }));
  return { ...view, rerenderMenu };
}
