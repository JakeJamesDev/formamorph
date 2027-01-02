/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { describe, expect, it } from 'vitest';
import { codeCard, type CodeCard, type CodeCardItem } from './codeCards';
import { statBoxLookup, traitBoxSelf, type CodeCardWorld } from './codeWorldLookup';
import { allPlaceholders, placeholderOwners } from './placeholderHomes';
import { cardWorldNames, statBoxAnalysisOptions } from './statCodeBoxOptions';
import { scriptSurface, WORLD_SCRIPT_SURFACE } from './statCodeSurface';
import { statCodeOwners } from './statCodeTargets';
import { runTestCode, type StatCodeWorld } from './statCodeTestRun';
import type { Dictionary, DictionaryEntry, Entity, GameLocation, Placeholder, Requirement, Script, Stat, Trait } from '@/types';

/** Two entries of one name: the sandbox says which the script reads, and the card has to describe that one. */

const gated: Requirement[] = [{ all: [{ kind: 'opening', openings: [] }] }];
const stat = (id: string, name: string, extra: Partial<Stat> = {}): Stat =>
  ({ id, name, type: 'number', description: id, min: 0, max: 100, value: 1, regen: 0, descriptors: [], ...extra });
const trait = (id: string, name: string): Trait => ({ id, name, playerDescription: id, aiDescription: '', modifiers: [] });
const value = (id: string) => ({ id, text: id });
const hair = (id: string, extra: Partial<Placeholder> = {}): Placeholder => ({ id, name: 'Hair', roll: false, values: [value(id)], ...extra });
const entry = (id: string, enabled: boolean): DictionaryEntry => ({ id, name: 'Wolf', key: [id], value: '', enabled, constant: false });
const book = (id: string, name: string, entries: DictionaryEntry[] = []): Dictionary => ({ id, name, description: id, entries });
const place = (id: string, name: string, extra: Partial<GameLocation> = {}): GameLocation => ({ id, name, playerDescription: id, ...extra });
const person = (id: string, name: string, extra: Partial<Entity> = {}): Entity => ({ id, name, playerDescription: id, ...extra });

interface Given {
  stats?: Stat[];
  traits?: Trait[];
  entities?: Entity[];
  placeholders?: Placeholder[];
  dictionaries?: Dictionary[];
  locations?: GameLocation[];
  worldScripts?: Script[];
}

function setup(given: Given) {
  const world: StatCodeWorld = {
    stats: [stat('probe', 'Probe'), ...given.stats ?? []], statGroups: [], traits: given.traits ?? [], traitGroups: [],
    entities: given.entities ?? [], entityGroups: [], placeholders: given.placeholders ?? [], placeholderGroups: [],
    dictionaries: given.dictionaries ?? [], locations: given.locations ?? [],
  } as StatCodeWorld;
  const cardWorld = {
    ...world, locations: given.locations ?? [], placeholders: allPlaceholders(world), placeholderOwners: placeholderOwners(world),
    worldScripts: given.worldScripts,
  } as CodeCardWorld;
  const owners = statCodeOwners(cardWorld);
  const lookup = statBoxLookup(owners, { owner: null, timing: 'after', self: traitBoxSelf('', '') }, cardWorld);
  const options = statBoxAnalysisOptions(cardWorldNames(cardWorld), {
    selfName: '', surface: scriptSurface(WORLD_SCRIPT_SURFACE, 'after'), lookup,
  });
  return {
    lookup,
    /** The card for the name under the caret `|`. */
    card: (doc: string): CodeCard | null => codeCard(doc.replace('|', ''), doc.indexOf('|'), options),
    /** Whether the script reads the entry with `id` at `path`. */
    async reads(path: string, id: string): Promise<boolean> {
      const home = { kind: 'globalStat', stat: world.stats![0] } as const;
      const report = await runTestCode(`return ${path}.id === "${id}" ? 2 : 1;`, 'after', home, world);
      expect(report.error).toBeNull();
      return report.value === 2;
    },
  };
}

const sameRow = (value: string) => ({ label: 'Same Name', value });
const itemId = (item: CodeCardItem) => Object.values(item).find((each) => each !== item.kind);

const mara = (id: string, extra: Partial<Entity> = {}) => person(id, 'Mara', extra);
const wrapped = [person('mara', 'Mara', { placeholders: [hair('first'), hair('second')] })];
const chip = (id: string) => ({ id: `v-${id}`, text: `{{ph:${id}:world:p-${id}}}` });
const nested = [hair('top', { values: [chip('s1'), chip('s2')] }), hair('s1', { name: 'Shade', ownerId: 'top' }), hair('s2', { name: 'Shade', ownerId: 'top' })];

