import { useLayoutEffect, useMemo, useRef } from 'react';
import { sceneScale } from './featureTree';
import { presentSeats, type PresentSeat } from './presentSeats';
import { sceneDepth } from './snowDepth';

/** Each box's fill, mixed from the primary color so the three never read as one block. */
const FILLS = [
  'hsl(var(--primary))',
  'color-mix(in oklab, hsl(var(--primary)) 55%, hsl(var(--background)))',
  'color-mix(in oklab, hsl(var(--primary)) 60%, var(--season-warm))',
];
const RIBBON = 'var(--season-warm)';

/** One box drawn with its foot on y = 0, so a translate seats it. */
function Box({ box, fill, scale }: { box: PresentSeat; fill: string; scale: number }) {
  const { left, right, height } = box;
  const width = right - left;
  const cx = (left + right) / 2;
  const lid = 7 * scale;
  const overhang = 2 * scale;
  const ribbon = 5 * scale;
  const loop = 9 * scale;
  const top = -height;
  return (
    <>
      <rect x={left} y={top} width={width} height={height} rx={1.5 * scale} fill={fill} />
      <rect x={left} y={top + lid} width={width} height={1.5 * scale} fill="var(--season-shade)" opacity={0.5} />
      <rect x={left - overhang} y={top - overhang} width={width + 2 * overhang} height={lid + overhang} rx={1.5 * scale} fill={fill} />
      <rect x={left} y={top + (height + lid) / 2 - ribbon / 2} width={width} height={ribbon} fill={RIBBON} />
      <rect x={cx - ribbon / 2} y={top - overhang} width={ribbon} height={height + overhang} fill={RIBBON} />
      <path
        d={`M${cx},${top - overhang}c${-loop},${-loop * 1.2} ${-loop * 1.6},${-loop * 0.2} 0,0c${loop * 1.6},${-loop * 0.2} ${loop},${-loop * 1.2} 0,0Z`}
        fill="none"
        stroke={RIBBON}
        strokeWidth={2 * scale}
        strokeLinejoin="round"
      />
    </>
  );
}

/**
 * Three presents at the foot of the feature tree, in the back layer under the drifts so the snow covers
 * each foot. With motion they rise with the drift while the snow settles.
 */
export function Presents({ width, height, depth, motion }: { width: number; height: number; depth: number; motion: boolean }) {
  const view = useMemo(() => ({ width, height }), [width, height]);
  const scale = sceneScale(view);
  const boxes = useMemo(() => presentSeats(view, depth), [view, depth]);
  const boxRefs = useRef<(SVGGElement | null)[]>([]);

  // Before paint, so a settling box never shows a frame at the full depth.
  useLayoutEffect(() => {
    let raf = 0;
    /** Moves each box to its seat at the snow on the ground now; true once the snow is settled. */
    const seat = () => {
      const amount = sceneDepth(depth, motion);
      presentSeats(view, amount).forEach(({ base }, i) => boxRefs.current[i]?.setAttribute('transform', `translate(0 ${base})`));
      return amount >= depth;
    };
    const frame = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (!seat() && document.visibilityState === 'visible') raf = requestAnimationFrame(frame);
    };
    frame();
    document.addEventListener('visibilitychange', frame);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', frame);
    };
  }, [view, depth, motion]);

  return (
    <svg data-season-presents="" className="absolute left-0 top-0" width={width} height={height}>
      {boxes.map((box, i) => (
        <g key={i} ref={(el) => { boxRefs.current[i] = el; }} data-season-present="">
          <Box box={box} fill={FILLS[i % FILLS.length]} scale={scale} />
        </g>
      ))}
    </svg>
  );
}
