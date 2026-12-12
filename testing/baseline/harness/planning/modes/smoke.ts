// Plans and narrates a few turns under every arm, for reading: one run per arm, with what each planner reply held.
import { NEW_PLANNER_CAP } from '../arms';
import { armsFrom, ARM_PROMPTS, checkCases, runTurn, writeReplyReport } from '../armRun';
import { loadCases } from '../cases';
import { servedModel } from '../hosted';
import type { ModeArgs } from '../mode';
import { openPlanningRun } from '../run';
import type { PlannedTurn } from '../shapes';

export const summary = 'five turns under every arm, planned and narrated once, to read before a scored run (--turns a,b, --arms a,b)';

/** Slow, tense and named turns from both worlds, captured and scripted. No held-out turn: the prompts are fixed on these. */
const SMOKE_TURNS = ['emberwatch/names#21', 'emberwatch/loaded-dice#1', 'emberwatch/grave-chill#1', 'vane-hollow/names#33', 'vane-hollow/treeline#2'];

export async function run({ opt, runs }: ModeArgs) {
  const ids = opt('--turns')?.split(',') ?? SMOKE_TURNS;
  const cases = (await loadCases(runs)).filter((c) => ids.includes(c.turn.id));
  if (cases.length !== ids.length) throw new Error(`the sample holds ${cases.length} of the ${ids.length} turns asked for`);
  const heldOut = cases.filter((c) => c.turn.part === 'heldout').map((c) => c.turn.id);
  if (heldOut.length) throw new Error(`held-out turns are not for prompt work: ${heldOut.join(', ')}`);
  const arms = armsFrom(opt('--arms'));
  checkCases(cases);

  const out = openPlanningRun({ mode: 'smoke', model: await servedModel(), turns: ids, newPlannerCap: NEW_PLANNER_CAP }, arms, { root: runs, prompts: ARM_PROMPTS });
  const planned: PlannedTurn[] = [];
  for (const c of cases) {
    const done = await runTurn(c, arms, 1);
    for (const p of done) out.write(p);
    planned.push(...done);
    console.log(`${c.turn.id}  ${done.map((p) => `${p.arm} ${p.narration?.length ?? 0}`).join('  ')}`);
  }
  writeReplyReport(out.dir, planned);
  console.log(`viewer: npm run probe-viewer, then open ${out.id}`);
}
