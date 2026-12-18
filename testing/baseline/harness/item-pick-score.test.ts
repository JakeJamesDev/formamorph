import { describe, expect, it } from 'vitest';
import { scoreArm, type PickRow } from './item-pick-score';

const row = (over: Partial<PickRow>): PickRow => ({
  arm: 'pick', id: 'a', run: 0, want: 'yes', through: true, readable: true, prompt: 0, completion: 0, ...over,
});

describe('an Item Pick arm score', () => {
  const rows: PickRow[] = [
    row({ arm: 'full', id: 'changed', want: 'yes', through: true, prompt: 2000, completion: 60 }),
    row({ arm: 'full', id: 'idle', want: 'no', through: false, prompt: 2000, completion: 10 }),
    row({ arm: 'full', id: 'missed', want: 'yes', through: true, prompt: 2000, completion: 40 }),
    row({ id: 'changed', want: 'yes', through: true, prompt: 600, completion: 20 }),
    row({ id: 'idle', want: 'no', through: false, prompt: 600, completion: 10 }),
    row({ id: 'missed', want: 'yes', through: false, prompt: 600, completion: 10 }),
  ];

  it('counts the full pass only on the turns the pick lets through', () => {
    // Today: (2060 + 2010 + 2040) / 3. Gated: (620 + 2060) + 610 + 610, over 3.
    expect(scoreArm('pick', rows).perTurn).toEqual({ today: 2036.6666666666667, gated: 1300 });
  });

  it('names a changed turn the full pass recorded and the pick skipped', () => {
    expect(scoreArm('pick', rows).lost).toEqual(['missed r1']);
  });

  it('never counts an idle turn as lost, even where the full pass recorded an op', () => {
    const falseOp = [
      row({ arm: 'full', id: 'idle-op', want: 'no', through: true }),
      row({ id: 'idle-op', want: 'no', through: false }),
    ];
    expect(scoreArm('pick', [...rows, ...falseOp]).lost).toEqual(['missed r1']);
  });

  it('counts an unreadable reply as let through, never as lost', () => {
    const unreadable = rows.map((r) => (r.arm === 'pick' && r.id === 'missed' ? { ...r, through: true, readable: false } : r));
    const score = scoreArm('pick', unreadable);
    expect(score.lost).toEqual([]);
    expect(score.unreadable).toBe(1);
    expect(score.changed).toEqual({ through: 2, of: 2 });
  });
});
