import { useCallback, useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScreenShell } from '@/components/ScreenShell';
import { useScreenLeaveRef, useScreens, useScreensState } from '@/contexts/ScreensContext';
import { useStableCallback } from '@/lib/useStableCallback';

/**
 * Character Customization as a screen over the main menu. It opens while `showing` and stays mounted through
 * its close zoom. Escape runs `onBack`; leaving it for another screen runs `onLeave`.
 */
export function CharacterCustomizationScreen({ showing, onBack, onLeave, children }: {
  showing: boolean;
  onBack: () => void;
  onLeave: () => void;
  children: ReactNode;
}) {
  const { phases } = useScreensState();
  const { openScreen, closeScreen, zoomEnded } = useScreens();
  const leaveRef = useScreenLeaveRef('characterCustomization');
  const leave = useStableCallback(onLeave);
  const back = useStableCallback(onBack);

  useEffect(() => {
    if (showing) openScreen('characterCustomization');
    else closeScreen('characterCustomization');
  }, [showing, openScreen, closeScreen]);

  useEffect(() => {
    leaveRef.current = (then) => { leave(); then(); };
    return () => { leaveRef.current = null; };
  }, [leaveRef, leave]);

  const { t } = useTranslation('game');
  const onZoomEnd = useCallback(() => zoomEnded('characterCustomization'), [zoomEnded]);
  const phase = phases.characterCustomization;
  if (!phase) return null;
  return (
    <ScreenShell id="avatar" label={t(($) => $.game.avatarCustomization.title)} phase={phase} onZoomEnd={onZoomEnd} onBack={back}>
      {children}
    </ScreenShell>
  );
}
