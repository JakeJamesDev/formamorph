// What the Layered Image editor reads off a picture's pixels: its size, and the box its drawn pixels fill.

import { useEffect, useState } from 'react';
import { factsInWorker } from './imageOptimWorkerClient';
import type { DrawnBox, ImageFacts } from './imageScan';

export { drawnBox, type DrawnBox, type ImageFacts } from './imageScan';

/** How many sources the cache keeps; the oldest goes first. Above a big world's Variants and masks, so a reopen reads none again. */
const CACHE_SIZE = 2048;
const cache = new Map<string, Promise<ImageFacts | null>>();

/** How many images decode at once. Each holds its full-size pixels until it is scanned. */
const PARALLEL = 4;
let running = 0;
const waiting: (() => void)[] = [];

async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (running >= PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  running++;
  try {
    return await work();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

/** A large world holds hundreds of images, so they decode in the image worker, never on the main thread. */
async function readFacts(src: string): Promise<ImageFacts | null> {
  try {
    return await factsInWorker(src);
  } catch {
    return readSizeOnly(src);
  }
}

/** A cross-origin image the page can't fetch: its size, and no box, so its thumbnail shows whole. */
async function readSizeOnly(src: string): Promise<ImageFacts | null> {
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
  } catch {
    return null;
  }
  return img.naturalWidth && img.naturalHeight ? { size: { width: img.naturalWidth, height: img.naturalHeight }, box: null } : null;
}

/** `src`'s facts, loaded once per source while cached. Null when it never loads, and a later call tries again. */
export function imageFacts(src: string): Promise<ImageFacts | null> {
  const held = cache.get(src);
  if (held) return held;
  const oldest = cache.size >= CACHE_SIZE ? cache.keys().next().value : undefined;
  if (oldest !== undefined) cache.delete(oldest);
  const read = inTurn(() => readFacts(src));
  cache.set(src, read);
  void read.then((facts) => { if (!facts) cache.delete(src); });
  return read;
}

/** The facts of each source, by source, filled in as they load. */
export function useImageFacts(srcs: readonly string[]): ReadonlyMap<string, ImageFacts> {
  // Compared item by item: the sources are image data, megabytes each, too large to join into a key.
  const unique = [...new Set(srcs)];
  const [wanted, setWanted] = useState(unique);
  if (unique.length !== wanted.length || unique.some((src, i) => src !== wanted[i])) setWanted(unique);
  const [facts, setFacts] = useState<ReadonlyMap<string, ImageFacts>>(new Map());
  useEffect(() => {
    let live = true;
    void Promise.all(wanted.map(async (src) => [src, await imageFacts(src)] as const)).then((read) => {
      if (!live) return;
      setFacts(new Map(read.flatMap(([src, f]) => (f ? [[src, f] as const] : []))));
    });
    return () => { live = false; };
  }, [wanted]);
  return facts;
}

/** The union of `boxes`, padded by `pad` of its longer side; null when none is known. */
export function unionBox(boxes: readonly (DrawnBox | null | undefined)[], pad = 0.12): DrawnBox | null {
  const known = boxes.filter((b): b is DrawnBox => !!b);
  if (!known.length) return null;
  const x0 = Math.min(...known.map((b) => b.x)), y0 = Math.min(...known.map((b) => b.y));
  const x1 = Math.max(...known.map((b) => b.x + b.w)), y1 = Math.max(...known.map((b) => b.y + b.h));
  const p = pad * Math.max(x1 - x0, y1 - y0);
  return { x: x0 - p, y: y0 - p, w: x1 - x0 + 2 * p, h: y1 - y0 + 2 * p };
}
