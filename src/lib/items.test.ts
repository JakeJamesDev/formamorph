import { describe, expect, it } from 'vitest';
import {
  ITEM_WHEN_LABEL, ITEM_WHEN_PROMPT_LABEL, WHEN_EMPTY_LABEL, WHEN_EMPTY_PROMPT_LABEL,
  blankItem, duplicateItem, itemStackable, itemTraitOptions, itemsInSlot, parseItems, parsePlacements, parseRuntimeItems, wholeCount,
  withoutItemPlacements, withoutSlotRefs,
} from './items';
import type { Item, Placement } from '@/types';

const item = (over: Partial<Item> & { id: string }): Item => ({ ...blankItem(over.id, over.name ?? over.id), ...over });

describe('an item\'s icon through export and import', () => {
  it('keeps a specific icon and None, and leaves Auto absent', () => {
    const exported = JSON.parse(JSON.stringify([item({ id: 'a', icon: 'lantern' }), item({ id: 'b', icon: 'none' }), item({ id: 'c', icon: undefined })]));
    const [specific, none, auto] = parseItems(exported);
    expect(specific.icon).toBe('lantern');
    expect(none.icon).toBe('none');
    expect(auto).not.toHaveProperty('icon');
  });
});

describe('itemStackable', () => {
  it('stacks by default and when switched on', () => {
    expect(itemStackable(item({ id: 'a' }))).toBe(true);
    expect(itemStackable(item({ id: 'a', stackable: true }))).toBe(true);
  });

  it('never stacks an item with Uses 2 or more, whatever the switch says', () => {
    expect(itemStackable(item({ id: 'a', uses: 2, stackable: true }))).toBe(false);
  });

  it('stacks an item with Uses 1', () => {
    expect(itemStackable(item({ id: 'a', uses: 1 }))).toBe(true);
  });

  it('does not stack when switched off', () => {
    expect(itemStackable(item({ id: 'a', stackable: false }))).toBe(false);
  });
});

describe('parseItems', () => {
  it('fills the lists a hand-edited item leaves out and drops records with no id', () => {
    const parsed = parseItems([{ id: 'a', name: 'Lamp' }, { name: 'No Id' }, 'junk']);
    expect(parsed).toEqual([{ id: 'a', name: 'Lamp', modifiers: [], equipRequires: [] }]);
  });

  it('reads a missing list as no items', () => {
    expect(parseItems(undefined)).toEqual([]);
  });

  it('drops a Grant Skill row under a When that acts once, and keeps every other row there', () => {
    const rows = (['equipped', 'owned', 'firstObtain', 'used', undefined] as const)
      .flatMap((when) => [{ id: `g-${when}`, kind: 'skill', skillId: 'spark', when }, { id: `t-${when}`, kind: 'trait', traitId: 'brave', when }]);
    expect(parseItems([{ id: 'wand', name: 'Wand', modifiers: rows }])[0].modifiers.map((row) => row.id)).toEqual([
      'g-equipped', 't-equipped', 'g-owned', 't-owned', 't-firstObtain', 't-used', 't-undefined',
    ]);
  });
});

describe('duplicateItem', () => {
  it('puts a renamed copy right after the source, with fresh ids for it and its rows', () => {
    const source = item({
      id: 'lamp', name: 'Lamp',
      modifiers: [{ id: 'fx', kind: 'stat', statId: 's', facet: 'value', when: 'owned', amount: 1 }, { id: 'tx', kind: 'trait', traitId: 't', when: 'equipped' }],
    });
    const { items, newId } = duplicateItem([source, item({ id: 'key' })], 'lamp');
    expect(items.map((i) => i.name)).toEqual(['Lamp', 'Lamp (Copy)', 'key']);
    const copy = items[1];
    expect(copy.id).toBe(newId);
    expect(newId).not.toBe('lamp');
    expect(copy.modifiers.map((row) => row.id)).not.toContain('fx');
    expect(copy.modifiers.map((row) => row.id)).not.toContain('tx');
    expect(copy.modifiers).toHaveLength(2);
    expect(items[0]).toBe(source);
  });

  it('gives the copy its own placeholders and points its chips at them', () => {
    const source = item({
      id: 'lamp', name: 'Lamp of {{ph:own-color:world:pl1}}',
      placeholders: [{ id: 'own-color', name: 'Color', values: [{ id: 'v1', text: 'brass' }] }],
    });
    const copy = duplicateItem([source], 'lamp').items[1];
    const copiedId = copy.placeholders![0].id;
    expect(copiedId).not.toBe('own-color');
    expect(copy.name).toContain(copiedId);
    expect(copy.name).not.toContain('own-color');
  });

  it('leaves the list as it was for an unknown id', () => {
    const list = [item({ id: 'lamp' })];
    expect(duplicateItem(list, 'nope').items).toEqual(list);
  });
});

