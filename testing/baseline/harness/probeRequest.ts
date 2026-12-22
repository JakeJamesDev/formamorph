// Hand-written probe cases as the requests the game sends: the case becomes an authored scene, and the production chip
// values and builders render it. A request that still holds a chip tag throws here, before anything is sent.
import { defaultChoicesPrompt, defaultChoicesUserPrompt, defaultNarrationUserPrompt, defaultSystemPrompt } from '@/components/game/GamePrompts';
import { authoredChipScene } from '@/lib/chipValues/authoredScene';
import type { ChipScene, SceneMention } from '@/lib/chipValues/chipScene';
import { chipValues, sceneEntityChipValues } from '@/lib/chipValues/chipValues';
import { firstRoutine } from '@/lib/entityKind';
import { parsePlaceholderText } from '@/lib/placeholders';
import { renderPromptTemplate } from '@/lib/promptTemplate';
import { layerValues } from '@/lib/promptValues';
import { buildNarrationPrompt } from '@/lib/turnPipeline/narrationPrompt';
import { choicesSystemPrompt } from '@/lib/turnPipeline/turnPasses';
import type { ChatMessage, Entity, GameLocation, Stat, Trait, WorldOverview } from '@/types';

/** The setting every case of a probe shares, as `planning-cases.json` spells it. */
export interface ProbeStage { world: string; playerTrait: string; location: string }
export interface ProbeEntity { name: string; description: string; type: string }

// The opening alone: a tag's affixes hold any character, so its end is not worth finding.
const TAG_OPENING = /<[A-Z][A-Z ]*[A-Z](?=[|>])/g;

/** Every chip tag left in a text, by its opening: prompt chips and tags shaped like one, then placeholder chips. */
export function leftoverTags(text: string): string[] {
  const placeholders = parsePlaceholderText(text).flatMap((s) => (s.type === 'variable' ? [s.token] : []));
  return [...new Set([...[...text.matchAll(TAG_OPENING)].map((m) => m[0]), ...placeholders])];
}

/** The messages unchanged. Throws when one still holds a chip tag, since the model would read the tag as text. */
export function assertRendered(messages: ChatMessage[]): ChatMessage[] {
  const left = messages.flatMap((m, i) => leftoverTags(String(m.content)).map((tag) => `${tag} in message ${i} (${m.role})`));
  if (left.length) throw new Error(`unrendered chip tags: ${left.join(', ')}`);
  return messages;
}

/** One case as a scene: the stage's place with the case's entities standing in it, and each stat reading as its one word. */
export function probeScene(stage: ProbeStage, entities: ProbeEntity[], stats: Record<string, string>, mention: SceneMention): ChipScene {
  const [name, ...rest] = stage.location.split(' - ');
  const place = { id: 'probe-place', name, aiDescription: rest.join(' - '), aiSummary: rest.join(' - '), isStarting: true } as GameLocation;
  const cast = entities.map((e, i): Entity => ({
    id: `probe-entity-${i}`, name: e.name, type: e.type, aiDescription: e.description, aiSummary: e.description, kind: 'unique',
    routines: [firstRoutine([{
      id: `start-${i}`, place: place.id, weight: 1, schedule: [{ id: `stay-${i}`, time: 'allDay', action: { kind: 'stay', place: place.id } }],
    }])],
  }));
  const scene = authoredChipScene({
    worldOverview: { name: 'Probe', systemPrompt: stage.world } as WorldOverview,
    stats: Object.entries(stats).map(([stat, word]): Stat => ({
      id: stat, name: stat, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [{ id: `${stat}-word`, threshold: 100, description: word }],
    })),
    locations: [place],
    entities: cast,
    traits: [{ id: 'identity', name: 'Identity', aiDescription: stage.playerTrait, isDefault: true, modifiers: [] } as Trait],
  });
  return { ...scene, mention };
}

export interface NarrationCase { entities: ProbeEntity[]; prevNarration: string; action: string }
export interface NarrationOptions {
  /** The prompts to render, in place of the shipped ones. */
  prompts?: { system: string; user: string };
  /** Sends the action with no user template, which the game never does. */
  bare?: boolean;
  maxTokens: number;
}

