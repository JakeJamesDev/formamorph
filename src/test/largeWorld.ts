/** A large world for the prelude cost: a full cast and item list with placeholders on every owner. */
import type { Dictionary, Entity, Item, Placeholder, Stat } from '@/types';
import { allPlaceholders, placeholderOwners } from '@/lib/placeholderHomes';
import { codeDictionaries, sandboxDictionaries, sandboxPlaceholders } from '@/lib/statCodePlaceholders';
import type { SandboxEntity, SandboxItem, SandboxLocation, StatCodeRunOptions } from '@/lib/statCodeExecutor';

const text = (seed: number, length: number) => `${seed} `.repeat(length).slice(0, length);
const stat = (id: string, name: string, value: number): Stat =>
  ({ id, name, type: 'number', description: text(value, 80), min: 0, max: 100, value, regen: 0, descriptors: [] });
const placeholder = (id: string, name: string, seed: number): Placeholder =>
  ({ id, name, values: [0, 1, 2].map((at) => ({ id: `${id}-v${at}`, text: text(seed + at, 60) })) });

/** A world sized like the bench's, about 200 KB of entry data: 26 residents with 6 placeholders and 3 stats each,
 *  64 items, 32 places, a book of 40 entries and a Currency. */
export function largeWorld(): { options: StatCodeRunOptions; owner: SandboxEntity } {
  const ids = Array.from({ length: 26 }, (_, at) => `e${at}`);
  const authored = {
    placeholders: Array.from({ length: 12 }, (_, at) => placeholder(`w${at}`, `World ${at}`, at)),
    entities: ids.map((id, at) => ({
      id, name: `Resident ${at}`, traits: [], placeholders: Array.from({ length: 6 }, (_, slot) => placeholder(`${id}-p${slot}`, `Trait ${slot}`, at * 10 + slot)),
    })) as Entity[],
    items: Array.from({ length: 64 }, (_, at) => ({
      id: `i${at}`, name: `Item ${at}`, modifiers: [], equipRequires: [], placeholders: at % 4 ? [] : [placeholder(`i${at}-p`, 'Finish', at)],
    })) as Item[],
    dictionaries: [{ id: 'lore', name: 'Lore', entries: Array.from({ length: 40 }, (_, at) => ({ id: `d${at}`, name: `Entry ${at}`, key: [`key ${at}`], value: text(at, 200) })) }] as Dictionary[],
  };
  const list = allPlaceholders(authored);
  const tree = sandboxPlaceholders({ placeholders: list, owners: placeholderOwners(authored), rolls: {}, pick: (values) => values[0]?.text ?? '' });
  const locations: SandboxLocation[] = Array.from({ length: 32 }, (_, at) => ({ id: `l${at}`, name: `Place ${at}`, description: text(at, 250), summary: text(at, 60) }));
  const entities: SandboxEntity[] = ids.map((id, at) => ({
    id, name: `Resident ${at}`, type: 'Townsfolk', description: text(at, 240), summary: text(at, 80), aliases: [`R${at}`], locationId: `l${at % 32}`,
    traits: Array.from({ length: 4 }, (_, slot) => ({ id: `${id}-t${slot}`, name: `Quirk ${slot}`, enabled: true, acquired: true })),
    placeholders: tree.owners.get(id), stats: { stats: [stat(`${id}-s0`, 'Mood', at), stat(`${id}-s1`, 'Bond', at), stat(`${id}-s2`, 'Energy', at)] },
  }));
  const items: SandboxItem[] = authored.items.map(({ id, name }, at) => ({
    id, name, placeholders: tree.owners.get(id),
    instances: [{ id: `${id}-c`, where: { kind: 'entity', id: ids[at % 26] }, quantity: 1, equipped: false, slot: '', occupies: [], allowed: [], hidden: false }],
  }));
  return {
    owner: entities[5],
    options: {
      placeholders: tree.top, entities, persona: entities[0], items, places: { locations, location: { id: 'l0', name: 'Place 0' } },
      dictionaries: sandboxDictionaries(codeDictionaries(authored.dictionaries, list), tree.owners), currencies: [{ id: 'coin', name: 'Coin', kind: 'name' }],
    },
  };
}
