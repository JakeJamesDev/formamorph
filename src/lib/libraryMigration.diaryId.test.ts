/**
 * @vitest-environment node
 * (fake IndexedDB for the stored read; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EntityStorageService from '@/services/EntityStorageService';
import { migrateWorld } from './version';
import { bindLibraryEntity } from './blueprintTravel';
import { runStatCodeTurn } from './statCodeTurn';
import { inPlayOwners } from './ownedTraitsInPlay';
import { randomUUID } from './uuid';
import type { Entity, PlayerStat } from '@/types';
import { boxScripts, codeAt } from '@/test/scriptFixtures';
import { statCodeTurnOf } from '@/test/statCodeTurnFixture';

const stat = (over: Partial<PlayerStat>): PlayerStat => ({
  id: 'x', name: 'Stat', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [],
  baseMin: 0, baseMax: 100, baseRegen: 0, ...over,
});

/** Mira's stat names Tom by his id in the retired top-level `diary` form. */
const RETIRED = 'diary("e-tom", "I saw Tom at the gate."); return 1;';
const tom: Entity = { id: 'e-tom', name: 'Tom' };
const mira = (): Entity => ({ id: 'e-mira', name: 'Mira', stats: [stat({ id: 'watch', name: 'Watch', scripts: boxScripts({ after: RETIRED }) })] });

/** Mira through the stored Library read, alone. */
async function readAlone(): Promise<Entity> {
  await EntityStorageService.storeEntity({ id: 'e-mira', name: 'Mira', data: mira() });
  return EntityStorageService.getEntityData('e-mira');
}

/** Mira as play holds her: read alone, then a copy with its own id bound to `world`, as the enter-world flow does. */
async function boundFromLibrary(world: { entities: Entity[] }): Promise<Entity> {
  return bindLibraryEntity({ ...await readAlone(), id: randomUUID() }, { traits: [], traitGroups: [], entities: world.entities, blueprints: [], placeholders: [], items: [], options: [] });
}

/** Mira as her world's migration leaves her, beside Tom. */
const inWorld = (): Entity | undefined => migrateWorld({ worldOverview: {}, entities: [mira(), tom] }).entities.find((e) => e.id === 'e-mira');

/** The diary writes of one turn that runs `owner`'s stats with `cast` in play. */
async function diaryOf(owner: Entity, cast: Entity[]) {
  const entities = [...cast, owner];
  // A live row per stat; only the scripts come from the record under test.
  const played = (owner.stats ?? []).map((s) => stat({ id: s.id, name: s.name, scripts: s.scripts }));
  const out = await runStatCodeTurn(statCodeTurnOf({
    stats: [], enabled: {}, previous: [], asks: [], regenApplied: {}, clock: {},
    ownerTraits: {
      acquired: [], disabledTraitIds: [], appliedValues: {}, ownedTraits: {}, entities,
      world: { traits: [], groups: [], entities, persona: { source: 'none' }, ...inPlayOwners({ traits: [], traitGroups: [], entities }, { source: 'none' }, []) },
    },
    owners: [{ id: owner.id, stats: played, enabled: {}, previous: played, regenApplied: {} }],
    statNameOf: (s) => s.name, traitNameOf: (t) => t.name,
  }));
  return out.worldWrites?.diary;
}

describe('a retired diary call that names another entity by id', () => {
  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await EntityStorageService.deleteEntity('e-mira').catch(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('keeps the id as the key when the entity is read alone, where the world reads the name', async () => {
    expect(codeAt((await readAlone()).stats?.[0])).toBe('entities["e-tom"].diary("I saw Tom at the gate."); return 1;');
    expect(codeAt(inWorld()?.stats?.[0])).toBe('entities.Tom.diary("I saw Tom at the gate."); return 1;');
  });

  it('writes to the same entity as the world form in the home world, where Tom keeps his id', async () => {
    const copy = await boundFromLibrary({ entities: [tom] });
    const line = [{ entity: 'e-tom', line: 'I saw Tom at the gate.' }];
    expect(await diaryOf(copy, [tom])).toEqual(line);
    expect(await diaryOf(inWorld()!, [tom])).toEqual(line);
  });
});
