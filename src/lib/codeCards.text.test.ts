import { describe, expect, it } from 'vitest';
import { codeCard, scopedKind, type CodeCard, type CodeCardItem } from './codeCards';
import { statBoxLookup, statBoxLookups, traitBoxSelf, type CodeCardWorld } from './codeWorldLookup';
import { allPlaceholders, placeholderOwners } from './placeholderHomes';
import { chipValueFor } from './placeholderTree';
import { cardWorldNames, statBoxAnalysisOptions } from './statCodeBoxOptions';
import type { StatCodeResult } from './statCodeExecutor';
import { scriptSurface, WORLD_SCRIPT_SURFACE } from './statCodeSurface';
import { statCodeOwners } from './statCodeTargets';
import { testCodeSnapshotOf, type StatCodeWorld } from './statCodeTestRun';
import { worldToolSurface } from './tools/worldToolSurface';
import { allRows, homeOptions, readRow, ROW_IDS } from '@/test/scriptNameTable';
import type { Body, Slot, Currency, Dictionary, DictionaryEntry, Effect, Entity, GameLocation, Item, Placeholder, Placement, Requirement, Script, Stat, StatGroup, StatLink, Trait, TraitLink } from '@/types';

/** The card of a name written as text: every form, the rulings for each case, and the entry play reads. */

const CARDLESS = new Set(['opening', 'mediaEntry', 'layer']);
const gated: Requirement[] = [{ all: [{ kind: 'opening', openings: [] }] }];
const stat = (id: string, name: string): Stat => ({ id, name, type: 'number', description: id, min: 0, max: 100, value: 1, regen: 0, descriptors: [] });
const trait = (id: string, name: string): Trait => ({ id, name, playerDescription: id, aiDescription: '', modifiers: [] });
const hair = (id: string): Placeholder => ({ id, name: 'Hair', roll: false, values: [{ id, text: id }] });
const book = (id: string, name: string, entryId: string): Dictionary => ({
  id, name, description: id, entries: [{ id: entryId, name: 'Wolf', key: ['wolf'], value: '', enabled: true, constant: false } as DictionaryEntry],
});
const place = (id: string, name: string, extra: Partial<GameLocation> = {}): GameLocation => ({ id, name, playerDescription: id, ...extra });
const person = (id: string, name: string, extra: Partial<Entity> = {}): Entity => ({ id, name, playerDescription: id, ...extra });
const torch = (id: string): Item => ({ id, name: 'Torch', playerDescription: id, modifiers: [] }) as unknown as Item;

interface Given {
  stats?: Stat[];
  traits?: Trait[];
  entities?: Entity[];
  placeholders?: Placeholder[];
  dictionaries?: Dictionary[];
  statGroups?: StatGroup[];
  locations?: GameLocation[];
  items?: Item[];
  worldScripts?: Script[];
  effects?: Effect[];
  currencies?: Currency[];
  placements?: Placement[];
  bodies?: Body[];
  slots?: Slot[];
}

function setup(given: Given) {
  const world = {
    stats: [stat('probe', 'Probe'), ...given.stats ?? []], statGroups: given.statGroups ?? [], traits: given.traits ?? [], traitGroups: [],
    entities: given.entities ?? [], entityGroups: [], placeholders: given.placeholders ?? [], placeholderGroups: [],
    dictionaries: given.dictionaries ?? [], locations: given.locations ?? [], items: given.items ?? [],
    placements: given.placements ?? [], effects: given.effects ?? [], currencies: given.currencies ?? [],
    bodies: given.bodies ?? [], slots: given.slots ?? [],
  } as unknown as StatCodeWorld;
  const cardWorld = {
    ...world, placeholders: allPlaceholders(world), placeholderOwners: placeholderOwners(world), worldScripts: given.worldScripts,
  } as CodeCardWorld;
  const lookup = statBoxLookup(statCodeOwners(cardWorld), { owner: null, timing: 'after', self: traitBoxSelf('', '') }, cardWorld);
  const options = statBoxAnalysisOptions(cardWorldNames(cardWorld), {
    selfName: '', surface: scriptSurface(WORLD_SCRIPT_SURFACE, 'after'), lookup,
  });
  return {
    lookup,
    cardWorld,
    /** The card for the name under the caret `|`. */
    card: (doc: string): CodeCard | null => codeCard(doc.replace('|', ''), doc.indexOf('|'), options),
    async run(code: string): Promise<StatCodeResult> {
      const home = { kind: 'globalStat', stat: world.stats![0] } as const;
      const outcome = await testCodeSnapshotOf(world, 'after').run({ home, timing: 'after', code });
      expect(outcome.error).toBeNull();
      return outcome;
    },
  };
}

