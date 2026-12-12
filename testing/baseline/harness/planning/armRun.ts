// Running the arms over fixed turns: the checks before the first call, the arms of one turn together, and the
// reply report a run folder keeps. The smoke run and the scored run share it.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultSystemPrompt, defaultThinkingPrompt } from '@/components/game/GamePrompts';
import { shuffled } from '../narrationAb';
import { isPlannerArm, plannerRequest, requestProblems, runArm } from './arms';
import { offProblems, type PlanningCase } from './cases';
import { callHosted, countPrompt } from './hosted';
import { DIRECTION_CLOSING, DIRECTION_PROMPT, FIRST_BEAT, NEW_PLANNER_PROMPT, offerDirective, recordsDirective, REWRITTEN_CLOSING, REWRITTEN_PROMPT, SCENE_CLOSING, SCENE_PROMPT, sceneDirective } from './prompts';
import { PLANNING_ARMS, type PlannedTurn, type PlanningArmId } from './shapes';
import { replyReport } from './smokeReport';

/** The prompt texts a run's header hashes. */
export const ARM_PROMPTS = {
  narration: defaultSystemPrompt, 'planning-today': defaultThinkingPrompt, 'planner-new': NEW_PLANNER_PROMPT,
  direction: DIRECTION_PROMPT + DIRECTION_CLOSING, scene: SCENE_PROMPT + sceneDirective('{{records}}', '{{direction}}') + SCENE_CLOSING,
  records: recordsDirective('{{records}}'), offer: offerDirective('{{records}}'),
  rewritten: REWRITTEN_PROMPT + REWRITTEN_CLOSING, 'first beat': FIRST_BEAT,
};

/** The arms of `a,b`, in the arm table's order; all of them without it. */
export function armsFrom(text?: string): PlanningArmId[] {
  const asked = text?.split(',');
  const unknown = asked?.filter((a) => !PLANNING_ARMS.some(({ id }) => id === a)) ?? [];
  if (unknown.length) throw new Error(`no arm is called ${unknown.join(', ')}`);
  return PLANNING_ARMS.map((a) => a.id).filter((id) => !asked || asked.includes(id));
}

/** Stops a run whose turns send other requests than the app or the sample. */
export function checkCases(cases: readonly PlanningCase[]) {
  const problems = cases.flatMap((c) => [...offProblems(c), ...requestProblems(c)]);
  if (problems.length) throw new Error(`the turns do not count\n${problems.join('\n')}`);
}

/** One turn under every arm. The arms go out together, so drift of the served model reaches all of them alike. */
export function runTurn(c: PlanningCase, arms: readonly PlanningArmId[], run: number): Promise<PlannedTurn[]> {
  const dropped = arms.filter(isPlannerArm).flatMap((arm) => plannerRequest(c, arm).dropped);
  if (dropped.length) console.log(`${c.turn.id}: the index dropped ${dropped.length} records`);
  return Promise.all(arms.map((arm) => runArm(c, arm, run, callHosted, countPrompt)));
}

/** The turns a scored run still has to narrate: run by run, each in its own mixed order, without the ones written. */
export function remaining(turnIds: readonly string[], runs: number, seed: number, written: readonly Pick<PlannedTurn, 'turn' | 'run'>[]) {
  const done = new Set(written.map((p) => `${p.turn.id}|${p.run}`));
  return Array.from({ length: runs }, (_, i) => shuffled(turnIds, seed + i).map((turn) => ({ turn, run: i + 1 }))).flat().filter((x) => !done.has(`${x.turn}|${x.run}`));
}

/** Writes and prints what the planner replies of a run held. */
export function writeReplyReport(dir: string, planned: readonly PlannedTurn[]) {
  const report = replyReport(planned);
  writeFileSync(path.join(dir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.table(report.arms);
  console.table(report.steps.map(({ longest, ...step }) => ({ ...step, longest: longest?.tokens, 'longest at': longest?.turn })));
  console.table(report.unreadable);
  console.table(report.labels.map(({ names, ...counts }) => ({ ...counts, names: [...new Set(names.map((n) => n.name))].join(', ') })));
}
