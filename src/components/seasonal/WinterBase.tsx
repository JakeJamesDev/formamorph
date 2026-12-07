import { useMemo } from 'react';
import { firPath, firRow } from './firs';
import { sceneScale } from './sceneScale';
import { useWindowSize } from './useWindowSize';

// The treeline every winter scene shares; drifts and the snowfall live in Snow.tsx.

/** The tallest fir, in full-size pixels; `firRow` can stretch it by up to 1.15. */
const TALLEST = 380;

/** Two rows of fir shadows on the bottom edge, tallest at the sides, in front of a glow in the primary color. */
export function Treeline() {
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
