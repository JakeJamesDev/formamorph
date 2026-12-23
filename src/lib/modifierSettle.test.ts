import { describe, expect, it } from 'vitest';
import { seedStatBases } from '@/lib/traitRuntime';
import { effectLog, effectTraitHolds, settleModifiers, type ModifierSettleState } from './modifierSettle';
import { heldEffects } from '@/test/heldEffects';
import type { Effect, EntityStatValues, PlayerStat, StatModifierRow } from '@/types';

const stat = (id: string, value: number, max = 10, min = 0): PlayerStat =>
  ({ id, name: id[0].toUpperCase() + id.slice(1), value, min, max } as PlayerStat);
let r = 0;
const row = (statId: string, amount: number, facet: StatModifierRow['facet'] = 'value'): StatModifierRow => ({ id: `r${r++}`, kind: 'stat', statId, facet, amount });
const effect = (id: string, over: Partial<Effect> = {}): Effect =>
  ({ id, name: id[0].toUpperCase() + id.slice(1), description: '', duration: { kind: 'time', hours: 2 }, modifiers: [], ...over });

const blessed = effect('blessed', { modifiers: [row('strength', 2)] });
const vigor = effect('vigor', { modifiers: [row('health', 5, 'max'), row('health', 1, 'regen')] });
const oath = effect('oath', { duration: { kind: 'permanent' }, modifiers: [row('strength', 1)] });
const world = { effects: [blessed, vigor, oath] };
const noTraits = () => [];
const statsOf = (...stats: PlayerStat[]): EntityStatValues => ({ hero: seedStatBases(stats) });
const heroStat = (stats: EntityStatValues, id: string) => stats.hero.find((s) => s.id === id)!;

const settle = (state: Partial<ModifierSettleState> & Pick<ModifierSettleState, 'entityStats' | 'now'>) =>
  settleModifiers({ ledger: undefined, ...state }, world, noTraits);
const apply = (entityStats: EntityStatValues, effectId: string, now = 0, ledger?: ModifierSettleState['ledger']) =>
  settle({ entityStats, now, ledger, applications: [{ holderId: 'hero', effectId }] });

