// The scored run: every arm on every turn of one part, several times, on the cloud default model. It can stop after
// some turns for a check, and go on in the same folder.
import { NEW_PLANNER_CAP } from '../arms';
import { armsFrom, ARM_PROMPTS, checkCases, remaining, runTurn, writeReplyReport } from '../armRun';
import { BLIND_SEED } from '../blind';
import { runDir } from '../blindFiles';
import { loadCases } from '../cases';
import { servedModel } from '../hosted';
import type { ModeArgs } from '../mode';
import { openPlanningRun, readPlanned, resumePlanningRun } from '../run';

export const summary = 'the scored run: every arm on every main turn; [--runs 3], [--stop-after n] turns, --run <folder> goes on, --part heldout, --arms a,b';

const PARALLEL_TURNS = 2;

export async function run(args: ModeArgs) {
  const { opt, runs } = args;
  const perArm = Number(opt('--runs') ?? 3);
  const part = opt('--part') ?? 'main';
  const cases = new Map((await loadCases(runs)).filter((c) => c.turn.part === part).map((c) => [c.turn.id, c]));
  if (!cases.size) throw new Error(`the sample has no part called ${part}`);
  const arms = armsFrom(opt('--arms'));
  checkCases([...cases.values()]);
  const header = { mode: 'arms', model: await servedModel(), part, runs: perArm, newPlannerCap: NEW_PLANNER_CAP };
  const out = opt('--run')
    ? resumePlanningRun(runDir(args), header, arms, ARM_PROMPTS)
    : openPlanningRun(header, arms, { root: runs, prompts: ARM_PROMPTS });
  const left = remaining([...cases.keys()], perArm, BLIND_SEED, readPlanned(out.dir));
  const queue = left.slice(0, Number(opt('--stop-after') ?? Infinity));
  console.log(`run ${out.id}, ${header.model}: ${queue.length} of the ${left.length} turns left`);
  let next = 0;
  await Promise.all(Array.from({ length: PARALLEL_TURNS }, async () => {
    while (next < queue.length) {
      const { turn, run: n } = queue[next++];
      const done = await runTurn(cases.get(turn)!, arms, n);
      for (const p of done) out.write(p);
      console.log(`${turn} r${n}  ${done.map((p) => `${p.arm} ${p.narration?.length ?? 0}`).join('  ')}`);
    }
  }));
  writeReplyReport(out.dir, readPlanned(out.dir));
  console.log(left.length > queue.length
    ? `next: npm run probe:planning -- arms --run ${out.dir}, with the same options`
    : `next: npm run probe:planning -- blind --run ${out.dir}`);
}
