// Memory story probe — what the memory selector does to a whole story, not to its label list.
//
// Plays narration-only chains through the app's own digest band (buildBandedHistory) and selector code.
// Arms, interleaved over one worker pool so they share the endpoint's drift:
//   keep   no selector: every digest rides
//   s1     the shipped selector, one digest per request
//   s4     the shipped selector, four digests per request
//
// Scripts:
//   facts      memory-story-script.json: facts planted early, asked for directly 10-40 turns later
//   dialogue   charged-interview-corpus.mjs, cycled to --turns: strict NPC speech, as dialogue-hold scores it
//
// Per check, asked outside the story on the final request (the reply is not part of the chain):
// `present` (the fact's words are in the request) and `right` (the answer matches `accept` and not
// `reject`). Patterns grade both, so no judge runs. present=no is a memory loss; present=yes and right=no
// is the model failing to use it.
//
// --replay <path> takes the chains a facts run wrote with --out and plays nothing new: every arm selects over
// the same stored turns, so the memory choice is the only difference. Arms there also take `big`, one
// selection over the whole story at its end. Each question is asked --asks times at --temp, and each check
// is graded by its source turn: captured (its digest holds the fact), kept (the digest rides), right.
//
// Usage: npx vite-node testing/baseline/harness/memory-story-probe.cli.ts -- [--script facts|dialogue]
//        [--arms keep,s1,s4] [--runs 8] [--turns 50] [--workers 6] [--out path]
//        [--replay chains.json] [--asks 5] [--temp 0.7]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  defaultSystemPrompt, defaultSummaryPrompt, defaultSummaryUserPrompt, defaultMilestoneSelectPrompt, defaultRecapUserPrompt,
} from '@/components/game/GamePrompts';
import { planMilestone } from '@/lib/backgroundPassQueue/backgroundPassQueue';
import {
  agedMilestoneCandidates, applyIncrementalVerdict, milestoneMomentValues, milestoneReplyFormat,
  parseIncrementalMilestoneReply, resolveMilestoneDrop,
} from '@/lib/milestoneMemory';
import { buildBandedHistory, type BandTurn } from '@/lib/turnBanding';
import { estimateTokens } from '@/lib/memoryUtils';
import { splitQuotes } from './speech-attrib.mjs';
import * as interview from './charged-interview-corpus.mjs';

const argv = process.argv.slice(2);
const arg = (flag: string, fallback: string) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : fallback; };
const SCRIPT = arg('--script', 'facts');
const ARMS = arg('--arms', 'keep,s1,s4').split(',');
const RUNS = Number(arg('--runs', '8'));
const WORKERS = Number(arg('--workers', '6'));
const TURNS = Number(arg('--turns', '50'));
const OUT = arg('--out', '');
const REPLAY = arg('--replay', '');
const ASKS = Number(arg('--asks', '5'));
const TEMP = Number(arg('--temp', '0.7'));
const FLOOR = 4;
const CONTEXT = 10_000;
const MAX_TOKENS = 500;

const HARNESS = path.resolve('testing/baseline/harness');
interface ModelCfg { label: string; modelName?: string; endpointUrl?: string; apiToken?: string }
const profiles = JSON.parse(readFileSync(path.join(HARNESS, 'profiles.json'), 'utf8')) as { models: ModelCfg[] };
const cfg = profiles.models.find((m) => m.label === 'gemma4-e4b-cloud');
if (!cfg?.endpointUrl) throw new Error('no cloud model in profiles.json');
const { endpointUrl, modelName, apiToken } = cfg;