const rows = (card: CodeCard | null) => card?.rows?.map((row) => `${row.label}: ${row.value}`);
const itemId = (item: CodeCardItem | undefined) => item && Object.values(item).find((each) => each !== item.kind);

describe('each form of text in the shared table', () => {
  const textRows = allRows().filter(({ kind, form }) => form !== 'key' && !CARDLESS.has(kind));

  it.each(textRows)('has the card of its entry: $row.id', ({ kind, row }) => {
    const { code, from } = readRow(row);
    const card = codeCard(code, from, homeOptions(row.home));
    // An entry's card names its dictionary.
    if (kind === 'dictionaryEntry') expect(card?.signature.path).toBe('dictionaries.Fauna.entries.Wolf');
    else expect(itemId(card?.item)).toBe(ROW_IDS[row.name]);
    expect(card?.rows?.map((each) => each.label)).not.toContain('Same Name');
  });
});

describe('which card a name gets', () => {
  const cellars = [place('a', 'Cellar'), place('b', 'Cellar')];

  it('shows the first of two places for location.move, and the later one for give, each with Same Name', () => {
    const world = setup({ locations: cellars, items: [torch('t')] });
    const moved = world.card('location.move("Cel|lar");');
    expect(moved?.item).toEqual({ kind: 'location', locationId: 'a' });
    expect(moved?.description).toBe('a');
    expect(rows(moved)).toContain('Same Name: 2 locations');
    const given = world.card('items.Torch.give("Cel|lar");');
    expect(given?.item).toEqual({ kind: 'location', locationId: 'b' });
    expect(rows(given)).toContain('Same Name: 2 locations');
  });

  it('shows one place alone for its id', () => {
    const card = setup({ locations: cellars }).card('location.move("|b");');
    expect(card?.item).toEqual({ kind: 'location', locationId: 'b' });
    expect(rows(card)?.join()).not.toContain('Same Name');
  });

  it.each([
    ['two places compared', { locations: cellars }, 'location.name === "Cel|lar";', 'locations.Cellar'],
    ['two places before in', { locations: cellars }, '"Cel|lar" in locations;', 'locations.Cellar'],
    ['two items compared', { items: [torch('a'), torch('b')] }, 'persona.items[0].item === "Tor|ch";', 'items.Torch'],
  ])('shows only the signature and the row for %s', (_name, given, doc, path) => {
    const card = setup(given).card(doc);
    expect(card?.signature.path).toBe(path.replace(/^locations\./, ''));
    expect(card?.rows).toHaveLength(1);
    expect(card?.rows?.[0].label).toBe('Same Name');
    expect(card?.description).toBeUndefined();
    expect(card?.item).toBeUndefined();
  });

  it.each([
    ['location.move, where a gate can leave out the first', [place('a', 'Cellar', { enabledWhen: gated }), place('b', 'Cellar')], 'location.move("Cel|lar");'],
    ['give, where a gate can leave out the later', [place('a', 'Cellar'), place('b', 'Cellar', { enabledWhen: gated })], 'items.Torch.give("Cel|lar");'],
  ])('shows only the row for %s', (_name, locations, doc) => {
    const card = setup({ locations, items: [torch('t')] }).card(doc);
    expect(rows(card)).toEqual(['Same Name: 2 locations']);
    expect(card?.item).toBeUndefined();
  });

  it.each(['location.name === "Cel|ar";', 'persona.items[0].item === "Tor|ches";', 'effects.x.apply("No|body");'])(
    'has no card for a name the world lacks: %s', (doc) => {
      expect(setup({ locations: cellars, items: [torch('a')] }).card(doc)).toBeNull();
    },
  );

  it('has no card for args.x in a World Tool, or for plain text', () => {
    const { card, lookup, cardWorld } = setup({ locations: cellars });
    expect(card('const a = "Cel|lar";')).toBeNull();
    const options = statBoxAnalysisOptions(cardWorldNames(cardWorld), {
      selfName: '', surface: worldToolSurface([{ name: 'x', type: 'string', description: '' } as never], 'after'), lookup,
    });
    const doc = 'args.x === "Cellar";';
    expect(codeCard(doc, doc.indexOf('Cel') + 1, options)).toBeNull();
  });

  it('shows the signature alone where the editor has no card lookup', () => {
    const options = statBoxAnalysisOptions(cardWorldNames(setup({ items: [torch('a'), torch('b')] }).cardWorld), {
      selfName: '', surface: scriptSurface(WORLD_SCRIPT_SURFACE, 'after'),
    });
    const doc = 'persona.items[0].item === "Torch";';
    const card = codeCard(doc, doc.indexOf('Torch') + 1, options);
    expect(card?.signature.path).toBe('items.Torch');
    expect(card?.rows).toBeUndefined();
    expect(card?.item).toBeUndefined();
  });

  it.each([
    ['return Object.values(stats)[0].name === "Probe";', 'Probe', 'stats.Probe'],
    ['return Object.values(traits)[0].name === "Brave";', 'Brave', 'traits.Brave'],
  ])('shows the signature of %s without a card lookup', (doc, name, path) => {
    const names = cardWorldNames(setup({ traits: [trait('g', 'Brave')] }).cardWorld);
    const options = statBoxAnalysisOptions(names, { selfName: 'Probe', surface: scriptSurface(WORLD_SCRIPT_SURFACE, 'after') });
    expect(codeCard(doc, doc.indexOf(`"${name}"`) + 2, options)?.signature.path).toBe(path);
  });
});

