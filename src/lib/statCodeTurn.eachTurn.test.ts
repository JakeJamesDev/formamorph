/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inPlayOwners } from './ownedTraitsInPlay';
import { withPersonaEntry } from './persona';
import { runEffectTick, stateInventory, type EffectTick, type StatCodeTurn } from './statCodeTurn';
import type { StatCodeOwners } from './statCodeTraits';
import type { Effect, Entity, PersonaRef, PlayerStat } from '@/types';
import { statCodeTurnOf, type FlatStatCodeTurn } from '@/test/statCodeTurnFixture';

/** An Effect's Each Turn run: `self` is the Effect, `owner` its holder, `args.minutes` the turn's minutes. */

const stat = (over: Partial<PlayerStat>): PlayerStat => ({
  id: 'x', name: 'Stat', type: 'number', description: '', min: 0, max: 1e6, value: 0, regen: 0, descriptors: [],
  baseMin: 0, baseMax: 1e6, baseRegen: 0, ...over,
});
const echo = () => stat({ id: 'echo', name: 'Echo' });
const grit = (value: number) => stat({ id: 'grit', name: 'Grit', value });

const mira: Entity = { id: 'mira', name: 'Mira', persona: true, traits: [] };
const rook: Entity = { id: 'rook', name: 'Rook', traits: [] };
const asMira: PersonaRef = { source: 'world', entityId: 'mira' };

const owners = (): StatCodeOwners => {
  const entities = [rook, mira];
  const entered = [...withPersonaEntry(entities, asMira, undefined)];
  return {
    acquired: [], disabledTraitIds: [], appliedValues: {}, ownedTraits: {}, entities, library: [],
    world: { traits: [], groups: [], entities: entered, persona: asMira, ...inPlayOwners({ traits: [], traitGroups: [], entities: entered }, asMira, []) },
  };
};

const poison = (code: string): Effect => ({
  id: 'poison', name: 'Poison', description: 'It burns.', tags: ['venom'], duration: { kind: 'permanent' }, statRows: [], traitRows: [],
  scripts: [{ id: 's', timing: 'eachTurn', code }],
});

const turnOf = (effect: Effect, over: Partial<FlatStatCodeTurn> = {}): StatCodeTurn => statCodeTurnOf({
  stats: [echo()], enabled: {}, previous: [], asks: [], regenApplied: {}, clock: { deltaHours: 3, elapsedHours: 3 }, ownerTraits: owners(),
  owners: [
    { id: 'mira', stats: [grit(50)], enabled: {}, previous: [], regenApplied: {} },
    { id: 'rook', stats: [grit(20)], enabled: {}, previous: [], regenApplied: {} },
  ],
  effects: { authored: [effect], ledger: { mira: [{ copyId: 'c', origin: { kind: 'effect' as const, effectId: 'poison' }, startedAt: 0, values: {} }] }, now: 3 },
  statNameOf: (s) => s.name, traitNameOf: (t) => t.name, timing: 'eachTurn', ...over,
});

const tickOf = (effect: Effect, holder: EffectTick['holder'], minutes = 180): EffectTick => ({ effect, effectName: effect.name, holder, minutes });
const run = (effect: Effect, holder: EffectTick['holder'], minutes?: number) => {
  const turn = turnOf(effect);
  return runEffectTick(turn, tickOf(effect, holder, minutes), stateInventory({}));
};
const gritOf = (out: Awaited<ReturnType<typeof run>>, owner: string) => out.result?.owners?.[owner]?.stats.find((s) => s.id === 'grit')?.value;
const echoOf = (out: Awaited<ReturnType<typeof run>>) => out.result?.stats.find((s) => s.id === 'echo')?.value;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('runEffectTick', () => {
  it('reads the turn\'s minutes in args, a 3-hour rest as 180', async () => {
    const out = await run(poison('stats.Echo.value = args.minutes;'), { kind: 'you' });
    expect(echoOf(out)).toBe(180);
  });

  it('reads the Effect as self, with its entry\'s fields and verbs', async () => {
    const out = await run(poison(
      'stats.Echo.value = (self.name === "Poison" ? 1 : 0) + (self.tags[0] === "venom" ? 10 : 0) + (self.description === "It burns." ? 100 : 0)'
      + ' + (typeof self.remove === "function" ? 1000 : 0) + (Object.isFrozen(self) ? 10000 : 0);',
    ), { kind: 'you' });
    expect(echoOf(out)).toBe(11111);
  });

  it('writes to its holder through owner: the persona, or an entity', async () => {
    const code = 'owner.stats.Grit.value -= args.minutes / 60;';
    expect(gritOf(await run(poison(code), { kind: 'you' }), 'mira')).toBe(47);
    const onRook = await run(poison(code), { kind: 'entity', id: 'rook' });
    expect(gritOf(onRook, 'rook')).toBe(17);
    expect(gritOf(onRook, 'mira')).toBe(50);
  });

  it('lists an Effect write its self verb makes, to land through the settle', async () => {
    const out = await run(poison('self.remove(owner);'), { kind: 'entity', id: 'rook' });
    expect(out.result?.worldWrites?.effects).toEqual([{ kind: 'remove', effectId: 'poison', holder: { kind: 'entity', id: 'rook' } }]);
  });

  it('runs one Effect\'s scripts in their order, stored order without one', async () => {
    const twoScripts = (orders: (number | undefined)[]): Effect => ({
      ...poison(''),
      scripts: ['stats.Echo.value = 1;', 'stats.Echo.value = 2;'].map((code, i) => ({
        id: `s${i}`, timing: 'eachTurn' as const, code, ...(orders[i] !== undefined && { order: orders[i] }),
      })),
    });
    // A live turn carries the Scripts tab's row keys, which list no Effect script.
    const live = async (effect: Effect) => echoOf(await runEffectTick(turnOf(effect, { rowOrder: [] }), tickOf(effect, { kind: 'you' }), stateInventory({})));
    expect(await live(twoScripts([undefined, undefined]))).toBe(2);
    expect(await live(twoScripts([1, 0]))).toBe(1);
  });

  it('runs no script for an Effect with none', async () => {
    const out = await run({ ...poison(''), scripts: [] }, { kind: 'you' });
    expect(out.result).toBeNull();
  });
});
