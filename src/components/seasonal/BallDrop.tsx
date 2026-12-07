import { useMemo } from 'react';
import { HALO, twinkle } from './Lights';
import { sceneScale } from './sceneScale';
import { signLayout } from './signLayout';
import { COUNTDOWN_TICK_MS } from '@/lib/newYearCountdown';
import { useWindowSize } from './useWindowSize';

/** The ball's radius, in full-size pixels. */
const RADIUS = 24;
/** The smallest radius, in CSS pixels, so the ball's lights still show on a narrow window. */
const MIN_RADIUS = 12;
/** The ball's top at rest, in CSS pixels below the safe area: just below the menu's top bar. */
export const REST_TOP = 80;
const LINE_WIDTH = 1.5;
/** Lights across the ball's diameter. */
const LIGHTS_ACROSS = 7;
/** A light's radius against the step between lights. */
const LIGHT_SIZE = 0.3;
const LIGHT_COLORS = ['var(--season-sign-gold)', 'var(--season-warm)', 'hsl(var(--primary))'];
/** The ball's places in the twinkle cycle start here, away from the sign's. */
const BALL_PHASE = 2000;

/** Light offsets from the ball's center, for a ball of `radius`: rows staggered by half a step, inside the rim. */
function ballLights(radius: number): { step: number; lights: [number, number][] } {
  const step = (2 * radius) / (LIGHTS_ACROSS - 0.6);
  const half = (LIGHTS_ACROSS - 1) / 2;
  const lights: [number, number][] = [];
  for (let row = -half; row <= half; row++) {
    for (let column = -half; column <= half; column++) {
      const dx = (column + (row % 2 ? 0.5 : 0)) * step;
      const dy = row * step * 0.9;
      if (Math.hypot(dx, dy) < radius - step * 0.4) lights.push([dx, dy]);
    }
  }
  return { step, lights };
}

/** Where the ball's center sits at `drop` 0 and 1, from the sign's place in `view`. */
export function ballPath(text: string, view: { width: number; height: number }) {
  const radius = Math.max(MIN_RADIUS, RADIUS * sceneScale(view));
  return { x: view.width / 2, radius, from: REST_TOP + radius, to: signLayout(text, view).board.y - radius };
}

/**
 * A dark ball covered in lights, hanging on a line from the window's top edge above the year sign. It comes
 * down as `drop` goes from 0 to 1, landing on the sign, and glows more once it lands. Its lights twinkle `fast` while the show plays.
 */
export function BallDrop({ text, drop, motion, fast = false }: { text: string; drop: number; motion: boolean; fast?: boolean }) {
  const view = useWindowSize();
  const { x, radius, from, to } = ballPath(text, view);
  const { step, lights } = useMemo(() => ballLights(radius), [radius]);
  const landed = drop >= 1;
  const y = from + (to - from) * drop;
  // Each tick moves the ball for the tick's length, so it comes down at an even speed.
  const move = { transition: motion ? `transform ${COUNTDOWN_TICK_MS}ms linear` : undefined };
  return (
    <svg
      data-season-ball={drop.toFixed(3)} className="absolute left-0 top-0 overflow-visible" width={view.width} height={view.height}
      // The rest point sits below the top safe area; the shift shrinks to nothing as the ball lands.
      style={{ transform: `translateY(calc(${1 - drop} * env(safe-area-inset-top, 0px)))`, ...move }}
    >
      {/* Starts a window's height above the top, so the safe-area shift never opens a gap at the top edge. */}
      <rect data-season-ball-line="" x={x - LINE_WIDTH / 2} y={-view.height} width={LINE_WIDTH} height={view.height + y} fill="var(--season-board)" />
      <g style={{ transform: `translate(${x}px, ${y}px)`, ...move }}>
        <circle r={radius * (landed ? 2.4 : 1.7)} fill="var(--season-warm)" opacity={landed ? 0.3 : 0.14} />
        <circle r={radius} fill="var(--season-board)" />
        {lights.map(([dx, dy], i) => (
          <g key={i} style={{ color: LIGHT_COLORS[i % LIGHT_COLORS.length], ...twinkle(motion, BALL_PHASE + i, fast) }}>
            <circle cx={dx} cy={dy} r={step * LIGHT_SIZE * HALO} fill="currentColor" opacity={0.2} />
            <circle cx={dx} cy={dy} r={step * LIGHT_SIZE} fill="currentColor" />
          </g>
        ))}
      </g>
    </svg>
  );
}
