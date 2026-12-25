// What each arm of the long-story simulation remembers at a fork or a question (probe plan section 2), and the fork actions.
// Pure: scripts and stored verdicts in, memory ids and text out.
import type { BandTurn } from '@/lib/turnBanding';
import type { StoryScript, Trimming } from './memory-story';
import { bandTurn } from './memory-story';
import { CHECKPOINTS, type LongScript, type Verdicts } from './memory-long';

export const ARMS = ['keep', 'today', 'today-b', 'drop', 'mute', 'switch'] as const;
export type Arm = (typeof ARMS)[number];
export const DROP_RATE = 40;
export const FALLBACK_RATE = 60;
/** How far before the fork `switch` still holds today's memory. */
export const SWITCH_LAG = 6;
export const MUTE_LINE = 'Write no spoken dialogue in this reply: no character speaks aloud.';

/** A fixed draw in 0-99 for one memory (or one fork) of one story. */
export function draw(seed: string, n: number): number {
  let h = 2166136261;
  for (const ch of `${seed}/${n}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) % 100;
}

/** The script as the story-request builder reads it. */
export const asStory = (s: LongScript): StoryScript => ({
  world: s.world, location: s.location, trait: s.trait, entities: s.entities, opener: s.opener,
  steps: s.steps.map((x) => ({ action: x.action })), checks: s.checks, cues: s.cues,
});

/** Turn 0 is the opener; turn `i` is step `i`. A scripted turn's narration is its authored note, so the verbatim turns are not empty. */
export const scriptTurns = (s: LongScript): BandTurn[] =>
  [{ action: s.opener, summary: s.openerSummary }, ...s.steps].map((t, i) => bandTurn(i, t.action, t.summary, t.summary));

/** The trailing clauses a padded script repeats; fork actions lose them so the filler cannot color a narration. */
export function fillerClauses(s: LongScript, min = 8): Set<string> {
  const count = new Map<string, number>();
  for (const { action } of s.steps) {
    const tail = action.replace(/[.!?]+$/, '').split(', ').slice(1).join(', ');
    if (tail) count.set(tail, (count.get(tail) ?? 0) + 1);
  }
  return new Set([...count].filter(([, n]) => n >= min).map(([clause]) => clause));
}
export function stripFiller(action: string, fillers: Set<string>): string {
  const [head, ...rest] = action.replace(/[.!?]+$/, '').split(', ');
  return rest.length && fillers.has(rest.join(', ')) ? `${head}.` : action;
}

export interface Memory { drop: Set<string>; trimming: Trimming; fallback: boolean }
export interface Point {
  /** Turns 0..turns-1 are in the story when the fork or question comes. */
  turns: number;
  /** The checkpoint the point belongs to. */
  at: number;
}

/** Turns the arm's memory leaves out, by turn id. Today's verdicts reach turn `turns - 1`. */
export function memoryOf(arm: Arm, script: string, verdicts: Verdicts | null, p: Point): Memory {
  const ids = (xs: number[]) => new Set(xs.map((i) => `t${i}`));
  const live = CHECKPOINTS.find((c) => c.at === p.at)!.live;
  const through = (turn: number) => verdicts && !verdicts.incomplete ? verdicts.stretch?.[String(turn)] ?? null : null;
  /** The verdicts stop at the turn before the checkpoint's last cue. */
  const todayAt = (turn: number) => through(Math.min(turn, p.at - 1));
  const hashed = (rate: number, seed: string) => ids(Array.from({ length: p.turns }, (_, i) => i).filter((i) => i > 0 && draw(`${script}/${seed}`, i) < rate));
  switch (arm) {
    case 'keep': case 'mute': return { drop: new Set(), trimming: 'new', fallback: false };
    case 'drop': return { drop: hashed(DROP_RATE, 'drop'), trimming: 'old', fallback: false };
    case 'switch': {
      const old = todayAt(Math.max(p.at - live - 1, p.turns - 1 - SWITCH_LAG));
      return { drop: old ? ids(old) : hashed(FALLBACK_RATE, 'fallback'), trimming: 'new', fallback: !old };
    }
    default: {
      const letGo = todayAt(p.turns - 1);
      return { drop: letGo ? ids(letGo) : hashed(FALLBACK_RATE, 'fallback'), trimming: 'old', fallback: !letGo };
    }
  }
}

/** The arm's share of the half-size set: one fork or question in two. */
export const inHalf = (script: string, id: string) => draw(`${script}/half/${id}`, 0) < 50;
/** The forks on which `mute` adds its line. */
export const muted = (script: string, id: string) => draw(`${script}/mute/${id}`, 0) < 50;

/** The rows the probe stores (memory-long-probe.cli.ts) and the report reads. */
export interface ForkRow { kind: 'fork'; script: string; arm: Arm; at: number; id: string; run: number; text: string; tokens: number; riding: number; trimmed: number; refits: number; ms: number; fallback: boolean }
export interface AskRow { kind: 'ask'; script: string; arm: Arm; at: number; key: string; run: number; reply: string; right: boolean; captured: boolean; kept: boolean; tokens: number; ms: number; fallback: boolean }
export interface PairRow { kind: 'pair'; script: string; a: Arm; b: Arm; id: string; at: number; run: number; /** Which of `a` the judge picked in each order: true when it picked `a`. */ first: boolean | null; second: boolean | null; ms: number }
export type Row = ForkRow | AskRow | PairRow;
