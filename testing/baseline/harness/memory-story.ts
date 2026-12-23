// The memory story scripts, their filled system prompt, their questions and their grader, and the request each memory
// arm sends. Shared by the story probe and the Formamorph AI fact check.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { defaultNarrationUserPrompt, defaultRecapUserPrompt, defaultSystemPrompt } from '@/components/game/GamePrompts';
import { estimateTokens } from '@/lib/memoryUtils';
import { buildBandedHistory, historyReserve, type BandTurn } from '@/lib/turnBanding';
import type { Pins } from './memory-frozen-selector';

/** The limit that the ranked arms measured, the app's default at the time. */
export const RANKED_LIMIT = 12;

export interface Check {
  key: string; question: string; accept: string; reject?: string;
  /** The turn the fact comes from, 1 for the first step, and the pattern its summary matches. */
  source: number; captured: string;
  /** The turns after which the question is asked; absent asks it at the end. */
  ask?: number[];
  kind?: 'open' | 'replaced' | 'pair-ended' | 'pair-open';
  /** Names the two similar threads of which one ends. */
  pair?: string;
  examples?: { right: string[]; wrong: string[]; summary: string[]; notSummary: string[] };
}
/** A played step that bears on a check's fact without naming it. */
export interface Cue {
  turn: number; key: string;
  /** `recall`: the pattern finds the fact used. `stale`: it finds a finished thread treated as open. */
  kind: 'recall' | 'stale';
  pattern: string; examples: { hit: string[]; miss: string[] };
}
/** A played action about the open thread of a pair, right after turn `at`; it is not part of the story after that. */
export interface TwinCue {
  key: string; pair: string; twin: string; at: number[]; action: string; open: string; ended: string;
  examples: { open: string[]; ended: string[]; other: string[] };
}
export interface Checkpoint { at: number; window: number }
export interface Step { action: string; hot?: boolean }
export interface StoryScript {
  world: string; location: string; trait: string; entities: Array<{ name: string; type: string; description: string }>;
  opener: string; steps: Step[]; checks: Check[]; cues?: Cue[];
  /** When the questions are asked, and the context window of that request. */
  checkpoints?: Checkpoint[];
}
export interface Msg { role: string; content: string }

export const FLOOR = 4;
export const CONTEXT = 10_000;
export const MAX_TOKENS = 500;

const SCRIPT_DIR = 'testing/baseline/harness';
/** The scripts written blind. */
export const BLIND_SCRIPTS = ['orbital', 'harbor', 'court'];
export function loadScript(name: string): StoryScript {
  const file = path.resolve(SCRIPT_DIR, name === 'facts' ? 'memory-story-script.json' : `memory-story-${name}.json`);
  if (!existsSync(file)) throw new Error(`no story script '${name}'`);
  return JSON.parse(readFileSync(file, 'utf8')) as StoryScript;
}
export const factsScript = () => loadScript('facts');
export function loadTwins(name: string): TwinCue[] {
  const file = path.resolve(SCRIPT_DIR, `memory-story-twins-${name}.json`);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as TwinCue[]) : [];
}

/** The shipped template with the story filled in; a chip with no value here leaves nothing. */
export const fill = (template: string, values: Array<[string, string]>) =>
  template.replace(/<([A-Z][A-Z ]+(?:\|[^>]*)?)>/g, (_, chip: string) => {
    const value = values.find(([key]) => chip === key || chip.startsWith(`${key}|`) || chip.startsWith(`${key}.`))?.[1];
    if (!value) return '';
    const opt = (name: string) => (chip.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? '');
    const header = opt('header');
    return `${header ? `## ${header}\n` : ''}${opt('pre')}${value}${opt('post')}`;
  }).replace(/\n{3,}/g, '\n\n');

const castLine = (e: StoryScript['entities'][number]) => `- **${e.name}** (${e.type}): ${e.description}`;
const locationLine = (story: StoryScript) => `- **name:** ${story.location}`;

export function systemPromptOf(story: StoryScript): string {
  const entMd = story.entities.map(castLine).join('\n');
  /** Values by chip: the exact chip, or its name and first options. A chip's header and lead-in ride with its value. */
  const values: Array<[string, string]> = [
    ['LENGTH GUIDANCE', 'Write at most 4 short paragraphs.'],
    ['WORLD DESCRIPTION', story.world],
    ['PERSONA|norange', story.trait],
    ['LOCATION|markdown', locationLine(story)],
    ['ENTITIES|roster', entMd],
    ['LANGUAGE', 'English'],
  ];
  const system = fill(defaultSystemPrompt, values);
  assertStory(story, [{ role: 'system', content: system }]);
  return system;
}

