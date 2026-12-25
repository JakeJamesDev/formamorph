import { describe, expect, it, vi } from 'vitest';
import { i18n } from '@/i18n/instance';
import { chipFieldWorld } from '@/test/chipFieldWorld';
import { phValues } from '@/test/placeholderValues';
import { applyRuleFix, chipBearingTexts, runRules, type RuleWorld } from './testBench/rules';
import { readChipTexts, readPins, takesChips } from './chipFields';
import { dropEntityBlueprintChips } from './blueprintChips';
import { duplicateEntityNode } from './entityGroupTree';
import { duplicateItem } from './items';
import {
  adoptBookPlaceholders, adoptEntityPlaceholders, allPlaceholders, repointLinked, repointRecord,
} from './placeholderHomes';
import { commitPlaceholderDrop } from './placeholderTree';
import { directChipTargets, encodePlaceholderToken, remapPlaceholderIds } from './placeholders';
import type { Entity, Placeholder } from '@/types';

const ids = (world: RuleWorld) => new Set(allPlaceholders(world).map((p) => p.id));
const found = (world: RuleWorld, rule: string) => runRules(world).filter((f) => f.ruleId === rule);
const token = (id: string) => encodePlaceholderToken({ id, mode: 'world', placementId: `again ${id}` });

/** The world without one placeholder, as an earlier Fix would have left it. */
const without = (world: RuleWorld, id: string): RuleWorld => ({ ...world, placeholders: (world.placeholders ?? []).filter((p) => p.id !== id) });

describe('World Doctor over every Chip Field', () => {
  const shared = chipFieldWorld();
  const { texts, values, pinTexts, snapshots } = shared;
  const unused: Placeholder = { id: 'loose', name: 'Loose', values: phValues(['a']) };
  const world: RuleWorld = { ...shared.world, placeholders: [...(shared.world.placeholders ?? []), unused] };
  const kept = ids(applyRuleFix(world, 'placeholder-unused'));

  it.each([...texts, ...values, ...pinTexts])('Fix keeps the placeholder that only $field uses', ({ id }) => {
    expect(kept.has(id)).toBe(true);
  });

  it('Fix still deletes a placeholder nothing uses', () => {
    expect(kept.has('loose')).toBe(false);
  });

  it.each(snapshots)('Fix does not count the Blueprint snapshot at $field', ({ id }) => {
    expect(kept.has(id)).toBe(false);
  });

  it.each(texts)('reports a dead chip in $field once', ({ id }) => {
    const broken = without(shared.world, id);
    expect(found(broken, 'chip-unknown-placeholder')).toHaveLength(1);
    expect(found(broken, 'placeholder-dangling-reference')).toEqual([]);
  });

  it.each(values)('reports a dead chip in $field once, as a dangling value reference', ({ id }) => {
    const broken = without(shared.world, id);
    expect(found(broken, 'placeholder-dangling-reference')).toHaveLength(1);
    expect(found(broken, 'chip-unknown-placeholder')).toEqual([]);
  });

  it('puts the dead chips of an entity’s own stats, stat group and link Override on its one row', () => {
    const broken = ['ph own stat.name', 'ph own stat group.name', 'ph stat link.description'].reduce(without, shared.world);
    const findings = found(broken, 'chip-unknown-placeholder');
    expect(findings.map((f) => f.items.map((i) => [i.section, i.id]))).toEqual([[['entities', 'entity']]]);
  });

  it('refuses a blueprint chip in each text field but the world’s own traits, and in no copy’s value', () => {
    const { world: own, texts: placed, values: inValues } = chipFieldWorld();
    // Every chip re-aimed at the blueprint, so each field's row shows up.
    const aim = Object.fromEntries([...placed, ...inValues].map(({ id }) => [id, 'bp']));
    const aimed = JSON.parse(JSON.stringify(own), (_key, v: unknown) => (typeof v === 'string' ? remapPlaceholderIds(v, aim) : v)) as RuleWorld;
    const rows = new Set(found(aimed, 'blueprint-refused-field').filter((f) => f.message.includes('holds a chip')).map((f) => f.items[0].id));
    expect(rows).toEqual(new Set(['overview', 'entity', 'item', 'harbor', 'fen', 'entry', 'regex', 'stat', 'stat-group', 'own-trait', 'own-trait-group', 'plain']));
  });

  it.each([
    ['a location’s Locked Text', (chip: string) => ({ locations: [{ id: 'harbor', name: 'Harbor', isStarting: true, lockedText: chip }] })],
    ['an entity’s own stat', (chip: string) => ({ entities: [{ id: 'e', name: 'Albus', stats: [{ id: 's', name: 'Oath', type: 'number' as const, description: chip, min: 0, max: 1, regen: 0, descriptors: [] }] }] })],
  ])('checks a dead path and a missing slot in %s', (_field, place) => {
    const named: Placeholder = { id: 'p', name: 'Hue', values: phValues(['red']) };
    const chip = encodePlaceholderToken({ id: 'p', mode: 'world', placementId: 'x', path: [{ kind: 'val', ref: 'gone' }] });
    const slot = encodePlaceholderToken({ id: 'p', mode: 'world', placementId: 'y', path: [{ kind: 'slot', name: 'Trim' }] });
    const base = chipFieldWorld().world;
    const dead: RuleWorld = { ...base, ...place(chip), placeholders: [named] };
    expect(found(dead, 'placeholder-dangling-reference').length).toBeGreaterThan(0);
    const holder: Placeholder = { ...named, values: [{ id: 'v', text: token('leaf') }] };
    const missing: RuleWorld = { ...base, ...place(slot), placeholders: [holder, { id: 'leaf', name: 'Leaf', values: phValues(['a']) }] };
    expect(found(missing, 'placeholder-slot-miss').length).toBeGreaterThan(0);
  });

  it('reads no Catalog text while it walks', () => {
    const t = vi.spyOn(i18n, 't');
    try {
      chipBearingTexts(shared.world);
      expect(t).not.toHaveBeenCalled();
    } finally {
      t.mockRestore();
    }
  });
});

