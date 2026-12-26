// The read and rewrite of one record's Gates.
import { describe, expect, it } from 'vitest';
import { everyGateWorld } from '@/test/everyGateWorld';
import type { Condition, Requirement } from '@/types';
import { gatesOf, mapGates, type GateRecordKind, type GateRecords } from './gates';

const OATH: Requirement[] = [{ all: [{ kind: 'trait', id: 'oath' }] }];
const VOW: Requirement[] = [{ all: [{ kind: 'trait', id: 'vow' }] }];
const rename = (c: Condition): Condition => (c.kind === 'trait' ? { ...c, id: `${c.id}!` } : c);
const keep = (c: Condition) => c;

const world = everyGateWorld(OATH, VOW);
const entity = (id: string) => world.entities.find((e) => e.id === id)!;
// The last column is the number of Gates the record holds.
const records: Array<[string, () => [GateRecordKind, GateRecords[GateRecordKind]], number]> = [
  ['a trait', () => ['trait', world.traits[0]], 1],
  ['a stat', () => ['stat', world.stats[2]], 1],
  ['a trait Link', () => ['traitLink', entity('linker').traitLinks![0]], 1],
  ['a stat Link', () => ['statLink', entity('stat-linker').statLinks![0]], 1],
  ['an entity', () => ['entity', entity('routine-entity')], 1],
  ['an entity with a Layered Image', () => ['entity', entity('layered-entity')], 1],
  ['a location', () => ['location', world.locations.find((l) => l.id === 'image-location')!], 1],
  ['a location with a Layered Image', () => ['location', world.locations.find((l) => l.id === 'layered-location')!], 1],
  ['an item', () => ['item', world.items!.find((i) => i.id === 'image-item')!], 1],
  ['an item with a Layered Image', () => ['item', world.items!.find((i) => i.id === 'layered-item')!], 1],
  ['a Skill', () => ['skill', world.skills![0]], 1],
  ['the Map Background', () => ['mapBackground', world.worldOverview.mapBackground!], 2],
  ['a Layered Image', () => ['layeredImage', world.worldOverview.mediaList!.rig as GateRecords['layeredImage']], 1],
];

describe('the Gates of one record', () => {
  it.each(records)('returns %s itself when a rewrite changes nothing', (_name, of) => {
    const [kind, record] = of();
    expect(mapGates(kind, record, keep)).toBe(record);
  });

  it.each(records)('applies a rewrite to each Condition of %s, and leaves the record alone', (_name, of, gates) => {
    const [kind, record] = of();
    const before = JSON.stringify(record);
    const next = mapGates(kind, record, rename);
    const ids = gatesOf(kind, next).flatMap((g) => g.requirements.flatMap((r) => r.all.map((c) => c.id)));
    expect(ids).toEqual(Array(gates).fill('oath!'));
    expect(JSON.stringify(record)).toBe(before);
  });

  it('rewrites the stored Blueprint value beside an Override, which is no Gate', () => {
    const link = mapGates('traitLink', entity('linker').traitLinks![0], rename);
    expect(link.overrides!['blueprint-trait'].requires!.blueprint[0].all[0].id).toBe('vow!');
    const statLink = mapGates('statLink', entity('stat-linker').statLinks![0], rename);
    expect(statLink.overrides!['blueprint-stat'].enabledWhen!.blueprint[0].all[0].id).toBe('vow!');
  });

  it('reads an entity with or without its own traits and stats', () => {
    const holder = { ...entity('stat-holder'), enabledWhen: OATH, traits: [{ id: 't', name: 't', modifiers: [], requires: OATH }] };
    expect(gatesOf('entity', holder).map((g) => g.path).sort()).toEqual(['enabledWhen', 'stats.enabledWhen', 'traits.requires']);
    expect(gatesOf('entity', holder, { own: false }).map((g) => g.path)).toEqual(['enabledWhen']);
    expect(mapGates('entity', holder, rename, { own: false }).traits).toBe(holder.traits);
  });
});