/** Memory Priority's ranking: a score for every memory, the selector's stored weights, and last turn's band. */
export interface Ranking { scores: Map<string, number>; weights?: Map<string, number>; sticky?: ReadonlySet<string> }

export const bandTurn = (i: number, action: string, narration: string, summary: string): BandTurn =>
  ({ index: i, turnId: `t${i}`, userMsg: { role: 'user', content: action }, gameText: narration, summary });

/** `old` is the app's trimming: the opening and the newest two stay longest, and the oldest of the rest leaves first. `new` keeps the opening longest, then the pins. */
export type Trimming = 'old' | 'new';
/** `shipped` sends the current turn inside the app's narration user message; history keeps the bare action. */
export type UserMessage = 'bare' | 'shipped';
/** `hosted` holds the window to the prompt alone, as Formamorph AI's requests do. */
export interface RequestOptions { window?: number; trimming?: Trimming; pins?: Pins; ranking?: Ranking; user?: UserMessage; hosted?: boolean }
export interface StoryRequest {
  messages: Msg[]; bandIds: string[];
  /** Memories the arm chose, and how many of them the window or the limit left out. */
  eligible: number; trimmed: number;
}

/** The narration request over `turns` without the memories in `drop`. */
export function storyRequest(system: string, turns: BandTurn[], drop: Set<string> | null, action: string, options: RequestOptions = {}): StoryRequest {
  const { window = CONTEXT, trimming = 'old', pins = {}, ranking, user = 'bare', hosted = false } = options;
  const current = user === 'shipped' ? fill(defaultNarrationUserPrompt, [['PLAYER ACTION', action]]) : action;
  if (ranking && trimming === 'new') throw new Error('the new trimming has no ranked form');
  const ridden = ranking?.weights ? turns.map((t) => ({ ...t, importance: ranking.weights!.get(t.turnId!) })) : turns;
  const bandWithout = (out: Set<string>) => buildBandedHistory({
    turns: ridden, contextWindow: window, promptTokens: estimateTokens(system.length + current.length), ...historyReserve(hosted, MAX_TOKENS),
    verbatimFloor: FLOOR, keywords: [], actionEntities: [], rehydrateCap: 0, recapPrompt: defaultRecapUserPrompt, milestoneDrop: out,
    relevanceScores: ranking?.scores ?? null, memoryLimit: ranking ? RANKED_LIMIT : null, memoryPriority: ranking ? 1 : 0, stickyIds: ranking?.sticky ?? null,
  });
  const out = new Set(drop);
  let band = bandWithout(out);
  const digests = turns.slice(0, turns.length - band.counts.turnsVerbatim).filter((t) => t.summary?.trim()).map((t) => t.turnId!);
  const eligible = digests.filter((id) => !out.has(id));
  if (trimming === 'new') {
    const opening = turns.find((t) => t.summary?.trim())?.turnId;
    const rank = (id: string) => (id === opening ? 2 : pins[id] === 'keep' ? 1 : 0);
    const leaving = [...eligible].sort((x, y) => rank(x) - rank(y));
    for (let left = 0; band.bandTurnIds.length < eligible.length - left; left++) {
      out.add(leaving[left]);
      band = bandWithout(out);
    }
  }
  return {
    messages: [
      { role: 'system', content: system },
      ...band.messages.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: current },
    ],
    bandIds: band.bandTurnIds, eligible: eligible.length, trimmed: eligible.length - band.bandTurnIds.length,
  };
}

/** Throws when a request lost the story's world, trait, location or cast. */
export function assertStory(story: StoryScript, messages: Msg[]): void {
  const system = messages[0]?.role === 'system' ? messages[0].content : '';
  const parts: Array<[string, string]> = [
    ['world', story.world], ['trait', story.trait], ['location', story.location && locationLine(story)],
    ...story.entities.map((e): [string, string] => [`cast member ${e.name}`, e.description && castLine(e)]),
  ];
  for (const [part, text] of parts) if (!text || !system.includes(text)) throw new Error(`the request lost the ${part}`);
}

/** A check's question, with no hint that the story may not say. */
export const replayQuestion = (check: Check) =>
  `Pause the story. Answer this question about it in one short sentence, from what the story above says. ${check.question}`;

export const hit = (pattern: string | undefined, text: string) => pattern !== undefined && new RegExp(pattern, 'i').test(text);
/** A reply that says the story does not tell. */
const REFUSAL = "(\\bnot|n't) ((yet|been|explicitly|clearly|currently|fully) ){0,3}(stat|specif|mention|confirm|establish|indicat|show|say|said|clear\\b)";
export const graded = (check: Check, reply: string) =>
  hit(check.accept, reply) && !hit(check.reject, reply) && !hit(REFUSAL, reply);
