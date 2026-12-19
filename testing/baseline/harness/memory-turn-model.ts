// Every request one turn sends, with today's memory selector and without it, built by the app's own pipeline over
// stored story chains. Shared by the cost model and the paid smoke. No model calls.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { defaultNowLinePrompt, defaultRecapUserPrompt, defaultSystemPrompt, defaultThinkingPrompt } from '@/components/game/GamePrompts';
import { DEFAULT_MAX_TOKENS } from '@/contexts/settingsDefaults';
import { wearableSlots } from '@/lib/bodies';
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
import { buildBandedHistory, historyReserve, parseTurns, type BandTurn } from '@/lib/turnBanding';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import { PARITY_PROMPTS, PARITY_SETTINGS, fixture } from '@/lib/turnPipeline/parityTestInputs';
import { buildPlannerBand } from '@/lib/turnPipeline/plannerBand';
import { planTurn } from '@/lib/turnPipeline/planTurn';
import { milestoneSelectPass } from '@/lib/turnPipeline/turnPasses';
import { emptyTurnMaterial, type TurnPassRequest, type TurnPlanInput, type TurnSettings } from '@/lib/turnPipeline/turnPlan';
import { runTurn } from '@/lib/turnPipeline/turnRunner';
import { migrateWorld } from '@/lib/version';
import { FLOOR } from './memory-story';
import type { AIRequestType, ChatMessage } from '@/types';

export const argv = process.argv.slice(2);
export const arg = (flag: string, fallback: string) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : fallback; };
export const DATA = arg('--data', '.scratch/keep-every-memory');
export const SCRIPT = arg('--script', 'facts');
const WORLDS = 'src/defaultworlds';

// Authored placeholders and the starting location roll; a fixed generator makes every run the same.
let seed = 424242;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const CHECKPOINTS = [50, 100, 200] as const;
const LAST_TURN = CHECKPOINTS[CHECKPOINTS.length - 1];
export const MARK_RATE = 18;
export const RATES = [6, MARK_RATE, 45];
export type Arm = 'today' | 'keep';
export const ARMS: Arm[] = ['today', 'keep'];

// ---- stored chains ----

