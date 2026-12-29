import { describe, expect, it } from 'vitest';
import { seedStatBases } from '@/lib/traitRuntime';
import { effectLog, effectTraitHolds, settleModifiers, type EffectApplication, type ModifierSettleState } from './modifierSettle';
import { heldEffects } from '@/test/heldEffects';
import type { Effect, EntityStatValues, PlayerStat, StatModifierRow } from '@/types';

const stat = (id: string, value: number, max = 10, min = 0): PlayerStat =>
  ({ id, name: id[0].toUpperCase() + id.slice(1), value, min, max } as PlayerStat);
let r = 0;
const row = (statId: string, amount: number, facet: StatModifierRow['facet'] = 'value'): StatModifierRow => ({ id: `r${r++}`, kind: 'stat', statId, facet, amount });
const effect = (id: string, over: Partial<Effect> = {}): Effect =>
  ({ id, name: id[0].toUpperCase() + id.slice(1), description: '', duration: { kind: 'time', hours: 2 }, modifiers: [], ...over });
const noTraits = () => [];
const statsOf = (...stats: PlayerStat[]): EntityStatValues => ({ hero: seedStatBases(stats) });
const heroStat = (stats: EntityStatValues, id: string) => stats.hero.find((s) => s.id === id)!;

type Play = Pick<ReturnType<typeof settleModifiers>, 'entityStats' | 'ledger'>;
/** Lands each application in its own settle at its own time, from `start`. */
const run = (effects: Effect[], start: EntityStatValues, ...uses: [now: number, application: Omit<EffectApplication, 'holderId'>][]) => {
  let state: Play = { entityStats: start, ledger: {} };
  const results: ReturnType<typeof settleModifiers>[] = [];
  for (const [now, application] of uses) {
    const result = settleModifiers({ ...state, now, applications: [{ holderId: 'hero', ...application }] }, { effects }, noTraits);
    results.push(result);
    state = result;
  }
  const settle = (over: Partial<ModifierSettleState> & Pick<ModifierSettleState, 'now'>) => settleModifiers({ ...state, ...over }, { effects }, noTraits);
  return { ...state, results, settle };
};

describe('power', () => {
  const might = effect('might', { modifiers: [row('strength', 2), row('health', 5, 'max'), row('health', 1, 'regen'), { id: 't', kind: 'trait', traitId: 'brave' }] });

  it('multiplies every stat amount, and the end reverses what it moved', () => {
    const play = run([might], statsOf(stat('strength', 5, 100), stat('health', 10)), [0, { effectId: 'might', power: 3 }]);
    expect(heroStat(play.entityStats, 'strength').value).toBe(11);
    expect(heroStat(play.entityStats, 'health')).toMatchObject({ max: 25, regen: 3 });
    expect(play.ledger.hero[0]).toMatchObject({ power: 3, values: { strength: 6 } });
    expect(effectLog(play.results[0])).toEqual(['Might started', 'Might: Strength +6', 'Might: Health +15', 'Might: Max Health +15', 'Might: Health Regen +3']);
    const ended = play.settle({ now: 2, expire: true });
    expect(heroStat(ended.entityStats, 'strength').value).toBe(5);
    expect(heroStat(ended.entityStats, 'health')).toMatchObject({ max: 10, regen: 0 });
    expect(effectLog(ended)).toEqual(['Might ended', 'Might: Strength -6', 'Might: Health -15', 'Might: Max Health -15', 'Might: Health Regen -3']);
  });

  it('leaves trait rows alone', () => {
    const play = run([might], statsOf(stat('strength', 5, 100), stat('health', 10)), [0, { effectId: 'might', power: 3 }]);
    expect(effectTraitHolds(play.ledger, { effects: [might] })).toEqual([{ holderId: 'hero', traitId: 'brave', sourceLabel: 'Effect Might' }]);
  });

  it('stores nothing at power 1, the default', () => {
    const play = run([might], statsOf(stat('strength', 5, 100), stat('health', 10)), [0, { effectId: 'might', power: 1 }]);
    expect(play.ledger.hero[0]).not.toHaveProperty('power');
    expect(heroStat(play.entityStats, 'strength').value).toBe(7);
  });

  it.each([[0], [-2], [Number.NaN], ['3']])('reads a world file\'s power of %s as 1', (power) => {
    const play = run([might], statsOf(stat('strength', 5, 100), stat('health', 10)), [0, { effectId: 'might', power: power as number }]);
    expect(heroStat(play.entityStats, 'strength').value).toBe(7);
    expect(play.ledger.hero[0]).not.toHaveProperty('power');
  });

  it('totals each copy at its own power in the Effects list', () => {
    const stacked = effect('bleed', { stackMode: 'stack', modifiers: [row('strength', -1)] });
    const play = run([stacked], statsOf(stat('strength', 50, 100)), [0, { effectId: 'bleed', power: 2 }], [0, { effectId: 'bleed' }]);
    expect(heldEffects(play.ledger, [stacked], ['hero'], 0).map((view) => [view.name, view.copies, view.changes])).toEqual([['Bleed', 2, ['strength -3']]]);
  });
});

