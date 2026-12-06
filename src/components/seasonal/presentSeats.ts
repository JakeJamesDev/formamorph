import { featureTree } from './featureTree';
import { sceneScale } from './sceneScale';
import { driftHeight, type View } from './snowDepth';

/** One present: its left and right edges, its height, and the line its foot stands on, in window pixels. */
export interface PresentSeat {
  left: number;
  right: number;
  height: number;
  base: number;
}

/** Each box at full size: its center's offset from the trunk, its width and height. One left of the trunk, two right. */
const FULL_SIZE_BOXES = [
  { dx: -56, w: 44, h: 38 },
  { dx: 34, w: 36, h: 54 },
  { dx: 78, w: 48, h: 34 },
] as const;
/** How far a box's foot sinks below the lowest snow under it, at full size. */
const FULL_SIZE_SINK = 6;
const MIN_SINK = 2;

/** The presents at the foot of the feature tree, each seated in the left drift at `depth`. */
export function presentSeats(view: View, depth: number): PresentSeat[] {
  const scale = sceneScale(view);
  const { cx } = featureTree(view);
  const sink = Math.max(MIN_SINK, FULL_SIZE_SINK * scale);
  return FULL_SIZE_BOXES.map(({ dx, w, h }) => {
    const left = cx + (dx - w / 2) * scale;
    const right = cx + (dx + w / 2) * scale;
    // The drift falls away from the edge, so the far side holds the lowest snow under the box.
    // The feature tree stands in the left corner, so its presents sit in the left drift.
    const snow = Math.min(driftHeight('left', left, depth, scale), driftHeight('left', right, depth, scale));
    // Thin snow leaves the box on the ground, never below the window's bottom edge.
    return { left, right, height: h * scale, base: Math.min(view.height, view.height - snow + sink) };
  });
}
