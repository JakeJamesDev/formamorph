// Runs today's frozen selector over a long story's scripted prefix, one turn at a time, and stores the real verdicts.
// Usage: npx vite-node testing/baseline/harness/memory-long-verdicts.cli.ts -- <name> [--model <id>] [--endpoint <url>] [--dir <dir>]
// A rerun replays stored replies and calls only for turns it has none for.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { BandTurn } from '@/lib/turnBanding';
import { applyIncrementalVerdict, frozenPlan, frozenRequest, parseIncrementalMilestoneReply, type FrozenSelection } from './memory-frozen-selector';
import { LOCAL_CHAT_ENDPOINT, loadedModelId } from './localEndpoint.mjs';
import { CHECKPOINTS, loadLongScript, type Verdicts } from './memory-long';
import { bandTurn } from './memory-story';

const argv = process.argv.slice(2).filter((a) => a !== '--');
const arg = (flag: string, fallback: string) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : fallback; };
const NAME = argv.find((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
if (!NAME) throw new Error('usage: <name> [--model id] [--endpoint url] [--dir dir]');
const DIR = arg('--dir', 'testing/baseline/harness');
const ENDPOINT = arg('--endpoint', LOCAL_CHAT_ENDPOINT);
/** The prompt sizes where B3, B4 and B5 begin. They stay private: pass them as BAND_EDGES=a,b,c. */
const EDGES = (process.env.BAND_EDGES ?? '').split(',').map(Number);
if (EDGES.length !== 3 || EDGES.some((e) => !(e > 0))) throw new Error('set BAND_EDGES to the three band edges from the private production-bands note');

type Stored = Verdicts;

const story = loadLongScript(NAME);
const file = path.resolve(DIR, `memory-long-${NAME}.verdicts.json`);
const stored: Stored = existsSync(file)
  ? (JSON.parse(readFileSync(file, 'utf8')) as Stored)
  : { model: '', endpoint: ENDPOINT, replies: [], snapshots: {}, malformed: 0 };
const model = stored.model || arg('--model', await loadedModelId(ENDPOINT));
stored.model = model;

/** The server's own prompt token count for a request, as production's usage rows report it. */
async function promptTokens(system: string, user: string): Promise<number> {
  const body = { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: 1, temperature: 0, reasoning_effort: 'none' };
  const response = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(300_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
  return ((await response.json()) as { usage: { prompt_tokens: number } }).usage.prompt_tokens;
}

async function ask(system: string, user: string, maxTokens: number, temperature: number): Promise<string> {
  const body = { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: maxTokens, temperature, reasoning_effort: 'none' };
  const response = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(300_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const json = (await response.json()) as { choices: Array<{ message: { content: string | null } }> };
  return json.choices[0].message.content ?? '';
}

const bandOf = (tokens: number) => (tokens < EDGES[0] ? 'below B3' : `B${EDGES.filter((e) => tokens >= e).length + 2}`);
const turns: BandTurn[] = [];
let selection: FrozenSelection | null = null;
const letGo = new Set<number>();
let calls = 0;
let made = 0;
/** The turn after which each checkpoint's snapshot is taken: the one before its last cue. */
const stops = new Map(CHECKPOINTS.map((c) => [c.at - 1, c.at]));
const stretchTurns = new Set(CHECKPOINTS.flatMap((c) => Array.from({ length: c.live }, (_, n) => c.at - c.live - 1 + n)));
const started = Date.now();
/** DEADLINE_MS (epoch ms) ends the run with what it holds, flagged incomplete. */
const DEADLINE = Number(process.env.DEADLINE_MS ?? 0);
stored.stretch ??= {};

const all = [{ action: story.opener, summary: story.openerSummary }, ...story.steps];
if (!all[0].summary?.trim()) throw new Error('the script has no openerSummary');
const last = Math.max(...stops.keys());
for (let i = 0; i <= last; i++) {
  if (DEADLINE && Date.now() > DEADLINE) { stored.incomplete = true; writeFileSync(file, JSON.stringify(stored)); console.log(`deadline at turn ${i}: ${calls} calls`); process.exit(3); }
  turns.push(bandTurn(i, all[i].action, '', all[i].summary));
  const plan = frozenPlan(turns, selection);
  if (plan.fresh.length) {
    const { system, user, maxTokens, temperature } = frozenRequest(plan.kept.map((t) => t.summary!.trim()), plan.fresh.map((t) => t.summary!.trim()));
    let reply = stored.replies[calls];
    if (reply === undefined) {
      reply = await ask(system, user, maxTokens, temperature);
      stored.replies[calls] = reply;
      made++;
      if (made % 25 === 0) { writeFileSync(file, JSON.stringify(stored)); console.log(`turn ${i}: ${calls + 1} calls, ${((Date.now() - started) / 60000).toFixed(1)} min`); }
    }
    calls++;
    const verdict = parseIncrementalMilestoneReply(reply, plan.kept.length, plan.fresh.length);
    if (verdict === null) stored.malformed++;
    selection = applyIncrementalVerdict(plan.selection, plan.kept.map((t) => t.turnId!), plan.fresh.map((t) => t.turnId!), verdict);
    const kept = new Set(selection.selected);
    for (const t of turns) if (!kept.has(t.turnId!)) letGo.add(t.index);
  }
  if (stretchTurns.has(i)) stored.stretch![String(i)] = [...letGo].sort((a, b) => a - b);
  if (stops.has(i)) {
    const seen = selection!.seen.length;
    const out = [...letGo].sort((a, b) => a - b);
    const { system, user } = frozenRequest(selection!.selected!.map((id) => turns[Number(id.slice(1))].summary!.trim()), ['x']);
    const size = await promptTokens(system, user);
    stored.stretch![String(i)] = out;
    stored.snapshots[String(stops.get(i))] = { seen, kept: seen - out.length, letGo: out, band: bandOf(size) };
    console.log(`prefix ${i} (checkpoint ${stops.get(i)}): kept ${seen - out.length} of ${seen} (${((1 - out.length / seen) * 100).toFixed(0)}%), selector prompt ${size} tokens, ${bandOf(size)}`);
  }
}
delete stored.incomplete;
writeFileSync(file, JSON.stringify(stored));
console.log(`${calls} calls (${made} new), ${stored.malformed} malformed replies, ${((Date.now() - started) / 60000).toFixed(1)} min, model ${model}`);
