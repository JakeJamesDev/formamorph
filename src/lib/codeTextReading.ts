/**
 * Which card a name written as text gets. A call reads the entry that play picks. Compared text fits every entry
 * with the name, so it reads one, a list of owners, or only the clash.
 */

import type { CodeCardWorld } from './codeWorldLookup';
import type { NameEntry } from './scriptNameEntries';
import { ancestors, parentLookup } from './ancestors';
import { placeholderPathMap, type PlaceholderPathNode } from './statCodePaths';
import type { ResolvedCodeName, ScriptNameKind, TextForm } from './statCodeResolver';
import type { CodeOwners } from './statCodeTargets';
import { codeDictionaries } from './statCodePlaceholders';
import { i18n } from '@/i18n/instance';
import type { GameLocation } from '@/types';

/** The kinds whose text gets a card. */
export type TextCardKind = Exclude<ScriptNameKind, 'opening' | 'mediaEntry' | 'layer'>;

const cardKinds: ReadonlySet<ScriptNameKind> = new Set<TextCardKind>([
  'stat', 'trait', 'placeholder', 'entity', 'dictionary', 'dictionaryEntry', 'location', 'worldOption', 'item', 'currency', 'effect', 'skill', 'body', 'equipSlot',
]);
const isCardKind = (kind: ScriptNameKind): kind is TextCardKind => cardKinds.has(kind);

export type KindCount = readonly [TextCardKind, number];

/** A key form of the name, as the card of that key reads it. */
export type KeyName = ResolvedCodeName;

export type TextReading =
  /** Read as `name`. `clash` shows only the signature and the counts; `counts` replaces the Same Name row. */
  | { name: KeyName; clash?: readonly KindCount[]; counts?: readonly KindCount[] }
  /** One entry in each of several lists: only the owners show. */
  | { owners: readonly string[]; kind: 'stat' | 'trait' | 'placeholder' }
  /** Entries in two lists or of two kinds, with no single one to describe: only the signature and the counts. */
  | { kinds: readonly TextCardKind[]; counts: readonly KindCount[] }
  /** The name is not in the world. */
  | null;

interface TextName {
  kinds: readonly ScriptNameKind[];
  key: string;
  from: number;
  to: number;
  form: TextForm;
}

export interface TextReadingDeps {
  owners: CodeOwners;
  world: CodeCardWorld;
  entries: (kinds: readonly ScriptNameKind[], key: string) => NameEntry[];
  /** You, then each entity whose tree has the global trait. */
  globalTraitOwners: (key: string) => readonly string[];
  /** The entities whose set holds the trait, owned or linked. */
  traitHolders: (traitId: string) => readonly string[];
}

/** Whether a gate on the location or above it can take it out of play. */
export function locationGated(places: readonly GameLocation[], id: string): boolean {
  const parentOf = parentLookup(places, (place) => place.parentId);
  return [id, ...ancestors(id, parentOf)].some((each) => places.find((place) => place.id === each)?.enabledWhen?.length);
}

/**
 * The name a box without the world's lists reads: one kind, as the world's own. Null for two kinds, and for a
 * dictionary entry, whose path needs its dictionary.
 */
export function bareTextName({ kinds, key, from, to }: TextName): KeyName | null {
  const [kind] = kinds;
  if (kinds.length !== 1 || !isCardKind(kind) || kind === 'dictionaryEntry') return null;
  const at = { key, from, to };
  if (kind === 'stat' || kind === 'trait') return { ...at, kind, owner: { route: 'world' } };
  if (kind === 'placeholder') return { ...at, kind, path: [key], owner: { route: 'world' } };
  return { ...at, kind };
}

