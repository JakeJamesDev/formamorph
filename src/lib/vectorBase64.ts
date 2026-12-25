/** A vector as text: one signed byte a value, in base64. It keeps the direction and drops the length. */
export function encodeVector(vector: Float32Array): string {
  const scale = 127 / (Math.max(...vector.map(Math.abs)) || 1);
  const bytes = Uint8Array.from(vector, (value) => Math.round(value * scale));
  return btoa(String.fromCharCode(...bytes));
}

/** The vector, normalized again, so its scale needs no place in the file. */
export function decodeVector(base64: string): Float32Array {
  const bytes = Int8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const length = Math.hypot(...bytes) || 1;
  return Float32Array.from(bytes, (value) => value / length);
}
