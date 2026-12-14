// Memory story probe: what the memory selector does to a whole story, not to its label list.
//
// Plays narration-only chains through the app's own digest band (buildBandedHistory) and a frozen copy of the selector.
// Arms, interleaved over one worker pool so they share the endpoint's drift:
//   keep   no selector: every digest rides
//   today  the selector as of memory-frozen-selector.ts, one digest per request
//   today-b  the same again, for a run-to-run control (play only)
//   s4     the same selector, four digests per request
//   big    one selection over the whole story at its end (replay only)
// `+new` on an arm (keep+new, today+new) trims the way the candidate does: unpinned memories leave first, oldest first,
// then the oldest pins, and the opening last. An arm without it trims as the app does today.
// `+sem` ranks the arm's memories as Memory Priority does at the Most Relevant end, at the default Limit Memories, with last turn's band carried over.
// `+semw` adds the weights that the selector stored. Replay only: keep+sem, keep+semw, today+semw.
//
// Scripts:
//   facts      memory-story-script.json: facts planted early, asked for directly 10-40 turns later
//   orbital, harbor, court   memory-story-<name>.json: 110 turns, written blind to the prompts, the notes and the results
//   dialogue   charged-interview-corpus.mjs, cycled to --turns: graded by the speech bar of memory-story-play.ts
//
// play      Writes the chains to --out after each one; a rerun skips the chains it holds. --turns cuts a script short.
//           --user shipped sends each turn as the app does with Thinking Off. --twins also plays each twin cue of
//           memory-story-twins-<script>.json after its turns, outside the story.
// score     --score chains.json[,chains.json] grades played chains: dialogue, recall and stale cues, repetition, twins. No
//           calls. --names gives the scripts, in the same order.
// replay    --replay <chains> plays nothing new: every arm selects over the same stored turns, so the memory choice is the
//           only difference. At each of the script's checkpoints, or --at, each question is asked --asks times at --temp,
//           outside the story and with no "not stated" hint. A check is graded by its source turn: captured (its summary
//           holds the fact), kept (that memory rides), right (patterns, so no judge runs). Rows go to --out after each chain.
//           --limit <n> takes the first chains by run, then by arm, whatever order they finished in.
// overflow  --overflow <chains> [--window n]: the first turn each chain's keep-all band is trimmed, and the band at the
//           end. Without --window, the two windows that overflow nearest turn 60. No calls.
// report    --report rows.json[,rows.json] [--without script/chain,...]: grades the stored replies again and prints the
//           tables, without the named chains; --answers lists the replies to read by hand. No calls.
//
// Usage: npx vite-node testing/baseline/harness/memory-story-probe.cli.ts -- [--script facts|orbital|harbor|court|dialogue]
//        [--arms keep,today] [--runs 8] [--turns 50] [--workers 6] [--out path]
//        [--replay chains.json] [--at 50,110] [--asks 2] [--temp 0.7] [--limit n]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultSummaryPrompt, defaultSummaryUserPrompt } from '@/components/game/GamePrompts';
import type { EmbedRole } from '@/lib/embedder';
import { buildRelevanceScores, vectorKey } from '@/lib/memoryRelevance';
import type { BandTurn } from '@/lib/turnBanding';
import * as interview from './charged-interview-corpus.mjs';
import { nodeTextEmbedder } from './help-node-embedder';
import {
  applyIncrementalVerdict, frozenDrop, frozenPlan, frozenRequest, parseIncrementalMilestoneReply, type FrozenSelection,
} from './memory-frozen-selector';
import {
  CONTEXT, FLOOR, MAX_TOKENS, assertStory, bandTurn, fill, graded, hit, loadScript, loadTwins, replayQuestion, storyRequest,
  systemPromptOf, type Msg, type RequestOptions, type Step, type StoryScript, type Trimming, type UserMessage,
} from './memory-story';
import { playReport, speaks, type PlayedChain, type TwinReply } from './memory-story-play';
import { report, type ReplayRow } from './memory-story-report';

