import { beforeEach, describe, expect, it, vi } from 'vitest';
import { landTurn } from './turnLanding';
import { fakeTurnLandingPort, landingCommit, landingInput, rerollLandingInput, STORED_TURN, type FakePort, type FakePortOptions } from '@/test/turnLandingFakePort';
import { turnEffectsAt, type EffectTickCopy } from './turnEffects';
import { scoped } from '@/lib/scope';
import { seedStatBases } from '@/lib/traitRuntime';
import type { AITurnResult, Effect, ModifierLedger, PlayerStat } from '@/types';
import type { TurnCommit } from './computeTurnCommit';

/** The Effect step of a landing: the copies read at its start, the step worked out once at the turn's final end. */

vi.mock('./turnEffects', async (original) => {
  const real = await original<typeof import('./turnEffects')>();
  return { ...real, turnEffectsAt: vi.fn(real.turnEffectsAt) };
});
beforeEach(() => { vi.mocked(turnEffectsAt).mockClear(); });

const blessed: Effect = {
  id: 'blessed', name: 'Blessed', description: '', duration: { kind: 'time', hours: 2 },
  modifiers: [{ id: 'r', kind: 'stat', statId: 'strength', facet: 'value', amount: 2 }],
};
const tick = (code = 'owner.stats.Strength.value -= 1;') => [{ id: 's', timing: 'eachTurn' as const, code }];
const poison: Effect = { ...blessed, id: 'poison', name: 'Poison', duration: { kind: 'permanent' }, modifiers: [], scripts: tick() };
const bleed: Effect = { ...blessed, id: 'bleed', name: 'Bleed', stackMode: 'stack', modifiers: [], scripts: tick() };
const copy = (copyId: string, effectId: string, startedAt: number, endsAt?: number) =>
  ({ copyId, origin: { kind: 'effect' as const, effectId }, startedAt, ...(endsAt !== undefined && { endsAt }), values: {} });

/** A world whose hero holds `ledger`, with Strength at 7 from a Blessed copy's +2. */
interface EffectWorld { ledger?: ModifierLedger; authored: Effect[] }
const effectsOf = (ledger: ModifierLedger | undefined, authored: Effect[] = [blessed, poison, bleed]): EffectWorld => ({ ledger, authored });
const HERO_STATS = { hero: seedStatBases([{ id: 'strength', name: 'Strength', value: 7, min: 0, max: 10 } as PlayerStat]) };
const blessedUntil = (endsAt: number): ModifierLedger => ({ hero: [{ ...copy('c1', 'blessed', endsAt - 2, endsAt), values: { strength: 2 } }] });

const MODES = ['live', 'statReroll'] as const;
type Mode = (typeof MODES)[number];

/** A turn from hour 10, whose passes measured `hours` and whose After the AI code made it `codeHours`. */
async function land(
  mode: Mode, { ledger, authored }: EffectWorld, { hours = 8, codeHours, commit = {}, turn = {}, ...options }: FakePortOptions & {
    hours?: number; codeHours?: number; commit?: Partial<TurnCommit>; turn?: Partial<AITurnResult>;
  } = {},
): Promise<FakePort> {
  const fake = fakeTurnLandingPort({
    copies: ledger, effects: authored, state: { entityStats: HERO_STATS },
    statRun: codeHours === undefined ? null : { gateStats: scoped({}), world: { minutes: codeHours * 60 } }, ...options,
  });
  const facts = landingInput(landingCommit({ ...commit, turn: { ...STORED_TURN, ...turn }, turnHours: hours, clock: { deltaHours: hours, elapsedHours: 10 + hours } }));
  const final = codeHours ?? hours;
  if (mode === 'live') await landTurn(facts, fake.landing, fake.scripts);
  else await landTurn(rerollLandingInput(facts, { outputWrites: [{ name: 'Ink', writes: {} }], landed: { turnHours: final, clock: { deltaHours: final, elapsedHours: 10 + final } } }), fake.landing, fake.scripts);
  return fake;
}

const idsOf = (ledger: ModifierLedger | undefined) => Object.values(ledger ?? {}).flat().map((each) => each.copyId);
/** The copies the store held during the landing that its end no longer holds. */
const endedIn = (fake: FakePort, ...held: (ModifierLedger | undefined)[]) => {
  const kept = new Set(idsOf(fake.state().modifiers));
  return [...new Set(held.flatMap(idsOf))].filter((id) => !kept.has(id));
};
const ticksOf = (fake: FakePort) => fake.argsOf('runEffectTicks')?.[0] as EffectTickCopy[];
const tickedIds = (fake: FakePort) => ticksOf(fake).map((each) => each.copyId);
/** The story time the Effect step was worked out at. */
const stepTimes = () => vi.mocked(turnEffectsAt).mock.calls.map(([, now]) => now);

