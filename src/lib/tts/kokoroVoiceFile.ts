/** One voice file, from the browser cache or the network. It loads no speech code. */
import { i18n } from '@/i18n/instance';
import { VOICE_CACHE_NAME, voiceUrl } from './kokoroModelFiles';

/** The browser APIs a voice comes through; tests pass fakes. */
export interface VoiceFileDeps {
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  caches: Pick<CacheStorage, 'open'>;
}

const browserDeps: VoiceFileDeps = {
  fetch: (url, init) => fetch(url, init),
  caches: { open: (name) => caches.open(name) },
};

/** A voice's bytes. A voice that was not in the cache goes into it; a cache that cannot open or write does not matter. */
export async function voiceBuffer(id: string, { fetch, caches }: VoiceFileDeps = browserDeps, signal?: AbortSignal): Promise<ArrayBuffer> {
  const url = voiceUrl(id);
  let cache: Cache | undefined;
  try {
    cache = await caches.open(VOICE_CACHE_NAME);
    const hit = await cache.match(url);
    if (hit) return await hit.arrayBuffer();
  } catch (error) {
    console.warn('Unable to open cache', error);
  }
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(i18n.t(($) => $.game.tts.voiceFailed, { voice: id, status: response.status }));
  const buffer = await response.arrayBuffer();
  signal?.throwIfAborted();
  if (cache) {
    try {
      await cache.put(url, new Response(buffer, { headers: response.headers }));
    } catch (error) {
      console.warn('Unable to cache file', error);
    }
  }
  return buffer;
}
