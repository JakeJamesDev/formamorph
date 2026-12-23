import { describe, it, expect } from 'vitest';
import { bodyFixture } from '@/test/bodyFixture';
import { authoredChipScene, type AuthoredWorld } from './authoredScene';
import { chipValues } from './chipValues';
import { labelsInPlay } from '../presence';
import { NONE_PLACEHOLDER } from '../promptFallbacks';
import { optionRows } from '@/test/traitRows';
import { oneRoutine } from '@/test/routines';
import type { Entity, GameLocation, Stat, Trait, TraitGroup, TraitLink, WorldOption, WorldOverview } from '@/types';
import { phValueId, phValues } from '@/test/placeholderValues';

const jetty: GameLocation = { id: 'jetty', name: 'The Jetty', isStarting: true, aiDescription: 'Wet planks over black water.' };
const landing: GameLocation = { id: 'landing', name: 'The Landing', aiDescription: 'A stone shore below the town.' };

const wren: Entity = { id: 'wren', name: 'Wren', locations: ['jetty'], aiDescription: 'The lamp-keeper.' };
const harrow: Entity = { id: 'harrow', name: 'Harrow', locations: ['landing'], aiDescription: 'Sells maps.' };

const warmth: Stat = { id: 'warmth', name: 'Warmth', type: 'number', description: '', min: 0, max: 100, value: 40, regen: 0, descriptors: [] };
const nerve: Stat = { id: 'nerve', name: 'Nerve', type: 'number', description: '', min: 10, max: 100, regen: 0, descriptors: [] };

const saltborn: Trait = { id: 'saltborn', name: 'Saltborn', isDefault: true, aiDescription: 'Raised on the coast.', modifiers: [] };
const landlocked: Trait = { id: 'landlocked', name: 'Landlocked', aiDescription: 'Never saw the sea.', modifiers: [] };

const world = (over: Partial<AuthoredWorld> = {}): AuthoredWorld => ({
  worldOverview: { name: 'Sedge Landing', description: '', systemPrompt: 'A drowned coast.' } as WorldOverview,
  stats: [warmth, nerve],
  locations: [jetty, landing],
  entities: [wren, harrow],
  traits: [saltborn, landlocked],
  dictionaries: [{
    id: 'book', name: 'Book', entries: [
      { id: 'sea', name: 'The Sea', key: ['sea'], value: 'It takes and does not give back.' },
      { id: 'lamps', name: 'Lamps', key: ['lamp'], value: 'No lamps after dusk.', position: 'before' },
      { id: 'off', name: 'Off', key: ['off'], value: 'Never injected.', enabled: false },
    ],
  }],
  ...over,
});

describe('authoredChipScene and the Entity Name chip', () => {
  const keeper: Entity = { ...wren, aiDescription: '{{char}} keeps the lamps.' };

  it("resolves each entity's text with that entity as its owner", () => {
    expect(chipValues(authoredChipScene(world({ entities: [keeper, harrow] })))('<ENTITIES>'))
      .toContain('Wren keeps the lamps.');
  });

  it("takes the caller's entity resolution beside its own resolve", () => {
    const scene = authoredChipScene(world({ entities: [keeper, harrow] }), {
      resolve: (text) => text,
      resolveEntity: (entity, text) => text.replaceAll('{{char}}', entity.name.toUpperCase()),
    });
    expect(scene.entities[0].aiDescription).toBe('WREN keeps the lamps.');
  });

  it("leaves entity text to a caller's resolve that brings no entity resolution", () => {
    const scene = authoredChipScene(world({ entities: [keeper, harrow] }), { resolve: (text) => text });
    expect(scene.entities[0]).toBe(keeper);
  });
});

