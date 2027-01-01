import { sceneScale } from './sceneScale';
import { driftHeight, type View } from './snowDepth';

/** A box on the page, in window pixels. */
export interface PageBox { left: number; top: number; width: number; height: number }

type Point = readonly [x: number, y: number];

/** Two outlines inside a box that share the drift's edge: the part over snow, and the rest. */
export interface SnowSplit { snow: Point[]; page: Point[] }

/** Pixels between the samples the shared edge is drawn through. */
const STEP = 4;

/** Where the corner drifts at `depth` cut `box`, or null with no snow behind it. */
export function snowSplit(box: PageBox, view: View, depth: number): SnowSplit | null {
  const scale = sceneScale(view);
  const { width, height } = box;
  const edge: Point[] = [];
  for (let i = 0; i <= Math.ceil(width / STEP); i++) {
    const x = Math.min(width, i * STEP);
    const snow = Math.max(
      driftHeight('left', box.left + x, depth, scale),
      driftHeight('right', view.width - box.left - x, depth, scale),
    );
    edge.push([x, Math.min(height, Math.max(0, view.height - snow - box.top))]);
  }
  if (edge.every(([, y]) => y === height)) return null;
  return {
    snow: [...edge, [width, height], [0, height]],
    page: [[0, 0], [width, 0], ...[...edge].reverse()],
  };
}

/** The style that shows only what lies inside `outline`. */
export function clipTo(outline: Point[]) {
  return { clipPath: `polygon(${outline.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(', ')})` };
}
