import { useMemo, type CSSProperties } from 'react';
import { firPath } from './firs';
import { bulbsAlong, featureStar, featureTree, garlandString, starPoints, woundString, type Point } from './featureTree';
import { sceneScale } from './sceneScale';

/** One twinkle cycle, in seconds. */
const TWINKLE = 2.8;
/** The step between neighbors' places in the cycle, in seconds, so no two neighbors pulse together. */
const TWINKLE_STAGGER = 0.37;
/** A halo's size against its bulb or star. */
export const HALO = 2.8;
const TREE_BULBS = { spacing: 19, radius: 2.6 };
const GARLAND = { spacing: 32, radius: 2.4, droop: 5, height: 24 };

/** The garland's place in the cycle starts here, away from the tree's. */
const GARLAND_PHASE = 1000;

/** The twinkle cycle while the midnight show plays, in seconds. */
const FAST_TWINKLE = 0.7;

/** A negative delay starts each light part-way through its cycle, so none waits at full brightness. `fast` while the show plays. */
export const twinkle = (motion: boolean, index: number, fast = false): CSSProperties | undefined => {
  const cycle = fast ? FAST_TWINKLE : TWINKLE;
  return motion
    ? {
      animationName: 'season-twinkle',
      animationDuration: `${cycle}s`,
      animationTimingFunction: 'ease-in-out',
      animationDelay: `-${((index * TWINKLE_STAGGER) % cycle).toFixed(2)}s`,
      animationIterationCount: 'infinite',
    }
    : undefined;
};

/** Bulbs every `spacing` along `line`, alternating primary and warm white, each with a soft halo behind it. */
function LightString({ line, spacing, radius, motion, phase }: {
  line: Point[]; spacing: number; radius: number; motion: boolean; phase: number;
}) {
  const bulbs = useMemo(() => bulbsAlong(line, spacing), [line, spacing]);
  return (
    <>
      <polyline
        points={line.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
        fill="none"
        stroke="var(--season-shade)"
        strokeWidth={1}
        opacity={0.85}
      />
      {bulbs.map(([x, y], i) => (
        <g
          key={i}
          data-season-bulb=""
          style={{ color: i % 2 ? 'var(--season-warm)' : 'hsl(var(--primary))', ...twinkle(motion, phase + i + 1) }}
        >
          <circle cx={x} cy={y + radius} r={radius * HALO} fill="currentColor" opacity={0.2} />
          <circle cx={x} cy={y + radius} r={radius} fill="currentColor" />
        </g>
      ))}
    </>
  );
}

/** The decorated fir in the bottom-left corner: darker than the treeline, a wound string of lights and a star. */
export function FeatureTree({ width, height, motion }: { width: number; height: number; motion: boolean }) {
  const scale = sceneScale({ width, height });
  const fir = useMemo(() => featureTree({ width, height }), [width, height]);
  const line = useMemo(() => woundString(fir), [fir]);
  const star = featureStar(fir, scale);
  return (
    <svg data-season-feature-tree="" className="absolute left-0 top-0" width={width} height={height}>
      <path d={firPath(fir)} fill="var(--season-shade)" style={{ opacity: 'calc(var(--season-shade-alpha) * 1.25)' }} />
      <LightString line={line} spacing={TREE_BULBS.spacing * scale} radius={TREE_BULBS.radius * scale} motion={motion} phase={0} />
      <g data-season-bulb="" data-season-star="" style={{ color: 'var(--season-warm)', ...twinkle(motion, 0) }}>
        <polygon points={starPoints(star.x, star.y, star.radius * 2)} fill="currentColor" opacity={0.2} />
        <polygon points={starPoints(star.x, star.y, star.radius)} fill="currentColor" />
      </g>
    </svg>
  );
}

/** A string of lights along the top edge with a shallow droop. */
export function Garland({ width, motion }: { width: number; motion: boolean }) {
  const line = useMemo(() => garlandString(width, GARLAND.droop), [width]);
  return (
    <svg data-season-garland="" className="absolute left-0 top-0" width={width} height={GARLAND.height}>
      <LightString line={line} spacing={GARLAND.spacing} radius={GARLAND.radius} motion={motion} phase={GARLAND_PHASE} />
    </svg>
  );
}
