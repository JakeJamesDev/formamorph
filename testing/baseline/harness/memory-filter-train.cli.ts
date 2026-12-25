// Trains the memory filter (src/lib/memoryFilter.ts) and writes its weights. Labels: the keep verdicts that the
// hosted model gave the four long stories, stored in memory-long-<name>.verdicts.json. Run it again after the
// embedding model changes. Prints how well each story is ranked by weights trained on the other three.
// These stories repeat stock phrases in their quiet turns, so that ranking reads high. On three stories the 31B played,
// the weights of 2026-12-23 ranked 0.75 to 0.83.
// npx vite-node testing/baseline/harness/memory-filter-train.cli.ts [-- --check]   (--check writes nothing)
import { readFileSync, writeFileSync } from 'node:fs';
import { EMBEDDING_MODEL_ID } from '@/lib/memoryRelevance';
import type { BandTurn } from '@/lib/turnBanding';
import { decodeVector, encodeVector } from '@/lib/vectorBase64';
import { nodeTextEmbedder } from './help-node-embedder';
import { applyIncrementalVerdict, frozenPlan, parseIncrementalMilestoneReply, type FrozenSelection } from './memory-frozen-selector';
import { loadLongScript, LONG_SCRIPTS, type Verdicts } from './memory-long';
import { scriptTurns } from './memory-long-arms';

const OUT = 'src/lib/memoryFilterWeights.json';
const TURNS = 480;
const EPOCHS = 60;
const L2 = 1e-3;
interface Row { x: Float32Array; keep: boolean }

/** Whether the model kept each memory when it first read it. */
function verdictsOf(name: string): Map<number, boolean> {
  const { replies } = JSON.parse(readFileSync(`testing/baseline/harness/memory-long-${name}.verdicts.json`, 'utf8')) as Verdicts;
  // The stored replies came from turns whose narration had this length, which set how many turns were read at once.
  const turns = scriptTurns(loadLongScript(name)).map((turn) => ({ ...turn, gameText: 'x'.repeat(1600) })) as BandTurn[];
  const keeps = new Map<number, boolean>();
  let selection: FrozenSelection | null = null;
  let call = 0;
  for (let i = 0; i < TURNS; i++) {
    const plan = frozenPlan(turns.slice(0, i + 1), selection);
    if (!plan.fresh.length) continue;
    const verdict = parseIncrementalMilestoneReply(replies[call++], plan.kept.length, plan.fresh.length);
    selection = applyIncrementalVerdict(plan.selection, plan.kept.map((t) => t.turnId!), plan.fresh.map((t) => t.turnId!), verdict);
    keeps.set(i, !verdict || verdict.keepFresh.has(plan.fresh.length - 1));
  }
  return keeps;
}

/** Logistic regression, with both labels weighted to count the same. */
function train(rows: Row[]): Float32Array {
  const w = new Float64Array(rows[0].x.length);
  let bias = 0;
  const kept = rows.filter((row) => row.keep).length / rows.length;
  for (let epoch = 0; epoch < EPOCHS; epoch++) {
    const rate = 4 / (1 + epoch * 0.05);
    for (let k = 0; k < rows.length; k++) {
      const { x, keep } = rows[(k * 797 + epoch) % rows.length];
      let z = bias;
      for (let i = 0; i < w.length; i++) z += w[i] * x[i];
      const step = (1 / (1 + Math.exp(-z)) - Number(keep)) * (keep ? 0.5 / kept : 0.5 / (1 - kept));
      for (let i = 0; i < w.length; i++) w[i] -= rate * (step * x[i] + L2 * w[i]);
      bias -= rate * 0.1 * step;
    }
  }
  return Float32Array.from(w);
}

/** The chance that a kept memory scores above one that was let go. */
function ranking(rows: Row[], weights: Float32Array): number {
  const scored = rows.map(({ x, keep }) => ({ keep, z: x.reduce((sum, v, i) => sum + v * weights[i], 0) })).sort((a, b) => a.z - b.z);
  let ranks = 0;
  let kept = 0;
  scored.forEach(({ keep }, i) => { if (keep) { ranks += i + 1; kept++; } });
  return (ranks - (kept * (kept + 1)) / 2) / (kept * (scored.length - kept));
}

const embed = await nodeTextEmbedder();
const stories = new Map<string, Row[]>();
for (const name of LONG_SCRIPTS) {
  const turns = scriptTurns(loadLongScript(name));
  const keeps = [...verdictsOf(name)];
  const vectors = await embed(keeps.map(([i]) => turns[i].summary!), 'document');
  stories.set(name, keeps.map(([, keep], k) => ({ x: vectors[k], keep })));
}
const stored = (weights: Float32Array) => decodeVector(encodeVector(weights));
for (const [name, rows] of stories) {
  const others = [...stories].filter(([other]) => other !== name).flatMap(([, r]) => r);
  console.log(name.padEnd(10), `${rows.filter((r) => r.keep).length} kept of ${rows.length}`, 'ranking', ranking(rows, stored(train(others))).toFixed(3));
}
if (!process.argv.includes('--check')) {
  writeFileSync(OUT, `${JSON.stringify({ model: EMBEDDING_MODEL_ID, weights: encodeVector(train([...stories.values()].flat())) }, null, 2)}\n`);
  console.log(`wrote ${OUT}`);
}
