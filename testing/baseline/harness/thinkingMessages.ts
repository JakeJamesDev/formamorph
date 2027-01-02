// The two requests thinking-messages-probe compares in each Thinking Mode, and what it reads off a page without a judge.
import type { ThinkingMode } from '@/contexts/SettingsContext';
import type { ToldAction } from '@/lib/actionList';
import { narrationPass } from '@/lib/turnPipeline/turnPasses';
import type { TurnMaterial, TurnPrompts } from '@/lib/turnPipeline/turnPlan';
import { testInput } from '@/lib/turnPipeline/turnTestInputs';
import type { ChatMessage } from '@/types';
import { splitQuotes } from './speech-attrib.mjs';

/** `bare` sends the action and the plan message alone. `full` also sends the User, Direction, Actions and Effects Messages. */
export type MessageArm = 'bare' | 'full';

/**
 * The narration messages of one turn under `arm`. Both arms go through the real pass with thinking off, which sends
 * every message that has data, so the comparison stands whatever a mode sends in the app.
 */
export function narrationMessages(mode: ThinkingMode, arm: MessageArm, turn: { action: string; toldActions: ToldAction[] }, prompts: TurnPrompts, material: TurnMaterial): ChatMessage[] {
  const request = narrationPass.buildRequest(testInput({
    ...turn,
    prompts: {
      ...prompts,
      ...(arm === 'bare' && { narrationUser: '<PLAYER ACTION>', oocDirective: '', actionList: '', effects: '' }),
      // The pass holds one plan message in this place. Inline thinking's is the instruction to plan.
      ...(mode === 'inline' && { turnPlan: prompts.inlinePlan }),
    },
  }, { thinkingMode: 'off' }), mode === 'inline' ? { ...material, turnPlan: 'inline' } : material);
  return [{ role: 'system', content: request.systemPrompt }, ...request.messages] as ChatMessage[];
}

/** Words the page took from the request's scaffolding: plan labels, list and heading lines, a tag, a bracket, a message's own phrase. */
const SCAFFOLD = new RegExp([
  String.raw`^[ \t]*[*_]*(?:cast|beats?|scene|plan|notes|what happens|present entities)[*_]*:`,
  String.raw`\bplayer(?:'s)? character\b`, String.raw`^[ \t]*(?:[-*•]|\d+[.)])[ \t]+\S`, String.raw`^#{1,6}[ \t]`,
  String.raw`</?think\b[^>]*>`, String.raw`\[[^\]]+\]`, String.raw`\brough notes\b`, String.raw`\bstill acting on\b`, String.raw`\bhours? left\b`,
].join('|'), 'gim');

const WORD = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;
const wordsOf = (text: string) => [...text.matchAll(WORD)].map((m) => ({ word: m[0].toLowerCase().replace('’', "'"), start: m.index, end: m.index + m[0].length }));

export interface Span { start: number; end: number }
/** Runs of `size` or more words that `text` shares with `source`, as spans of `text`. */
export function copiedRuns(text: string, source: string, size = 8): Span[] {
  const from = wordsOf(source).map(({ word }) => word);
  const grams = new Set(from.slice(0, Math.max(0, from.length - size + 1)).map((_, i) => from.slice(i, i + size).join(' ')));
  const words = wordsOf(text);
  const spans: Span[] = [];
  for (let i = 0; i + size <= words.length; i++) {
    if (!grams.has(words.slice(i, i + size).map(({ word }) => word).join(' '))) continue;
    const last = spans.at(-1);
    const end = words[i + size - 1].end;
    if (last && words[i].start <= last.end) last.end = end;
    else spans.push({ start: words[i].start, end });
  }
  return spans;
}

const QUOTED = /"[^"]*"|“[^”]*”/g;
/** `text` with each quoted line blanked and every offset kept. */
const outsideQuotes = (text: string) => text.replace(QUOTED, (quote) => '.'.repeat(quote.length));

export interface PageReading {
  /** Lines the player character speaks, and lines anyone else speaks. */
  player: number;
  others: number;
  scaffold: Span[];
  /** Prose the page took from the plan word for word. A plan's spoken lines may reach the page as they are. */
  copied: Span[];
  words: number;
}

/** What one page shows without a judge. `cast` names the people who are present. */
export function readPage(page: string, plan: string, cast: string[]): PageReading {
  const { pc, npc } = splitQuotes(page, cast);
  return {
    player: pc.length, others: npc.length, words: wordsOf(page).length, copied: copiedRuns(outsideQuotes(page), plan),
    scaffold: [...page.matchAll(SCAFFOLD)].map((m) => ({ start: m.index, end: m.index + m[0].length })),
  };
}
