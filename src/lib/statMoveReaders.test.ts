import { describe, expect, it } from 'vitest';
import { brokenStatReader, statReaderOutsideBlueprints, type StatReaderWorld } from './statMoveReaders';
import { WORLD_STATS, worldWithCode, type ScriptHomeKind } from '@/test/scriptNameTable';
import type { Stat, Trait } from '@/types';

/** The table world as the editor stores it, with `code` in one script home. */
function world(code: string, home: ScriptHomeKind = 'world'): StatReaderWorld {
  const { worldScripts, worldTools, stats = [], statGroups = [], ...rest } = worldWithCode(code, home);
  return { ...rest, stats, statGroups, scripts: worldScripts, tools: worldTools };
}
const trust = (w: StatReaderWorld): Stat[] => w.entities[0].stats!;
const nerve: Stat = { ...WORLD_STATS[0], id: 'nerve', name: 'Nerve' };

/** Who a move of Mara's Trust to Ann blames. */
const moveTrust = (w: StatReaderWorld, to: string | null = 'ann') => brokenStatReader(w, 'mara', to, trust(w))?.reader ?? null;
/** Who a move of the world's Vigor to Mara blames. */
const moveVigor = (w: StatReaderWorld) => brokenStatReader(w, null, 'mara', w.stats)?.reader ?? null;
const vigorToBlueprints = (w: StatReaderWorld) => statReaderOutsideBlueprints(w, w.stats)?.reader ?? null;

const BY_TRAIT = { kind: 'readByTrait', trait: 'Scarred' };
const BY_WORLD = { kind: 'readByWorld' };

describe('a form the move check must read', () => {
  it.each([
    'const o = owner; return o.stats.Trust.value;',
    'const s = owner.stats; return s.Trust.value;',
    'const stats = owner.stats; return stats.Trust.value;',
  ])('refuses %s for the trait that runs it', (code) => {
    expect(moveTrust(world(code, 'ownTrait'))).toEqual(BY_TRAIT);
  });

  it.each([
    'const m = entities.Mara; return m.stats.Trust.value;',
    'return Object.values(entities.Mara.stats).some((s) => s.name === "Trust") ? 1 : 0;',
  ])('refuses %s', (code) => {
    expect(moveTrust(world(code))).toEqual(BY_WORLD);
  });

  it.each([
    'const all = stats; return all.Vigor.value;',
    'return Object.values(stats).some((s) => s.name === "Vigor") ? 1 : 0;',
    'return stats[`Vigor`].value;',
  ])('refuses %s', (code) => {
    expect(moveVigor(world(code))).toEqual(BY_WORLD);
    expect(vigorToBlueprints(world(code))).toEqual(BY_WORLD);
  });

  it.each(['return persona.stats.Nerve.value;', 'const p = persona; return p.stats.Nerve.value;'])('refuses %s', (code) => {
    const base = world(code);
    const w = { ...base, entities: [base.entities[0], { ...base.entities[1], stats: [nerve] }] };
    expect(brokenStatReader(w, 'ann', 'mara', [nerve])?.reader).toEqual(BY_WORLD);
  });
});

describe.each([
  ['item', { kind: 'readByItem', item: 'Torch' }],
  ['effect', { kind: 'readByEffect', effect: 'Poisoned' }],
  ['skill', { kind: 'readBySkill', skill: 'Tracking' }],
  ['tool', { kind: 'readByTool', tool: 'Tool' }],
] as const)('a script of the %s', (home, reader) => {
  it('keeps a world stat it reads in the world and out of Blueprints', () => {
    const w = world('return stats.Vigor.value;', home);
    expect(moveVigor(w)).toEqual(reader);
    expect(vigorToBlueprints(w)).toEqual(reader);
  });

  it('keeps an entity stat it reads by the entity name', () => {
    expect(moveTrust(world('return entities.Mara.stats.Trust.value;', home))).toEqual(reader);
  });

  // A World Tool script has no `owner`.
  it.each([
    ...(home === 'tool' ? [] : ['return owner.stats.Trust.value;']),
    'return location.present.some((e) => e.stats.Trust) ? 1 : 0;',
    ...(home === 'item' ? ['return args.from.stats.Trust.value;', 'return args.to.stats.Trust.value;'] : []),
    ...(home === 'skill' ? ['return args.targets[0].stats.Trust.value;'] : []),
  ])('lets %s follow the stat to another entity, but not off the last one', (code) => {
    const w = world(code, home);
    expect(moveTrust(w)).toBeNull();
    expect(moveTrust(w, null)).toEqual(reader);
    const shared = { ...w, entities: [w.entities[0], { ...w.entities[1], stats: [{ ...trust(w)[0], id: 'trust-2' }] }] };
    expect(moveTrust(shared, null)).toBeNull();
  });
});

