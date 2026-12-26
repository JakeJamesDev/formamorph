// Memory group probe: for each new memory, code picks the older memories closest to it in meaning and the model
// says which of them the new one ends or replaces. Everything else stays. Runs each story in order, so a retired
// memory leaves later groups. Never decides what is worth keeping.
//
// Marks: finished memories retired (higher), current facts lost and must-keeps retired (lower).
// milestone-fixture.json is for tuning a prompt; the held-out set and the long stories score it.
//
// Usage: npx vite-node testing/baseline/harness/memory-group-probe.cli.ts -- --set dev|heldout|long [--arms both,shots,pick,link]
//          [--runs 2] [--k 5] [--floor 0.55] [--turns 480] [--story noir] [--parallel 8] [--endpoint URL] [--model default]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { cosineSimilarity, EMBEDDING_MODEL_ID } from '@/lib/memoryRelevance';
import { contentHash } from '@/lib/contentHash';
import { nodeTextEmbedder } from './help-node-embedder';
import { loadLongScript, LONG_SCRIPTS } from './memory-long';
import { scriptTurns } from './memory-long-arms';
import { openRun, RUNS_DIR } from './runRecord.mjs';

const argv = process.argv.slice(2).filter((a) => a !== '--');
const arg = (flag: string, fallback: string) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : fallback; };
const SET = arg('--set', 'dev');
const RUNS = Number(arg('--runs', '2'));
const K = Number(arg('--k', '5'));
const TURNS = Number(arg('--turns', '480'));
const FLOOR = Number(arg('--floor', '0.55'));
const PARALLEL = Number(arg('--parallel', '8'));
const ONLY = arg('--story', '');
const ENDPOINT = arg('--endpoint', 'https://api.lyonade.net/v1/chat/completions');
const MODEL = arg('--model', 'default');

const RULES = `You keep the notes of an interactive story. A new note was just written. You also get older notes about similar things. Decide which older notes the new note makes OVER.

An older note is OVER when the new note:
- finishes what it left open: that same debt is repaid, that same promise is kept, that same task is done, that same borrowed thing is returned; or
- changes the fact it states: the same thing now has a different price, place, date, number, name or owner.

An older note STANDS when:
- it is about a different person, debt, promise or thing, even a very similar one;
- the new note only mentions it, repeats it or moves it one step along;
- it also states another fact that is still true.

When unsure, the older note STANDS.`;

