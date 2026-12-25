import { describe, expect, it } from 'vitest';
import { traitPlay } from '@/test/traitPlayScenario';
import { bundledWorldIds, bundledWorldText } from '@/test/bundledWorldFiles';
import before from './__fixtures__/bundledTraitPlay.json';
import { migrateWorld } from './version';
import { inPlayOwners } from './ownedTraitsInPlay';
import { seedEntityStats } from './entityStatSeed';
import { applyCodeTraitSwitches, startingTraitState } from './traitRuntime';
import { applyRegen } from './statChanges';
import { playStatWorld } from './statLinks';

const engine = { migrateWorld, inPlayOwners, seedEntityStats, startingTraitState, applyCodeTraitSwitches, applyRegen };

/** A world file with its stat links resolved, as play hands it to the engine. */
const playedWorld = (text: string) => {
  const world = migrateWorld(JSON.parse(text));
  return { ...world, ...playStatWorld({ stats: world.stats, statGroups: world.statGroups ?? [], entities: world.entities }) };
};

// The fixture holds what the engine before trait Modifier rows did on each world as it shipped: the default picks,
// every trait switched off and on again, then three regen turns.
describe('bundled worlds play the same on trait Modifier rows', () => {
  it('covers every bundled world', () => {
    expect(Object.keys(before)).toEqual(bundledWorldIds().map((id) => `${id}.json`));
  });

  it.each(bundledWorldIds())('%s', (id) => {
    const text = bundledWorldText(id);
    expect(text.includes('"statChanges"'), 'stored in the current shape').toBe(false);
    expect(traitPlay(engine, playedWorld(text))).toEqual((before as Record<string, unknown>)[`${id}.json`]);
  });
});
