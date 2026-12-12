// Narrates Thinking off twice on the main turns, for the scores' chance movement. A turn's two sides go out together,
// so drift of the cloud model does not count as noise.
import { defaultSystemPrompt } from '@/components/game/GamePrompts';
import { NOISE_MODE } from '../blindFiles';
import { loadCases } from '../cases';
import { callHosted, NARRATION_PARAMS, servedModel } from '../hosted';
import type { ModeArgs } from '../mode';
import { openPlanningRun } from '../run';

export const summary = 'Thinking off narrated twice per main turn, to score against itself; [--runs 1] per side, [--turns n] for a smoke run';

const PARALLEL_TURNS = 3;

export async function run({ opt, runs }: ModeArgs) {
  const perSide = Number(opt('--runs') ?? 1);
  const cases = (await loadCases(runs)).filter((c) => c.turn.part === 'main').slice(0, Number(opt('--turns') ?? Infinity));
  const out = openPlanningRun({ mode: NOISE_MODE, model: await servedModel(), runs: perSide * 2 }, ['off'], { prompts: { narration: defaultSystemPrompt }, root: runs });
  console.log(`run ${out.id}`);
  const queue = Array.from({ length: perSide }, (_, r) => cases.map((c) => ({ c, runs: [2 * r + 1, 2 * r + 2] }))).flat();
  let next = 0;
  const started = performance.now();
  await Promise.all(Array.from({ length: PARALLEL_TURNS }, async () => {
    while (next < queue.length) {
      const { c, runs: pair } = queue[next++];
      const request = { ...NARRATION_PARAMS, messages: c.off };
      const replies = await Promise.all(pair.map(() => callHosted(request)));
      replies.forEach(({ text, promptTokens, replyTokens, ms }, i) => out.write({
        turn: c.turn, arm: 'off', run: pair[i], planner: [], picked: [], repeatedTokens: null, request, narration: text, narrationCost: { promptTokens, replyTokens, ms },
      }));
    }
  }));
  console.log(`${queue.length * 2} scenes in ${Math.round((performance.now() - started) / 1000)} s\nnext: npm run probe:planning -- blind --run ${out.dir}`);
}
