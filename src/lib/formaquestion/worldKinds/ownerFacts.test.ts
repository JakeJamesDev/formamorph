// What an entity's or a location's page says about links, starting items, pins and openings, state by state.
import { describe, expect, it } from 'vitest';
import editorCatalog from '@/i18n/locales/en/editor.json';
import gameCatalog from '@/i18n/locales/en/game.json';
import { migrateWorld } from '@/lib/version';
import type { Entity, GameLocation, Placement, World, WorldOverview } from '@/types';
import type { WorldItemKind } from '../helpWorldSource';
import { buildWorldIndex, worldIndexOf } from '../worldIndex';
import { ON_MAP_WORDS, PERSONA_ROLE_WORDS } from './entityFields';
import { OPENING_KIND_WORDS, WORLD_DEFAULT_WORD } from './openingFields';
import { UNNAMED_ITEM_LABEL } from './startingItems';
import type { WorldIndexInput } from './worldLists';

const overview = (patch: Partial<WorldOverview> = {}): WorldOverview =>
  ({ name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [], ...patch });

const stat = (id: string, name: string, groupId?: string) =>
  ({ id, name, type: 'number' as const, min: 0, max: 10, regen: 0, description: '', descriptors: [], ...(groupId && { groupId }) });

const world = (patch: Partial<WorldIndexInput> = {}): WorldIndexInput => ({
  worldOverview: overview(), locations: [{ id: 'mill', name: 'Old Mill' }], entities: [], dictionaries: [],
  stats: [stat('grit', 'Grit', 'bp'), stat('wit', 'Wit', 'minds'), stat('nerve', 'Nerve', 'minds')],
  statGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }, { id: 'minds', name: 'Minds', parentId: 'bp' }],
  traits: [
    { id: 'brave', name: 'Brave', modifiers: [] },
    { id: 'calm', name: 'Calm', groupId: 'moods', modifiers: [] },
    { id: 'wry', name: 'Wry', groupId: 'moods', modifiers: [] },
  ],
  traitGroups: [{ id: 'moods', name: 'Moods', parentId: null }],
  placeholders: [{ id: 'sky', name: 'Sky', values: [{ id: 'v1', text: 'full' }] }],
  items: [
    { id: 'ring', name: 'Ring', modifiers: [], equipRequires: [], slotRule: { mode: 'either', slotIds: ['left', 'right'] } },
    { id: 'rope', name: 'Rope', modifiers: [], equipRequires: [] },
  ],
  slots: [{ id: 'left', name: 'Left Hand' }, { id: 'right', name: 'Right Hand' }],
  ...patch,
});

const pageOf = (input: WorldIndexInput, worldKind: WorldItemKind, id: string): string =>
  buildWorldIndex(input).sectionsOf({ kind: 'world', worldKind, id, name: id }).map((section) => section.markdown).join('\n\n');

/** The text under one tab heading, or '' for a page without it. */
const tabOf = (page: string, label: string): string => page.split(`### ${label}\n`)[1]?.split('\n\n### ')[0] ?? '';

const entityPage = (patch: Partial<Entity>, input: Partial<WorldIndexInput> = {}) =>
  pageOf(world({ entities: [{ id: 'mara', name: 'Mara', ...patch }], ...input }), 'entity', 'mara');
const locationPage = (patch: Partial<GameLocation>, input: Partial<WorldIndexInput> = {}) =>
  pageOf(world({ locations: [{ id: 'mill', name: 'Old Mill', ...patch }], ...input }), 'location', 'mill');

const traitLink = (originalId: string, overrides?: NonNullable<Entity['traitLinks']>[number]['overrides']) =>
  ({ id: `l-${originalId}`, originalId, kind: originalId === 'moods' ? 'group' as const : 'trait' as const, originalName: 'Lost', groupId: null, overrides });
const statLink = (originalId: string, overrides?: NonNullable<Entity['statLinks']>[number]['overrides']) =>
  ({ id: `s-${originalId}`, originalId, kind: originalId === 'minds' ? 'group' as const : 'stat' as const, originalName: 'Lost', groupId: null, overrides });
const over = <T,>(value: T) => ({ value, blueprint: value });

