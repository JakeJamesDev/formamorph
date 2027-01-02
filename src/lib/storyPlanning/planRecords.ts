import type { DictionaryEntry } from '@/types';
import { scenePresence } from '../chipValues/chipValues';
import type { ChipScene } from '../chipValues/chipScene';
import { namedRecordIds } from '../contextSelection';
import { nearbyPlaceList, oneLineSummary } from '../locationContext';
import { inCast } from '../owners';

export type PlanRecordKind = 'location' | 'entity' | 'lore';

/** One place, entity or lore entry as a story planner reads it. */
export interface PlanRecord {
  kind: PlanRecordKind;
  id: string;
  name: string;
  /** Aliases, and a lore entry's keys. */
  aliases: string[];
  /** The authored summary, or the first sentence of the full text. */
  summary: string;
  /** The full authored text. */
  text: string;
  /** Lore stands nowhere, so it is always far. */
  reach: 'here' | 'nearby' | 'far';
  /** An entity's Presence line. */
  presence?: string;
  /** Set on an entity with no Position: it cannot appear. */
  away?: boolean;
  /** Past narration names it. */
  used: boolean;
}

/** The world's records in index order: places, the cast, then the lore that is on. `narration` is the story so far. */
export function planRecords(scene: ChipScene, lore: readonly DictionaryEntry[], narration: string): PlanRecord[] {
  const { resolve, location } = scene;
  const nearbyPlaceIds = new Set(nearbyPlaceList(location, scene.locations, scene.connections).map((l) => l.id));
  const persona = scene.persona?.source === 'world' ? { source: 'world' as const, entityId: scene.persona.entity.id } : undefined;
  const { lines, nearbyIds } = scenePresence(scene);
  const here = new Set(scene.presentIds);
  const nearby = new Set(nearbyIds);
  const authored = (item: { aiSummary?: string; aiDescription?: string }) => ({
    summary: resolve(oneLineSummary(item)), text: resolve([item.aiSummary, item.aiDescription].filter(Boolean).join('\n')),
  });
  const records: Omit<PlanRecord, 'used'>[] = [
    ...scene.locations.map((l) => ({
      kind: 'location' as const, id: l.id, name: l.name, aliases: [], ...authored({ ...l, aiDescription: l.aiDescription || l.description }),
      reach: l.id === location?.id ? 'here' as const : nearbyPlaceIds.has(l.id) ? 'nearby' as const : 'far' as const,
    })),
    ...scene.entities.filter((e) => inCast(e, persona)).map((e) => ({
      kind: 'entity' as const, id: e.id, name: e.name, aliases: e.aliases ?? [], ...authored(e),
      reach: here.has(e.id) ? 'here' as const : nearby.has(e.id) ? 'nearby' as const : 'far' as const,
      presence: lines[e.id], away: !here.has(e.id) && !scene.placesOf(e).length,
    })),
    // An entry with neither a name nor a key has nothing a planner could call it.
    ...lore.filter((e) => e.enabled !== false && (e.name || e.key?.[0])).map((e) => ({
      kind: 'lore' as const, id: e.id, name: e.name || e.key![0], aliases: e.key ?? [], ...authored({ aiDescription: e.value }), reach: 'far' as const,
    })),
  ];
  const used = new Set(namedRecordIds(narration, records));
  return records.map((r) => ({ ...r, used: used.has(r.id) }));
}
