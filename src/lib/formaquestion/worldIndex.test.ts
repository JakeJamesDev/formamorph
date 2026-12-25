import { describe, expect, it } from 'vitest';
import { decodePlaceholderToken, encodePlaceholderToken } from '@/lib/placeholders';
import { migrateWorld } from '@/lib/version';
import type { Currency, Dictionary, Entity, GameState, Item, Stat, Tool, World, PresetWorldOption, WorldOption } from '@/types';
import { PLAYER_START } from '@/lib/playerStart';
import { buildPlayerView } from './playerView';
import { playerViewPages } from './gameWorld';
import { playerViewWorld } from './playerViewWorld';
import { buildWorldIndex, chipsFromText, worldIndexOf, worldIndexOfPages } from './worldIndex';
import { PLAYER_START_LABEL, worldTextOf } from './worldKinds/pageContext';
import type { WorldIndexInput, WorldIndexSlice } from './worldKinds/worldLists';
import { playerStartLabel } from '@/lib/locationCanvas';
import { withFirstTraversable, withFirstStarts } from '@/lib/entityKind';
import { oneRoutine, withoutTraversable } from '@/test/routines';

const stat = (patch: Partial<Stat> = {}): Stat => ({ id: 'grit', name: 'Grit', type: 'number', description: 'How long you hold on.', min: 0, max: 100, value: 40, regen: 0, descriptors: [], ...patch });

const mara: Entity = { id: 'mara', name: 'Mara', playerDescription: 'A widow who keeps the gate.', aiDescription: 'She hides the key under the shrine.' };

const lore: Dictionary = {
  id: 'book', name: 'Lore', entries: [
    { id: 'pact', name: 'Ashen Pact', key: ['ashen pact'], value: 'An oath sworn in smoke by the founders.' },
    { id: 'tide', name: 'Black Tide', key: ['black tide'], value: 'A flood that rose once a century.', enabled: false },
  ],
};

const tool: Tool = {
  id: 'roll', name: 'Roll Fate', description: 'Rolls a fate die.', params: [], emptyResult: '', offeredTo: ['narration'],
  handler: { kind: 'script', code: 'return fateDie();' },
};

const world = (patch: Partial<WorldIndexInput> = {}): WorldIndexInput => ({
  worldOverview: { name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: 'Narrate in second person.', tags: [], promptOverrides: { choicesPrompt: 'Offer three choices.' } },
  stats: [stat({ scripts: [{ id: 's1', timing: 'before', code: 'return grit.value + 1;' }] })],
  locations: [{ id: 'gate', name: 'North Gate', playerDescription: 'Iron bars and moss.' }],
  entities: [mara],
  traits: [{ id: 'brave', name: 'Brave', modifiers: [{ id: 'r0', kind: 'stat' as const, statId: 'grit', facet: 'value' as const, amount: 5 }] }],
  dictionaries: [lore],
  scripts: [{ id: 'w1', name: 'Dawn Bell', timing: 'start', code: 'ringBell();' }],
  tools: [tool],
  items: [],
  ...patch,
});

const hits = (input: WorldIndexInput, query: string) => {
  const index = buildWorldIndex(input);
  return index.docs.search(query, 5).map((section) => index.sourceOf(section));
};