describe('a Blueprint script that no entity links', () => {
  const unlinked = (code: string): StatReaderWorld => ({
    ...world(''),
    traitGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    traits: [{ id: 'lost', name: 'Lost', groupId: 'bp', scripts: [{ id: 's', timing: 'after', code }] } as Trait],
  });
  const byLost = { kind: 'readByTrait', trait: 'Lost' };

  it('refuses a name that does not depend on who runs it', () => {
    expect(moveVigor(unlinked('return stats.Vigor.value;'))).toEqual(byLost);
    expect(moveTrust(unlinked('return entities.Mara.stats.Trust.value;'))).toEqual(byLost);
  });

  it('lets its owner name through', () => {
    expect(moveTrust(unlinked('return owner.stats.Trust.value;'))).toBeNull();
  });
});

it('refuses a move of a stat whose code compares the name of a stat left behind', () => {
  const base = world('return Object.values(owner.stats).some((s) => s.name === "Nerve") ? 1 : 0;', 'entity');
  const w = { ...base, entities: [{ ...base.entities[0], stats: [...trust(base), nerve] }, base.entities[1]] };
  expect(brokenStatReader(w, 'mara', 'ann', [trust(w)[0]])?.reader).toEqual({ kind: 'reads', stat: 'Nerve' });
});

it.each([
  'return location.present.some((e) => e.name === "Trust") ? 1 : 0;',
  'return ["a", "b"].includes("Trust") ? 1 : 0;',
  'const list = [persona.name]; return list.includes("Vigor") ? 1 : 0;',
  'return Object.values({ a: 1 }).some((x) => x.name === "Trust") ? 1 : 0;',
  'return "Vigor" in { Vigor: 1 } ? 1 : 0;',
  'return entities.Mara.stats.Nerve.previous.name === "Trust" ? 1 : 0;',
  'return self === "Vigor" ? 1 : 0;',
])('lets a move through for %s, which compares a list the code does not show', (code) => {
  const w = world(code);
  expect(moveTrust(w)).toBeNull();
  expect(moveVigor(w)).toBeNull();
});

it.each(['world', 'stat', 'trait', 'ownTrait', 'entity', 'item', 'effect', 'skill', 'tool'] as const)(
  'lets a move through when the %s script reads neither stat', (home) => {
    const w = world('return persona.name === "x" ? 1 : 0;', home);
    expect(moveTrust(w)).toBeNull();
    expect(moveTrust(w, null)).toBeNull();
    expect(vigorToBlueprints(w)).toBeNull();
  },
);

it.each([
  'for (const k in stats) { if (stats[k].name === "Vigor") return 1; } return 0;',
  'return "Vigor" in stats ? 1 : 0;',
])('refuses %s, which reads the world list', (code) => {
  expect(moveVigor(world(code))).toEqual(BY_WORLD);
});

it('lets a move through when the script reads and compares only trait names', () => {
  const w = world('return traits.Brave.enabled || Object.values(traits).some((t) => t.name === "Vigor") ? 1 : 0;');
  expect(moveVigor(w)).toBeNull();
});

it('lets two stats move together when one reads the other through its owner', () => {
  const base = world('return owner.stats.Nerve.value;', 'entity');
  const stats = [...trust(base), nerve];
  const w = { ...base, entities: [{ ...base.entities[0], stats }, base.entities[1]] };
  expect(brokenStatReader(w, 'mara', 'ann', stats)).toBeNull();
});
