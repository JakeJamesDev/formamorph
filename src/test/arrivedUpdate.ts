import type { LiveWorld } from '@/lib/componentUpdateRun';
import type { LibrarySource, LinkableContent } from '@/lib/linkedContent';
import { applyArrivals, type ArrivalReads, type ArrivalWorld } from '@/lib/worldArrival';
import type { Placeholder } from '@/types';

/** Reads for content that brings no files. */
export const NO_READS: ArrivalReads = { vrms: new Map(), vrmHashes: new Map(), mediaHashes: new Map() };

/** `copy`, alone in `world`, after an Update arrival of `data`, and the placeholders the world gained. */
export function updatedCopy<T extends LinkableContent>(
  copy: T, data: LinkableContent, source: LibrarySource, world: ArrivalWorld = {},
): { item: T; toAdd: Placeholder[] } {
  const key = 'entries' in copy ? 'dictionaries' : 'entities';
  const next = applyArrivals({ ...world, [key]: [copy] }, [{ kind: 'update', copyId: copy.id, item: data, source }], NO_READS).world;
  return { item: next[key]![0] as T, toAdd: (next.placeholders ?? []).slice(world.placeholders?.length ?? 0) };
}

/** An open world that keeps what a review writes to it. */
export function openWorld(id: string, name: string, content: ArrivalWorld): LiveWorld {
  let held = content;
  return { id, name, read: () => held, write: (next) => { held = next; } };
}
