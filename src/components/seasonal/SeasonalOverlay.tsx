import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { useScreensState } from '@/contexts/ScreensContext';
import { useSettings } from '@/contexts/SettingsContext';
import { useDevRoute } from '@/lib/devRouter';
import { countdown, stillCountdown, type Countdown } from '@/lib/newYearCountdown';
import { memoryShowRecord, storedShowRecord } from '@/lib/newYearShowRecord';
import { parseLocalDate, seasonFor, type ActiveSeason } from '@/lib/seasonSchedule';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';
import { christmasScene } from './ChristmasScene';
import type { ShowRun } from './MidnightShow';
import { newYearScene } from './NewYearScene';
import type { SceneLayers } from './sceneLayers';
import { SeasonCapsProvider } from './SeasonCap';
import { useSceneClock } from './useSceneClock';

// Inline, so no stylesheet can give a layer a click or a place in the menu's layout.
const LAYER: CSSProperties = { position: 'fixed', inset: 0, overflow: 'hidden', pointerEvents: 'none' };
// Over the menu's top bar (z-10), under screens and dialogs (z-50).
const FRONT: CSSProperties = { ...LAYER, zIndex: 30 };

function sceneFor(active: ActiveSeason, motion: boolean, newYear: Countdown | null, show: ShowRun | null): SceneLayers | null {
  switch (active.season) {
    case 'christmas': return christmasScene({ depth: active.depth, presents: active.presents, motion });
    case 'newYear': return newYear && newYearScene({ countdown: newYear, motion, show });
  }
}

/**
 * The main menu's seasonal scene, wrapped around the menu: the back layer paints under the menu's
 * controls, the front layer over them, and the menu's capped surfaces read the cap depth. Paints nothing
 * outside a season and while a screen covers the menu.
 */
export function SeasonalOverlay({ children }: { children: ReactNode }) {
  const devRoute = useDevRoute();
  const devDate = devRoute?.date;
  const forced = useMemo(() => (import.meta.env.DEV && devDate ? parseLocalDate(devDate) : null), [devDate]);
  const devShowAt = import.meta.env.DEV && devRoute?.showAt !== undefined ? Number(devRoute.showAt) : NaN;
  const freezeAt = Number.isFinite(devShowAt) ? devShowAt : null;
  // A forced dev date keeps its record in memory, so each load replays the show and the device's record stays.
  const record = useMemo(() => (forced ? memoryShowRecord() : storedShowRecord), [forced]);
  const [played, setPlayed] = useState(() => ({ record, year: record.read() }));
  if (played.record !== record) setPlayed({ record, year: record.read() });

  const motion = !usePrefersReducedMotion();
  const { phase } = useScreensState();
  const { seasonalScenes } = useSettings();
  const shown = seasonalScenes && phase !== 'open';
  // A show cut short by a covered menu or reduced motion ends; the record keeps it from playing again.
  const [showStart, setShowStart] = useState<number | null>(null);
  if ((!shown || !motion) && showStart !== null) setShowStart(null);
  const endShow = useCallback(() => setShowStart(null), []);

  const date = useSceneClock({ forced, running: shown, motion });
  const active = seasonFor(date);
  const newYear = active?.season === 'newYear' ? (motion ? countdown(date, played.year) : stillCountdown(date)) : null;
  const due = shown && motion && newYear?.show === true && showStart === null;
  const year = date.getFullYear();

  // The record is written as the show starts, and only while the document shows, so a hidden tab does not use it up.
  useEffect(() => {
    if (!due) return;
    const start = () => {
      if (document.visibilityState !== 'visible') return;
      // Read again: another tab or window may have played it since this one read the record.
      if (record.read() === year) {
        setPlayed({ record, year });
        return;
      }
      record.write(year);
      setPlayed({ record, year });
      setShowStart(performance.now());
    };
    start();
    document.addEventListener('visibilitychange', start);
    return () => document.removeEventListener('visibilitychange', start);
  }, [due, record, year]);

  const show: ShowRun | null = freezeAt !== null
    ? { start: 0, onEnd: endShow, freezeAt }
    : showStart !== null ? { start: showStart, onEnd: endShow } : null;
  const scene = shown && active ? sceneFor(active, motion, newYear, show) : null;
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