describe('a drop in the Placeholders tree', () => {
  const part: Placeholder = { id: 'part', name: 'Eyes', values: phValues(['green']) };
  const parent: Placeholder = { id: 'parent', name: 'Face', values: phValues(['round']) };
  const loneChip = token('part');
  const reworded = (text: string) => ({ 'v:x': { text: { value: text, blueprint: 'x' } } });
  /** Whether dropping `part` under `parent` takes it as the parent's own, with the world's field texts read as the editor does. */
  const owns = (placeholders: Placeholder[], lockedText = '') => {
    const world: RuleWorld = { ...chipFieldWorld().world, locations: [{ id: 'harbor', name: 'Harbor', lockedText }], entities: [], placeholders };
    const next = commitPlaceholderDrop(placeholders, { targetId: 'part', activeHolderId: null, holderId: 'parent', siblingOrder: ['part'] },
      { placedIds: directChipTargets(chipBearingTexts(world)) });
    return next.find((p) => p.id === 'part')?.ownerId === 'parent';
  };

  it.each([
    ['a field names it', false, [parent, part], loneChip],
    ['nothing names it', true, [parent, part], ''],
    ['only the new parent’s value names it', true, [{ ...parent, values: [{ id: 'v', text: loneChip }] }, part], ''],
    ['only the new parent’s reworded value is that chip', true, [{ ...parent, valueOverrides: reworded(loneChip) }, part], ''],
    ['another row’s reworded value is that chip', false, [parent, part, { id: 'c', name: 'Copy', values: [], valueOverrides: reworded(loneChip) }], ''],
    ['the new parent’s reworded value mixes it with text', false, [{ ...parent, valueOverrides: reworded(`big ${loneChip}`) }, part], ''],
  ])('when %s', (_case, expected, placeholders, lockedText) => {
    expect(owns(placeholders, lockedText)).toBe(expected);
  });
});

describe('the field table', () => {
  it('reads an entity with or without its own traits and stats', () => {
    const entity = chipFieldWorld().world.entities![0];
    const all = directChipTargets(readChipTexts('entity', entity));
    const bare = directChipTargets(readChipTexts('entity', entity, { own: false }));
    expect(all.has('ph own stat.name')).toBe(true);
    expect(bare.has('ph own stat.name')).toBe(false);
  });

  it('reads every Pin of an entity’s own records, Link Overrides included', () => {
    const entity = chipFieldWorld().world.entities![0];
    expect(readPins('entity', entity).map((pin) => pin.placeholderId).sort()).toEqual(
      ['own stat band', 'own trait', 'stat link band', 'trait link'].map((at) => `ph ${at} pin target`));
    expect(readPins('entity', entity, { own: false })).toEqual([]);
  });

  it('answers that a regex entry’s keywords take no chip', () => {
    const [plain, regex] = chipFieldWorld().world.dictionaries![0].entries;
    expect(takesChips('entry', 'key.*', plain)).toBe(true);
    expect(takesChips('entry', 'key.*', regex)).toBe(false);
    expect(takesChips('entry', 'value', regex)).toBe(true);
    expect(takesChips('item', 'kind')).toBe(false);
  });
});