describe('settleModifiers', () => {
  it('starts a copy, then ends it at the exact end time and reverses its value', () => {
    const started = apply(statsOf(stat('strength', 5)), 'blessed', 10);
    expect(heroStat(started.entityStats, 'strength').value).toBe(7);
    expect(started.ledger.hero).toEqual([{ copyId: 'hero:blessed:10', origin: { kind: 'effect' as const, effectId: 'blessed' }, startedAt: 10, endsAt: 12, values: { strength: 2 } }]);
    expect(effectLog(started)).toEqual(['Blessed started', 'Blessed: Strength +2']);

    const early = settle({ entityStats: started.entityStats, ledger: started.ledger, now: 11.99, expire: true });
    expect(early.ended).toEqual([]);
    const due = settle({ entityStats: started.entityStats, ledger: started.ledger, now: 12, expire: true });
    expect(heroStat(due.entityStats, 'strength').value).toBe(5);
    expect(due.ledger).toEqual({});
    expect(due.ended).toEqual([{ holderId: 'hero', copyId: 'hero:blessed:10', effectId: 'blessed' }]);
    expect(effectLog(due)).toEqual(['Blessed ended', 'Blessed: Strength -2']);
  });

  it('never expires without the expire flag, so only the Turn Landing ends copies by time', () => {
    const started = apply(statsOf(stat('strength', 5)), 'blessed');
    expect(settle({ entityStats: started.entityStats, ledger: started.ledger, now: 99 }).ended).toEqual([]);
  });

  it('keeps a Permanent copy past any time', () => {
    const started = apply(statsOf(stat('strength', 5)), 'oath');
    expect(started.ledger.hero[0].endsAt).toBeUndefined();
    const later = settle({ entityStats: started.entityStats, ledger: started.ledger, now: 1e6, expire: true });
    expect(later.ended).toEqual([]);
    expect(heroStat(later.entityStats, 'strength').value).toBe(6);
  });

  it('refreshes the end time on a second application without applying again', () => {
    const first = apply(statsOf(stat('strength', 5)), 'blessed', 0);
    const second = apply(first.entityStats, 'blessed', 1.5, first.ledger);
    expect(heroStat(second.entityStats, 'strength').value).toBe(7);
    expect(second.ledger.hero).toHaveLength(1);
    expect(second.ledger.hero[0].endsAt).toBe(3.5);
    expect(settle({ entityStats: second.entityStats, ledger: second.ledger, now: 2, expire: true }).ended).toEqual([]);
  });

  it('keeps Permanent on refresh', () => {
    const first = apply(statsOf(stat('strength', 5)), 'oath');
    const second = settle({ entityStats: first.entityStats, ledger: first.ledger, now: 3, applications: [{ holderId: 'hero', effectId: 'oath', duration: { kind: 'time', hours: 1 } }] });
    expect(second.ledger.hero[0].endsAt).toBeUndefined();
  });

  it('turns a timed copy Permanent when a Permanent application refreshes it', () => {
    const first = apply(statsOf(stat('strength', 5)), 'blessed', 0);
    const second = settle({ entityStats: first.entityStats, ledger: first.ledger, now: 1, applications: [{ holderId: 'hero', effectId: 'blessed', duration: { kind: 'permanent' } }] });
    expect(second.ledger.hero[0]).not.toHaveProperty('endsAt');
    expect(settle({ entityStats: second.entityStats, ledger: second.ledger, now: 1e6, expire: true }).ended).toEqual([]);
  });

  it('takes an applier duration override', () => {
    const started = settle({ entityStats: statsOf(stat('strength', 5)), now: 4, applications: [{ holderId: 'hero', effectId: 'blessed', duration: { kind: 'time', hours: 0.25 } }] });
    expect(started.ledger.hero[0].endsAt).toBe(4.25);
  });

  it('reverses only what it moved when the stat changed in between', () => {
    // Strength 9 of 10: the +2 moves only 1.
    const started = apply(statsOf(stat('strength', 9)), 'blessed');
    expect(started.ledger.hero[0].values).toEqual({ strength: 1 });
    const spent = { hero: started.entityStats.hero.map((s) => (s.id === 'strength' ? { ...s, value: 4 } : s)) };
    const ended = settle({ entityStats: spent, ledger: started.ledger, now: 2, expire: true });
    expect(heroStat(ended.entityStats, 'strength').value).toBe(3);
  });

  it('derives max and regen from the copies in force and never writes them into the stat', () => {
    const started = apply(statsOf(stat('health', 10)), 'vigor');
    const health = heroStat(started.entityStats, 'health');
    expect(health).toMatchObject({ max: 15, regen: 1, value: 15, modifierDelta: { max: 5, regen: 1 } });
    expect(health.baseMax).toBe(10);
    const ended = settle({ entityStats: started.entityStats, ledger: started.ledger, now: 2, expire: true });
    const after = heroStat(ended.entityStats, 'health');
    expect(after).toMatchObject({ max: 10, regen: 0, value: 10 });
    expect(after.modifierDelta).toBeUndefined();
    expect(effectLog(ended)).toEqual(['Vigor ended', 'Vigor: Health -5', 'Vigor: Max Health -5', 'Vigor: Health Regen -1']);
  });

  it('reports a row naming a stat its holder lacks, and applies the rest', () => {
    const mixed = effect('mixed', { modifiers: [row('strength', 1), row('mana', 3)] });
    const result = settleModifiers({ ledger: undefined, entityStats: statsOf(stat('strength', 5)), now: 0, applications: [{ holderId: 'hero', effectId: 'mixed' }] }, { effects: [mixed] }, noTraits);
    expect(result.diagnostics).toEqual(['Effect Mixed: holder hero has no stat mana']);
    expect(heroStat(result.entityStats, 'strength').value).toBe(6);
  });

  it('ends a named copy at its end time, as a commit landing does', () => {
    const started = apply(statsOf(stat('strength', 5)), 'blessed');
    const ended = settle({ entityStats: started.entityStats, ledger: started.ledger, now: 2, end: ['hero:blessed:0'] });
    expect(ended.ledger).toEqual({});
    expect(heroStat(ended.entityStats, 'strength').value).toBe(5);
  });

  it.each([['refresh', 4], ['extend', 4]] as const)(
    'keeps a named copy that a %s application at the turn\'s end moved, as one copy ending at %s',
    (mode, endsAt) => {
      const once = effect('once', { modifiers: [row('strength', 2)], ...(mode === 'extend' && { stackMode: 'extend' as const }) });
      const one = { effects: [once] };
      const started = settleModifiers({ ledger: undefined, entityStats: statsOf(stat('strength', 5)), now: 0, applications: [{ holderId: 'hero', effectId: 'once' }] }, one, noTraits);
      // The turn ends at 2, where the copy is due; the application there ends it, then starts a fresh copy.
      const again = settleModifiers({ ledger: started.ledger, entityStats: started.entityStats, now: 2, applications: [{ holderId: 'hero', effectId: 'once' }] }, one, noTraits);
      const landed = settleModifiers({ ledger: again.ledger, entityStats: again.entityStats, now: 2, end: ['hero:once:0'] }, one, noTraits);
      expect(landed.ledger.hero.map((copy) => copy.endsAt)).toEqual([endsAt]);
      expect(heroStat(landed.entityStats, 'strength').value).toBe(7);
      expect(effectLog(again)).toEqual(['Once ended', 'Once: Strength -2', 'Once started', 'Once: Strength +2']);
      expect(landed.ended).toEqual([]);
    },
  );

  it('keeps a named copy a Refresh moved before its end time', () => {
    const first = apply(statsOf(stat('strength', 5)), 'blessed', 0);
    const refreshed = apply(first.entityStats, 'blessed', 1, first.ledger);
    const landed = settle({ entityStats: refreshed.entityStats, ledger: refreshed.ledger, now: 2, end: ['hero:blessed:0'] });
    expect(landed.ended).toEqual([]);
    expect(landed.ledger.hero[0].endsAt).toBe(3);
  });

  it('ends a Stack Effect\'s due copies before a new copy starts, so they leave the cap', () => {
    const bleed = effect('bleed', { stackMode: 'stack', maxCopies: 2, modifiers: [row('strength', -1)] });
    const one = { effects: [bleed] };
    const at = (now: number, hours: number, ledger?: ModifierSettleState['ledger'], entityStats = statsOf(stat('strength', 5))) =>
      settleModifiers({ ledger, entityStats, now, applications: [{ holderId: 'hero', effectId: 'bleed', duration: { kind: 'time', hours } }] }, one, noTraits);
    const a = at(0, 4);
    const b = at(1, 1, a.ledger, a.entityStats);
    // At 2 the newer copy is due: it ends as expiry, so the cap keeps the older one.
    const c = at(2, 2, b.ledger, b.entityStats);
    expect(c.ledger.hero.map((copy) => copy.startedAt)).toEqual([0, 2]);
    expect(heroStat(c.entityStats, 'strength').value).toBe(3);
  });

  it('holds trait rows while a copy holds', () => {
    const cursed = effect('cursed', { modifiers: [{ id: 't', kind: 'trait', traitId: 'curse' }] });
    expect(effectTraitHolds({ hero: [{ copyId: 'c', origin: { kind: 'effect' as const, effectId: 'cursed' }, startedAt: 0, values: {} }] }, { effects: [cursed] }))
      .toEqual([{ holderId: 'hero', traitId: 'curse', sourceLabel: 'Effect Cursed' }]);
  });

  it('lists the views soonest end first, Permanent last', () => {
    let play = apply(statsOf(stat('strength', 5), stat('health', 10)), 'oath');
    play = settle({ entityStats: play.entityStats, ledger: play.ledger, now: 0, applications: [{ holderId: 'hero', effectId: 'vigor', duration: { kind: 'time', hours: 5 } }, { holderId: 'hero', effectId: 'blessed' }] });
    const views = heldEffects(play.ledger, world.effects, ['hero'], 1);
    expect(views.map((v) => [v.name, v.hoursLeft, v.changes])).toEqual([
      ['Blessed', 1, ['strength 2']], ['Vigor', 4, ['max health 5', 'regen health 1']], ['Oath', null, ['strength 1']],
    ]);
  });
});

