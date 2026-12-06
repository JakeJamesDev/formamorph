import type { View } from './snowDepth';

/** The window the scene draws at full size. */
const FULL_SIZE_WINDOW: View = { width: 1100, height: 900 };
const MAX_SCALE = 1.2;

/** The scene's size against its full-size window. The trees, the drifts and the presents all use it, so they stay in proportion. */
export function sceneScale(view: View): number {
  return Math.min(MAX_SCALE, view.width / FULL_SIZE_WINDOW.width, view.height / FULL_SIZE_WINDOW.height);
}
