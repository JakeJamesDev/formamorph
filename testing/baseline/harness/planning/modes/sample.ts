// Reports the fixed sample: the count per tag for both parts, and each turn's records. `--make` writes the file, once.
import path from 'node:path';
import { buildCases, loadCases, loadStories, type CapturedPick } from '../cases';
import type { ModeArgs } from '../mode';
import { SAMPLE_FILE, sampleEntry, sampleProblems, tagCounts, writeSample } from '../sample';

export const summary = 'the fixed turns: counts per tag and the records each story has used; --make writes the file once';

/** The captured turns whose recorded place and people match their story. None leaves anything urgent open. */
const main = (id: string): CapturedPick => ({ id, part: 'main', mood: 'slow' });
const heldout = (id: string): CapturedPick => ({ id, part: 'heldout', mood: 'slow' });
const PICKS: CapturedPick[] = [
  ...[20, 21, 22, 45, 46].map((n) => main(`emberwatch/names#${n}`)),
  ...[2, 3, 4, 32, 33, 34].map((n) => main(`vane-hollow/names#${n}`)),
  ...[3, 5, 48].map((n) => main(`vane-hollow/roles#${n}`)),
  ...[27, 29].map((n) => heldout(`emberwatch/roles#${n}`)),
];

export async function run({ flag, runs }: ModeArgs) {
  const cases = flag('--make') ? await buildCases(runs, PICKS, loadStories()) : await loadCases(runs);
  const turns = cases.map((c) => c.turn);
  const problems = sampleProblems(turns);
  if (problems.length) throw new Error(`the sample breaks its rules\n${problems.join('\n')}`);
  const entries = turns.map(sampleEntry);
  if (flag('--make')) {
    writeSample(path.resolve(SAMPLE_FILE), {
      note: 'The story planning probe\'s fixed turns (Story Planning spec, "Sample"). Each lists its tags and its world\'s records: used means an earlier narration names the record, off means the author turned it off. Captured turns come from the narration A/B captures, scripted ones from planning-stories.json. Fixed: never edited between iterations.',
      turns: entries,
    });
    console.log(`wrote ${entries.length} turns to ${SAMPLE_FILE}`);
  }
  console.table(tagCounts(entries));
  console.table(entries.map((e) => ({ turn: e.id, part: e.part, source: e.source, mood: e.mood, names: e.names.join(', '), unused: e.unused.length, used: e.used.length, off: e.off.length })));
}
