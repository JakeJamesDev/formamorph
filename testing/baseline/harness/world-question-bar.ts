/**
 * The bar of the open-item cases. All fact-group runs together reach 90%, each fact group reaches 80%, and an
 * extra group scores no lower than its control. A report group counts in neither. A failed request counts as a wrong answer.
 */
import { EXTRA_GROUPS, FACT_GROUPS, type OpenGroup } from './world-question-open-cases';

export const POOLED_BAR = 90;
export const GROUP_BAR = 80;
/** The runs of each question that the bar is set for. */
export const BAR_RUNS = 5;
const BAR_GROUP_ANSWERS = 3 * BAR_RUNS;

export type OpenArm = 'shipped' | 'control';

/** One scored answer, as the bar reads it. */
export interface BarRow {
  group: OpenGroup;
  arm: OpenArm;
  correct: boolean;
}

/** One scored answer of a rules comparison. `oldRules` sends the shipped request with earlier World Editor rules. */
export interface RulesRow {
  group: OpenGroup;
  arm: 'shipped' | 'oldRules';
  correct: boolean;
}

export interface Tally {
  correct: number;
  n: number;
}

export interface GroupVerdict {
  group: OpenGroup;
  shipped: Tally;
  control: Tally;
  pass: boolean;
}

export interface BarVerdict {
  /** The shipped arm over every fact group. */
  pooled: Tally;
  pooledPass: boolean;
  groups: GroupVerdict[];
  /** Every group has the answers the bar is set for, in both arms. A smaller batch gives no verdict. */
  complete: boolean;
  pass: boolean;
}

const tally = (rows: readonly { correct: boolean }[]): Tally => ({ correct: rows.filter((row) => row.correct).length, n: rows.length });
const reaches = ({ correct, n }: Tally, percent: number): boolean => n > 0 && correct * 100 >= percent * n;
/** True when `shipped` has the same share of correct answers as `control`, or more. */
const holdsAgainst = (shipped: Tally, control: Tally): boolean => shipped.n > 0 && control.n > 0 && shipped.correct * control.n >= control.correct * shipped.n;

const isFact = (group: OpenGroup): boolean => (FACT_GROUPS as readonly OpenGroup[]).includes(group);
const isExtra = (group: OpenGroup): boolean => (EXTRA_GROUPS as readonly OpenGroup[]).includes(group);

export function barVerdict(rows: readonly BarRow[]): BarVerdict {
  const groups = [...FACT_GROUPS, ...EXTRA_GROUPS].map((group): GroupVerdict => {
    const shipped = tally(rows.filter((row) => row.group === group && row.arm === 'shipped'));
    const control = tally(rows.filter((row) => row.group === group && row.arm === 'control'));
    return { group, shipped, control, pass: isExtra(group) ? holdsAgainst(shipped, control) : reaches(shipped, GROUP_BAR) };
  });
  const pooled = tally(rows.filter((row) => row.arm === 'shipped' && isFact(row.group)));
  const pooledPass = reaches(pooled, POOLED_BAR);
  const complete = groups.every(({ shipped, control }) => shipped.n >= BAR_GROUP_ANSWERS && control.n >= BAR_GROUP_ANSWERS);
  return { pooled, pooledPass, groups, complete, pass: complete && pooledPass && groups.every((group) => group.pass) };
}

export interface RulesGroupVerdict {
  group: OpenGroup;
  shipped: Tally;
  oldRules: Tally;
  pass: boolean;
}

/** New World Editor rules against earlier ones: "not listed" reaches the group bar, and every other group holds its control's share. */
export function rulesVerdict(rows: readonly RulesRow[]): RulesGroupVerdict[] {
  return [...FACT_GROUPS, ...EXTRA_GROUPS].flatMap((group) => {
    const of = (arm: RulesRow['arm']) => tally(rows.filter((row) => row.group === group && row.arm === arm));
    const shipped = of('shipped');
    const oldRules = of('oldRules');
    if (!shipped.n && !oldRules.n) return [];
    return [{ group, shipped, oldRules, pass: group === 'not-listed' ? reaches(shipped, GROUP_BAR) : holdsAgainst(shipped, oldRules) }];
  });
}
