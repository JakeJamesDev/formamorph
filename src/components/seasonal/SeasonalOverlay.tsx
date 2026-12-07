import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useScreensState } from '@/contexts/ScreensContext';
import { useSettings } from '@/contexts/SettingsContext';
import { useDevRoute } from '@/lib/devRouter';
import { parseLocalDate, seasonFor, type ActiveSeason } from '@/lib/seasonSchedule';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';
import { christmasScene } from './ChristmasScene';
import { newYearScene } from './NewYearScene';
import type { SceneLayers } from './sceneLayers';
import { SeasonCapsProvider } from './SeasonCap';

// Inline, so no stylesheet can give a layer a click or a place in the menu's layout.
const LAYER: CSSProperties = { position: 'fixed', inset: 0, overflow: 'hidden', pointerEvents: 'none' };
// Over the menu's top bar (z-10), under screens and dialogs (z-50).
const FRONT: CSSProperties = { ...LAYER, zIndex: 30 };

/** Today, read again whenever the window comes back into view, so a menu left open past midnight catches up. */
function useToday(): Date {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') setToday(new Date()); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  return today;
}

function sceneFor(active: ActiveSeason, motion: boolean): SceneLayers {
  switch (active.season) {
    case 'christmas': return christmasScene({ depth: active.depth, presents: active.presents, motion });
    case 'newYear': return newYearScene({ year: active.year, eve: active.eve, motion });
  }
}

/**
 * The main menu's seasonal scene, wrapped around the menu: the back layer paints under the menu's
 * controls, the front layer over them, and the menu's capped surfaces read the cap depth. Paints nothing
 * outside a season and while a screen covers the menu.
 */
export function SeasonalOverlay({ children }: { children: ReactNode }) {
  const today = useToday();
  const devDate = useDevRoute()?.date;
  const date = (import.meta.env.DEV && devDate && parseLocalDate(devDate)) || today;
  const motion = !usePrefersReducedMotion();
  const { phase } = useScreensState();
  const { seasonalScenes } = useSettings();
  const active = seasonFor(date);
  const scene = seasonalScenes && active && phase !== 'open' ? sceneFor(active, motion) : null;
  return (
    <>
      {scene && active && (
        <>
          <div data-season-layer="back" data-season={active.season} aria-hidden style={LAYER}>{scene.back}</div>
          <div data-season-layer="front" data-season={active.season} aria-hidden style={FRONT}>{scene.front}</div>
        </>
      )}
      <SeasonCapsProvider depth={scene?.capDepth ?? null} motion={motion}>{children}</SeasonCapsProvider>
    </>
  );
}
