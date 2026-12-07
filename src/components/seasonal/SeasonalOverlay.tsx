import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { useScreensState } from '@/contexts/ScreensContext';
import { useSettings } from '@/contexts/SettingsContext';
import { useDevRoute } from '@/lib/devRouter';
import { countdown, stillCountdown } from '@/lib/newYearCountdown';
import { parseLocalDate, seasonFor, type ActiveSeason } from '@/lib/seasonSchedule';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';
import { christmasScene } from './ChristmasScene';
import { newYearScene } from './NewYearScene';
import type { SceneLayers } from './sceneLayers';
import { SeasonCapsProvider } from './SeasonCap';
import { useSceneClock } from './useSceneClock';

// Inline, so no stylesheet can give a layer a click or a place in the menu's layout.
const LAYER: CSSProperties = { position: 'fixed', inset: 0, overflow: 'hidden', pointerEvents: 'none' };
// Over the menu's top bar (z-10), under screens and dialogs (z-50).
const FRONT: CSSProperties = { ...LAYER, zIndex: 30 };

function sceneFor(active: ActiveSeason, motion: boolean, now: Date): SceneLayers {
  switch (active.season) {
    case 'christmas': return christmasScene({ depth: active.depth, presents: active.presents, motion });
    case 'newYear': return newYearScene({ countdown: motion ? countdown(now, null) : stillCountdown(now), motion });
  }
}

/**
 * The main menu's seasonal scene, wrapped around the menu: the back layer paints under the menu's
 * controls, the front layer over them, and the menu's capped surfaces read the cap depth. Paints nothing
 * outside a season and while a screen covers the menu.
 */
export function SeasonalOverlay({ children }: { children: ReactNode }) {
  const devDate = useDevRoute()?.date;
  const forced = useMemo(() => (import.meta.env.DEV && devDate ? parseLocalDate(devDate) : null), [devDate]);
  const motion = !usePrefersReducedMotion();
  const { phase } = useScreensState();
  const { seasonalScenes } = useSettings();
  const shown = seasonalScenes && phase !== 'open';
  const date = useSceneClock({ forced, running: shown, motion });
  const active = seasonFor(date);
  const scene = shown && active ? sceneFor(active, motion, date) : null;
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
