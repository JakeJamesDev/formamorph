import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { SEASON_CAP_ATTR, capThickness, sceneDepth } from './snowDepth';
import { seeded, seedOf } from './seeded';

/** Spread on a surface that wears a cap now. */
export const SEASON_CAP_MARKER = { [SEASON_CAP_ATTR]: '' } as const;

/** Pixels between the bumps of a cap. */
const CAP_BUMP = 44;
/** How often a settling cap grows. */
const SETTLE_TICK_MS = 500;

const CapsOn = createContext(false);
/** The snow depth on the ground now, settling with motion; 0 outside a season. */
export const CapDepth = createContext(0);

/** True while the season dresses surfaces with caps. */
export function useSeasonCaps(): boolean {
  return useContext(CapsOn);
}

/** Gives the caps below it the day's depth, settling with motion. `depth` null means no caps. */
export function SeasonCapsProvider({ depth, motion, children }: { depth: number | null; motion: boolean; children: ReactNode }) {
  const [settled, setSettled] = useState(() => (depth === null ? 0 : sceneDepth(depth, motion)));
  useEffect(() => {
    if (depth === null) return;
    const tick = () => {
      const now = sceneDepth(depth, motion);
      setSettled(now);
      return now >= depth;
    };
    if (tick()) return;
    const timer = setInterval(() => { if (tick()) clearInterval(timer); }, SETTLE_TICK_MS);
    return () => clearInterval(timer);
  }, [depth, motion]);
  return (
    <CapsOn.Provider value={depth !== null}>
      <CapDepth.Provider value={settled}>{children}</CapDepth.Provider>
    </CapsOn.Provider>
  );
}

/** An uneven cap `width` px wide whose surface edge sits at y = `thickness`, bumps fixed by `seed`. */
function capPath(width: number, thickness: number, seed: number): string {
  const x0 = 5;
  const x1 = width - 5;
  const base = thickness + 2;
  const bumps = Math.max(3, Math.round((x1 - x0) / CAP_BUMP));
  const random = seeded(seed * 97 + 3);
  const points: [number, number][] = [[x0, base]];
  for (let i = 1; i < bumps; i++) points.push([x0 + ((x1 - x0) * i) / bumps, thickness * (0.55 - 0.55 * random())]);
  points.push([x1, base]);
  /* eslint-disable i18next/no-literal-string -- SVG path commands */
  let d = `M${x0} ${base}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    d += `Q${x} ${y} ${(x + nx) / 2} ${(y + ny) / 2}`;
  }
  return `${d}L${x1} ${base}Q${(x0 + x1) / 2} ${base + 1.5} ${x0} ${base}Z`;
  /* eslint-enable i18next/no-literal-string */
}

/**
 * The snow cap on its surface's top edge. A child of the surface, so the browser moves it with the
 * surface; the surface must be positioned. `seedKey` names the surface, so its bumps stay its own.
 */
export function SeasonCap({ seedKey }: { seedKey: string }) {
  const thickness = capThickness(useContext(CapDepth));
  const ref = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    setWidth(Math.round(svg.getBoundingClientRect().width));
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);
  const height = thickness + 4;
  return (
    <svg
      ref={ref}
      data-season-cap-snow=""
      aria-hidden
      viewBox={`0 0 ${Math.max(width, 1)} ${height}`}
      preserveAspectRatio="none"
      style={{
        position: 'absolute', left: 0, top: -thickness, width: '100%', height,
        overflow: 'visible', pointerEvents: 'none', filter: 'drop-shadow(0 1px 1.5px rgba(0, 0, 0, 0.3))',
      }}
    >
      {width > 10 && <path d={capPath(width, thickness, seedOf(seedKey))} fill="var(--season-snow)" />}
    </svg>
  );
}