interface Check { key: string; question: string; present: string; accept: string; reject?: string; source: number; captured: string }
interface Step { action: string; hot?: boolean }
interface Story { world: string; location: string; trait: string; entities: Array<{ name: string; type: string; description: string }>; opener: string; steps: Step[]; checks: Check[] }
const story: Story = SCRIPT === 'facts'
  ? (JSON.parse(readFileSync(path.join(HARNESS, 'memory-story-script.json'), 'utf8')) as Story)
  : {
    world: interview.WORLD, location: interview.LOCATION, trait: interview.PLAYER_TRAIT, entities: interview.ENTITIES, opener: interview.OPENER, checks: [],
    steps: Array.from({ length: TURNS }, (_, i) => {
      const t = interview.TURNS[i % interview.TURNS.length];
      return { action: t.a, hot: t.hot };
    }),
  };

const entMd = story.entities.map((e) => `- **${e.name}** (${e.type}): ${e.description}`).join('\n');
/** Values by chip: the exact chip, or its name and first options. A chip's header and lead-in ride with its value. */
const FILL: Array<[string, string]> = [
  ['LENGTH GUIDANCE', 'Write at most 4 short paragraphs.'],
  ['WORLD DESCRIPTION', story.world],
  ['PERSONA|norange', story.trait],
  ['LOCATION|markdown', `- **name:** ${story.location}`],
  ['ENTITIES|norange', entMd],
  ['LANGUAGE', 'English'],
];
/** The shipped template with the story filled in; a chip with no value here leaves nothing. */
const fill = (template: string, values: Array<[string, string]>) =>
  template.replace(/<([A-Z][A-Z ]+(?:\|[^>]*)?)>/g, (_, chip: string) => {
    const value = values.find(([key]) => chip === key || chip.startsWith(`${key}|`) || chip.startsWith(`${key}.`))?.[1];
    if (!value) return '';
    const opt = (name: string) => (chip.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? '');
    const header = opt('header');
    return `${header ? `## ${header}\n` : ''}${opt('pre')}${value}${opt('post')}`;
  }).replace(/\n{3,}/g, '\n\n');
const SYSTEM = fill(defaultSystemPrompt, FILL);
for (const text of [story.world, story.trait, story.location, entMd])
  if (!SYSTEM.includes(text)) throw new Error(`the system prompt lost '${text.slice(0, 40)}'`);
const SELECTOR = fill(defaultMilestoneSelectPrompt, []);

type Msg = { role: string; content: string };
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
      if (attempt >= 5) throw e;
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
interface Graded { key: string; present: boolean; right: boolean; reply: string }
interface Chain { arm: string; run: number; turns: TurnLog[]; checks: Graded[]; narr: Cost; select: Cost; aged: number; dropped: number; malformed: number }

/** One story's memory under an arm: its turns, its verdicts, and the request they make. */
function session(arm: string, c: Pick<Chain, 'aged' | 'dropped' | 'malformed' | 'select'>) {
  const batch = arm === 'keep' ? 0 : arm === 'big' ? Infinity : Number(arm.slice(1));
  const turns: BandTurn[] = [];
  let selection: Parameters<typeof planMilestone>[1] = null;
  const request = (action: string) => {
    const aged = agedMilestoneCandidates(turns, FLOOR);
    const view = selection && {
      seen: new Set(selection.seen),
      selected: selection.selected === null ? null : new Set(selection.selected),
    };
    const drop = batch && aged.length ? resolveMilestoneDrop(aged, view, {}) : null;
    c.aged = aged.length;
    c.dropped = drop?.size ?? 0;
    const band = buildBandedHistory({
      turns, contextWindow: CONTEXT, promptTokens: estimateTokens(SYSTEM.length + action.length), maxTokens: MAX_TOKENS,
      verbatimFloor: FLOOR, keywords: [], actionEntities: [], rehydrateCap: 0, recapPrompt: defaultRecapUserPrompt, milestoneDrop: drop,
    });
    const messages: Msg[] = [
      { role: 'system', content: SYSTEM },
      ...band.messages.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: action },
    ];
    return { messages, bandIds: band.bandTurnIds, riding: band.bandTurnIds.length, aged: aged.length };
  };
  /** Judge the unseen digests once at least `min` of them wait. */
  const select = async (min = batch) => {
    if (!batch) return;
    const plan = planMilestone(turns, selection, {});
    if (!plan.fresh.length || plan.fresh.length < min) return;
    const kept = plan.kept.map((t) => t.summary!.trim());
    const fresh = plan.fresh.map((t) => t.summary!.trim());
    const v = milestoneMomentValues(kept, fresh);
    const user = `${v['<REMEMBERED MOMENTS>']}\n\n${v['<NEW MOMENTS>']}`.trim() + milestoneReplyFormat(kept.length > 0);
    const reply = await call([{ role: 'system', content: SELECTOR }, { role: 'user', content: user }], { temperature: 0, max_tokens: 300 }, c.select);
    const verdict = parseIncrementalMilestoneReply(reply, kept.length, fresh.length);
    if (verdict === null) c.malformed++;
    selection = applyIncrementalVerdict(plan.selection, plan.kept.map((t) => t.turnId!), plan.fresh.map((t) => t.turnId!), verdict);
  };
  const add = (i: number, action: string, narration: string, summary: string) =>
    turns.push({ index: i, turnId: `t${i}`, userMsg: { role: 'user', content: action }, gameText: narration, summary });
  return { request, select, add };
}

