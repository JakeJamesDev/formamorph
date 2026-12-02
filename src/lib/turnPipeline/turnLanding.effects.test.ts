import { beforeEach, describe, expect, it, vi } from 'vitest';
import { landTurn } from './turnLanding';
import { fakeTurnLandingPort, landingCommit, landingInput, rerollLandingInput, type FakePort, type FakePortOptions } from './turnLandingFakePort';
import { turnEffectsAt, type EffectTickCopy, type TurnEffects, type TurnEffectStep } from './turnEffects';
import { effectLog } from '@/lib/modifierSettle';
import { scoped } from '@/lib/scope';
import { seedStatBases } from '@/lib/traitRuntime';
import type { Effect, ModifierLedger, PlayerStat } from '@/types';

/** The Effect step of a landing: the copies read at its start, the step worked out once at the turn's final end. */

vi.mock('./turnEffects', async (original) => {
  const real = await original<typeof import('./turnEffects')>();
  return { ...real, turnEffectsAt: vi.fn(real.turnEffectsAt) };
});
beforeEach(() => { vi.mocked(turnEffectsAt).mockClear(); });

const blessed: Effect = {
  id: 'blessed', name: 'Blessed', description: '', duration: { kind: 'time', hours: 2 },
  statRows: [{ id: 'r', statId: 'strength', facet: 'value', amount: 2 }], traitRows: [],
};
const tick = (code = 'owner.stats.Strength.value -= 1;') => [{ id: 's', timing: 'eachTurn' as const, code }];
const poison: Effect = { ...blessed, id: 'poison', name: 'Poison', duration: { kind: 'permanent' }, statRows: [], scripts: tick() };
const bleed: Effect = { ...blessed, id: 'bleed', name: 'Bleed', stackMode: 'stack', statRows: [], scripts: tick() };
const copy = (copyId: string, effectId: string, startedAt: number, endsAt?: number) =>
  ({ copyId, origin: { kind: 'effect' as const, effectId }, startedAt, ...(endsAt !== undefined && { endsAt }), values: {} });

/** Strength stands at 7 with a Blessed copy's +2. */
const effectsOf = (ledger: ModifierLedger, authored: Effect[] = [blessed, poison, bleed]): TurnEffects => ({
  authored,
  ledger,
  entityStats: { hero: seedStatBases([{ id: 'strength', name: 'Strength', value: 7, min: 0, max: 10 } as PlayerStat]) },
  traitsOf: () => [],
});
const blessedUntil = (endsAt: number): ModifierLedger => ({ hero: [{ ...copy('c1', 'blessed', endsAt - 2, endsAt), values: { strength: 2 } }] });

const MODES = ['live', 'statReroll'] as const;
type Mode = (typeof MODES)[number];

/** A turn from hour 10, whose passes measured `hours` and whose After the AI code made it `codeHours`. */
async function land(
  mode: Mode, { ledger, ...effects }: TurnEffects, { hours = 8, codeHours, ...options }: FakePortOptions & { hours?: number; codeHours?: number } = {},
): Promise<FakePort> {
  const fake = fakeTurnLandingPort({
    copies: ledger, effects, statRun: codeHours === undefined ? null : { gateStats: scoped({}), world: { minutes: codeHours * 60 } }, ...options,
  });
  const facts = landingInput(landingCommit({ turnHours: hours, clock: { deltaHours: hours, elapsedHours: 10 + hours } }));
  const final = codeHours ?? hours;
  if (mode === 'live') await landTurn(facts, fake.port);
  else await landTurn(rerollLandingInput(facts, { landed: { turnHours: final, clock: { deltaHours: final, elapsedHours: 10 + final } } }), fake.port);
  return fake;
}

const expiryOf = (fake: FakePort) => fake.argsOf('landEffectExpiry')?.[0] as TurnEffectStep['expiry'];
const endedIn = (fake: FakePort) => expiryOf(fake)?.ended.map((ended) => ended.copyId);
const ticksOf = (fake: FakePort) => fake.argsOf('runEffectTicks')?.[0] as EffectTickCopy[];
const tickedIds = (fake: FakePort) => ticksOf(fake).map((each) => each.copyId);

