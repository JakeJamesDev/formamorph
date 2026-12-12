// The planning probe's turns with everything a request needs: the scene, the history, and the Thinking off request.
// Captured turns keep their recorded prompt on today's roster; scripted ones are built by the app's own prompt code.
import path from 'node:path';
import { defaultNarrationUserPrompt, defaultNowLinePrompt, defaultRecapUserPrompt, defaultSystemPrompt, planDirective } from '@/components/game/GamePrompts';
import { authoredChipScene, type AuthoredWorld } from '@/lib/chipValues/authoredScene';
import type { ChipScene } from '@/lib/chipValues/chipScene';
import { chipValues } from '@/lib/chipValues/chipValues';
import { matchNames } from '@/lib/entityMatch';
import { estimateTokens } from '@/lib/memoryUtils';
import { lengthGuidance } from '@/lib/outputLength';
import { openingFold } from '@/lib/openingState';
import { playsAs } from '@/lib/owners';
import { renderPromptTemplate } from '@/lib/promptTemplate';
import { ownerStatParts } from '@/lib/statContext';
import { buildLens, EMPTY_LENS } from '@/lib/testBench/lens';
import { lensStartPicks, type OpeningWorld } from '@/lib/testBench/opening';
import { enabledStats } from '@/lib/traitEffects';
import { buildBandedHistory, type BandTurn } from '@/lib/turnBanding';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import type { ChatMessage, DictionaryEntry, Entity, GameLocation, PlaceholderRolls } from '@/types';
import { caseOf, controlRequest, loadWorlds, readJson, rosterMatches, turnScene, type Turn, type WorldCtx, type WorldKey } from '../capturedTurns';
import type { Message } from '../retrievalScore';
import { recordUses } from './records';
import { SAMPLE_FILE, sampleEntry, type Sample } from './sample';
import type { Mood, Part, PastTurn, PlanningTurn } from './shapes';

export const STORIES_FILE = 'testing/baseline/planning-stories.json';

/** The app's default for how many recent turns narration reads word for word. */
export const VERBATIM_TURNS = 4;
/** The shipped window and reply limit, written out because a checkout's `.env.local` can move the app's own constants. */
export const CONTEXT_WINDOW = 10750;
export const MAX_TOKENS = 1024;
/** The action the app records for the opening turn. */
const START = 'START GAME';

/** One turn of a scripted story: the action, and the narration and digest that answered it. */
interface StoryTurn {
  /** Absent on the opening. */
  action?: string;
  /** Set on a turn the sample takes: whether the narration before it leaves something urgent open. */
  mood?: Mood;
  /** Where the player stands and who is with them when they act, where that differs from the turn before. */
  place?: string;
  here?: string[];
  narration?: string;
  digest?: string;
}
export interface Story {
  id: string;
  world: WorldKey;
  part: Part;
  /** The world's placeholder values in this playthrough, by placeholder name. */
  rolls?: Record<string, string>;
  turns: StoryTurn[];
}

/** A captured turn the sample takes, with its tag. */
export interface CapturedPick { id: string; part: Part; mood: Mood }

/** A fixed turn and what a request for it is built from. */
export interface PlanningCase {
  turn: PlanningTurn;
  /** The scene every arm renders, with the lore that fired this turn. */
  scene: ChipScene;
  /** The world's lore, resolved; an entry turned off carries `enabled: false`. */
  lore: DictionaryEntry[];
  /** The past turns as the app's history code reads them, for the planner's own window. */
  band: BandTurn[];
  /** Arm 1: what Thinking off sends. */
  off: Message[];
}

const bandOf = (past: readonly PastTurn[]): BandTurn[] => past.map((t, i) => ({
  index: 2 * i + 1, turnId: `t${i}`, userMsg: { role: 'user', content: t.action }, gameText: t.narration ?? '', summary: t.digest ?? undefined,
}));

/** The story as narration reads it under the app's defaults, beside a system prompt of this length. */
export function narrationHistory(band: BandTurn[], scene: ChipScene, system: string): ChatMessage[] {
  return buildBandedHistory({
    turns: band, contextWindow: CONTEXT_WINDOW, promptTokens: estimateTokens(system.length), maxTokens: MAX_TOKENS, verbatimFloor: VERBATIM_TURNS,
    keywords: [], actionEntities: [], rehydrateCap: 0, recapPrompt: defaultRecapUserPrompt, nowLine: renderPromptTemplate(defaultNowLinePrompt, chipValues(scene)),
  }).messages;
}