export function textReading({ owners, world, entries, globalTraitOwners, traitHolders }: TextReadingDeps, name: TextName): TextReading {
  const { key, from, to, form } = name;
  const kinds = name.kinds.filter(isCardKind);
  const found = entries(kinds, key);
  const at = { key, from, to };
  const entityName = (id: string | undefined) => {
    const entity = world.entities.find((each) => each.id === id);
    return entity ? owners.codeName(entity.name) : '';
  };
  const placeholderOwner = (entry: NameEntry) => world.placeholderOwners?.get(entry.id);
  /** The entities that link a Blueprint stat. Its world entry reads under them, not under You. */
  const linkers = (entry: NameEntry) => (entry.kind === 'stat' && !entry.entityId
    ? owners.all.flatMap(({ entity, linkOf }) => (entity && linkOf.has(entry.id) ? [entity.id] : [])) : []);
  const entityOf = (entry: NameEntry) => entry.entityId ?? linkers(entry)[0];

  /** The lists an entry sits in, by owner id: the world's is ''. Links and Copies put one entry in several.
   *  Dictionary entries count as one list. */
  const listsOf = (entry: NameEntry): readonly string[] => {
    switch (entry.kind) {
      case 'stat': return entry.entityId ? [entry.entityId] : linkers(entry).length ? linkers(entry) : [''];
      case 'trait': return entry.entityId ? [entry.entityId] : ['', ...traitHolders(entry.id)];
      case 'placeholder': {
        const copies = world.placeholders.filter((each) => each.blueprintId === entry.id);
        return [...new Set([entry.id, ...copies.map((copy) => copy.id)].map((id) => world.placeholderOwners?.get(id)?.id ?? ''))];
      }
      default: return [''];
    }
  };
  const inWorld = (entry: NameEntry) => listsOf(entry).includes('');
  /** Two nested placeholders share a path only under one parent. */
  const parentOfEntry = (entry: NameEntry) => (entry.kind === 'placeholder'
    ? world.placeholders.find((each) => each.id === entry.id)?.ownerId : undefined) ?? '';

  /** The members that lead to a placeholder from its owner's map, nested parents included. */
  const placeholderPath = (entry: NameEntry): readonly string[] => {
    const map = placeholderPathMap({ list: world.placeholders, owners: world.placeholderOwners });
    const owner = placeholderOwner(entry);
    const find = (nodes: readonly PlaceholderPathNode[]): PlaceholderPathNode | undefined => {
      for (const node of nodes) {
        const hit = node.placeholder?.id === entry.id ? node : find(node.children);
        if (hit) return hit;
      }
      return undefined;
    };
    const node = find(owner ? map.owners.get(owner.id)?.children ?? [] : map.top);
    return node ? node.path.slice(node.ownedBy ? 1 : 0) : [key];
  };

  const keyName = (kind: TextCardKind, entry?: NameEntry): KeyName => {
    switch (kind) {
      case 'stat':
      case 'trait': {
        const entity = entry && entityOf(entry);
        return { ...at, kind, owner: entity ? { route: 'entity', entity: entityName(entity) } : { route: 'world' } };
      }
      case 'placeholder': {
        const owner = entry && placeholderOwner(entry);
        const ownerName = owner ? owners.codeName(owner.name) : '';
        return {
          ...at, kind, path: entry ? placeholderPath(entry) : [key],
          owner: owner?.kind === 'entity' ? { route: 'entity', entity: ownerName }
            : owner?.kind === 'item' ? { route: 'item', item: ownerName }
              : owner?.kind === 'dictionary' ? { route: 'dictionary', dictionary: ownerName } : { route: 'world' },
        };
      }
      case 'dictionaryEntry': {
        const book = codeDictionaries(world.dictionaries, world.placeholders).find((each) => each.entries?.some((one) => one.id === entry?.id));
        return { ...at, kind, dictionary: book?.name ?? '' };
      }
      case 'location': return { ...at, kind, form: 'key' };
      default: return { ...at, kind };
    }
  };

  /** The largest list's count, which is the clash. */
  const countOf = (kind: TextCardKind): number => {
    const own = found.filter((entry) => entry.kind === kind);
    if (kind === 'dictionaryEntry') return own.length;
    const lists = new Map<string, number>();
    for (const list of own.flatMap(listsOf)) lists.set(list, (lists.get(list) ?? 0) + 1);
    return Math.max(0, ...lists.values());
  };
  const counts = kinds.flatMap((kind): KindCount[] => (countOf(kind) ? [[kind, countOf(kind)]] : []));
  const clashes = (list: readonly KindCount[]) => list.length > 1 || list.some(([, count]) => count > 1);

  // A Body that code assigns reads the first one with the name. `equip` fits every Slot with it.
  if (form === 'assign' && kinds[0] === 'body') return counts.length ? { name: keyName('body') } : null;
  // `equip` takes a Slot id that no Slot is named. An id is no entry's name, so it finds none.
  if (form === 'call' && kinds[0] === 'equipSlot' && !counts.length) {
    return world.slots?.some((slot) => slot.id === key) ? { name: keyName('equipSlot') } : null;
  }
  if (form === 'call' && kinds[0] !== 'equipSlot') {
    // `move` reads an id first, then the first of two places. An id is no entry's name, so it finds none.
    if (name.kinds.length === 1 && name.kinds[0] === 'location') return { name: { ...at, kind: 'location' } };
    if (!counts.length) return null;
    const places = world.locations ?? [];
    const target = places.findLast((place) => owners.codeName(place.name) === key);
    if (!kinds.includes('location') || !target) return { name: keyName('entity') };
    // A location beats an entity of its name, unless a gate takes it out of play.
    if (counts.length < 2) return { name: keyName('location') };
    return locationGated(places, target.id) ? { kinds: counts.map(([kind]) => kind), counts } : { name: keyName('location'), counts };
  }

  if (!counts.length) return null;
  if (counts.length > 1) return { kinds: counts.map(([kind]) => kind), counts };
  const [[kind]] = counts;
  const [first] = found;
  if (clashes(counts)) {
    // The path keeps its owner only where every entry shares it.
    const place = (entry: NameEntry) => JSON.stringify([listsOf(entry), parentOfEntry(entry)]);
    if (found.every((entry) => place(entry) === place(first))) return { name: keyName(kind, first), clash: counts };
    return { kinds: [kind], counts };
  }
  if ((found.length === 1 && linkers(first).length < 2) || (kind !== 'stat' && kind !== 'trait' && kind !== 'placeholder')) return { name: keyName(kind, first) };
  // A world placeholder is not the player's.
  const shared = kind === 'placeholder' ? i18n.t(($) => $.game.codeCards.sources.world) : i18n.t(($) => $.game.codeCards.sources.you);
  // The global one reads first.
  const ordered = [...found].sort((a, b) => Number(inWorld(b)) - Number(inWorld(a)));
  const names = ordered.flatMap((entry): readonly string[] => {
    if (kind === 'placeholder') {
      const owner = placeholderOwner(entry);
      return [owner ? owners.codeName(owner.name) : shared];
    }
    if (entry.entityId) return [entityName(entry.entityId)];
    const linked = linkers(entry);
    if (linked.length) return linked.map(entityName);
    return kind === 'trait' ? globalTraitOwners(key) : [shared];
  });
  return { kind, owners: [...new Set(names)] };
}