const CASES: readonly { kind: string; given: Given; path: string; reads: string; rows: string; at?: string }[] = [
  { kind: 'stat', given: { stats: [stat('a', 'Health'), stat('b', 'Health')] }, path: 'stats.Health', reads: 'b', rows: '2 stats' },
  { kind: 'trait', given: { traits: [trait('a', 'Brave'), trait('b', 'Brave')] }, path: 'traits.Brave', reads: 'b', rows: '2 traits' },
  {
    kind: 'trait that the tab lists first', given: { traits: [{ ...trait('a', 'Brave'), order: 1 }, { ...trait('b', 'Brave'), order: 0 }] },
    path: 'traits.Brave', reads: 'b', rows: '2 traits',
  },
  {
    kind: 'entity’s trait', given: { entities: [person('tom', 'Tom', { traits: [trait('a', 'Brave'), trait('b', 'Brave')] })] },
    path: 'entities.Tom.traits.Brave', reads: 'b', rows: '2 traits',
  },
  { kind: 'world placeholder', given: { placeholders: [hair('a'), hair('b')] }, path: 'placeholders.Hair', reads: 'b', rows: '2 placeholders' },
  { kind: 'owner’s placeholder', given: { entities: wrapped }, path: 'entities.Mara.placeholders.Hair', reads: 'second', rows: '2 placeholders' },
  { kind: 'nested placeholder', given: { placeholders: nested }, path: 'placeholders.Hair.Shade', reads: 's2', rows: '2 placeholders' },
  { kind: 'entity', given: { entities: [mara('a'), mara('b')] }, path: 'entities.Mara', reads: 'b', rows: '2 entities' },
  { kind: 'entity over a gated one', given: { entities: [mara('a', { enabledWhen: gated }), mara('b')] }, path: 'entities.Mara', reads: 'b', rows: '2 entities' },
  { kind: 'dictionary', given: { dictionaries: [book('a', 'Fauna'), book('b', 'Fauna')] }, path: 'dictionaries.Fauna', reads: 'b', rows: '2 dictionaries' },
  {
    kind: 'entry with a disabled one', given: { dictionaries: [book('a', 'Fauna', [entry('e1', true), entry('e2', false)])] },
    path: 'dictionaries.Fauna.entries.Wolf', reads: 'e1', rows: '2 entries',
  },
  { kind: 'location', given: { locations: [place('a', 'Cellar'), place('b', 'Cellar')] }, path: 'locations.Cellar', reads: 'b', rows: '2 locations' },
];

describe('the entry a map key reads', () => {
  it.each(CASES)('is the $kind the sandbox reads, and the card describes it', async ({ given, path, reads, rows }) => {
    const world = setup(given);
    expect(await world.reads(path, reads)).toBe(true);
    const card = world.card(`${path}|`);
    expect(card?.rows?.at(-1)).toEqual(sameRow(rows));
    expect(card?.playDecides).toBeUndefined();
    // The item Open and Find All Uses take, or for an entry its book's, is the one the script reads.
    if (!path.includes('.entries.')) expect(itemId(card!.item!)).toBe(reads);
  });

  it('shows no row where no other entry has the name, and none across two owners’ stats', () => {
    const world = setup({
      stats: [stat('a', 'Health')],
      entities: [person('mara', 'Mara', { stats: [stat('m', 'Grit')] }), person('tom', 'Tom', { stats: [stat('t', 'Grit')] })],
    });
    expect(world.card('stats.Health|')?.rows?.map((row) => row.label)).not.toContain('Same Name');
    expect(world.card('entities.Mara.stats.Grit|')?.rows?.map((row) => row.label)).not.toContain('Same Name');
  });

  it('has no record and no card for an entity the world lacks', () => {
    const world = setup({ entities: [mara('a')] });
    expect(world.lookup.entity('Nobody')).toBeNull();
    expect(world.card('entities.Nobody|')).toBeNull();
  });

  it('reads the later of two entities for a name behind that entity, even where play decides it', () => {
    const later = mara('b', { enabledWhen: gated, stats: [stat('later', 'Grit')] });
    const world = setup({ entities: [mara('a', { stats: [stat('earlier', 'Grit')] }), later] });
    expect(world.card('entities.Mara.stats.Grit|')?.item).toEqual({ kind: 'stat', statId: 'later', entityId: 'b' });
  });

  it('lists a use of a stat behind that entity for the later one only', () => {
    const world = setup({
      entities: [mara('a', { stats: [stat('earlier', 'Grit')] }), mara('b', { enabledWhen: gated, stats: [stat('later', 'Grit')] })],
      worldScripts: [{ id: 's', timing: 'after', code: 'entities.Mara.stats.Grit;' }],
    });
    expect(world.lookup.uses({ kind: 'stat', statId: 'later', entityId: 'b' })).toHaveLength(1);
    expect(world.lookup.uses({ kind: 'stat', statId: 'earlier', entityId: 'a' })).toHaveLength(0);
  });

  it('cards the later entity’s placeholder, which the sandbox reads', async () => {
    const world = setup({ entities: [mara('a', { placeholders: [hair('first')] }), mara('b', { placeholders: [hair('second')] })] });
    expect(await world.reads('entities.Mara.placeholders.Hair', 'second')).toBe(true);
    const card = world.card('entities.Mara.placeholders.Hair|');
    expect(card?.item).toEqual({ kind: 'placeholder', placeholderId: 'second' });
    expect(card?.rows?.map((row) => row.label)).not.toContain('Same Name');
  });
});

