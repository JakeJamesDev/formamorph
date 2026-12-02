// Memory cost model: what one turn sends with today's memory selector and without it. No model calls.
//
// Every request is built by the app's own pipeline (planTurn, runTurn, the digest band, the selector pass)
// over stored story chains, in the bundled world whose narration system prompt is the median size.
// Arms: `today` (selector on) and `keep` (no selector, every digest rides). A selector verdict is simulated:
// a fixed hash drops a fixed share of digests on arrival, or some turns later. Both arms trim as the app does.
//
// Caching bounds: `none`, and `prefix`, where each request reuses its longest common prefix with any request
// of this turn or the turn before. Tokens come from character counts, calibrated on the stored chains' usage.
// Costs print as a percent of the today arm's turn.
//
// Usage: npx vite-node testing/baseline/harness/memory-cost-model.cli.ts -- --data <dir> --prices <json>
//        [--script facts|dlg] [--totals] [--out path]
// The prices file holds { "input", "cached", "output" } per million tokens. It stays untracked.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_CONTEXT_WINDOW } from '@/contexts/settingsDefaults';
import {
  ARMS, CHECKPOINTS, DATA, IN_CHARS, LONG_NARRATION, LONG_SUMMARY, MARK_RATE, MEMORY_TYPES, OUT_CHARS, RATES, SCRIPT,
  arg, argv, buildTurn, chains, loadWorld, markCached, mean, medianWorld, storedTurns,
  type Arm, type Sent, type Shape, type Turn, type World,
} from './memory-turn-model';
import type { AIRequestType } from '@/types';

interface Prices { input: number; cached: number; output: number }
const prices = JSON.parse(readFileSync(arg('--prices', path.join(DATA, 'prices.json')), 'utf8')) as Prices;
for (const key of ['input', 'cached', 'output'] as const) {
  if (!(prices[key] > 0)) throw new Error(`the prices file needs a positive '${key}'`);
}

const WINDOWS = [8192, DEFAULT_CONTEXT_WINDOW, 16384, 32768, 65536];
const MIN_SAVING = 5;
/** What cached input costs: the input price, the list's cached price, or a tenth of the input price. */
type Bound = 'none' | 'prefix' | 'tenth';
const BOUNDS: Bound[] = ['none', 'prefix'];
const OUT = arg('--out', '');

// ---- pricing ----

interface Cost { none: number; prefix: number; tenth: number; in: number; cached: number; out: number }
const zero = (): Cost => ({ none: 0, prefix: 0, tenth: 0, in: 0, cached: 0, out: 0 });
function addCost(into: Cost, s: Sent): void {
  const tokens = s.text.length / IN_CHARS / chains.length;
  const cached = s.cachedChars / IN_CHARS / chains.length;
  const out = s.outChars / OUT_CHARS / chains.length;
  into.in += tokens;
  into.cached += cached;
  into.out += out;
  into.none += tokens * prices.input + out * prices.output;
  into.tenth += (tokens - cached * 0.9) * prices.input + out * prices.output;
  into.prefix += (tokens - cached) * prices.input + cached * prices.cached + out * prices.output;
}

interface ArmTotals { byType: Map<AIRequestType, Cost>; all: Cost; overflow: number; selectorOver: number; riding: number; storyChars: number }
type Cell = Record<Arm, ArmTotals>;
const emptyArm = (): ArmTotals => ({ byType: new Map(), all: zero(), overflow: 0, selectorOver: 0, riding: 0, storyChars: 0 });
let compared = 0;
let comparedWhole = 0;

/** Every request with no memories in it is byte-equal across the arms, and so is the rest of a memory request. */
function compareArms(today: Turn, keep: Turn, where: string): void {
  const others = today.sent.filter((s) => s.type !== 'milestoneSelect');
  if (others.length !== keep.sent.length) throw new Error(`${where}: the arms send different requests`);
  others.forEach((s, i) => {
    const k = keep.sent[i];
    const whole = !MEMORY_TYPES.includes(s.type);
    if (s.type !== k.type || s.rest !== k.rest || (whole && s.text !== k.text)) throw new Error(`${where}: ${s.type} differs between the arms`);
    compared++;
    if (whole) comparedWhole++;
  });
}

