// The exact text of the Placeholder page: each type, each Pin source, a parent's weights and a Blueprint Copy.
import { describe, expect, it } from 'vitest';
import { encodePlaceholderToken } from '@/lib/placeholders';
import type { Placeholder, PlaceholderPin } from '@/types';
import { buildWorldIndex } from '../worldIndex';
import type { WorldIndexInput } from './worldLists';

const chip = (id: string) => encodePlaceholderToken({ id, mode: 'world', placementId: `p-${id}` });
const value = (id: string, text: string, pins?: PlaceholderPin[]) => ({ id, text, ...(pins && { pins }) });
const pin = (placeholderId: string, valueId: string, text = 'old spelling'): PlaceholderPin => ({ placeholderId, value: text, valueId });

const world = (over: Partial<WorldIndexInput>): WorldIndexInput => ({
  worldOverview: { name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
  stats: [], locations: [], entities: [], traits: [], dictionaries: [], ...over,
});

const pageOf = (input: WorldIndexInput, id: string): string =>
  buildWorldIndex(input).sectionsOf({ kind: 'world', worldKind: 'placeholder', id, name: id }).map((section) => section.markdown).join('\n\n');

const SKY: Placeholder = { id: 'sky', name: 'Sky', values: [value('grey', 'grey'), value('red', 'red')] };
const PINS_NONE = 'Pins: none';

describe('a placeholder of each type', () => {
  it('reads a Variable, which has no weight', () => {
    const tide: Placeholder = { id: 'tide', name: 'Tide', values: [value('low', 'low')] };
    expect(pageOf(world({ placeholders: [tide] }), 'tide')).toBe(
      `# Tide\n\nPlaceholder\n\n### Details\nType: Variable\n\n**Values:**\n- "low", ${PINS_NONE}\n\n### Pins\nNothing pins it.`,
    );
  });

  it('reads a Wildcard with each weight, and what each value pins', () => {
    const hue: Placeholder = { id: 'hue', name: 'Hue', values: [value('blue', 'blue', [pin('sky', 'grey')]), value('gold', 'gold')], weights: { blue: 3 } };
    expect(pageOf(world({ placeholders: [hue, SKY] }), 'hue')).toBe(
      '# Hue\n\nPlaceholder\n\n### Details\nType: Wildcard\n\n**Values:**\n- "blue" (weight 3), Pins:\n  - Sky = "grey"\n- "gold" (weight 1), Pins: none'
      + '\n\n### Pins\nNothing pins it.',
    );
  });

  it('reads an Object, which has no weight', () => {
    const kit: Placeholder = { id: 'kit', name: 'Kit', roll: false, values: [value('a', 'rope'), value('b', 'lamp')] };
    expect(pageOf(world({ placeholders: [kit] }), 'kit')).toBe(
      `# Kit\n\nPlaceholder\n\n### Details\nType: Object\n\n**Values:**\n- "rope", ${PINS_NONE}\n- "lamp", ${PINS_NONE}\n\n### Pins\nNothing pins it.`,
    );
  });

  it('prints every value in full, a long one and one with later lines', () => {
    const values = Array.from({ length: 25 }, (_, at) => value(`v${at}`, at === 0 ? `first\nsecond ${'x'.repeat(200)}` : `n${at}`));
    const page = pageOf(world({ placeholders: [{ id: 'many', name: 'Many', roll: false, values }] }), 'many');
    expect(page).toContain(`- "first\n  second ${'x'.repeat(200)}", ${PINS_NONE}`);
    expect(page).toContain('- "n24", Pins: none');
    expect(page).not.toContain('more value');
  });

  it('names a nested placeholder by its path, and its owner on the kind line', () => {
    const eyes: Placeholder = { id: 'eyes', name: 'Eyes', ownerId: 'look', values: [value('v', 'green')] };
    const look: Placeholder = { id: 'look', name: 'Look', values: [value('c', chip('eyes'))] };
    expect(pageOf(world({ placeholders: [look, eyes] }), 'eyes')).toContain('# Look › Eyes\n\nPlaceholder of Look\n\n');
    expect(pageOf(world({ entities: [{ id: 'mara', name: 'Mara', placeholders: [look, eyes] }] }), 'eyes'))
      .toContain('# Look › Eyes\n\nPlaceholder of Mara\n\n');
  });
});

describe('the weights a parent sets on a shared placeholder', () => {
  const hue: Placeholder = { id: 'hue', name: 'Hue', values: [value('r', 'red'), value('b', 'blue')], weights: { b: 2 } };
  const gem: Placeholder = { id: 'gem', name: 'Gem', values: [value('held', chip('hue'))], sharedWeights: { held: { r: 0 } } };
  const input = world({ placeholders: [gem, hue] });

  it('are on the shared one’s page, beside its own', () => {
    expect(pageOf(input, 'hue')).toBe(
      `# Hue\n\nPlaceholder\n\n### Details\nType: Wildcard\n\n**Values:**\n- "red" (weight 1), ${PINS_NONE}\n- "blue" (weight 2), ${PINS_NONE}`
      + '\n\n**Weights set by a parent:**\n- Under Gem: "red" weight 0, "blue" weight 2\n\n### Pins\nNothing pins it.',
    );
  });

  it('are on the parent’s page', () => {
    expect(pageOf(input, 'gem')).toContain('**Weights it sets:**\n- On Hue: "red" weight 0, "blue" weight 2');
  });

  it('reach a Blueprint Copy of it', () => {
    const copy: Placeholder = { id: 'copy', name: 'Hue', blueprintId: 'hue', values: [] };
    const page = pageOf(world({ placeholders: [gem, hue], entities: [{ id: 'mara', name: 'Mara', placeholders: [copy] }] }), 'copy');
    expect(page).toContain('- Under Gem: "red" weight 0, "blue" weight 2');
  });
});

describe('each Pin source', () => {
  const sky = [pin('sky', 'red')];
  const flags: Placeholder = { id: 'flags', name: 'Flags', values: [value('up', 'up', sky)] };
  const input = world({
    placeholders: [SKY, flags],
    stats: [{ id: 'grit', name: 'Grit', type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [{ id: 'd1', threshold: 20, description: 'Low.', placeholderPins: sky }] }],
    locations: [{ id: 'fen', name: 'Fen', placeholderPins: sky }],
    traits: [{ id: 'sworn', name: 'Sworn', modifiers: [], placeholderPins: sky }],
    entities: [{ id: 'mara', name: 'Mara', traits: [{ id: 'shy', name: 'Shy', modifiers: [], placeholderPins: sky }] }],
    options: [{ id: 'war', name: 'War', type: 'boolean', shownToPlayer: true, midGame: false, default: false, onPins: sky }],
  });

  it('is listed under Pins with the value it holds, strongest first', () => {
    expect(pageOf(input, 'sky').split('### Pins\n')[1]).toBe([
      '- Stat Grit from 20 of 100: "red"',
      '- Location Fen: "red"',
      '- Trait Shy of Mara: "red"',
      '- Trait Sworn: "red"',
      '- World Option War: On: "red"',
      '- Placeholder Flags value "up": "red"',
    ].join('\n'));
  });

  it('cuts a long list with a count', () => {
    const locations = Array.from({ length: 32 }, (_, at) => ({ id: `l${at}`, name: `L${at}`, placeholderPins: sky }));
    const list = pageOf(world({ placeholders: [SKY], locations }), 'sky').split('### Pins\n')[1].split('\n');
    expect(list).toHaveLength(31);
    expect(list.at(-1)).toBe('- and 2 more');
  });
});

describe('a Blueprint Copy', () => {
  const garb: Placeholder = { id: 'garb', name: 'Garb', groupId: 'bp', values: [value('robe', 'robe'), value('mail', 'mail'), value('rags', 'rags')] };
  const copyFor = (id: string): Placeholder => ({
    id, name: 'Garb', blueprintId: 'garb', values: [],
    valueOverrides: { robe: { text: { value: 'silk robe', blueprint: 'robe' } }, rags: { removed: true } },
  });
  const blueprintTrait = (id: string, name: string, valueId: string) => ({ id, name, modifiers: [], placeholderPins: [pin('garb', valueId)] });
  const link = (originalId: string, name: string) => ({ id: `l-${originalId}`, originalId, kind: 'trait' as const, originalName: name, groupId: null });
  const input = world({
    placeholderGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    placeholders: [garb],
    traits: [blueprintTrait('monk', 'Monk', 'robe'), blueprintTrait('guard', 'Guard', 'mail'), blueprintTrait('poor', 'Poor', 'rags')],
    entities: [
      { id: 'mara', name: 'Mara', placeholders: [copyFor('mara-garb')], traitLinks: [link('monk', 'Monk'), link('poor', 'Poor')] },
      { id: 'bram', name: 'Bram', placeholders: [copyFor('bram-garb')], traitLinks: [link('guard', 'Guard')] },
      { id: 'pia', name: 'Pia', persona: true, placeholders: [copyFor('pia-garb')] },
    ],
  });

  it('lists the Blueprint pins that reach its owner, with the value the Copy reads', () => {
    expect(pageOf(input, 'mara-garb')).toBe(
      '# Garb\n\nPlaceholder of Mara\n\n### Details\nType: Wildcard · Copy of: Garb\n\n**Values:**\n- "silk robe" (weight 1), Pins: none\n- "mail" (weight 1), Pins: none'
      + '\n\n### Pins\n- Trait Monk (on the Blueprint): "silk robe"',
    );
    expect(pageOf(input, 'bram-garb').split('### Pins\n')[1]).toBe('- Trait Guard (on the Blueprint): "mail"');
  });

  it('lists a world trait the player can pick on a Persona’s Copy, and none for a removed value', () => {
    expect(pageOf(input, 'pia-garb').split('### Pins\n')[1].split('\n').sort()).toEqual([
      '- Trait Guard (on the Blueprint): "mail"',
      '- Trait Monk (on the Blueprint): "silk robe"',
    ]);
  });

  it('lists a Blueprint stat’s band pin that reaches a linked stat', () => {
    const band = { id: 'low', threshold: 10, description: 'Low.', placeholderPins: [pin('garb', 'mail')] };
    const page = pageOf(world({
      placeholderGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
      statGroups: [{ id: 'sbp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
      placeholders: [garb],
      stats: [{ id: 'nerve', name: 'Nerve', type: 'number', description: '', min: 0, max: 100, regen: 0, groupId: 'sbp', descriptors: [band] }],
      entities: [
        { id: 'mara', name: 'Mara', placeholders: [copyFor('mara-garb')], statLinks: [{ id: 'sl', originalId: 'nerve', kind: 'stat', originalName: 'Nerve', groupId: null }] },
        { id: 'bram', name: 'Bram', placeholders: [copyFor('bram-garb')] },
      ],
    }), 'mara-garb');
    expect(page.split('### Pins\n')[1]).toBe('- Stat Nerve of Mara from 10 of 100 (on the Blueprint): "mail"');
  });

  it('lists a pin aimed at the Copy itself once', () => {
    const direct = { id: 'vow', name: 'Vow', modifiers: [], placeholderPins: [pin('mara-garb', 'mail')] };
    const page = pageOf(world({
      placeholderGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
      placeholders: [garb],
      traits: [direct, blueprintTrait('monk', 'Monk', 'robe')],
      entities: [{ id: 'mara', name: 'Mara', placeholders: [copyFor('mara-garb')], traitLinks: [link('vow', 'Vow'), link('monk', 'Monk')] }],
    }), 'mara-garb');
    expect(page.split('### Pins\n')[1]).toBe('- Trait Vow: "mail"\n- Trait Monk (on the Blueprint): "silk robe"');
  });

  it('keeps the pins on the Blueprint’s own page', () => {
    expect(pageOf(input, 'garb').split('### Pins\n')[1]).toBe('- Trait Monk: "robe"\n- Trait Guard: "mail"\n- Trait Poor: "rags"');
  });

  it('names a nested original on the owner’s page', () => {
    const eyes: Placeholder = { id: 'eyes', name: 'Eyes', ownerId: 'look', values: [value('g', 'green')] };
    const look: Placeholder = { id: 'look', name: 'Look', values: [value('c', chip('eyes'))] };
    const index = buildWorldIndex(world({
      placeholders: [look, eyes],
      entities: [{ id: 'mara', name: 'Mara', placeholders: [{ id: 'mara-eyes', name: 'Eyes', blueprintId: 'eyes', values: [] }] }],
    }));
    const page = index.sectionsOf({ kind: 'world', worldKind: 'entity', id: 'mara', name: 'Mara' }).map((section) => section.markdown).join('\n');
    expect(page).toContain('- Eyes (Variable, copy of Look › Eyes): "green"');
  });
});
