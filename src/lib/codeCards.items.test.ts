import { describe, expect, it } from 'vitest';
import { blankItem } from '@/lib/items';
import { blankSkill } from '@/lib/skills';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { codeCard, type CodeCard } from './codeCards';
import { buildWorldIndex } from './formaquestion/worldIndex';
import type { WorldIndexInput } from './formaquestion/worldKinds/worldLists';
import { statBoxLookups, traitBoxSelf, type CodeCardWorld, type CodeHeldRef } from './codeWorldLookup';
import { cardWorldNames, statBoxAnalysisOptions } from './statCodeBoxOptions';
import { ITEM_SCRIPT_SURFACE, scriptSurface, SKILL_SCRIPT_SURFACE, WORLD_SCRIPT_SURFACE } from './statCodeSurface';
import type { Effect, Entity, GameLocation, Item, Placeholder, Placement, Skill, Slot, Stat, Trait, WorldOption } from '@/types';

const vigor: Stat = { id: 'vigor', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, value: 1, regen: 0, descriptors: [] };
const poisoned: Effect = { id: 'p', name: 'Poisoned', description: '', duration: { kind: 'permanent' }, modifiers: [] };
const brave: Trait = { id: 'brave', name: 'Brave', modifiers: [] };
const slots: Slot[] = [{ id: 'left', name: 'Left Hand' }, { id: 'right', name: 'Right Hand' }, { id: 'bare', name: '' }];
const mara = (extra: Partial<Entity> = {}): Entity => ({ id: 'mara', name: 'Mara', playerDescription: '', aiDescription: '', ...extra }) as Entity;
const cellar = { id: 'cellar', name: 'Cellar' } as GameLocation;
const gold = { id: 'gold', name: 'Gold', backing: { kind: 'name' as const } };
const kit: WorldOption = {
  id: 'kit', name: 'Kit', type: 'choice', default: 'full', shownToPlayer: true, midGame: false,
  values: [{ id: 'full', name: 'Full', placements: [{ id: 'po', where: { kind: 'entity', id: 'mara' }, quantity: 1, source: { kind: 'item', itemId: 'torch' } }] }],
};
const lit: WorldOption = {
  id: 'lit', name: 'Lantern', type: 'boolean', default: false, shownToPlayer: true, midGame: false,
  onPlacements: [{ id: 'pn', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'torch' } }],
};
const placed = (where: Placement['where'], itemId = 'torch'): Placement => ({ id: `${where.kind}-${itemId}`, where, quantity: 1, source: { kind: 'item', itemId } });

/** Every row of an item set. */
const torch: Item = {
  ...blankItem('torch', 'Torch'), playerDescription: 'A pitch torch.', aiDescription: 'Burns.', value: 5, currencyId: 'gold',
  slotRule: { mode: 'either', slotIds: ['left', 'right'] }, uses: 3, whenEmpty: { kind: 'becomes', itemId: 'stick' }, state: 'lit',
  stackable: false, bound: true, equipRequires: [{ all: [{ kind: 'trait', id: 'brave' }] }],
  modifiers: [
    { id: 'r1', kind: 'effect', effectId: 'p', when: 'used' },
    { id: 'r2', kind: 'stat', statId: 'vigor', facet: 'max', amount: 2, when: 'equipped' },
    { id: 'r3', kind: 'skill', skillId: 'bite', when: 'owned' },
    { id: 'r4', kind: 'trait', traitId: 'gone', when: 'firstObtain' },
  ],
};
const stick: Item = blankItem('stick', 'Stick');