describe('Instant', () => {
  const strike = effect('strike', {
    duration: { kind: 'instant' }, modifiers: [row('health', -3), row('health', 4, 'max'), { id: 't', kind: 'trait', traitId: 'scarred' }],
  });

  it('acts once at its power, keeps no copy, and moves bounds into the base for good', () => {
    const play = run([strike], statsOf(stat('health', 10, 20)), [0, { effectId: 'strike', power: 2 }]);
    expect(play.ledger).toEqual({});
    const health = heroStat(play.entityStats, 'health');
    expect(health).toMatchObject({ value: 4, max: 28, baseMax: 28 });
    expect(health.modifierDelta).toBeUndefined();
    expect(effectLog(play.results[0])).toEqual(['Strike: Health -6', 'Strike: Max Health +8']);
    const later = play.settle({ now: 1e6, expire: true });
    expect(heroStat(later.entityStats, 'health')).toMatchObject({ value: 4, max: 28 });
    expect(later.events).toEqual([]);
  });

  it('grants its trait rows for good', () => {
    const play = run([strike], statsOf(stat('health', 10, 20)), [0, { effectId: 'strike' }]);
    expect(play.results[0].instantTraits).toEqual([{ holderId: 'hero', traitId: 'scarred', sourceLabel: 'Effect Strike' }]);
  });

  it('comes from an application duration too, and never touches a held copy of the same Effect', () => {
    const blessed = effect('blessed', { modifiers: [row('strength', 2)] });
    const play = run([blessed], statsOf(stat('strength', 5)), [0, { effectId: 'blessed' }], [1, { effectId: 'blessed', duration: { kind: 'instant' }, power: 5 }]);
    expect(play.ledger.hero).toHaveLength(1);
    expect(play.ledger.hero[0]).toMatchObject({ endsAt: 2, values: { strength: 2 } });
    expect(play.ledger.hero[0]).not.toHaveProperty('power');
    expect(heroStat(play.entityStats, 'strength').value).toBe(10);
  });
});

describe('the strength rule', () => {
  const rows = [row('strength', 2), row('health', 5, 'max')];
  const start = () => statsOf(stat('strength', 5, 100), stat('health', 10, 10));
  const modes = [['Refresh', undefined], ['Extend', 'extend' as const]] as const;

  it.each(modes)('refuses a weaker application under %s: nothing changes and the log says it was too weak', (_label, stackMode) => {
    const curse = effect('curse', { modifiers: rows, ...(stackMode && { stackMode }) });
    const play = run([curse], start(), [0, { effectId: 'curse', power: 2 }], [1, { effectId: 'curse', power: 1 }]);
    const [first, second] = play.results;
    expect(second.ledger).toEqual(first.ledger);
    expect(second.entityStats).toEqual(first.entityStats);
    expect(second.events).toEqual([{ kind: 'tooWeak', effectName: 'Curse', holderId: 'hero' }]);
    expect(effectLog(second)).toEqual(['Curse was too weak to apply']);
  });

  it('keeps a Hidden Effect\'s refusal out of the player\'s log, and fills the name\'s placeholders in a shown one', () => {
    const [hidden, shown] = [effect('curse', { name: '{who} Curse', modifiers: rows, hidden: true }), effect('curse', { name: '{who} Curse', modifiers: rows })].map((curse) =>
      run([curse], start(), [0, { effectId: 'curse', power: 2 }], [1, { effectId: 'curse', power: 1 }]).results[1]);
    const resolve = (text: string) => text.replace('{who}', 'Witch');
    expect(effectLog(hidden, resolve)).toEqual([]);
    expect(effectLog(shown, resolve)).toEqual(['Witch Curse was too weak to apply']);
  });

  it.each(modes)('takes an equal application\'s time under %s without moving values', (label, stackMode) => {
    const curse = effect('curse', { modifiers: rows, ...(stackMode && { stackMode }) });
    const play = run([curse], start(), [0, { effectId: 'curse', power: 2 }], [1, { effectId: 'curse', power: 2 }]);
    expect(play.ledger.hero[0].endsAt).toBe(label === 'Refresh' ? 3 : 4);
    expect(heroStat(play.entityStats, 'strength').value).toBe(9);
    expect(play.results[1].events).toEqual([]);
  });

  it.each(modes)('upgrades the copy under %s: the new power and time, the value moved by the difference', (label, stackMode) => {
    const curse = effect('curse', { modifiers: rows, ...(stackMode && { stackMode }) });
    const play = run([curse], start(), [0, { effectId: 'curse' }], [1, { effectId: 'curse', power: 3 }]);
    expect(play.ledger.hero).toHaveLength(1);
    expect(play.ledger.hero[0]).toMatchObject({ power: 3, endsAt: label === 'Refresh' ? 3 : 4, values: { strength: 6 } });
    expect(heroStat(play.entityStats, 'strength').value).toBe(11);
    expect(heroStat(play.entityStats, 'health').max).toBe(25);
    expect(effectLog(play.results[1])).toEqual(['Curse: Strength +4', 'Curse: Health +10', 'Curse: Max Health +10']);
    const ended = play.settle({ now: 10, expire: true });
    expect(heroStat(ended.entityStats, 'strength').value).toBe(5);
    expect(heroStat(ended.entityStats, 'health').max).toBe(10);
  });

  it('records only what an upgrade actually moved, so the end reverses exactly that', () => {
    const curse = effect('curse', { modifiers: [row('strength', 2)] });
    // Strength 7 of 10: power 1 moves 2, the upgrade to 3 moves only 1 more.
    const play = run([curse], statsOf(stat('strength', 7)), [0, { effectId: 'curse' }], [1, { effectId: 'curse', power: 3 }]);
    expect(play.ledger.hero[0].values).toEqual({ strength: 3 });
    const ended = play.settle({ now: 10, expire: true });
    expect(heroStat(ended.entityStats, 'strength').value).toBe(7);
  });

  it('upgrades a Permanent copy\'s power and keeps it Permanent', () => {
    const oath = effect('oath', { duration: { kind: 'permanent' }, modifiers: [row('strength', 1)] });
    const play = run([oath], start(), [0, { effectId: 'oath' }], [1, { effectId: 'oath', power: 2, duration: { kind: 'time', hours: 1 } }]);
    expect(play.ledger.hero[0]).toMatchObject({ power: 2 });
    expect(play.ledger.hero[0]).not.toHaveProperty('endsAt');
    expect(heroStat(play.entityStats, 'strength').value).toBe(7);
  });

  it('leaves Stack alone: each application is its own copy at its own power', () => {
    const bleed = effect('bleed', { stackMode: 'stack', modifiers: [row('strength', 1)] });
    const play = run([bleed], start(), [0, { effectId: 'bleed', power: 3 }], [1, { effectId: 'bleed', power: 1 }]);
    expect(play.ledger.hero.map((copy) => copy.power ?? 1)).toEqual([3, 1]);
    expect(play.results[1].events.map((event) => event.kind)).not.toContain('tooWeak');
    expect(heroStat(play.entityStats, 'strength').value).toBe(9);
  });
});