describe('authoredChipScene and stranger labels', () => {
  const drifter: Entity = { ...harrow, strangerName: 'the map seller', knownIn: ['landing'] };
  const kin: Entity = { ...wren, id: 'kin', name: 'Kin', persona: true, locations: ['landing'] };
  const peddler: Entity = { ...drifter, id: 'peddler', name: 'Peddler', knownIn: [] };

  it('labels an entity with a Stranger Name that the start rule leaves unmet', () => {
    expect(authoredChipScene(world({ entities: [wren, peddler] })).strangerLabels).toEqual({ peddler: 'the map seller' });
  });

  it('prints the label beside the true name in the roster, as turn one does', () => {
    const at = { location: landing, resolve: (text: string) => text };
    const text = chipValues(authoredChipScene(world({ entities: [wren, peddler] }), at))('<ENTITIES>');
    expect(text).toContain('Peddler');
    expect(text).toContain('stranger name: the map seller');
  });

  it('leaves a met entity and one without a Stranger Name unlabeled', () => {
    const tied: Entity = { ...peddler, relationships: [{ targetId: 'kin', label: 'owes' }] };
    const scene = authoredChipScene(world({ entities: [wren, tied, kin] }), { persona: { ref: { source: 'world', entityId: 'kin' } } });
    expect(scene.strangerLabels).toEqual({});
  });

  it('gives the same labels as play on turn one, for every persona', () => {
    const tied: Entity = { ...peddler, id: 'tied', name: 'Tied', relationships: [{ targetId: 'kin', label: 'owes' }] };
    const plain: Entity = { ...harrow, id: 'plain', name: 'Plain' };
    const entities = [wren, drifter, peddler, tied, plain, kin];
    const w = world({ entities });
    for (const played of [null, kin]) {
      const persona = played ? { ref: { source: 'world' as const, entityId: played.id } } : undefined;
      // Turn one in play: nobody on the met-in-play list, no runtime characters, no story aliases yet.
      const turnOne = labelsInPlay(entities, [], played, w.locations, new Set(), {});
      expect(authoredChipScene(w, { persona }).strangerLabels).toEqual(turnOne);
    }
  });

  it("meets the entity the persona's place covers", () => {
    const labelsFor = (persona?: { ref: { source: 'world'; entityId: string } }) =>
      authoredChipScene(world({ entities: [drifter, kin] }), { persona }).strangerLabels;
    expect(labelsFor({ ref: { source: 'world', entityId: 'kin' } })).toEqual({});
    expect(labelsFor()).toEqual({ harrow: 'the map seller' });
  });
});