describe('text that fits an entity and a location', () => {
  const given = { entities: [person('e', 'Harbor')], locations: [place('l', 'Harbor')], items: [torch('t')] };

  it('shows the place for a call, and names both kinds in the row', () => {
    const card = setup(given).card('items.Torch.give("Har|bor");');
    expect(card?.item).toEqual({ kind: 'location', locationId: 'l' });
    expect(rows(card)?.filter((row) => row.startsWith('Same Name'))).toEqual(['Same Name: 1 entity, 1 location']);
  });

  it('shows both kinds and the row for compared text', () => {
    const { code, from } = readRow({ code: 'return args.from.name === "«Harbor»";' });
    const card = codeCard(code, from, { ...homeOptions('item'), lookup: setup(given).lookup });
    expect(scopedKind(card!.signature)).toBe('entity or location');
    expect(card?.signature.path).toBe('Harbor');
    expect(rows(card)).toEqual(['Same Name: 1 entity, 1 location']);
    expect(card?.item).toBeUndefined();
  });

  it.each([
    ['the place', [place('l', 'Harbor', { enabledWhen: gated })]],
    ['the place’s parent', [place('p', 'Coast', { enabledWhen: gated }), place('l', 'Harbor', { parentId: 'p' })]],
  ])('shows only the row where a gate on %s can take it out of play', (_where, locations) => {
    const card = setup({ ...given, locations }).card('items.Torch.give("Har|bor");');
    expect(scopedKind(card!.signature)).toBe('entity or location');
    expect(rows(card)).toEqual(['Same Name: 1 entity, 1 location']);
    expect(card?.item).toBeUndefined();
  });
});

