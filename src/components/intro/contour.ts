/**
 * For each corner pattern of a square, the edges its outline runs between, with the inside on one side. Corners count
 * 1, 2, 4, 8 clockwise from the top left. Edges are 0 top, 1 right, 2 bottom, 3 left.
 */
const RUNS: readonly (readonly (readonly [number, number])[])[] = [
  [], [[3, 0]], [[0, 1]], [[3, 1]], [[1, 2]], [[3, 0], [1, 2]], [[0, 2]], [[3, 2]],
  [[2, 3]], [[2, 0]], [[0, 1], [2, 3]], [[2, 1]], [[1, 3]], [[1, 0]], [[0, 3]], [],
];

/** A coarse grid over the page. It turns a field of distances into a sharp outline. */
export class ContourGrid {
  readonly wide: number;
  readonly high: number;
  readonly left: number;
  readonly top: number;
  /** For each edge between two nodes, the edge that the outline crosses next. */
  private readonly next: Int32Array;

  /** `half` is half the page, and `step` the distance between two nodes. */
  constructor([halfWide, halfHigh]: readonly [number, number], readonly step: number) {
    this.wide = Math.ceil((halfWide * 2) / step) + 4;
    this.high = Math.ceil((halfHigh * 2) / step) + 4;
    this.left = -((this.wide - 1) * step) / 2;
    this.top = -((this.high - 1) * step) / 2;
    this.next = new Int32Array(this.size * 2).fill(-1);
  }

  get size() { return this.wide * this.high; }

  /** Outlines where `field` is below 0. It first raises the field's border, which is off the page, so every line closes. */
  outline(field: Float32Array): Path2D {
    const { wide, high, next } = this;
    for (let x = 0; x < wide; x++) for (const i of [x, (high - 1) * wide + x]) field[i] = Math.max(field[i], 1);
    for (let y = 0; y < high; y++) for (const i of [y * wide, y * wide + wide - 1]) field[i] = Math.max(field[i], 1);

    // Edge `2i` runs right from node `i`, and edge `2i + 1` runs down from it.
    const starts: number[] = [];
    for (let y = 0; y < high - 1; y++) for (let x = 0, i = y * wide; x < wide - 1; x++, i++) {
      const corners = (field[i] < 0 ? 1 : 0) | (field[i + 1] < 0 ? 2 : 0) | (field[i + wide + 1] < 0 ? 4 : 0) | (field[i + wide] < 0 ? 8 : 0);
      if (corners === 0 || corners === 15) continue;
      const edges = [i * 2, (i + 1) * 2 + 1, (i + wide) * 2, i * 2 + 1];
      for (const [from, to] of RUNS[corners]) {
        next[edges[from]] = edges[to];
        starts.push(edges[from]);
      }
    }

    const path = new Path2D();
    for (const start of starts) {
      const points: [number, number][] = [];
      for (let edge = start; next[edge] >= 0;) {
        points.push(this.crossing(edge, field));
        const after = next[edge];
        next[edge] = -1;
        edge = after;
      }
      if (points.length) addSmoothLoop(path, points);
    }
    return path;
  }

  /** Where the outline crosses an edge. */
  private crossing(edge: number, field: Float32Array): [number, number] {
    const { wide, left, top, step } = this, i = edge >> 1, x = i % wide, y = Math.floor(i / wide), down = edge & 1;
    const along = field[i] / (field[i] - field[i + (down ? wide : 1)]);
    return [left + step * (down ? x : x + along), top + step * (down ? y + along : y)];
  }
}

/** A closed curve that bends at each point and passes through the middle between two. */
function addSmoothLoop(path: Path2D, points: readonly [number, number][]) {
  const [lastX, lastY] = points[points.length - 1];
  path.moveTo((lastX + points[0][0]) / 2, (lastY + points[0][1]) / 2);
  points.forEach(([x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length];
    path.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
  });
  path.closePath();
}
