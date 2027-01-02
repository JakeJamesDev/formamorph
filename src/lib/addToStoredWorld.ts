/**
 * Adding a linked copy of a library item to a world that is not open in the editor.
 *
 * The World Editor holds its world in memory and the next world save commits its copies. A world in storage
 * has neither, so this reads what the content expects, lets the player answer, then writes what World Arrival
 * returns in one transaction.
 */

import type { LibrarySource, LinkableContent } from '@/lib/linkedContent';
import { randomUUID } from '@/lib/uuid';
import { applyArrivals, loadArrivals, type ArrivalWorld } from '@/lib/worldArrival';
import { unresolvedReferences, type ConnectionPlan, type ReferenceRow } from '@/lib/worldReferences';
import WorldStorageService from '@/services/WorldStorageService';

/** A stored record as this pass reads it: the sections an arrival touches, beside whatever else it holds. */
type StoredContent = ArrivalWorld & Record<string, unknown>;

/** One stored world, named for a picker and for what a failure says. */
export interface StoredWorldRef {
  id: string;
  name: string;
}

/**
 * Every reference a copy of `content` would leave open in one stored world.
 *
 * @param worldId - The world the copy would join
 * @param content - The content about to be copied in
 * @returns The rows to answer, or none where the world already answers everything
 */
export async function storedWorldReferences(
  worldId: string, content: LinkableContent,
): Promise<ReferenceRow[]> {
  const data = await WorldStorageService.getWorldData(worldId) as StoredContent;
  return unresolvedReferences(content, {
    placeholders: data.placeholders ?? [],
    locations: data.locations ?? [],
  });
}

/**
 * Write one linked copy of `content` into a stored world.
 *
 * The copy takes a fresh id, so importing the same component twice never overwrites the first. Its chips
 * resolve through `plan`: a reference answered with one of the world's own follows it, and one answered
 * Create New joins the world as a placeholder of its own. The files are read first, and a failed read
 * leaves the world as it was.
 *
 * @param worldId - The world to write into
 * @param content - The content to copy in
 * @param source - The library item the copy follows
 * @param plan - What each open reference resolves to here
 * @returns How many blueprint chips the copy's own text lost
 */
export async function addCopyToStoredWorld(
  worldId: string, content: LinkableContent, source: LibrarySource, plan: ConnectionPlan,
): Promise<{ blueprintChipsDropped: number }> {
  const held = await WorldStorageService.getWorldData(worldId) as StoredContent;
  const reads = await loadArrivals([content], held.worldOverview);
  let dropped = 0;
  await WorldStorageService.updateWorldContent(worldId, (raw) => {
    const item = { ...content, id: randomUUID() } as LinkableContent;
    const arrived = applyArrivals(raw as StoredContent, [{ kind: 'add', item, source, answers: plan }], reads);
    dropped = arrived.chipsRemoved;
    return arrived.world;
  });
  return { blueprintChipsDropped: dropped };
}