describe('compared text over several owners', () => {
  const stats = (id: string) => person(id, id === 'm' ? 'Mara' : 'Tom', { stats: [stat(`grit-${id}`, 'Grit')] });

  it('lists You, then the entity, for a global and an own stat', () => {
    const card = setup({ stats: [stat('g', 'Grit')], entities: [stats('m')] }).card('Object.values(stats)[0].name === "Gr|it";');
    expect(card?.signature).toEqual({ kind: 'stat', path: 'stats.Grit', type: 'Stat' });
    expect(rows(card)).toEqual(['Owners: You, Mara']);
  });

  it('lists You, then the entity, for a global and an own trait', () => {
    const card = setup({ traits: [trait('g', 'Brave')], entities: [person('m', 'Mara', { traits: [trait('o', 'Brave')] })] })
      .card('Object.values(traits)[0].name === "Bra|ve";');
    expect(rows(card)).toEqual(['Owners: You, Mara']);
  });

  it('lists World, then the entity, for a world and an owned placeholder', () => {
    const card = setup({ placeholders: [hair('w')], entities: [person('m', 'Mara', { placeholders: [hair('o')] })] })
      .card('Object.values(placeholders)[0].name === "Ha|ir";');
    expect(rows(card)).toEqual(['Owners: World, Mara']);
  });

  it('shows the clash with the largest list’s count', () => {
    const mara = person('m', 'Mara', { stats: [stat('a', 'Grit'), stat('b', 'Grit')] });
    const card = setup({ entities: [mara, stats('t')] }).card('Object.values(stats)[0].name === "Gr|it";');
    expect(rows(card)).toEqual(['Same Name: 2 stats']);
  });

  it('shows the clash for dictionary entries of two dictionaries', () => {
    const card = setup({ dictionaries: [book('a', 'Fauna', 'e1'), book('b', 'Flora', 'e2')] })
      .card('dictionaries.Fauna.entries.Wolf.name === "Wo|lf";');
    expect(rows(card)).toEqual(['Same Name: 2 entries']);
  });

  const blueprints = { id: 'bp', name: 'Blueprints', system: 'blueprints' } as StatGroup;
  const linksGrit = (id: string, name: string, own: Partial<Entity> = {}) => person(id, name, {
    ...own, statLinks: [{ id: `l-${id}`, originalId: 'shared', kind: 'stat', originalName: 'Grit', groupId: null } as StatLink],
  });
  const sharedGrit = { ...stat('shared', 'Grit'), groupId: 'bp' };
  const gritText = 'Object.values(stats)[0].name === "Gr|it";';

  it('lists You, then the entity that links a Blueprint stat, beside a global stat of that name', () => {
    const card = setup({ statGroups: [blueprints], stats: [stat('g', 'Grit'), sharedGrit], entities: [linksGrit('m', 'Mara')] }).card(gritText);
    expect(rows(card)).toEqual(['Owners: You, Mara']);
  });

  it('lists each entity that links one Blueprint stat', () => {
    const card = setup({ statGroups: [blueprints], stats: [sharedGrit], entities: [linksGrit('m', 'Mara'), linksGrit('t', 'Tom')] }).card(gritText);
    expect(rows(card)).toEqual(['Owners: Mara, Tom']);
  });

  it('shows the clash where one entity links a stat and has its own of that name', () => {
    const mara = linksGrit('m', 'Mara', { stats: [stat('o', 'Grit')] });
    expect(rows(setup({ statGroups: [blueprints], stats: [sharedGrit], entities: [mara] }).card(gritText))).toEqual(['Same Name: 2 stats']);
  });

  it('shows the clash where one entity links a world trait and has its own of that name', () => {
    const mara = person('m', 'Mara', {
      traits: [trait('o', 'Brave')], traitLinks: [{ id: 'l', originalId: 'g', kind: 'trait', originalName: 'Brave', groupId: null } as TraitLink],
    });
    const card = setup({ traits: [trait('g', 'Brave')], entities: [mara] }).card('Object.values(traits)[0].name === "Bra|ve";');
    expect(rows(card)).toEqual(['Same Name: 2 traits']);
  });

  it('shows the clash where one entity has a Copy and its own placeholder of that name', () => {
    const mara = person('m', 'Mara', { placeholders: [{ ...hair('copy'), blueprintId: 'w' }, hair('o')] });
    const card = setup({ placeholders: [hair('w')], entities: [mara] }).card('Object.values(placeholders)[0].name === "Ha|ir";');
    expect(rows(card)).toEqual(['Same Name: 2 placeholders']);
  });

  it('reads one owner’s entry under its owner', () => {
    const card = setup({ entities: [stats('m')] }).card('Object.values(stats)[0].name === "Gr|it";');
    expect(card?.signature.path).toBe('entities.Mara.stats.Grit');
    expect(card?.item).toEqual({ kind: 'stat', statId: 'grit-m', entityId: 'm' });
  });
});

