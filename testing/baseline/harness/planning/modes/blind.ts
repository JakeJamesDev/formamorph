// Writes a run's blind batches from its stored scenes. No network call. A later call with --pairs adds comparisons.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BLIND_SEED, counter, directionBatches, INSTRUCTIONS, pairBatches, planBatches, sceneBatches, scenePairs } from '../blind';
import { batchNames, blindFolder, loadEntries, loadRecords, makeLabelFolder, readKey, runDir, writeKey } from '../blindFiles';
import type { ModeArgs } from '../mode';
import { defaultPairs, parsePairs, sidesId } from '../score';

export const summary = "--run <folder>: the blind batches of a run's scenes, pairs, plans and directions; --pairs a:b,c:d adds comparisons later; no network";

export async function run(args: ModeArgs) {
  const { opt, runs } = args;
  const dir = runDir(args);
  const { entries, sides } = loadEntries(dir);
  const folder = blindFolder(dir);
  const first = !existsSync(folder);
  const asked = opt('--pairs');
  if (!first && !asked) throw new Error(`${folder} exists; pass --pairs to add comparisons to it`);
  const key = readKey(dir);
  const judged = new Set(Object.values(key.pairs).map((p) => sidesId(p.sides)));
  const pairs = (asked ? parsePairs(asked, sides) : defaultPairs(sides)).filter((p) => !judged.has(sidesId(p)));
  if (!pairs.length) throw new Error('those comparisons are already in the batches');

  const seed = Number(opt('--seed') ?? BLIND_SEED);
  mkdirSync(folder, { recursive: true });
  const count = counter(Object.values(key).flatMap((ids) => Object.keys(ids)), batchNames(dir));
  const { found, skipped } = scenePairs(entries, pairs);
  const judge = pairBatches(entries, found, { seed, size: Number(opt('--pairs-per-batch') ?? 20), count });
  Object.assign(key.pairs, judge.key);
  const batches = [...judge.batches];
  if (first) {
    const recordsOf = await loadRecords(runs);
    const options = { seed, size: Number(opt('--scenes-per-batch') ?? 20), count };
    const scenes = sceneBatches(entries, recordsOf, options);
    const plans = planBatches(entries, recordsOf, options);
    Object.assign(key.scenes, scenes.key);
    const directions = directionBatches(entries, recordsOf, options);
    Object.assign(key.plans, plans.key);
    Object.assign(key.directions, directions.key);
    batches.push(...scenes.batches, ...plans.batches, ...directions.batches);
  }
  for (const [kind, text] of Object.entries(INSTRUCTIONS)) writeFileSync(path.join(folder, `HOW-TO-${kind.toUpperCase()}.md`), text);
  for (const b of batches) writeFileSync(path.join(folder, `${b.name}.md`), b.text);
  writeKey(dir, key);
  const judges = (opt('--judges') ?? 'opus').split(',');
  for (const name of judges) makeLabelFolder(dir, name);
  console.table(batches.map((b) => ({ batch: b.name, items: b.ids.length, words: b.text.split(/\s+/).length })));
  if (skipped.length) console.log(`not judged, a scene is empty or missing:\n${skipped.join('\n')}`);
  console.log(`batches: ${folder}\nOne blind labeler per batch. Labels go to ${path.join(dir, 'labels', `<${judges.join(' or ')}>`)}, one <batch>.json each.`);
}
