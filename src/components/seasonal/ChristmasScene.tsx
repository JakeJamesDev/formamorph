import { useEffect, useMemo, useState } from 'react';
import type { ActiveSeason } from '@/lib/seasonSchedule';
import type { SceneLayers } from './sceneLayers';
import { firPath, firRow } from './firs';

export type ChristmasProps = Omit<Extract<ActiveSeason, { season: 'christmas' }>, 'season'> & { motion: boolean };

/** The window the treeline draws at full size; it shrinks with a shorter or narrower one. */
const FULL_SIZE_WINDOW = { height: 900, width: 1100 };
/** The tallest fir, in full-size pixels; `firRow` can stretch it by up to 1.15. */
const TALLEST = 380;

function useWindowSize() {
  const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  useEffect(() => {
    const onResize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return size;
}

/** Two rows of fir shadows on the bottom edge, tallest at the sides, in front of a glow in the primary color. */
function Treeline() {
  const { width, height } = useWindowSize();
  const scale = Math.min(1.2, height / FULL_SIZE_WINDOW.height, width / FULL_SIZE_WINDOW.width);
  const box = Math.ceil(TALLEST * 1.15 * scale);
  const [back, front] = useMemo(() => [
    firRow({ seed: 11, width, base: box, spacing: 85, low: 60 * scale, high: 290 * scale }),
    firRow({ seed: 5, width, base: box, spacing: 130, low: 30 * scale, high: TALLEST * scale }),
  ], [width, box, scale]);
  return (
    <>
      <div
        data-season-glow=""
        className="absolute inset-x-0 bottom-0 h-[45vh]"
        style={{ background: 'linear-gradient(to top, hsl(var(--primary) / var(--season-glow)), transparent)' }}
      />
      <svg data-season-treeline="" className="absolute bottom-0 left-0" width={width} height={box} viewBox={`0 0 ${width} ${box}`}>
        <path d={back.map(firPath).join('')} fill="var(--season-shade)" style={{ opacity: 'calc(var(--season-shade-alpha) * 0.5)' }} />
        <path d={front.map(firPath).join('')} fill="var(--season-shade)" style={{ opacity: 'var(--season-shade-alpha)' }} />
      </svg>
    </>
  );
}

/** The Christmas scene's two layers. The treeline does not read depth, presents or motion. */
export function christmasScene(_props: ChristmasProps): SceneLayers {
  return { back: <Treeline />, front: null };
}
