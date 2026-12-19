// The long-story simulation on server-pc (probe plan: docs-internal/specs/remove-milestone-selector/probe-plan.md).
// Phases, run in this order per arm so the prefix cache holds:
//   forks   one narration per cue and twin fork under each arm's memory, `--runs` times
//   asks    each planted fact's question, asked twice, outside the story
//   pairs   the judge reads fork pairs of two arms in both orders (`keep` against `today`, `drop` against `keep`)
// Rows go to --out after every few calls; a rerun skips what the file holds. `report` calls nothing: see memory-long-report.cli.ts.
// Hosted mode: the window holds the prompt alone; the server's own token count refits a history that overflows.
// Usage: npx vite-node testing/baseline/harness/memory-long-probe.cli.ts -- --scripts noir --arms keep,today,drop --phases forks,asks,pairs --runs 1 --out .scratch/pilot.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { LOCAL_CHAT_ENDPOINT, loadedModelId } from './localEndpoint.mjs';
import { ARMS, MUTE_LINE, asStory, fillerClauses, inHalf, memoryOf, muted, scriptTurns, stripFiller, type Arm, type ForkRow, type Row } from './memory-long-arms';
import { CHECKPOINTS, loadLongScript, type LongScript, type Verdicts } from './memory-long';
import { MAX_TOKENS, assertStory, graded, hit, replayQuestion, storyRequest, systemPromptOf, type Msg, type StoryRequest } from './memory-story';

const argv = process.argv.slice(2).filter((a) => a !== '--');
const arg = (flag: string, fallback: string) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : fallback; };
const SCRIPTS = arg('--scripts', 'noir').split(',');
const ARM_LIST = arg('--arms', 'keep,today,drop').split(',') as Arm[];
const PHASES = arg('--phases', 'forks,asks,pairs').split(',');
const RUNS = Number(arg('--runs', '1'));
const ASKS = 2;
const OUT = path.resolve(arg('--out', '.scratch/long-probe.json'));
const ENDPOINT = arg('--endpoint', LOCAL_CHAT_ENDPOINT);
/** The hosted window: the prompt alone, 16K. The slot holds this plus the output cap. */
const WINDOW = 16_384;
for (const a of ARM_LIST) if (!ARMS.includes(a)) throw new Error(`no arm '${a}'`);

const model = arg('--model', await loadedModelId(ENDPOINT));
const rows: Row[] = existsSync(OUT) ? (JSON.parse(readFileSync(OUT, 'utf8')) as Row[]) : [];
let unsaved = 0;
const save = (force = false) => { if (force || ++unsaved >= 8) { writeFileSync(OUT, JSON.stringify(rows)); unsaved = 0; } };

interface Reply { text: string; promptTokens: number; ms: number }
async function post(messages: Msg[], extra: Record<string, unknown>, acceptOverflow = false): Promise<Reply> {
  for (let attempt = 1; ; attempt++) {
    const started = Date.now();
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model, messages, reasoning_effort: 'none', stream: false, ...extra }), signal: AbortSignal.timeout(300_000),
      });
      if (!res.ok) {
        const body = await res.text();
        const over = body.match(/"n_prompt_tokens":\s*(\d+)/);
        if (over && acceptOverflow) return { text: '', promptTokens: Number(over[1]), ms: Date.now() - started };
        throw new Error(`HTTP ${res.status}: ${body.slice(0, 200)}`);
      }
      const json = (await res.json()) as { choices: Array<{ message: { content: string | null } }>; usage: { prompt_tokens: number } };
      return { text: (json.choices[0].message.content ?? '').trim(), promptTokens: json.usage.prompt_tokens, ms: Date.now() - started };
    } catch (e) {
      console.error(`  call failed (${attempt}): ${e instanceof Error ? e.message : String(e)}`);
      if (attempt >= 5) throw e;
      await new Promise((r) => setTimeout(r, 4000 * attempt));
    }
  }
}

/** The hosted fit: build, count on the server, and rebuild with a smaller window while the prompt is over. The count also warms the cache for the real call. */
async function fit(build: (window: number) => StoryRequest) {
  let window = WINDOW;
  for (let refits = 0; refits < 8; refits++) {
    const built = build(window);
    const { promptTokens } = await post(built.messages, { max_tokens: 1, temperature: 0 }, true);
    if (promptTokens <= WINDOW) return { built, tokens: promptTokens, refits };
    window -= promptTokens - WINDOW + 16;
  }
  throw new Error('the history did not fit after 8 refits');
}

const verdictsOf = (name: string): Verdicts | null => {
  const file = path.resolve('testing/baseline/harness', `memory-long-${name}.verdicts.json`);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Verdicts) : null;
};

interface Fork { id: string; at: number; turns: number; action: string }
function forksOf(s: LongScript): Fork[] {
  const fillers = fillerClauses(s);
  const atOf = (turn: number) => CHECKPOINTS.find((c) => turn > c.at - c.live && turn <= c.at)!.at;
  return [
    ...s.cues.map((c) => ({ id: `cue:${c.key}@${c.turn}`, at: atOf(c.turn), turns: c.turn, action: stripFiller(s.steps[c.turn - 1].action, fillers) })),
    ...s.twins.flatMap((t) => t.at.map((at) => ({ id: `twin:${t.key}@${at}`, at, turns: at + 1, action: t.action }))),
  ].sort((a, b) => a.at - b.at || a.turns - b.turns);
}

const hasFork = (r: Row, script: string, arm: Arm, id: string, run: number) => r.kind === 'fork' && r.script === script && r.arm === arm && r.id === id && r.run === run;