describe('stack modes', () => {
  const rows = [row('strength', 2), row('health', 5, 'max')];
  const timed = { kind: 'time', hours: 1 } as const;
  const forever = { kind: 'permanent' } as const;
  const modal = (stackMode?: Effect['stackMode'], maxCopies?: number) => effect('bleed', { modifiers: rows, ...(stackMode && { stackMode }), ...(maxCopies && { maxCopies }) });
  const start = () => statsOf(stat('strength', 5, 100), stat('health', 10));
  type Play = Pick<ReturnType<typeof settleModifiers>, 'entityStats' | 'ledger'>;
  /** Applies `bleed` at each time in turn, each with its own duration override. */
  const play = (bleed: Effect, ...uses: [now: number, duration?: Effect['duration']][]) => {
    let state: Play = { entityStats: start(), ledger: {} };
    const logs: string[][] = [];
    for (const [now, duration] of uses) {
      const result = settleModifiers({ ...state, now, applications: [{ holderId: 'hero', effectId: 'bleed', ...(duration && { duration }) }] }, { effects: [bleed] }, noTraits);
      state = result;
      logs.push(effectLog(result));
    }
    const expire = (now: number) => settleModifiers({ ...state, now, expire: true }, { effects: [bleed] }, noTraits);
    return { ...state, logs, expire };
  };
  const ends = (state: Play) => (state.ledger.hero ?? []).map((copy) => copy.endsAt);
  const values = (state: Play) => [heroStat(state.entityStats, 'strength').value, heroStat(state.entityStats, 'health').max];

  it('adds the new duration to the time left under Extend, without moving values again', () => {
    const extended = play(modal('extend'), [0], [1.5]);
    expect(ends(extended)).toEqual([4]);
    expect(values(extended)).toEqual([7, 15]);
    expect(extended.logs[1]).toEqual([]);
    expect(extended.expire(3.9).ended).toEqual([]);
    expect(values(extended.expire(4))).toEqual([5, 10]);
  });

  it.each([['Refresh', undefined], ['Extend', 'extend' as const]])('keeps Permanent under %s, and a Permanent application makes a timed copy Permanent', (_label, mode) => {
    expect(ends(play(modal(mode), [0, forever], [1, timed]))).toEqual([undefined]);
    expect(ends(play(modal(mode), [0, timed], [0.5, forever]))).toEqual([undefined]);
  });

  it('starts a copy with its own timer and values each time under Stack, and logs it', () => {
    const stacked = play(modal('stack'), [0], [1]);
    expect(ends(stacked)).toEqual([2, 3]);
    expect(values(stacked)).toEqual([9, 20]);
    expect(stacked.logs[1]).toEqual(['Bleed started', 'Bleed: Strength +2', 'Bleed: Health +5', 'Bleed: Max Health +5']);
    expect(new Set(stacked.ledger.hero.map((c) => c.copyId)).size).toBe(2);
  });

  it('reverses only the expiring Stack copy\'s own values', () => {
    // Strength 5 of 8: the first copy moves 2, the second only 1.
    let state: Play = { entityStats: statsOf(stat('strength', 5, 8), stat('health', 10)), ledger: {} };
    const bleed = modal('stack');
    for (const now of [0, 1]) state = settleModifiers({ ...state, now, applications: [{ holderId: 'hero', effectId: 'bleed' }] }, { effects: [bleed] }, noTraits);
    expect(state.ledger.hero.map((c) => c.values.strength)).toEqual([2, 1]);
    const first = settleModifiers({ ...state, now: 2, expire: true }, { effects: [bleed] }, noTraits);
    expect(ends(first)).toEqual([3]);
    expect(values(first)).toEqual([6, 15]);
    expect(values(settleModifiers({ ...first, now: 3, expire: true }, { effects: [bleed] }, noTraits))).toEqual([5, 10]);
  });

  it('keeps Permanent and timed copies apart under Stack', () => {
    const stacked = play(modal('stack'), [0, forever], [0, timed]);
    expect(ends(stacked)).toEqual([undefined, 1]);
    expect(ends(stacked.expire(99))).toEqual([undefined]);
  });

  it('ends the oldest copy fully before a new one starts at the cap, Permanent or not', () => {
    const capped = play(modal('stack', 2), [0, forever], [0, timed], [0.5, timed]);
    expect(ends(capped)).toEqual([1, 1.5]);
    expect(values(capped)).toEqual([9, 20]);
    expect(capped.logs[2]).toEqual([
      'Bleed ended', 'Bleed: Strength -2', 'Bleed: Health -5', 'Bleed: Max Health -5',
      'Bleed started', 'Bleed: Strength +2', 'Bleed: Health +5', 'Bleed: Max Health +5',
    ]);
  });

  it('gives a replacement a copy id no replaced copy had', () => {
    const before = play(modal('stack', 1), [0]);
    const after = play(modal('stack', 1), [0], [0]);
    expect(after.ledger.hero).toHaveLength(1);
    expect(after.ledger.hero[0].copyId).not.toBe(before.ledger.hero[0].copyId);
  });

  it('ends as many of the oldest copies as a lowered cap needs on the next application', () => {
    const three = play(modal('stack'), [0], [0.25], [0.5]);
    const lowered = settleModifiers({ ledger: three.ledger, entityStats: three.entityStats, now: 1,applications: [{ holderId: 'hero', effectId: 'bleed' }] }, { effects: [modal('stack', 2)] }, noTraits);
    expect(ends(lowered)).toEqual([2.5, 3]);
    expect(values(lowered)).toEqual([9, 20]);
  });

  it('caps each holder on its own', () => {
    const bleed = modal('stack', 1);
    const entityStats = { ...start(), bram: start().hero };
    const result = settleModifiers({ ledger: undefined, entityStats, now: 0, applications: [{ holderId: 'hero', effectId: 'bleed' }, { holderId: 'bram', effectId: 'bleed' }] }, { effects: [bleed] }, noTraits);
    expect(result.ledger.hero).toHaveLength(1);
    expect(result.ledger.bram).toHaveLength(1);
  });

  it('lists stacked copies as one row: the count, the totaled rows and the soonest end', () => {
    const stacked = play(modal('stack'), [0, forever], [0, timed], [0.5, timed]);
    const views = heldEffects(stacked.ledger, [modal('stack')], ['hero'], 0.25);
    expect(views.map(({ name, copies, changes, hoursLeft }) => [name, copies, changes, hoursLeft])).toEqual([['Bleed', 3, ['strength 6', 'max health 15'], 0.75]]);
  });

  it('lists each shown face as its own row, with the trait rows once', () => {
    const bleed = { ...modal('stack'), modifiers: [...rows, { id: 't', kind: 'trait' as const, traitId: 'limping' }] };
    const copy = (copyId: string, over: object = {}) => ({ copyId, origin: { kind: 'effect' as const, effectId: 'bleed' }, startedAt: 0, values: {}, ...over });
    const ledger = { hero: [copy('a'), copy('b'), copy('c', { hidden: true }), copy('d', { hidden: true })] };
    const views = heldEffects(ledger, [bleed], ['hero'], 0);
    expect(views.map((v) => [v.name, v.copies, v.changes])).toEqual([
      ['Bleed', 2, ['strength 4', 'max health 10', 'Trait limping']], ['An item', 2, ['strength 4', 'max health 10', 'Trait limping']],
    ]);
  });

  it('reads Permanent only when every copy of a row is Permanent, and lists a row per holder', () => {
    const bleed = modal('stack');
    const permanent = play(bleed, [0, forever], [0, forever]);
    const ledger = { ...permanent.ledger, bram: permanent.ledger.hero.slice(0, 1) };
    expect(heldEffects(ledger, [bleed], ['hero', 'bram'], 1).map((v) => [v.name, v.copies, v.hoursLeft])).toEqual([['Bleed', 2, null], ['Bleed', 1, null]]);
  });
});