/** Both arms' mean over the stored stories for turns `from` to `n`: summed costs, mean counts. */
async function measure(world: World, shape: Shape, n: number, from = n): Promise<Cell> {
  const totals: Cell = { today: emptyArm(), keep: emptyArm() };
  const share = 1 / chains.length / (n - from + 1);
  for (let s = 0; s < chains.length; s++) {
    const both = async (t: number) => ({
      today: await buildTurn(world, { ...shape, arm: 'today', story: s }, t), keep: await buildTurn(world, { ...shape, arm: 'keep', story: s }, t),
    });
    let before = await both(from - 1);
    for (let t = from; t <= n; t++) {
      const now = await both(t);
      compareArms(now.today, now.keep, `story ${s} turn ${t}`);
      for (const arm of ARMS) {
        markCached(now[arm], before[arm]);
        const into = totals[arm];
        for (const request of now[arm].sent) {
          const byType = into.byType.get(request.type) ?? zero();
          addCost(byType, request);
          into.byType.set(request.type, byType);
          addCost(into.all, request);
        }
        into.overflow += now[arm].overflow ? share : 0;
        into.selectorOver += now[arm].selectorOver ? share : 0;
        into.riding += now[arm].riding * share;
        into.storyChars += now[arm].storyChars * share;
      }
      before = now;
    }
  }
  return totals;
}

const lines: string[] = [];
const print = (line = '') => { lines.push(line); console.log(line); };
const num = (x: number) => Math.round(x).toLocaleString('en-US');
const pct = (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}%`;
const saving = (c: Cell, bound: Bound) => (1 - c.keep.all[bound] / c.today.all[bound]) * 100;
const savings = (c: Cell) => BOUNDS.map((b) => pct(saving(c, b))).join(' / ');
const overflowed = (c: Cell) => ARMS.filter((arm) => c[arm].overflow > 0).map((arm) => ` (${arm} trimmed)`).join('')
  + (c.today.selectorOver > 0 ? ' (selector over window)' : '');
const mark = ([at50, at100]: Cell[]) =>
  BOUNDS.filter((b) => saving(at50, b) >= MIN_SAVING && saving(at100, b) >= 0).join(', ') || 'FAIL';
const TYPES: AIRequestType[] = ['thinking', 'narration', 'choices', 'statUpdates', 'inventory', 'narratedMove', 'summary', 'milestoneSelect'];

function printTable(title: string, c: Cell): void {
  print(`\n#### ${title}`);
  print(`\nMemories in the narration: today ${c.today.riding.toFixed(1)}, keep ${c.keep.riding.toFixed(1)}. Stories with a trimmed band: today ${pct(c.today.overflow * 100)}, keep ${pct(c.keep.overflow * 100)}.`);
  print('\n| Request | Arm | Input | Shared prefix | Output | Cost, no cache | Cost, prefix cached |');
  print('|---|---|---|---|---|---|---|');
  for (const type of [...TYPES, null]) {
    for (const arm of ARMS) {
      const cost = type ? c[arm].byType.get(type) : c[arm].all;
      if (!cost) continue;
      const shares = BOUNDS.map((b) => `${((cost[b] / c.today.all[b]) * 100).toFixed(1)}%`).join(' | ');
      print(`| ${type ?? '**turn**'} | ${arm} | ${num(cost.in)} | ${num(cost.cached)} | ${num(cost.out)} | ${shares} |`);
    }
  }
}

const { name, sizes, largest } = medianWorld();
const world = loadWorld(name);
print(`Modeled, not production. ${SCRIPT}: ${chains.length} stored stories, world ${name.replace('.json', '')}.`);
print(`Narration system prompt characters by world: ${sizes}.`);
print(`Characters per token: input ${IN_CHARS.toFixed(2)}, output ${OUT_CHARS.toFixed(2)}. Stored summary ${mean(storedTurns.map((t) => t.summary.length)).toFixed(0)} characters, stored narration ${mean(storedTurns.map((t) => t.narration.length)).toFixed(0)}, long narration ${LONG_NARRATION}.`);
print(`Stats ${world.statRequest.targets.length}, items ${world.world.items?.length ?? 0}, locations ${world.scene.locations.length}. Saving = today's cost minus keep-all's, as a percent of today's, without cache / with the prefix cached.`);

const CORPORA = [0, LONG_NARRATION].flatMap((narrationChars) => [0, LONG_SUMMARY].map((summaryChars) => ({
  narrationChars, summaryChars, label: `${summaryChars || 'stored'} summaries, ${narrationChars || 'stored'} narrations`,
})));
const base: Shape = { rate: MARK_RATE, lag: 0, window: DEFAULT_CONTEXT_WINDOW, precall: false, summaryChars: 0, narrationChars: 0 };
const shapeOf = (over: Partial<Shape>, corpus: (typeof CORPORA)[number]): Shape =>
  ({ ...base, ...over, summaryChars: corpus.summaryChars, narrationChars: corpus.narrationChars });
