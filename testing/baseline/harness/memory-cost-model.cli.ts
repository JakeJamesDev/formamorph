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
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { defaultNowLinePrompt, defaultRecapUserPrompt, defaultSystemPrompt, defaultThinkingPrompt } from '@/components/game/GamePrompts';
import { DEFAULT_CONTEXT_WINDOW, DEFAULT_MAX_TOKENS } from '@/contexts/settingsDefaults';
import { planMilestone, type StoredMilestoneSelection } from '@/lib/backgroundPassQueue/backgroundPassQueue';
import { authoredChipScene, type AuthoredWorld } from '@/lib/chipValues/authoredScene';
import { chipValues, sceneEntityChipValues } from '@/lib/chipValues/chipValues';
import type { ChipScene } from '@/lib/chipValues/chipScene';
import { flattenEnabledBookEntries } from '@/lib/dictionaryUtils';
import { storySoFar } from '@/lib/formaquestion/storySoFar';
import { estimateTokens } from '@/lib/memoryUtils';
import { agedMilestoneCandidates, resolveMilestoneDrop } from '@/lib/milestoneMemory';
import { renderPromptTemplate } from '@/lib/promptTemplate';
import { createStatRequest, keyedScene } from '@/lib/statRequest';
import { buildBandedHistory, parseTurns, type BandTurn } from '@/lib/turnBanding';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import { PARITY_PROMPTS, PARITY_SETTINGS, fixture } from '@/lib/turnPipeline/parityTestInputs';
import { buildPlannerBand } from '@/lib/turnPipeline/plannerBand';
import { planTurn } from '@/lib/turnPipeline/planTurn';
import { milestoneSelectPass } from '@/lib/turnPipeline/turnPasses';
import { emptyTurnMaterial, type TurnPassRequest, type TurnPlanInput, type TurnSettings } from '@/lib/turnPipeline/turnPlan';
import { runTurn } from '@/lib/turnPipeline/turnRunner';
import { migrateWorld } from '@/lib/version';
import type { AIRequestType, ChatMessage } from '@/types';

const argv = process.argv.slice(2);
const arg = (flag: string, fallback: string) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : fallback; };
const DATA = arg('--data', '.scratch/keep-every-memory');
const SCRIPT = arg('--script', 'facts');
const OUT = arg('--out', '');
const WORLDS = 'src/defaultworlds';

// Authored placeholders and the starting location roll; a fixed generator makes every run the same.
let seed = 424242;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

interface Prices { input: number; cached: number; output: number }
const prices = JSON.parse(readFileSync(arg('--prices', path.join(DATA, 'prices.json')), 'utf8')) as Prices;
for (const key of ['input', 'cached', 'output'] as const) {
  if (!(prices[key] > 0)) throw new Error(`the prices file needs a positive '${key}'`);
}

const CHECKPOINTS = [50, 100, 200] as const;
const LAST_TURN = CHECKPOINTS[CHECKPOINTS.length - 1];
const FLOOR = 4;
const MARK_RATE = 18;
const RATES = [6, MARK_RATE, 45];
const WINDOWS = [8192, DEFAULT_CONTEXT_WINDOW, 16384, 32768, 65536];
const MIN_SAVING = 5;
/** What cached input costs: the input price, the list's cached price, or a tenth of the input price. */
type Bound = 'none' | 'prefix' | 'tenth';
const BOUNDS: Bound[] = ['none', 'prefix'];
type Arm = 'today' | 'keep';
const ARMS: Arm[] = ['today', 'keep'];

// ---- stored chains ----

interface StoredTurn { action: string; narration: string; summary: string; reqChars: number }
interface StoredChain { turns: StoredTurn[]; narr: { in: number; out: number } }
const chains = JSON.parse(readFileSync(path.join(DATA, `${SCRIPT}.json`), 'utf8')) as StoredChain[];
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
const storedTurns = chains.flatMap((c) => c.turns);
const IN_CHARS = sum(storedTurns.map((t) => t.reqChars)) / sum(chains.map((c) => c.narr.in));
const OUT_CHARS = sum(storedTurns.map((t) => t.narration.length)) / sum(chains.map((c) => c.narr.out));

/** Item `i`'s text, then its neighbors' texts, cut at a word to `target` characters. Zero keeps it as stored. */
function stretched(texts: string[], i: number, target: number): string {
  if (!target) return texts[i];
  let out = texts[i];
  for (let j = 1; out.length < target; j++) out += ` ${texts[(i + j) % texts.length]}`;
  if (out.length === target) return out;
  const cut = out.slice(0, target);
  return cut.slice(0, cut.lastIndexOf(' '));
}

