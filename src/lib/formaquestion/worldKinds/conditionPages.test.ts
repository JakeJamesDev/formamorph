// The words of Conditions on the pages, and where each page puts them.
import { describe, expect, it } from 'vitest';
import editorCatalog from '@/i18n/locales/en/editor.json';
import gameCatalog from '@/i18n/locales/en/game.json';
import type { Entity, GameLocation, Item, Stat, Trait, Condition, Requirement } from '@/types';
import type { WorldItemKind } from '../helpWorldSource';
import { buildWorldIndex } from '../worldIndex';
import { routineDefaultName } from './entityFields';
import { SLOT_MODE_LABELS, UNNAMED_SLOT_LABEL } from './itemFields';
import { UNNAMED_LOCATION_LABEL } from './locationFields';
import type { WorldIndexInput } from './worldLists';

const stat = (patch: Partial<Stat> = {}): Stat =>
  ({ id: 'grit', name: 'Grit', type: 'number', description: '', min: 0, max: 10, regen: 0, descriptors: [], ...patch });
const requirements = (...all: Condition[][]): Requirement[] => all.map((conditions) => ({ all: conditions }));
const trait = (id: string, name: string, requires?: Requirement[]): Trait => ({ id, name, modifiers: [], requires });

const world = (patch: Partial<WorldIndexInput> = {}): WorldIndexInput => ({
  worldOverview: { name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
  stats: [stat()], locations: [], entities: [], traits: [trait('brave', 'Brave')], dictionaries: [], items: [], ...patch,
});

const pageOf = (input: WorldIndexInput, worldKind: WorldItemKind, id: string): string =>
  buildWorldIndex(input).sectionsOf({ kind: 'world', worldKind, id, name: id }).map((section) => section.markdown).join('\n\n');
/** The line of a page that starts with the label. */
const lineOf = (page: string, label: string): string | undefined => page.split('\n').find((line) => line.startsWith(`**${label}:**`));

const LAMP: Item = { id: 'lamp', name: 'Lamp', modifiers: [], equipRequires: [], slotRule: { mode: 'either', slotIds: ['hand'] } };
const HAS_LAMP = requirements([{ kind: 'item', id: 'lamp', status: 'owned' }]);

describe('a Condition of each kind', () => {
  const input = world({
    items: [LAMP],
    traitGroups: [{ id: 'nerve', name: 'Nerve', parentId: null }],
    entities: [{ id: 'mara', name: 'Mara', persona: true, openings: [{ id: 'a1', text: 'Hi.', kind: 'action', name: 'ambush' }] }],
    options: [
      { id: 'mood', name: 'Mood', type: 'choice', shownToPlayer: true, midGame: false, default: 'grim', values: [{ id: 'grim', name: 'Grim' }] },
      { id: 'odds', name: 'Odds', type: 'number', shownToPlayer: true, midGame: false, default: 1, min: 0, max: 5 },
      { id: 'gore', name: 'Gore', type: 'boolean', shownToPlayer: true, midGame: false, default: false },
    ],
  });
  const requiresOf = (...all: Condition[]): string | undefined =>
    lineOf(pageOf({ ...input, traits: [...input.traits, trait('t', 'T', requirements(all))] }, 'trait', 't'), 'Requires');

  const CASES: [Condition['kind'], Condition, string][] = [
    ['trait', { kind: 'trait', id: 'brave' }, 'Brave is active'],
    ['group', { kind: 'group', id: 'nerve', not: true }, 'no trait in Nerve is active'],
    ['playingAs', { kind: 'playingAs', id: 'mara' }, 'the player is Mara'],
    ['stat', { kind: 'stat', id: 'grit', operator: '>=', value: 5, unit: 'raw' }, 'Grit is at least 5'],
    ['item', { kind: 'item', id: 'lamp', status: 'equipped' }, 'the player has equipped Lamp'],
    ['time', { kind: 'time', dayparts: ['evening', 'night'] }, 'it is evening or night'],
    ['weather', { kind: 'weather', kinds: ['rain'] }, 'the weather is Rain'],
    ['opening', { kind: 'opening', openings: [{ ownerId: 'mara', openingId: 'a1' }] }, 'the opening is ambush'],
    ['option', { kind: 'option', id: 'mood', valueId: 'grim' }, 'Mood is Grim'],
  ];

  it.each(CASES)('reads a %s Condition in the editor’s words', (_kind, condition, words) => {
    expect(requiresOf(condition)).toBe(`**Requires:** ${words}`);
  });

  it('reads a number and a switch Option', () => {
    expect(requiresOf({ kind: 'option', id: 'odds', operator: '>=', value: 3 })).toBe('**Requires:** Odds is at least 3');
    expect(requiresOf({ kind: 'option', id: 'gore', not: true })).toBe('**Requires:** Gore is off');
  });

  it('joins a Requirement with "and" and the Requirements with "or"', () => {
    const two = requirements([{ kind: 'trait', id: 'brave' }, { kind: 'weather', kinds: ['rain'] }], [{ kind: 'playingAs', id: 'mara' }]);
    expect(lineOf(pageOf({ ...input, traits: [...input.traits, trait('t', 'T', two)] }, 'trait', 't'), 'Requires'))
      .toBe('**Requires:** Brave is active and the weather is Rain, or the player is Mara');
  });

  it('names a deleted target by the name its Condition stores, and never by its id', () => {
    const stored = requiresOf({ kind: 'trait', id: 'gone-7f3', name: 'Old Oath' });
    expect(stored).toBe('**Requires:** Old Oath is active');
    expect(requiresOf({ kind: 'item', id: 'gone-9a1', status: 'owned' })).toBe('**Requires:** the player owns a missing item');
  });

  it('reads no Requirements as none', () => {
    expect(lineOf(pageOf({ ...input, traits: [trait('t', 'T')] }, 'trait', 't'), 'Requires')).toBe('**Requires:** none');
  });
});

describe('the record each page’s Conditions are read from', () => {
  const GATED = stat({ id: 'calm', name: 'Calm', enabledWhen: HAS_LAMP });
  const enabledOf = (input: WorldIndexInput, kind: WorldItemKind, id: string) => lineOf(pageOf(input, kind, id), 'Enabled');

  it('reads a world stat from the player', () => {
    expect(enabledOf(world({ items: [LAMP], stats: [GATED] }), 'stat', 'calm')).toBe('**Enabled:** the player owns Lamp');
  });

  it('reads a Blueprint stat from the entity that holds it', () => {
    const input = world({ items: [LAMP], stats: [{ ...GATED, groupId: 'bp' }], statGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }] });
    expect(enabledOf(input, 'stat', 'calm')).toBe('**Enabled:** this entity owns Lamp');
  });

  it('reads an entity’s own stat and trait from that entity', () => {
    const mara: Entity = { id: 'mara', name: 'Mara', stats: [GATED], traits: [trait('shy', 'Shy', HAS_LAMP)] };
    const input = world({ items: [LAMP], stats: [], entities: [mara] });
    expect(enabledOf(input, 'stat', 'calm')).toBe('**Enabled:** Mara owns Lamp');
    expect(lineOf(pageOf(input, 'trait', 'shy'), 'Requires')).toBe('**Requires:** Mara owns Lamp');
  });

  it('reads an entity from itself, an item from its owner and a location from the player', () => {
    const mara: Entity = { id: 'mara', name: 'Mara', enabledWhen: HAS_LAMP };
    const gate: GameLocation = { id: 'gate', name: 'Gate', enabledWhen: HAS_LAMP };
    const ring: Item = { id: 'ring', name: 'Ring', modifiers: [], equipRequires: HAS_LAMP };
    const input = world({ items: [LAMP, ring], entities: [mara], locations: [gate] });
    expect(enabledOf(input, 'entity', 'mara')).toBe('**Enabled:** Mara owns Lamp');
    expect(enabledOf(input, 'location', 'gate')).toBe('**Enabled:** the player owns Lamp');
    expect(lineOf(pageOf(input, 'item', 'ring'), 'Equip Requirements')).toBe('**Equip Requirements:** the item\'s owner owns Lamp');
  });
});