describe('authoredChipScene and entity stats', () => {
  const trust: Stat = { id: 'trust', name: 'Trust', type: 'number', description: '', min: 0, max: 100, value: 30, regen: 0, descriptors: [] };
  // An empty Opening list never holds, so Dread's gate keeps it off.
  const dread: Stat = { ...trust, id: 'dread', name: 'Dread', enabledWhen: [{ all: [{ kind: 'opening', openings: [] }] }] };
  const stock: Stat = { id: 'stock', name: 'Stock', type: 'number', description: '', min: 5, max: 50, regen: 0, descriptors: [] };

  it('holds each entity’s switched-on stats at their starting values', () => {
    const scene = authoredChipScene(world({ entities: [{ ...wren, stats: [trust, dread, stock] }, harrow] }));
    expect(scene.ownedStats?.wren.map((s) => [s.name, s.value])).toEqual([['Trust', 30], ['Stock', 5]]);
    expect(scene.ownedStats).not.toHaveProperty('harrow');
    expect(chipValues(scene)('<ENTITIES>')).toContain('Trust: 30/100');
  });

  it("switches each entity's stats with its gates read against its default traits", () => {
    const grim: Trait = { id: 'grim', name: 'Grim', isDefault: true, modifiers: [] };
    const stats: Stat[] = [
      { ...trust, enabledWhen: [{ all: [{ kind: 'trait', id: 'grim', not: true }] }] },
      { ...dread, enabledWhen: [{ all: [{ kind: 'trait', id: 'grim' }] }] },
    ];
    const ownedOf = (traits: Trait[]) => authoredChipScene(world({ entities: [{ ...wren, stats, traits }, harrow] })).ownedStats?.wren.map((s) => s.name);
    expect(ownedOf([grim])).toEqual(['Dread']);
    expect(ownedOf([{ ...grim, isDefault: false }])).toEqual(['Trust']);
  });

  describe('under World Options (Q29)', () => {
    const steady: Trait = { id: 'steady', name: 'Steady', isDefault: true, modifiers: [{ id: 'r0', kind: 'stat', statId: 'trust', facet: 'value', amount: 5 }] };
    const mood: WorldOption = {
      id: 'mood', name: 'Mood', type: 'choice', shownToPlayer: true, midGame: false, default: 'kind', values: [
        { id: 'kind', name: 'Kind', modifiers: optionRows([
          { statId: 'trust', ownerId: 'wren', type: 'starting', value: 20 }, { statId: 'warmth', type: 'starting', value: 10 },
        ]) },
        { id: 'cold', name: 'Cold' },
      ],
    };
    // Wren's Trust and the global Nerve are gated off while Mood is Cold.
    const notCold = { enabledWhen: [{ all: [{ kind: 'option' as const, id: 'mood', valueId: 'cold', not: true as const }] }] };
    const optioned = world({
      options: [mood], stats: [warmth, { ...nerve, ...notCold }], entities: [{ ...wren, stats: [{ ...trust, ...notCold }, stock], traits: [steady] }, harrow],
    });

    it("starts each stat with the default value's starting rows, then the entity's default traits", () => {
      const scene = authoredChipScene(optioned);
      expect(scene.ownedStats?.wren.map((s) => [s.name, s.value])).toEqual([['Trust', 55], ['Stock', 5]]);
      expect(scene.stats.map((s) => [s.name, s.value])).toEqual([['Warmth', 50], ['Nerve', 10]]);
    });

    it("reads a caller's pick over the default, its gates switching an entity's stat and a global stat off", () => {
      const scene = authoredChipScene(optioned, { optionValues: { mood: 'cold' } });
      expect(scene.ownedStats?.wren.map((s) => [s.name, s.value])).toEqual([['Stock', 5]]);
      expect(scene.stats.map((s) => [s.name, s.value])).toEqual([['Warmth', 40]]);
    });
  });

  it('holds none when no entity owns a stat', () => {
    expect(authoredChipScene(world()).ownedStats ?? {}).toEqual({});
  });

  it('carries the Custom Persona entity’s name as the Persona Name, and the player without one', () => {
    const you: Entity = { id: 'you', name: 'Sylvie', customPersona: true };
    expect(chipValues(authoredChipScene(world({ entities: [wren, { ...wren, id: 'p', name: 'Odd', persona: true }, you] })))('header:{{user}}'))
      .toBe('Sylvie');
    expect(chipValues(authoredChipScene(world()))('header:{{user}}')).toBe('the player');
  });

  it("nests the Custom Persona entity's switched-on stats in its block, and no other entity's", () => {
    const you: Entity = { id: 'you', name: 'You', customPersona: true, stats: [stock, dread] };
    const scene = authoredChipScene(world({ entities: [{ ...wren, stats: [trust] }, harrow, you] }));
    const values = chipValues(scene);
    expect(scene.persona).toEqual({ source: 'custom', entity: expect.objectContaining({ id: 'you' }) });
    expect(values('<STATS DESCRIPTION|numbers>')).toBe('Warmth: 40/100\nNerve: 10/100');
    expect(values('<PERSONA>')).toBe('You\n  stats:\n    Stock: 5/50\n');
    expect(values('<PERSONA|nostats>')).toBe('You\n');
  });

  it('reads a linked Blueprint per owner, and never as a player stat', () => {
    const blueprint: Stat = { ...trust, groupId: 'bp' };
    const link = (id: string) => ({ id, originalId: 'trust', kind: 'stat' as const, originalName: 'Trust', groupId: null });
    const scene = authoredChipScene(world({
      stats: [warmth, blueprint],
      statGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
      entities: [
        { ...wren, statLinks: [{ ...link('l1'), overrides: { trust: { value: { value: 60, blueprint: 30 } } } }] },
        { ...harrow, statLinks: [link('l2')] },
      ],
    }));
    expect(scene.stats.map((s) => s.name)).toEqual(['Warmth']);
    expect(scene.ownedStats?.wren.map((s) => [s.name, s.value])).toEqual([['Trust', 60]]);
    expect(scene.ownedStats?.harrow.map((s) => [s.name, s.value])).toEqual([['Trust', 30]]);
  });
});