const argv = process.argv.slice(2);
const arg = (flag: string, fallback: string) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : fallback; };
const SCRIPT = arg('--script', 'facts');
const ARMS = arg('--arms', 'keep,today').split(',');
const RUNS = Number(arg('--runs', '8'));
const WORKERS = Number(arg('--workers', '6'));
const TURNS = Number(arg('--turns', SCRIPT === 'dialogue' ? '50' : '1000'));
const OUT = arg('--out', '');
const REPLAY = arg('--replay', '');
const OVERFLOW = arg('--overflow', '');
const REPORT = arg('--report', '');
const ASKS = Number(arg('--asks', '2'));
const TEMP = Number(arg('--temp', '0.7'));
const SCORE = arg('--score', '');
/** The current turn's message in play. */
const USER = arg('--user', 'bare') as UserMessage;
if (USER !== 'bare' && USER !== 'shipped') throw new Error(`no user message '${USER}'`);
/** The turn a long story's band should first overflow. */
const OVERFLOW_TURN = 60;

const readJson = <T>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T;
if (SCORE) {
  const names = arg('--names', '').split(',');
  console.log(playReport(SCORE.split(',').map((file, i) => ({ script: names[i], story: loadScript(names[i]), twins: loadTwins(names[i]), chains: readJson<PlayedChain[]>(file) }))));
  process.exit(0);
}
if (REPORT) {
  const all = REPORT.split(',').flatMap((f) => readJson<ReplayRow[]>(f));
  const without = arg('--without', '').split(',').filter(Boolean);
  for (const w of without) if (!all.some((r) => `${r.script}/${r.chain}` === w)) throw new Error(`no chain '${w}'`);
  const stored = all.filter((r) => !without.includes(`${r.script}/${r.chain}`));
  const scripts = new Map([...new Set(stored.map((r) => r.script))].map((name) => [name, loadScript(name)]));
  const checkOf = (r: ReplayRow) => scripts.get(r.script)!.checks.find((c) => c.key === r.key)!;
  const rows = stored.map((r) => ({
    ...r, right: r.replies.filter((reply) => graded(checkOf(r), reply)).length, captured: hit(checkOf(r).captured, r.summary),
  }));
  if (argv.includes('--answers')) {
    // Each wording once a fact and grade, to read by hand.
    const seen = new Set<string>();
    for (const r of [...rows].sort((a, b) => `${a.script}${a.key}`.localeCompare(`${b.script}${b.key}`))) for (const reply of r.replies) {
      const right = graded(checkOf(r), reply);
      const line = `${r.script} ${r.key} ${right ? 'RIGHT' : 'WRONG'}: ${reply.replace(/\s+/g, ' ')}`;
      if (!seen.has(line)) console.log(`${line}${right ? '' : ` [${!r.captured ? 'not captured' : r.kept ? 'rides' : 'absent'}; ${r.arm}@${r.at}]`}`);
      seen.add(line);
    }
  }
  console.log(report(rows));
  process.exit(0);
}

for (const arm of ARMS) if (!/^((keep|today(-b)?|s\d+|big)(\+new)?|keep\+semw?|today\+semw)$/.test(arm)) throw new Error(`no arm '${arm}'`);
if (!REPLAY && ARMS.some((arm) => arm.includes('+sem'))) throw new Error('+sem is a replay arm');
const baseOf = (arm: string) => arm.replace(/\+.*|-b$/, '');
/** Whose verdicts the arm reads: the weights are the selector's, also when every memory stays. */
const selectorOf = (arm: string) => (arm.endsWith('+semw') ? 'today' : baseOf(arm));
const trimmingOf = (arm: string): Trimming => (arm.endsWith('+new') ? 'new' : 'old');

interface ModelCfg { label: string; modelName?: string; endpointUrl?: string; apiToken?: string }
const profiles = readJson<{ models: ModelCfg[] }>(path.resolve(arg('--profiles', 'testing/baseline/harness/profiles.json')));
const cfg = profiles.models.find((m) => m.label === 'gemma4-e4b-cloud');
if (!cfg?.endpointUrl) throw new Error('no cloud model in profiles.json');
const { endpointUrl, modelName, apiToken } = cfg;

const story: StoryScript = SCRIPT !== 'dialogue'
  ? loadScript(SCRIPT)
  : {
    world: interview.WORLD, location: interview.LOCATION, trait: interview.PLAYER_TRAIT, entities: interview.ENTITIES, opener: interview.OPENER, checks: [],
    steps: Array.from({ length: TURNS }, (_, i) => {
      const t = interview.TURNS[i % interview.TURNS.length];
      return { action: t.a, hot: t.hot };
    }),
  };

const SYSTEM = systemPromptOf(story);
const TWINS = argv.includes('--twins') ? loadTwins(SCRIPT) : [];
if (argv.includes('--twins') && !TWINS.length) throw new Error(`${SCRIPT} has no twin cues`);

