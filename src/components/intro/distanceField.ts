/** Finite, so two empty rows still subtract. */
const FAR = 1e9;

/**
 * The exact distance from each cell of a raster to the nearest inked one, in cells (Felzenszwalb and Huttenlocher).
 * It measures along each row first, then joins the rows with the lowest of the parabolas that stand on them.
 */
export function distanceField(inked: (cell: number) => boolean, width: number, height: number): Float32Array {
  const field = new Float32Array(width * height);
  for (let row = 0; row < field.length; row += width) {
    let since = Infinity;
    for (let i = row; i < row + width; i++) {
      since = inked(i) ? 0 : since + 1;
      field[i] = since;
    }
    since = Infinity;
    for (let i = row + width - 1; i >= row; i--) {
      since = Math.min(field[i], since + 1);
      field[i] = since;
    }
  }
  // `lift` is a parabola's height at row 0. `edge` is where each kept parabola takes over.
  const square = new Float64Array(height), lift = new Float64Array(height), kept = new Int32Array(height), edge = new Float64Array(height + 1);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      const along = field[y * width + x];
      square[y] = along === Infinity ? FAR : along * along;
      lift[y] = square[y] + y * y;
    }
    const crossing = (y: number, other: number) => (lift[y] - lift[other]) / (2 * (y - other));
    let k = 0;
    kept[0] = 0; edge[0] = -Infinity; edge[1] = Infinity;
    for (let y = 1; y < height; y++) {
      let at = crossing(y, kept[k]);
      while (at <= edge[k]) { k--; at = crossing(y, kept[k]); }
      k++;
      kept[k] = y; edge[k] = at; edge[k + 1] = Infinity;
    }
    k = 0;
    for (let y = 0; y < height; y++) {
      while (edge[k + 1] < y) k++;
      field[y * width + x] = Math.sqrt((y - kept[k]) ** 2 + square[kept[k]]);
    }
  }
  return field;
}