interface Arm { description: string; maxTokens: number; system: string; agree?: string; shots?: Array<[string, string]>; parse: (reply: string, count: number) => Set<number> | null }
const ARMS: Record<string, Arm> = {
  pick: {
    description: 'One line that lists the numbers that are over',
    maxTokens: 40,
    system: `${RULES}\n\nReply with one line: "Over:" and the numbers of the older notes that are OVER, or "Over: none".`,
    parse: (reply, count) => {
      const line = reply.match(/over\s*:([^\n]*)/i)?.[1];
      return line === undefined ? null : new Set([...line.matchAll(/\d+/g)].map(Number).filter((n) => n >= 1 && n <= count));
    },
  },
};
const LINK = `You keep the notes of an interactive story. A new note was just written. You also get older notes about similar things.

Sometimes a new note settles or updates an older one:
- it settles an open matter: that debt is now repaid, that promise is now kept, that task is now done, that borrowed thing is now returned;
- it updates a fact: that same thing now has another price, place, date, number, name or owner.

Most new notes do neither. A new note that is only about the same person, place or thing settles and updates nothing. An older note that already tells how a matter ended has nothing left to settle. An older note about a similar but different debt, promise or thing is a separate matter.`;
const LINK_REPLY = `Reply with two lines:
Change: the open matter the new note settles or the fact it updates, in a few words, or "nothing"
Older note: the number of the older note that holds that open matter or old fact, or "none"`;
const parseLink = (reply: string, count: number) => {
  const line = reply.match(/older notes?\s*:([^\n]*)/i)?.[1];
  if (line === undefined) return null;
  if (/^\W*nothing\b/i.test(reply.match(/change\s*:([^\n]*)/i)?.[1] ?? '')) return new Set<number>();
  return new Set([...line.matchAll(/\d+/g)].map(Number).filter((n) => n >= 1 && n <= count));
};
ARMS.link = { description: 'Names the change first, then the older note it touches', maxTokens: 80, system: `${LINK}\n\n${LINK_REPLY}`, parse: parseLink };
const userText = (fresh: string, older: string[]) => `New note:\n${fresh}\n\nOlder notes:\n${older.map((t, n) => `${n + 1}. ${t}`).join('\n')}`;
// Worked examples: two that replace a note beside a look-alike, three that only touch the same person or thing.
const SHOTS: Array<[string, string]> = [
  [userText('You give Tomas back the six crowns you borrowed, and he tears up the slip.', ['You borrow six crowns from Tomas to pay the ferryman.', 'You borrow four crowns from Hanne and promise to pay her at harvest.', 'Tomas shows you his stall and sells you a rope.']), 'Change: the debt to Tomas is repaid\nOlder note: 1'],
  [userText('Hanne grumbles that money is short this year and pours you some cider.', ['You borrow four crowns from Hanne and promise to pay her at harvest.', 'Hanne tells you her son is hiding in the mill.']), 'Change: nothing\nOlder note: none'],
  [userText('The guard captain moves the gate closing to eight, since wolves were seen.', ['The guard captain asks you to look for his lost dog.', 'The town gate closes at ten each night.']), 'Change: the gate closing time\nOlder note: 2'],
  [userText('You walk past the mill and buy a loaf from the baker.', ['Hanne tells you her son is hiding in the mill.', 'You return the baker his cart, and he calls you a friend.']), 'Change: nothing\nOlder note: none'],
  [userText('The captain asks whether you have found any sign of his dog, and you say you will search the woods.', ['The guard captain asks you to look for his lost dog.', 'You reach the woods at dusk and make camp.']), 'Change: nothing\nOlder note: none'],
];
ARMS.shots = { ...ARMS.link, description: 'link with five worked examples', shots: SHOTS };
ARMS.both = { ...ARMS.shots, description: 'shots, then the pick prompt over the same group; only what both name is retired', agree: 'pick' };
const arms = arg('--arms', 'both').split(',');

interface Fact { key: string; kind: string; ask: number[]; captured: RegExp }
interface Story { name: string; texts: string[]; finished: number[]; mixed: number[]; must: number[]; facts: Fact[] }
interface Fixture { stories: Array<{ name: string; entries: Array<{ text: string; label: string; why: string; resolvedBy?: number }> }> }

function loadStories(): Story[] {
  if (SET === 'long') {
    const gold = JSON.parse(readFileSync(new URL('./memory-group-gold.json', import.meta.url), 'utf8')) as Record<'finished' | 'mixed', Record<string, number[]>>;
    return LONG_SCRIPTS.map((name) => {
      const script = loadLongScript(name);
      return {
        name, texts: scriptTurns(script).map((t) => t.summary!.trim()).slice(0, TURNS), finished: gold.finished[name], mixed: gold.mixed[name], must: [],
        facts: script.checks.map((c) => ({ key: c.key, kind: c.kind, ask: c.ask, captured: new RegExp(c.captured, 'i') })),
      };
    });
  }
  const file = SET === 'heldout' ? './milestone-fixture-heldout.json' : './milestone-fixture.json';
  const { stories } = JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8')) as Fixture;
  const at = (s: Fixture['stories'][number], test: (e: Fixture['stories'][number]['entries'][number]) => boolean) => s.entries.flatMap((e, i) => (test(e) ? [i] : []));
  return stories.map((s) => ({
    name: s.name, texts: s.entries.map((e) => e.text), mixed: [], facts: [],
    finished: at(s, (e) => e.resolvedBy !== undefined || (SET === 'dev' && e.label === 'drop' && /supersed/i.test(e.why))),
    must: at(s, (e) => e.label === 'must'),
  }));
}