describe('the path of the entry a comparison reads', () => {
  const compared = (map: string, name: string) => `Object.values(${map})[0].name === "${name.slice(0, 2)}|${name.slice(2)}";`;
  const color = (id: string, ownerId: string): Placeholder => ({ id, name: 'Color', roll: false, ownerId, values: [{ id, text: id }] });

  it.each([
    ['an entity', { entities: [person('m', 'Mara', { placeholders: [hair('o')] })] }, 'entities.Mara.placeholders.Hair'],
    ['an item', { items: [{ ...torch('t'), placeholders: [hair('o')] } as Item] }, 'items.Torch.placeholders.Hair'],
    ['a dictionary', { dictionaries: [{ ...book('a', 'Fauna', 'e1'), placeholders: [hair('o')] }] }, 'dictionaries.Fauna.placeholders.Hair'],
  ])('names %s before its placeholder', (_owner, given, path) => {
    expect(setup(given).card(compared('placeholders', 'Hair'))?.signature.path).toBe(path);
  });

  it('names the parent of a nested placeholder', () => {
    const card = setup({ placeholders: [{ ...hair('w'), values: [chipValueFor('c')] }, color('c', 'w')] }).card(compared('placeholders', 'Color'));
    expect(card?.signature.path).toBe('placeholders.Hair.Color');
  });

  it('names the entity before its own trait', () => {
    const card = setup({ entities: [person('m', 'Mara', { traits: [trait('o', 'Brave')] })] }).card(compared('traits', 'Brave'));
    expect(card?.signature.path).toBe('entities.Mara.traits.Brave');
  });

  it('names the dictionary that holds the entry', () => {
    const empty: Dictionary = { id: 'z', name: 'Flora', description: '', entries: [{ id: 'other', name: 'Fern', key: [], value: '', enabled: true, constant: false } as DictionaryEntry] };
    const card = setup({ dictionaries: [empty, book('a', 'Fauna', 'e1')] }).card('dictionaries.Fauna.entries.Wolf.name === "Wo|lf";');
    expect(card?.signature.path).toBe('dictionaries.Fauna.entries.Wolf');
  });

  it.each([
    ['traits', 'Brave', { traits: [trait('a', 'Brave'), trait('b', 'Brave')] }],
    ['placeholders', 'Hair', { placeholders: [hair('a'), hair('b')] }],
  ])('leaves the owner out where clashing %s sit in two lists', (map, name, shared) => {
    const own = name === 'Hair' ? { placeholders: [hair('c')] } : { traits: [trait('c', 'Brave')] };
    const card = setup({ ...shared, entities: [person('m', 'Mara', own)] }).card(compared(map, name));
    expect(card?.signature.path).toBe(`${map}.${name}`);
    expect(card?.rows?.map((row) => row.label)).toEqual(['Same Name']);
  });

  it('reads a linked Blueprint stat under the entity that links it, and lists that entity', () => {
    const linked = { statGroups: [{ id: 'bp', name: 'Blueprints', system: 'blueprints' } as StatGroup], stats: [{ ...stat('g', 'Grit'), groupId: 'bp' }] };
    const mara = person('m', 'Mara', { statLinks: [{ id: 'l', originalId: 'g', kind: 'stat', originalName: 'Grit', groupId: null } as StatLink] });
    const doc = 'Object.values(stats)[0].name === "Gr|it";';
    const alone = setup({ ...linked, entities: [mara] }).card(doc);
    expect(alone?.signature.path).toBe('entities.Mara.stats.Grit');
    const several = setup({ ...linked, entities: [mara, person('t', 'Tom', { stats: [stat('o', 'Grit')] })] }).card(doc);
    expect(rows(several)).toEqual(['Owners: Mara, Tom']);
  });

  it('names no parent where clashing placeholders sit under two', () => {
    const under = (id: string, name: string, child: string): Placeholder => ({ ...hair(id), name, values: [chipValueFor(child)] });
    const card = setup({ placeholders: [under('h', 'Hair', 'c'), under('e', 'Eyes', 'd'), color('c', 'h'), color('d', 'e')] })
      .card(compared('placeholders', 'Color'));
    expect(card?.signature.path).toBe('placeholders.Color');
    expect(rows(card)).toEqual(['Same Name: 2 placeholders']);
  });

  it('leaves the description out of a clash in one list', () => {
    const card = setup({ entities: [person('m', 'Mara', { stats: [stat('a', 'Grit'), stat('b', 'Grit')] })] }).card(compared('stats', 'Grit'));
    expect(card?.signature.path).toBe('entities.Mara.stats.Grit');
    expect(card?.description).toBeUndefined();
    expect(card?.item).toBeUndefined();
  });

  it('answers through the lookups the editor binds to each box', () => {
    const { cardWorld } = setup({ locations: [place('a', 'Cellar')] });
    const options = statBoxAnalysisOptions(cardWorldNames(cardWorld), {
      selfName: '', surface: scriptSurface(WORLD_SCRIPT_SURFACE, 'after'),
      lookup: statBoxLookups(cardWorld)({ owner: null, timing: 'after', self: traitBoxSelf('', '') }),
    });
    const doc = 'location.name === "Cellar";';
    expect(codeCard(doc, doc.indexOf('Cellar') + 1, options)?.item).toEqual({ kind: 'location', locationId: 'a' });
  });
});

