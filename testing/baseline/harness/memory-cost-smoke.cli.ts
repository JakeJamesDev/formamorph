// Memory cost smoke: one stored story as a request list for FormamorphServer's capped paid run, and the report
// on what that run billed. `build` and `report` make no calls.
//
// build   Writes <dir>/requests.json and <dir>/meta.json. The selector and the summary go every turn to --turns.
//         In the runs of RUNS each arm's narration and Precall planner go too, with a 1-token reply, and the
//         passes that carry no memories, once, with their real reply. A run's first turn only primes the cache.
//         Every body streams, because the provider sends no billed cost on a whole reply.
//         An arm's narration and planner start with a tag of equal length, so the arms share no cached prefix.
//         --light leaves out the planner, the summary and the other passes, and sends the selector in the runs only.
// live    Sends the story a turn at a time through the capped run at --server, and SPENDS MONEY. Today's arm plays
//         under the real verdicts so far. Passes that carry no memories are left out. A rerun continues.
// report  Reads <dir>/rows.jsonl against meta.json. Prints percentages and tokens, no dollars. --others <dir>
//         takes the types a light run leaves out from another run.
//
// Usage: npx vite-node testing/baseline/harness/memory-cost-smoke.cli.ts -- build|live|report --dir <dir> --data <dir>
//        --prices <json> [--turns 50] [--story 0] [--gap 45000] [--summary-chars 0] [--light] [--others <dir>]
//        [--server <FormamorphServer>] [--cap 0.30]
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_CONTEXT_WINDOW, DEFAULT_GEN_MIN_P, DEFAULT_GEN_REPETITION_PENALTY, DEFAULT_GEN_TEMPERATURE, DEFAULT_GEN_TOP_K,
  DEFAULT_GEN_TOP_P, DEFAULT_MAX_TOKENS,
} from '@/contexts/settingsDefaults';
import { buildRequestBody, type AiSettingsSnapshot } from '@/lib/aiRequest/aiRequestSpec';
import { hostedEndpointSamplerOverrides } from '@/lib/endpointSamplers';
import { planMilestone, type StoredMilestoneSelection } from '@/lib/backgroundPassQueue/backgroundPassQueue';
import { applyIncrementalVerdict, parseIncrementalMilestoneReply } from '@/lib/milestoneMemory';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import {
  ARMS, IN_CHARS, MARK_RATE, OUT_CHARS, arg, argv, buildTurn, loadWorld, markCached, mean, medianWorld, storyFor, sum,
  type Arm, type Sent, type Shape, type Turn, type World,
} from './memory-turn-model';
import type { AIRequestType } from '@/types';

const [MODE] = argv.filter((a) => a === 'build' || a === 'live' || a === 'report');
const DIR = arg('--dir', '');
if (!MODE || !DIR) throw new Error('usage: build|live|report --dir <dir>');
const TURNS = Number(arg('--turns', '50'));
const STORY = Number(arg('--story', '0'));
const GAP = Number(arg('--gap', '45000'));
const LIGHT = argv.includes('--light');
/** First turn primes; the rest are measured. The last run gives the marked turns. */
const RUNS: Array<[number, number]> = [[8, 10], [23, 25], [46, 50]];
const MARKED = RUNS[RUNS.length - 1];
const ONE_TOKEN: AIRequestType[] = ['narration', 'thinking'];
const runOf = (turn: number) => RUNS.find(([from, to]) => turn >= from && turn <= to);
const measured = (turn: number) => { const run = runOf(turn); return !!run && turn > run[0]; };

interface Prices { input: number; cached: number; output: number }
const prices = JSON.parse(readFileSync(arg('--prices', '.scratch/prices.json'), 'utf8')) as Prices;
interface Meta {
  id: string; turn: number; arm: Arm | 'both'; type: AIRequestType; modelIn: number; modelCached: number; modelOut: number;
  judgedOld: number; maxTokens: number;
}
const shape: Shape = {
  rate: MARK_RATE, lag: 0, window: DEFAULT_CONTEXT_WINDOW, precall: false, summaryChars: Number(arg('--summary-chars', '0')), narrationChars: 0,
};