describe('a location under a gated one', () => {
  const locations: GameLocation[] = [
    { id: 'keep', name: 'Keep', unlockedWhen: requirements([{ kind: 'trait', id: 'brave' }]) },
    { id: 'hall', name: 'Hall', parentId: 'keep' },
    { id: 'vault', name: 'Vault', parentId: 'hall' },
  ];

  it('says which location above gates it', () => {
    const page = pageOf(world({ locations }), 'location', 'vault');
    expect(lineOf(page, 'Unlocked')).toBe('**Unlocked:** none (follows Keep)');
    expect(lineOf(page, 'Enabled')).toBe('**Enabled:** none');
  });

  it('says only its own Requirements with no gate above', () => {
    expect(lineOf(pageOf(world({ locations }), 'location', 'keep'), 'Unlocked')).toBe('**Unlocked:** Brave is active');
  });

  it('names the gate above after its own Requirements', () => {
    const gated = locations.map((location) => (location.id === 'vault' ? { ...location, unlockedWhen: requirements([{ kind: 'weather', kinds: ['rain'] }]) } : location));
    expect(lineOf(pageOf(world({ locations: gated }), 'location', 'vault'), 'Unlocked')).toBe('**Unlocked:** the weather is Rain (also needs Keep)');
  });
});

describe('every Routine of an entity', () => {
  const mara: Entity = {
    id: 'mara', name: 'Mara', kind: 'unique',
    routines: [
      { id: 'r1', name: 'Night Watch', requires: requirements([{ kind: 'time', dayparts: ['night'] }]), starts: [{ id: 's1', place: 'gate', weight: 1, schedule: [] }] },
      { id: 'r2', name: ' ', starts: [] },
    ],
  };

  it('prints each in order with its name and Requires, a blank name as the editor’s default', () => {
    const page = pageOf(world({ entities: [mara], locations: [{ id: 'gate', name: 'Gate' }] }), 'entity', 'mara');
    expect(page.split('\n').filter((line) => /^\*\*(Routine|Requires):\*\*|^- Gate$/.test(line))).toEqual([
      '**Routine:** Night Watch', '**Requires:** it is night', '- Gate', '**Routine:** Routine 2', '**Requires:** none',
    ]);
  });

  it('takes the default name and the unnamed location from the editor’s words', () => {
    expect(routineDefaultName(2)).toBe(gameCatalog.entityKind.routineName.replace('{{n}}', '2'));
    expect(UNNAMED_LOCATION_LABEL).toBe(gameCatalog.locationCanvas.unnamedLocation);
  });

  it('names no Routine for an entity that has none', () => {
    expect(pageOf(world({ entities: [{ id: 'bram', name: 'Bram' }] }), 'entity', 'bram')).not.toContain('**Routine:**');
  });
});

