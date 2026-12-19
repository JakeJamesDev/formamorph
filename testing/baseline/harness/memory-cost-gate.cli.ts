// Cost gate for removing the Milestone selector: today's arm against keep-all, priced per turn. No model calls.
// Every request is built by the app's own pipeline (memory-turn-model) at each production band and tier window.
// Bounds: no cache, the longest shared prefix with the last turn, and production's cached share per request type.
// Private inputs (prices, band sizes, spend weights, cached shares) come from an untracked file.
// Usage: npx vite-node testing/baseline/harness/memory-cost-gate.cli.ts -- --data <dir> --private <json> [--out path]
//        [--stories 4] [--rates 0.5,0.6,0.7,0.8] [--fq 0.2]
import { readFileSync, writeFileSync } from 'node:fs';
import { DEFAULT_MEMORY_LIMIT } from '@/contexts/settingsDefaults';
import {
  IN_CHARS, LONG_NARRATION, OUT_CHARS, arg, buildTurn, loadWorld, markCached, mean, medianWorld, selectorChars,
  storedTurns, type Config, type Turn, type World,
} from './memory-turn-model';
import type { AIRequestType } from '@/types';

interface Prices { input: number; cached: number; output: number }
interface Band { w: number; S: number; N: number; selCached: number; narrCached: number }
interface Tier { label: string; window: number; bands: Record<string, Band> }
interface Private { prices: Prices; altPrices: Prices; S0: number; capShare: number; tiers: Record<string, Tier> }
const priv = JSON.parse(readFileSync(arg('--private', '.scratch/cost-gate/private.json'), 'utf8')) as Private;
const STORIES = Number(arg('--stories', '4'));
const RATES = arg('--rates', '0.5,0.6,0.7,0.8').split(',').map(Number);
const FQ_RATE = Number(arg('--fq', '0.2'));
const OUT = arg('--out', '');
const BASE_K = 0.6;
const LONG_BANDS = ['B3', 'B4', 'B5'];
const SHORT_BAND = 'B0';
const STORY_LENGTH = 3000;
/** Questions per turn above which a break-even is reported as none. */
const MAX_BREAK_EVEN = 1000;
/** The mean summary the selector's prompt lists, in tokens. */
const SUMMARY_TOKENS = 31.5;
const LIMIT_ON = DEFAULT_MEMORY_LIMIT;

type Cap = 'off' | 'on' | 'mix';
type Arm = 'today' | 'keep';
const cellKey = (tier: string, band: string, k: number, limit: number | null, precall: boolean) => [tier, band, k, limit, precall].join('/');
const ARMS: Arm[] = ['today', 'keep'];
/** Per request type: input tokens, tokens shared with an earlier request, output tokens. */
type Raw = Map<AIRequestType, { tok: number; pre: number; out: number }>;
interface Cell { today: Raw; keep: Raw; fqTokens: number; riding: { today: number; keep: number }; n: number; selectorTokens: number; narrationTokens: number }

const lines: string[] = [];
const print = (line = '') => { lines.push(line); console.log(line); };
const pct = (x: number, d = 1) => `${x >= 0 ? '+' : ''}${x.toFixed(d)}%`;

// ---- measuring ----

const world: World = loadWorld(medianWorld().name);
const summaryChars = Math.round(SUMMARY_TOKENS * IN_CHARS);
const shapeOf = (window: number, rate: number, memoryLimit: number | null, precall: boolean): Omit<Config, 'arm' | 'story'> =>
  ({ rate, lag: 0, window, precall, summaryChars, narrationChars: LONG_NARRATION, memoryLimit, hosted: true, length: STORY_LENGTH });

/** The first turn whose selector request holds `target` characters. */
function turnFor(rate: number, window: number, target: number): number {
  const c: Config = { ...shapeOf(window, rate, null, false), arm: 'today', story: 0 };
  let [lo, hi] = [1, STORY_LENGTH - 2];
  if (selectorChars(world, c, hi) < target) throw new Error(`a ${STORY_LENGTH}-turn story never reaches ${target} characters at ${rate}% dropped`);
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (selectorChars(world, c, mid) < target) lo = mid + 1; else hi = mid;
  }
  return lo;
}