describe('authoredChipScene', () => {
  it('opens the world at its starting location with the cast the author placed there', () => {
    const scene = authoredChipScene(world());
    expect(scene.location).toBe(jetty);
    expect(scene.presentIds).toEqual(['wren']);
    // No turn has happened, so the scene holds only who is here.
    expect(scene.inSceneIds).toEqual(['wren']);
    expect(scene.entities).toEqual([wren, harrow]);
  });

  it('starts every stat at its authored value, or its minimum when none is set', () => {
    const scene = authoredChipScene(world());
    expect(scene.stats.map((s) => [s.name, s.value])).toEqual([['Warmth', 40], ['Nerve', 10]]);
  });

  it('opens a stat through the seed rule: an authored zero stays zero, then clamps to the range (Q8)', () => {
    const scene = authoredChipScene(world({ stats: [
      { ...warmth, min: -10, value: 0 }, { ...nerve, value: 0 }, { ...warmth, id: 'w2', name: 'Chill', value: 5, starting: 10 },
    ] }));
    expect(scene.stats.map((s) => [s.name, s.value])).toEqual([['Warmth', 0], ['Nerve', 10], ['Chill', 5]]);
  });

  it("nests the Stats chips under the world's stat groups, loose stats first", () => {
    const grouped = world({
      stats: [{ ...warmth, groupId: 'body' }, nerve],
      statGroups: [{ id: 'body', name: 'Body', aiDescription: 'What the cold takes.', parentId: null, order: 0 }],
    });
    expect(chipValues(authoredChipScene(grouped))('<STATS DESCRIPTION|numbers>'))
      .toBe('Nerve: 10/100\nBody:\n  What the cold takes.\n  Warmth: 40/100');
  });

  it('holds the default traits in force and leaves the others out', () => {
    expect(authoredChipScene(world()).traits).toEqual([saltborn]);
  });

  it("holds each entity's default owned traits in force, as the entry step preselects them", () => {
    const keen: Trait = { id: 'keen', name: 'Keen-Eyed', isDefault: true, aiDescription: '{{char}} sees the far shore.', modifiers: [] };
    const idle: Trait = { id: 'idle', name: 'Idle', aiDescription: 'Sits all day.', modifiers: [] };
    const scene = authoredChipScene(world({ entities: [{ ...wren, traits: [keen, idle] }, harrow] }));
    expect(scene.ownedTraits).toEqual({ wren: ['keen'] });
    expect(chipValues(scene)('<ENTITIES>')).toContain('Keen-Eyed: Wren sees the far shore.');
  });

  it("resolves an owned trait's text with its owner and its own pins", () => {
    const coat = { id: 'coat', name: 'Coat', values: phValues(['gray', 'red']) };
    const worn: Trait = {
      id: 'worn', name: 'Red Coat', isDefault: true, aiDescription: '{{char}} wears a {{ph:coat:world:p1}} coat.',
      modifiers: [], placeholderPins: [{ placeholderId: 'coat', value: 'crimson' }],
    };
    const scene = authoredChipScene(world({ entities: [{ ...wren, traits: [worn] }, harrow], placeholders: [coat] }));
    expect(chipValues(scene)('<ENTITIES>')).toContain('Red Coat: Wren wears a crimson coat.');
  });

  describe('linked traits', () => {
    const blueprints: TraitGroup = { id: 'blueprints', name: 'Blueprints', parentId: null, system: 'blueprints' };
    const garb = { id: 'garb', name: 'Garb', values: phValues(['robes', 'chain']) };
    const paladin: Trait = {
      id: 'paladin', name: 'Paladin', groupId: 'blueprints', isDefault: true, modifiers: [],
      aiDescription: '{{char}} swore the oath in {{ph:garb:world:p1}}.',
      placeholderPins: [{ placeholderId: 'garb', valueId: phValueId('robes'), value: 'robes' }],
    };
    const link = (id: string, over: Partial<TraitLink> = {}): TraitLink =>
      ({ id, originalId: 'paladin', kind: 'trait', originalName: 'Paladin', groupId: null, ...over });
    /** A link overriding Paladin's pins list with one plain pin on Garb. */
    const pinning = (id: string, value: string) => link(id, {
      overrides: { paladin: { placeholderPins: { value: [{ placeholderId: 'garb', value }], blueprint: paladin.placeholderPins! } } },
    });
    const linked = (over: Partial<AuthoredWorld> = {}) => world({
      traits: [saltborn, paladin], traitGroups: [blueprints], placeholders: [garb], ...over,
    });

    it("holds a cast entity's default link in force: full text with the link's own pins, and its name in the summary", () => {
      const knight = { ...wren, traitLinks: [pinning('l1', 'silver plate')] };
      const scene = authoredChipScene(linked({ entities: [knight, harrow] }));
      expect(scene.ownedTraits).toEqual({ wren: ['paladin'] });
      const values = chipValues(scene);
      expect(values('<ENTITIES>')).toContain('Paladin: Wren swore the oath in silver plate.');
      expect(values('<ENTITIES|summary>')).toContain('traits: Paladin');
    });

    it("names a cast entity's linked trait for that entity in the summary", () => {
      const vow: Trait = { id: 'vow', name: '{{char}}’s Vow', groupId: 'blueprints', isDefault: true, modifiers: [] };
      const knight = { ...wren, traitLinks: [link('l1', { originalId: 'vow', originalName: 'Vow' })] };
      const values = chipValues(authoredChipScene(linked({ traits: [saltborn, vow], entities: [knight, harrow] })));
      expect(values('<ENTITIES|summary>')).toContain('traits: Wren’s Vow');
    });

    it("names the player in the player's group text", () => {
      const oaths: TraitGroup = { id: 'oaths', name: 'Oaths', aiDescription: '{{char}} is sworn.', parentId: null };
      const sworn: Trait = { id: 'sworn', name: 'Sworn', groupId: 'oaths', isDefault: true, modifiers: [] };
      const values = chipValues(authoredChipScene(linked({ traits: [sworn], traitGroups: [blueprints, oaths] })));
      expect(values('<TRAITS DESCRIPTION>')).toBe('Oaths:\n  The player is sworn.\n  Sworn');
    });

    it("reads a link's own default-on over the original's", () => {
      const knight = { ...wren, traitLinks: [link('l1', { overrides: { paladin: { isDefault: { value: false, blueprint: true } } } })] };
      expect(authoredChipScene(linked({ entities: [knight, harrow] })).ownedTraits).toEqual({});
    });

    it("reads a cast entity's linked trait with the original's pins when the link reads them live", () => {
      const knight = { ...wren, traitLinks: [link('l1')] };
      expect(chipValues(authoredChipScene(linked({ entities: [knight, harrow] })))('<ENTITIES>'))
        .toContain('Paladin: Wren swore the oath in robes.');
    });

    it("reads a blueprint chip in a linked original's text through the entity's own copy", () => {
      const vow: Trait = { id: 'vow', name: 'Vow', groupId: 'blueprints', isDefault: true, modifiers: [], aiDescription: '{{char}} wears {{ph:garb:world:p2}}.' };
      // Wren's copy rewords robes and removes chain, so it reads one fixed value.
      const copy = {
        id: 'wren-garb', name: 'Garb', values: [], blueprintId: 'garb',
        valueOverrides: { [phValueId('robes')]: { text: { value: 'sackcloth', blueprint: 'robes' } }, [phValueId('chain')]: { removed: true as const } },
      };
      const knight = { ...wren, placeholders: [copy], traitLinks: [link('l1', { originalId: 'vow', originalName: 'Vow' })] };
      const values = chipValues(authoredChipScene(linked({ traits: [saltborn, vow], entities: [knight, harrow] })));
      expect(values('<ENTITIES>')).toContain('Vow: Wren wears sackcloth.');
    });

    it("never counts a default Blueprints trait as the player's", () => {
      expect(chipValues(authoredChipScene(linked()))('<TRAITS DESCRIPTION>')).toBe('Saltborn: Raised on the coast.');
    });

    it("holds a Custom Persona entity's default link under the entity, and never folds it into the root", () => {
      const newcomer: Entity = { id: 'cp', name: 'Newcomer', customPersona: true, traitLinks: [pinning('l2', 'plain robes')] };
      const scene = authoredChipScene(linked({ entities: [newcomer, wren, harrow] }));
      expect(scene.ownedTraits).toEqual({ cp: ['paladin'] });
      expect(scene.traits).toEqual([saltborn]);
      // The marked entity is never in the cast, so it opens nowhere.
      expect(scene.presentIds).toEqual(['wren']);
    });
  });

  it('holds every enabled lore entry with its position, since no keyword has fired yet', () => {
    const scene = authoredChipScene(world());
    expect(scene.lore.map((e) => [e.name, e.position ?? 'after'])).toEqual([['The Sea', 'after'], ['Lamps', 'before']]);
  });

  it('has no persona, no notes and no clock', () => {
    const scene = authoredChipScene(world());
    expect(scene.persona).toBeNull();
    expect(scene.notes).toBe('');
    expect(scene.time).toBeNull();
  });

  it('reads nowhere for a world with no locations', () => {
    const scene = authoredChipScene(world({ locations: [], entities: [] }));
    expect(scene.location).toBeNull();
    expect(chipValues(scene)('<LOCATION>')).toBe(NONE_PLACEHOLDER);
  });

  it('resolves a placeholder chip against a fresh roll, so a Wildcard shows a value and not its token', () => {
    const w = world({
      worldOverview: { name: 'Sedge Landing', description: '', systemPrompt: 'The tide is {{ph:tide:world:p1}}.' } as WorldOverview,
      placeholders: [{ id: 'tide', name: 'Tide', values: phValues(['out']) }],
    });
    expect(chipValues(authoredChipScene(w))('<WORLD DESCRIPTION>')).toBe('The tide is out.');
  });

  it('takes the Opening instrument’s overrides: traits, settled stats, location and resolution', () => {
    const settled = [{ ...warmth, value: 77 }];
    const scene = authoredChipScene(world(), {
      activeTraitIds: ['landlocked'],
      stats: settled,
      location: landing,
      resolve: (text) => text.replace('Harrow', 'Peddler'),
    });
    expect(scene.traits).toEqual([landlocked]);
    expect(scene.stats).toBe(settled);
    expect(scene.location).toBe(landing);
    expect(scene.presentIds).toEqual(['harrow']);
    expect(chipValues(scene)('<ENTITIES|name>')).toBe('Peddler');
  });

  it('treats a null location override as nowhere, not as a missing field', () => {
    expect(authoredChipScene(world(), { location: null }).location).toBeNull();
  });

  it("starts an Equipped placement equipped in its owner's Body (Q51)", () => {
    const scene = authoredChipScene(world({
      items: [{ id: 'lamp', name: 'Lamp', slotRule: { mode: 'either', slotIds: ['hand'] }, modifiers: [], equipRequires: [] }],
      placements: [{ id: 'p1', where: { kind: 'entity', id: 'wren' }, quantity: 1, equipped: true, source: { kind: 'item', itemId: 'lamp' } }],
      slots: [{ id: 'hand', name: 'Hand' }], bodies: [bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'hand' }] })],
    }));
    expect(scene.itemInstances?.[0]).toMatchObject({ where: { kind: 'entity', id: 'wren' }, equipped: { slotId: 'hand' } });
  });
});