const hit = (pattern: string | undefined, text: string) => pattern !== undefined && new RegExp(pattern, 'i').test(text);
const graded = (check: Check, reply: string) =>
  hit(check.accept, reply) && !hit(check.reject, reply) && !hit('\\bnot (explicitly )?(state|specif|mention)', reply);

async function play(arm: string, run: number): Promise<Chain> {
  const c: Chain = { arm, run, turns: [], checks: [], narr: cost(), select: cost(), aged: 0, dropped: 0, malformed: 0 };
  const { request, select, add } = session(arm, c);
  const steps: Step[] = [{ action: story.opener }, ...story.steps];
  for (const [i, step] of steps.entries()) {
    const { messages, riding, aged } = request(step.action);
    const narration = await call(messages, {}, c.narr);
    const log: TurnLog = {
      action: step.action, hot: step.hot, narration, summary: '', reqChars: messages.reduce((n, m) => n + m.content.length, 0),
      riding, trimmed: aged - c.dropped - riding,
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
  for (const check of story.checks) {
    const { messages } = request(`Pause the story. Answer this question about it in one short sentence, only from what the story above says; if it does not say, answer "not stated". ${check.question}`);
    const reply = await call(messages, { temperature: 0, max_tokens: 80 });
    const history = messages.slice(1, -1).map((m) => m.content).join('\n');
    c.checks.push({ key: check.key, present: hit(check.present, history), right: graded(check, reply), reply });
  }
  console.log(`${arm} r${run}: dropped ${c.dropped}/${c.aged} · trimmed max ${Math.max(...c.turns.map((t) => t.trimmed))}` +
    (c.checks.length ? ` · present ${c.checks.filter((k) => k.present).length} right ${c.checks.filter((k) => k.right).length}/${c.checks.length}` : '') +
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

interface ReplayRow { arm: string; chain: number; from: string; key: string; captured: boolean; kept: boolean; right: number; asks: number; replies: string[]; dropped: number; aged: number }

async function replay(): Promise<void> {
  const stored = JSON.parse(readFileSync(REPLAY, 'utf8')) as Chain[];
  const rows: ReplayRow[] = [];
  const costs = new Map(ARMS.map((a) => [a, cost()]));
  const limit = Number(arg('--limit', String(stored.length)));
  const work = stored.slice(0, limit).flatMap((chain, n) => ARMS.map((arm) => ({ arm, chain, n })));
  await pool(work, async ({ arm, chain, n }) => {
    const c = { aged: 0, dropped: 0, malformed: 0, select: costs.get(arm)! };
    const mem = session(arm, c);
    for (const [i, t] of chain.turns.entries()) {
      mem.add(i, t.action, t.narration, t.summary);
      await mem.select();
    }
    if (arm === 'big') await mem.select(1);
    let total = 0;
    for (const check of story.checks) {
      const { messages, bandIds } = mem.request(`Pause the story. Answer this question about it in one short sentence, from what the story above says. ${check.question}`);
      const replies: string[] = [];
      for (let a = 0; a < ASKS; a++) replies.push(await call(messages, { temperature: TEMP, max_tokens: 80 }));
      const right = replies.filter((reply) => graded(check, reply)).length;
      total += right;
      rows.push({ arm, chain: n, from: `${chain.arm}${chain.run}`, key: check.key, right, asks: ASKS, replies, dropped: c.dropped, aged: c.aged,
        captured: hit(check.captured, chain.turns[check.source].summary), kept: bandIds.includes(`t${check.source}`) });
    }
    console.log(`${arm} ${chain.arm}${chain.run}: dropped ${c.dropped}/${c.aged} malformed ${c.malformed} right ${total}/${story.checks.length * ASKS}`);
  });
  if (OUT) writeFileSync(OUT, JSON.stringify(rows));
  for (const arm of ARMS) {
    const rs = rows.filter((r) => r.arm === arm);
    const asks = (f: (r: ReplayRow) => boolean) => `${rs.filter(f).reduce((n, r) => n + r.right, 0)}/${rs.filter(f).length * ASKS}`;
    const k = costs.get(arm)!;
    console.log(`\n==== replay · ${arm} ====\nright ${asks(() => true)} · captured and kept ${asks((r) => r.captured && r.kept)} · captured and dropped ${asks((r) => r.captured && !r.kept)} · not captured ${asks((r) => !r.captured)}`);
    console.log(`facts kept ${rs.filter((r) => r.captured && r.kept).length}/${rs.filter((r) => r.captured).length} · selector calls ${k.calls} in ${k.in} out ${k.out}`);
    for (const check of story.checks) {
      const ks = rs.filter((r) => r.key === check.key);
      console.log(`  ${check.key.padEnd(12)} kept ${ks.filter((r) => r.kept).length}/${ks.length} captured ${ks.filter((r) => r.captured).length} right ${ks.reduce((n, r) => n + r.right, 0)}/${ks.length * ASKS}`);
    }
  }
}

if (REPLAY) {
  await replay();
  process.exit(0);
}
const jobs = Array.from({ length: RUNS }, (_, r) => ARMS.map((arm) => ({ arm, run: r + 1 }))).flat();
const chains: Chain[] = [];
await pool(jobs, async (j) => { chains.push(await play(j.arm, j.run)); });
if (OUT) writeFileSync(OUT, JSON.stringify(chains));

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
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
  if (SCRIPT === 'facts') {
    const per = story.checks.map((s) => {
      const hits = cs.map((c) => c.checks.find((k) => k.key === s.key)!);
      return { key: s.key, present: hits.filter((h) => h.present).length, right: hits.filter((h) => h.right).length, n: hits.length };
    });
    const n = sum(per.map((p) => p.n));
    console.log(`TOTAL present ${sum(per.map((p) => p.present))}/${n} · right ${sum(per.map((p) => p.right))}/${n} · per-run right ${cs.map((c) => c.checks.filter((k) => k.right).length).join(' ')}`);
    for (const p of per) console.log(`  ${p.key.padEnd(12)} present ${p.present}/${p.n} right ${p.right}/${p.n}`);
  } else {
    const part = (f: (t: TurnLog, i: number, len: number) => boolean) => {
      const xs = cs.flatMap((c) => c.turns.slice(1).filter((t, i, all) => f(t, i, all.length)).map((t) => (t.speaks ? 1 : 0)));
      return `${sum(xs)}/${xs.length}`;
    };
    console.log(`speaks ${part(() => true)} · first8 ${part((_, i) => i < 8)} · last8 ${part((_, i, n) => i >= n - 8)} · hot ${part((t) => !!t.hot)} · per-run ${cs.map((c) => c.turns.filter((t) => t.speaks).length).join(' ')}`);
  }
}
