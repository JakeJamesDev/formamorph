/** Reads a response body of `size` bytes, reporting the bytes so far. Null when it holds fewer or more. */
export async function readSizedBody(response: Response, size: number, onBytes: (loaded: number) => void): Promise<Uint8Array<ArrayBuffer> | null> {
  const bytes = new Uint8Array(new ArrayBuffer(size));
  if (!response.body) {
    const whole = new Uint8Array(await response.arrayBuffer());
    if (whole.length !== size) return null;
    bytes.set(whole);
    onBytes(size);
    return bytes;
  }
  const reader = response.body.getReader();
  let offset = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (offset + value.length > size) {
      await reader.cancel();
      return null;
    }
    bytes.set(value, offset);
    offset += value.length;
    onBytes(offset);
  }
  return offset === size ? bytes : null;
}