describe('the entry a call picks, against the sandbox', () => {
  const locations = [place('a', 'Cellar'), place('b', 'Cellar')];
  const both = { entities: [person('e', 'Harbor'), person('mover', 'Ann')], locations: [place('l', 'Harbor')] };
  const items = [torch('t')];
  const cardId = (given: Given, doc: string) => itemId(setup(given).card(doc)?.item);

  it('is the one location.move reads', async () => {
    const { worldWrites } = await setup({ locations }).run('location.move("Cellar");');
    expect(worldWrites?.location).toBe('a');
    expect(cardId({ locations }, 'location.move("Cel|lar");')).toBe(worldWrites?.location);
  });

  it('is the one an entity’s move reads', async () => {
    const given = { locations, entities: [person('mover', 'Ann')] };
    const outcome = await setup(given).run('entities.Ann.move("Cellar");');
    const moved = outcome.worldWrites?.entities?.[0];
    expect(moved).toMatchObject({ kind: 'move', location: 'a' });
    expect(cardId(given, 'entities.Ann.move("Cel|lar");')).toBe('a');
  });

  it('is the one give reads, a location before an entity', async () => {
    const given = { ...both, items };
    const outcome = await setup(given).run('items.Torch.give("Harbor");');
    const gain = outcome.worldWrites?.inventory?.find((write) => write.kind === 'gain');
    expect(gain).toMatchObject({ to: { kind: 'location', id: 'l' } });
    expect(cardId(given, 'items.Torch.give("Har|bor");')).toBe('l');
    const later = { locations, items };
    const second = (await setup(later).run('items.Torch.give("Cellar");')).worldWrites?.inventory?.[0];
    expect(second).toMatchObject({ to: { id: 'b' } });
    expect(cardId(later, 'items.Torch.give("Cel|lar");')).toBe('b');
  });

  it('is the one moveTo reads', async () => {
    const placements: Placement[] = [{ id: 'i', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 't' } }];
    const given = { ...both, items, placements };
    const outcome = await setup(given).run('items.Torch.instances[0].moveTo("Harbor");');
    expect(outcome.worldWrites?.inventory?.[0]).toMatchObject({ to: { kind: 'location', id: 'l' } });
    expect(cardId(given, 'items.Torch.instances[0].moveTo("Har|bor");')).toBe('l');
  });
});

describe('the one of two entities a call reads, against the sandbox', () => {
  const holds = (entity: string, quantity: number): Placement =>
    ({ id: `held-${entity}`, where: { kind: 'entity', id: entity }, quantity, source: { kind: 'item', itemId: 't' } });
  const given: Given = {
    entities: [person('a', 'Mara'), person('b', 'Mara')],
    items: [torch('t')],
    placements: [holds('a', 3), holds('b', 7)],
    effects: [{ id: 'p', name: 'Poisoned', duration: { kind: 'permanent' }, modifiers: [] } as unknown as Effect],
    currencies: [{ id: 'c', name: 'Gold', backing: { kind: 'items', items: [{ itemId: 't', worth: 1 }] } }],
  };

  it.each([
    ['effects.Poisoned.apply("Ma|ra");', { holder: { kind: 'entity', id: 'b' } }],
    ['effects.Poisoned.apply("Mara", { from: "Ma|ra" });', { from: { kind: 'entity', id: 'b' } }],
    ['effects.Poisoned.remove("Ma|ra");', { kind: 'remove', holder: { kind: 'entity', id: 'b' } }],
  ])('is the one the card shows: %s', async (marked, write) => {
    const world = setup(given);
    expect(itemId(world.card(marked)?.item)).toBe('b');
    const { worldWrites } = await world.run(marked.replace('|', ''));
    expect(worldWrites?.effects?.[0]).toMatchObject(write);
  });

  it.each([
    'return currencies.Gold.balance("Ma|ra");',
    'return currencies.Gold.pay("Ma|ra", persona, 7) ? 7 : 0;',
  ])('is the one whose money %s reads', async (marked) => {
    const world = setup(given);
    expect(itemId(world.card(marked)?.item)).toBe('b');
    // Only the later Mara holds seven.
    expect((await world.run(marked.replace('|', ''))).value).toBe(7);
  });
});

describe('Find All Uses with two items named Torch', () => {
  const world = () => setup({
    items: [torch('a'), torch('b')],
    worldScripts: [{ id: 's', timing: 'after', code: 'persona.items[0].item === "Torch";\nitems.Torch;' }],
  });

  it('lists the compared line for both and the key line for the one it reads', () => {
    const lines = (id: string) => world().lookup.uses({ kind: 'item', itemId: id }).map((use) => use.line);
    expect(lines('a')).toEqual([1]);
    expect(lines('b')).toEqual([1, 2]);
  });
});

