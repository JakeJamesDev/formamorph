/**
 * A Blob as base64 text and back, a chunk at a time, so neither form is ever held whole. DOM-free, so workers
 * run it.
 */

/** Bytes read per chunk. A multiple of 3, so no chunk but the last is padded and the chunks join as one text. */
const CHUNK_BYTES = 3 * 2 ** 18;
/** Base64 characters per chunk. A multiple of 4, so every chunk decodes alone. */
const CHUNK_CHARS = (CHUNK_BYTES / 3) * 4;
/** Arguments one `fromCharCode` call takes; more overflow the stack. */
const CHARS_PER_CALL = 0x8000;

function encode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHARS_PER_CALL) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHARS_PER_CALL));
  }
  return btoa(binary);
}

function decode(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** `blob` as base64, in chunks that join into one text. Each is read when the one before it has been taken. */
export async function* base64Chunks(blob: Blob): AsyncGenerator<string> {
  for (let start = 0; start < blob.size; start += CHUNK_BYTES) {
    yield encode(new Uint8Array(await blob.slice(start, start + CHUNK_BYTES).arrayBuffer()));
  }
}

/** The bytes that `text`, a Blob of base64, stands for. Rejects with an `InvalidCharacterError` on any other text. */
export async function blobFromBase64(text: Blob, type: string): Promise<Blob> {
  const parts: Blob[] = [];
  for (let start = 0; start < text.size; start += CHUNK_CHARS) {
    // The browser holds Blob parts outside the heap.
    parts.push(new Blob([decode(await text.slice(start, start + CHUNK_CHARS).text())]));
  }
  return new Blob(parts, { type });
}