interface StoredTurn { action: string; narration: string; summary: string; reqChars: number }
interface StoredChain { turns: StoredTurn[]; narr: { in: number; out: number } }
export const chains = JSON.parse(readFileSync(path.join(DATA, `${SCRIPT}.json`), 'utf8')) as StoredChain[];
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
export const storedTurns = chains.flatMap((c) => c.turns);
export const IN_CHARS = sum(storedTurns.map((t) => t.reqChars)) / sum(chains.map((c) => c.narr.in));
export const OUT_CHARS = sum(storedTurns.map((t) => t.narration.length)) / sum(chains.map((c) => c.narr.out));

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
function storyOf(n: number, summaryChars: number, narrationChars: number, length: number): Story {
  const raw = [...chains[n].turns];
  for (let k = 1; raw.length <= length; k++) raw.push(...chains[(n + k) % chains.length].turns.slice(1));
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

export function loadWorld(name: string) {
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
export type World = ReturnType<typeof loadWorld>;

/** The bundled world whose narration system prompt is the median size (the upper middle of an even count). */
export function medianWorld(): { name: string; sizes: string; largest: string } {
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
export const LONG_NARRATION = Math.round(recordedReply('narration').length / 100) * 100;
export const LONG_SUMMARY = 290;
/** One `"Name":n,"Name max":n` pair. */
const STAT_REPLY_CHARS = 40;
const NO_MOVE_REPLY = 'NONE';
const NO_ITEMS_REPLY = '{"operations":[]}';

export interface Shape {
  /** The percent of digests the selector drops. */
  rate: number;
  /** Turns a dropped digest rides first; 0 drops it on arrival. */
  lag: number;
  window: number;
  precall: boolean;
  /** 0 keeps the stored lengths. */
  summaryChars: number;
  narrationChars: number;
  /** The most memories a request holds (Limit Memories); absent holds as many as fit. */
  memoryLimit?: number | null;
  /** Formamorph AI: the window holds the prompt alone, with no output reserve or margin. */
  hosted?: boolean;
  /** Turns the story holds at least; absent holds the checkpoints' longest. */
  length?: number;
}
export interface Config extends Shape {
  arm: Arm;
  story: number;
  /** Real verdicts over the turns before, in place of the simulated ones. */
  selection?: StoredMilestoneSelection;
}
export interface Sent { type: AIRequestType; text: string; outChars: number; cachedChars: number; rest: string; request: TurnPassRequest }
export interface Turn { sent: Sent[]; overflow: boolean; selectorOver: boolean; riding: number; storyChars: number; judgedOld: number }
export const MEMORY_TYPES: AIRequestType[] = ['narration', 'thinking', 'milestoneSelect'];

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
const storyKey = (c: Config) => `${c.story}/${c.summaryChars}/${c.narrationChars}/${c.length ?? LAST_TURN}`;
export function storyFor(c: Config): Story {
  const key = storyKey(c);
  const kept = stories.get(key) ?? storyOf(c.story, c.summaryChars, c.narrationChars, c.length ?? LAST_TURN);
  stories.set(key, kept);
  return kept;
}

const serialize = (request: TurnPassRequest) =>
  [`system\n${request.systemPrompt}`, ...request.messages.map((m) => `${m.role}\n${String(m.content)}`)].join('\n\n');

/** The settings and prompts every modeled turn plays under. */
function planInput(world: World, action: string, precall: boolean): TurnPlanInput {
  const { scene } = world;
  const settings: TurnSettings = {
    ...PARITY_SETTINGS, thinkingMode: precall ? 'precall' : 'off', locationAutoApply: false, aiClock: false,
    characterDiaries: false, describeCharacters: false, statCount: world.statRequest.targets.length,
    inventoryDue: (world.world.items?.length ?? 0) > 0, inventorySlots: wearableSlots(world.world).map((slot) => slot.name), stripLinksAndImages: true,
  };
  return {
    action, isGameStarted: true, destinationCount: 1, locationCount: scene.locations.length, hasCurrentLocation: !!scene.location,
    settings, prompts: PARITY_PROMPTS,
  };
}

/** The selector's plan and request over `turns`, the last of which just finished. */
export function selectorTurn(world: World, turns: BandTurn[], selection: StoredMilestoneSelection) {
  const plan = planMilestone(turns, selection, {});
  const [kept, fresh] = [plan.kept, plan.fresh].map((list) => list.map((t) => t.summary!.trim()));
  if (fresh.length !== 1) throw new Error(`turn ${turns.length - 1} judged ${fresh.length} digests`);
  const turnId = turns[turns.length - 1].turnId!;
  const request = milestoneSelectPass.buildRequest(planInput(world, '', false), {
    ...emptyTurnMaterial({ action: '', effectiveAction: '', turnId, baseCtx: world.ctx, destinations: [] }), milestone: { kept, fresh },
  });
  return { plan, request };
}

/** The characters of the selector request that follows turn `n` in `c`'s story, with today's verdicts. */
export function selectorChars(world: World, c: Config, n: number): number {
  const { turns: all } = storyFor(c);
  return serialize(selectorTurn(world, all.slice(0, n + 1), selectionAt(all.slice(0, n), c)).request).length;
}

/** The requests turn `n` sends, in dispatch order. */
export async function buildTurn(world: World, c: Config, n: number): Promise<Turn> {
  const { history, turns: all } = storyFor(c);
  const past = all.slice(0, n);
  const current = all[n];
  const action = String(current.userMsg.content);
  const { scene } = world;
  const input = planInput(world, action, c.precall);
  const selection = c.selection ?? selectionAt(past, c);
  const drop = c.arm === 'keep' ? null
    : resolveMilestoneDrop(agedMilestoneCandidates(past, FLOOR), { seen: new Set(selection.seen), selected: new Set(selection.selected) }, {});
  const system = world.narration(`${storyKey(c)}/${n}`, action, history.slice(0, n * 2));
  const band = buildBandedHistory({
    turns: past, contextWindow: c.window, promptTokens: estimateTokens(system.length), ...historyReserve(!!c.hosted, DEFAULT_MAX_TOKENS),
    verbatimFloor: FLOOR, keywords: [], actionEntities: [], rehydrateCap: 0, milestoneDrop: drop,
    recapPrompt: defaultRecapUserPrompt, nowLine: world.nowLine, stripMedia: true, memoryLimit: c.memoryLimit ?? null,
  });
  const lastStory = [...band.messages].reverse().find((m) => m.role === 'assistant')?.content ?? '';
  const planner = c.precall ? buildPlannerBand({
    turns: past, template: defaultThinkingPrompt, ctx: world.ctx, contextWindow: c.window, verbatimFloor: 1, milestoneDrop: drop,
    recapPrompt: defaultRecapUserPrompt, relevanceScores: null, memoryLimit: c.memoryLimit ?? null, memoryPriority: 0, memoryFloor: FLOOR, stickyIds: null, notes: [], fallbackLastStory: lastStory, stripMedia: true, hosted: !!c.hosted,
  }) : null;

  const reply = (request: TurnPassRequest): string => {
    switch (request.type) {
      case 'narration': return current.gameText;
      case 'summary': return current.summary ?? '';
      case 'choices': return CHOICES_REPLY;
      case 'thinking': return PLAN_REPLY;
      case 'statPick': return JSON.stringify({ stats: world.statRequest.targets.map((t) => `${t.ownerKey}/${t.key}`) });
      case 'statUpdates': return 'x'.repeat(STAT_REPLY_CHARS * world.statRequest.targets.length);
      case 'moveCheck': return 'no';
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

  let judgedOld = 0;
  if (c.arm === 'today') {
    // The queue runs the selector after the turn, over the digests through this one.
    const { plan, request } = selectorTurn(world, all.slice(0, n + 1), selection);
    judgedOld = plan.kept.length;
    const id = judgedOld + 1;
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
    type: request.type, request, text: serialize(request), outChars: text.length, cachedChars: 0,
    rest: JSON.stringify([request.maxTokens, request.systemPrompt, ...request.messages.map((m) => withoutMemories(request.type, String(m.content)))]),
  }));
  const eligible = past.slice(0, Math.max(0, past.length - FLOOR)).filter((t) => !drop?.has(t.turnId!)).length;
  return {
    sent, selectorOver: !!selector && serialize(selector).length / IN_CHARS + selector.maxTokens! > c.window, riding: band.bandTurnIds.length,
    overflow: band.bandTurnIds.length < eligible || band.counts.turnsVerbatim < Math.min(FLOOR, past.length),
    storyChars: storySoFar({ turns: past, memoryDigests: true, verbatimFloor: FLOOR, milestoneDrop: drop, stripMedia: true }).text.length,
    judgedOld,
  };
}

function commonPrefix(a: string, b: string): number {
  const end = Math.min(a.length, b.length);
  let i = 0;
  while (i < end && a.charCodeAt(i) === b.charCodeAt(i)) i++;
  return i;
}

/** Fills in what each request of `turn` shares with an earlier one in it or in `before`. */
export function markCached(turn: Turn, before: Turn): void {
  turn.sent.forEach((s, i) => {
    s.cachedChars = Math.max(...[...before.sent, ...turn.sent.slice(0, i)].map((p) => commonPrefix(s.text, p.text)));
  });
}