// ---- build ----

const settings: AiSettingsSnapshot = {
  resolveTarget: () => ({
    endpointId: 'smoke', url: '', apiToken: '', model: 'hosted', maxTokens: DEFAULT_MAX_TOKENS, localEngine: false, hosted: true,
    samplerOverrides: hostedEndpointSamplerOverrides(), reasoning: UNKNOWN_REASONING_CAPABILITY,
  }),
  thinkingMode: 'off', reasoningEffort: 'none', reasoningEngaged: false, promptReasoning: {}, promptReasoningBudget: {}, promptSamplers: {},
  promptMaxOutput: {}, genTemperature: DEFAULT_GEN_TEMPERATURE, genRepetitionPenalty: DEFAULT_GEN_REPETITION_PENALTY,
  genTopP: DEFAULT_GEN_TOP_P, genTopK: DEFAULT_GEN_TOP_K, genMinP: DEFAULT_GEN_MIN_P, paragraphLimit: 'auto', disableThinking: false,
};

/** Turn `n` of one arm, with each request's shared prefix against the turn before. */
async function turnOf(world: World, arm: Arm, n: number, precall: boolean, rate = MARK_RATE, verdicts?: StoredMilestoneSelection[]): Promise<Turn> {
  const config = { ...shape, rate, precall, arm, story: STORY };
  const before = await buildTurn(world, { ...config, selection: verdicts?.[n - 1] }, n - 1);
  const now = await buildTurn(world, { ...config, selection: verdicts?.[n] }, n);
  markCached(now, before);
  return now;
}

type Tags = Record<Arm, string>;
const newTags = () => Object.fromEntries(ARMS.map((arm) => [arm, randomBytes(4).toString('hex')])) as Tags;
interface Listed { id: string; arm: string; promptType: string; waitMs: number; body: object }

/** The requests of turns `from` to `to`, in order. `verdicts` sends today's arm under real verdicts. */
async function listTurns(world: World, tags: Tags, from: number, to: number, verdicts?: StoredMilestoneSelection[]): Promise<{ requests: Listed[]; meta: Meta[] }> {
  const requests: Listed[] = [];
  const meta: Meta[] = [];
  const shared = !LIGHT && !verdicts;
  for (let n = from; n <= to; n++) {
    let waitMs = n === 1 ? 0 : GAP;
    const add = (arm: Arm | 'both', sent: Sent, judgedOld = 0) => {
      const { request } = sent;
      const oneToken = ONE_TOKEN.includes(sent.type);
      const body = buildRequestBody(settings, {
        systemPrompt: oneToken && arm !== 'both' ? `[${tags[arm]}]\n${request.systemPrompt}` : request.systemPrompt,
        messages: request.messages, requestType: request.type, maxTokensOverride: oneToken ? 1 : request.maxTokens,
        ...(request.responseSchema && { responseSchema: request.responseSchema }),
      });
      const id = `t${String(n).padStart(2, '0')}-${sent.type}-${arm}`;
      requests.push({
        id, arm, promptType: sent.type === 'narratedMove' ? 'locationChange' : sent.type, waitMs, body,
      });
      meta.push({
        id, turn: n, arm, type: sent.type, modelIn: sent.text.length / IN_CHARS, modelCached: sent.cachedChars / IN_CHARS,
        modelOut: sent.outChars / OUT_CHARS, judgedOld, maxTokens: body.max_tokens ?? 0,
      });
      waitMs = 0;
    };
    const turns = { today: await turnOf(world, 'today', n, false, MARK_RATE, verdicts), keep: await turnOf(world, 'keep', n, false) };
    const of = (turn: Turn, type: AIRequestType) => {
      const found = turn.sent.find((s) => s.type === type);
      if (!found) throw new Error(`turn ${n} sends no ${type}`);
      return found;
    };
    const others = turns.today.sent.filter((s) => !['narration', 'summary', 'milestoneSelect'].includes(s.type));
    for (const s of [...others, of(turns.today, 'summary')]) {
      if (s.text !== of(turns.keep, s.type).text) throw new Error(`turn ${n}: ${s.type} differs between the arms`);
    }
    const order = n % 2 ? ARMS : [...ARMS].reverse();
    if (runOf(n)) {
      if (!LIGHT) for (const arm of order) add(arm, of(await turnOf(world, arm, n, true, MARK_RATE, arm === 'today' ? verdicts : undefined), 'thinking'));
      for (const arm of order) add(arm, of(turns[arm], 'narration'));
      if (shared) for (const s of others) add('both', s);
    }
    if (shared) add('both', of(turns.today, 'summary'));
    if (!LIGHT || runOf(n)) add('today', of(turns.today, 'milestoneSelect'), turns.today.judgedOld);
  }
  return { requests, meta };
}

