const fround = Math.fround;
const fract = (v: number) => fround(v - Math.floor(v));
const signed = (byte: number) => (byte << 24) >> 24;

/** The shaders' `hash` for whole numbers from -128 to 127, in their 32-bit math. A drawing made here shows their pattern. */
const HASHES = Float32Array.from({ length: 256 * 256 }, (_, i) => {
  const shift = fround(45.32);
  let x = fract(fround(signed(i & 255) * fround(123.34))), y = fract(fround(signed(i >> 8) * fround(456.21)));
  const dot = fround(fround(x * fround(x + shift)) + fround(y * fround(y + shift)));
  x = fround(x + dot);
  y = fround(y + dot);
  return fract(fround(x * y));
});

/** The shaders' `noise`: smooth, from 0 to 1. */
export function noise(x: number, y: number): number {
  const column = Math.floor(x), row = Math.floor(y), a = x - column, b = y - row;
  const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const x0 = column & 255, x1 = (column + 1) & 255, y0 = (row & 255) << 8, y1 = ((row + 1) & 255) << 8;
  const top = HASHES[y0 + x0] + (HASHES[y0 + x1] - HASHES[y0 + x0]) * u;
  const bottom = HASHES[y1 + x0] + (HASHES[y1 + x1] - HASHES[y1 + x0]) * u;
  return top + (bottom - top) * v;
}

/** The shaders' `fbm`: four layers of noise, each finer and fainter. */
export function layeredNoise(x: number, y: number): number {
  let sum = 0, strength = 0.5;
  for (let i = 0; i < 4; i++) {
    sum += strength * noise(x, y);
    [x, y] = [1.6 * x - 1.2 * y, 1.2 * x + 1.6 * y];
    strength *= 0.5;
  }
  return sum;
}