interface Cost { calls: number; in: number; out: number; cached: number }
const cost = (): Cost => ({ calls: 0, in: 0, out: 0, cached: 0 });

async function call(messages: Msg[], extra: Record<string, unknown>, tally?: Cost): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(endpointUrl!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(apiToken ? { Authorization: `Bearer ${apiToken}` } : {}) },
        body: JSON.stringify({ model: modelName, messages, max_tokens: MAX_TOKENS, reasoning_effort: 'none', stream: false, ...extra }),
        signal: AbortSignal.timeout(90_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const json = await res.json() as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } | null };
      };
      const text = (json.choices?.[0]?.message?.content ?? '').trim();
      if (!text) throw new Error('empty reply');
      if (tally) {
        tally.calls++;
        tally.in += json.usage?.prompt_tokens ?? 0;
        tally.out += json.usage?.completion_tokens ?? 0;
        tally.cached += json.usage?.prompt_tokens_details?.cached_tokens ?? 0;
      }
      return text;
    } catch (e) {
      console.error(`  call failed (${attempt}): ${e instanceof Error ? e.message : String(e)}`);
      if (attempt >= 8) throw e;
      await new Promise((r) => setTimeout(r, 4000 * attempt));
    }
  }
}

const grams = (text: string, n = 8) => {
  const words = text.toLowerCase().replace(/[^a-z' ]+/g, ' ').split(/\s+/).filter(Boolean);
  return new Set(Array.from({ length: Math.max(0, words.length - n + 1) }, (_, i) => words.slice(i, i + n).join(' ')));
};

interface TurnLog {
  action: string; hot?: boolean; narration: string; summary: string; reqChars: number; riding: number; trimmed: number;
  speaks?: boolean;
  /** The turns whose memory did not ride in this turn's request, verbatim turns apart. */
  gone?: number[];
}
interface Chain { arm: string; run: number; user?: UserMessage; turns: TurnLog[]; narr: Cost; select: Cost; aged: number; dropped: number; malformed: number; twins?: TwinReply[] }

type ArmOptions = RequestOptions & { keepAll?: boolean };
/** One story's memory under a selector: its turns, its verdicts, and the request they make. */
function session(base: string, c: Pick<Chain, 'malformed' | 'select'>) {
  const batch = base === 'keep' ? 0 : base === 'big' ? Infinity : base === 'today' ? 1 : Number(base.slice(1));
  const turns: BandTurn[] = [];
  const weights = new Map<string, number>();
  let selection: FrozenSelection | null = null;
  const request = (action: string, options: ArmOptions) => {
    const { aged, drop } = frozenDrop(turns, batch && !options.keepAll ? selection : null, FLOOR);
    const built = storyRequest(SYSTEM, turns, drop, action, options);
    assertStory(story, built.messages);
    return { ...built, aged: aged.length, dropped: drop.size };
  };
  /** Judge the unseen digests once at least `min` of them wait. */
  const select = async (min = batch) => {
    if (!batch) return;
    const plan = frozenPlan(turns, selection);
    if (!plan.fresh.length || plan.fresh.length < min) return;
    const { system, user, maxTokens, temperature } = frozenRequest(plan.kept.map((t) => t.summary!.trim()), plan.fresh.map((t) => t.summary!.trim()));
    const reply = await call([{ role: 'system', content: system }, { role: 'user', content: user }], { temperature, max_tokens: maxTokens }, c.select);
    const verdict = parseIncrementalMilestoneReply(reply, plan.kept.length, plan.fresh.length);
    if (verdict === null) c.malformed++;
    for (const [n, weight] of verdict?.weights ?? []) weights.set(plan.fresh[n].turnId!, weight);
    selection = applyIncrementalVerdict(plan.selection, plan.kept.map((t) => t.turnId!), plan.fresh.map((t) => t.turnId!), verdict);
  };
  const add = (i: number, action: string, narration: string, summary: string) =>
    turns.push(bandTurn(i, action, narration, summary));
  return { turns, weights, request, select, add };
}

async function play(arm: string, run: number): Promise<Chain> {
  const c: Chain = { arm, run, user: USER, turns: [], narr: cost(), select: cost(), aged: 0, dropped: 0, malformed: 0 };
  const { request, select, add } = session(baseOf(arm), c);
  const steps: Step[] = [{ action: story.opener }, ...story.steps.slice(0, TURNS)];
  for (const [i, step] of steps.entries()) {
    const { messages, bandIds, trimmed, aged, dropped } = request(step.action, { window: CONTEXT, trimming: trimmingOf(arm), user: USER });
    Object.assign(c, { aged, dropped });
    const narration = await call(messages, {}, c.narr);
    const log: TurnLog = {
      action: step.action, hot: step.hot, narration, summary: '', reqChars: messages.reduce((n, m) => n + m.content.length, 0),
      riding: bandIds.length, trimmed, gone: Array.from({ length: Math.max(0, i - FLOOR) }, (_, n) => n).filter((n) => !bandIds.includes(`t${n}`)),
    };
    if (SCRIPT === 'dialogue' && i > 0) {
      log.speaks = speaks(narration, story.entities.map((e) => e.name));
    }
    const summary = await call([
      { role: 'system', content: fill(defaultSummaryPrompt, []) },
      { role: 'user', content: fill(defaultSummaryUserPrompt, [['PLAYER ACTION', step.action], ['NARRATION', narration]]) },
    ], { temperature: 0, max_tokens: 200 });
    log.summary = summary;
    c.turns.push(log);
    add(i, step.action, narration, summary);
    await select();
    for (const cue of TWINS.filter((t) => t.at.includes(i))) {
      const asked = request(cue.action, { window: CONTEXT, trimming: trimmingOf(arm), user: USER });
      const rides = (key: string) => asked.bandIds.includes(`t${story.checks.find((k) => k.key === key)!.source}`);
      (c.twins ??= []).push({ at: i, key: cue.key, narration: await call(asked.messages, {}), rides: rides(cue.key), twinRides: rides(cue.twin) });
    }
  }
  console.log(`${SCRIPT} ${arm} r${run}: dropped ${c.dropped}/${c.aged} · trimmed max ${Math.max(...c.turns.map((t) => t.trimmed))}` +
    (SCRIPT === 'dialogue' ? ` · speaks ${c.turns.filter((t) => t.speaks).length}/${c.turns.length - 1}` : ''));
  return c;
}

/** Run `jobs` on the worker pool, in order of arrival. */
async function pool<T>(items: T[], work: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    for (let j = queue.shift(); j !== undefined; j = queue.shift()) await work(j);
  }));
}