describe('authoredChipScene and the new game’s defaults (D10)', () => {
  const key = { id: 'key', name: 'Key', modifiers: [], equipRequires: [] };
  const onYou = { id: 'p-key', where: { kind: 'you' as const }, quantity: 1, source: { kind: 'item' as const, itemId: 'key' } };
  const needsKey = [{ all: [{ kind: 'item' as const, id: 'key', status: 'owned' as const, owner: { kind: 'you' as const } }] }];
  const bearer: Trait = { id: 'bearer', name: 'Bearer', isDefault: true, aiDescription: 'Carries the key.', modifiers: [], requires: needsKey };
  const porter: Entity = { id: 'porter', name: 'Porter', kind: 'unique', routines: oneRoutine([{ id: 's', place: 'jetty', weight: 1, schedule: [] }]).map((r) => ({ ...r, requires: needsKey })) };
  const tide: Stat = { ...warmth, id: 'tide', name: 'Tide', enabledWhen: [{ all: [{ kind: 'time', dayparts: ['night'] }] }] };
  const keyed = (placements: AuthoredWorld['placements'], defaultTime?: 'night') => world({
    traits: [bearer], entities: [porter], stats: [tide], items: [key], placements,
    worldOverview: { name: 'Sedge', systemPrompt: '', ...(defaultTime && { defaultTime }) } as WorldOverview,
  });
  const read = (scene: ReturnType<typeof authoredChipScene>) =>
    ({ traits: scene.traits.map((t) => t.id), stats: scene.stats.map((s) => s.id), cast: scene.presentIds });

  it('holds a default trait, a stat and a character only while their gates hold at the start', () => {
    expect(read(authoredChipScene(keyed([onYou], 'night'), { location: jetty }))).toEqual({ traits: ['bearer'], stats: ['tide'], cast: ['porter'] });
    expect(read(authoredChipScene(keyed([]), { location: jetty }))).toEqual({ traits: [], stats: [], cast: [] });
  });

  it('keeps the placement a caller passes', () => {
    const scene = authoredChipScene(keyed([onYou]), {
      location: jetty, sample: { pick: () => null, at: { now: 0, offLocationIds: new Set() } },
    });
    expect([...scene.presentIds]).toEqual([]);
  });

  it('keeps the traits and stats a caller passes', () => {
    const scene = authoredChipScene(keyed([]), {
      location: jetty, activeTraitIds: ['bearer'], stats: [{ ...tide, value: 1 }],
    });
    expect(read(scene)).toMatchObject({ traits: ['bearer'], stats: ['tide'] });
  });
});