function addTurn(into: Raw, turn: Turn): void {
  for (const s of turn.sent) {
    const t = into.get(s.type) ?? { tok: 0, pre: 0, out: 0 };
    t.tok += s.text.length / IN_CHARS / STORIES;
    t.pre += s.cachedChars / IN_CHARS / STORIES;
    t.out += s.outChars / OUT_CHARS / STORIES;
    into.set(s.type, t);
  }
}

const cells = new Map<string, Cell>();
async function measure(tierKey: string, band: string, k: number, limit: number | null, precall: boolean): Promise<Cell> {
  const key = cellKey(tierKey, band, k, limit, precall);
  const kept = cells.get(key);
  if (kept) return kept;
  const tier = priv.tiers[tierKey];
  const rate = Math.round((1 - k) * 100);
  const shape = shapeOf(tier.window, rate, limit, precall);
  const s0 = selectorChars(world, { ...shape, arm: 'today', story: 0 }, 0);
  const n = turnFor(rate, tier.window, s0 + (tier.bands[band].S - priv.S0) * IN_CHARS);
  const cell: Cell = { today: new Map(), keep: new Map(), fqTokens: 0, riding: { today: 0, keep: 0 }, n, selectorTokens: 0, narrationTokens: 0 };
  for (let story = 0; story < STORIES; story++) {
    const both = async (t: number) => ({
      today: await buildTurn(world, { ...shape, arm: 'today', story }, t), keep: await buildTurn(world, { ...shape, arm: 'keep', story }, t),
    });
    const before = await both(n - 1);
    const now = await both(n);
    for (const arm of ARMS) {
      markCached(now[arm], before[arm]);
      addTurn(cell[arm], now[arm]);
      cell.riding[arm] += now[arm].riding / STORIES;
    }
    cell.fqTokens += (now.keep.storyChars - now.today.storyChars) / IN_CHARS / STORIES;
    cell.selectorTokens += (now.today.sent.find((s) => s.type === 'milestoneSelect')?.text.length ?? 0) / IN_CHARS / STORIES;
    cell.narrationTokens += (now.today.sent.find((s) => s.type === 'narration')?.text.length ?? 0) / IN_CHARS / STORIES;
  }
  cells.set(key, cell);
  return cell;
}

// ---- pricing ----

type Bound = 'none' | 'prefix' | 'share';
const BOUNDS: Bound[] = ['none', 'prefix', 'share'];
/** Dollars per turn of one arm; the price lists are per million tokens. */
function cost(raw: Raw, p: Prices, bound: Bound, band: Band): number {
  let sum = 0;
  for (const [type, t] of raw) {
    const share = type === 'milestoneSelect' ? band.selCached : band.narrCached;
    const cached = bound === 'none' ? 0 : bound === 'prefix' ? t.pre : t.tok * share;
    sum += ((t.tok - cached) * p.input + cached * p.cached + t.out * p.output) / 1e6;
  }
  return sum;
}
interface Priced { today: number; keep: number; fq: number }
/** One cell's costs per turn; `mix` weights cap-on and cap-off by the cap's share of players. */
function priced(tierKey: string, band: string, k: number, p: Prices, bound: Bound, precall: boolean, cap: Cap, done: Map<string, Cell>): Priced {
  const b = priv.tiers[tierKey].bands[band];
  const one = (limit: number | null) => {
    const c = done.get(cellKey(tierKey, band, k, limit, precall))!;
    return { today: cost(c.today, p, bound, b), keep: cost(c.keep, p, bound, b), fq: (c.fqTokens * p.input) / 1e6 };
  };
  if (cap === 'off') return one(null);
  if (cap === 'on') return one(LIMIT_ON);
  const [off, on] = [one(null), one(LIMIT_ON)];
  const m = priv.capShare;
  return { today: off.today * (1 - m) + on.today * m, keep: off.keep * (1 - m) + on.keep * m, fq: off.fq * (1 - m) + on.fq * m };
}

// ---- running ----

