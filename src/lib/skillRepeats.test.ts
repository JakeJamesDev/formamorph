import { describe, expect, it } from 'vitest';
import type { StatResponse } from '@/lib/statRequest';
import { stat } from '@/test/scriptLandingFixture';
import { statMoves, withoutRepeats, type BlockedChange, type StatMove } from './skillRepeats';

const move = (ownerId: string | null, value: number, max = 0, id = 'health'): StatMove => ({ ownerId, id, value, max });
const ask = (ownerId: string | null, value: number, max = 0, id = 'health') => ({ ownerId, id, name: id, value, max });
const asked = (...updates: ReturnType<typeof ask>[]): StatResponse => ({ requestId: 'r', updates, diagnostics: [] });
const over = (response: StatResponse, moves: StatMove[], blocked: BlockedChange[] = []) => withoutRepeats(response, { moves, blocked });
const landed = (response: StatResponse, ...made: StatMove[]) => over(response, made).updates;
const block = (ownerId: string | null, direction: BlockedChange['direction'], facet: BlockedChange['facet'] = 'value', id = 'health'): BlockedChange =>
  ({ ownerId, id, facet, direction });

describe('withoutRepeats', () => {
  it.each<[string, string | null]>([['the player\'s', null], ['a character\'s', 'bram']])('drops a change that moves %s stat the same way again', (_who, owner) => {
    expect(landed(asked(ask(owner, -12)), move(owner, -20))).toEqual([]);
    expect(landed(asked(ask(owner, 6)), move(owner, 15))).toEqual([]);
  });

  it('lands the other direction, another stat, another holder and a stat nothing moved', () => {
    const response = asked(ask('bram', 4), ask('bram', -5, 0, 'focus'), ask('odette', -12), ask(null, -12));
    expect(over(response, [move('bram', -20)])).toBe(response);
    expect(over(response, [])).toBe(response);
  });

  it('compares the value and the max apart', () => {
    expect(landed(asked(ask('bram', -3, -3)), move('bram', -20))).toEqual([ask('bram', 0, -3)]);
    expect(landed(asked(ask('bram', -3, -3)), move('bram', 0, -10))).toEqual([ask('bram', -3, 0)]);
  });

  it('compares the net of every move, so a cost a heal pays back drops nothing', () => {
    const response = asked(ask('bram', -3));
    expect(over(response, [move('bram', -5), move('bram', 5)])).toBe(response);
    expect(landed(response, move('bram', 5), move('bram', -8))).toEqual([]);
  });

  it.each<[string, string | null]>([['the player\'s', null], ['a character\'s', 'bram']])('drops a change to %s stat in the direction of a result that came out at 0', (_who, owner) => {
    expect(over(asked(ask(owner, -12)), [], [block(owner, 'lower')]).updates).toEqual([]);
    expect(over(asked(ask(owner, 6)), [], [block(owner, 'raise')]).updates).toEqual([]);
  });

  it('lands the other direction, another stat and another holder beside a result that came out at 0', () => {
    const response = asked(ask('bram', 4), ask('bram', -5, 0, 'focus'), ask('odette', -12), ask(null, -12));
    expect(over(response, [], [block('bram', 'lower')])).toBe(response);
  });

  it('keeps a value result of 0 and a max result of 0 apart', () => {
    const response = asked(ask('bram', -3, -3));
    expect(over(response, [], [block('bram', 'lower')]).updates).toEqual([ask('bram', 0, -3)]);
    expect(over(response, [], [block('bram', 'lower', 'max')]).updates).toEqual([ask('bram', -3, 0)]);
  });

  it('drops both directions when a stat moved one way and a result of 0 went the other', () => {
    const healed = [move('bram', 5)];
    const blocked = [block('bram', 'lower')];
    expect(over(asked(ask('bram', 3)), healed, blocked).updates).toEqual([]);
    expect(over(asked(ask('bram', -3)), healed, blocked).updates).toEqual([]);
  });
});

describe('statMoves', () => {
  const health = (value: number, max = 100) => stat({ id: 'health', name: 'Health', value, max });

  it('gives each holder\'s moved value and max, and nothing for a stat that stayed', () => {
    const before = { stats: [health(50)], entityStats: { bram: [health(50)], odette: [health(0)] } };
    const after = { stats: [health(40)], entityStats: { bram: [health(50, 80)], odette: [health(0)] } };
    expect(statMoves(before, after)).toEqual([move(null, -10), move('bram', 0, -20)]);
  });
});
