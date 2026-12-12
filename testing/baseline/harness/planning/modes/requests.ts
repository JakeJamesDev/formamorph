// Writes the Thinking off request of every sample turn as a run the Probe Viewer opens. No network call.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultSystemPrompt } from '@/components/game/GamePrompts';
import { loadCases, offProblems } from '../cases';
import type { ModeArgs } from '../mode';
import { openPlanningRun } from '../run';
import { sampleEntry, tagCounts } from '../sample';

export const summary = "every turn's Thinking off request, checked and written as a run for the Probe Viewer; no network";

export async function run({ runs }: ModeArgs) {
  const cases = await loadCases(runs);
  const problems = cases.flatMap(offProblems);
  if (problems.length) throw new Error(`the Off requests do not count\n${problems.join('\n')}`);
  const out = openPlanningRun({ mode: 'requests', model: 'none (no narration calls)' }, ['off'], { prompts: { narration: defaultSystemPrompt }, root: runs });
  for (const { turn, off } of cases) {
    out.write({ turn, arm: 'off', run: null, planner: [], picked: [], repeatedTokens: null, request: { messages: off }, narration: null, narrationCost: { promptTokens: null, replyTokens: null, ms: null } });
  }
  const turns = cases.map((c) => sampleEntry(c.turn));
  writeFileSync(path.join(out.dir, 'report.json'), `${JSON.stringify({ counts: tagCounts(turns), turns }, null, 2)}\n`);
  console.table(tagCounts(turns));
  console.log(`${cases.length} Off requests\nviewer: npm run probe-viewer, then open ${out.id}`);
}
