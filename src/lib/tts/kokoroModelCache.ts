/**
 * How the browser cache stores the voice model's files, and the cache object the speech library reads them through. A file
 * larger than one part is stored in parts. A build before that stored it whole, and both forms open.
 */
import { arePartsCached, CACHE_PART_BYTES, partUrls, putParts } from '@/lib/cacheParts';
import { KOKORO_MODEL_FILES, kokoroFileUrl, MODEL_CACHE_NAME } from './kokoroModelFiles';

type ModelFile = (typeof KOKORO_MODEL_FILES)[number];

/** Every key that can hold a file. */
export function modelFileKeys({ path, size }: ModelFile, partBytes = CACHE_PART_BYTES): string[] {
  const url = kokoroFileUrl(path);
  return size > partBytes ? [url, ...partUrls(url, size, partBytes)] : [url];
}

export async function hasModelFile(cache: Cache, { path, size }: ModelFile, partBytes = CACHE_PART_BYTES): Promise<boolean> {
  const url = kokoroFileUrl(path);
  if (await cache.match(url)) return true;
  return size > partBytes && arePartsCached(cache, url, size, partBytes);
}

export async function putModelFile(
  cache: Cache, { path, size }: ModelFile, bytes: Uint8Array<ArrayBuffer>, partBytes = CACHE_PART_BYTES,
): Promise<void> {
  const url = kokoroFileUrl(path);
  if (size > partBytes) await putParts(cache, url, bytes, partBytes);
  else await cache.put(url, new Response(bytes, { headers: { 'content-length': String(size) } }));
}

/** The model cache as the speech library sees it: a file in parts reads as one file. */
export function speechLibraryCache(store: Pick<CacheStorage, 'open'>, partBytes = CACHE_PART_BYTES): Pick<Cache, 'match' | 'put'> {
  const open = () => store.open(MODEL_CACHE_NAME);
  return {
    async match(request) {
      const cache = await open();
      const whole = await cache.match(request);
      const file = KOKORO_MODEL_FILES.find(({ path }) => kokoroFileUrl(path) === request);
      if (whole || !file || !(await hasModelFile(cache, file, partBytes))) return whole;
      const parts = partUrls(kokoroFileUrl(file.path), file.size, partBytes);
      return new Response(new ReadableStream({
        async pull(controller) {
          const part = parts.shift();
          if (!part) return controller.close();
          const hit = await cache.match(part);
          if (!hit) throw new Error(`The cache lost ${part}`);
          controller.enqueue(new Uint8Array(await hit.arrayBuffer()));
        },
      }), { headers: { 'content-length': String(file.size) } });
    },
    async put(request, response) {
      await (await open()).put(request, response);
    },
  };
}