/** Vectors are cached beside the runs, keyed by the model and the exact texts. */
async function vectorsOf(texts: string[]): Promise<Float32Array[]> {
  const dir = path.join(RUNS_DIR, 'memory-group-vectors');
  const file = path.join(dir, `${contentHash(`${EMBEDDING_MODEL_ID}\n${texts.join('\n')}`)}.json`);
  if (existsSync(file)) return (JSON.parse(readFileSync(file, 'utf8')) as number[][]).map((v) => Float32Array.from(v));
  const vectors = await (await nodeTextEmbedder())(texts, 'document');
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify(vectors.map((v) => Array.from(v))));
  return vectors;
}

let active = 0;
const waiting: Array<() => void> = [];
async function limited<T>(work: () => Promise<T>): Promise<T> {
  if (active >= PARALLEL) await new Promise<void>((go) => waiting.push(go)); else active++;
  try { return await work(); } finally { const next = waiting.shift(); if (next) next(); else active--; }
}
const usage = { calls: 0, input: 0, output: 0, failed: 0, malformed: 0, ms: 0 };
async function ask(arm: Arm, user: string): Promise<string | null> {
  const body = { model: MODEL, temperature: 0, max_tokens: arm.maxTokens, reasoning_effort: 'none', messages: [{ role: 'system', content: arm.system }, ...(arm.shots ?? []).flatMap(([q, a]) => [{ role: 'user', content: q }, { role: 'assistant', content: a }]), { role: 'user', content: user }] };
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const start = Date.now();
      const response = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const json = (await response.json()) as { choices: Array<{ message: { content: string | null } }>; usage?: { prompt_tokens: number; completion_tokens: number } };
      usage.calls++; usage.ms += Date.now() - start; usage.input += json.usage?.prompt_tokens ?? 0; usage.output += json.usage?.completion_tokens ?? 0;
      return json.choices[0].message.content ?? '';
    } catch { await new Promise((wait) => setTimeout(wait, 1000 * (attempt + 1))); }
  }
  usage.failed++;
  return null;
}

const stories = loadStories().filter((s) => !ONLY || s.name === ONLY);
const vectors = new Map<string, Float32Array[]>();
for (const s of stories) vectors.set(s.name, await vectorsOf(s.texts));
const run = openRun({
  probe: 'memory-group', endpoint: ENDPOINT, model: MODEL, runs: RUNS, set: SET, k: K, floor: FLOOR, sampler: { temperature: 0 },
  arms: arms.map((id) => ({ id, description: ARMS[id].description })),
  metrics: [
    { id: 'wrong', label: 'Wrongly retired', explain: 'Retired memories labeled must-keep or half still true.', better: 'lower', primary: true },
    { id: 'right', label: 'Finished retired', explain: 'Retired memories labeled finished.', better: 'higher' },
    { id: 'retired', label: 'Retired', explain: 'All memories this reply retired.', better: 'lower' },
  ],
  legend: [],
}, { prompts: Object.fromEntries(Object.entries(ARMS).map(([id, arm]) => [id, arm.system])) });

interface Result { arm: string; story: Story; retiredAt: Map<number, number>; seen: Set<number> }
async function play(story: Story, armId: string, r: number): Promise<Result> {
  const arm = ARMS[armId];
  const v = vectors.get(story.name)!;
  const retiredAt = new Map<number, number>();
  const seen = new Set<number>();
  for (let i = 1; i < story.texts.length; i++) {
    const group = Array.from({ length: i }, (_, j) => j).filter((j) => !retiredAt.has(j))
      .map((j) => ({ j, score: cosineSimilarity(v[j], v[i]) })).filter(({ score }) => score >= FLOOR).sort((a, b) => b.score - a.score).slice(0, K).map(({ j }) => j).sort((a, b) => a - b);
    group.forEach((j) => seen.add(j));
    if (!group.length) continue;
    const user = userText(story.texts[i], group.map((j) => story.texts[j]));
    const reply = await limited(() => ask(arm, user));
    if (reply === null) continue;
    const over = arm.parse(reply, group.length);
    const checks: string[] = [];
    if (over === null) { usage.malformed++; }
    if (arm.agree && over?.size) {
      const second = await limited(() => ask(ARMS[arm.agree!], user));
      checks.push(`agree: ${second}`);
      const also = second === null ? null : ARMS[arm.agree].parse(second, group.length);
      for (const n of [...over]) if (!also?.has(n)) over.delete(n);
    }
    const gone = [...(over ?? [])].map((n) => group[n - 1]);
    gone.forEach((j) => retiredAt.set(j, i));
    run.write({
      case: `${story.name} ${i} r${r + 1}`, arm: armId, input: { story: story.name, turn: i, run: r + 1, group, retired: gone },
      request: { messages: [{ role: 'system', content: arm.system }, { role: 'user', content: user }] }, output: [reply, ...checks].join('\n\ncheck '),
      metrics: { wrong: gone.filter((j) => story.must.includes(j) || story.mixed.includes(j)).length, right: gone.filter((j) => story.finished.includes(j)).length, retired: gone.length },
      evidence: [],
    });
  }
  return { arm: armId, story, retiredAt, seen };
}

