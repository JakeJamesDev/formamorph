import { describe, expect, it, vi } from 'vitest';
import { i18n } from '@/i18n/instance';
import { chipFieldWorld } from '@/test/chipFieldWorld';
import { phValues } from '@/test/placeholderValues';
import { applyRuleFix, chipBearingTexts, runRules, type RuleWorld } from './testBench/rules';
import { readChipTexts, takesChips } from './chipFields';
import { allPlaceholders } from './placeholderHomes';
import { commitPlaceholderDrop } from './placeholderTree';
import { directChipTargets, encodePlaceholderToken, remapPlaceholderIds } from './placeholders';
import type { Placeholder } from '@/types';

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

  it('answers that a regex entry’s keywords take no chip', () => {
    const [plain, regex] = chipFieldWorld().world.dictionaries![0].entries;
    expect(takesChips('entry', 'key.*', plain)).toBe(true);
    expect(takesChips('entry', 'key.*', regex)).toBe(false);
    expect(takesChips('entry', 'value', regex)).toBe(true);
    expect(takesChips('item', 'kind')).toBe(false);
  });
});
