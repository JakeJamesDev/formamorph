import { Activity, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScreenShell } from '@/components/ScreenShell';
import { SeasonalOverlay } from '@/components/seasonal/SeasonalOverlay';
import { currentHelpSettings, useHelpSettings } from '@/components/formaquestion/useHelpSettings';
import { useCommunityEntry } from '@/contexts/CommunityEntryContext';
import { useScreens, useScreensState, useWorldEditorScreenWiring } from '@/contexts/ScreensContext';
import { useSettings } from '@/contexts/SettingsContext';
import { asBrowseTab } from '@/lib/browseTabs';
import { useDevRoute } from '@/lib/devRouter';
import { COMMUNITY_ENABLED } from '@/lib/featureFlags';
import { mascotLibraryTarget } from '@/lib/mascotDownload';
import { promptLibraryTarget } from '@/lib/promptDownload';
import { requestSignIn } from '@/lib/signInStore';
import CommunityBrowserHost from './CommunityBrowserHost';
import WorldEditor from './WorldEditor';

/** The World Editor as a screen over the main menu. */
function WorldEditorScreen() {
  const { editor, phases } = useScreensState();
  const { zoomEnded, leaveScreen } = useScreens();
  const { leaveRef, nav, close, play } = useWorldEditorScreenWiring();
  const { t } = useTranslation('game');
  const onZoomEnd = useCallback(() => zoomEnded('worldEditor'), [zoomEnded]);
  const onBack = useCallback(() => leaveScreen(() => {}), [leaveScreen]);
  const phase = phases.worldEditor;
  if (!editor || !phase) return null;
  return (
    <ScreenShell id="worldEditor" label={t(($) => $.game.menuScreens.worldEditor)} phase={phase} onZoomEnd={onZoomEnd} onBack={onBack}>
      <WorldEditor
        key={editor.run}
        embedded
        backButton
        newWorld={editor.newWorld}
        startTour={editor.tour}
        onPlay={play}
        onClose={close}
        initialTab={nav.tab('worldEditor')}
        initialOverviewTab={nav.tab('worldEditorOverview')}
        initialBenchTab={nav.tab('worldEditorBench')}
        initialTarget={nav.target}
        requestKey={nav.key}
        leaveRef={leaveRef}
      />
    </ScreenShell>
  );
}

/**
 * Community Creations as a screen over the main menu. Mounted while closed, so its catalog, tab and
 * filters carry over to the next visit, as they did when the menu held it.
 */
function CommunityScreen() {
  const { phases } = useScreensState();
  const { zoomEnded, leaveScreen } = useScreens();
  const community = useCommunityEntry();
  const devRoute = useDevRoute();
  const { userPromptPresets, storeDownloadedPreset, activePresetId, selectPreset } = useSettings();
  const promptTarget = useMemo(
    () => promptLibraryTarget({ presets: userPromptPresets, store: storeDownloadedPreset }),
    [userPromptPresets, storeDownloadedPreset],
  );
  // The Mascot presets live in the Formaquestion settings, which every user of the hook shares.
  const [helpSettings, changeHelpSettings] = useHelpSettings();
  const mascotTarget = useMemo(
    () => mascotLibraryTarget(helpSettings.mascotPresets.mascots, {
      read: () => currentHelpSettings().mascotPresets,
      write: (mascotPresets) => changeHelpSettings({ mascotPresets }),
    }),
    [helpSettings.mascotPresets.mascots, changeHelpSettings],
  );
  const onZoomEnd = useCallback(() => zoomEnded('community'), [zoomEnded]);
  const onBack = useCallback(() => leaveScreen(() => {}), [leaveScreen]);
  const phase = phases.community;
  const { close } = community;
  const onOpenChange = useCallback((next: boolean) => { if (!next && phase !== 'closing') close(); }, [close, phase]);
  const devPage = devRoute?.modal === 'community' && devRoute.mode === 'page';
  // DEV: the page presentation has no zoom, so it ends at once.
  useEffect(() => {
    if (devPage && (phase === 'opening' || phase === 'closing')) onZoomEnd();
  }, [devPage, phase, onZoomEnd]);
  return (
    <CommunityBrowserHost
      // Open through the close zoom, so the grid keeps its rows until the screen is gone.
      open={phase !== undefined}
      onOpenChange={onOpenChange}
      presentation={devPage ? 'page' : 'screen'}
      screen={phase ? { phase, onZoomEnd, onBack, openedFrom: community.openedFrom } : undefined}
      initialTab={community.tab ?? (devRoute?.modal === 'community' ? asBrowseTab(devRoute.tab) : undefined)}
      requestKey={String(community.requestKey)}
      openListing={community.pendingListing}
      onListingOpened={community.listingOpened}
      // Only on a press, and only where a guest's like is refused: a server with the feature
      // switched off, and the cap toast's own Sign in. Closing it leaves them on the listing.
      onGuestLike={() => requestSignIn()}
      promptLibrary={{ target: promptTarget, activeId: activePresetId, select: selectPreset }}
      mascotLibrary={{ target: mascotTarget }}
      openLikersOnMount={devRoute?.modal === 'likers'}
      openManageAddonsOnMount={devRoute?.modal === 'manageAddons'}
    />
  );
}

/**
 * Shows the menu's open dialogs as they were left. A hidden element's CSS animation restarts when it shows
 * again, so each open fade would play a second time.
 */
function HoldOpenLayers() {
  const shown = useRef(false);
  useLayoutEffect(() => {
    if (!shown.current) { shown.current = true; return; }
    for (const animation of document.getAnimations?.() ?? []) {
      const target = (animation.effect as KeyframeEffect | null)?.target;
      if (target?.getAttribute('data-state') === 'open' && 'animationName' in animation) animation.finish();
    }
  }, []);
  return null;
}

/**
 * The main menu and the screens that open over it. Under an open screen the menu is hidden: it keeps its
 * state and runs no effects. It shows while a screen zooms open or closed.
 */
export function MenuScreens({ menu }: { menu: ReactNode }) {
  const { phase } = useScreensState();
  return (
    <>
      {/* Around the menu: its back layer paints before the menu, under the menu's controls. */}
      <SeasonalOverlay>
        <Activity mode={phase === 'open' ? 'hidden' : 'visible'}><HoldOpenLayers />{menu}</Activity>
      </SeasonalOverlay>
      <WorldEditorScreen />
      {COMMUNITY_ENABLED && <CommunityScreen />}
    </>
  );
}