interface Story { history: ChatMessage[]; turns: BandTurn[] }

/** Chain `n` and the chains after it as one story, without their opening turns. */
function storyOf(n: number, summaryChars: number, narrationChars: number): Story {
  const raw = [...chains[n].turns];
  for (let k = 1; raw.length <= LAST_TURN; k++) raw.push(...chains[(n + k) % chains.length].turns.slice(1));
  const summaries = raw.map((t) => t.summary);
  const narrations = raw.map((t) => t.narration);
  const history = raw.flatMap((t, i): ChatMessage[] => [
    { role: 'user', content: i === 0 ? 'START GAME' : t.action },
    { role: 'assistant', content: JSON.stringify({
      turnId: `t${i}`, narration: stretched(narrations, i, narrationChars), summary: stretched(summaries, i, summaryChars),
    }) },
  ]);
  return { history, turns: parseTurns(history) };
}

// ---- the world ----

function loadWorld(name: string) {
  const world = migrateWorld(JSON.parse(readFileSync(path.join(WORLDS, name), 'utf8'))) as unknown as AuthoredWorld;
  // The first entity the author marked as a persona, else None, as a player who takes the first pick.
  const persona = world.entities.find((e) => e.persona);
  const authored = authoredChipScene(world, persona ? { persona: { ref: { source: 'world', entityId: persona.id } } } : {});
  // Everyone at the opening location takes part, so In Scene holds the same cast every turn.
  const scene: ChipScene = { ...authored, lore: [], inSceneIds: authored.presentIds };
  const lore = flattenEnabledBookEntries(world.dictionaries ?? []);
  const ctx = chipValues(scene);
  const statRequest = createStatRequest(scene.stats, {
    placement: scene.statPlacement,
    played: (scene.playedStats ?? []).map((part) => ({ id: part.ownerId, name: part.ownerId, stats: part.stats, placement: part.placement })),
    entities: scene.entities.filter((e) => scene.presentIds.includes(e.id) && !scene.playedStats?.some((p) => p.ownerId === e.id))
      .map((e) => ({ id: e.id, name: e.name, stats: scene.ownedStats?.[e.id] ?? [] })),
    inSceneIds: scene.presentIds,
  });
  const prompts = new Map<string, string>();
  /** The narration system prompt for `action` over `history`. `key` names the pair. */
  const narration = (key: string, action: string, history: ChatMessage[]): string => {
    const kept = prompts.get(key);
    if (kept !== undefined) return kept;
    const { prompt } = buildNarrationPrompt({
      template: defaultSystemPrompt, ctx, action, history, dictionary: lore, actionVec: null, semanticLore: false,
      embedVectors: new Map(), language: 'English', paragraphLimit: 'auto', maxTokens: DEFAULT_MAX_TOKENS,
      markdownOutput: true, sectionStyle: 'markdown', resolvePH: scene.resolve,
    });
    prompts.set(key, prompt);
    return prompt;
  };
  return {
    world, scene, ctx, statRequest, narration,
    statCtx: chipValues(keyedScene(scene, statRequest)),
    sceneEntityTokens: sceneEntityChipValues(scene, scene.presentIds),
    nowLine: renderPromptTemplate(defaultNowLinePrompt, ctx),
  };
}
type World = ReturnType<typeof loadWorld>;

/** The bundled world whose narration system prompt is the median size (the upper middle of an even count). */
function medianWorld(): { name: string; sizes: string; largest: string } {
  const sized = readdirSync(WORLDS).filter((f) => f.endsWith('.json')).sort()
    .map((name) => ({ name, chars: loadWorld(name).narration('size', 'I look around.', []).length }))
    .sort((a, b) => a.chars - b.chars);
  return {
    name: sized[Math.floor(sized.length / 2)].name,
    largest: sized[sized.length - 1].name,
    sizes: sized.map((w) => `${w.name.replace('.json', '')} ${w.chars}`).join(', '),
  };
}

// ---- one turn's requests ----

const recordedReply = (type: AIRequestType) => {
  const replies = fixture.turns.flatMap((t) => t.requests).filter((r) => r.type === type).map((r) => r.response ?? '');
  if (!replies.length) throw new Error(`the recording holds no ${type} reply`);
  return 'x'.repeat(Math.round(mean(replies.map((t) => t.length))));
};
const CHOICES_REPLY = recordedReply('choices');
const PLAN_REPLY = recordedReply('director');
/** The recording's mean narration length, to the nearest hundred characters. */
const LONG_NARRATION = Math.round(recordedReply('narration').length / 100) * 100;
const LONG_SUMMARY = 290;
/** One `"Name":n,"Name max":n` pair. */
const STAT_REPLY_CHARS = 40;
const NO_MOVE_REPLY = 'NONE';
const NO_ITEMS_REPLY = '{"operations":[]}';