describe.each(MODES)('the Effect step of a landing: %s', (mode) => {
  it('ends a held copy the turn outlasts, and gives its stat change back', async () => {
    const fake = await land(mode, effectsOf(blessedUntil(11)));
    const expiry = expiryOf(fake);
    expect(expiry?.ended).toEqual([{ holderId: 'hero', copyId: 'c1', effectId: 'blessed' }]);
    expect(expiry?.ledger).toEqual({});
    expect(expiry?.entityStats.hero[0].value).toBe(5);
    expect(effectLog(expiry!)).toEqual(['Blessed ended', 'Blessed: Strength -2']);
    expect(fake.argsOf('landEffectExpiry')?.[1]).toBe(18);
  });

  it('keeps a copy whose end the turn does not reach', async () => {
    expect(endedIn(await land(mode, effectsOf(blessedUntil(20))))).toEqual([]);
  });

  it('lands no expiry and no tick when the turn holds none', async () => {
    for (const ledger of [undefined, {}]) {
      const fake = await land(mode, { ...effectsOf({}), ledger });
      expect(expiryOf(fake)).toBeNull();
      expect(ticksOf(fake)).toEqual([]);
    }
  });

  it('runs a held copy’s Each Turn script once, reading the turn’s final hours', async () => {
    const fake = await land(mode, effectsOf({ hero: [copy('p', 'poison', 0)] }), { hours: 1, codeHours: 4 });
    expect(fake.steps().filter((step) => step === 'runEffectTicks')).toHaveLength(1);
    expect(fake.argsOf('runEffectTicks')?.slice(0, 3)).toEqual([[{ holderId: 'hero', copyId: 'p', effectId: 'poison' }], 4, 14]);
  });

  it.each([
    ['later than the passes did', 1, 4, ['c1']],
    ['earlier than the passes did', 8, 0.5, []],
  ] as const)('works the step out once, at the final end, when After the AI code ends the turn %s', async (_name, hours, codeHours, ended) => {
    const fake = await land(mode, effectsOf({ hero: [copy('p', 'poison', 0), ...blessedUntil(12).hero] }), { hours, codeHours });
    expect(vi.mocked(turnEffectsAt).mock.calls.map(([, now]) => now)).toEqual([10 + codeHours]);
    expect(fake.steps().filter((step) => step === 'landEffectExpiry')).toHaveLength(1);
    expect(fake.argsOf('landEffectExpiry')?.[1]).toBe(10 + codeHours);
    expect(endedIn(fake)).toEqual(ended);
    expect(tickedIds(fake)).toEqual(['p']);
  });

  // A re-roll runs no output run, so its case is live only.
  const applied: [string, 'copiesAfterOutput' | 'copiesAfterPass' | 'copiesDuringStatCode'][] = [
    ...(mode === 'live' ? [['output run', 'copiesAfterOutput'] as [string, 'copiesAfterOutput']] : []),
    ['Inventory pass', 'copiesAfterPass'],
    ['After the AI batch', 'copiesDuringStatCode'],
  ];
  it.each(applied)('neither ticks nor ends a copy the %s applies', async (_name, step) => {
    const held = copy('p', 'poison', 0);
    const fake = await land(mode, effectsOf({ hero: [held] }), { [step]: { hero: [held, copy('new', 'poison', 18), copy('short', 'bleed', 18, 18)] } });
    expect(tickedIds(fake)).toEqual(['p']);
    expect(endedIn(fake)).toEqual([]);
  });

  describe('Each Turn', () => {
    // A Poison, three Bleeds, one ending mid-turn, and a Blessed with no script.
    const HELD: ModifierLedger = {
      hero: [copy('p', 'poison', 0), copy('b1', 'bleed', 9, 11), copy('b2', 'bleed', 10, 20), copy('b3', 'bleed', 10, 20), copy('c1', 'blessed', 9, 11)],
      mira: [copy('m', 'poison', 3)],
    };

    it('runs expiry first: a copy that ended does not tick, and each scripted copy left ticks once, in ledger order', async () => {
      const fake = await land(mode, effectsOf(HELD));
      expect(endedIn(fake)).toEqual(['b1', 'c1']);
      expect(ticksOf(fake)).toEqual([
        { holderId: 'hero', copyId: 'p', effectId: 'poison' },
        { holderId: 'hero', copyId: 'b2', effectId: 'bleed' },
        { holderId: 'hero', copyId: 'b3', effectId: 'bleed' },
        { holderId: 'mira', copyId: 'm', effectId: 'poison' },
      ]);
    });

    it('never ticks a Before the AI copy shorter than the turn: it ends at expiry', async () => {
      const fake = await land(mode, effectsOf({ hero: [copy('short', 'poison', 10, 11)] }));
      expect(endedIn(fake)).toEqual(['short']);
      expect(ticksOf(fake)).toEqual([]);
    });

    it('reads the clock a code write set for its ticks too', async () => {
      expect(tickedIds(await land(mode, effectsOf(HELD), { codeHours: 0.5 }))).toEqual(['p', 'b1', 'b2', 'b3', 'm']);
    });

    it('ticks no copy of an Effect whose scripts hold no code', async () => {
      const blank = [blessed, { ...poison, scripts: tick('  ') }, { ...bleed, scripts: [] }];
      expect(ticksOf(await land(mode, effectsOf(HELD, blank)))).toEqual([]);
    });

    describe('in Each Turn order (Q7)', () => {
      const ordered = (effect: Effect, ...orders: (number | undefined)[]): Effect =>
        ({ ...effect, scripts: orders.map((order, i) => ({ id: `s${i}`, timing: 'eachTurn' as const, code: 'return 1;', ...(order !== undefined && { order }) })) });
      // Poison and Bleed copies interleave on the hero; Mira holds a Poison.
      const MIXED: ModifierLedger = {
        hero: [copy('b2', 'bleed', 10, 20), copy('p', 'poison', 0), copy('b3', 'bleed', 10, 20)],
        mira: [copy('m', 'poison', 3), copy('mb', 'bleed', 10, 20)],
      };
      const ticked = async (authored: Effect[]) => ticksOf(await land(mode, effectsOf(MIXED, authored))).map((each) => `${each.holderId}:${each.copyId}`);

      it('keeps the ledger order exactly when no Effect script has an order', async () => {
        expect(await ticked([poison, bleed])).toEqual(['hero:b2', 'hero:p', 'hero:b3', 'mira:m', 'mira:mb']);
      });

      it('sorts each holder’s ticks by order, keeps an Effect’s copies together, and never moves a tick across holders', async () => {
        expect(await ticked([ordered(poison, 0), ordered(bleed, 1)])).toEqual(['hero:p', 'hero:b2', 'hero:b3', 'mira:m', 'mira:mb']);
        expect(await ticked([ordered(poison, 1), ordered(bleed, 0)])).toEqual(['hero:b2', 'hero:b3', 'hero:p', 'mira:mb', 'mira:m']);
      });

      it('ticks an Effect with no order after the ordered ones, in ledger order', async () => {
        expect(await ticked([ordered(poison, undefined), ordered(bleed, 4)])).toEqual(['hero:b2', 'hero:b3', 'hero:p', 'mira:mb', 'mira:m']);
      });

      it('reads an Effect’s lowest order, a blank script’s included', async () => {
        const blankFirst: Effect = { ...bleed, scripts: [{ id: 'blank', timing: 'eachTurn', code: ' ', order: 0 }, { id: 'run', timing: 'eachTurn', code: 'return 1;', order: 9 }] };
        expect(await ticked([ordered(poison, 3), blankFirst])).toEqual(['hero:b2', 'hero:b3', 'hero:p', 'mira:mb', 'mira:m']);
      });
    });
  });
});
