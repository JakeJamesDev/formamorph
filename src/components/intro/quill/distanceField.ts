/** One line of the exact squared-distance transform (Felzenszwalb and Huttenlocher), in place. */
function sweep(values: Float64Array, offset: number, stride: number, count: number) {
  const source = new Float64Array(count), vertex = new Int32Array(count), edge = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) source[i] = values[offset + i * stride];
  const crossing = (i: number, v: number) => (source[i] + i * i - (source[v] + v * v)) / (2 * (i - v));
  let k = 0;
  edge[0] = -Infinity; edge[1] = Infinity;
  for (let i = 1; i < count; i++) {
    let at = crossing(i, vertex[k]);
    while (at <= edge[k]) { k--; at = crossing(i, vertex[k]); }
    k++; vertex[k] = i; edge[k] = at; edge[k + 1] = Infinity;
  }
  k = 0;
  for (let i = 0; i < count; i++) {
    while (edge[k + 1] < i) k++;
    values[offset + i * stride] = (i - vertex[k]) ** 2 + source[vertex[k]];
  }
}

/** The distance from each cell of a raster to the nearest inked one, in cells. */
export function distanceField(inked: (cell: number) => boolean, width: number, height: number): Float32Array {
  // Finite, so two empty cells still subtract.
  const FAR = 1e9;
  const squared = Float64Array.from({ length: width * height }, (_, i) => (inked(i) ? 0 : FAR));
  for (let x = 0; x < width; x++) sweep(squared, x, width, height);
  for (let y = 0; y < height; y++) sweep(squared, y * width, 1, width);
  return Float32Array.from(squared, Math.sqrt);
}