describe('the World Index', () => {
  it('finds an entity by its text, with both descriptions in its section', () => {
    const index = buildWorldIndex(world());
    const [top] = index.docs.search('widow gate keeper', 5);
    expect(index.sourceOf(top)).toEqual({ kind: 'world', worldKind: 'entity', id: 'mara', name: 'Mara' });
    expect(top.markdown).toContain('A widow who keeps the gate.');
    expect(top.markdown).toContain('She hides the key under the shrine.');
  });

  it('indexes a stat the editor holds with no descriptors yet', () => {
    const bare = { ...stat({ id: 'calm', name: 'Calm' }), descriptors: undefined } as unknown as Stat;
    expect(hits(world({ stats: [bare] }), 'calm')).toContainEqual({ kind: 'world', worldKind: 'stat', id: 'calm', name: 'Calm' });
  });

  it('indexes scripts, stat code, World Tools and the world prompts', () => {
    expect(hits(world(), 'ringBell')[0]).toMatchObject({ worldKind: 'script', id: 'w1' });
    expect(hits(world(), 'grit value')[0]).toMatchObject({ worldKind: 'stat', id: 'grit' });
    expect(hits(world(), 'fateDie')[0]).toMatchObject({ worldKind: 'tool', id: 'roll' });
    expect(hits(world(), 'second person')[0]).toMatchObject({ worldKind: 'prompt', id: 'systemPrompt' });
    expect(hits(world(), 'three choices')[0]).toMatchObject({ worldKind: 'prompt', id: 'choices' });
  });

  it('reaches every dictionary entry by its text, switched off or not', () => {
    expect(hits(world(), 'oath smoke')[0]).toMatchObject({ worldKind: 'dictionary', id: 'pact' });
    expect(hits(world(), 'flood century')[0]).toMatchObject({ worldKind: 'dictionary', id: 'tide' });
  });

  it('lists every item once in the pick list, under its owner', () => {
    const owned = world({ entities: [{ ...mara, stats: [stat({ id: 'trust', name: 'Trust' })] }] });
    const { lines, sections } = buildWorldIndex(owned).pickList();
    expect(lines).toContain('Entity › Mara');
    expect(lines).toContain('Stat › Mara › Trust');
    expect(lines).toContain('Dictionary Entry › Lore › Ashen Pact');
    expect(sections).toHaveLength(lines.length);
  });

  it('shows a chip as its placeholder name, never a roll', () => {
    const token = encodePlaceholderToken({ id: 'ph-town', mode: 'world', placementId: 'p1' });
    const input = world({
      entities: [{ ...mara, playerDescription: `A widow from ${token}.` }],
      placeholders: [{ id: 'ph-town', name: 'Town', values: [{ id: 'v1', text: 'Ashford' }, { id: 'v2', text: 'Bryn' }] }],
    });
    const index = buildWorldIndex(input);
    const [top] = index.docs.search('widow', 1);
    expect(top.markdown).toContain('A widow from {Town}.');
    expect(top.markdown).not.toContain('Ashford');
  });

  it('states an item’s Value with its Currency, and a bare Value with none', () => {
    const item = (patch: Partial<Item>): Item => ({ id: 'draught', name: 'Healing Draught', value: 10, modifiers: [], equipRequires: [], ...patch });
    const section = (draught: Item) => buildWorldIndex(world({ items: [draught], currencies: [{ id: 'goats', name: 'Goats', backing: { kind: 'name' } }] })).docs.search('draught', 1)[0].markdown;
    expect(section(item({ currencyId: 'goats' }))).toContain('Value: 10 Goats');
    expect(section(item({}))).toMatch(/Value: 10(?! Goats)/);
    expect(section(item({ currencyId: 'gone' }))).toMatch(/Value: 10(?! Goats)/);
  });

  it('states an Items Currency’s Value as its Breakdown', () => {
    const moneyItem = (id: string, name: string): Item => ({ id, name, modifiers: [], equipRequires: [] });
    const draught: Item = { id: 'draught', name: 'Healing Draught', value: 105, currencyId: 'crowns', modifiers: [], equipRequires: [] };
    const currencies: Currency[] = [{ id: 'crowns', name: 'Crowns', backing: { kind: 'items', items: [{ itemId: 'copper', worth: 1 }, { itemId: 'gold', worth: 100 }] } }];
    const index = buildWorldIndex(world({ items: [draught, moneyItem('copper', 'Copper'), moneyItem('gold', 'Gold')], currencies }));
    expect(index.docs.search('draught', 1)[0].markdown).toContain('Value: 1 Gold, 5 Copper');
  });

  it('states an item’s Uses and When Empty, and names a Becomes target only when the world holds it', () => {
    const item = (id: string, name: string, patch: Partial<Item> = {}): Item => ({ id, name, modifiers: [], equipRequires: [], ...patch });
    const section = (items: Item[]) => buildWorldIndex(world({ items })).docs.search('draught', 1)[0].markdown;
    const draught = item('draught', 'Healing Draught', { uses: 1, whenEmpty: { kind: 'becomes', itemId: 'bottle' } });
    expect(section([draught, item('bottle', 'Empty Bottle')])).toContain('Uses: 1 · When Empty: Becomes Empty Bottle');
    expect(section([draught])).toContain('When Empty: Becomes another item');
    expect(section([item('draught', 'Healing Draught')])).not.toContain('Uses');
  });

  it('states an item’s starting State and a Changes State word', () => {
    const item = (patch: Partial<Item>): Item => ({ id: 'draught', name: 'Healing Draught', modifiers: [], equipRequires: [], ...patch });
    const section = (one: Item) => buildWorldIndex(world({ items: [one] })).docs.search('draught', 1)[0].markdown;
    expect(section(item({ uses: 1, whenEmpty: { kind: 'changesState', state: 'drained' }, state: ' sealed ' })))
      .toContain('Uses: 1 · State: sealed · When Empty: Changes State to drained');
    expect(section(item({ state: '  ' }))).not.toContain('State');
  });

  it('lists an item’s Unidentified Name and Unidentified Description for the author', () => {
    const ring: Item = { id: 'ring', name: 'Ring of Curses', unidentifiedName: 'Plain Ring', unidentifiedDescription: 'A dull band.', modifiers: [], equipRequires: [] };
    const [top] = buildWorldIndex(world({ items: [ring] })).docs.search('curses', 1);
    expect(top.markdown).toContain('**Unidentified Name:** Plain Ring');
    expect(top.markdown).toContain('**Unidentified Description:** A dull band.');
  });

  it('maps every part of a long item back to it', () => {
    const long = world({ entities: [{ ...mara, playerDescription: Array.from({ length: 400 }, (_, at) => `Sentence ${at} about the gate.`).join('\n\n') }] });
    const index = buildWorldIndex(long);
    const parts = index.sectionsOf({ kind: 'world', worldKind: 'entity', id: 'mara', name: 'Mara' });
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((part) => index.sourceOf(part)?.id === 'mara')).toBe(true);
  });

  describe('an item page over the section size limit', () => {
    const long = (word: string) => Array.from({ length: 60 }, (_, at) => `${word} ${at} of a long account of the sword.`).join('\n\n');
    const sword: Item = {
      id: 'sword', name: 'Sword', playerDescription: long('Chapter'), aiDescription: long('Verse'), modifiers: [], equipRequires: [],
      scripts: [{ id: 's1', name: 'Swing', timing: 'used', code: `# swing\n${'swingTheSword();\n'.repeat(200)}` }],
    };
    const index = buildWorldIndex(world({ items: [sword] }));
    const inBlock = index.docs.search('sword chapter verse swing placeholders', 20).filter((part) => index.sourceOf(part)?.id === 'sword');

    it('splits at its tabs', () => {
      expect([...new Set(index.sectionsOf({ kind: 'world', worldKind: 'item', id: 'sword', name: 'Sword' }).map((part) => part.heading))])
        .toEqual(['Sword', 'Profile', 'Descriptions', 'Properties', 'Modifiers', 'Requirements', 'Scripts', 'Placeholders']);
    });

    it('names the item on every part the search or a pick sends', () => {
      const at = index.pickList().lines.indexOf('Item › Sword');
      const picked = index.pickList().sections[at];
      expect(picked.length).toBeGreaterThan(5);
      expect(inBlock.length).toBeGreaterThan(1);
      for (const part of [...picked, ...inBlock]) {
        expect(part.markdown.startsWith('# Sword\n')).toBe(true);
        expect(part.markdown.match(/^# Sword$/gm)).toHaveLength(1);
      }
    });

    it('leaves the parts of an in-game page as they are', () => {
      const page = { source: { kind: 'world', worldKind: 'item', id: 'sword', name: 'Sword' } as const, trail: [], markdown: `# Sword\n\n${long('Chapter')}\n\n### Scripts\n${long('Verse')}\n\n${long('Line')}` };
      const [, ...later] = worldIndexOfPages([page]).pickList().sections[0];
      expect(later.some((part) => part.markdown.startsWith('### Scripts'))).toBe(true);
    });

    it('names no wiki page under a block it cuts', () => {
      const page = { source: { kind: 'world', worldKind: 'item', id: 'sword', name: 'Sword' } as const, trail: [], markdown: `# Sword\n\n\`\`\`\n${'x'.repeat(7000)}\n\`\`\`` };
      const [part] = worldIndexOfPages([page]).pickList().sections[0];
      expect(part.markdown.endsWith('*[Cut for length.]*')).toBe(true);
    });
  });

  it('reuses the index while no slice changed, and rebuilds when one did', () => {
    const input = world();
    const first = worldIndexOf(input);
    expect(worldIndexOf({ ...input })).toBe(first);
    const edited = { ...input, entities: [{ ...mara, playerDescription: 'A smith by the river.' }] };
    expect(worldIndexOf(edited)).not.toBe(first);
    expect(hits(edited, 'smith river')[0]).toMatchObject({ id: 'mara' });
  });
});

describe('a rename in each slice the index compares', () => {
  const renamed = 'Quillon';
  const draught: Item = {
    id: 'draught', name: 'Healing Draught', value: 10, currencyId: 'goats', slotRule: { mode: 'either', slotIds: ['hand'] },
    equipRequires: [{ all: [{ kind: 'group', id: 'nerve' }] }],
    modifiers: [
      { id: 'm1', kind: 'effect', when: 'used', effectId: 'poison' },
      { id: 'm2', kind: 'body', when: 'equipped', pick: { kind: 'body', id: 'tall' } },
    ],
  };
  const input = world({
    items: [draught],
    entities: [{ ...mara, groupId: 'guards', aiDescription: `Born in ${encodePlaceholderToken({ id: 'ph-town', mode: 'world', placementId: 'p1' })}.` }],
    entityGroups: [{ id: 'guards', name: 'Guards', parentId: null }],
    effects: [{ id: 'poison', name: 'Poison', description: '', duration: { kind: 'permanent' }, modifiers: [] }],
    skills: [{ id: 'mend', name: 'Mend', description: '', target: 'one', rows: [] }],
    bodies: [{ id: 'tall', name: 'Tall', entries: [], backdrop: { kind: 'plain' }, aspect: 1 }],
    currencies: [{ id: 'goats', name: 'Goats', backing: { kind: 'name' } }],
    slots: [{ id: 'hand', name: 'Hand' }],
    traitGroups: [{ id: 'nerve', name: 'Nerve', parentId: null }],
    statGroups: [{ id: 'body', name: 'Body', parentId: null }],
    placeholders: [{ id: 'ph-town', name: 'Town', values: [{ id: 'v1', text: 'Ashford' }] }],
    connections: [{ id: 'c1', a: 'gate', b: 'gate', aToB: { hint: 'by ferry' } }],
    placements: [{ id: 'p1', where: { kind: 'location', id: 'gate' }, quantity: 2, source: { kind: 'item', itemId: 'draught' } }],
    options: [{ id: 'flag', name: 'Flag', type: 'boolean', shownToPlayer: true, midGame: false, default: false }],
  });
  const first = <T extends { name?: string }>(list: T[] | undefined): T[] => list!.map((one, at) => (at === 0 ? { ...one, name: renamed } : one));
  // One edit per slice: a new slice with no edit here fails typecheck.
  const edits: Record<WorldIndexSlice, Partial<WorldIndexInput>> = {
    worldOverview: { worldOverview: { ...input.worldOverview, systemPrompt: renamed } },
    stats: { stats: first(input.stats) },
    locations: { locations: first(input.locations) },
    entities: { entities: first(input.entities) },
    entityGroups: { entityGroups: first(input.entityGroups) },
    traits: { traits: first(input.traits) },
    dictionaries: { dictionaries: first(input.dictionaries) },
    scripts: { scripts: first(input.scripts) },
    tools: { tools: first(input.tools) },
    items: { items: first(input.items) },
    effects: { effects: first(input.effects) },
    skills: { skills: first(input.skills) },
    bodies: { bodies: first(input.bodies) },
    currencies: { currencies: first(input.currencies) },
    placeholders: { placeholders: first(input.placeholders) },
    connections: { connections: [{ ...input.connections![0], aToB: { hint: renamed } }] },
    options: { options: first(input.options) },
    itemGroups: { itemGroups: [{ id: 'gear', name: renamed, parentId: null }] },
    effectGroups: { effectGroups: [{ id: 'ills', name: renamed, parentId: null }] },
    skillGroups: { skillGroups: [{ id: 'spells', name: renamed, parentId: null }] },
    slots: { slots: first(input.slots) },
    traitGroups: { traitGroups: first(input.traitGroups) },
    statGroups: { statGroups: first(input.statGroups) },
    placeholderGroups: { placeholderGroups: [{ id: 'blueprints', name: renamed, parentId: null }] },
    placements: { placements: [{ ...input.placements![0], quantity: 7 }] },
  };
  // A placement has no name of its own, so its edit is its count.
  const shownBy: Partial<Record<WorldIndexSlice, string>> = { placements: 'Healing Draught: 7' };
  const textOf = (one: WorldIndexInput) => {
    const { lines, sections } = worldIndexOf(one).pickList();
    return [...lines, ...sections.flat().map((section) => section.markdown)].join('\n');
  };

  it.each(Object.entries(edits))('%s gives a new index with the new name', (slice, edit) => {
    const before = worldIndexOf(input);
    const shown = shownBy[slice as WorldIndexSlice] ?? renamed;
    expect(textOf(input)).not.toContain(shown);
    const edited = { ...input, ...edit };
    expect(worldIndexOf(edited)).not.toBe(before);
    // No page prints the name of an entity, stat, item, effect, skill or placeholder group.
    if (!['entityGroups', 'statGroups', 'itemGroups', 'effectGroups', 'skillGroups', 'placeholderGroups'].includes(slice)) expect(textOf(edited)).toContain(shown);
  });
});

/** The bar a rebuild stays under on the largest bundled world. */
const REBUILD_BAR_MS = 50;
/** How long the test waits for a run under the bar. */
const REBUILD_TRY_MS = 4_000;
/** Rounds that keep `reference` just under REBUILD_BAR_MS on an idle dev machine, so idle never scales a rebuild. */
const REFERENCE_ROUNDS = 6_200;
const REFERENCE_KEYS = Array.from({ length: 1024 }, (_, i) => `term-${(i * 2654435761) >>> 0}`);
const referenceCounts = new Map(REFERENCE_KEYS.map((key) => [key, 0]));

/** Map lookups over keys that fit in cache, so busy neighbors slow it no more than a rebuild (measured under
 *  16 busy cores: a cache-sized set slowed 4-6x, a rebuild 2x). It allocates nothing, so no rebuild garbage is
 *  collected on its clock. */
const reference = () => {
  for (let round = 0; round < REFERENCE_ROUNDS; round++) {
    for (let i = round & 7; i < REFERENCE_KEYS.length; i += 3) {
      const key = REFERENCE_KEYS[(i * 40503) & 1023];
      referenceCounts.set(key, referenceCounts.get(key)! + 1);
    }
  }
};

/** Milliseconds `work` took. */
const timed = (work: () => unknown) => {
  const start = performance.now();
  work();
  return performance.now() - start;
};

/** Presets of four values, each over every kind of row. No bundled world has one, and a large world can have several. */
const withPresets = (world: World): World => ({
  ...world,
  options: [...(world.options ?? []), ...[0, 1, 2].map((preset): PresetWorldOption => ({
    id: `bench-${preset}`, name: `Bench ${preset}`, type: 'preset', mode: preset % 2 ? 'snapshot' : 'overlay',
    values: [0, 1, 2, 3].map((value) => ({
      id: `bench-${preset}-${value}`, name: `Value ${value}`, description: '',
      rows: [
        { kind: 'trait', traitId: world.traits[(value * 3 + preset) % world.traits.length].id, on: true },
        { kind: 'trait', traitId: world.traits[(value * 5 + preset + 1) % world.traits.length].id, on: true },
        { kind: 'location', locationId: world.locations[value % world.locations.length].id },
        { kind: 'persona', entityId: world.entities[value % world.entities.length].id },
      ],
    })),
  }))],
});

describe('a rebuild on the bundled worlds', () => {
  const worlds = Object.entries(import.meta.glob<{ default: unknown }>('@/defaultworlds/*.json', { eager: true }))
    .map(([path, file]) => ({ path, world: migrateWorld(file.default) as World }));

  it(`stays under ${REBUILD_BAR_MS} ms on the largest, with Presets`, () => {
    const size = (input: World) => JSON.stringify(input).length;
    const largest = worlds.reduce((best, next) => (size(next.world) > size(best.world) ? next : best));
    const world = withPresets(largest.world);
    buildWorldIndex(world);
    reference();
    // Turns alternate, so load slows both alike. Only a reference slower than its idle cost scales the rebuild
    // down, so an idle machine reads the plain fastest run.
    const end = performance.now() + REBUILD_TRY_MS;
    let rebuild = Infinity;
    let unit = Infinity;
    let runs = 0;
    const idleCost = () => rebuild / Math.max(1, unit / REBUILD_BAR_MS);
    while ((runs < 3 || idleCost() >= REBUILD_BAR_MS) && performance.now() < end) {
      // A new world object each run, as an edit gives, so no run reads another's cached setup.
      const input = { ...world };
      rebuild = Math.min(rebuild, timed(() => buildWorldIndex(input).docs.search('who guards the gate', 5)));
      unit = Math.min(unit, timed(reference));
      runs++;
    }
    const idleMs = idleCost();
    console.info(`World Index rebuild on ${largest.path} with 3 Presets: ${rebuild.toFixed(1)} ms, reference ${unit.toFixed(1)} ms, `
      + `${idleMs.toFixed(1)} ms idle after ${runs} run(s)`);
    expect(idleMs).toBeLessThan(REBUILD_BAR_MS);
  }, 15_000);
});

describe('chipsFromText', () => {
  const town = { id: 'ph-town', name: 'Town', values: [{ id: 'v1', text: 'Ashford' }, { id: 'v2', text: 'Bryn' }] };
  const read = (text: string, patch: Partial<WorldIndexInput> = {}) => chipsFromText(world({ placeholders: [town], ...patch }))(text);

  it('turns a chip the World Index showed back into that placeholder, with a placement of its own', () => {
    const authored = `Born in ${encodePlaceholderToken({ id: 'ph-town', mode: 'world', placementId: 'p1' })}.`;
    const shown = worldTextOf(world({ placeholders: [town] }))(authored);

    const drafted = read(shown);

    const [, token] = drafted.match(/^Born in (\{\{ph:[^}]+\}\})\.$/)!;
    expect(decodePlaceholderToken(token)).toMatchObject({ id: 'ph-town', mode: 'world' });
    expect(decodePlaceholderToken(token)!.placementId).not.toBe('p1');
    expect(worldTextOf(world({ placeholders: [town] }))(drafted)).toBe(shown);
  });

  it('matches the name in any case, and turns Built-in labels into their tokens', () => {
    expect(read('{town} greets {Persona Name}.')).toMatch(/^\{\{ph:ph-town:world:[^}]+\}\} greets \{\{user\}\}\.$/);
  });

  it('leaves braces that name nothing, or more than one placeholder, as written', () => {
    const twin = { ...town, id: 'ph-town-2' };
    expect(read('{Harbor} and {Town}', { placeholders: [town, twin] })).toBe('{Harbor} and {Town}');
  });

  it('leaves a stored token alone', () => {
    expect(read('{{user}} and {{Town}}', { placeholders: [{ ...town, name: 'user' }] })).toBe('{{user}} and {{Town}}');
  });
});