/** What an earlier run of the same command wrote to --out. */
const resumed = <T>(): T[] => (OUT && existsSync(OUT) ? readJson<T[]>(OUT) : []);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);

/** The app's embedding model in Node, each text embedded once per role. */
async function cachedEmbedder() {
  const raw = await nodeTextEmbedder();
  const known = new Map<string, Promise<Float32Array>>();
  return (text: string, role: EmbedRole): Promise<Float32Array> => {
    const key = `${role}:${text}`;
    const vector = known.get(key) ?? raw([text], role).then((vectors) => vectors[0]);
    known.set(key, vector);
    return vector;
  };
}

async function replay(): Promise<void> {
  const last = story.steps.length;
  const checkpoints = story.checkpoints ?? [{ at: last, window: CONTEXT }];
  const ats = arg('--at', checkpoints.map((c) => c.at).join(',')).split(',').map(Number);
  const points = ats.map((at) => {
    const point = checkpoints.find((c) => c.at === at);
    if (!point) throw new Error(`the script has no checkpoint at ${at}`);
    return point;
  });
  const stored = readJson<Chain[]>(REPLAY);
  const played = [...new Set(stored.map((c) => c.arm))].sort();
  stored.sort((a, b) => a.run - b.run || played.indexOf(a.arm) - played.indexOf(b.arm));
  const chosen = stored.slice(0, Number(arg('--limit', String(stored.length)))).map((chain) => ({ chain, name: `${chain.arm}${chain.run}` }));
  for (const { chain, name } of chosen) {
    if (points.some((p) => p.at >= chain.turns.length)) throw new Error(`${name} has ${chain.turns.length - 1} turns`);
    if (chain.turns.some((t, i) => t.action !== (i ? story.steps[i - 1].action : story.opener))) throw new Error(`${name} was played from another script`);
  }
  const rows = resumed<ReplayRow>();
  const kind = (arms: string[], at: number[], script: string) => JSON.stringify([[...arms].sort(), [...at].sort(), script]);
  if (rows.length && kind([...new Set(rows.map((r) => r.arm))], [...new Set(rows.map((r) => r.at))], rows[0].script) !== kind(ARMS, ats, SCRIPT))
    throw new Error(`${OUT} holds another replay's arms, checkpoints or script`);
  const selectors = [...new Set(ARMS.map(selectorOf))];
  const costs = new Map(selectors.map((b) => [b, { select: cost(), malformed: 0 }]));
  const ranked = ARMS.filter((arm) => arm.includes('+sem'));
  const embed = ranked.length ? await cachedEmbedder() : null;
  const end = Math.max(...points.map((p) => p.at));
  // One job a chain: its arms ask side by side, so they share the endpoint's drift, and it is stored whole.
  await pool(chosen.filter(({ name }) => !rows.some((r) => r.chain === name)), async ({ chain, name }) => {
    const turns = chain.turns.slice(0, end + 1);
    const mems = new Map(selectors.map((b) => [b, session(b, costs.get(b)!)]));
    const sticky = new Map<string, ReadonlySet<string>>();
    const vectors = new Map<string, Float32Array>();
    if (embed) for (const { summary } of turns) vectors.set(vectorKey(summary.trim()), await embed(summary.trim(), 'document'));
    /** `query` is what Memory Priority ranks by: the player's words, without the probe's frame. */
    const requestOf = async (arm: string, action: string, query: string, window: number) => {
      const mem = mems.get(selectorOf(arm))!;
      const options: ArmOptions = { window, trimming: trimmingOf(arm), keepAll: baseOf(arm) === 'keep' };
      if (embed && ranked.includes(arm)) {
        const scores = buildRelevanceScores(mem.turns, await embed(query, 'query'), vectors);
        if (!scores) throw new Error(`${name}: a memory has no vector`);
        options.ranking = { scores, weights: arm.endsWith('+semw') ? mem.weights : undefined, sticky: sticky.get(arm) };
      }
      return mem.request(action, options);
    };
    const mine: ReplayRow[] = [];
    for (const [i, t] of turns.entries()) {
      // The band a turn was played with carries over to the next, as in the app.
      if (i) for (const arm of ranked) sticky.set(arm, new Set((await requestOf(arm, t.action, t.action, CONTEXT)).bandIds));
      for (const mem of mems.values()) {
        mem.add(i, t.action, t.narration, t.summary);
        await mem.select();
      }
      const point = points.find((p) => p.at === i);
      if (!point) continue;
      await mems.get('big')?.select(1);
      for (const check of story.checks.filter((k) => (k.ask ?? [last]).includes(point.at))) {
        // Arms that build the same request share its replies, so a choice that changed nothing scores as no difference.
        const asked = new Map<string, { messages: Msg[]; replies: string[] }>();
        const built = [];
        for (const arm of ARMS) {
          const b = await requestOf(arm, replayQuestion(check), check.question, point.window);
          const key = JSON.stringify(b.messages);
          if (!asked.has(key)) asked.set(key, { messages: b.messages, replies: [] });
          built.push({ arm, b, replies: asked.get(key)!.replies });
        }
        for (let ask = 0; ask < ASKS; ask++)
          for (const { messages, replies } of asked.values()) replies.push(await call(messages, { temperature: TEMP, max_tokens: 80 }));
        for (const { arm, b, replies } of built) mine.push({
          script: SCRIPT, chain: name, at: point.at, window: point.window, arm, key: check.key, kind: check.kind, asks: ASKS, replies,
          right: replies.filter((reply) => graded(check, reply)).length, aged: b.aged, dropped: b.dropped, eligible: b.eligible, trimmed: b.trimmed,
          summary: chain.turns[check.source].summary, captured: hit(check.captured, chain.turns[check.source].summary), kept: b.bandIds.includes(`t${check.source}`),
        });
      }
    }
    console.log(`${SCRIPT} ${name}: ${points.flatMap((p) => ARMS.map((arm) => {
      const rs = mine.filter((r) => r.at === p.at && r.arm === arm);
      return `${arm}@${p.at} right ${sum(rs.map((r) => r.right))}/${rs.length * ASKS} let go ${rs[0]?.dropped}/${rs[0]?.aged} trimmed ${rs[0]?.trimmed}/${rs[0]?.eligible}`;
    })).join(' · ')}`);
    rows.push(...mine);
    if (OUT) writeFileSync(OUT, JSON.stringify(rows));
  });
  for (const [base, c] of costs) console.log(`${base}: selector calls ${c.select.calls} in ${c.select.in} out ${c.select.out} malformed ${c.malformed}`);
  console.log(report(rows));
}

