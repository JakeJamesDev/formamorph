import { describe, expect, it } from 'vitest';
import type { StatResponse } from '@/lib/statRequest';
import { stat } from '@/test/scriptLandingFixture';
import { statMoves, withoutRepeats, type StatMove } from './skillRepeats';

const move = (ownerId: string | null, value: number, max = 0, id = 'health'): StatMove => ({ ownerId, id, value, max });
const ask = (ownerId: string | null, value: number, max = 0, id = 'health') => ({ ownerId, id, name: id, value, max });
const asked = (...updates: ReturnType<typeof ask>[]): StatResponse => ({ requestId: 'r', updates, diagnostics: [] });
const landed = (response: StatResponse, ...made: StatMove[]) => withoutRepeats(response, made).updates;

describe('withoutRepeats', () => {
  it.each<[string, string | null]>([['the player\'s', null], ['a character\'s', 'bram']])('drops a change that moves %s stat the same way again', (_who, owner) => {
    expect(landed(asked(ask(owner, -12)), move(owner, -20))).toEqual([]);
    expect(landed(asked(ask(owner, 6)), move(owner, 15))).toEqual([]);
  });

  it('lands the other direction, another stat, another holder and a stat nothing moved', () => {
    const response = asked(ask('bram', 4), ask('bram', -5, 0, 'focus'), ask('odette', -12), ask(null, -12));
    expect(withoutRepeats(response, [move('bram', -20)])).toBe(response);
    expect(withoutRepeats(response, [])).toBe(response);
  });

  it('compares the value and the max apart', () => {
    expect(landed(asked(ask('bram', -3, -3)), move('bram', -20))).toEqual([ask('bram', 0, -3)]);
    expect(landed(asked(ask('bram', -3, -3)), move('bram', 0, -10))).toEqual([ask('bram', -3, 0)]);
  });

  it('compares the net of every move, so a cost a heal pays back drops nothing', () => {
    const response = asked(ask('bram', -3));
    expect(withoutRepeats(response, [move('bram', -5), move('bram', 5)])).toBe(response);
    expect(landed(response, move('bram', 5), move('bram', -8))).toEqual([]);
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