const tierKeys = Object.keys(priv.tiers);
const cellsOf = (bands?: string[]) => tierKeys.flatMap((t) => Object.keys(priv.tiers[t].bands).filter((b) => !bands || bands.includes(b)).map((b) => ({ t, b })));
const allCells = cellsOf();
const t0 = Date.now();
for (const k of RATES) {
  for (const limit of [null, LIMIT_ON]) {
    for (const { t, b } of allCells) await measure(t, b, k, limit, false);
  }
}
for (const limit of [null, LIMIT_ON]) for (const { t, b } of allCells) await measure(t, b, BASE_K, limit, true);
console.error(`measured ${cells.size} cells in ${((Date.now() - t0) / 1000).toFixed(0)}s`);

/** Spend-weighted saving over `list`: sum of weight x saving over sum of weight, as a percent of today's cost. */
function weighted(list: Array<{ t: string; b: string }>, k: number, p: Prices, bound: Bound, precall: boolean, cap: Cap, fq = 0): number {
  let num = 0, den = 0;
  for (const { t, b } of list) {
    const w = priv.tiers[t].bands[b].w;
    const x = priced(t, b, k, p, bound, precall, cap, cells);
    num += w * (1 - (x.keep + fq * x.fq) / x.today);
    den += w;
  }
  return den ? (num / den) * 100 : NaN;
}
const row = (cols: Array<string | number>) => `| ${cols.join(' | ')} |`;
const header = (cols: string[]) => { print(row(cols)); print(row(cols.map(() => '---'))); };

const LONG = cellsOf(LONG_BANDS);
const SHORT = cellsOf([SHORT_BAND]);
const P = priv.prices;
const perTier = (bands: string[], t: string) => cellsOf(bands).filter((c) => c.t === t);

print(`Modeled, not production. Hosted fit, thinking Off, world ${medianWorld().name.replace('.json', '')}, ${STORIES} stored stories per cell.`);
print(`Saving = today's cost minus keep-all's, as a percent of today's. Positive = removal saves. Cap on = Limit Memories at ${LIMIT_ON}; mix = ${(priv.capShare * 100).toFixed(0)}% cap on, the rest off.`);
print(`Characters per token: input ${IN_CHARS.toFixed(2)}, output ${OUT_CHARS.toFixed(2)}. Summary length ${summaryChars} characters. Narration ${LONG_NARRATION} characters. Stored summary mean ${mean(storedTurns.map((t) => t.summary.length)).toFixed(0)}.`);

print('\n### Calibration (private): model against production, at the central keep rate, cap off\n');
header(['Tier', 'Band', 'Turn', 'Selector prompt, model / production', 'Narration prompt, model / production', 'Memories in narration, today / keep']);
for (const { t, b } of allCells) {
  const c = cells.get(cellKey(t, b, BASE_K, null, false))!;
  const band = priv.tiers[t].bands[b];
  print(row([priv.tiers[t].label, b, c.n, `${Math.round(c.selectorTokens)} / ${band.S}`, `${Math.round(c.narrationTokens)} / ${band.N}`, `${c.riding.today.toFixed(0)} / ${c.riding.keep.toFixed(0)}`]));
}

print(`\n### Net saving per band and tier at keep rate ${BASE_K}, price list 1\n`);
header(['Tier', 'Band', 'Bound', 'Cap off', 'Cap on', 'Mix']);
for (const { t, b } of allCells) {
  for (const bound of BOUNDS) {
    const s = (cap: Cap) => { const x = priced(t, b, BASE_K, P, bound, false, cap, cells); return pct((1 - x.keep / x.today) * 100); };
    print(row([priv.tiers[t].label, b, bound, s('off'), s('on'), s('mix')]));
  }
}

print('\n### Spend-weighted totals across tiers, price list 1\n');
header(['Group', 'Keep rate', 'Bound', 'Cap off', 'Cap on', 'Mix']);
for (const [name, list] of [['Long saves (B3-B5)', LONG], ['Short saves (B0)', SHORT]] as const) {
  for (const k of RATES) {
    for (const bound of BOUNDS) {
      print(row([name, k, bound, ...(['off', 'on', 'mix'] as const satisfies readonly Cap[]).map((cap) => pct(weighted(list, k, P, bound, false, cap)))]));
    }
  }
}

