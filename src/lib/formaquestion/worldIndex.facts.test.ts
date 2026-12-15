import { describe, expect, it } from 'vitest';
import { encodePlaceholderToken } from '@/lib/placeholders';
import type { Entity, Item, Placeholder, RegenUnit, Stat } from '@/types';
import type { WorldItemKind } from './helpWorldSource';
import { buildWorldIndex } from './worldIndex';
import type { WorldIndexInput } from './worldKinds/worldLists';

// The exact text of the facts an owner's page states: its placeholders, regen, stacking, and names with chips.

const world = (patch: Partial<WorldIndexInput> = {}): WorldIndexInput => ({
  worldOverview: { name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
  stats: [], locations: [], entities: [], traits: [], dictionaries: [], items: [], ...patch,
});
const stat = (patch: Partial<Stat> = {}): Stat =>
  ({ id: 'grit', name: 'Grit', type: 'number', description: 'How long you hold on.', min: 0, max: 100, value: 40, regen: 0, descriptors: [], ...patch });
const ring = (patch: Partial<Item> = {}): Item => ({ id: 'ring', name: 'Ring', modifiers: [], equipRequires: [], ...patch });
const chip = (id: string) => encodePlaceholderToken({ id, mode: 'world', placementId: 'p1' });
const value = (id: string, text = id) => ({ id, text });

/** The item's sections: one entry per section of its page. */
const pageOf = (input: WorldIndexInput, worldKind: WorldItemKind, id: string) =>
  buildWorldIndex(input).sectionsOf({ kind: 'world', worldKind, id, name: id }).map((section) => section.markdown);

describe('an owner’s placeholders', () => {
  const placeholderLines = (placeholders: Placeholder[], rest: Partial<WorldIndexInput> = {}) =>
    pageOf(world({ items: [ring({ placeholders })], ...rest }), 'item', 'ring').join('\n\n').split('### Placeholders\n')[1].split('\n');

  it('prints a filled item as one section, its placeholders with type, values and weights', () => {
    const filled = ring({
      name: `Ring of ${chip('gem')}`, value: 10, currencyId: 'goats', bound: true, playerDescription: `Set with ${chip('gem')}.`,
      modifiers: [{ id: 'm1', kind: 'stat', when: 'equipped', statId: 'grit', facet: 'value', amount: 5 }],
      scripts: [{ id: 's1', timing: 'before', code: `say('${chip('gem')}');` }],
      placeholders: [
        { id: 'gem', name: 'Gem', values: [value('v1', 'ruby'), value('v2', 'opal'), value('v3', 'glass')], weights: { v1: 3, v3: 0 } },
        { id: 'band', name: 'Band', roll: false, values: [value('v4', 'gold'), value('v5', `a ${chip('gem')} inlay`)] },
        { id: 'maker', name: 'Maker', values: [value('v6', 'Oda')] },
        { id: 'mark', name: 'Mark', values: [] },
      ],
    });
    const input = world({ items: [filled], stats: [stat()], currencies: [{ id: 'goats', name: 'Goats', backing: { kind: 'name' } }] });
    expect(pageOf(input, 'item', 'ring')).toEqual([[
      '# Ring of {Gem}', '',
      'Item', '',
      '### Profile', '**Starting holders:**', 'Nothing holds it at the start.', '',
      '### Descriptions', '**Player Description:** Set with {Gem}.', '',
      '### Properties', 'Value: 10 Goats · Stackable · Bound · Slots: none', '',
      '### Modifiers', '- While Equipped: Grit (value) +5', '',
      '### Requirements', '**Equip Requirements:** none', '',
      '### Scripts', '**Script (before):**', '```js', "say('{Gem}');", '```', '',
      '### Placeholders',
      '- Gem (Wildcard): "ruby" (weight 3), "opal" (weight 1), "glass" (weight 0)',
      '- Band (Object): "gold", "a {Gem} inlay"',
      '- Maker (Variable): "Oda"',
      '- Mark (Wildcard): no values',
    ].join('\n')]);
  });

  it('prints None for an item and an entity with no placeholders', () => {
    const none = '# Ring\n\nItem\n\n### Profile\n**Starting holders:**\nNothing holds it at the start.\n\n### Properties\nStackable · Slots: none\n\n### Modifiers\nNone\n\n### Requirements\n**Equip Requirements:** none\n\n### Placeholders\nNone';
    expect(pageOf(world({ items: [ring()] }), 'item', 'ring')).toEqual([none]);
    expect(pageOf(world({ items: [ring({ placeholders: [] })] }), 'item', 'ring')).toEqual([none]);
    expect(pageOf(world({ entities: [{ id: 'mara', name: 'Mara' }] }), 'entity', 'mara')).toEqual(['# Mara\n\nEntity\n\n### Profile\nPersona: Cast\n\n### Items\n**Starting Items:** none\n\n### Presence\nOn Map: Always\n\n**Enabled:** none\n\n### Placeholders\nNone']);
  });

  it('lists an entity’s placeholders, a nested one by its path', () => {
    const entity: Entity = {
      id: 'mara', name: 'Mara', placeholders: [
        { id: 'kin', name: 'Kin', roll: false, values: [value('v1', chip('name')), value('v2', 'a cousin')] },
        { id: 'name', name: 'Name', ownerId: 'kin', values: [value('v3', 'Oda')] },
      ],
    };
    expect(pageOf(world({ entities: [entity] }), 'entity', 'mara')).toEqual([
      '# Mara\n\nEntity\n\n### Profile\nPersona: Cast\n\n### Items\n**Starting Items:** none\n\n### Presence\nOn Map: Always\n\n**Enabled:** none\n\n### Placeholders\n- Kin (Object): "{Name}", "a cousin"\n- Kin › Name (Variable): "Oda"',
    ]);
  });

  it('prints the values a Blueprint Copy reads, not the list it stores', () => {
    const garb: Placeholder = { id: 'garb', name: 'Garb', groupId: 'bp', values: [value('v1', 'robe'), value('v2', 'mail'), value('v3', 'rags')], weights: { v1: 2 } };
    const copy: Placeholder = {
      id: 'copy', name: 'Garb', blueprintId: 'garb', values: [value('own', 'apron')],
      valueOverrides: { v2: { weight: { value: 5, blueprint: 1 } }, v3: { removed: true } },
    };
    expect(pageOf(world({ placeholders: [garb], entities: [{ id: 'mara', name: 'Mara', placeholders: [copy] }] }), 'entity', 'mara')).toEqual([
      '# Mara\n\nEntity\n\n### Profile\nPersona: Cast\n\n### Items\n**Starting Items:** none\n\n### Presence\nOn Map: Always\n\n**Enabled:** none\n\n### Placeholders\n- Garb (Wildcard): "robe" (weight 2), "mail" (weight 5), "apron" (weight 1)',
    ]);
  });

  it('cuts a long value list with a count', () => {
    const line = (count: number) =>
      placeholderLines([{ id: 'a', name: 'A', roll: false, values: Array.from({ length: count }, (_, at) => value(`n${at}`)) }])[0];
    const first20 = Array.from({ length: 20 }, (_, at) => `"n${at}"`).join(', ');
    expect(line(20)).toBe(`- A (Object): ${first20}`);
    expect(line(21)).toBe(`- A (Object): ${first20}, and 1 more value`);
    expect(line(23)).toBe(`- A (Object): ${first20}, and 3 more values`);
  });

  it('cuts a long placeholder list with a count', () => {
    const list = (count: number) => placeholderLines(Array.from({ length: count }, (_, at) => ({ id: `p${at}`, name: `P${at}`, values: [value('x')] })));
    expect(list(30)).toHaveLength(30);
    expect(list(32).slice(-2)).toEqual(['- P29 (Variable): "x"', '- and 2 more placeholders']);
  });

  it('cuts one value at its first line or at 160 characters, never inside an emoji', () => {
    const shown = (text: string) => placeholderLines([{ id: 'a', name: 'A', values: [value('v', text)] }]);
    expect(shown('x'.repeat(160))).toEqual([`- A (Variable): "${'x'.repeat(160)}"`]);
    expect(shown('🦊'.repeat(161))).toEqual([`- A (Variable): "${'🦊'.repeat(160)} …"`]);
    expect(shown('# One\n## Two')).toEqual(['- A (Variable): "# One …"']);
  });

  describe('a shared placeholder its parent weights', () => {
    const hue: Placeholder = { id: 'hue', name: 'Hue', values: [value('r', 'red'), value('b', 'blue')], weights: { r: 4 } };
    const gem = (sharedWeights?: Placeholder['sharedWeights']): Placeholder =>
      ({ id: 'gem', name: 'Gem', values: [value('held', chip('hue'))], ...(sharedWeights && { sharedWeights }) });
    const own = '- Hue (Wildcard): "red" (weight 4), "blue" (weight 1)';
    const byParent = '- Hue (Wildcard, weights set by its parent): "red", "blue"';

    it('says so and prints no weights', () => {
      expect(placeholderLines([gem(), hue])[1]).toBe(own);
      expect(placeholderLines([gem({ held: { r: 0 } }), hue])[1]).toBe(byParent);
    });

    it('reads a parent outside the owner', () => {
      expect(placeholderLines([hue], { placeholders: [gem({ held: { r: 0 } })] })).toEqual([byParent]);
    });

    it('marks an entity’s Copy of the weighted placeholder', () => {
      const copy: Placeholder = { id: 'copy', name: 'Hue', blueprintId: 'hue', values: [] };
      const mara: Entity = { id: 'mara', name: 'Mara', placeholders: [copy] };
      const maraOf = (parent: Placeholder) => pageOf(world({ placeholders: [parent, hue], entities: [mara] }), 'entity', 'mara')[0];
      expect(maraOf(gem())).toBe(`# Mara\n\nEntity\n\n### Profile\nPersona: Cast\n\n### Items\n**Starting Items:** none\n\n### Presence\nOn Map: Always\n\n**Enabled:** none\n\n### Placeholders\n${own}`);
      expect(maraOf(gem({ held: { r: 0 } }))).toBe(`# Mara\n\nEntity\n\n### Profile\nPersona: Cast\n\n### Items\n**Starting Items:** none\n\n### Presence\nOn Map: Always\n\n**Enabled:** none\n\n### Placeholders\n${byParent}`);
    });

    it('ignores weights on a value the parent no longer has', () => {
      expect(placeholderLines([gem({ gone: { r: 0 } }), hue])[1]).toBe(own);
    });

    it('ignores a key whose middle step is gone', () => {
      expect(placeholderLines([gem({ 'held/gone': { r: 0 }, 'held/gone/hue': { r: 0 } }), hue])[1]).toBe(own);
    });

    it('marks the placeholder a deeper key names, not the one above it', () => {
      const tone: Placeholder = { id: 'tone', name: 'Tone', values: [value('d', 'dark'), value('l', 'light')] };
      const holder = { ...hue, values: [value('r', chip('tone')), value('b', 'blue')] };
      expect(placeholderLines([gem({ 'held/tone': { d: 0 } }), holder, tone]).slice(1)).toEqual([
        '- Hue (Wildcard): "{Tone}" (weight 4), "blue" (weight 1)',
        '- Tone (Wildcard, weights set by its parent): "dark", "light"',
      ]);
    });
  });
});

describe('a stat’s regen', () => {
  const page = (regen: number, regenUnit?: RegenUnit) => pageOf(world({ stats: [stat({ regen, regenUnit })] }), 'stat', 'grit');

  it.each<[RegenUnit | undefined, number, string]>([
    ['minutes', 120, 'Regen: 2 per minute'],
    ['hours', 2, 'Regen: 2 per hour'],
    ['days', 1 / 24, 'Regen: 1 per day'],
    ['weeks', -3 / 168, 'Regen: -3 per week'],
    [undefined, 5, 'Regen: 5 per hour'],
  ])('set in %s reads as the author set it', (regenUnit, regen, shown) => {
    expect(page(regen, regenUnit)).toEqual([`# Grit\n\nStat\n\n### Details\nType: number · Min: 0 · Max: 100 · Base Value: 40 · ${shown} · Don't Increase: off · Don't Increase Max: off · Don't Decrease: off · Don't Decrease Max: off\n\n**Description:** How long you hold on.\n\n**Enabled:** none`]);
  });

  it('prints nothing for a stat with none', () => {
    expect(page(0)).toEqual(['# Grit\n\nStat\n\n### Details\nType: number · Min: 0 · Max: 100 · Base Value: 40 · Don\'t Increase: off · Don\'t Increase Max: off · Don\'t Decrease: off · Don\'t Decrease Max: off\n\n**Description:** How long you hold on.\n\n**Enabled:** none']);
  });
});

describe('an item’s stacking', () => {
  it.each<[string, Partial<Item>, string]>([
    ['no stored value', {}, 'Stackable'],
    ['stacking on', { stackable: true }, 'Stackable'],
    ['stacking off', { stackable: false }, 'Not stackable'],
    ['one use', { uses: 1 }, 'Stackable · Uses: 1'],
    ['two uses and stacking on', { uses: 2, stackable: true }, 'Not stackable · Uses: 2'],
  ])('with %s', (_name, patch, shown) => {
    const [page] = pageOf(world({ items: [ring(patch)] }), 'item', 'ring');
    expect(page.split('### Properties\n')[1].split('\n')[0].split(' · When Empty')[0].replace(' · Slots: none', '')).toBe(shown);
  });
});

describe('a name that holds a placeholder', () => {
  const town = chip('town');
  const input = world({
    placeholders: [{ id: 'town', name: 'Town', values: [value('v1', 'Ashford')] }],
    stats: [stat({ name: `${town} Grit` })],
    traits: [{ id: 'brave', name: `${town} Brave`, modifiers: [{ id: 'r0', kind: 'stat', statId: 'grit', facet: 'value', amount: 5 }] }],
    locations: [{ id: 'gate', name: `${town} Gate` }],
    entities: [{
      id: 'mara', name: `${town} Mara`, aliases: [town], knownIn: ['gate'],
      stats: [stat({ id: 'trust', name: `${town} Trust` })], traits: [{ id: 'shy', name: `${town} Shy`, modifiers: [] }],
    }],
    items: [ring({ name: `${town} Ring`, uses: 1, whenEmpty: { kind: 'becomes', itemId: 'ring' }, modifiers: [{ id: 'm1', kind: 'effect', when: 'used', effectId: 'poison' }] })],
    effects: [{ id: 'poison', name: `${town} Poison`, description: '', duration: { kind: 'permanent' }, modifiers: [] }],
    dictionaries: [{ id: 'book', name: `${town} Lore`, entries: [{ id: 'pact', name: '', key: [`${town} pact`], value: 'An oath.' }] }],
    scripts: [{ id: 'bell', name: `${town} Bell`, timing: 'start', code: 'ringBell();' }],
    tools: [{ id: 'roll', name: `${town} Roll`, description: '', params: [], emptyResult: '', offeredTo: [], handler: { kind: 'template', body: 'Fate.' } }],
    options: [{ id: 'flag', name: `${town} Flag`, type: 'boolean', shownToPlayer: true, midGame: false, default: false }],
  });
  const index = buildWorldIndex(input);
  const { lines, sections } = index.pickList();

  it('reads as {Name} in every pick line and source name', () => {
    expect(lines).toEqual([
      'Entity › {Town} Mara', 'Stat › {Town} Mara › {Town} Trust', 'Trait › {Town} Mara › {Town} Shy',
      'Location › {Town} Gate', 'Item › {Town} Ring', 'Effect › {Town} Poison', 'Placeholder › Town', 'Trait › {Town} Brave', 'World Option › {Town} Flag', 'Stat › {Town} Grit',
      'Script › {Town} Bell', 'Tool › {Town} Roll', 'Dictionary › {Town} Lore', 'Dictionary Entry › {Town} Lore › {Town} pact',
      'World › World Details', 'Items › Equipment',
    ]);
    expect(sections.flat().map((section) => index.sourceOf(section)?.name)).toEqual([
      '{Town} Mara', '{Town} Trust', '{Town} Shy', '{Town} Gate', '{Town} Ring', '{Town} Poison', 'Town', '{Town} Brave', '{Town} Flag', '{Town} Grit', '{Town} Bell', '{Town} Roll', '{Town} Lore', '{Town} pact',
      'World Details', 'Equipment',
    ]);
  });

  it('reads as {Name} in every title, owner line and reference', () => {
    expect(sections.flat().map((section) => section.markdown).join('\n')).not.toMatch(/\{\{|ph:/);
    // The two shared pages have fixed titles.
    const named = sections.flat().filter((section) => !['details', 'equipment'].includes(index.sourceOf(section)!.worldKind));
    expect(named.map((section) => section.markdown.split('\n')[0]).filter((title) => !title.startsWith('# {Town} '))).toEqual(['# Town']);
    expect(pageOf(input, 'stat', 'trust')[0]).toContain('Stat of {Town} Mara');
    expect(pageOf(input, 'trait', 'brave')[0]).toContain('- {Town} Grit: +5');
    expect(pageOf(input, 'item', 'ring')[0]).toContain('When Empty: Becomes {Town} Ring');
    expect(pageOf(input, 'item', 'ring')[0]).toContain('Effect {Town} Poison');
    expect(pageOf(input, 'entity', 'mara')[0]).toContain('**Known In:** {Town} Gate');
    expect(pageOf(input, 'dictionary', 'pact')[0]).toContain('Entry in {Town} Lore');
  });
});