describe('a linked trait', () => {
  it('reads each value the link changes, in the trait page’s words', () => {
    const page = entityPage({
      traitLinks: [traitLink('brave', {
        brave: {
          isDefault: over(false), playerToggle: over(true), mode: over('optional' as const), requires: over([{ all: [{ kind: 'trait' as const, id: 'calm' }] }]),
          placeholderPins: over([{ placeholderId: 'sky', value: 'dim' }]), scripts: over([{ id: 's', timing: 'before' as const, code: 'return 1;' }]),
          modifiers: over([{ id: 'm', kind: 'stat' as const, statId: 'grit', facet: 'value' as const, amount: 5 }]),
        },
      })],
    });
    expect(tabOf(page, 'Traits')).toBe([
      '**Linked:**',
      '- Brave:',
      '  - On by default: off',
      '  - Player can switch it: on',
      '  - Optional',
      '  - Requires: Calm is active',
      '  - Placeholder Pins:',
      '    - Sky = "dim"',
      '  - Modifiers:',
      '    - Grit: +5',
      '  - Scripts:',
      '    **Script (before):**',
      '    ```js',
      '    return 1;',
      '    ```',
    ].join('\n'));
  });

  it('says none for a list the link empties', () => {
    const page = entityPage({ traitLinks: [traitLink('brave', { brave: { requires: over([]), placeholderPins: over([]), modifiers: over([]), scripts: over([]) } })] });
    expect(tabOf(page, 'Traits')).toBe('**Linked:**\n- Brave:\n  - Requires: none\n  - Placeholder Pins: none\n  - Modifiers: none\n  - Scripts: none');
  });

  it('reads a group by each member it changes, else as unchanged', () => {
    expect(tabOf(entityPage({ traitLinks: [traitLink('moods', { wry: { isDefault: over(true) } })] }), 'Traits'))
      .toBe('**Linked:**\n- Wry (in Moods):\n  - On by default: on');
    expect(tabOf(entityPage({ traitLinks: [traitLink('moods')] }), 'Traits')).toBe('**Linked:**\n- Moods (group): no changes');
  });

  it('names a link whose original the world lacks', () => {
    expect(tabOf(entityPage({ traitLinks: [traitLink('gone')] }), 'Traits')).toBe('**Linked:**\n- Lost: not in this world');
  });
});

describe('a linked stat', () => {
  it('reads each value the link changes, and prints each cleared list as none', () => {
    const page = entityPage({
      statLinks: [statLink('grit', {
        grit: {
          type: over('number' as const), description: over('Her own grit.'), min: over(1), max: over(9), value: over(4), regen: over(48), regenUnit: over('days' as const),
          descriptors: over([]), thresholdUnit: over('percent' as const), morphBindings: over([]), colorBindings: over([]), hidden: over(false),
          enabledWhen: over([]), noIncrease: over(true), noIncreaseMax: over(true), noDecrease: over(false), noDecreaseMax: over(false), scripts: over([]),
        },
      })],
    });
    expect(tabOf(page, 'Stats')).toBe([
      '**Linked:**',
      '- Grit:',
      '  - Type: number',
      '  - Description: Her own grit.',
      '  - Min: 1',
      '  - Max: 9',
      '  - Base Value: 4',
      '  - Regen: 1152 per day',
      '  - Descriptors: none',
      '  - Scripts: none',
      '  - Sliders: none',
      '  - Colors: none',
      '  - Enabled: none',
      '  - Hidden: off',
      "  - Don't Increase: on",
      "  - Don't Increase Max: on",
      "  - Don't Decrease: off",
      "  - Don't Decrease Max: off",
    ].join('\n'));
  });

  it('reads a group by each member it changes, beside the entity’s own', () => {
    const page = entityPage({ stats: [stat('own', 'Luck')], statLinks: [statLink('minds', { nerve: { max: over(20) } })] });
    expect(tabOf(page, 'Stats')).toBe('**Own:** Luck\n\n**Linked:**\n- Nerve (in Minds):\n  - Max: 20');
  });
});

