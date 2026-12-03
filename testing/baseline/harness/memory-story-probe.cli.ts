// Memory story probe: what the memory selector does to a whole story, not to its label list.
//
// Plays narration-only chains through the app's own digest band (buildBandedHistory) and a frozen copy of the selector.
// Arms, interleaved over one worker pool so they share the endpoint's drift:
//   keep   no selector: every digest rides
//   today  the selector as of memory-frozen-selector.ts, one digest per request
//   s4     the same selector, four digests per request
//   big    one selection over the whole story at its end (replay only)
// `+new` on an arm (keep+new, today+new) trims the way the candidate does: unpinned memories leave first, oldest first,
// then the oldest pins, and the opening last. An arm without it trims as the app does today.
//
// Scripts:
//   facts      memory-story-script.json: facts planted early, asked for directly 10-40 turns later
//   orbital, harbor, court   memory-story-<name>.json: 110 turns, written blind to the prompts, the notes and the results
//   dialogue   charged-interview-corpus.mjs, cycled to --turns: strict NPC speech, as dialogue-hold scores it
//
// play      Writes the chains to --out after each one; a rerun skips the chains it holds. --turns cuts a script short.
// replay    --replay <chains> plays nothing new: every arm selects over the same stored turns, so the memory choice is the
//           only difference. At each of the script's checkpoints, or --at, each question is asked --asks times at --temp,
//           outside the story and with no "not stated" hint. A check is graded by its source turn: captured (its summary
//           holds the fact), kept (that memory rides), right (patterns, so no judge runs). Rows go to --out after each chain.
// overflow  --overflow <chains> [--window n]: the first turn each chain's keep-all band is trimmed, and the band at the
//           end. Without --window, the two windows that overflow nearest turn 60. No calls.
// report    --report rows.json[,rows.json] grades the stored replies again and prints the tables; --answers lists the
//           replies to read by hand. No calls.
//
// Usage: npx vite-node testing/baseline/harness/memory-story-probe.cli.ts -- [--script facts|orbital|harbor|court|dialogue]
//        [--arms keep,today] [--runs 8] [--turns 50] [--workers 6] [--out path]
//        [--replay chains.json] [--at 50,110] [--asks 2] [--temp 0.7]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultSummaryPrompt, defaultSummaryUserPrompt } from '@/components/game/GamePrompts';
import type { BandTurn } from '@/lib/turnBanding';
import * as interview from './charged-interview-corpus.mjs';
import {
  applyIncrementalVerdict, frozenDrop, frozenPlan, frozenRequest, parseIncrementalMilestoneReply, type FrozenSelection,
} from './memory-frozen-selector';
import {
  CONTEXT, FLOOR, MAX_TOKENS, assertStory, bandTurn, fill, graded, hit, loadScript, replayQuestion, storyRequest, systemPromptOf,
  type Msg, type Step, type StoryScript, type Trimming,
} from './memory-story';
import { report, type ReplayRow } from './memory-story-report';
import { splitQuotes } from './speech-attrib.mjs';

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
/** The turn a long story's band should first overflow. */
const OVERFLOW_TURN = 60;

const readJson = <T>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T;
if (REPORT) {
  const stored = REPORT.split(',').flatMap((f) => readJson<ReplayRow[]>(f));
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

for (const arm of ARMS) if (!/^(keep|today|s\d+|big)(\+new)?$/.test(arm)) throw new Error(`no arm '${arm}'`);
const baseOf = (arm: string) => arm.replace('+new', '');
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
}
interface Chain { arm: string; run: number; turns: TurnLog[]; narr: Cost; select: Cost; aged: number; dropped: number; malformed: number }

/** One story's memory under a selector: its turns, its verdicts, and the request they make. */
function session(base: string, c: Pick<Chain, 'malformed' | 'select'>) {
  const batch = base === 'keep' ? 0 : base === 'big' ? Infinity : base === 'today' ? 1 : Number(base.slice(1));
  const turns: BandTurn[] = [];
  let selection: FrozenSelection | null = null;
  const request = (action: string, window: number, trimming: Trimming) => {
    const { aged, drop } = frozenDrop(turns, batch ? selection : null, FLOOR);
    const built = storyRequest(SYSTEM, turns, drop, action, { window, trimming });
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
    selection = applyIncrementalVerdict(plan.selection, plan.kept.map((t) => t.turnId!), plan.fresh.map((t) => t.turnId!), verdict);
  };
  const add = (i: number, action: string, narration: string, summary: string) =>
    turns.push(bandTurn(i, action, narration, summary));
  return { request, select, add };
}

