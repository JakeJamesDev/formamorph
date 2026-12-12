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
    planned('a', 'planner-two', [step({ step: 'direction', replyTokens: 30, plan: 'He waits.', unreadable: 'no record line' }), step({ step: 'scene', promptTokens: 500, replyTokens: 80, recordTokens: 200 })]),
    planned('b', 'planner-two', [step({ step: 'direction', replyTokens: 20, plan: null, unreadable: 'no direction' })]),
  ]);

  it('lists every reply that could not be read, with its cause', () => {
    expect(report.unreadable.map((u) => [u.turn, u.arm, u.step, u.failed, u.cause])).toEqual([
      ['a', 'planner-new', 'plan', false, 'no record line'], ['c', 'planner-new', 'plan', true, '503 busy'],
      ['a', 'planner-two', 'direction', false, 'no record line'], ['b', 'planner-two', 'direction', true, 'no direction'],
    ]);
  });

  it('gives each call its own cost, longest reply, and count of failures and faults', () => {
    expect(report.steps.map((s) => [s.arm, s.step, s.replies, s.prompt, s.reply, s.records, s.failed, s.faults, s.longest?.turn, s.longest?.tokens])).toEqual([
      ['planning-today', 'plan', 1, 100, 250, null, 0, 0, 'a', 250], ['planner-new', 'plan', 3, 100, 65, null, 1, 1, 'b', 90],
      ['planner-two', 'direction', 2, 100, 25, null, 1, 1, 'a', 30], ['planner-two', 'scene', 1, 500, 80, 200, 0, 0, 'a', 80],
    ]);
  });

  it('adds the records the scene call reads to the prompt of the direction call', () => {
    // 100 + 200 on the turn with both calls, and 100 on the turn whose direction failed.
    expect(report.arms.map((a) => a.extraPrompt)).toEqual([null, null, null, 200]);
  });

  it('names what no record has', () => {
    expect(report.unmatched).toEqual([{ turn: 'b', arm: 'planner-new', name: 'The Moon' }]);
  });

  it('counts the plans that hold a label, and the labels that stand for a creature or a group', () => {
    expect(report.labels.map(({ names, ...counts }) => [counts, names.map((n) => `${n.turn} ${n.name}`)])).toEqual([
      [{ arm: 'planning-today', plans: 1, withLabel: 1, labels: 2, creaturesOrGroups: 1 }, ['a Grey Runner 1', 'a Dunn']],
      [{ arm: 'planner-new', plans: 2, withLabel: 0, labels: 0, creaturesOrGroups: 0 }, []],
      [{ arm: 'planner-two', plans: 1, withLabel: 0, labels: 0, creaturesOrGroups: 0 }, []],
    ]);
  });

  it('averages each arm over the costs that were reported, both calls of a turn together', () => {
    expect(report.arms.map((a) => [a.arm, a.turns, a.plannerReply, a.cut])).toEqual([['off', 1, null, 0], ['planning-today', 1, 250, 0], ['planner-new', 3, 65, 1], ['planner-two', 2, 65, 0]]);
  });
});