async function build(): Promise<void> {
  const { requests, meta } = await listTurns(loadWorld(medianWorld().name), newTags(), 1, TURNS);
  mkdirSync(DIR, { recursive: true });
  writeFileSync(path.join(DIR, 'requests.json'), JSON.stringify(requests));
  writeFileSync(path.join(DIR, 'meta.json'), JSON.stringify(meta));
  const none = sum(meta.map((m) => m.modelIn * prices.input + (ONE_TOKEN.includes(m.type) ? 1 : m.modelOut) * prices.output));
  const capped = sum(meta.map((m) => m.modelIn * prices.input + m.maxTokens * prices.output));
  console.log(`${requests.length} requests, ${Math.round(sum(meta.map((m) => m.modelIn)))} input tokens, waits ${(sum(requests.map((r) => r.waitMs)) / 60_000).toFixed(0)} min`);
  console.log(`Projected, no cache: $${(none / 1e6).toFixed(4)}. If every reply runs to its cap: $${(capped / 1e6).toFixed(4)}.`);
}

// ---- live ----

const readRows = (dir: string) =>
  readFileSync(path.join(dir, 'rows.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Row);

/** Sends the story a turn at a time, so each turn plays under the verdicts of the turns before it. */
async function live(): Promise<void> {
  const server = path.resolve(arg('--server', '../FormamorphServer'), 'src/utils/runHostedLive.js');
  if (!existsSync(server)) throw new Error(`no paid run at ${server}`);
  const file = (name: string) => path.join(DIR, name);
  mkdirSync(DIR, { recursive: true });
  if (!existsSync(file('tags.json'))) writeFileSync(file('tags.json'), JSON.stringify(newTags()));
  const tags = JSON.parse(readFileSync(file('tags.json'), 'utf8')) as Tags;
  const world = loadWorld(medianWorld().name);
  const { turns } = storyFor({ ...shape, arm: 'today', story: STORY });
  // `verdicts[n]` is the selection turn `n` plays under. The opening is judged before turn 1.
  const opening = turns[0].turnId!;
  const verdicts: StoredMilestoneSelection[] = [{ seen: [], selected: [] }, { seen: [opening], selected: [opening] }];
  const meta: Meta[] = [];
  for (let n = 1; n <= TURNS; n++) {
    const list = await listTurns(world, tags, n, n, verdicts);
    meta.push(...list.meta);
    writeFileSync(file('requests.json'), JSON.stringify(list.requests));
    writeFileSync(file('meta.json'), JSON.stringify(meta));
    const run = spawnSync(process.execPath, [server, '--requests', file('requests.json'), '--out', file('rows.jsonl'), '--cap', arg('--cap', '0.30')], { stdio: 'inherit' });
    if (run.status !== 0) throw new Error(`turn ${n}: the paid run stopped`);
    const rows = readRows(DIR);
    if (rows.some((r) => r.retry && ONE_TOKEN.some((type) => r.id.includes(`-${type}-`)))) throw new Error(`turn ${n}: a 1-token reply was sent twice`);
    const select = list.meta.find((m) => m.type === 'milestoneSelect');
    const reply = rows.find((r) => r.id === select?.id && r.status === 'ok' && r.httpStatus === 200)?.reply;
    if (reply === undefined) throw new Error(`turn ${n}: the selector has no finished reply`);
    const plan = planMilestone(turns.slice(0, n + 1), verdicts[n], {});
    const verdict = parseIncrementalMilestoneReply(reply, plan.kept.length, plan.fresh.length);
    verdicts[n + 1] = applyIncrementalVerdict(plan.selection, plan.kept.map((t) => t.turnId!), plan.fresh.map((t) => t.turnId!), verdict);
    writeFileSync(file('verdicts.json'), JSON.stringify(verdicts));
  }
}

// ---- report ----

interface Row {
  id: string; retry?: boolean; status: string; httpStatus?: number; code?: string | null; costClass: string | null; billedMicros: number | null; countedMicros: number;
  promptTokens: number; cachedTokens: number | null; outputTokens: number; reply?: string; thinkingChars?: number;
}
interface Cell { meta: Meta; row: Row; cost: number; none: number; prefix: number; tenth: number }

const pct = (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}%`;
const share = (x: number) => `${(x * 100).toFixed(1)}%`;

/** The finished, billed cells of a run by id, and what its other rows are. */
function readRun(dir: string) {
  const meta = JSON.parse(readFileSync(path.join(dir, 'meta.json'), 'utf8')) as Meta[];
  const rows = readRows(dir);
  const cells = new Map<string, Cell>();
  for (const m of meta) {
    const row = rows.find((r) => r.id === m.id && r.status === 'ok' && r.httpStatus === 200 && r.code === null && r.costClass === 'billed');
    if (!row) continue;
    // A 1-token narration is priced to its stored length; the planner's reply stays out.
    const extra = m.type === 'narration' ? m.modelOut - row.outputTokens : 0;
    const cached = row.promptTokens * (m.modelCached / m.modelIn);
    const outCost = (row.outputTokens + extra) * prices.output;
    cells.set(m.id, {
      meta: m, row, cost: row.billedMicros! + extra * prices.output, none: row.promptTokens * prices.input + outCost,
      prefix: (row.promptTokens - cached) * prices.input + cached * prices.cached + outCost,
      tenth: (row.promptTokens - cached * 0.9) * prices.input + outCost,
    });
  }
  return { meta, rows, cells };
}
type Run = ReturnType<typeof readRun>;
type Price = 'cost' | 'none' | 'prefix' | 'tenth';

async function report(): Promise<void> {
  const run = readRun(DIR);
  const others: Run | null = arg('--others', '') ? readRun(arg('--others', '')) : null;
  const classes = new Map<string, number>();
  for (const r of run.rows) classes.set(r.costClass ?? 'refused', (classes.get(r.costClass ?? 'refused') ?? 0) + 1);
  console.log(`Rows by cost class: ${[...classes].map(([k, n]) => `${k} ${n}`).join(', ')}. Requests ${run.meta.length}, billed and finished ${run.cells.size}, retries ${run.rows.filter((r) => r.retry).length}, with thinking ${run.rows.filter((r) => (r.thinkingChars ?? 0) > 0).length}.`);
  const all = [...run.cells.values()];
  const total = sum(run.rows.map((r) => r.countedMicros));
  const primed = all.filter((c) => runOf(c.meta.turn) && !measured(c.meta.turn));
  console.log(`Counted: ${share(total / 300_000)} of the $0.30 limit. Priming turns: ${share(sum(primed.map((c) => c.row.billedMicros!)) / total)} of it.`);
  console.log(`Billed input tokens over modeled: ${(sum(all.map((c) => c.row.promptTokens)) / sum(all.map((c) => c.meta.modelIn))).toFixed(3)}.`);

  console.log('\n| Request | Arm | Cells | Input | Cached, modeled | Cached, billed | Rows with a hit | Output | Billed over no-cache bound | Prefix bound over no-cache bound | Place between bounds |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|');
  const table = (label: string, pick: (c: Cell) => boolean) => {
    for (const type of new Set(all.map((c) => c.meta.type))) {
      for (const arm of ['today', 'keep', 'both'] as const) {
        const cs = all.filter((c) => c.meta.type === type && c.meta.arm === arm && pick(c));
        if (!cs.length) continue;
        const input = sum(cs.map((c) => c.row.promptTokens));
        const [cost, none, prefix] = (['cost', 'none', 'prefix'] as Price[]).map((p) => sum(cs.map((c) => c[p])));
        console.log(`| ${type}${label} | ${arm} | ${cs.length} | ${Math.round(input / cs.length)} | ${share(sum(cs.map((c) => c.meta.modelCached)) / sum(cs.map((c) => c.meta.modelIn)))} | ${share(sum(cs.map((c) => c.row.cachedTokens ?? 0)) / input)} | ${cs.filter((c) => (c.row.cachedTokens ?? 0) > 0).length} | ${mean(cs.map((c) => c.row.outputTokens)).toFixed(0)} | ${share(cost / none)} | ${share(prefix / none)} | ${share((none - cost) / (none - prefix))} |`);
      }
    }
  };
  table('', (c) => measured(c.meta.turn));
  table(' (every turn)', (c) => ['summary', 'milestoneSelect'].includes(c.meta.type));

  // Today's turn and what removal changes in it, on one measured turn.
  const SHARED: AIRequestType[] = [...new Set((others ?? run).meta.filter((m) => m.arm === 'both').map((m) => m.type))];
  const priceOf = (from: Run, turn: number, type: AIRequestType, arm: string, p: Price) =>
    from.cells.get(`t${String(turn).padStart(2, '0')}-${type}-${arm}`)?.[p];
  const turnFigures = (turn: number, p: Price) => {
    const get = (type: AIRequestType, arm: string) => priceOf(arm === 'both' && others ? others : run, turn, type, arm, p);
    const parts = { today: get('narration', 'today'), keep: get('narration', 'keep'), select: get('milestoneSelect', 'today') };
    const shared = SHARED.map((type) => get(type, 'both'));
    if ([...Object.values(parts), ...shared].some((x) => x === undefined)) return null;
    const added = parts.keep! - parts.today!;
    const turnCost = parts.today! + parts.select! + sum(shared.map((x) => x!));
    const plan = [get('thinking', 'today'), get('thinking', 'keep')];
    return { saved: parts.select! - added, added, select: parts.select!, turnCost, planAdded: plan[0] !== undefined && plan[1] !== undefined ? plan[1] - plan[0] : null };
  };
  console.log('\n| Turn | Saving, billed | Selector share of the turn | Narration added | Planner added (Precall) | Saving at no cache | Saving at the prefix bound | Saving at a tenth |');
  console.log('|---|---|---|---|---|---|---|---|');
  const turns = RUNS.flatMap(([from, to]) => Array.from({ length: to - from }, (_, i) => from + 1 + i));
  const line = (label: string, list: number[]) => {
    const at = (p: Price) => list.map((t) => turnFigures(t, p));
    const figures = at('cost');
    if (figures.some((f) => !f)) { console.log(`| ${label} | not shown: a cell has no billed row | | | | | | |`); return; }
    const rows = figures.map((f) => f!);
    const of = (f: (r: (typeof rows)[number]) => number) => sum(rows.map(f)) / sum(rows.map((r) => r.turnCost)) * 100;
    const at2 = (p: Price) => { const rs = at(p).map((f) => f!); return pct(sum(rs.map((r) => r.saved)) / sum(rs.map((r) => r.turnCost)) * 100); };
    const plan = rows.every((r) => r.planAdded !== null) ? pct(of((r) => r.planAdded!)) : 'not sent';
    console.log(`| ${label} | ${pct(of((r) => r.saved))} | ${pct(of((r) => r.select))} | ${pct(of((r) => r.added))} | ${plan} | ${at2('none')} | ${at2('prefix')} | ${at2('tenth')} |`);
  };
  for (const t of turns) line(String(t), [t]);
  for (const [from, to] of RUNS) line(`**${from + 1}-${to}**`, turns.filter((t) => t > from && t <= to));

  // Real verdicts, as the app's parser reads them. The opening is never a drop.
  const judged = run.meta.filter((m) => m.type === 'milestoneSelect' && run.cells.has(m.id));
  let dropped = 0; let forgot = 0; let malformed = 0;
  for (const m of judged) {
    const verdict = parseIncrementalMilestoneReply(run.cells.get(m.id)!.row.reply ?? '', m.judgedOld, 1);
    if (!verdict) { malformed++; continue; }
    if (!verdict.keepFresh.has(0)) dropped++;
    forgot += verdict.forgetOld.size;
  }
  console.log(`\nReal verdicts over ${judged.length} turns: dropped on arrival ${share(dropped / judged.length)}, cited forgets ${forgot}, malformed ${malformed}. A build's requests use the simulated ${MARK_RATE}%, a live run's the real verdicts.`);

  // What the model says at the replies' own drop rate, beside the rate the requests used.
  const real = Math.round(dropped / judged.length * 100);
  console.log('\n| Drop rate | Turns | Saving at no cache | Saving at the prefix bound | Saving at a tenth |');
  console.log('|---|---|---|---|---|');
  const world = loadWorld(medianWorld().name);
  for (const rate of [MARK_RATE, real]) {
    for (const [from, to] of RUNS) {
      const cost = { today: { none: 0, prefix: 0, tenth: 0 }, keep: { none: 0, prefix: 0, tenth: 0 } };
      for (let n = from + 1; n <= to; n++) {
        for (const arm of ARMS) {
          for (const s of (await turnOf(world, arm, n, false, rate)).sent) {
            const [input, cached, out] = [s.text.length / IN_CHARS, s.cachedChars / IN_CHARS, s.outChars / OUT_CHARS * prices.output];
            cost[arm].none += input * prices.input + out;
            cost[arm].prefix += (input - cached) * prices.input + cached * prices.cached + out;
            cost[arm].tenth += (input - cached * 0.9) * prices.input + out;
          }
        }
      }
      console.log(`| ${rate}% | ${from + 1}-${to} | ${(['none', 'prefix', 'tenth'] as const).map((b) => pct((1 - cost.keep[b] / cost.today[b]) * 100)).join(' | ')} |`);
    }
  }

  if (!LIGHT) {
    const billedMean = (type: AIRequestType, arm: string) => mean(all.filter((c) => c.meta.type === type && c.meta.arm === arm).map((c) => c.row.billedMicros!));
    const last = all.filter((c) => c.meta.turn >= MARKED[0] && c.meta.type === 'narration' && c.meta.arm === 'keep');
    const question = mean(last.map((c) => c.row.billedMicros!)) + 80 * prices.output;
    const story = 50 * billedMean('milestoneSelect', 'today');
    const perCheckpoint = sum(all.filter((c) => c.meta.turn >= MARKED[0] && c.meta.turn <= MARKED[1]).map((c) => c.row.billedMicros!)) / (MARKED[1] - MARKED[0] + 1);
    const cap = 2_000_000;
    console.log(`\nFull run as a share of the $2 cap, at billed means: one story's 50 selector requests ${share(story / cap)}; 50 summaries ${share(50 * billedMean('summary', 'both') / cap)}; one question, both arms ${share(2 * question / cap)}; one cost-check turn at 46-50, every request ${share(perCheckpoint / cap)}; this run ${share(total / cap)}.`);
  }
}

if (MODE === 'build') await build(); else if (MODE === 'live') await live(); else await report();
process.exit(0);
