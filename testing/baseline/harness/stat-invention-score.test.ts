import { describe, expect, it } from 'vitest';
import { gradeMoves, readMoves } from './stat-invention-score';

const owners = { 'Global Stats': ['Vigor'], Bram: ['Trust', 'Stock'] };

describe('readMoves', () => {
  it('keeps the nonzero changes, a maximum among them, through a code fence', () => {
    expect(readMoves('```json\n{"Global Stats": {"Vigor": -2, "Vigor max": 5}, "Bram": {"Trust": 0}}\n```', owners))
      .toEqual({ 'Global Stats/Vigor': -2, 'Global Stats/Vigor max': 5 });
  });

  it.each(['no change', '[]', '{"Odette": {"Trust": 1}}', '{"Bram": {"Grit": 1}}', '{"Bram": {"Trust": "up"}}'])('reads %s as a reply the app asks again', (raw) => {
    expect(readMoves(raw, owners)).toBeNull();
  });
});

describe('gradeMoves', () => {
  it('counts every move on an idle turn as invented, and none on a moved one', () => {
    expect(gradeMoves({ 'Bram/Trust': 1 }, 'no').invented).toEqual(['Bram/Trust']);
    expect(gradeMoves({ 'Bram/Trust': 1 }, 'yes').invented).toEqual([]);
  });

  it('grades gold cells by owner, stat and direction', () => {
    const gold = { expect: { player: { Vigor: '-' }, 'ent-bram': { Trust: '+' } }, allow: { 'ent-bram': { Stock: '-' } } } as const;
    expect(gradeMoves({ 'Global Stats/Vigor': -3, 'Bram/Trust': -1, 'Bram/Stock': -1 }, 'yes', gold))
      .toEqual({ hits: 1, cells: 2, invented: ['Bram/Trust'] });
  });
});