describe('an item’s Slot Rule', () => {
  const slots = [{ id: 'hand', name: 'Hand' }, { id: 'belt', name: 'Belt' }];
  const slotsOf = (slotRule: Item['slotRule']): string =>
    pageOf(world({ items: [{ ...LAMP, slotRule }], slots }), 'item', 'lamp').split('### Properties\n')[1].split('\n')[0].split(' · ').at(-1)!;

  it.each<[Item['slotRule'], string]>([
    [undefined, 'Slots: none'],
    [{ mode: 'either', slotIds: [] }, 'Slots: none'],
    [{ mode: 'all', slotIds: ['hand'] }, 'Slots: Hand'],
    [{ mode: 'either', slotIds: ['hand', 'belt'] }, 'Slots: Either of Hand, Belt'],
    [{ mode: 'all', slotIds: ['hand', 'belt'] }, 'Slots: All of Hand, Belt'],
    [{ mode: 'either', slotIds: ['lost'] }, 'Slots: Unnamed Slot'],
  ])('reads %o', (slotRule, shown) => {
    expect(slotsOf(slotRule)).toBe(shown);
  });

  it('uses the editor’s words', () => {
    const catalog = editorCatalog.itemSlotRuleField;
    expect([SLOT_MODE_LABELS.either, SLOT_MODE_LABELS.all, UNNAMED_SLOT_LABEL]).toEqual([catalog.eitherOf, catalog.allOf, catalog.unnamedSlot]);
  });
});

describe('images with a Visibility rule', () => {
  const requires = requirements([{ kind: 'trait', id: 'brave' }]);
  const gallery: Entity['images'] = [
    { data: 'data:,a', name: 'Portrait', requires },
    { data: 'data:,b' },
    { mediaId: 'm1', requires },
    { layered: { name: 'Stacked', layers: [] }, requires },
    { data: 'data:,c', requires },
  ];
  const overview = {
    ...world().worldOverview,
    mediaList: { m1: { id: 'm1', name: 'Dawn', kind: 'image' as const, data: 'data:,d' } },
  };

  it('lists each by its name, or by its place in the gallery, and leaves the others out', () => {
    const page = pageOf(world({ worldOverview: overview, entities: [{ id: 'mara', name: 'Mara', images: gallery }] }), 'entity', 'mara');
    expect(page.split('**Visibility Rules:**\n')[1].split('\n\n')[0]).toBe(
      ['- Portrait: Brave is active', '- Dawn: Brave is active', '- Stacked: Brave is active', '- Image 5: Brave is active'].join('\n'),
    );
  });

  it('has no block when no picture has a rule', () => {
    const page = pageOf(world({ locations: [{ id: 'gate', name: 'Gate', images: [{ data: 'data:,a' }] }] }), 'location', 'gate');
    expect(page).not.toContain('Visibility');
  });
});
