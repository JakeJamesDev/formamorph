// The memory story script, its filled system prompt, its questions and their grader. Shared by the story probe
// and the Formamorph AI fact check.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defaultRecapUserPrompt, defaultSystemPrompt } from '@/components/game/GamePrompts';
import { estimateTokens } from '@/lib/memoryUtils';
import { buildBandedHistory, type BandTurn } from '@/lib/turnBanding';

export interface Check { key: string; question: string; present: string; accept: string; reject?: string; source: number; captured: string }
export interface Step { action: string; hot?: boolean }
export interface StoryScript {
  world: string; location: string; trait: string; entities: Array<{ name: string; type: string; description: string }>;
  opener: string; steps: Step[]; checks: Check[];
}
export interface Msg { role: string; content: string }

export const FLOOR = 4;
const CONTEXT = 10_000;
export const MAX_TOKENS = 500;

export const factsScript = () =>
  JSON.parse(readFileSync(path.resolve('testing/baseline/harness/memory-story-script.json'), 'utf8')) as StoryScript;

/** The shipped template with the story filled in; a chip with no value here leaves nothing. */
export const fill = (template: string, values: Array<[string, string]>) =>
  template.replace(/<([A-Z][A-Z ]+(?:\|[^>]*)?)>/g, (_, chip: string) => {
    const value = values.find(([key]) => chip === key || chip.startsWith(`${key}|`) || chip.startsWith(`${key}.`))?.[1];
    if (!value) return '';
    const opt = (name: string) => (chip.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? '');
    const header = opt('header');
    return `${header ? `## ${header}\n` : ''}${opt('pre')}${value}${opt('post')}`;
  }).replace(/\n{3,}/g, '\n\n');

export function systemPromptOf(story: StoryScript): string {
  const entMd = story.entities.map((e) => `- **${e.name}** (${e.type}): ${e.description}`).join('\n');
  /** Values by chip: the exact chip, or its name and first options. A chip's header and lead-in ride with its value. */
  const values: Array<[string, string]> = [
    ['LENGTH GUIDANCE', 'Write at most 4 short paragraphs.'],
    ['WORLD DESCRIPTION', story.world],
    ['PERSONA|norange', story.trait],
    ['LOCATION|markdown', `- **name:** ${story.location}`],
    ['ENTITIES|norange', entMd],
    ['LANGUAGE', 'English'],
  ];
  const system = fill(defaultSystemPrompt, values);
  for (const text of [story.world, story.trait, story.location, entMd])
    if (!system.includes(text)) throw new Error(`the system prompt lost '${text.slice(0, 40)}'`);
  return system;
}

export const bandTurn = (i: number, action: string, narration: string, summary: string): BandTurn =>
  ({ index: i, turnId: `t${i}`, userMsg: { role: 'user', content: action }, gameText: narration, summary });

/** The narration request over `turns` without the memories in `drop`. */
export function storyRequest(system: string, turns: BandTurn[], drop: Set<string> | null, action: string): { messages: Msg[]; bandIds: string[] } {
  const band = buildBandedHistory({
    turns, contextWindow: CONTEXT, promptTokens: estimateTokens(system.length + action.length), maxTokens: MAX_TOKENS,
    verbatimFloor: FLOOR, keywords: [], actionEntities: [], rehydrateCap: 0, recapPrompt: defaultRecapUserPrompt, milestoneDrop: drop,
  });
  return {
    messages: [
      { role: 'system', content: system },
      ...band.messages.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: action },
    ],
    bandIds: band.bandTurnIds,
  };
}

/** A check's question, with no hint that the story may not say. */
export const replayQuestion = (check: Check) =>
  `Pause the story. Answer this question about it in one short sentence, from what the story above says. ${check.question}`;

export const hit = (pattern: string | undefined, text: string) => pattern !== undefined && new RegExp(pattern, 'i').test(text);
/** A reply that says the story does not tell. */
const REFUSAL = "(\\bnot|n't) ((yet|been|explicitly|clearly|currently|fully) ){0,3}(stat|specif|mention|confirm|establish|indicat|show|say|said|clear\\b)";
export const graded = (check: Check, reply: string) =>
  hit(check.accept, reply) && !hit(check.reject, reply) && !hit(REFUSAL, reply);