describe('a Body and a Slot', () => {
  const slot = (id: string, name: string): Slot => ({ id, name });
  const body = (id: string, name: string, slotIds: string[], capacity?: number): Body =>
    ({ id, name, backdrop: { kind: 'plain' }, aspect: 1, entries: slotIds.map((slotId) => ({ slotId, boxes: [], ...(capacity && { capacity }) })) });
  const worn = (id: string, name: string, slotIds: string[]): Item =>
    ({ id, name, modifiers: [], slotRule: { mode: 'either', slotIds } }) as unknown as Item;
  const slots = [slot('l', 'Left Hand'), slot('h', 'Head'), slot('t', 'Tail')];
  const bodies = [body('human', 'Human', ['l', 'h']), body('wolf', 'Wolf', ['h'], 2)];

  it('shows a Body’s Slots with their capacity, and Default on the first Body', () => {
    const world = setup({ slots, bodies });
    const first = world.card('persona.body = "Hu|man";');
    expect(first?.signature).toEqual({ kind: 'body', path: 'Human', type: 'Body' });
    expect(rows(first)).toEqual(['Slots: Left Hand, Head', 'Default: Yes']);
    expect(first?.item).toEqual({ kind: 'body', bodyId: 'human' });
    expect(rows(world.card('persona.body = "Wo|lf";'))).toEqual(['Slots: Head ×2']);
    expect(rows(setup({ bodies: [body('bare', 'Bare', [])] }).card('persona.body = "Ba|re";'))?.[0]).toBe('Slots: None');
  });

  it('shows a Slot’s Bodies and the items that fit it, and None for a Slot nothing uses', () => {
    const world = setup({ slots, bodies, items: [worn('c', 'Cap', ['h']), worn('r', 'Ring', ['l', 'h'])] });
    const head = world.card('persona.items[0].slot === "He|ad";');
    expect(head?.signature).toEqual({ kind: 'equipSlot', path: 'Head', type: 'Slot' });
    expect(rows(head)).toEqual(['Bodies: Human, Wolf ×2', 'Items That Fit: Cap, Ring']);
    expect(head?.item).toEqual({ kind: 'equipSlot', slotId: 'h' });
    expect(rows(world.card('persona.items[0].slot === "Ta|il";'))).toEqual(['Bodies: None', 'Items That Fit: None']);
  });

  it('leaves an unnamed Slot, Body and item out of the lists', () => {
    const body = (id: string, name: string, slotIds: string[]): Body =>
      ({ id, name, backdrop: { kind: 'plain' }, aspect: 1, entries: slotIds.map((slotId) => ({ slotId, boxes: [] })) });
    const fits = (id: string, name: string): Item => ({ ...torch(id), name, slotRule: { mode: 'either', slotIds: ['head'] } });
    const given = setup({
      slots: [{ id: 'head', name: 'Head' }, { id: 'bare', name: '' }],
      bodies: [body('w', 'Wolf', ['bare', 'head']), body('n', '', ['head'])], items: [fits('a', 'Hat'), fits('b', '')],
    });
    expect(rows(given.card('persona.body = "Wo|lf";'))).toContain('Slots: Head');
    expect(rows(given.card('persona.items[0].equip("He|ad");'))).toEqual(['Bodies: Wolf', 'Items That Fit: Hat']);
  });

  it('ends a list of more than 12 items with "and N more"', () => {
    const items = Array.from({ length: 14 }, (_, index) => worn(`i${index}`, `Item ${index}`, ['h']));
    expect(rows(setup({ slots, items }).card('persona.items[0].slot === "He|ad";'))?.[1]).toMatch(/Item 11 and 2 more$/);
  });

  // `equip` passes a string no Slot is named through as a Slot id, so a name wins over an id.
  it('reads a Slot id in equip, and lists that line', () => {
    const item = worn('c', 'Cap', ['h']);
    const equip = 'items.Cap.give(1);\nentities.Ann.items[0].equip("h");';
    const world = setup({ slots, items: [item], worldScripts: [{ id: 'w', name: 'Weather', code: equip }] as never });
    const card = world.card('persona.items[0].equip("|h");');
    expect(card?.signature).toEqual({ kind: 'equipSlot', path: 'h', type: 'Slot' });
    expect(card?.item).toEqual({ kind: 'equipSlot', slotId: 'h' });
    expect(world.lookup.uses({ kind: 'equipSlot', slotId: 'h' }).map((use) => use.line)).toEqual([2]);
    expect(world.card('persona.items[0].slot === "|h";')).toBeNull();
    const shadowed = setup({ slots: [slot('l', 'h'), slot('h', 'Head')] });
    expect(shadowed.card('persona.items[0].equip("|h");')?.item).toEqual({ kind: 'equipSlot', slotId: 'l' });
  });

  it('lists each compared line under the Body or Slot it names, and no other', () => {
    const code = 'return persona.body.name === "Human";\nreturn persona.body.name === "Wolf";\n'
      + 'return persona.items[0].slot === "Head";\nreturn persona.items[0].slot === "Tail";';
    const world = setup({ slots, bodies, worldScripts: [{ id: 'w', name: 'Weather', code }] as never });
    const lines = (item: CodeCardItem) => world.lookup.uses(item).map((use) => use.line);
    expect(lines({ kind: 'body', bodyId: 'human' })).toEqual([1]);
    expect(lines({ kind: 'equipSlot', slotId: 'h' })).toEqual([3]);
  });

  // A shared name gives no card item, so these lines are matched by name.
  it('lists a shared name’s line under each Body or Slot that has it, and no other', () => {
    const code = 'return persona.body.name === "Wolf";\nreturn persona.items[0].slot === "Left Hand";';
    const world = setup({
      slots: [slot('a', 'Left Hand'), slot('b', 'Left Hand'), slot('h', 'Head')],
      bodies: [body('w1', 'Wolf', ['h']), body('w2', 'Wolf', ['h']), body('human', 'Human', ['h'])],
      worldScripts: [{ id: 'w', name: 'Weather', code }] as never,
    });
    const lines = (item: CodeCardItem) => world.lookup.uses(item).map((use) => use.line);
    for (const bodyId of ['w1', 'w2']) expect(lines({ kind: 'body', bodyId })).toEqual([1]);
    for (const slotId of ['a', 'b']) expect(lines({ kind: 'equipSlot', slotId })).toEqual([2]);
    expect(lines({ kind: 'body', bodyId: 'human' })).toEqual([]);
    expect(lines({ kind: 'equipSlot', slotId: 'h' })).toEqual([]);
  });

  const wolves = [body('a', 'Wolf', ['h']), body('b', 'Wolf', ['l'])];

  it('shows the first of two Bodies for an assignment, which is the one the sandbox picks', async () => {
    const world = setup({ slots, bodies: wolves, entities: [person('ann', 'Ann', { persona: true })] });
    const card = world.card('persona.body = "Wo|lf";');
    expect(rows(card)).toEqual(['Slots: Head', 'Default: Yes', 'Same Name: 2 Bodies']);
    const { worldWrites } = await world.run('entities.Ann.body = "Wolf";');
    expect(worldWrites?.bodies?.[0].pick).toEqual({ kind: 'body', id: 'a' });
    expect(card?.item).toEqual({ kind: 'body', bodyId: 'a' });
  });

  it.each([
    ['two Bodies compared', { bodies: wolves }, 'persona.body.name === "Wo|lf";', 'Same Name: 2 Bodies'],
    ['two Slots in equip', { slots: [slot('a', 'Left Hand'), slot('b', 'Left Hand')] }, 'persona.items[0].equip("Left Ha|nd");', 'Same Name: 2 Slots'],
  ])('shows only the clash for %s', (_name, given, doc, row) => {
    const card = setup(given).card(doc);
    expect(rows(card)).toEqual([row]);
    expect(card?.item).toBeUndefined();
  });
});