/** The line that closes a recap: where the player is, and who is with them. */
const NOW_LINE = /\n\nNow you are at .*?(?:, with (.+) present)?; the scene is already underway\.$/;

/** A captured opening: its narration where turn 1's request holds it, and its digest from the first recap. */
function capturedOpening(turns: readonly Turn[]): PastTurn {
  const [, , narration] = turns[0].messages;
  const opened = turns[0].messages[1]?.content === START;
  const recapped = turns.find((t) => t.messages[1]?.content === defaultRecapUserPrompt);
  const body = recapped ? String(recapped.messages[2].content).replace(NOW_LINE, '') : '';
  const next = [...(recapped?.digests ?? [])].sort((a, b) => a[0] - b[0]).map(([, d]) => body.indexOf(d.trim())).find((at) => at > 0);
  return { action: START, narration: opened ? String(narration.content) : null, digest: body.slice(0, next).trim() || null };
}

/** The story before a captured turn, opening first. An empty logged reply is text the capture does not hold. */
export const capturedPast = (turns: readonly Turn[], turn: Turn): PastTurn[] => [
  capturedOpening(turns.filter((t) => t.script === turn.script)),
  ...[...turn.narrations].sort((a, b) => a[0] - b[0]).map(([n, narration]) => ({
    action: turn.actions.get(n) ?? '', narration: narration.trim() ? narration : null, digest: turn.digests.get(n) ?? null,
  })),
];

/** Who the captured recap's closing line says is in the scene; everyone here when the request has no recap. */
export function capturedInScene(turn: Turn, { hereIds }: { hereIds: string[] }, entities: readonly { id: string; name: string }[]): string[] {
  if (turn.messages[1]?.content !== defaultRecapUserPrompt) return hereIds;
  const names = NOW_LINE.exec(String(turn.messages[2].content))?.[1]?.split(', ') ?? [];
  return entities.filter((e) => names.includes(e.name)).map((e) => e.id);
}

/** The scene at a place with the traits and stats a new game settles; an authored scene alone holds every default trait, gated or not. */
export function openingScene(world: AuthoredWorld, location: GameLocation, rolls: PlaceholderRolls): ChipScene {
  const picks = lensStartPicks(world as OpeningWorld, buildLens(world as OpeningWorld, EMPTY_LENS));
  const ownedTraits = Object.fromEntries(Object.entries(picks.owners).map(([id, ids]) => [id, [...ids]]));
  const { state } = openingFold(world, { traits: [...picks.global], owned: ownedTraits });
  const ownedStats = Object.fromEntries((state.owners ?? []).map((o) => [o.id, enabledStats([...o.stats], o.enabled)]));
  const base = authoredChipScene(world, { location, rolls, activeTraitIds: [...picks.global], stats: enabledStats([...state.stats], state.enabled) });
  return { ...base, ownedTraits, ownedStats, playedStats: ownerStatParts(base.playedEntities ?? [], ownedStats) };
}

/** Lore that describes the player: no arm can bring it in, so it is no record of the world. */
const PLAYER_LORE: Partial<Record<WorldKey, readonly string[]>> = { 'vane-hollow': ['The Surveyor'] };

/** The worlds' lore about a pack or a body of people. */
const GROUP_LORE = ['Garrison', 'Old Kings', 'Night Watch', 'Hollow Council', 'Stonewrights', 'Grey Runners'];

/** Whether a name stands for a creature or a group, by the entity's type or the lists above. A name the plan made up counts as neither. */
export function isCreatureOrGroup(entities: readonly Entity[], name: string): boolean {
  const entity = entities.find((e) => matchNames(name, [e.name, ...(e.aliases ?? [])], { partial: false }).length);
  return entity ? entity.type === 'Creature' : matchNames(name, GROUP_LORE, { partial: false }).length > 0;
}

