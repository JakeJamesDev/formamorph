// What a planned run's replies held: each one that could not be read in full with its cause, the longest, and the cost per arm.
import { PLANNING_ARMS, type PlannedTurn } from './shapes';

const mean = (values: readonly (number | null)[]) => {
  const held = values.filter((v) => v !== null);
  return held.length ? Math.round(held.reduce((a, b) => a + b, 0) / held.length) : null;
};

export function replyReport(planned: readonly PlannedTurn[]) {
  const steps = planned.flatMap((p) => p.planner.map((s) => ({ ...s, turn: p.turn.id, arm: p.arm, run: p.run })));
  const longest = steps.filter((s) => s.arm === 'planner-new' && s.replyTokens !== null).sort((a, b) => b.replyTokens! - a.replyTokens!).at(0);
  return {
    arms: PLANNING_ARMS.flatMap(({ id }) => {
      const own = planned.filter((p) => p.arm === id);
      if (!own.length) return [];
      const planner = own.flatMap((p) => p.planner);
      return [{
        arm: id, turns: own.length,
        plannerPrompt: mean(planner.map((s) => s.promptTokens)), plannerReply: mean(planner.map((s) => s.replyTokens)), plannerMs: mean(planner.map((s) => s.ms)),
        narrationPrompt: mean(own.map((p) => p.narrationCost.promptTokens)), narrationReply: mean(own.map((p) => p.narrationCost.replyTokens)), narrationMs: mean(own.map((p) => p.narrationCost.ms)),
        repeated: mean(own.map((p) => p.repeatedTokens)), cut: planner.filter((s) => s.cut).length,
      }];
    }),
    unreadable: steps.filter((s) => s.unreadable).map(({ turn, arm, run, unreadable }) => ({ turn, arm, run, cause: unreadable })),
    // What the plans hide: names the filter replaced, and how many of those stand for a creature or a group.
    labels: PLANNING_ARMS.flatMap(({ id }) => {
      const own = steps.filter((s) => s.arm === id);
      const names = own.flatMap((s) => (s.hidden ?? []).map((h) => ({ turn: s.turn, run: s.run, ...h })));
      return own.length ? [{ arm: id, plans: own.filter((s) => s.plan !== null).length, withLabel: own.filter((s) => s.hidden?.length).length, labels: names.length, creaturesOrGroups: names.filter((n) => n.creatureOrGroup).length, names }] : [];
    }),
    unmatched: steps.flatMap((s) => (s.named ?? []).filter((n) => !n.keys.length).map((n) => ({ turn: s.turn, arm: s.arm, name: n.name }))),
    longest: longest ? { turn: longest.turn, run: longest.run, tokens: longest.replyTokens } : null,
  };
}
