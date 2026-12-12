import { describe, expect, it } from 'vitest';
import { barVerdict, type BarRow, type OpenArm } from './world-question-bar';
import { EXTRA_GROUPS, FACT_GROUPS, type OpenGroup } from './world-question-open-cases';

const RUNS = 15;
const answers = (group: OpenGroup, arm: OpenArm, correct: number, n = RUNS): BarRow[] =>
  Array.from({ length: n }, (_, at) => ({ group, arm, correct: at < correct }));

/** A full batch with every shipped answer right and every control answer wrong, but for the groups in `shipped` and `control`. */
const batch = (shipped: Partial<Record<OpenGroup, number>> = {}, control: Partial<Record<OpenGroup, number>> = {}): BarRow[] =>
  [...FACT_GROUPS, ...EXTRA_GROUPS].flatMap((group) => [...answers(group, 'shipped', shipped[group] ?? RUNS), ...answers(group, 'control', control[group] ?? 0)]);
const groupOf = (rows: BarRow[], group: OpenGroup) => barVerdict(rows).groups.find((one) => one.group === group)!;

describe('the open-item bar', () => {
  it('passes at 189 of the 210 pooled answers and fails at 188', () => {
    const spread = { 'open-item': 12, placeholders: 12, conditions: 12, 'entry-matching': 12, modifiers: 12, effects: 12 };
    const at = barVerdict(batch({ ...spread, openings: 12 }));
    expect(at.pooled).toEqual({ correct: 189, n: 210 });
    expect(at).toMatchObject({ pooledPass: true, pass: true });
    const under = barVerdict(batch({ ...spread, openings: 12, 'world-details': 14 }));
    expect(under.pooled).toEqual({ correct: 188, n: 210 });
    expect(under).toMatchObject({ pooledPass: false, pass: false });
    expect(under.groups.every((group) => group.pass)).toBe(true);
  });

  it('passes a fact group at 12 of 15 and fails the bar on one group at 11, with the pool above 90%', () => {
    expect(groupOf(batch({ effects: 12 }), 'effects').pass).toBe(true);
    expect(barVerdict(batch({ effects: 12 })).pass).toBe(true);
    const under = barVerdict(batch({ effects: 11 }));
    expect(under.groups.filter((group) => !group.pass).map((group) => group.group)).toEqual(['effects']);
    expect(under).toMatchObject({ pooledPass: true, pass: false });
  });

  it.each(EXTRA_GROUPS)('passes %s at its control\'s score and fails one answer lower', (group) => {
    expect(barVerdict(batch({ [group]: 9 }, { [group]: 9 })).pass).toBe(true);
    const under = barVerdict(batch({ [group]: 8 }, { [group]: 9 }));
    expect(under.groups.filter((one) => !one.pass).map((one) => one.group)).toEqual([group]);
    expect(under.pass).toBe(false);
  });

  it('keeps the extra groups out of the pooled score, and a fact group\'s control out of its verdict', () => {
    expect(barVerdict(batch({ app: 0, 'other-item': 0 })).pooled).toEqual({ correct: 210, n: 210 });
    expect(groupOf(batch({ effects: 12 }, { effects: 15 }), 'effects').pass).toBe(true);
  });

  it('gives no pass to a batch that is too small, or that has no control', () => {
    const small = [...FACT_GROUPS, ...EXTRA_GROUPS].flatMap((group) => [...answers(group, 'shipped', 3, 3), ...answers(group, 'control', 0, 3)]);
    expect(barVerdict(small)).toMatchObject({ pooledPass: true, complete: false, pass: false });
    expect(barVerdict(batch().filter((row) => row.arm === 'shipped'))).toMatchObject({ complete: false, pass: false });
  });
});