describe('Find All Uses follows the pick of a call and of an assignment', () => {
  const cellars = [place('a', 'Cellar'), place('b', 'Cellar')];
  const code = [
    'location.move("Cellar");',
    'items.Torch.give("Cellar");',
    'return location.name === "Cellar";',
  ].join('\n');
  const linesOf = (given: Given, item: CodeCardItem, source: string) =>
    setup({ ...given, worldScripts: [{ id: 's', name: 'S', timing: 'after', code: source }] as Script[] }).lookup.uses(item).map((use) => use.line);

  it('lists a call for the location it reads, and compared text for both', () => {
    const given = { locations: cellars, items: [torch('t')] };
    expect(linesOf(given, { kind: 'location', locationId: 'a' }, code)).toEqual([1, 3]);
    expect(linesOf(given, { kind: 'location', locationId: 'b' }, code)).toEqual([2, 3]);
  });

  it('lists a call for both where only play can decide', () => {
    const gatedCellars = [place('a', 'Cellar', { enabledWhen: gated }), place('b', 'Cellar')];
    expect(linesOf({ locations: gatedCellars }, { kind: 'location', locationId: 'b' }, 'location.move("Cellar");')).toEqual([1]);
    expect(linesOf({ locations: gatedCellars }, { kind: 'location', locationId: 'a' }, 'location.move("Cellar");')).toEqual([1]);
  });

  it('lists an assignment for the first Body, and equip for each Slot', () => {
    const bodies = [{ id: 'a', name: 'Wolf', entries: [] }, { id: 'b', name: 'Wolf', entries: [] }] as unknown as Body[];
    expect(linesOf({ bodies }, { kind: 'body', bodyId: 'a' }, 'persona.body = "Wolf";')).toEqual([1]);
    expect(linesOf({ bodies }, { kind: 'body', bodyId: 'b' }, 'persona.body = "Wolf";')).toEqual([]);
    const slots = [{ id: 'a', name: 'Hand' }, { id: 'b', name: 'Hand' }];
    expect(linesOf({ slots }, { kind: 'equipSlot', slotId: 'b' }, 'persona.items[0].equip("Hand");')).toEqual([1]);
  });
});