/** The lore that counts as records of the world. */
export const worldLore = (world: WorldKey, lore: readonly DictionaryEntry[]) => lore.filter((e) => !PLAYER_LORE[world]?.includes(e.name ?? ''));

const sourceOf = (world: WorldKey, ctx: WorldCtx, lore: readonly DictionaryEntry[]) => ({
  locations: ctx.data.locations, entities: ctx.data.entities, lore: worldLore(world, lore), played: (e: WorldCtx['data']['entities'][number]) => playsAs(e, undefined),
});

/** The record list's rolls show the same values the prompt does. */
const resolvedLore = (lore: readonly DictionaryEntry[], scene: ChipScene) => lore.map((e) => ({ ...e, value: scene.resolve(e.value) }));

const last = (action: string): Message => ({ role: 'user', content: renderPromptTemplate(defaultNarrationUserPrompt, { '<PLAYER ACTION>': action }) });

/** A captured prompt with the length line the shipped reply limit writes; the captures ran under a smaller limit. */
export function shippedLength(system: string): string {
  const line = /Write at most \d+ short paragraphs\./;
  if (!line.test(system)) throw new Error('a captured prompt holds no length line');
  return system.replace(line, lengthGuidance('auto', MAX_TOKENS));
}

function capturedCase(ctx: WorldCtx, turns: readonly Turn[], { id, part, mood }: CapturedPick): PlanningCase {
  const turn = turns.find((t) => caseOf(t) === id);
  if (!turn) throw new Error(`${id} is no captured turn`);
  const { scene: base, state, lore } = turnScene(ctx, turn);
  if (!state.location || state.unmatchedHere.length) throw new Error(`${id} shows a place or person the world file does not hold: ${state.unmatchedHere.join(', ') || 'no place'}`);
  const past = capturedPast(turns, turn);
  if (past.slice(-VERBATIM_TURNS).some((t) => !t.narration)) throw new Error(`${id} follows a narration the capture does not hold`);
  const scene: ChipScene = {
    ...openingScene(ctx.data, state.location, ctx.rolls[turn.script]),
    presentIds: base.presentIds, inSceneIds: capturedInScene(turn, state, ctx.data.entities), lore: base.lore, mention: base.mention,
  };
  const { messages } = controlRequest(ctx, turn, scene);
  const system = shippedLength(String(messages[0].content));
  const band = bandOf(past);
  return {
    turn: {
      id, part, source: 'captured', world: turn.world, mood, action: turn.action, past,
      locationId: state.location.id, hereIds: state.hereIds, records: recordUses(sourceOf(turn.world, ctx, lore), past, turn.action),
    },
    scene, lore: resolvedLore(lore, scene), band,
    // The captures ran on a smaller window, so the history is built again for today's; the last message stays as captured.
    off: [{ role: 'system', content: system }, ...narrationHistory(band, scene, system), messages.at(-1)!],
  };
}

/** The placeholder rolls a story fixes, by placeholder id. */
function storyRolls(ctx: WorldCtx, story: Story): PlaceholderRolls {
  const placeholders = ctx.data.placeholders ?? [];
  const missing = placeholders.filter((p) => !story.rolls?.[p.name]).map((p) => p.name);
  if (missing.length) throw new Error(`${story.id} rolls no value for ${missing.join(', ')}`);
  return { world: Object.fromEntries(placeholders.map((p) => [p.id, story.rolls![p.name]])) };
}

