/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
// Each reader of the Sample Placement, in a world that starts at night and has a location that is off.
import { describe, expect, it } from 'vitest';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import { statBoxLookups } from '@/lib/codeWorldLookup';
import { samplePlacement } from '@/lib/entityPlaces';
import { inPlayWorldAt } from '@/test/setupWorld';
import { oneRoutine } from '@/test/routines';
import { openingPlacesOf } from '@/lib/openingPlacement';
import { authoringStateOf, standaloneStateOf } from '@/lib/openingState';
import { runTestCode, type StatCodeWorld } from '@/lib/statCodeTestRun';
import { buildAiContext } from '@/lib/testBench/aiContext';
import { buildLens } from '@/lib/testBench/lens';
import { startSkillBench } from '@/lib/testBench/skillBench';
import { NIGHT_CAST, NIGHT_LOCATIONS, NIGHT_WORLD } from '@/test/nightWorld';
import type { Stat, World } from '@/types';

const [loft] = NIGHT_LOCATIONS.filter((l) => l.id === 'loft');
const [harbor] = NIGHT_LOCATIONS.filter((l) => l.id === 'harbor');
const dayWorld = { ...NIGHT_WORLD, worldOverview: { ...NIGHT_WORLD.worldOverview, defaultTime: undefined } };
const STAT_HOME = { kind: 'globalStat', stat: { id: 's', name: 'S' } as Stat } as const;

/** An entity whose first Start is the cellar, which is off. */
const cellarFirst = {
  ...NIGHT_WORLD,
  entities: [{
    id: 'wren', name: 'Wren', kind: 'unique' as const,
    routines: oneRoutine(['cellar', 'harbor'].map((place) => ({ id: `wren-${place}`, place, weight: 1, schedule: [] }))),
  }],
};

/** The night world with its cellar on for whoever plays the Hero. */
const heroCellar = {
  ...NIGHT_WORLD,
  entities: [...NIGHT_CAST, { id: 'hero', name: 'Hero', persona: true }],
  locations: NIGHT_LOCATIONS.map((l) => (l.id === 'cellar' ? { ...l, enabledWhen: [{ all: [{ kind: 'playingAs' as const, id: 'hero' }] }] } : l)),
};

/** Who each reader puts in the loft and in the harbor, by entity id. */
const READERS: { name: string; read: (world: World, placeId: string) => string[] }[] = [
  {
    name: 'the authored chip scene',
    read: (world, placeId) => authoredChipScene(world, { location: world.locations.find((l) => l.id === placeId)! }).presentIds,
  },
  {
    name: 'the script hover card',
    read: (world, placeId) => (statBoxLookups({ ...world, placeholders: [], statGroups: [], traitGroups: [], entityGroups: [], dictionaries: [] })({ owner: null, timing: 'after', self: NIGHT_WORLD.stats![0] })
      .location(placeId)?.present ?? []).map((name) => world.entities.find((e) => e.name === name)!.id),
  },
  {
    name: 'the Test Bench AI context',
    read: (world, placeId) => buildAiContext(world, buildLens(world, { personaId: null, locationId: placeId }))
      .rosters.find((roster) => roster.scope === 'here')!.entities.map((e) => e.id),
  },
  {
    name: 'the Skills bench',
    read: (world, placeId) => startSkillBench(world, buildLens(world, { personaId: null, locationId: placeId }), 'seed').present,
  },
  {
    name: 'an authored script run',
    read: (world, placeId) => Object.entries(authoringStateOf(world).positions ?? {}).filter(([, at]) => at === placeId).map(([id]) => id),
  },
];

describe("the Sample Placement's readers", () => {
  it.each(READERS)("$name places the cast at the world's Default Time, without a location that is off", ({ read }) => {
    expect(read(NIGHT_WORLD, loft.id).sort()).toEqual(['owl']);
    expect(read(NIGHT_WORLD, harbor.id).sort()).toEqual(['hider']);
    expect(read(dayWorld, harbor.id).sort()).toEqual(['hider', 'owl']);
  });

  it('places an entity whose first Start is off at its next one, on the in-play world the bench reads', () => {
    const played = inPlayWorldAt(cellarFirst, null);
    const lens = buildLens(cellarFirst, { personaId: null, locationId: harbor.id });
    expect(buildAiContext(played, lens).rosters.find((roster) => roster.scope === 'here')!.entities.map((e) => e.id)).toEqual(['wren']);
    expect(startSkillBench(played, lens, 'seed').present).toEqual(['wren']);
  });

  it('judges the off locations of the AI context under the lens', () => {
    const lens = buildLens(heroCellar, { personaId: 'hero', locationId: harbor.id });
    const shown = buildAiContext(inPlayWorldAt(heroCellar, 'hero'), lens);
    // The cellar is on for the Hero, so the Hider goes there at night.
    expect(shown.rosters.find((roster) => roster.scope === 'here')?.entities.map((e) => e.id) ?? []).not.toContain('hider');
  });

  it('places a save with no stored opening placement at 8 AM', () => {
    const placesOf = openingPlacesOf(undefined, NIGHT_CAST, NIGHT_WORLD, harbor.id);
    expect(NIGHT_CAST.map((e) => placesOf(e))).toEqual([['harbor'], ['harbor']]);
  });

  it('leaves out a location that is off, unless the story starts there', () => {
    const off = { offLocationIds: new Set(['loft']), now: 20 * 60 };
    expect(samplePlacement(NIGHT_CAST, NIGHT_WORLD, 'harbor', undefined, off)(NIGHT_CAST[0])).toEqual(['harbor']);
    expect(samplePlacement(NIGHT_CAST, NIGHT_WORLD, 'loft', undefined, off)(NIGHT_CAST[0])).toEqual(['loft']);
  });
});

describe('a script run in a Night world', () => {
  // Test Code types a whole editor world; the run reads only what the night world holds.
  const world = NIGHT_WORLD as unknown as StatCodeWorld;
  const run = (code: string) => runTestCode(code, 'before', STAT_HOME, world).then((report) => [report.error, report.value]);

  it('reads night in Test Code, with the cast in its night places', async () => {
    expect(await run("return clock.daypart === 'night' ? 1 : 0;")).toEqual([null, 1]);
    expect(await run("return locations.Loft.present.map((e) => e.name).join() === 'Owl' ? 1 : 0;")).toEqual([null, 1]);
  });

  it('starts an authored run at the Default Time, and leaves a live playthrough its own clock', () => {
    const unplaced = { positions: {}, genericPositions: {} };
    expect(authoringStateOf(NIGHT_WORLD).clock.calendar).toEqual({ startHour: 20 });
    expect(authoringStateOf(dayWorld).clock).not.toHaveProperty('calendar');
    expect(standaloneStateOf(NIGHT_WORLD, undefined, unplaced).clock).not.toHaveProperty('calendar');
  });
});
