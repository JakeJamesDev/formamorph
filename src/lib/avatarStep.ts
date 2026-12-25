/** Longest time, in seconds, one frame passes to the avatar's animation. */
export const AVATAR_STEP_CEILING = 0.1;

/** The time one frame feeds the avatar: zero while paused, never more than the ceiling. Time beyond it is dropped. */
export function avatarStep(elapsed: number, paused: boolean): number {
  if (paused) return 0;
  return Math.min(elapsed, AVATAR_STEP_CEILING);
}