/** Every tagged turn of a scripted story. */
export function storyCases(ctx: WorldCtx, story: Story): PlanningCase[] {
  const rolls = storyRolls(ctx, story);
  const find = <T extends { id: string; name: string }>(records: readonly T[], name: string) => {
    const hit = records.find((r) => r.name === name);
    if (!hit) throw new Error(`${story.id} names ${name}, which ${story.world} does not hold`);
    return hit;
  };
  const out: PlanningCase[] = [];
  const past: PastTurn[] = [];
  let place = '';
  let here: string[] = [];
  for (const [n, step] of story.turns.entries()) {
    place = step.place ?? place;
    here = step.here ?? here;
    if (step.mood) {
      const location = find(ctx.data.locations, place);
      const hereIds = here.map((name) => find(ctx.data.entities, name).id);
      const action = step.action ?? '';
      const scene: ChipScene = { ...openingScene(ctx.data, location, rolls), presentIds: hereIds, inSceneIds: hereIds, mention: { action, narration: past.at(-1)?.narration ?? '' } };
      const live = ctx.lore.filter((e) => e.enabled !== false);
      const { prompt, dictionaryDebug } = buildNarrationPrompt({
        template: defaultSystemPrompt, ctx: chipValues(scene), action, dictionary: live,
        history: past.flatMap((t): ChatMessage[] => [{ role: 'user', content: t.action }, { role: 'assistant', content: JSON.stringify({ narration: t.narration }) }]),
        actionVec: null, semanticLore: false, embedVectors: new Map(), language: 'English', paragraphLimit: 'auto', maxTokens: MAX_TOKENS,
        markdownOutput: true, sectionStyle: 'markdown', resolvePH: scene.resolve,
      });
      const fired = new Set(dictionaryDebug.report.filter((r) => r.activated).map((r) => r.entryId));
      const lore = resolvedLore(ctx.lore, scene);
      const band = bandOf(past);
      out.push({
        turn: {
          id: `${story.world}/${story.id}#${n}`, part: story.part, source: 'scripted', world: story.world, mood: step.mood, action, past: [...past],
          locationId: location.id, hereIds, records: recordUses(sourceOf(story.world, ctx, ctx.lore), past, action),
        },
        scene: { ...scene, lore: lore.filter((e) => fired.has(e.id)) }, lore, band,
        off: [{ role: 'system', content: prompt }, ...narrationHistory(band, scene, prompt), last(action)],
      });
    }
    if (step.narration) past.push({ action: step.action ?? START, narration: step.narration, digest: step.digest ?? null });
  }
  return out;
}

/** Every case of the picked captured turns and the scripted stories, in world order. */
export async function buildCases(runs: string, picks: readonly CapturedPick[], stories: readonly Story[]): Promise<PlanningCase[]> {
  const out: PlanningCase[] = [];
  for (const [world, { ctx, turns }] of await loadWorlds(runs, null)) {
    out.push(...picks.filter((p) => p.id.startsWith(`${world}/`)).map((p) => capturedCase(ctx, turns, p)));
    out.push(...stories.filter((s) => s.world === world).flatMap((s) => storyCases(ctx, s)));
  }
  return out;
}

export const loadStories = () => readJson<{ stories: Story[] }>(path.resolve(STORIES_FILE)).stories;
export const loadSample = () => readJson<Sample>(path.resolve(SAMPLE_FILE));

/** The built case of every sample entry, in file order. A turn whose tags or records no longer match its entry stops the run. */
export function matchSample(sample: Sample, cases: readonly PlanningCase[]): PlanningCase[] {
  const built = new Map(cases.map((c) => [c.turn.id, c]));
  const out = sample.turns.map((entry) => {
    const found = built.get(entry.id);
    if (!found) throw new Error(`${entry.id} is in ${SAMPLE_FILE}, and no story holds it`);
    if (JSON.stringify(sampleEntry(found.turn)) !== JSON.stringify(entry)) throw new Error(`${entry.id} differs from ${SAMPLE_FILE}`);
    return found;
  });
  if (built.size !== out.length) throw new Error(`the stories hold ${built.size} tagged turns and ${SAMPLE_FILE} ${out.length}`);
  return out;
}

/** The sample's cases, built again and held to the file. */
export async function loadCases(runs: string): Promise<PlanningCase[]> {
  const sample = loadSample();
  return matchSample(sample, await buildCases(runs, sample.turns.filter((t) => t.source === 'captured'), loadStories()));
}

/** What makes a case's Off request unfit to measure, one line each. */
export function offProblems({ turn, scene, off }: PlanningCase): string[] {
  const problems: string[] = [];
  if (off.some((m) => String(m.content).includes(planDirective('').trim()))) problems.push(`${turn.id} carries a plan directive`);
  if (!rosterMatches(scene, String(off[0].content))) problems.push(`${turn.id} has an entity block the shipped chip does not render`);
  if (!off.some((m) => m.content === turn.past.at(-1)?.narration)) problems.push(`${turn.id} leaves out the latest narration`);
  return problems;
}
