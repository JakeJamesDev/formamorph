// The Test Bench's Opening Pool against what a new game draws, over the shared new-game setups.
import { describe, expect, it } from 'vitest';
import { inPlayWorldOf } from '@/lib/inPlayWorld';
import { migrateWorld } from '@/lib/version';
import { newGameHost } from '@/test/newGameStart/harness';
import { NEW_GAME_SETUPS } from '@/test/newGameStart/setups';
import type { World } from '@/types';
import { buildLens } from './lens';
import { buildOpening, lensOpeningPicks, primeOpeningRolls, type OpeningWorld } from './opening';

const GRID = Array.from({ length: 20 }, (_, i) => (i + 0.5) / 20);
const sorted = (keys: Iterable<string>) => [...new Set(keys)].sort();

/** The bench as the Test Bench runs it under `personaId`: the in-play world, with the authored one to judge by. */
const benchOver = (raw: World, personaId: string | null) => {
  const world = migrateWorld(structuredClone(raw)) as unknown as OpeningWorld; // A migrated world holds every slice the bench reads.
  const lens = buildLens(world, { personaId, pickedTraitId: null, locationId: null });
  const picks = lensOpeningPicks(world, lens);
  const shown = inPlayWorldOf({ ...world, entities: world.entities ?? [], locations: world.locations ?? [] }, personaId);
  return {
    picks,
    at: (startLocationId?: string) => buildOpening(shown, lens, primeOpeningRolls(world, {}, (values) => values[0].text), { startLocationId }, world),
  };
};

/** The pool keys a new game draws at `locationId`, under the picks the bench reads. */
const gameRows = (raw: World, personaId: string | null, locationId: string | undefined) => {
  const { picks } = benchOver(raw, personaId);
  return sorted(GRID.flatMap((draw) => {
    const host = newGameHost(raw, { random: () => draw });
    host.newGame.start({
      traits: [...picks.traits], ownedTraits: picks.owned, ...(locationId && { locationId }),
      ...(personaId && { persona: { ref: { source: 'world', entityId: personaId } } }),
    });
    const key = host.playStore.get('drawnOpening');
    if (!key) return [];
    return [JSON.stringify(key.locationId === undefined ? [key.ownerId, key.openingId] : ['location', key.locationId, key.openingId])];
  }));
};

const needsNoLibrary = NEW_GAME_SETUPS.filter(({ picks }) => !picks.characters && picks.persona?.ref.source !== 'library');

describe("the Test Bench's Opening Pool", () => {
  it.each(needsNoLibrary)('lists the rows a new game can draw: $name', ({ world, picks }) => {
    const ref = picks.persona?.ref;
    const personaId = ref?.source === 'world' ? ref.entityId : null;
    const bench = benchOver(world, personaId);
    const starts = bench.at().starts.map((s) => s.id);
    for (const start of starts.length ? starts : [undefined]) {
      expect(sorted(bench.at(start).pool.map((row) => row.key))).toEqual(gameRows(world, personaId, start));
    }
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
