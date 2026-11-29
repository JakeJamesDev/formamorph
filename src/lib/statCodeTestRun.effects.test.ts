/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OpeningFoldWorld } from '@/lib/openingState';
import { runTestCode } from '@/lib/statCodeTestRun';
import { scriptHomeOf } from '@/lib/scriptBoxHome';
import type { Effect, Entity, GameLocation } from '@/types';

const entity = (id: string, name: string): Entity => ({ id, name, description: '', locations: [], stats: [], traits: [] }) as Entity;
const effect = (id: string, name: string, tags: string[] = []): Effect =>
  ({ id, name, description: '', duration: { kind: 'time', hours: 1 }, statRows: [], traitRows: [], tags });

const world: OpeningFoldWorld = {
  entities: [entity('guard', 'Guard')],
  effects: [effect('poison', 'Poisoned', ['poison']), effect('bless', 'Holy Light')],
  stats: [], statGroups: [], traits: [], traitGroups: [], dictionaries: [], placeholders: [],
  locations: [{ id: 'gate', name: 'Gate', description: '', isStarting: true } as GameLocation],
};
const worldHome = { kind: 'world' } as const;

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe('Test Code with Effects', () => {
  it('lists each Effect call with its holder and applies nothing', async () => {
    const before = structuredClone(world);
    const report = await runTestCode(
      'effects.Poisoned.apply(entities.Guard, 2); effects["Holy Light"].apply(persona, "permanent"); effects.Poisoned.remove("Guard"); entities.Guard.removeEffects("poison");',
      'after', worldHome, world,
    );
    expect(report).toMatchObject({
      error: null,
      writes: [
        'effects.Poisoned.apply: Guard, 2 hours',
        'effects["Holy Light"].apply: persona, permanent',
        'effects.Poisoned.remove: Guard',
        'entities.Guard.removeEffects: poison',
      ],
    });
    expect(world).toEqual(before);
  });

  it('runs an Each Turn script on the persona as its sample holder, over a one-hour turn', async () => {
    const home = scriptHomeOf({ kind: 'effect', effectId: 'poison' }, { ...world, stats: [], statGroups: [], traits: [], traitGroups: [], entities: world.entities ?? [] }, []);
    const report = await runTestCode('self.apply(owner, args.minutes / 30);', 'eachTurn', home, world);
    expect(report).toMatchObject({ error: null, writes: ['effects.Poisoned.apply: persona, 2 hours'] });
  });

  it('reads the world’s Effects, and no copy on a new game', async () => {
    const code = 'if (effects.Poisoned.tags[0] !== "poison" || entities.Guard.effects.length !== 0) throw new Error("read"); return 1;';
    expect(await runTestCode(code, 'after', worldHome, world)).toMatchObject({ error: null });
    const none = await runTestCode('effects.Poisoned.apply(entities.Guard);', 'after', worldHome, { ...world, effects: [] });
    expect(none.error).toContain('The world has no Effect named "Poisoned"');
  });
});
