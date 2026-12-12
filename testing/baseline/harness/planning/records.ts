// Which of a world's records a story has used: past narration names them, by name or alias.
import { namedRecordIds } from '@/lib/contextSelection';
import type { DictionaryEntry, Entity, GameLocation } from '@/types';
import type { PastTurn, RecordUse } from './shapes';

/** A world's records as the match reads them. The played persona is the player, so `played` leaves it out. */
export interface RecordSource {
  locations: readonly GameLocation[];
  entities: readonly Entity[];
  lore: readonly DictionaryEntry[];
  played: (entity: Entity) => boolean;
}

/** What the player has read: each earlier narration, or its digest where that is all the capture kept. */
export const readText = (past: readonly PastTurn[]) => past.map((t) => t.narration ?? t.digest ?? '').join('\n\n');

/** Every record of the world as used, unused or off after `past`, with the ones `action` names marked. */
export function recordUses({ locations, entities, lore, played }: RecordSource, past: readonly PastTurn[], action: string): RecordUse[] {
  const read = readText(past);
  const uses = (prefix: string, records: readonly { id: string; name: string; aliases?: readonly string[]; off?: boolean }[]) => {
    const list = records.map((r) => ({ ...r, aliases: [...(r.aliases ?? [])] }));
    const [used, named] = [new Set(namedRecordIds(read, list)), new Set(namedRecordIds(action, list))];
    return list.map((r): RecordUse => ({
      key: `${prefix}:${r.name}`, id: r.id, status: r.off ? 'off' : used.has(r.id) ? 'used' : 'unused', named: named.has(r.id),
    }));
  };
  return [
    ...uses('l', locations),
    ...uses('e', entities.filter((e) => !played(e))),
    ...uses('d', lore.map((e) => ({ id: e.id, name: e.name || e.key?.[0] || e.id, aliases: e.key, off: e.enabled === false }))),
  ];
}