describe('the starting items on an owner’s page', () => {
  const placed = (where: Placement['where'], patch: Partial<Placement> = {}, id = 'p', itemId = 'ring'): Placement =>
    ({ id, where, quantity: 1, source: { kind: 'item', itemId }, ...patch });
  const onMara = { kind: 'entity' as const, id: 'mara' };

  it('lists each with its count and marks, and none of another place’s', () => {
    const placements = [
      placed(onMara, { quantity: 2, hidden: true, equipped: true, slotId: 'right' }),
      placed(onMara, { quantity: 3 }, 'q', 'rope'),
      placed(onMara, {}, 'r', 'gone'),
      placed({ kind: 'you' }, { quantity: 7 }, 'you'),
      placed({ kind: 'location', id: 'mill' }, { quantity: 9 }, 'there'),
    ];
    expect(tabOf(entityPage({}, { placements }), 'Items'))
      .toBe(`**Starting Items:**\n- Ring: 2 (Hidden, Equipped, Slot: Right Hand)\n- Rope: 3\n- ${UNNAMED_ITEM_LABEL}: 1`);
  });

  it('names a slot only under an Either of rule with a choice', () => {
    const placements = [placed(onMara, { equipped: true, slotId: 'left' })];
    const items = [{ id: 'ring', name: 'Ring', modifiers: [], equipRequires: [], slotRule: { mode: 'all' as const, slotIds: ['left', 'right'] } }];
    expect(tabOf(entityPage({}, { placements, items }), 'Items')).toBe('**Starting Items:**\n- Ring: 1 (Equipped)');
  });

  it('never equips a location’s row', () => {
    const placements = [placed({ kind: 'location', id: 'mill' }, { equipped: true, slotId: 'right' })];
    expect(tabOf(locationPage({}, { placements }), 'Items')).toBe('**Starting Items:**\n- Ring: 1');
  });
});

describe('the starting holders on an item’s page', () => {
  const placed = (id: string, where: Placement['where'], patch: Partial<Placement> = {}, itemId = 'ring'): Placement =>
    ({ id, where, quantity: 1, source: { kind: 'item', itemId }, ...patch });
  const onMara = { kind: 'entity' as const, id: 'mara' };
  const you = { kind: 'you' as const };
  const mara = { id: 'mara', name: 'Mara' };
  /** The block's lines, from the end of the Profile tab. */
  const holdersOf = (input: WorldIndexInput) => tabOf(pageOf(input, 'item', 'ring'), 'Profile').split('**Starting holders:**\n')[1];

  it('lists each holder with its count and marks, then each World Option value that places the item', () => {
    const input = world({
      entities: [mara],
      placements: [
        placed('a', you, { quantity: 3, hidden: true }),
        placed('b', onMara, { quantity: 2, equipped: true, slotId: 'right' }),
        placed('c', { kind: 'location', id: 'mill' }, { equipped: true }),
        placed('other', you, { quantity: 9 }, 'rope'),
        placed('lost', { kind: 'entity', id: 'gone' }),
      ],
      options: [
        {
          id: 'size', name: 'Size', type: 'choice', shownToPlayer: true, midGame: false, playerDescription: '', default: 'big',
          values: [{ id: 'small', name: 'Small' }, { id: 'big', name: '', placements: [placed('d', you, { quantity: 5 }), placed('e', onMara, {}, 'rope')] }],
        },
        {
          id: 'torch', name: 'Torches', type: 'boolean', shownToPlayer: true, midGame: false, playerDescription: '', default: false,
          onPlacements: [placed('f', onMara, { hidden: true })], offPlacements: [placed('g', { kind: 'location', id: 'mill' })],
        },
      ],
    });
    expect(holdersOf(input)).toBe([
      '- You: 3 (Hidden)',
      '- Mara: 2 (Equipped, Slot: Right Hand)',
      '- Old Mill: 1',
      '- You: 5 (World Option Size: Value 2)',
      '- Mara: 1 (World Option Torches: On, Hidden)',
      '- Old Mill: 1 (World Option Torches: Off)',
    ].join('\n'));
  });

  it('says that nothing holds it at the start', () => {
    expect(holdersOf(world({ placements: [placed('other', you, {}, 'rope')] }))).toBe('Nothing holds it at the start.');
  });

  it('cuts a long list with a count', () => {
    const placements = Array.from({ length: 33 }, (_, at) => placed(`p${at}`, you, { quantity: at + 1 }));
    const lines = holdersOf(world({ placements }))!.split('\n');
    expect(lines).toHaveLength(31);
    expect(lines.slice(-2)).toEqual(['- You: 30', '- and 3 more']);
  });

  it('reads a holder’s new name on the next index', () => {
    const read = (input: WorldIndexInput) =>
      worldIndexOf(input).sectionsOf({ kind: 'world', worldKind: 'item', id: 'ring', name: 'ring' }).map((section) => section.markdown).join('\n');
    const before = world({ entities: [mara], placements: [placed('a', onMara)] });
    expect(read(before)).toContain('- Mara: 1');
    expect(read({ ...before, entities: [{ ...mara, name: 'Mira' }] })).toContain('- Mira: 1');
  });
});

