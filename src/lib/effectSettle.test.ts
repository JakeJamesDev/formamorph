import { describe, expect, it } from 'vitest';
import { seedStatBases } from '@/lib/traitRuntime';
import { effectLog, effectTraitHolds, effectViews, settleEffects, type EffectSettleState } from './effectSettle';
import type { Effect, EffectStatRow, EntityStatValues, PlayerStat } from '@/types';

const stat = (id: string, value: number, max = 10, min = 0): PlayerStat =>
  ({ id, name: id[0].toUpperCase() + id.slice(1), value, min, max } as PlayerStat);
let r = 0;
const row = (statId: string, amount: number, facet: EffectStatRow['facet'] = 'value'): EffectStatRow => ({ id: `r${r++}`, statId, facet, amount });
const effect = (id: string, over: Partial<Effect> = {}): Effect =>
  ({ id, name: id[0].toUpperCase() + id.slice(1), description: '', duration: { kind: 'time', hours: 2 }, statRows: [], traitRows: [], ...over });

const blessed = effect('blessed', { statRows: [row('strength', 2)] });
const vigor = effect('vigor', { statRows: [row('health', 5, 'max'), row('health', 1, 'regen')] });
const oath = effect('oath', { duration: { kind: 'permanent' }, statRows: [row('strength', 1)] });
const world = { effects: [blessed, vigor, oath] };
const noTraits = () => [];
const statsOf = (...stats: PlayerStat[]): EntityStatValues => ({ hero: seedStatBases(stats) });
const heroStat = (stats: EntityStatValues, id: string) => stats.hero.find((s) => s.id === id)!;

const settle = (state: Partial<EffectSettleState> & Pick<EffectSettleState, 'entityStats' | 'now'>) =>
  settleEffects({ ledger: undefined, ...state }, world, noTraits);
const apply = (entityStats: EntityStatValues, effectId: string, now = 0, ledger?: EffectSettleState['ledger']) =>
  settle({ entityStats, now, ledger, applications: [{ holderId: 'hero', effectId }] });

describe('settleEffects', () => {
  it('starts a copy, then ends it at the exact end time and reverses its value', () => {
    const started = apply(statsOf(stat('strength', 5)), 'blessed', 10);
    expect(heroStat(started.entityStats, 'strength').value).toBe(7);
    expect(started.ledger.hero).toEqual([{ copyId: 'hero:blessed:10', effectId: 'blessed', startedAt: 10, endsAt: 12, values: { strength: 2 } }]);
    expect(effectLog(started)).toEqual(['Blessed started', 'Blessed: Strength +2']);

    const early = settle({ entityStats: started.entityStats, ledger: started.ledger, now: 11.99, expire: true });
    expect(early.ended).toEqual([]);
    const due = settle({ entityStats: started.entityStats, ledger: started.ledger, now: 12, expire: true });
    expect(heroStat(due.entityStats, 'strength').value).toBe(5);
    expect(due.ledger).toEqual({});
    expect(due.ended).toEqual([{ holderId: 'hero', copyId: 'hero:blessed:10', effectId: 'blessed' }]);
    expect(effectLog(due)).toEqual(['Blessed ended', 'Blessed: Strength -2']);
  });

  it('never expires without the expire flag, so only the Turn Commit ends copies by time', () => {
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
    expect(health).toMatchObject({ max: 15, regen: 1, value: 15, effectDelta: { max: 5, regen: 1 } });
    expect(health.baseMax).toBe(10);
    const ended = settle({ entityStats: started.entityStats, ledger: started.ledger, now: 2, expire: true });
    const after = heroStat(ended.entityStats, 'health');
    expect(after).toMatchObject({ max: 10, regen: 0, value: 10 });
    expect(after.effectDelta).toBeUndefined();
    expect(effectLog(ended)).toEqual(['Vigor ended', 'Vigor: Health -5', 'Vigor: Max Health -5', 'Vigor: Health Regen -1']);
  });

  it('reports a row naming a stat its holder lacks, and applies the rest', () => {
    const mixed = effect('mixed', { statRows: [row('strength', 1), row('mana', 3)] });
    const result = settleEffects({ ledger: undefined, entityStats: statsOf(stat('strength', 5)), now: 0, applications: [{ holderId: 'hero', effectId: 'mixed' }] }, { effects: [mixed] }, noTraits);
    expect(result.diagnostics).toEqual(['Effect Mixed: holder hero has no stat mana']);
    expect(heroStat(result.entityStats, 'strength').value).toBe(6);
  });

  it('ends a named copy, as a commit landing does', () => {
    const started = apply(statsOf(stat('strength', 5)), 'blessed');
    const ended = settle({ entityStats: started.entityStats, ledger: started.ledger, now: 0, end: ['hero:blessed:0'] });
    expect(ended.ledger).toEqual({});
    expect(heroStat(ended.entityStats, 'strength').value).toBe(5);
  });

  it('holds trait rows while a copy holds', () => {
    const cursed = effect('cursed', { traitRows: [{ id: 't', traitId: 'curse' }] });
    expect(effectTraitHolds({ hero: [{ copyId: 'c', effectId: 'cursed', startedAt: 0, values: {} }] }, [cursed]))
      .toEqual([{ holderId: 'hero', traitId: 'curse', effectName: 'Cursed' }]);
  });

  it('lists the views soonest end first, Permanent last', () => {
    let play = apply(statsOf(stat('strength', 5), stat('health', 10)), 'oath');
    play = settle({ entityStats: play.entityStats, ledger: play.ledger, now: 0, applications: [{ holderId: 'hero', effectId: 'vigor', duration: { kind: 'time', hours: 5 } }, { holderId: 'hero', effectId: 'blessed' }] });
    const views = effectViews(play.ledger, world.effects, ['hero'], 1, (_h, id) => id[0].toUpperCase() + id.slice(1));
    expect(views.map((v) => [v.name, v.hoursLeft, v.summary])).toEqual([
      ['Blessed', 1, 'Strength +2'], ['Vigor', 4, 'Max Health +5, Health Regen +1'], ['Oath', null, 'Strength +1'],
    ]);
  });
});

describe('a Hidden Effect', () => {
  const curse = effect('curse', { hidden: true, statRows: [row('strength', -2), row('mana', 1)], traitRows: [{ id: 'ct', traitId: 'marked' }] });
  const mixed = { effects: [curse, blessed] };
  const run = (state: Partial<EffectSettleState> & Pick<EffectSettleState, 'entityStats' | 'now'>) =>
    settleEffects({ ledger: undefined, ...state }, mixed, noTraits);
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
    const views = effectViews(started().ledger, mixed.effects, ['hero'], 0, (_, id) => id);
    expect(views.map((view) => view.name)).toEqual(['Blessed']);
  });

  it('marks its trait hold, and a visible Effect on the same trait wins', () => {
    const open = effect('open', { traitRows: [{ id: 'ot', traitId: 'marked' }] });
    const copy = (effectId: string) => ({ copyId: effectId, effectId, startedAt: 0, values: {} });
    expect(effectTraitHolds({ hero: [copy('curse')] }, [curse, open])).toEqual([{ holderId: 'hero', traitId: 'marked', effectName: 'Curse', hidden: true }]);
    for (const order of [['curse', 'open'], ['open', 'curse']]) {
      expect(effectTraitHolds({ hero: order.map(copy) }, [curse, open])).toEqual([{ holderId: 'hero', traitId: 'marked', effectName: 'Open' }]);
    }
  });
});