describe.each(MODES)('the Effect step of a landing: %s', (mode) => {
  it('ends a held copy the turn outlasts, and gives its stat change back', async () => {
    const fake = await land(mode, effectsOf(blessedUntil(11)));
    expect(endedIn(fake, blessedUntil(11))).toEqual(['c1']);
    expect(fake.state().modifiers).toEqual({});
    expect(fake.state().entityStats.hero[0].value).toBe(5);
    expect(fake.log).toEqual(['Blessed ended', 'Blessed: Strength -2']);
    expect(stepTimes()).toEqual([18]);
  });

  it('ends the Skill cooldowns the turn\'s final end reaches', async () => {
    // The passes measured an end at 18, and the After the AI code moved it to 16.
    const skillCooldowns = { hero: { mend: 16, strike: 17 } };
    const fake = await land(mode, effectsOf(undefined), { codeHours: 6, state: { entityStats: HERO_STATS, skillCooldowns } });
    expect(fake.state().skillCooldowns).toEqual({ hero: { strike: 17 } });
  });

  it('starts a landed use\'s cooldown at the turn\'s final end, a script\'s change to it included', async () => {
    const skillUses = { kept: [], cooldowns: [{ holderId: 'hero', skillId: 'mend', hours: 5 }, { holderId: 'hero', skillId: 'nap', hours: 0.5 }], landed: null };
    const commitUses = { found: [{ user: { kind: 'you' as const }, skill: {} as never, targets: [], outcome: { kind: 'rolled' as const, hit: true } }], scene: { present: [] } };
    const stored = { user: { kind: 'you' as const }, skillId: 'mend', targets: [], hit: true };
    const fake = await land(mode, effectsOf(undefined), { codeHours: 6, skillUses, commit: mode === 'live' ? { skillUses: commitUses } : {}, turn: mode === 'live' ? {} : { skillUses: [stored] } });
    // The passes measured an end at 18, and the After the AI code moved it to 16.
    expect(fake.state().skillCooldowns).toEqual({ hero: { mend: 21, nap: 16.5 } });
  });

  it('keeps a copy whose end the turn does not reach', async () => {
    expect(endedIn(await land(mode, effectsOf(blessedUntil(20))), blessedUntil(20))).toEqual([]);
  });

  it('lands no expiry and no tick when the turn holds none', async () => {
    for (const ledger of [undefined, {}]) {
      const fake = await land(mode, effectsOf(ledger));
      expect(fake.log).toEqual([]);
      expect(fake.state().entityStats).toEqual(HERO_STATS);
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
    const held = { hero: [copy('p', 'poison', 0), ...blessedUntil(12).hero] };
    const fake = await land(mode, effectsOf(held), { hours, codeHours });
    expect(stepTimes()).toEqual([10 + codeHours]);
    expect(endedIn(fake, held)).toEqual(ended);
    expect(tickedIds(fake)).toEqual(['p']);
  });

  it.each([
    ['output run', 'copiesAfterOutput'],
    ['Inventory pass', 'copiesAfterPass'],
    ['After the AI batch', 'copiesDuringStatCode'],
  ] as const)('neither ticks nor ends a copy the %s applies', async (_name, step) => {
    const held = copy('p', 'poison', 0);
    const applied = { hero: [held, copy('new', 'poison', 18), copy('short', 'bleed', 18, 18)] };
    const fake = await land(mode, effectsOf({ hero: [held] }), { [step]: applied });
    expect(tickedIds(fake)).toEqual(['p']);
    expect(endedIn(fake, applied)).toEqual([]);
  });

  describe('Each Turn', () => {
    // A Poison, three Bleeds, one ending mid-turn, and a Blessed with no script.
    const HELD: ModifierLedger = {
      hero: [copy('p', 'poison', 0), copy('b1', 'bleed', 9, 11), copy('b2', 'bleed', 10, 20), copy('b3', 'bleed', 10, 20), copy('c1', 'blessed', 9, 11)],
      mira: [copy('m', 'poison', 3)],
    };

    it('runs expiry first: a copy that ended does not tick, and each scripted copy left ticks once, in ledger order', async () => {
      const fake = await land(mode, effectsOf(HELD));
      expect(endedIn(fake, HELD)).toEqual(['b1', 'c1']);
      expect(ticksOf(fake)).toEqual([
        { holderId: 'hero', copyId: 'p', effectId: 'poison' },
        { holderId: 'hero', copyId: 'b2', effectId: 'bleed' },
        { holderId: 'hero', copyId: 'b3', effectId: 'bleed' },
        { holderId: 'mira', copyId: 'm', effectId: 'poison' },
      ]);
    });

    it('never ticks a Before the AI copy shorter than the turn: it ends at expiry', async () => {
      const short = { hero: [copy('short', 'poison', 10, 11)] };
      const fake = await land(mode, effectsOf(short));
      expect(endedIn(fake, short)).toEqual(['short']);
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
