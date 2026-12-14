/** The Linked Images row: the copies that the image cache keeps. They arrive by themselves, so it only deletes. */
import type { DownloadAdapter } from './downloads';

export interface LinkedImagesCache {
  bytes: () => Promise<number>;
  clear: () => Promise<void>;
}

export function linkedImagesDownload(cache: LinkedImagesCache): DownloadAdapter {
  const listeners = new Set<() => void>();
  let stored: number | null = null;
  return {
    id: 'linkedImages',
    read: () => ({
      phase: stored ? 'ready' : 'absent',
      progress: null,
      error: null,
      size: stored === null ? null : { bytes: stored, where: 'device' },
      storedBytes: stored ?? 0,
      unsupported: null,
    }),
    subscribe: (listener) => { listeners.add(listener); },
    async refresh() {
      stored = await cache.bytes().catch(() => 0);
      listeners.forEach((listener) => listener());
    },
    uses: () => [],
    remove: () => cache.clear(),
  };
}
