// What a kept entity or dictionary uses of the world it comes from. The walk starts at the kept item and follows
// each part it finds in the same way. Conditions, scripts and rows that give a trait are not followed.

import { blueprintsSubtreeIds } from '@/lib/blueprintGroups';
import { bookTexts, placeholderValueTexts, readChipTexts, readPins } from '@/lib/chipFields';
import { allPlaceholders } from '@/lib/placeholderHomes';
import { chipIdsIn } from '@/lib/placeholders';
import { statBlueprintIds } from '@/lib/statLinks';
import { blueprintItemIds } from '@/lib/traitTree';
import type { Dictionary, Entity, Placeholder, PlaceholderPin, Stat, StatGroup, Trait, TraitGroup, TraitRow } from '@/types';
import type { ArrivalWorld } from './types';

/** The parts of a world a Keep can bring. */
interface PartRecords {
  trait: Trait;
  traitGroup: TraitGroup;
  stat: Stat;
  statGroup: StatGroup;
  placeholder: Placeholder;
}
type PartKind = keyof PartRecords;

/** The ids of the parts to bring, by kind. */
export type KeptParts = Record<PartKind, ReadonlySet<string>>;

const idsOf = (list: readonly { id: string }[]) => new Set(list.map((each) => each.id));
const pick = <T extends { id: string }>(list: readonly T[], ids: ReadonlySet<string>) =>
  new Map(list.filter((each) => ids.has(each.id)).map((each) => [each.id, each]));

/** The ids in one list of `world` and in the same list of each entity. */
const heldIds = (world: ArrivalWorld, list: 'traits' | 'traitGroups' | 'statGroups') =>
  idsOf([world, ...world.entities ?? []].flatMap((owner): readonly { id: string }[] => owner[list] ?? []));

/** Every part of `previous` that `kept` uses and `world` lacks. A part `world` holds stands, and the walk stops at it. */
export function walkKept(kept: readonly (Entity | Dictionary)[], previous: ArrivalWorld, world: ArrivalWorld): KeptParts {
  const { traits = [], traitGroups = [], stats = [], statGroups = [] } = previous;
  const placeholders = allPlaceholders(previous);
  const traitIds = blueprintItemIds({ traits, traitGroups });
  const pools: { [K in PartKind]: ReadonlyMap<string, PartRecords[K]> } = {
    trait: pick(traits, traitIds),
    traitGroup: pick(traitGroups, traitIds),
    stat: pick(stats, statBlueprintIds({ stats, statGroups })),
    statGroup: pick(statGroups.filter((group) => !group.system), blueprintsSubtreeIds(statGroups)),
    placeholder: pick(placeholders, idsOf(placeholders)),
  };
  const held: KeptParts = {
    trait: heldIds(world, 'traits'),
    traitGroup: heldIds(world, 'traitGroups'),
    // An entity can own a stat with a Blueprint's id, and a Link reads the world's stats only.
    stat: idsOf(world.stats ?? []),
    statGroup: heldIds(world, 'statGroups'),
    placeholder: idsOf(allPlaceholders(world)),
  };
  const found: Record<PartKind, Set<string>> = {
    trait: new Set(), traitGroup: new Set(), stat: new Set(), statGroup: new Set(), placeholder: new Set(),
  };

  // Both are of the kept item in hand: a carried trait's row can name its own stat for one holder and not for the next.
  let seen = new Set<unknown>();
  let ownStats: ReadonlySet<string> = new Set();

  const visit = <K extends PartKind>(kind: K, id: string) => {
    const part = pools[kind].get(id);
    if (!part || held[kind].has(id) || seen.has(part)) return;
    seen.add(part);
    found[kind].add(id);
    follow[kind](part);
  };
  const visitText = (text: string) => chipIdsIn(text).forEach((id) => visit('placeholder', id));
  const visitUses = (texts: readonly string[], pins: readonly PlaceholderPin[] = []) => {
    texts.forEach(visitText);
    for (const pin of pins) {
      visit('placeholder', pin.placeholderId);
      visitText(pin.value);
    }
  };
  const visitRows = (rows: readonly TraitRow[] = []) => {
    for (const row of rows) if (row.kind === 'stat' && !ownStats.has(row.statId)) visit('stat', row.statId);
  };
  const visitInside = (
    groupId: string,
    leaves: { kind: PartKind; list: readonly { id: string; groupId?: string | null }[] },
    groups: { kind: PartKind; list: readonly { id: string; parentId: string | null }[] },
  ) => {
    for (const leaf of leaves.list) if (leaf.groupId === groupId) visit(leaves.kind, leaf.id);
    for (const below of groups.list) if (below.parentId === groupId) visit(groups.kind, below.id);
  };

  const follow: { [K in PartKind]: (part: PartRecords[K]) => void } = {
    trait: (trait) => {
      visitUses(readChipTexts('trait', trait), readPins('trait', trait));
      visitRows(trait.modifiers);
    },
    traitGroup: (group) => {
      visitUses(readChipTexts('traitGroup', group));
      visitInside(group.id, { kind: 'trait', list: traits }, { kind: 'traitGroup', list: traitGroups });
    },
    stat: (stat) => visitUses(readChipTexts('stat', stat), readPins('stat', stat)),
    statGroup: (group) => {
      visitUses(readChipTexts('statGroup', group));
      visitInside(group.id, { kind: 'stat', list: stats }, { kind: 'statGroup', list: statGroups });
    },
    placeholder: (placeholder) => {
      visitUses(placeholderValueTexts(placeholder), readPins('placeholder', placeholder));
      if (placeholder.blueprintId) visit('placeholder', placeholder.blueprintId);
    },
  };

  for (const item of kept) {
    seen = new Set();
    ownStats = idsOf('entries' in item ? [] : item.stats ?? []);
    item.placeholders?.forEach(follow.placeholder);
    if ('entries' in item) {
      visitUses(bookTexts(item));
      continue;
    }
    // An Override's Blueprint side is a snapshot, not a use, so each Link's Pins are read from the side it sets.
    visitUses(readChipTexts('entity', item), readPins('entity', { ...item, traitLinks: undefined, statLinks: undefined }));
    item.traits?.forEach((trait) => visitRows(trait.modifiers));
    for (const link of item.traitLinks ?? []) {
      visit(link.kind === 'group' ? 'traitGroup' : 'trait', link.originalId);
      for (const fields of Object.values(link.overrides ?? {})) {
        visitRows(fields.modifiers?.value);
        visitUses([], fields.placeholderPins?.value);
      }
    }
    for (const link of item.statLinks ?? []) {
      visit(link.kind === 'group' ? 'statGroup' : 'stat', link.originalId);
      for (const fields of Object.values(link.overrides ?? {})) {
        visitUses([], fields.descriptors?.value.flatMap((band) => band.placeholderPins ?? []));
      }
    }
  }
  return found;
}
