import { describe, expect, it } from 'vitest';
import type { FoundSkillUse } from '@/lib/skillPass';
import { gradePass, gradeStats, tallyPicks } from './skill-pass-score';

const use = (id: string, ...targets: string[]) => ({ user: { kind: 'you' }, skill: { id }, targets, outcome: { kind: 'rolled', hit: true } }) as unknown as FoundSkillUse;

describe('gradePass', () => {
  it('splits found, missed and extra uses, and checks targets only where the case names them', () => {
    expect(gradePass([use('mend', 'The Toll Man'), use('dart', 'Bram'), use('tide', 'raft')], [['mend', ['toll man']], ['dart', ['Odette']], ['hymn', []], ['tide', []]])).toEqual({
      found: ['mend', 'dart', 'tide'], missed: ['hymn'], extra: [], wrongTargets: ['dart'],
    });
    expect(gradePass([use('mend')], []).extra).toEqual(['mend']);
  });
});

describe('gradeStats', () => {
  it('counts a Skill\'s own stat as doubled, and a stat moved the wrong way as lost', () => {
    expect(gradeStats({ 'bram/health': 5, 'pc/health': 2, 'pc/focus': 0, 'pc/guard': -1 }, ['bram/health', 'pc/focus'], { 'pc/health': -1 })).toEqual({
      doubled: ['bram/health'], kept: [], lost: ['pc/health'], invented: ['pc/guard'],
    });
  });

  it('lets a stat move when the Skill and something else both changed it', () => {
    expect(gradeStats({ 'pc/health': -4 }, ['pc/health'], { 'pc/health': -1 })).toEqual({ doubled: [], kept: ['pc/health'], lost: [], invented: [] });
  });
});

it('tallies one arm\'s own picks by outcome', () => {
  const offered = { hits: 2, misses: 1, refusals: 1 };
  expect(tallyPicks([
    { arm: 'a', uses: 2, hits: 1, misses: 1, refusals: 0, offered }, { arm: 'a', uses: 0, hits: 0, misses: 0, refusals: 0, offered }, { arm: 'b', uses: 1, hits: 1, misses: 0, refusals: 0, offered },
  ], 'a')).toEqual({ turns: 2, usedTurns: 1, used: { hits: 1, misses: 1, refusals: 0 }, offered: { hits: 4, misses: 2, refusals: 2 } });
});
