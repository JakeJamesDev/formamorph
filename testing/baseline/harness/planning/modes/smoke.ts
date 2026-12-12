// Plans and narrates a few turns under every arm, for reading: one run per arm, with what each planner reply held.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultSystemPrompt, defaultThinkingPrompt } from '@/components/game/GamePrompts';
import { isPlannerArm, NEW_PLANNER_CAP, plannerRequest, runArm, requestProblems } from '../arms';
import { loadCases, offProblems } from '../cases';
import { callHosted, countPrompt, servedModel } from '../hosted';
import type { ModeArgs } from '../mode';
import { NEW_PLANNER_PROMPT, offerDirective, recordsDirective } from '../prompts';
import { openPlanningRun } from '../run';
import { PLANNING_ARMS, type PlannedTurn } from '../shapes';
import { replyReport } from '../smokeReport';

export const summary = 'five turns under every arm, planned and narrated once, to read before a scored run (--turns a,b, --arms a,b)';

/** Slow, tense and named turns from both worlds, captured and scripted. No held-out turn: the prompts are fixed on these. */
const SMOKE_TURNS = ['emberwatch/names#21', 'emberwatch/loaded-dice#1', 'emberwatch/grave-chill#1', 'vane-hollow/names#33', 'vane-hollow/treeline#2'];

export async function run({ opt, runs }: ModeArgs) {
  const ids = opt('--turns')?.split(',') ?? SMOKE_TURNS;
  const cases = (await loadCases(runs)).filter((c) => ids.includes(c.turn.id));
  if (cases.length !== ids.length) throw new Error(`the sample holds ${cases.length} of the ${ids.length} turns asked for`);
  const heldOut = cases.filter((c) => c.turn.part === 'heldout').map((c) => c.turn.id);
  if (heldOut.length) throw new Error(`held-out turns are not for prompt work: ${heldOut.join(', ')}`);
  const picked = opt('--arms')?.split(',');
  const arms = PLANNING_ARMS.map((a) => a.id).filter((id) => !picked || picked.includes(id));
  const problems = cases.flatMap((c) => [...offProblems(c), ...requestProblems(c)]);
  if (problems.length) throw new Error(`the turns do not count\n${problems.join('\n')}`);

  const out = openPlanningRun({ mode: 'smoke', model: await servedModel(), turns: ids, newPlannerCap: NEW_PLANNER_CAP }, arms, {
    root: runs,
    prompts: { narration: defaultSystemPrompt, 'planning-today': defaultThinkingPrompt, 'planner-new': NEW_PLANNER_PROMPT, records: recordsDirective('{{records}}'), offer: offerDirective('{{records}}') },
  });
  const planned: PlannedTurn[] = [];
  for (const c of cases) {
    const dropped = arms.filter(isPlannerArm).flatMap((arm) => plannerRequest(c, arm).dropped);
    if (dropped.length) console.log(`${c.turn.id}: the index dropped ${dropped.length} records`);
    // The arms of one turn go out together, so drift of the served model reaches all of them alike.
    const done = await Promise.all(arms.map((arm) => runArm(c, arm, 1, callHosted, countPrompt)));
    for (const p of done) out.write(p);
    planned.push(...done);
    console.log(`${c.turn.id}  ${done.map((p) => `${p.arm} ${p.narration?.length ?? 0}`).join('  ')}`);
  }
  const report = replyReport(planned);
  writeFileSync(path.join(out.dir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.table(report.arms);
  console.table(report.unreadable);
  console.table(report.labels.map(({ names, ...counts }) => ({ ...counts, names: names.map((n) => n.name).join(', ') })));
  console.log(`longest new planner reply: ${report.longest?.tokens ?? 'none'} tokens, ${report.longest?.turn ?? ''}\nviewer: npm run probe-viewer, then open ${out.id}`);
}
