import { describe, expect, it, vi } from 'vitest';

vi.mock('./kokoroModelPin.json', () => import('@/test/voicePin'));

import { CONFIG, FakeCaches, WEIGHTS } from '@/test/voiceRig';
import { hasModelFile, putModelFile, speechLibraryCache } from './kokoroModelCache';
import { KOKORO_MODEL_FILES, MODEL_CACHE_NAME } from './kokoroModelFiles';

const PART = 1500;
const [, weights] = KOKORO_MODEL_FILES;
const bytes = Uint8Array.from({ length: weights.size }, (_, i) => i % 251);

async function stored() {
  const caches = new FakeCaches();
  caches.largest = PART;
  const cache = await caches.open(MODEL_CACHE_NAME);
  await putModelFile(cache, weights, bytes, PART);
  return { caches, cache };
}

describe('speechLibraryCache', () => {
  it('reads a file stored in parts as the whole file', async () => {
    const { caches } = await stored();
    const hit = await speechLibraryCache(caches, PART).match(WEIGHTS);
    expect(hit?.headers.get('content-length')).toBe('4000');
    expect(new Uint8Array(await hit!.arrayBuffer())).toEqual(bytes);
  });

  it('reads a file that an earlier build stored whole', async () => {
    const caches = new FakeCaches();
    caches.seed(MODEL_CACHE_NAME, [WEIGHTS], 4000);
    const hit = await speechLibraryCache(caches, PART).match(WEIGHTS);
    expect((await hit!.arrayBuffer()).byteLength).toBe(4000);
  });

  it('misses a file that lacks a part, and a file that is not there', async () => {
    const { caches, cache } = await stored();
    await cache.delete(caches.urls()[1]);
    const library = speechLibraryCache(caches, PART);
    expect(await hasModelFile(cache, weights, PART)).toBe(false);
    expect(await library.match(WEIGHTS)).toBeUndefined();
    expect(await library.match(CONFIG)).toBeUndefined();
  });
});