const PLAY_DECIDES: readonly [string, Given, string, string][] = [
  ['a later stat with an Enabled requirement', { stats: [stat('a', 'Health'), stat('b', 'Health', { enabledWhen: gated })] }, 'stats.Health', '2 stats'],
  ['a later entity with an Enabled requirement', { entities: [mara('a'), mara('b', { enabledWhen: gated })] }, 'entities.Mara', '2 entities'],
  ['an earlier entity that can be the persona', { entities: [mara('a', { persona: true }), mara('b')] }, 'entities.Mara', '2 entities'],
  ['a later entity that is only a persona', { entities: [mara('a'), mara('b', { persona: true, personaOnly: true })] }, 'entities.Mara', '2 entities'],
  ['a later location with an Enabled requirement', { locations: [place('a', 'Cellar'), place('b', 'Cellar', { enabledWhen: gated })] }, 'locations.Cellar', '2 locations'],
  [
    'a later location below one with an Enabled requirement',
    { locations: [place('top', 'Keep', { enabledWhen: gated }), place('a', 'Cellar'), place('b', 'Cellar', { parentId: 'top' })] },
    'locations.Cellar', '2 locations',
  ],
];

describe('a name only play can decide', () => {
  it.each(PLAY_DECIDES)('shows the signature and the row only for %s', (_name, given, path, rows) => {
    const card = setup(given).card(`${path}|`);
    expect(card?.rows).toEqual([sameRow(rows)]);
    expect(card?.description).toBeUndefined();
    expect(card?.item).toBeUndefined();
    expect(card?.playDecides?.map(itemId)).toEqual(['a', 'b']);
  });

  it('lists a line as a use of each entry', () => {
    const scripts: Script[] = [{ id: 's', timing: 'after', code: 'stats.Health.value = 1;\nentities.Mara;' }];
    const world = setup({
      stats: [stat('a', 'Health'), stat('b', 'Health', { enabledWhen: gated }), stat('other', 'Grit')],
      entities: [mara('m1', { persona: true }), mara('m2')], worldScripts: scripts,
    });
    const lines = (item: CodeCardItem) => world.lookup.uses(item).map((use) => use.line);
    expect(lines({ kind: 'stat', statId: 'a' })).toEqual([1]);
    expect(lines({ kind: 'stat', statId: 'b' })).toEqual([1]);
    expect(lines({ kind: 'stat', statId: 'other' })).toEqual([]);
    expect(lines({ kind: 'entity', entityId: 'm1' })).toEqual([2]);
    expect(lines({ kind: 'entity', entityId: 'm2' })).toEqual([2]);
  });
});

describe('a location', () => {
  const world = () => setup({
    locations: [place('a', 'Cellar'), place('b', 'Cellar')], worldScripts: [{ id: 's', timing: 'after', code: 'locations.Cellar;' }],
  });

  it('lists a line as a use of the later of two only', () => {
    const { lookup } = world();
    expect(lookup.uses({ kind: 'location', locationId: 'b' })).toHaveLength(1);
    expect(lookup.uses({ kind: 'location', locationId: 'a' })).toHaveLength(0);
  });

  it.each(['locations.Celar|', 'locations["|a"]', 'location.move("Mo|on");'])('has no card for %s', (doc) => {
    expect(world().card(doc)).toBeNull();
  });

  it('keeps a move’s own order, the id first and then the first of two', () => {
    expect(world().card('location.move("Cel|lar");')?.item).toEqual({ kind: 'location', locationId: 'a' });
    expect(world().card('location.move("|b");')?.item).toEqual({ kind: 'location', locationId: 'b' });
  });
});
