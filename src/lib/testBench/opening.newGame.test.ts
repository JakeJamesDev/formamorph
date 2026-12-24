// The Test Bench's Opening Pool against what a new game draws, over the shared new-game setups.
import { describe, expect, it } from 'vitest';
import { NIGHT_CAST, NIGHT_WORLD } from '@/test/nightWorld';
import { oneRoutine } from '@/test/routines';
import { migrateWorld } from '@/lib/version';
import { newGameHost } from '@/test/newGameStart/harness';
import { NEW_GAME_SETUPS } from '@/test/newGameStart/setups';
import { GATE_ROWS } from '@/test/newGameStart/gateRows';
import type { Entity, ScheduleRow, World, WorldOptionValues } from '@/types';
import { buildLens, lensInPlayWorld } from './lens';
import { buildOpening, lensOpeningPicks, primeOpeningRolls, type OpeningWorld } from './opening';

const GRID = Array.from({ length: 20 }, (_, i) => (i + 0.5) / 20);
const sorted = (keys: Iterable<string>) => [...new Set(keys)].sort();

/** The bench as the Test Bench runs it under `personaId`: the in-play world, with the authored one to judge by. */
const benchOver = (raw: World, personaId: string | null, optionValues?: WorldOptionValues) => {
  const world = migrateWorld(structuredClone(raw)) as unknown as OpeningWorld; // A migrated world holds every slice the bench reads.
  const lens = buildLens(world, { personaId, pickedTraitId: null, locationId: null, optionValues });
  const picks = lensOpeningPicks(world, lens);
  const shown = lensInPlayWorld({ ...world, entities: world.entities ?? [], locations: world.locations ?? [] }, lens);
  return {
    picks,
    at: (startLocationId?: string) => buildOpening(shown, lens, primeOpeningRolls(world, {}, (values) => values[0].text), { startLocationId }, world),
  };
};

/** The pool keys a new game draws at `locationId`, under the picks the bench reads. */
const gameRows = (raw: World, personaId: string | null, locationId: string | undefined, options?: WorldOptionValues) => {
  const { picks } = benchOver(raw, personaId, options);
  return sorted(GRID.flatMap((draw) => {
    const host = newGameHost(raw, { random: () => draw });
    host.newGame.start({
      traits: [...picks.traits], ownedTraits: picks.owned, ...(locationId && { locationId }), ...(options && { options }),
      ...(personaId && { persona: { ref: { source: 'world', entityId: personaId } } }),
    });
    const key = host.playStore.get('drawnOpening');
    if (!key) return [];
    return [JSON.stringify(key.locationId === undefined ? [key.ownerId, key.openingId] : ['location', key.locationId, key.openingId])];
  }));
};

const needsNoLibrary = [...NEW_GAME_SETUPS, ...GATE_ROWS].filter(({ picks }) => !picks.characters && picks.persona?.ref.source !== 'library');

/** The night cast, each with an Opening: the Owl leaves the harbor at night, and the Hider's night place is off. */
const nightRows: World = {
  ...NIGHT_WORLD,
  entities: NIGHT_CAST.map((e) => ({ ...e, openings: [
    { id: `${e.id}-any`, kind: 'action', text: `${e.name} waits.` },
    { id: `${e.id}-noon`, kind: 'action', text: `${e.name} eats.`, time: 'midday' },
  ] })),
};

/** An entity with two equal Starts, the first of them away from the harbor. */
const twoStarts: World = {
  ...NIGHT_WORLD,
  entities: [{
    id: 'tern', name: 'Tern', kind: 'unique', openings: [{ id: 'tern-any', kind: 'action', text: 'Tern lands.' }],
    routines: oneRoutine(['loft', 'harbor'].map((place) => ({ id: `tern-${place}`, place, weight: 1, schedule: [] }))),
  }],
};

const TERN_ROW = JSON.stringify(['tern', 'tern-any']);