/** Every row of a Skill set, and given by every kind of source. */
const bite: Skill = {
  ...blankSkill('Bite'), id: 'bite', description: 'A bite.', aiDescription: 'Bites.', cost: { statId: 'vigor', amount: 3 }, cooldown: 2,
  where: 'combat', successChance: 75, target: 'one', requires: [{ all: [{ kind: 'trait', id: 'brave' }] }],
  rows: [
    { id: 's1', kind: 'stat', statId: 'vigor', facet: 'value', amount: -20, scale: { direction: 'lower', terms: [] } as never },
    { id: 's2', kind: 'stat', statId: 'vigor', facet: 'value', amount: -5, on: 'user' },
    { id: 's3', kind: 'effect', effectId: 'p', scale: { terms: [] } as never },
    { id: 's4', kind: 'removeEffects', pick: { kind: 'effect', effectId: 'p' } },
    { id: 's5', kind: 'removeEffects', pick: { kind: 'tag', tag: 'poison' } },
    { id: 's6', kind: 'effect', effectId: 'gone' },
  ],
};
const grant = { id: 'g', kind: 'skill' as const, skillId: 'bite' };

interface Given {
  items?: Item[];
  skills?: Skill[];
  effects?: Effect[];
  traits?: Trait[];
  entities?: Entity[];
  placements?: Placement[];
  options?: WorldOption[];
  placeholders?: Placeholder[];
  /** The placeholders are the world’s own, not the Torch’s. */
  unowned?: boolean;
}

function lists({ items = [], skills = [], effects = [poisoned], traits = [brave], entities = [], placements = [], options = [], placeholders = [], unowned = false }: Given) {
  return {
    stats: [vigor], statGroups: [], traits, traitGroups: [], entities, entityGroups: [], placeholders, placeholderGroups: [],
    placeholderOwners: new Map((unowned ? [] : placeholders).map((each) => [each.id, { kind: 'item' as const, id: 'torch', name: 'Torch' }])),
    dictionaries: [], locations: [cellar], items, skills, effects, bodies: [], slots, currencies: [gold], placements, options,
  };
}

const SURFACES = { item: ITEM_SCRIPT_SURFACE, skill: SKILL_SCRIPT_SURFACE };

function lookupOf(world: CodeCardWorld, held?: CodeHeldRef) {
  return statBoxLookups(world)({ owner: null, timing: 'after', self: traitBoxSelf('', ''), ...(held && { held }) });
}

function card(given: Given, doc: string, held?: CodeHeldRef & { kind: 'item' | 'skill' }): CodeCard | null {
  const world = lists(given) as unknown as CodeCardWorld;
  const options = statBoxAnalysisOptions(cardWorldNames(world), {
    selfName: '', lookup: lookupOf(world, held),
    surface: scriptSurface(held ? SURFACES[held.kind] : WORLD_SCRIPT_SURFACE, held?.kind === 'item' ? 'gained' : 'after'),
  });
  return codeCard(doc.replace('|', ''), doc.indexOf('|'), options);
}

const rows = (found: CodeCard | null) => found?.rows?.map((row) => `${row.label}: ${row.value}`);
const row = (found: CodeCard | null, label: string) => found?.rows?.find((each) => each.label === label)?.value;

const fullItem: Given = {
  items: [torch, stick], skills: [bite], entities: [mara()], options: [kit, lit],
  placements: [placed({ kind: 'you' }), placed({ kind: 'entity', id: 'mara' }), placed({ kind: 'location', id: 'cellar' })],
};