describe('the Profile, Items and Presence facts', () => {
  it.each([
    [{}, 'Cast'],
    [{ persona: true }, 'Playable'],
    [{ persona: true, personaOnly: true }, 'Persona-Only'],
    [{ customPersona: true }, 'Custom Persona'],
  ])('names the role of %o', (marks, role) => {
    expect(tabOf(entityPage(marks), 'Profile')).toBe(`Persona: ${role}`);
  });

  it('has no On Map for a persona that holds only Start Locations', () => {
    expect(entityPage({ persona: true, personaOnly: true, onMap: 'never' })).not.toContain('On Map');
  });

  it('reads the Avatar the World Editor shows', () => {
    expect(entityPage({ vrmPick: { kind: 'default' } })).toContain("Avatar: User's Default");
    expect(entityPage({ vrmPick: { kind: 'world', id: 'gone' } })).not.toContain('Avatar');
  });

  it('names each relationship by its target', () => {
    const page = entityPage({ relationships: [{ targetId: 'you', label: 'rival' }, { targetId: 'bram', label: '' }] },
      { entities: [{ id: 'mara', name: 'Mara', relationships: [{ targetId: 'you', label: 'rival' }, { targetId: 'bram', label: '' }] }, { id: 'bram', name: 'Bram' }] });
    expect(page).toContain('**Relationships:**\n- Persona’s Role: rival\n- Bram’s Role');
  });

  it('names the Body it equips into', () => {
    const bodies = [{ id: 'tall', name: 'Tall', entries: [], backdrop: { kind: 'plain' as const }, aspect: 1 }, { id: 'low', name: 'Low', entries: [], backdrop: { kind: 'plain' as const }, aspect: 1 }];
    expect(tabOf(entityPage({ body: { kind: 'body', id: 'low' } }, { bodies }), 'Items')).toContain('Body: Low');
    expect(tabOf(entityPage({ body: { kind: 'body', id: 'gone' } }, { bodies }), 'Items')).toContain('Body: Default (Tall)');
    expect(entityPage({ body: { kind: 'none' } }, { bodies: [] })).not.toContain('Body:');
  });

  it('says whether a location is sheltered only while the world has weather', () => {
    const weather = { worldOverview: overview({ weather: { allowed: ['rain'] } }) };
    expect(tabOf(locationPage({}, weather), 'Details')).toBe('Not sheltered');
    expect(locationPage({ sheltered: true })).not.toContain('heltered');
  });
});

describe('the Placeholder pins of a location', () => {
  it('reads each pin, a missing target and a typed value included, and none', () => {
    const page = locationPage({ placeholderPins: [{ placeholderId: 'sky', value: 'typed' }, { placeholderId: 'gone', value: 'x' }] });
    expect(tabOf(page, 'Pins')).toBe('**Placeholder Pins:**\n- Sky = "typed"\n- A missing placeholder = "x"');
    expect(tabOf(locationPage({}), 'Pins')).toBe('**Placeholder Pins:** none');
  });
});