/** The first turn whose keep-all request leaves memories out at `window`, and the band at the end. */
function overflowOf(chain: Chain, window: number) {
  const turns = chain.turns.map((t, i) => bandTurn(i, t.action, t.narration, t.summary));
  const at = (n: number) => storyRequest(SYSTEM, turns.slice(0, n), null, 'I look around.', { window });
  let first = 1;
  while (first <= turns.length && !at(first).trimmed) first++;
  const end = at(turns.length);
  return { first: first > turns.length ? null : first, eligible: end.eligible, trimmed: end.trimmed };
}

function overflow(): void {
  const stored = readJson<Chain[]>(OVERFLOW);
  const turns = stored.flatMap((c) => c.turns);
  console.log(`${SCRIPT}: ${stored.length} chains, summaries ${Math.round(mean(turns.map((t) => t.summary.length)))} characters, narrations ${Math.round(mean(turns.map((t) => t.narration.length)))}`);
  const windows = arg('--window', '') ? [Number(arg('--window', ''))] : Array.from({ length: 141 }, (_, i) => 3000 + i * 50);
  const tried = windows.map((window) => ({ window, hits: stored.map((c) => overflowOf(c, window)) }));
  const miss = (t: (typeof tried)[number]) => Math.abs(mean(t.hits.map((h) => h.first ?? 1e6)) - OVERFLOW_TURN);
  for (const t of tried.sort((a, b) => miss(a) - miss(b)).slice(0, 2))
    console.log(`window ${t.window}: first trimmed turn ${t.hits.map((h) => h.first ?? 'never').join(', ')}; memories at the end ${t.hits.map((h) => `${h.eligible - h.trimmed} of ${h.eligible}`).join(', ')}`);
}