describe("the Test Bench's Opening Pool", () => {
  it('judges each row at its own hour, without a location that is off', () => {
    const rows = benchOver(nightRows, null).at().pool.map((row) => row.key);
    expect(sorted(rows)).toEqual(gameRows(nightRows, null, 'harbor'));
    expect(sorted(rows)).toEqual(sorted(['hider-any', 'hider-noon', 'owl-noon'].map((id) => JSON.stringify([id.split('-')[0], id]))));
  });

  it('keeps the first Start, so it can leave out an Opening that a game draws', () => {
    expect(gameRows(twoStarts, null, 'harbor')).toContain(TERN_ROW);
    expect(benchOver(twoStarts, null).at().pool.map((row) => row.key)).not.toContain(TERN_ROW);
  });

  it.each(needsNoLibrary)('lists the rows a new game can draw: $name', ({ world, picks }) => {
    const ref = picks.persona?.ref;
    const personaId = ref?.source === 'world' ? ref.entityId : null;
    const bench = benchOver(world, personaId, picks.options);
    const starts = bench.at().starts.filter((s) => s.closed === null).map((s) => s.id);
    for (const start of starts.length ? starts : [undefined]) {
      expect(sorted(bench.at(start).pool.map((row) => row.key))).toEqual(gameRows(world, personaId, start, picks.options));
    }
  });

  it.each(GATE_ROWS.filter(({ picks }) => !picks.characters && picks.persona?.ref.source !== 'library'))(
    'marks usable the starts a new game can use: $name', ({ world, picks, expects }) => {
      const ref = picks.persona?.ref;
      const usable = benchOver(world, ref?.source === 'world' ? ref.entityId : null, picks.options).at().starts
        .filter((s) => s.closed === null).map((s) => s.id);
      if (expects.opens.length) expect(sorted(usable)).toEqual(sorted(expects.opens));
      else expect(usable).toContain(expects.lands);
    });

  it('shows the AI a starting item that a World Option adds, as the start list counts it', () => {
    const { world } = GATE_ROWS.find((row) => row.name === 'worldOptionAddsStartingItem')!;
    const system = (pack: boolean) => benchOver(world, null, { pack }).at('harbor').system;
    expect(system(true)).toMatch(/Items Here[\s\S]*key/i);
    expect(system(false)).not.toMatch(/Items Here/);
  });

  it('pins no row text by a trait of an entity that is off', () => {
    const world = {
      ...NEW_GAME_SETUPS[0].world,
      worldOverview: { ...NEW_GAME_SETUPS[0].world.worldOverview, openings: [{ id: 'w1', kind: 'action', text: 'The sea is {{ph:sea:world:p1}}.' }] },
      placeholders: [{ id: 'sea', name: 'sea', values: [{ id: 'calm', text: 'calm' }] }],
      entities: [{
        id: 'keeper', name: 'Keeper', locations: ['harbor'], enabledWhen: [{ all: [{ kind: 'time', dayparts: ['night'] }] }],
        traits: [{ id: 'gale', name: 'gale', isDefault: true, modifiers: [], placeholderPins: [{ placeholderId: 'sea', value: 'stormy' }] }],
      }],
    } as unknown as World; // Holds only the fields the start reads.
    expect(benchOver(world, null).at().pool.map((row) => row.text)).toEqual(['The sea is calm.']);
  });

  it("shows each row's text under the state that row leaves", () => {
    const { world } = NEW_GAME_SETUPS.find((setup) => setup.name === 'openingTurnsTraitOn')!;
    const texts = benchOver(world, null).at().pool.map((row) => row.text);
    expect(texts).toEqual(['The gold flag flies.', 'The black flag flies.', 'The gold flag flies.']);
  });
});

const starts = (...places: [string, number?, ScheduleRow[]?][]) =>
  oneRoutine(places.map(([place, weight = 1, schedule = []]) => ({ id: `tern-${place}`, place, weight, schedule })));
const wander = (time: ScheduleRow['time'], places: string[]): ScheduleRow =>
  ({ id: 'round', time, action: { kind: 'wander', idle: 60, places: places.map((place) => ({ place, weight: 1 })) } });
const byDay = { start: 9 * 60, end: 12 * 60 };
const tern = (over: Partial<Entity>): World => ({ ...twoStarts, entities: [{ ...twoStarts.entities[0], ...over }] });

describe("whether a game's chances can differ from the bench's", () => {
  it.each<[string, Partial<Entity>, boolean]>([
    ['one Start', { routines: starts(['harbor']) }, false],
    ['two Starts it can roll', {}, true],
    ['a second Start with no weight', { routines: starts(['harbor'], ['loft', 0]) }, false],
    ['a first Start with no weight', { routines: starts(['harbor', 0], ['loft']) }, true],
    ['only a Self Opening', { openings: [{ id: 's', kind: 'action', text: 'I wake.', self: true }] }, false],
    ['a Generic entity with two Starts', { kind: 'generic' }, false],
    ['a Start that wanders at the start hour', { routines: starts(['harbor', 1, [wander('allDay', ['loft', 'cellar'])]]) }, true],
    ['a Start that stays on its Wander list', { routines: starts(['harbor', 1, [wander('allDay', ['harbor', 'loft'])]]) }, false],
    ['a Start that wanders at no Opening\'s hour', { routines: starts(['harbor', 1, [wander(byDay, ['loft', 'cellar'])]]) }, false],
    ['a Start that wanders at one Opening\'s hour', {
      routines: starts(['harbor', 1, [wander(byDay, ['loft', 'cellar'])]]),
      openings: [{ id: 'late', kind: 'action', text: 'Tern lands.', time: 'midday' }],
    }, true],
    ['a Generic Start that wanders', { kind: 'generic', routines: starts(['harbor', 1, [wander('allDay', ['loft', 'cellar'])]]) }, true],
  ])('%s', (_name, over, expected) => {
    expect(benchOver(tern(over), null).at().chancesCanDiffer).toBe(expected);
  });
});