describe('slot references', () => {
  const items = [item({ id: 'sword', slotRule: { mode: 'all', slotIds: ['hand', 'off'] } }), item({ id: 'ring', slotRule: { mode: 'either', slotIds: ['finger'] } })];

  it('counts the items that equip into a slot', () => {
    expect(itemsInSlot(items, 'hand')).toBe(1);
    expect(itemsInSlot(items, 'head')).toBe(0);
  });

  it('takes the slot out of the rules that list it, and only those', () => {
    const next = withoutSlotRefs(items, 'hand');
    expect(next[0].slotRule).toEqual({ mode: 'all', slotIds: ['off'] });
    expect(next[1]).toBe(items[1]);
  });

  it('drops a rule left with no slot', () => {
    expect(withoutSlotRefs(items, 'finger')[1]).not.toHaveProperty('slotRule');
  });

  it('keeps the list when no item uses the slot', () => {
    expect(withoutSlotRefs(items, 'head')).toBe(items);
  });
});

describe('withoutItemPlacements', () => {
  const placements: Placement[] = [
    { id: 'p1', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'lamp' } },
    { id: 'p2', where: { kind: 'location', id: 'cellar' }, quantity: 3, source: { kind: 'item', itemId: 'bottle' } },
  ];

  it('drops the placements of a removed item', () => {
    expect(withoutItemPlacements(placements, 'lamp').map((p) => p.id)).toEqual(['p2']);
  });

  it('keeps the list when nothing places the item', () => {
    expect(withoutItemPlacements(placements, 'sword')).toBe(placements);
  });
});

describe('parsePlacements', () => {
  it('drops placements with no item source, so a later item delete never reads a missing source', () => {
    const kept = { id: 'p1', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'lamp' } };
    expect(parsePlacements([kept, { id: 'p2', where: { kind: 'you' }, quantity: 1 }, { id: 'p3', source: { kind: 'table' } }])).toEqual([kept]);
  });

  it('keeps Equipped on an owner placement and drops it at a location', () => {
    const source = { kind: 'item', itemId: 'lamp' };
    const worn = { id: 'p1', where: { kind: 'entity', id: 'e' }, quantity: 1, equipped: true, source };
    const floor = { id: 'p2', where: { kind: 'location', id: 'l' }, quantity: 1, source };
    const [kept, onFloor, junk] = parsePlacements([worn, { ...floor, equipped: true }, { ...worn, id: 'p3', equipped: 'yes' }]);
    expect(kept).toEqual(worn);
    expect(onFloor).toStrictEqual(floor);
    expect('equipped' in junk).toBe(false);
  });
});

describe('wholeCount', () => {
  it('reads a typed whole number, rounds down, and reads blank or junk as none', () => {
    expect(wholeCount('3.7')).toBe(3);
    expect(wholeCount(' ')).toBeUndefined();
    expect(wholeCount('abc')).toBeUndefined();
  });
});

describe('itemTraitOptions', () => {
  it('lists each owner trait once under its owner and leaves out Automatic traits', () => {
    const t = (id: string, mode?: 'alwaysOn' | 'hidden') => ({ id, name: id, modifiers: [], ...(mode && { mode }) });
    const options = itemTraitOptions([
      { id: 'bram', name: 'Bram', traits: [t('brave'), t('fated', 'alwaysOn'), t('veiled', 'hidden')] },
      { id: 'mira', name: 'Mira', traits: [t('brave'), t('sly')] },
      { id: 'tom', name: 'Tom', traits: [t('fated', 'alwaysOn')] },
    ]);
    expect(options.map((o) => [o.name, o.traits.map((x) => x.id)])).toEqual([['Bram', ['brave']], ['Mira', ['sly']]]);
  });
});

describe('the item labels Formaquestion reads', () => {
  it('equal the editor labels in English', () => {
    for (const when of ['equipped', 'owned', 'firstObtain', 'used'] as const) {
      expect(ITEM_WHEN_PROMPT_LABEL[when]).toBe(ITEM_WHEN_LABEL[when]);
    }
    for (const kind of ['stays', 'gone', 'becomes', 'changesState'] as const) {
      expect(WHEN_EMPTY_PROMPT_LABEL[kind]).toBe(WHEN_EMPTY_LABEL[kind]);
    }
  });
});

describe("a runtime item's Slot Rule on load", () => {
  it('keeps each slot id once, drops a non-string one, and keeps no rule left empty', () => {
    expect(parseRuntimeItems([
      { id: 'a', name: 'A', slotRule: { mode: 'either', slotIds: ['off', 'main', 'off', 7] } },
      { id: 'b', name: 'B', slotRule: { mode: 'either', slotIds: [7] } },
    ])).toEqual([{ id: 'a', name: 'A', slotRule: { mode: 'either', slotIds: ['off', 'main'] } }, { id: 'b', name: 'B' }]);
  });
});