describe('a Hidden stat', () => {
  const hiddenStats = () => statsOf(stat('strength', 5), { ...stat('health', 5), hidden: true });
  const tonic = effect('tonic', { modifiers: [row('strength', 1), row('health', 2), row('health', 5, 'max')] });
  const run = (state: Partial<ModifierSettleState> & Pick<ModifierSettleState, 'entityStats' | 'now'>, duration = tonic.duration) =>
    settleModifiers({ ledger: undefined, ...state }, { effects: [{ ...tonic, duration }] }, noTraits);
  const applications = [{ holderId: 'hero', effectId: 'tonic' }];

  it('moves under a timed Effect and stays out of the player log, at its start and its end', () => {
    const first = run({ entityStats: hiddenStats(), now: 0, applications });
    expect(heroStat(first.entityStats, 'health')).toMatchObject({ value: 7, max: 15 });
    expect(effectLog(first)).toEqual(['Tonic started', 'Tonic: Strength +1']);
    const due = run({ entityStats: first.entityStats, ledger: first.ledger, now: 2, expire: true });
    expect(heroStat(due.entityStats, 'health')).toMatchObject({ value: 5, max: 10 });
    expect(effectLog(due)).toEqual(['Tonic ended', 'Tonic: Strength -1']);
  });

  it('stays out of the player log under an instant Effect', () => {
    const landed = run({ entityStats: hiddenStats(), now: 0, applications }, { kind: 'instant' });
    expect(heroStat(landed.entityStats, 'health')).toMatchObject({ value: 7, max: 15 });
    expect(effectLog(landed)).toEqual(['Tonic: Strength +1']);
  });
});