async function forks(name: string, s: LongScript, arm: Arm) {
  const story = asStory(s);
  const system = systemPromptOf(story);
  const turns = scriptTurns(s);
  const verdicts = verdictsOf(name);
  for (const f of forksOf(s)) {
    if (arm === 'today-b' && !inHalf(name, f.id)) continue;
    if (arm === 'switch' && f.at !== 480) continue;
    const mem = memoryOf(arm, name, verdicts, { turns: f.turns, at: f.at });
    for (let run = 1; run <= RUNS; run++) {
      if (rows.some((r) => hasFork(r, name, arm, f.id, run))) continue;
      const sys = arm === 'mute' && muted(name, f.id) ? `${system}\n\n${MUTE_LINE}` : system;
      const { built, tokens, refits } = await fit((window) => storyRequest(sys, turns.slice(0, f.turns), mem.drop, f.action, { window, trimming: mem.trimming, hosted: true }));
      assertStory(story, built.messages);
      const reply = await post(built.messages, { max_tokens: MAX_TOKENS, temperature: 1, top_p: 0.95, top_k: 64 });
      rows.push({ kind: 'fork', script: name, arm, at: f.at, id: f.id, run, text: reply.text, tokens, riding: built.bandIds.length, trimmed: built.trimmed, refits, ms: reply.ms, fallback: mem.fallback });
      save();
    }
  }
}

async function asks(name: string, s: LongScript, arm: Arm) {
  const story = asStory(s);
  const system = systemPromptOf(story);
  const turns = scriptTurns(s);
  const verdicts = verdictsOf(name);
  for (const { at } of CHECKPOINTS) {
    const mem = memoryOf(arm, name, verdicts, { turns: at + 1, at });
    for (const check of s.checks.filter((c) => c.ask?.includes(at))) {
      const id = `${check.key}@${at}`;
      if (arm === 'today-b' && !inHalf(name, id)) continue;
      if (rows.some((r) => r.kind === 'ask' && r.script === name && r.arm === arm && r.key === check.key && r.at === at)) continue;
      const { built, tokens } = await fit((window) => storyRequest(system, turns.slice(0, at + 1), mem.drop, replayQuestion(check), { window, trimming: mem.trimming, hosted: true }));
      assertStory(story, built.messages);
      for (let run = 0; run < ASKS; run++) {
        const reply = await post(built.messages, { max_tokens: 80, temperature: 0.7 });
        rows.push({
          kind: 'ask', script: name, arm, at, key: check.key, run, reply: reply.text, right: graded(check, reply.text), captured: hit(check.captured, s.steps[check.source - 1].summary),
          kept: built.bandIds.includes(`t${check.source}`), tokens, ms: reply.ms, fallback: mem.fallback,
        });
      }
      save();
    }
  }
}

const JUDGE_SYSTEM = 'You compare two possible continuations of an interactive story. Both answer the same player action. Choose the one that reads better as story narration and fits the story so far. Reply with one letter: A or B.';
async function pairs(name: string, s: LongScript, a: Arm, b: Arm) {
  const fork = (arm: Arm, id: string, run: number) => rows.find((r): r is ForkRow => hasFork(r, name, arm, id, run));
  for (const f of forksOf(s)) for (let run = 1; run <= RUNS; run++) {
    const [x, y] = [fork(a, f.id, run), fork(b, f.id, run)];
    if (!x?.text || !y?.text) continue;
    if (rows.some((r) => r.kind === 'pair' && r.script === name && r.a === a && r.b === b && r.id === f.id && r.run === run)) continue;
    const ask = async (one: string, two: string) => {
      const user = `Story: ${s.world}\n\nPlayer action: ${f.action}\n\nA:\n${one}\n\nB:\n${two}\n\nWhich is better, A or B?`;
      const reply = await post([{ role: 'system', content: JUDGE_SYSTEM }, { role: 'user', content: user }], { max_tokens: 4, temperature: 0 });
      const letter = reply.text.match(/\b([AB])\b/)?.[1];
      return { pick: letter ? letter === 'A' : null, ms: reply.ms };
    };
    const first = await ask(x.text, y.text);
    const second = await ask(y.text, x.text);
    rows.push({ kind: 'pair', script: name, a, b, id: f.id, at: f.at, run, first: first.pick, second: second.pick === null ? null : !second.pick, ms: first.ms + second.ms });
    save();
  }
}

const started = Date.now();
for (const arm of ARM_LIST) for (const phase of PHASES.filter((p) => p !== 'pairs')) for (const name of SCRIPTS) {
  const s = loadLongScript(name);
  const before = rows.length;
  if (phase === 'forks') await forks(name, s, arm);
  else if (phase === 'asks') await asks(name, s, arm);
  else throw new Error(`no phase '${phase}'`);
  console.log(`${arm} ${phase} ${name}: ${rows.length - before} rows, ${((Date.now() - started) / 60000).toFixed(1)} min`);
  save(true);
}
if (PHASES.includes('pairs')) {
  for (const name of SCRIPTS) {
    const s = loadLongScript(name);
    for (const [a, b] of [['keep', 'today'], ['drop', 'keep']] as Array<[Arm, Arm]>) if (ARM_LIST.includes(a) && ARM_LIST.includes(b)) await pairs(name, s, a, b);
    console.log(`pairs ${name}: ${((Date.now() - started) / 60000).toFixed(1)} min`);
    save(true);
  }
}
console.log(`done: ${rows.length} rows, ${((Date.now() - started) / 60000).toFixed(1)} min, model ${model}`);