describe('a blank Locked Text', () => {
  const locked = [{ all: [{ kind: 'trait' as const, id: 'brave' }] }];
  const pageWith = (child: Partial<GameLocation>, lockedText?: string) => pageOf(world({
    locations: [{ id: 'mill', name: 'Old Mill', unlockedWhen: locked, lockedText }, { id: 'loft', name: 'Loft', parentId: 'mill', ...child }],
  }), 'location', 'loft');

  it('says whose text shows, and nothing when the lock above has none', () => {
    expect(tabOf(pageWith({}, 'Barred.'), 'Presence')).toContain("**Locked Text:** none (shows Old Mill's text while Old Mill is locked)");
    expect(pageWith({})).not.toContain('Locked Text');
  });

  it('names the lock above alone for a location with Requirements of its own', () => {
    expect(pageWith({ unlockedWhen: locked }, 'Barred.')).toContain("**Locked Text:** none (shows Old Mill's text while only Old Mill is locked)");
  });

  it('prints its own text instead', () => {
    expect(pageWith({ lockedText: 'Shut.' }, 'Barred.')).toContain('**Locked Text:** Shut.');
    expect(pageWith({ lockedText: 'Shut.' }, 'Barred.')).not.toContain('shows Old Mill');
  });
});

describe('the openings of an owner', () => {
  it('marks a row that never draws, and leaves Weather out while the weather cannot change', () => {
    const page = entityPage({ persona: true, personaOnly: true, openings: [{ id: 'o', text: 'Hello.', kind: 'action', weather: 'rain' }] });
    expect(tabOf(page, 'Openings')).toBe(`**Opening 1** ("Hello.") · Player Action · Time: ${WORLD_DEFAULT_WORD} · Weight: 1 · Never Draws\nHello.`);
  });

  it('heads an unnamed opening with its first six words, and a named one with its name alone', () => {
    const page = entityPage({ openings: [
      { id: 'a', text: 'You find the footprints at\nthe edge of the hollow.', kind: 'narration' },
      { id: 'b', name: 'gate_night', text: 'The gate is shut.', kind: 'narration' },
    ] });
    const heads = tabOf(page, 'Openings').split('\n').filter((line) => line.startsWith('**'));
    expect(heads).toEqual([
      `**Opening 1** ("You find the footprints at the…") · Narration · Time: ${WORLD_DEFAULT_WORD} · Weight: 1`,
      `**gate_night** · Narration · Time: ${WORLD_DEFAULT_WORD} · Weight: 1`,
    ]);
  });

  it('tells apart the unnamed openings of every owner in the bundled worlds', () => {
    const files = import.meta.glob<{ default: unknown }>('@/defaultworlds/*.json', { eager: true });
    const owners = Object.values(files).flatMap((file) => buildWorldIndex(migrateWorld(file.default) as World).pickList().sections.flat())
      .map((section) => tabOf(section.markdown, 'Openings').split('\n').filter((line) => /^\*\*Opening \d+\*\* \(/.test(line)))
      .filter((heads) => heads.length > 1);
    // At least nine owners in the bundled worlds hold two or more unnamed openings.
    expect(owners.length).toBeGreaterThanOrEqual(9);
    for (const heads of owners) {
      // Words only: two excerpts apart by a comma alone do not read apart.
      const excerpts = heads.map((line) => line.split(' · ')[0].replace(/^\*\*Opening \d+\*\* /, '').toLowerCase().replace(/[^\p{L}\p{N}\s{}]/gu, ''));
      expect(new Set(excerpts).size, excerpts.join('\n')).toBe(excerpts.length);
    }
  });

  it('prints no tab for an owner with none', () => {
    expect(entityPage({})).not.toContain('### Openings');
  });
});

describe('the editor’s words', () => {
  it('matches the English catalog', () => {
    const roles = editorCatalog.entityFields.roles.world;
    expect(PERSONA_ROLE_WORDS).toEqual({ cast: roles.castLabel, playable: roles.playableLabel, only: roles.onlyLabel, custom: roles.customLabel });
    const { always, onceMet, whenNearby, never } = gameCatalog.onMap;
    expect(ON_MAP_WORDS).toEqual({ always, onceMet, whenNearby, never });
    const panel = editorCatalog.openingsPanel;
    expect(OPENING_KIND_WORDS).toEqual({ action: panel.playerAction, narration: panel.narration });
    expect(WORLD_DEFAULT_WORD).toBe(panel.worldDefault);
    expect(UNNAMED_ITEM_LABEL).toBe(editorCatalog.placementsSection.unnamedItem);
  });
});