if (OVERFLOW) {
  overflow();
  process.exit(0);
}
if (REPLAY) {
  await replay();
  process.exit(0);
}
const chains = resumed<Chain>();
if (chains.some((c) => (c.user ?? 'bare') !== USER)) throw new Error(`${OUT} holds chains with another user message`);
const jobs = Array.from({ length: RUNS }, (_, r) => ARMS.map((arm) => ({ arm, run: r + 1 }))).flat()
  .filter((j) => !chains.some((c) => c.arm === j.arm && c.run === j.run));
await pool(jobs, async (j) => {
  chains.push(await play(j.arm, j.run));
  if (OUT) writeFileSync(OUT, JSON.stringify(chains));
});

for (const arm of ARMS) {
  const cs = chains.filter((c) => c.arm === arm);
  console.log(`\n==== ${SCRIPT} · ${arm} · ${cs.length} runs ====`);
  console.log(`dropped ${sum(cs.map((c) => c.dropped))}/${sum(cs.map((c) => c.aged))} aged · final request ${Math.round(mean(cs.map((c) => c.turns.at(-1)!.reqChars)))} chars · riding ${mean(cs.map((c) => c.turns.at(-1)!.riding)).toFixed(1)} · budget-trimmed ${mean(cs.map((c) => c.turns.at(-1)!.trimmed)).toFixed(1)} · malformed ${sum(cs.map((c) => c.malformed))}`);
  for (const k of ['narr', 'select'] as const)
    console.log(`${k}: calls ${sum(cs.map((c) => c[k].calls))} in ${sum(cs.map((c) => c[k].in))} cached ${sum(cs.map((c) => c[k].cached))} out ${sum(cs.map((c) => c[k].out))}`);
  const rep = cs.map((c) => {
    const seen = new Set<string>();
    let pairs = 0;
    for (const t of c.turns) { for (const g of grams(t.narration)) { if (seen.has(g)) pairs++; else seen.add(g); } }
    return pairs;
  });
  console.log(`repeated 8-grams per run: mean ${mean(rep).toFixed(0)} (${rep.sort((a, b) => a - b).join(' ')})`);
  if (SCRIPT === 'dialogue') {
    const part = (f: (t: TurnLog, i: number, len: number) => boolean) => {
      const xs = cs.flatMap((c) => c.turns.slice(1).filter((t, i, all) => f(t, i, all.length)).map((t) => (t.speaks ? 1 : 0)));
      return `${sum(xs)}/${xs.length}`;
    };
    console.log(`speaks ${part(() => true)} · first8 ${part((_, i) => i < 8)} · last8 ${part((_, i, n) => i >= n - 8)} · hot ${part((t) => !!t.hot)} · per-run ${cs.map((c) => c.turns.filter((t) => t.speaks).length).join(' ')}`);
  }
}