describe('a copy or an import over every Chip Field and Pin', () => {
  /** Every Placeholder the JSON names, in a chip or a Pin. It reads the text, not the field table. */
  const named = (value: unknown) =>
    [...JSON.stringify(value).matchAll(/\{\{ph:([^:}]+):|"placeholderId":"([^"]+)"/g)].map((m) => m[1] ?? m[2]);
  const { world } = chipFieldWorld();
  const [entity] = world.entities!;
  const [book] = world.dictionaries!;
  const copy = entity.placeholders![0];
  const shared = world.placeholders!.filter((p) => p.id !== 'bp');
  const originals = new Set([copy.id, ...shared.map((p) => p.id)]);
  const owned: Entity = { ...entity, placeholders: [copy, ...shared] };

  /** `after` names as many Placeholders as `before`, none of them an original. */
  const expectRepointed = (before: unknown, after: unknown) => {
    expect(named(after).filter((id) => originals.has(id))).toEqual([]);
    expect(named(after)).toHaveLength(named(before).length);
  };

  it('duplicates a character onto its own Placeholders', () => {
    const { entities } = duplicateEntityNode([], [owned], owned.id);
    expectRepointed(owned, entities[1]);
  });

  it('moves a duplicated Pin to the copy’s value', () => {
    const hue: Placeholder = { id: 'hue', name: 'Hue', values: phValues(['red', 'blue']) };
    const source: Entity = {
      id: 'e', name: 'Albus', placeholders: [hue],
      traits: [{ id: 't', name: 'T', modifiers: [], placeholderPins: [{ placeholderId: 'hue', value: 'an old spelling', valueId: 'v:blue' }] }],
    };
    // The same Pin on a value, and one on a value at a Copy, which holds its Blueprint's value ids.
    const worn: Placeholder = { id: 'worn', name: 'Garb', blueprintId: 'bp', values: [] };
    const face: Placeholder = {
      id: 'face', name: 'Face', values: [{ id: 'v:face', text: 'round', pins: [
        { placeholderId: 'hue', value: 'an old spelling', valueId: 'v:blue' },
        { placeholderId: 'worn', value: 'robe', valueId: 'v:robe' },
      ] }],
    };
    const made = duplicateEntityNode([], [{ ...source, placeholders: [hue, worn, face] }], 'e').entities[1];
    const [def, copied, pinner] = made.placeholders!;
    expect(pinner.values[0].pins).toEqual([
      { placeholderId: def.id, value: 'an old spelling', valueId: def.values[1].id },
      { placeholderId: copied.id, value: 'robe', valueId: 'v:robe' },
    ]);
    expect(made.traits![0].placeholderPins).toEqual([{ placeholderId: def.id, value: 'an old spelling', valueId: def.values[1].id }]);
  });

  it('imports a character onto the imported Placeholders', () => {
    const card: Entity = { ...entity, sharedPlaceholders: shared };
    const { entity: added, toAdd } = adoptEntityPlaceholders(card, []);
    expectRepointed([entity, shared], [added, toAdd]);
  });

  it('imports a dictionary onto the imported Placeholders, regex entries included', () => {
    const file = { ...book, sharedPlaceholders: shared };
    const { book: added, toAdd } = adoptBookPlaceholders(file, []);
    expectRepointed([book, shared], [added, toAdd]);
  });

  it('duplicates an item onto its own Placeholders', () => {
    const item = { ...world.items![0], placeholders: shared };
    expectRepointed(item, duplicateItem([item], item.id).items[1]);
  });

  const moved = Object.fromEntries([...originals].map((id) => [id, `new ${id}`]));

  it('repairs a library copy’s connections, its own Placeholders included', () => {
    const held = { ...owned, placeholders: [copy, ...shared] };
    // The ids of its own Placeholders stay; only what they point at moves.
    expectRepointed(held, repointLinked('entity', held, moved, []));
    const lore = { ...book, placeholders: shared };
    expectRepointed(lore, repointLinked('dictionary', lore, moved, []));
  });

  it('returns the same object when nothing maps', () => {
    const other = { nobody: 'else' };
    expect(repointRecord('entity', entity, other)).toBe(entity);
    expect(repointLinked('entity', owned, other, [])).toBe(owned);
    expect(repointLinked('dictionary', book, other, [])).toBe(book);
  });

  it('drops a Blueprint Chip from Stranger text on import, and keeps the own trait’s and own stat’s', () => {
    const gone = new Set(['ph entity.strangerName', 'ph entity.strangerDescription', 'ph own trait.name', 'ph own stat.name']);
    const { entity: kept, dropped } = dropEntityBlueprintChips(entity, gone);
    expect(dropped).toBe(2);
    expect(named(kept).filter((id) => gone.has(id))).toEqual(['ph own trait.name', 'ph own stat.name']);
  });
});