print(`\n### Spend-weighted by band across tiers, mix, price list 1\n`);
header(['Band', 'Keep rate', 'None', 'Prefix', 'Share']);
for (const b of ['B0', 'B1', 'B2', 'B3', 'B4', 'B5']) {
  for (const k of RATES) print(row([b, k, ...BOUNDS.map((bound) => pct(weighted(cellsOf([b]), k, P, bound, false, 'mix')))]));
}

print(`\n### Long saves by tier at keep rate ${BASE_K}, mix\n`);
header(['Tier', 'None', 'Prefix', 'Share']);
for (const t of tierKeys) print(row([priv.tiers[t].label, ...BOUNDS.map((bound) => pct(weighted(perTier(LONG_BANDS, t), BASE_K, P, bound, false, 'mix')))]));
print(`\n### Short saves by tier at keep rate ${BASE_K}, mix\n`);
header(['Tier', 'None', 'Prefix', 'Share']);
for (const t of tierKeys) print(row([priv.tiers[t].label, ...BOUNDS.map((bound) => pct(weighted(perTier([SHORT_BAND], t), BASE_K, P, bound, false, 'mix')))]));

print('\n### Price list 2 (the earlier list price), long and short, mix\n');
header(['Group', 'Keep rate', 'None', 'Prefix', 'Share']);
for (const [name, list] of [['Long', LONG], ['Short', SHORT]] as const) {
  for (const k of RATES) print(row([name, k, ...BOUNDS.map((bound) => pct(weighted(list, k, priv.altPrices, bound, false, 'mix')))]));
}

print(`\n### Formaquestion at ${FQ_RATE} questions per turn, long saves, mix, price list 1\n`);
header(['Keep rate', 'Bound', 'Saving before questions', `Saving with ${FQ_RATE} per turn`, 'Break-even questions per turn']);
/** Questions per turn that cancel the saving; a question's story block is capped, so it can add nothing in long saves. */
function breakEven(list: Array<{ t: string; b: string }>, k: number, bound: Bound): string {
  let saved = 0, fq = 0;
  for (const { t, b } of list) {
    const x = priced(t, b, k, P, bound, false, 'mix', cells);
    const turns = priv.tiers[t].bands[b].w / x.today;
    saved += turns * (x.today - x.keep);
    fq += turns * x.fq;
  }
  const rate = saved / fq;
  return fq > 0 && rate > 0 && rate < MAX_BREAK_EVEN ? rate.toFixed(1) : 'none below 1000: a question adds about nothing';
}
for (const k of RATES) for (const bound of BOUNDS) {
  print(row([k, bound, pct(weighted(LONG, k, P, bound, false, 'mix')), pct(weighted(LONG, k, P, bound, false, 'mix', FQ_RATE)), breakEven(LONG, k, bound)]));
}
print(`\nBreak-even for short saves at ${BASE_K}: ${BOUNDS.map((bound) => `${bound} ${breakEven(SHORT, BASE_K, bound)}`).join(', ')}.`);

print(`\n### Precall planner on, keep rate ${BASE_K}, mix, price list 1\n`);
header(['Group', 'Bound', 'Saving, planner off', 'Saving, planner on']);
for (const [name, list] of [['Long', LONG], ['Short', SHORT]] as const) {
  for (const bound of BOUNDS) print(row([name, bound, pct(weighted(list, BASE_K, P, bound, false, 'mix')), pct(weighted(list, BASE_K, P, bound, true, 'mix'))]));
}

print(`\n### Selector share of today's turn, keep rate ${BASE_K}, cap off, no cache\n`);
header(['Tier', 'Band', 'Selector input+output share of the turn']);
for (const { t, b } of allCells) {
  const c = cells.get(cellKey(t, b, BASE_K, null, false))!;
  const sel = new Map([...c.today].filter(([type]) => type === 'milestoneSelect'));
  const band = priv.tiers[t].bands[b];
  print(row([priv.tiers[t].label, b, `${((cost(sel, P, 'none', band) / cost(c.today, P, 'none', band)) * 100).toFixed(1)}%`]));
}

if (OUT) writeFileSync(OUT, `${lines.join('\n')}\n`);
process.exit(0);