describe('an item card', () => {
  it('shows every row in order, and the player’s description', () => {
    const found = card(fullItem, 'return items.Torch|;');
    expect(found?.signature).toEqual({ kind: 'item', path: 'items.Torch', type: 'Item' });
    expect(found?.description).toBe('A pitch torch.');
    expect(rows(found)).toEqual([
      'Value: 5 Gold',
      'Slots: Either of Left Hand, Right Hand',
      'Uses: 3',
      'When Empty: Becomes Stick',
      'State: lit',
      'Stackable: No',
      'Bound: Yes',
      'Requires: the item\'s owner has Brave',
      'Changes: After Use: Effect Poisoned\nWhile Equipped: Max Vigor +2\nWhile Owned: Skill Bite',
      'Comes From: You, Entity Mara, Location Cellar, Entity Mara (World Option Kit: Full), You (World Option Lantern: true)',
    ]);
    expect(found?.item).toEqual({ kind: 'item', itemId: 'torch' });
  });

  it('shows no row at its defaults', () => {
    const found = card({ items: [blankItem('torch', 'Torch')] }, 'return items.Torch|;');
    expect(found?.signature.path).toBe('items.Torch');
    expect(found?.description).toBeUndefined();
    expect(rows(found) ?? []).toEqual([]);
  });

  it.each<[string, Partial<Item>, string]>([
    ['one slot', { slotRule: { mode: 'all', slotIds: ['left'] } }, 'Left Hand'],
    ['every slot', { slotRule: { mode: 'all', slotIds: ['left', 'right'] } }, 'All of Left Hand, Right Hand'],
  ])('words %s', (_, patch, value) => {
    expect(row(card({ items: [{ ...torch, ...patch }] }, 'return items.Torch|;'), 'Slots')).toBe(value);
  });

  it('words each timing, and stops Changes at the cap', () => {
    const modifiers = Array.from({ length: 13 }, (_, i) => ({ id: `r${i}`, kind: 'effect' as const, effectId: 'p', when: 'firstObtain' as const }));
    const changes = row(card({ items: [{ ...torch, modifiers }] }, 'return items.Torch|;'), 'Changes');
    expect(changes?.split('\n')).toHaveLength(12);
    expect(changes).toMatch(/^On First Obtain: Effect Poisoned\n/);
    expect(changes).toMatch(/ and 1 more$/);
  });

  it.each<[Partial<Item>, string]>([
    [{ whenEmpty: { kind: 'becomes', itemId: 'gone' } }, 'Becomes'],
    [{ whenEmpty: { kind: 'changesState', state: ' ' } }, 'Changes State'],
    [{ whenEmpty: undefined }, 'Gone'],
    [{ whenEmpty: { kind: 'stays' } }, 'Stays'],
    [{ whenEmpty: { kind: 'changesState', state: 'spent' } }, 'Changes State to spent'],
  ])('says when empty for %o', (patch, value) => {
    expect(row(card({ items: [{ ...torch, ...patch }] }, 'return items.Torch|;'), 'When Empty')).toBe(value);
  });

  it('leaves out Value without a Currency', () => {
    expect(row(card({ items: [{ ...torch, currencyId: undefined }] }, 'return items.Torch|;'), 'Value')).toBeUndefined();
  });

  it('names a holder once, and leaves out one that is gone', () => {
    const placements = [
      placed({ kind: 'entity', id: 'mara' }), { ...placed({ kind: 'entity', id: 'mara' }), id: 'again' },
      placed({ kind: 'location', id: 'gone' }), placed({ kind: 'you' }, 'stick'),
    ];
    expect(row(card({ items: [torch], entities: [mara()], placements }, 'return items.Torch|;'), 'Comes From')).toBe('Entity Mara');
  });

  it('describes the later of two items with one name', () => {
    const found = card({ items: [blankItem('a', 'Torch'), blankItem('b', 'Torch')] }, 'return items.Torch|;');
    expect(found?.item).toEqual({ kind: 'item', itemId: 'b' });
    expect(rows(found)).toEqual(['Same Name: 2 items']);
  });

  it('names an unnamed Option value in the UI Language', async () => {
    const placing = kit.type === 'choice' ? kit.values[0].placements : [];
    const unnamed = { ...kit, values: [{ id: 'full', name: '', placements: placing }] } as WorldOption;
    const before = i18n.language;
    await i18n.changeLanguage(TEST_LANGUAGE);
    try {
      const comesFrom = row(card({ items: [torch], entities: [mara()], options: [unnamed] }, 'return items.Torch|;'), i18n.t(($) => $.game.codeCards.rows.comesFrom));
      const words = i18n.t(($) => $.game.codeCards.sources.unnamedValue, { number: 1 });
      expect(words).not.toBe('Value 1');
      expect(comesFrom).toContain(words);
    } finally {
      await i18n.changeLanguage(before);
    }
  });

  it('names an unnamed Option value by its place, as the help does, and leaves out an unnamed slot', () => {
    const placing = kit.type === 'choice' ? kit.values[0].placements : [];
    const unnamed = { ...kit, values: [{ id: 'full', name: '', placements: placing }] } as WorldOption;
    const given = { items: [{ ...torch, slotRule: { mode: 'all' as const, slotIds: ['bare'] } }], entities: [mara()], options: [unnamed] };
    const found = card(given, 'return items.Torch|;');
    expect(row(found, 'Comes From')).toBe('Entity Mara (World Option Kit: Value 1)');
    expect(row(found, 'Slots')).toBeUndefined();
  });

  it('has no card for a name the world lacks', () => {
    expect(card({ items: [torch] }, 'return items.Torchh|;')).toBeNull();
  });

  it('agrees with the help about who has it', () => {
    const gone = [...fullItem.placements!, placed({ kind: 'location', id: 'gone' })];
    const world = { ...lists({ ...fullItem, placements: gone }), worldOverview: { name: 'W', tags: [] } } as unknown as WorldIndexInput;
    const page = buildWorldIndex(world).sectionsOf({ kind: 'world', worldKind: 'item', id: 'torch', name: 'Torch' })
      .map((section) => section.markdown).join('\n');
    // The help gives a count per row and words an on/off value On; the card says “true” (spec session ruling).
    const helped = [...page.split('**Starting holders:**')[1].split('###')[0].matchAll(/^- (.+?): 1(?: \((.+)\))?$/gm)]
      .map(([, holder, option]) => (option ? `${holder} (${option.replace(': On', ': true')})` : holder));
    const carded = row(card(fullItem, 'return items.Torch|;'), 'Comes From')?.split(', ').map((each) => each.replace(/^(Entity|Location) /, ''));
    expect(helped).toHaveLength(5);
    expect(new Set(helped)).toEqual(new Set(carded));
  });
});

