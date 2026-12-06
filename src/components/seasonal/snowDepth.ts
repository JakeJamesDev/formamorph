/** The attribute a menu surface carries to wear a snow cap on its top edge. */
export const SEASON_CAP_ATTR = 'data-season-cap';

export type DriftSide = 'left' | 'right';

/** A window's size in CSS pixels. */
export interface View { width: number; height: number }

/** Flakes on a window `FULL_FLAKE_WIDTH` wide or wider; a narrower one gets fewer, down to `MIN_FLAKE_SHARE`. */
export const MAX_FLAKES = 90;
const MIN_FLAKE_SHARE = 0.35;
const FULL_FLAKE_WIDTH = 1280;

/** Flakes for a window this wide. */
export function flakeCount(width: number): number {
  return Math.round(MAX_FLAKES * Math.min(1, Math.max(MIN_FLAKE_SHARE, width / FULL_FLAKE_WIDTH)));
}

/** Share of the day's depth already on the ground when a session with motion starts. */
export const SETTLE_START = 0.55;
/** How long the snow takes to settle from `SETTLE_START` to the day's full depth. */
export const SETTLE_MS = 60_000;

/** The window the drifts reach their full size at; a narrower or shorter window shrinks them. */
const FULL_SIZE_WINDOW: View = { width: 1100, height: 900 };

/** Drift size scale for a window: 1 at the full-size window or larger, smaller below it. */
export function driftScale(view: View): number {
  return Math.min(1, view.width / FULL_SIZE_WINDOW.width, view.height / FULL_SIZE_WINDOW.height);
}

/** A corner drift's width and height in CSS pixels at `depth` (0 to 1), before the window scale. */
export function driftSize(side: DriftSide, depth: number): View {
  return side === 'left'
    ? { width: 110 + 300 * depth, height: 14 + 100 * depth }
    : { width: 90 + 250 * depth, height: 18 + 120 * depth };
}

/**
 * The drift's snow height `distance` pixels in from its screen edge. Flat against the edge, falling to
 * zero at the drift's width, and never rising with distance.
 */
export function driftHeight(side: DriftSide, distance: number, depth: number, scale = 1): number {
  const { width, height } = driftSize(side, depth);
  const t = Math.max(0, distance) / (width * scale);
  if (t >= 1) return 0;
  return height * scale * (1 - t ** 1.5) ** 2;
}

/** A snow cap's greatest thickness in CSS pixels at `depth`. */
export function capThickness(depth: number): number {
  return 2 + 8 * depth;
}

/** The depth on the ground `elapsedMs` into a session. The still scene is settled at once. */
export function settledDepth(depth: number, elapsedMs: number, motion: boolean): number {
  if (!motion) return depth;
  const share = SETTLE_START + (1 - SETTLE_START) * Math.max(0, elapsedMs) / SETTLE_MS;
  return depth * Math.min(1, share);
}

let sessionStart: number | null = null;

/** Milliseconds since the snow first fell this session; the first call starts the clock. */
export function settleElapsed(now: number = performance.now()): number {
  sessionStart ??= now;
  return now - sessionStart;
}

/** The depth on the ground now. Only a scene with motion starts the session's settle clock. */
export function sceneDepth(depth: number, motion: boolean): number {
  return motion ? settledDepth(depth, settleElapsed(), true) : depth;
}

/** Restarts the session's settle clock. For tests. */
export function resetSettleClock(): void {
  sessionStart = null;
}
