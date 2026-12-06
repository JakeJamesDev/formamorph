import { useEffect, useMemo, useState } from 'react';
import type { ActiveSeason } from '@/lib/seasonSchedule';
import type { SceneLayers } from './sceneLayers';
import { firPath, firRow } from './firs';
import { sceneScale } from './sceneScale';
import { FeatureTree, Garland } from './Lights';
import { Presents } from './Presents';
import { Drifts, Snowfall } from './Snow';

export type ChristmasProps = Omit<Extract<ActiveSeason, { season: 'christmas' }>, 'season'> & { motion: boolean };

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
  const scale = sceneScale({ width, height });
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

function DecoratedTree({ motion }: { motion: boolean }) {
  const { width, height } = useWindowSize();
  return <FeatureTree width={width} height={height} motion={motion} />;
}

function PresentsInSnow({ depth, motion }: { depth: number; motion: boolean }) {
  const { width, height } = useWindowSize();
  return <Presents width={width} height={height} depth={depth} motion={motion} />;
}

function TopGarland({ motion }: { motion: boolean }) {
  return <Garland width={useWindowSize().width} motion={motion} />;
}

/** The Christmas scene's two layers. */
export function christmasScene({ depth, presents, motion }: ChristmasProps): SceneLayers {
  return {
    back: (
      <>
        <Treeline />
        <DecoratedTree motion={motion} />
        {presents && <PresentsInSnow depth={depth} motion={motion} />}
        <Drifts depth={depth} motion={motion} />
      </>
    ),
    front: <><Snowfall motion={motion} /><TopGarland motion={motion} /></>,
    capDepth: depth,
  };
}