describe('a Hidden Effect', () => {
  const curse = effect('curse', { hidden: true, modifiers: [row('strength', -2), row('mana', 1), { id: 'ct', kind: 'trait', traitId: 'marked' }] });
  const mixed = { effects: [curse, blessed] };
  const run = (state: Partial<ModifierSettleState> & Pick<ModifierSettleState, 'entityStats' | 'now'>) =>
    settleModifiers({ ledger: undefined, ...state }, mixed, noTraits);
  const started = () => run({ entityStats: statsOf(stat('strength', 5)), now: 0, applications: [{ holderId: 'hero', effectId: 'curse' }, { holderId: 'hero', effectId: 'blessed' }] });

  it('still moves its stat and ends on time', () => {
    const first = started();
    expect(heroStat(first.entityStats, 'strength').value).toBe(5);
    expect(first.ledger.hero).toHaveLength(2);
    const due = run({ entityStats: first.entityStats, ledger: first.ledger, now: 2, expire: true });
    expect(due.ledger).toEqual({});
    expect(heroStat(due.entityStats, 'strength').value).toBe(5);
  });

  it('adds no line to the player log at its start or end', () => {
    const first = started();
    expect(effectLog(first)).toEqual(['Blessed started', 'Blessed: Strength +2']);
    const due = run({ entityStats: first.entityStats, ledger: first.ledger, now: 2, expire: true });
    expect(effectLog(due)).toEqual(['Blessed ended', 'Blessed: Strength -2']);
  });

  it('keeps its diagnostic out of the player log and in the full list', () => {
    const first = started();
    expect(first.diagnostics).toEqual(['Effect Curse: holder hero has no stat mana']);
    expect(first.playerDiagnostics).toEqual([]);
  });

  it('is in no Effects list', () => {
    const views = heldEffects(started().ledger, mixed.effects, ['hero'], 0);
    expect(views.map((view) => view.name)).toEqual(['Blessed']);
  });

  it('marks its trait hold, and a visible Effect on the same trait wins', () => {
    const open = effect('open', { modifiers: [{ id: 'ot', kind: 'trait', traitId: 'marked' }] });
    const copy = (effectId: string) => ({ copyId: effectId, origin: { kind: 'effect' as const, effectId }, startedAt: 0, values: {} });
    expect(effectTraitHolds({ hero: [copy('curse')] }, { effects: [curse, open] })).toEqual([{ holderId: 'hero', traitId: 'marked', sourceLabel: 'Effect Curse', hidden: true }]);
    for (const order of [['curse', 'open'], ['open', 'curse']]) {
      expect(effectTraitHolds({ hero: order.map(copy) }, { effects: [curse, open] })).toEqual([{ holderId: 'hero', traitId: 'marked', sourceLabel: 'Effect Open' }]);
    }
  });
});
