import { describe, expect, it } from 'vitest';
import type { PlannedTurn, PlannerStep, PlanningArmId, PlanningTurn } from './shapes';
import { replyReport } from './smokeReport';

const step = (over: Partial<PlannerStep> = {}): PlannerStep => ({
  step: 'plan', request: { messages: [] }, reply: 'Cast:', unreadable: null, named: [], cut: false, plan: 'Cast:', promptTokens: 100, replyTokens: 40, ms: 10, ...over,
});
const planned = (id: string, arm: PlanningArmId, planner: PlannerStep[] = []): PlannedTurn => ({
  turn: { id } as PlanningTurn, arm, run: 1, planner, picked: [], repeatedTokens: null, request: { messages: [] }, narration: 'Yes.', narrationCost: { promptTokens: 300, replyTokens: 50, ms: 20 },
});

describe('replyReport', () => {
  const report = replyReport([
    planned('a', 'off'),
    planned('a', 'planning-today', [step({ replyTokens: 250, hidden: [{ name: 'Grey Runner 1', creatureOrGroup: true }, { name: 'Dunn', creatureOrGroup: false }] })]),
    planned('a', 'planner-new', [step({ unreadable: 'no record line', named: null })]),
    planned('b', 'planner-new', [step({ replyTokens: 90, cut: true, hidden: [], named: [{ name: 'The Mill', keys: ['l:The Mill'] }, { name: 'The Moon', keys: [] }] })]),
    planned('c', 'planner-new', [step({ unreadable: '503 busy', replyTokens: null, plan: null })]),
  ]);

  it('lists every reply that could not be read, with its cause', () => {
    expect(report.unreadable).toEqual([{ turn: 'a', arm: 'planner-new', run: 1, cause: 'no record line' }, { turn: 'c', arm: 'planner-new', run: 1, cause: '503 busy' }]);
  });

  it("gives the new planner's longest reply, and the names no record has", () => {
    expect(report.longest).toEqual({ turn: 'b', run: 1, tokens: 90 });
    expect(report.unmatched).toEqual([{ turn: 'b', arm: 'planner-new', name: 'The Moon' }]);
  });

  it('counts the plans that hold a label, and the labels that stand for a creature or a group', () => {
    expect(report.labels.map(({ names, ...counts }) => [counts, names.map((n) => `${n.turn} ${n.name}`)])).toEqual([
      [{ arm: 'planning-today', plans: 1, withLabel: 1, labels: 2, creaturesOrGroups: 1 }, ['a Grey Runner 1', 'a Dunn']],
      [{ arm: 'planner-new', plans: 2, withLabel: 0, labels: 0, creaturesOrGroups: 0 }, []],
    ]);
  });

  it('averages each arm over the costs that were reported', () => {
    expect(report.arms.map((a) => [a.arm, a.turns, a.plannerReply, a.cut])).toEqual([['off', 1, null, 0], ['planning-today', 1, 250, 0], ['planner-new', 3, 65, 1]]);
  });
});