/** Mara has Bite, and an item, an Effect and a trait give it. */
const fullSkill: Given = {
  skills: [bite],
  entities: [mara({ skills: ['bite'] })],
  items: [{ ...blankItem('vial', 'Venom Vial'), modifiers: [{ ...grant, when: 'owned' }, { ...grant, id: 'h', when: 'equipped' }] }],
  effects: [poisoned, { ...poisoned, id: 'r', name: 'Rabid', modifiers: [grant] }],
  traits: [brave, { id: 'biter', name: 'Biter', modifiers: [grant, { ...grant, id: 'h' }] }],
};

describe('a Skill card', () => {
  it('shows every row in order, and the player’s description', () => {
    const found = card(fullSkill, 'return skills.Bite|;');
    expect(found?.signature).toEqual({ kind: 'skill', path: 'skills.Bite', type: 'Skill' });
    expect(found?.description).toBe('A bite.');
    expect(rows(found)).toEqual([
      'Target: One Entity',
      'Cost: 3 Vigor',
      'Cooldown: 2 hours',
      'Where: Combat',
      'Success Chance: 75%',
      'Requires: the user has Brave',
      'Results: Vigor −20, scaled\nOn the user: Vigor −5\nEffect Poisoned, scaled\nRemove Effect Poisoned\nRemove every Effect tagged “poison”',
      'Comes From: Entity Mara, Item Venom Vial, Effect Rabid, Trait Biter',
    ]);
    expect(found?.item).toEqual({ kind: 'skill', skillId: 'bite' });
  });

  it('shows Target only at its defaults, with the AI’s description where the player has none', () => {
    const plain = { ...blankSkill('Bite'), id: 'bite', aiDescription: 'Bites.' };
    const found = card({ skills: [plain] }, 'return skills.Bite|;');
    expect(found?.description).toBe('Bites.');
    expect(rows(found)).toEqual(['Target: One Entity']);
  });

  it('leaves the user mark out where the Skill targets the user', () => {
    const own = { ...bite, target: 'self' as const, rows: [bite.rows[1]] };
    expect(row(card({ skills: [own] }, 'return skills.Bite|;'), 'Results')).toBe('Vigor −5');
  });

  it.each<[Skill['target'], string]>([
    ['allies', 'All Allies'], ['enemies', 'All Enemies'], ['everyone', 'All Entities Here'],
  ])('words the target %s', (target, value) => {
    expect(row(card({ skills: [{ ...bite, target }] }, 'return skills.Bite|;'), 'Target')).toBe(value);
  });

  it('describes the later of two Skills with one name', () => {
    const found = card({ skills: [bite, { ...bite, id: 'later' }] }, 'return skills.Bite|;');
    expect(found?.item).toEqual({ kind: 'skill', skillId: 'later' });
    expect(rows(found)).toContain('Same Name: 2 Skills');
  });

  it('has no card for a name the world lacks', () => {
    expect(card({ skills: [bite] }, 'return skills.Bit|;')).toBeNull();
    expect(card({ skills: [] }, 'return skills.Bite|;')).toBeNull();
  });

  it('agrees with the help about who gives it', () => {
    const world = { ...lists(fullSkill), worldOverview: { name: 'W', tags: [] } } as unknown as WorldIndexInput;
    const page = buildWorldIndex(world).sectionsOf({ kind: 'world', worldKind: 'skill', id: 'bite', name: 'Bite' })
      .map((section) => section.markdown).join('\n');
    const helped = [...page.matchAll(/^- (Entity|Item|Effect|Trait) ([^(\n]+?)(?: \(.*)?$/gm)].map((match) => `${match[1]} ${match[2]}`);
    const carded = row(card(fullSkill, 'return skills.Bite|;'), 'Comes From')?.split(', ');
    expect(new Set(helped)).toEqual(new Set(carded));
    expect(helped.filter((each) => each === 'Trait Biter')).toHaveLength(1);
  });
});

describe('self in an item or Skill script', () => {
  it.each<['item' | 'skill', string, string]>([
    ['item', 'torch', 'A pitch torch.'],
    ['skill', 'bite', 'A bite.'],
  ])('shows the %s that holds the script', (kind, id, description) => {
    const found = card({ items: [torch], skills: [bite] }, 'return self|.name;', { kind, id });
    expect(found?.signature.path).toBe('self');
    expect(found?.description).toBeTruthy();
    expect(found?.recordDescription).toBe(description);
    expect(found?.item).toEqual(kind === 'item' ? { kind, itemId: id } : { kind, skillId: id });
  });

  it.each<['item' | 'skill']>([['item'], ['skill']])('lists a self line as a use of its own %s only', (kind) => {
    const withCode = (id: string, code: string) => ({
      ...(kind === 'item' ? blankItem(id, id) : { ...blankSkill(id), id }),
      scripts: [{ id: `s-${id}`, timing: 'used' as const, code }],
    });
    const list = [withCode('a', 'const x = self.name;'), withCode('b', '// b\nreturn self.name;')];
    const world = lists(kind === 'item' ? { items: list as Item[] } : { skills: list as Skill[] }) as unknown as CodeCardWorld;
    const item = kind === 'item' ? { kind, itemId: 'b' } : { kind, skillId: 'b' };
    expect(lookupOf(world).uses(item).map((use) => [use.rowId, use.line])).toEqual([['b', 2]]);
  });

  it('shows the card of the item’s own placeholder under self.placeholders', () => {
    const edge: Placeholder = { id: 'edge', name: 'Edge', kind: 'wildcard', values: [{ id: 'v', text: 'keen' }] } as Placeholder;
    const found = card({ items: [torch], placeholders: [edge] }, 'return self.placeholders.Edge|.value;', { kind: 'item', id: 'torch' });
    expect(found?.signature.path).toBe('self.placeholders.Edge');
    expect(found?.item).toEqual({ kind: 'placeholder', placeholderId: 'edge' });
    expect(found?.allowedValues?.values.map((value) => value.text)).toEqual(['keen']);
    expect(rows(found)?.join()).not.toContain('Same Name');
  });

  const wildcard = (id: string, name: string, text: string, extra: Partial<Placeholder> = {}): Placeholder =>
    ({ id, name, kind: 'wildcard', values: [{ id: `${id}-v`, text }], ...extra }) as Placeholder;

  it('counts the placeholders of one name on the item', () => {
    const placeholders = [wildcard('one', 'Edge', 'keen'), wildcard('two', 'Edge', 'dull')];
    const found = card({ items: [torch], placeholders }, 'return self.placeholders.Edge|.value;', { kind: 'item', id: 'torch' });
    expect(rows(found)).toContain('Same Name: 2 placeholders');
  });

  it('shows no Same Name for placeholders of different names, and no card for a name the item lacks', () => {
    const placeholders = [wildcard('one', 'Edge', 'keen'), wildcard('two', 'Hilt', 'oak')];
    const held = { kind: 'item' as const, id: 'torch' };
    expect(rows(card({ items: [torch], placeholders }, 'return self.placeholders.Hilt|.value;', held))?.join()).not.toContain('Same Name');
    expect(card({ items: [torch], placeholders }, 'return self.placeholders.Pommel|.value;', held)).toBeNull();
  });

  it('counts the nested placeholders of one name', () => {
    const refs = ['a', 'b'].map((id) => ({ id, text: `{{ph:${id}:world:p-${id}}}` }));
    const placeholders = [
      wildcard('edge', 'Edge', 'keen', { values: refs }),
      wildcard('a', 'Tip', 'sharp', { ownerId: 'edge' }), wildcard('b', 'Tip', 'blunt', { ownerId: 'edge' }),
    ];
    const found = card({ items: [torch], placeholders }, 'return self.placeholders.Edge.Tip|.value;', { kind: 'item', id: 'torch' });
    expect(rows(found)).toContain('Same Name: 2 placeholders');
  });

  it('reads only the item’s own placeholders under self.placeholders', () => {
    const held = { kind: 'item' as const, id: 'torch' };
    const world = { items: [torch], placeholders: [wildcard('hilt', 'Hilt', 'oak')], unowned: true };
    expect(card(world, 'return self.placeholders.Hilt|.value;', held)).toBeNull();
    const own = { items: [torch], placeholders: [wildcard('edge', 'Edge', 'keen')] };
    expect(card(own, 'return self.placeholders.Edge.Nope|;', held)).toBeNull();
  });

  it('names a character in the clauses of the character’s own trait', () => {
    const keen: Trait = { ...brave, id: 'keen', name: 'Keen' };
    const own: Trait = { ...brave, id: 'loyal', name: 'Loyal', requires: [{ all: [{ kind: 'trait', id: 'keen' }] }] };
    const found = card({ entities: [{ ...mara(), traits: [keen, own] }] }, 'return entities.Mara.traits.Loyal|;');
    expect(row(found, 'Requires')).toContain('Mara');
  });

  it('reads a nested placeholder of the item', () => {
    const tip = wildcard('tip', 'Tip', 'sharp', { ownerId: 'edge' });
    const edge = wildcard('edge', 'Edge', 'keen', { values: [{ id: 'held', text: '{{ph:tip:world:p-tip}}' }] });
    const found = card({ items: [torch], placeholders: [edge, tip] }, 'return self.placeholders.Edge.Tip|.value;', { kind: 'item', id: 'torch' });
    expect(found?.item).toEqual({ kind: 'placeholder', placeholderId: 'tip' });
    expect(rows(found)?.join()).not.toContain('Same Name');
  });
});

describe('two items with one name', () => {
  it('lists a map line for the one a script reads', () => {
    const world = {
      ...lists({ items: [blankItem('a', 'Torch'), blankItem('b', 'Torch')] }),
      worldScripts: [{ id: 's', timing: 'after' as const, code: 'return items.Torch;' }],
    } as unknown as CodeCardWorld;
    const lines = (itemId: string) => lookupOf(world).uses({ kind: 'item', itemId }).map((use) => use.line);
    expect(lines('b')).toEqual([1]);
    expect(lines('a')).toEqual([]);
  });
});
