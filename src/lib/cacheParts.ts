/**
 * Stores one large file in the browser cache as several entries. Chromium holds a private window's cache in memory
 * and refuses one entry of 256 MB or more there.
 */
export const CACHE_PART_BYTES = 64 * 1048576;

/** The cache keys of a file's parts, in order. */
export function partUrls(url: string, size: number, partBytes: number): string[] {
  return Array.from({ length: Math.max(1, Math.ceil(size / partBytes)) }, (_, part) => {
    // The base makes a relative address a valid key. Stored files use it, so it cannot change.
    const key = new URL(url, 'https://coref.invalid/');
    key.searchParams.set('fm-part', String(part));
    return key.href;
  });
}

/** Whether every part of a file is cached with the size its place implies. */
export async function arePartsCached(cache: Cache, url: string, size: number, partBytes: number): Promise<boolean> {
  for (const [part, key] of partUrls(url, size, partBytes).entries()) {
    const hit = await cache.match(key);
    const expected = Math.min(partBytes, size - part * partBytes);
    if (!hit || Number(hit.headers.get('content-length')) !== expected) return false;
  }
  return true;
}

export async function putParts(cache: Cache, url: string, bytes: Uint8Array<ArrayBuffer>, partBytes: number): Promise<void> {
  for (const [part, key] of partUrls(url, bytes.length, partBytes).entries()) {
    const slice = bytes.slice(part * partBytes, (part + 1) * partBytes);
    await cache.put(key, new Response(slice, { headers: { 'content-length': String(slice.length) } }));
  }
}