/** The three checkpoints of one shape, each once. */
const checkpointCells = new Map<string, Cell[]>();
async function checkpoints(shape: Shape, at: World = world): Promise<Cell[]> {
  const key = JSON.stringify([at === world, shape]);
  const kept = checkpointCells.get(key);
  if (kept) return kept;
  const cells: Cell[] = [];
  for (const n of CHECKPOINTS) cells.push(await measure(at, shape, n));
  checkpointCells.set(key, cells);
  return cells;
}

print(`\n### Mark: ${num(DEFAULT_CONTEXT_WINDOW)}-token window, ${MARK_RATE}% dropped, Thinking Off`);
for (const corpus of CORPORA) {
  const cells = await checkpoints(shapeOf({}, corpus));
  cells.forEach((c, i) => printTable(`Turn ${CHECKPOINTS[i]}, ${corpus.label}`, c));
}

async function sweep(title: string, rows: Array<{ label: string; shape: Partial<Shape> }>, at: World = world): Promise<void> {
  print(`\n### ${title}\n`);
  print('| Case | Lengths | Turn 50 | Turn 100 | Turn 200 | Passes under |');
  print('|---|---|---|---|---|---|');
  for (const row of rows) {
    for (const corpus of CORPORA) {
      const cells = await checkpoints(shapeOf(row.shape, corpus), at);
      print(`| ${row.label} | ${corpus.label} | ${cells.map((c) => savings(c) + overflowed(c)).join(' | ')} | ${mark(cells)} |`);
    }
  }
}
await sweep('Drop rates (18% is the mark)', RATES.map((rate) => ({ label: `${rate}% dropped`, shape: { rate } })));
await sweep('Dropped 10 turns later, not on arrival', RATES.map((rate) => ({ label: `${rate}% dropped later`, shape: { rate, lag: 10 } })));
await sweep('Windows', WINDOWS.map((window) => ({ label: `${num(window)} tokens`, shape: { window } })));
await sweep('Precall planner', [{ label: 'Thinking Precall', shape: { precall: true } }]);
const large = loadWorld(largest);
print(`\nLargest world: ${largest.replace('.json', '')}, stats ${large.statRequest.targets.length}, items ${large.world.items?.length ?? 0}.`);
await sweep('Largest world', [
  { label: `${num(base.window)} tokens`, shape: {} }, { label: '16,384 tokens', shape: { window: 16384 } },
], large);

print('\n### Cached input at a tenth of the input price\n');
print('| Case | Lengths | Turn 50 | Turn 100 | Turn 200 |');
print('|---|---|---|---|---|');
for (const rate of RATES) {
  for (const corpus of CORPORA) {
    const cells = await checkpoints(shapeOf({ rate }, corpus));
    print(`| ${rate}% dropped | ${corpus.label} | ${cells.map((c) => pct(saving(c, 'tenth'))).join(' | ')} |`);
  }
}

print('\n### Formaquestion, per question a player asks\n');
print('| Lengths | Turn | Added input tokens, keep over today | Questions per turn that cancel the saving, no cache |');
print('|---|---|---|---|');
for (const corpus of CORPORA) {
  (await checkpoints(shapeOf({}, corpus))).forEach((c, i) => {
    const added = (c.keep.storyChars - c.today.storyChars) / IN_CHARS;
    const saved = c.today.all.none - c.keep.all.none;
    print(`| ${corpus.label} | ${CHECKPOINTS[i]} | ${num(added)} | ${added > 0 ? (saved / (added * prices.input)).toFixed(1) : 'no count'} |`);
  });
}

if (argv.includes('--totals')) {
  print('\n### Whole story to the turn, mark settings\n');
  print('| Lengths | To 50 | To 100 | To 200 |');
  print('|---|---|---|---|');
  for (const corpus of CORPORA) {
    const cells: Cell[] = [];
    for (const n of CHECKPOINTS) cells.push(await measure(world, shapeOf({}, corpus), n, 1));
    print(`| ${corpus.label} | ${cells.map(savings).join(' | ')} |`);
  }
}
print(`\nByte comparison: ${num(comparedWhole)} requests with no memories are equal in both arms; the other ${num(compared - comparedWhole)} carry memories and are equal once the memories are cut out.`);
if (OUT) writeFileSync(OUT, `${lines.join('\n')}\n`);
process.exit(0);