describe('the per-source switch', () => {
  const venom = (over: Partial<Effect> = {}) => effect('venom', { perSource: true, modifiers: [row('strength', -1)], ...over });
  const start = () => statsOf(stat('strength', 50, 100));

  it('keeps one chain per source, and the same source refreshes its own', () => {
    const play = run([venom()], start(), [0, { effectId: 'venom', from: 'snakeA' }], [1, { effectId: 'venom', from: 'snakeB' }], [1.5, { effectId: 'venom', from: 'snakeA' }]);
    expect(play.ledger.hero.map((copy) => [copy.from, copy.endsAt])).toEqual([['snakeA', 3.5], ['snakeB', 3]]);
    expect(heroStat(play.entityStats, 'strength').value).toBe(48);
  });

  it('counts an application with no source as the world, one chain', () => {
    const play = run([venom()], start(), [0, { effectId: 'venom' }], [1, { effectId: 'venom' }], [1, { effectId: 'venom', from: 'snakeA' }]);
    expect(play.ledger.hero.map((copy) => copy.from)).toEqual([undefined, 'snakeA']);
    expect(play.ledger.hero[0]).not.toHaveProperty('from');
  });

  it('applies the strength rule within a chain only', () => {
    const play = run([venom()], start(), [0, { effectId: 'venom', from: 'snakeA', power: 3 }], [1, { effectId: 'venom', from: 'snakeB', power: 1 }], [1, { effectId: 'venom', from: 'snakeA', power: 1 }]);
    expect(play.ledger.hero.map((copy) => [copy.from, copy.power ?? 1, copy.endsAt])).toEqual([['snakeA', 3, 2], ['snakeB', 1, 3]]);
  });

  it('caps each chain on its own under Stack', () => {
    const play = run([venom({ stackMode: 'stack', maxCopies: 1 })], start(),
      [0, { effectId: 'venom', from: 'snakeA' }], [0, { effectId: 'venom', from: 'snakeB' }], [1, { effectId: 'venom', from: 'snakeA' }]);
    expect(play.ledger.hero.map((copy) => [copy.from, copy.startedAt])).toEqual([['snakeB', 0], ['snakeA', 1]]);
    expect(heroStat(play.entityStats, 'strength').value).toBe(48);
  });

  it('keeps one chain for every source when the switch is off', () => {
    const play = run([venom({ perSource: undefined })], start(), [0, { effectId: 'venom', from: 'snakeA' }], [1, { effectId: 'venom', from: 'snakeB' }]);
    expect(play.ledger.hero).toHaveLength(1);
    expect(play.ledger.hero[0]).toMatchObject({ from: 'snakeA', endsAt: 3 });
  });
});