interface Shape {
  /** The percent of digests the selector drops. */
  rate: number;
  /** Turns a dropped digest rides first; 0 drops it on arrival. */
  lag: number;
  window: number;
  precall: boolean;
  /** 0 keeps the stored lengths. */
  summaryChars: number;
  narrationChars: number;
}
interface Config extends Shape { arm: Arm; story: number }
interface Sent { type: AIRequestType; text: string; outChars: number; cachedChars: number; rest: string }
interface Turn { sent: Sent[]; overflow: boolean; selectorOver: boolean; riding: number; storyChars: number }
const MEMORY_TYPES: AIRequestType[] = ['narration', 'thinking', 'milestoneSelect'];

/** A fixed draw in 0-99 for one digest of one story. */
function draw(story: number, turn: number): number {
  let h = 2166136261;
  for (const ch of `${story}/${turn}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 1540483477);
  return ((h ^ (h >>> 15)) >>> 0) % 100;
}

/** Whether the selector still keeps turn `i`'s digest `age` turns on. The opening always stays. */
const keptAtAge = (c: Config, i: number, age: number) => i === 0 || draw(c.story, i) >= c.rate || age < c.lag;

/** The stored selection once every turn of `turns` is judged. */
function selectionAt(turns: BandTurn[], c: Config): StoredMilestoneSelection {
  const seen = turns.map((t) => t.turnId!);
  return { seen, selected: seen.filter((_, i) => keptAtAge(c, i, turns.length - 1 - i)) };
}

const stories = new Map<string, Story>();
const storyKey = (c: Config) => `${c.story}/${c.summaryChars}/${c.narrationChars}`;
function storyFor(c: Config): Story {
  const key = storyKey(c);
  const kept = stories.get(key) ?? storyOf(c.story, c.summaryChars, c.narrationChars);
  stories.set(key, kept);
  return kept;
}

const serialize = (request: TurnPassRequest) =>
  [`system\n${request.systemPrompt}`, ...request.messages.map((m) => `${m.role}\n${String(m.content)}`)].join('\n\n');

/** The requests turn `n` sends, in dispatch order. */
async function buildTurn(world: World, c: Config, n: number): Promise<Turn> {
  const { history, turns: all } = storyFor(c);
  const past = all.slice(0, n);
  const current = all[n];
  const action = String(current.userMsg.content);
  const { scene } = world;
  const settings: TurnSettings = {
    ...PARITY_SETTINGS, thinkingMode: c.precall ? 'precall' : 'off', locationAutoApply: false, aiClock: false,
    characterDiaries: false, describeCharacters: false, statCount: world.statRequest.targets.length,
    inventoryDue: (world.world.items?.length ?? 0) > 0, stripLinksAndImages: true,
  };
  const input: TurnPlanInput = {
    action, isGameStarted: true, destinationCount: 1, locationCount: scene.locations.length, hasCurrentLocation: !!scene.location,
    settings, prompts: PARITY_PROMPTS,
  };
  const selection = selectionAt(past, c);
  const drop = c.arm === 'keep' ? null
    : resolveMilestoneDrop(agedMilestoneCandidates(past, FLOOR), { seen: new Set(selection.seen), selected: new Set(selection.selected) }, {});
  const system = world.narration(`${storyKey(c)}/${n}`, action, history.slice(0, n * 2));
  const band = buildBandedHistory({
    turns: past, contextWindow: c.window, promptTokens: estimateTokens(system.length), maxTokens: DEFAULT_MAX_TOKENS,
    verbatimFloor: FLOOR, keywords: [], actionEntities: [], rehydrateCap: 0, milestoneDrop: drop,
    recapPrompt: defaultRecapUserPrompt, nowLine: world.nowLine, stripMedia: true,
  });
  const lastStory = [...band.messages].reverse().find((m) => m.role === 'assistant')?.content ?? '';
  const planner = c.precall ? buildPlannerBand({
    turns: past, template: defaultThinkingPrompt, ctx: world.ctx, contextWindow: c.window, verbatimFloor: 1, milestoneDrop: drop,
    recapPrompt: defaultRecapUserPrompt, relevanceScores: null, bandCap: 0, stickyIds: null, notes: [], fallbackLastStory: lastStory, stripMedia: true,
  }) : null;

  const reply = (request: TurnPassRequest): string => {
    switch (request.type) {
      case 'narration': return current.gameText;
      case 'summary': return current.summary ?? '';
      case 'choices': return CHOICES_REPLY;
      case 'thinking': return PLAN_REPLY;
      case 'statUpdates': return 'x'.repeat(STAT_REPLY_CHARS * world.statRequest.targets.length);
      case 'narratedMove': return NO_MOVE_REPLY;
      case 'inventory': return NO_ITEMS_REPLY;
      default: throw new Error(`no modeled reply for ${request.type}`);
    }
  };
  const requests: Array<{ request: TurnPassRequest; reply: string }> = [];
  const result = await runTurn({
    plan: planTurn(input),
    material: {
      ...emptyTurnMaterial({ action, effectiveAction: action, turnId: current.turnId!, baseCtx: world.ctx, destinations: scene.locations.map((l) => l.name) }),
      ctx: world.ctx, statCtx: world.statCtx, statRequest: world.statRequest, sceneEntityTokens: world.sceneEntityTokens,
      narrationSystemPrompt: system, trimmedHistory: band.messages, lastStory: planner?.lastStory ?? lastStory, plannerRecap: planner?.recap ?? '',
    },
    signal: new AbortController().signal,
    advance: (event) => (event.at === 'pass' && event.outcomes[0].id === 'thinking' ? { turnPlan: event.outcomes[0].raw } : undefined),
    request: (request) => {
      const text = reply(request);
      requests.push({ request, reply: text });
      return Promise.resolve(text);
    },
  });
  if (result.status !== 'ok') throw new Error(`turn ${n} ended ${result.status}`, { cause: result.status === 'failed' ? result.error : undefined });
  for (const { error } of result.run.passes) if (error) throw error;

  if (c.arm === 'today') {
    // The queue runs the selector after the turn, over the digests through this one.
    const plan = planMilestone(all.slice(0, n + 1), selection, {});
    const kept = plan.kept.map((t) => t.summary!.trim());
    const fresh = plan.fresh.map((t) => t.summary!.trim());
    if (fresh.length !== 1) throw new Error(`turn ${n} judged ${fresh.length} digests`);
    const request = milestoneSelectPass.buildRequest(input, {
      ...emptyTurnMaterial({ action: '', effectiveAction: '', turnId: current.turnId!, baseCtx: world.ctx, destinations: [] }), milestone: { kept, fresh },
    });
    const id = kept.length + 1;
    const keeps = keptAtAge(c, n, 0);
    requests.push({ request, reply: keeps ? `Keep: ${id}\nForget: none\nWeight: ${id}=2` : 'Keep: none\nForget: none\nWeight: none' });
  }
  // The text of a memory request with its memories cut out, which no arm may change.
  const recapReply = band.bandTurnIds.length ? band.messages[1].content : null;
  const withoutMemories = (type: AIRequestType, text: string) => {
    if (type === 'narration' && text === recapReply) return text.slice(-world.nowLine.length);
    return type === 'thinking' && planner?.recap ? text.replace(planner.recap, '') : text;
  };
  const selector = requests.find(({ request }) => request.type === 'milestoneSelect')?.request;
  const sent = requests.map(({ request, reply: text }): Sent => ({
    type: request.type, text: serialize(request), outChars: text.length, cachedChars: 0,
    rest: JSON.stringify([request.maxTokens, request.systemPrompt, ...request.messages.map((m) => withoutMemories(request.type, String(m.content)))]),
  }));
  const eligible = past.slice(0, Math.max(0, past.length - FLOOR)).filter((t) => !drop?.has(t.turnId!)).length;
  return {
    sent, selectorOver: !!selector && serialize(selector).length / IN_CHARS + selector.maxTokens! > c.window, riding: band.bandTurnIds.length,
    overflow: band.bandTurnIds.length < eligible || band.counts.turnsVerbatim < Math.min(FLOOR, past.length),
    storyChars: storySoFar({ turns: past, memoryDigests: true, verbatimFloor: FLOOR, milestoneDrop: drop, stripMedia: true }).text.length,
  };
}

function commonPrefix(a: string, b: string): number {
  const end = Math.min(a.length, b.length);
  let i = 0;
  while (i < end && a.charCodeAt(i) === b.charCodeAt(i)) i++;
  return i;
}

/** Fills in what each request of `turn` shares with an earlier one in it or in `before`. */
function markCached(turn: Turn, before: Turn): void {
  turn.sent.forEach((s, i) => {
    s.cachedChars = Math.max(...[...before.sent, ...turn.sent.slice(0, i)].map((p) => commonPrefix(s.text, p.text)));
  });
}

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
