// What a planned run's replies held: each one that could not be read in full with its cause, and the cost per arm and per
// planner call, with the longest reply of each.
import { PLANNING_ARMS, stepFailed, stepFaulty, sum, type CallCost, type PlannedTurn } from './shapes';

const mean = (values: readonly (number | null)[]) => {
  const held = values.filter((v) => v !== null);
  return held.length ? Math.round(held.reduce((a, b) => a + b, 0) / held.length) : null;
};

const extraPrompt = (planner: PlannedTurn['planner']) => {
  const [direction, scene] = (['direction', 'scene'] as const).map((id) => planner.find((s) => s.step === id));
  return direction ? sum([direction.promptTokens, scene ? scene.recordTokens ?? null : 0]) : null;
};

export function replyReport(planned: readonly PlannedTurn[]) {
  const steps = planned.flatMap((p) => p.planner.map((s) => ({ ...s, turn: p.turn.id, arm: p.arm, run: p.run })));
  return {
    arms: PLANNING_ARMS.flatMap(({ id }) => {
      const own = planned.filter((p) => p.arm === id);
      if (!own.length) return [];
      const planner = own.flatMap((p) => p.planner);
      const perTurn = (field: keyof CallCost) => mean(own.map((p) => (p.planner.length ? sum(p.planner.map((s) => s[field])) : null)));
      return [{
        arm: id, turns: own.length,
        plannerPrompt: perTurn('promptTokens'), plannerReply: perTurn('replyTokens'), plannerMs: perTurn('ms'),
        // What the second call costs in prompt tokens: the direction call, and the full records the scene call reads.
        extraPrompt: mean(own.map((p) => extraPrompt(p.planner))),
        narrationPrompt: mean(own.map((p) => p.narrationCost.promptTokens)), narrationReply: mean(own.map((p) => p.narrationCost.replyTokens)), narrationMs: mean(own.map((p) => p.narrationCost.ms)),
        repeated: mean(own.map((p) => p.repeatedTokens)), cut: planner.filter((s) => s.cut).length,
      }];
    }),
    // Each call of each planner. A failed reply leaves its turn without a plan; a fault does not.
    steps: PLANNING_ARMS.flatMap(({ id }) => (['plan', 'direction', 'scene'] as const).flatMap((step) => {
      const own = steps.filter((s) => s.arm === id && s.step === step);
      if (!own.length) return [];
      const longest = own.filter((s) => s.replyTokens !== null).sort((a, b) => b.replyTokens! - a.replyTokens!).at(0);
      return [{
        arm: id, step, replies: own.length, prompt: mean(own.map((s) => s.promptTokens)), reply: mean(own.map((s) => s.replyTokens)), ms: mean(own.map((s) => s.ms)),
        records: mean(own.map((s) => s.recordTokens ?? null)), failed: own.filter(stepFailed).length, faults: own.filter(stepFaulty).length,
        longest: longest ? { turn: longest.turn, run: longest.run, tokens: longest.replyTokens } : null,
      }];
    })),
    unreadable: steps.filter((s) => s.unreadable).map((s) => ({ turn: s.turn, arm: s.arm, step: s.step, run: s.run, failed: stepFailed(s), cause: s.unreadable })),
    // What the plans hide: names the filter replaced, and how many of those stand for a creature or a group.
    labels: PLANNING_ARMS.flatMap(({ id }) => {
      const own = steps.filter((s) => s.arm === id && s.step !== 'direction');
      const names = own.flatMap((s) => (s.hidden ?? []).map((h) => ({ turn: s.turn, run: s.run, ...h })));
      return own.length ? [{ arm: id, plans: own.filter((s) => s.plan !== null).length, withLabel: own.filter((s) => s.hidden?.length).length, labels: names.length, creaturesOrGroups: names.filter((n) => n.creatureOrGroup).length, names }] : [];
    }),
    unmatched: steps.flatMap((s) => (s.named ?? []).filter((n) => !n.keys.length).map((n) => ({ turn: s.turn, arm: s.arm, name: n.name }))),
  };
}