describe('routines and Connections in the World Index', () => {
  const place = (id: string, name: string) => ({ id, name, playerDescription: `${name} text.` });
  const warden: Entity = {
    id: 'warden', name: 'Warden', kind: 'unique',
    routines: oneRoutine([
      { id: 's1', place: 'loc-gate', weight: 3, schedule: [
        { id: 'r1', time: { start: 1200, end: 240 }, strict: true, action: { kind: 'patrol', stops: [{ place: 'loc-gate', idle: 60 }, { place: 'loc-mill', idle: 60 }] } },
        { id: 'r2', time: 'allDay', action: { kind: 'stay', place: 'loc-gate' } },
      ] },
      { id: 's2', place: PLAYER_START, weight: 1, beginsFollowing: true, schedule: [] },
    ], ['loc-mill']),
  };
  const crowd: Entity = { id: 'crowd', name: 'Crowd', kind: 'generic', routines: oneRoutine([{ id: 'g1', place: 'loc-mill', weight: 1, schedule: [] }]) };
  const input = world({
    locations: [place('loc-gate', 'North Gate'), place('loc-mill', 'Old Mill'), place('loc-quay', 'Quay'), place('loc-vault', 'Vault')],
    entities: [warden, crowd],
    connections: [
      { id: 'c1', a: 'loc-gate', b: 'loc-mill', aToB: {}, bToA: {} },
      { id: 'c2', a: 'loc-gate', b: 'loc-quay', aToB: { hint: 'by ferry' } },
      { id: 'c3', a: 'loc-vault', b: 'loc-gate', distance: 'far', aToB: {}, bToA: {} },
    ],
  });
  const page = (kind: 'entity' | 'location', id: string) =>
    buildWorldIndex(input).sectionsOf({ kind: 'world', worldKind: kind, id, name: id }).map((s) => s.markdown).join('\n');

  it('states a Unique entity’s kind, Starts with chance, rows and Can Also Go', () => {
    const md = page('entity', 'warden');
    expect(md).toContain('Unique');
    expect(md).toContain('- North Gate, 75% chance');
    expect(md).toContain("- Player's Starting Location, 25% chance, Follows the Player");
    expect(md).toContain('patrols North Gate (idle 60 min), Old Mill (idle 60 min) (Locked)');
    expect(md).toContain('The rest of the day: stays at North Gate');
    expect(md).toContain('**Can Also Go:** Only Old Mill');
  });

  it('leaves out a stale Locations field for an entity with a kind, and keeps it for one without', () => {
    const pageOf = (entities: Entity[], id: string) => buildWorldIndex({ ...input, entities })
      .sectionsOf({ kind: 'world', worldKind: 'entity', id, name: id }).map((s) => s.markdown).join('\n');
    const kindless: Entity = { id: 'old', name: 'Old', locations: ['loc-quay'] };
    // An unreleased world can still store the list on an entity with a kind (Q5).
    const cast = [{ ...warden, locations: ['loc-gate', 'loc-mill'] }, { ...crowd, locations: ['loc-quay'] }, kindless];
    expect(pageOf(cast, 'warden')).not.toContain('**Locations:**');
    expect(pageOf(cast, 'crowd')).not.toContain('**Locations:**');
    expect(pageOf(cast, 'old')).toContain('**Locations:** Quay');
  });

  describe('the places an entity can be, by its Presence', () => {
    const canBeAt = (entities: Entity[], id: string, locations = input.locations) => {
      const md = buildWorldIndex({ ...input, entities, locations }).sectionsOf({ kind: 'world', worldKind: 'entity', id, name: id }).map((s) => s.markdown).join('\n\n');
      return md.split('**Can Be At:**\n')[1]?.split('\n\n')[0].split('\n') ?? [];
    };
    const quayStarts = input.locations.map((l) => ({ ...l, isStarting: l.id === 'loc-quay' }));

    it('lists each place with whether the entity begins there, a row sends it there, or Can Also Go lists it', () => {
      // With no location flagged, the Player's Starting Location Start stands for every location.
      expect(canBeAt([warden, crowd], 'warden')).toEqual([
        '- North Gate: begins here (75%); patrols here (20:00 – 04:00); stays here (The rest of the day)',
        '- Old Mill: begins here; patrols here (20:00 – 04:00); can be led here',
        '- Quay: begins here',
        '- Vault: begins here',
      ]);
      expect(canBeAt([warden, crowd], 'crowd')).toEqual(['- Old Mill: begins here']);
    });

    it("lists a Player's Starting Location Start at the world's starting locations", () => {
      expect(canBeAt([warden, crowd], 'warden', quayStarts)).toEqual([
        '- North Gate: begins here (75%); patrols here (20:00 – 04:00); stays here (The rest of the day)',
        '- Old Mill: patrols here (20:00 – 04:00); can be led here',
        '- Quay: begins here (25%)',
      ]);
    });

    it('states Can Also Go set to Anywhere as such, and lists no place for it', () => {
      const roamer: Entity = withFirstTraversable(warden, 'anywhere');
      const md = buildWorldIndex({ ...input, entities: [roamer], locations: quayStarts })
        .sectionsOf({ kind: 'world', worldKind: 'entity', id: 'warden', name: 'Warden' }).map((s) => s.markdown).join('\n\n');
      expect(md).toContain('**Can Also Go:** Anywhere');
      expect(canBeAt([roamer], 'warden', quayStarts).map((line) => line.split(':')[0])).toEqual(['- North Gate', '- Old Mill', '- Quay']);
    });

    it('leaves out a row place its Start has no path to', () => {
      const islander: Entity = { ...withFirstStarts(crowd, [{ id: 'g1', place: 'loc-mill', weight: 1, schedule: [{ id: 'g1-day', time: 'allDay', action: { kind: 'stay', place: 'loc-isle' } }] }]) };
      const isle = [...input.locations, place('loc-isle', 'Isle')];
      expect(canBeAt([islander], 'crowd', isle)).toEqual(['- Old Mill: begins here']);
    });
  });

  it('states Can Also Go for a Unique entity with no field as the Routine tab shows it: an empty list', () => {
    const unset = withoutTraversable(warden);
    expect(page('entity', 'warden')).toContain('**Can Also Go:** Only Old Mill');
    const md = buildWorldIndex({ ...input, entities: [unset, crowd] })
      .sectionsOf({ kind: 'world', worldKind: 'entity', id: 'warden', name: 'Warden' }).map((s) => s.markdown).join('\n');
    expect(md).toContain('**Can Also Go:** Only Listed Locations, none added');
  });

  it('states each Start of a Generic entity without chance or Can Also Go', () => {
    const md = page('entity', 'crowd');
    expect(md).toContain('Generic');
    expect(md).toContain('- Old Mill');
    expect(md).not.toMatch(/chance|Can Also Go/);
  });

  it('states Travel, Distance and hints for each Connection of a location', () => {
    const md = page('location', 'loc-gate');
    expect(md).toContain('- Old Mill: Travel Both Ways, Distance Nearby');
    expect(md).toContain('- Quay: Travel To There, Distance Nearby');
    expect(md).toContain('Travel Hint to Quay: by ferry');
    expect(md).toContain('- Vault: Travel Both Ways, Distance Far');
    expect(page('location', 'loc-quay')).toContain('- North Gate: Travel To Here');
  });

  it('lists who can be at a location with the Presence tab’s reasons', () => {
    // Warden's Player's Starting Location Start stands for every location, as none is flagged.
    expect(page('location', 'loc-mill')).toContain('- Warden: begins here; patrols here (20:00 – 04:00); can be led here');
    expect(page('location', 'loc-gate')).toContain('- Warden: begins here (75%)');
  });

  it('shows no location id, token or field name', () => {
    const all = [page('entity', 'warden'), page('entity', 'crowd'), page('location', 'loc-gate'), page('location', 'loc-mill')].join('\n');
    expect(all).not.toMatch(/loc-|@playerStart|\{\{|beginsFollowing|traversable|aToB|bToA/);
  });

  describe('World Options', () => {
    const style: WorldOption = {
      id: 'style', name: 'Style', type: 'choice', playerDescription: 'How the chat reads.', shownToPlayer: true, midGame: true,
      values: [{ id: 'chat', name: 'Chat' }, { id: 'plain', name: 'Plain' }], default: 'plain',
    };
    const flag: WorldOption = { id: 'flag', name: 'Secret Flag', type: 'boolean', shownToPlayer: false, midGame: false, default: false };
    const withOptions = world({ options: [style, flag] });
    const page = (id: string) => buildWorldIndex(withOptions).sectionsOf({ kind: 'world', worldKind: 'option', id, name: id }).map((s) => s.markdown).join('\n');

    it('lists an Option with its player text and value names, the default marked', () => {
      expect(page('style')).toContain('How the chat reads.');
      expect(page('style')).toContain('- Chat: no Placeholder Pins, stat changes or Starting Items\n- Plain (default): no Placeholder Pins, stat changes or Starting Items');
      expect(page('style')).toContain('Player can change it in play');
      expect(hits(withOptions, 'how the chat reads')).toContainEqual({ kind: 'world', worldKind: 'option', id: 'style', name: 'Style' });
    });

    // The editor index reads the whole world: a hidden Option stays in it, marked Hidden, as a hidden trait does.
    it('marks a hidden Option as hidden', () => {
      expect(page('flag')).toContain('Hidden');
      expect(page('style')).not.toContain('Hidden');
    });

    // The game lean builds its pages from the Player View, whose inputs carry no Options: no Option page can reach it.
    it('adds no Option page to the in-game view', () => {
      const current = { metEntities: [], locationId: 'gate', visibleEntities: [], globalStats: [], globalTraits: [], disabledTraitIds: [], itemInstances: [] } as unknown as GameState;
      const view = buildPlayerView({ world: { entities: [], locations: withOptions.locations, traits: [] }, chain: [current], history: [], persona: null, resolve: (t) => t });
      const kinds = playerViewPages(view).map((p) => p.source.worldKind);
      expect(kinds).not.toContain('option');
      expect(playerViewPages(view).map((p) => p.markdown).join('\n')).not.toContain('Secret Flag');
    });
  });

  it('keeps the in-game view free of routines', () => {
    const cut = playerViewWorld(
      { stats: [], statGroups: [], traits: [], traitGroups: [], entities: [warden], entityGroups: [], placeholders: [], placeholderGroups: [], dictionaries: [], locations: input.locations ?? [] },
      { view: buildPlayerView({ world: { entities: [warden], locations: input.locations ?? [], traits: [] }, chain: [{ metEntities: ['warden'], locationId: 'loc-gate', visibleEntities: [], globalStats: [], globalTraits: [], disabledTraitIds: [], itemInstances: [] } as unknown as GameState], history: [], persona: null, resolve: (t) => t }), current: { metEntities: ['warden'], locationId: 'loc-gate', visibleEntities: [], globalStats: [], globalTraits: [], disabledTraitIds: [], itemInstances: [] } as unknown as GameState },
    );
    const md = buildWorldIndex({ ...input, entities: cut.entities, locations: cut.locations ?? [] }).sectionsOf({ kind: 'world', worldKind: 'entity', id: 'warden', name: 'Warden' }).map((s) => s.markdown).join('\n');
    expect(md).not.toMatch(/Starts|Unique|Can Also Go|patrols|chance/);
    expect(cut.entities[0]).not.toHaveProperty('routines');
    expect(cut.entities[0]).not.toHaveProperty('kind');
  });
});

describe('the player start label', () => {
  // The help prompt reads the fixed English copy (Q7); the editor reads the catalog. In English they say the same.
  it('reads the same in the editor and in the prompt', () => {
    expect(playerStartLabel()).toBe(PLAYER_START_LABEL);
  });
});