const started = Date.now();
console.log(`run ${run.id} · ${SET} · ${stories.length} stories · ${RUNS} runs · arms ${arms.join(', ')}`);
const results = await Promise.all(arms.flatMap((a) => stories.flatMap((s) => Array.from({ length: RUNS }, (_, r) => play(s, a, r)))));
const share = (n: number, d: number) => `${n}/${d} (${d ? (100 * n / d).toFixed(1) : '-'}%)`;
for (const a of arms) {
  const mine = results.filter((x) => x.arm === a);
  const count = (pick: (x: Result) => number[]) => share(mine.reduce((n, x) => n + pick(x).filter((j) => x.retiredAt.has(j)).length, 0), mine.reduce((n, x) => n + pick(x).length, 0));
  const memories = mine.reduce((n, x) => n + x.story.texts.length, 0);
  console.log(`\n${a}: finished retired ${count((x) => x.story.finished)} (ever in a group ${share(mine.reduce((n, x) => n + x.story.finished.filter((j) => x.seen.has(j)).length, 0), mine.reduce((n, x) => n + x.story.finished.length, 0))})`
    + ` · must-keeps retired ${count((x) => x.story.must)} · mixed retired ${count((x) => x.story.mixed)} · all retired ${share(mine.reduce((n, x) => n + x.retiredAt.size, 0), memories)}`);
  if (SET !== 'long') {
    for (const x of mine) for (const j of x.story.must) if (x.retiredAt.has(j)) console.log(`  WRONG ${x.story.name}: "${x.story.texts[j]}" <- "${x.story.texts[x.retiredAt.get(j)!]}"`);
    continue;
  }
  // A fact is asked at its own turns: it is lost when no memory that holds it is left by then.
  const asked = mine.flatMap((x) => x.story.facts.flatMap((f) => f.ask.filter((t) => t <= x.story.texts.length).flatMap((t) => {
    const holders = x.story.texts.flatMap((text, j) => (j < t && f.captured.test(text) ? [j] : []));
    return holders.length ? [{ x, f, t, holders, lost: holders.every((j) => (x.retiredAt.get(j) ?? Infinity) < t) }] : [];
  })));
  console.log(`  current facts lost ${share(asked.filter((q) => q.lost).length, asked.length)} · ${[...new Set(asked.map((q) => q.f.kind))].map((k) => `${k} ${share(asked.filter((q) => q.lost && q.f.kind === k).length, asked.filter((q) => q.f.kind === k).length)}`).join(' · ')}`);
  const seen = new Set<string>();
  for (const { x, f, holders } of asked.filter((q) => q.lost)) {
    const j = holders.at(-1)!, line = `  LOST ${x.story.name} ${f.key} [${f.kind}]: "${x.story.texts[j]}" <- "${x.story.texts[x.retiredAt.get(j)!]}"`;
    if (!seen.has(line)) { seen.add(line); console.log(line); }
  }
}
console.log(`\n${usage.calls} calls · ${(usage.input / usage.calls).toFixed(0)} in / ${(usage.output / usage.calls).toFixed(0)} out · ${(usage.ms / usage.calls).toFixed(0)} ms a call · failed ${usage.failed} · malformed ${usage.malformed} · ${((Date.now() - started) / 1000).toFixed(0)} s\nrun ${run.id}`);