/** One narration turn with Thinking off and Markdown on: the rendered system prompt, the page before it, and the action. */
export function narrationRequest(stage: ProbeStage, c: NarrationCase, { prompts, bare = false, maxTokens }: NarrationOptions): ChatMessage[] {
  const { system, user } = prompts ?? { system: defaultSystemPrompt, user: defaultNarrationUserPrompt };
  const history: ChatMessage[] = [{ role: 'assistant', content: c.prevNarration }];
  const scene = probeScene(stage, c.entities, { Resolve: 'steady' }, { action: c.action, narration: c.prevNarration });
  const { prompt } = buildNarrationPrompt({
    template: system, ctx: chipValues(scene), action: c.action, history, dictionary: [],
    actionVec: null, semanticLore: false, embedVectors: new Map(),
    language: 'English', paragraphLimit: 'auto', maxTokens, markdownOutput: true, sectionStyle: 'markdown', resolvePH: (text) => text,
  });
  return assertRendered([
    { role: 'system', content: prompt }, ...history,
    { role: 'user', content: bare ? c.action : renderPromptTemplate(user, { '<PLAYER ACTION>': c.action }) },
  ]);
}

/** One choices request over a passage, with the cast the game lists for it. */
export function choicesRequest(stage: ProbeStage, c: { entities: ProbeEntity[]; narration: string }, prompts = { system: defaultChoicesPrompt, user: defaultChoicesUserPrompt }): ChatMessage[] {
  const scene = probeScene(stage, c.entities, { Resolve: 'steady', Guile: 'sharp' }, { action: '', narration: c.narration });
  const values = layerValues(chipValues(scene), sceneEntityChipValues(scene, scene.presentIds));
  return assertRendered([
    { role: 'system', content: choicesSystemPrompt(prompts.system, 'English', values) },
    { role: 'user', content: renderPromptTemplate(prompts.user, { '<NARRATION>': c.narration }) },
  ]);
}

export interface ChatOptions { endpoint: string; model: string; maxTokens: number; token: string; sampler: Record<string, number> }
export interface ChatReply { content: string; cut: boolean; tokens: number }

/** Sends one request with thinking off. */
export async function chat({ endpoint, model, maxTokens, token, sampler }: ChatOptions, messages: ChatMessage[], seed: number): Promise<ChatReply> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify({ model, messages, seed, max_tokens: maxTokens, reasoning_effort: 'none', stream: false, ...sampler }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`);
  const body = await res.json() as { choices?: { message?: { content?: string | null }; finish_reason?: string }[]; usage?: { completion_tokens?: number } };
  return {
    content: (body.choices?.[0]?.message?.content ?? '').trim(),
    cut: body.choices?.[0]?.finish_reason === 'length',
    tokens: body.usage?.completion_tokens ?? 0,
  };
}

/** The options the hand-written case probes share. A sampler is sent only when its flag sets one, as the game's unpinned stages do. */
export function probeOptions(argv: string[], defaults: { runs: number; maxTokens: number }) {
  const value = (flag: string, fallback: string) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : fallback);
  const sampler: Record<string, number> = {
    ...(argv.includes('--temp') && { temperature: Number(value('--temp', '')) }),
    ...(argv.includes('--reppen') && { repetition_penalty: Number(value('--reppen', '')) }),
  };
  return {
    endpoint: value('--endpoint', 'https://api.lyonade.net/v1/chat/completions'),
    model: value('--model', 'default'),
    token: value('--token', process.env.PROBE_TOKEN || ''),
    maxTokens: Number(value('--max', String(defaults.maxTokens))),
    runs: Number(value('--runs', String(defaults.runs))),
    seed: Number(value('--seed', '7')),
    only: value('--only', ''),
    source: value('--source', ''),
    sampler,
  };
}

/** Where each match of a pattern sits in a reply, as run-record evidence. */
export const evidenceOf = (label: string, matches: Iterable<RegExpMatchArray>) =>
  [...matches].map((m) => ({ target: 'output', label, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length }));