async function play(arm: string, run: number): Promise<Chain> {
  const c: Chain = { arm, run, turns: [], narr: cost(), select: cost(), aged: 0, dropped: 0, malformed: 0 };
  const { request, select, add } = session(baseOf(arm), c);
  const steps: Step[] = [{ action: story.opener }, ...story.steps.slice(0, TURNS)];
  for (const [i, step] of steps.entries()) {
    const { messages, bandIds, trimmed, aged, dropped } = request(step.action, CONTEXT, trimmingOf(arm));
    Object.assign(c, { aged, dropped });
    const narration = await call(messages, {}, c.narr);
    const log: TurnLog = {
      action: step.action, hot: step.hot, narration, summary: '', reqChars: messages.reduce((n, m) => n + m.content.length, 0),
      riding: bandIds.length, trimmed,
    };
    if (SCRIPT === 'dialogue' && i > 0) {
      const npc = splitQuotes(narration, story.entities.map((e) => e.name)).npc as string[];
      const sentences = npc.flatMap((q) => q.split(/(?<=[.!?…])\s+/)).filter((s) => /[.!?…]["'”’]?$/.test(s) || s.split(/\s+/).length >= 4);
      log.speaks = sentences.length >= 2 && /^\s*YES/i.test(await call([{ role: 'user', content:
        `The player just said or did: "${step.action}"\n\nA story character then spoke these lines:\n${npc.map((q) => `"${q}"`).join('\n')}\n\nDo the character's lines engage with what the player just asked or said - answering it, reacting to it, or building on it? Reply with exactly YES or NO.` }],
      { temperature: 0, max_tokens: 5 }));
    }
    const summary = await call([
      { role: 'system', content: fill(defaultSummaryPrompt, []) },
      { role: 'user', content: fill(defaultSummaryUserPrompt, [['PLAYER ACTION', step.action], ['NARRATION', narration]]) },
    ], { temperature: 0, max_tokens: 200 });
    log.summary = summary;
    c.turns.push(log);
    add(i, step.action, narration, summary);
    await select();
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
  const chosen = stored.slice(0, Number(arg('--limit', String(stored.length)))).map((chain) => ({ chain, name: `${chain.arm}${chain.run}` }));
  for (const { chain, name } of chosen) {
    if (points.some((p) => p.at >= chain.turns.length)) throw new Error(`${name} has ${chain.turns.length - 1} turns`);
    if (chain.turns.some((t, i) => t.action !== (i ? story.steps[i - 1].action : story.opener))) throw new Error(`${name} was played from another script`);
  }
  const rows = resumed<ReplayRow>();
  const kind = (arms: string[], at: number[], script: string) => JSON.stringify([[...arms].sort(), [...at].sort(), script]);
  if (rows.length && kind([...new Set(rows.map((r) => r.arm))], [...new Set(rows.map((r) => r.at))], rows[0].script) !== kind(ARMS, ats, SCRIPT))
    throw new Error(`${OUT} holds another replay's arms, checkpoints or script`);
  const bases = [...new Set(ARMS.map(baseOf))];
  const costs = new Map(bases.map((b) => [b, { select: cost(), malformed: 0 }]));
  const work = chosen.filter(({ name }) => !rows.some((r) => r.chain === name)).flatMap((c) => bases.map((base) => ({ ...c, base })));
  const waiting = new Map<string, ReplayRow[][]>();
  await pool(work, async ({ base, chain, name }) => {
    const mem = session(base, costs.get(base)!);
    const arms = ARMS.filter((a) => baseOf(a) === base);
    const mine: ReplayRow[] = [];
    for (const [i, t] of chain.turns.entries()) {
      mem.add(i, t.action, t.narration, t.summary);
      await mem.select();
      const point = points.find((p) => p.at === i);
      if (!point) continue;
      if (base === 'big') await mem.select(1);
      // Arms that build the same request share its replies, so trimming that did nothing scores as no difference.
      const asked = new Map<string, string[]>();
      for (const check of story.checks.filter((k) => (k.ask ?? [last]).includes(point.at))) for (const arm of arms) {
        const { messages, bandIds, aged, dropped, eligible, trimmed } = mem.request(replayQuestion(check), point.window, trimmingOf(arm));
        const sameRequest = JSON.stringify(messages);
        const replies = asked.get(sameRequest) ?? [];
        while (replies.length < ASKS) replies.push(await call(messages, { temperature: TEMP, max_tokens: 80 }));
        asked.set(sameRequest, replies);
        mine.push({
          script: SCRIPT, chain: name, at: point.at, window: point.window, arm, key: check.key, kind: check.kind, asks: ASKS, replies,
          right: replies.filter((reply) => graded(check, reply)).length, aged, dropped, eligible, trimmed,
          summary: chain.turns[check.source].summary, captured: hit(check.captured, chain.turns[check.source].summary), kept: bandIds.includes(`t${check.source}`),
        });
      }
    }
    console.log(`${SCRIPT} ${name}: ${points.flatMap((p) => arms.map((arm) => {
      const rs = mine.filter((r) => r.at === p.at && r.arm === arm);
      return `${arm}@${p.at} right ${sum(rs.map((r) => r.right))}/${rs.length * ASKS} let go ${rs[0]?.dropped}/${rs[0]?.aged} trimmed ${rs[0]?.trimmed}/${rs[0]?.eligible}`;
    })).join(' · ')}`);
    // A chain is stored whole, so a rerun never pairs two runs' arms.
    const done = [...(waiting.get(name) ?? []), mine];
    waiting.set(name, done);
    if (done.length < bases.length) return;
    rows.push(...done.flat());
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
