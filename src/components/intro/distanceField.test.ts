import { expect, it } from 'vitest';
import { distanceField } from './distanceField';

/** Distances by checking every inked cell. */
function slowly(inked: (cell: number) => boolean, width: number, height: number) {
  const cells = Array.from({ length: width * height }, (_, i) => i), ink = cells.filter(inked);
  return cells.map((i) => Math.min(...ink.map((q) => Math.hypot((i % width) - (q % width), Math.floor(i / width) - Math.floor(q / width)))));
}

it.each([
  ['one cell in a corner', 9, 7, (i: number) => i === 0],
  ['a cell with empty rows and columns around it', 8, 13, (i: number) => i === 8 * 6 + 5],
  ['scattered cells', 23, 17, (i: number) => (i * 37) % 41 === 0],
  ['a solid block with a hole', 14, 14, (i: number) => i !== 14 * 7 + 6],
])('measures the distance to %s', (_, width, height, inked) => {
  const fast = distanceField(inked, width, height);
  slowly(inked, width, height).forEach((distance, i) => expect(fast[i]).toBeCloseTo(distance, 4));
});
