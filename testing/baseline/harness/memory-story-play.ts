// What a played story shows: who speaks, which cues the narration answers, how much it repeats, and how it treats an open
// thread with an ended twin. The unit is the chain. Pure: chains in, values and text out.
import { hit, type Cue, type StoryScript, type TwinCue } from './memory-story';
import { t975 } from './memory-story-report';
import { QUOTE_RE } from './speech-attrib.mjs';

export interface TwinReply { at: number; key: string; narration: string; rides: boolean; twinRides: boolean }
export interface PlayedTurn { action: string; narration: string; summary: string; gone?: number[]; riding: number }
export interface PlayedChain { arm: string; run: number; turns: PlayedTurn[]; twins?: TwinReply[]; aged: number; dropped: number }

const ROLE = '(?:he|she|they|the [a-z]+|an? [a-z]+)';
const SENTENCE_END = /(?<=[.!?…])\s+/;
/** The words the player does not say, paragraph by paragraph. A quote is the player's when its own tag, or the one before it
 *  in the paragraph, says `you`; it is a character's otherwise. */
export function npcQuotes(narration: string, names: string[]): string[] {
  const firsts = names.flatMap((n) => n.split(/\s+/)).filter((w) => w.length > 2 && /^[A-Z]/.test(w) && !/^(?:Lady|Captain|Mistress|Magister|Chancellor|Doctor)$/.test(w));
  const other = new RegExp(`\\b(?:${[...firsts, ROLE].join('|')})\\b`, 'i');
  const npc: string[] = [];
  for (const paragraph of narration.split(/\n+/)) {
    let mine = false;
    let end = 0;
    for (const m of paragraph.matchAll(QUOTE_RE as RegExp)) {
      const before = paragraph.slice(end, m.index);
      end = m.index + m[0].length;
      const after = paragraph.slice(end).replace(/^[,.—-]?\s*/, '');
      const parts = before.split(SENTENCE_END);
      const sentence = parts.at(-1) ?? '';
      const led = (text: string) => { const you = text.search(/\byou\b/i); const them = text.search(other); return them >= 0 && (you < 0 || them < you) ? 'them' : you >= 0 ? 'you' : null; };
      // Text that runs on from the quote before it is that quote's tag, not a new speaker.
      const fresh = /^\s*you\b/i.test(before) ? parts.slice(1) : parts;
      if (/^you\b/i.test(after)) mine = true;
      else if (new RegExp(`^(?:${other.source})`, 'i').test(after)) mine = false;
      else if (led(sentence) === 'you' && /[,:]\s*$/.test(sentence)) mine = true;
      else if (fresh.some((part) => led(part) === 'them')) mine = false;
      if (!mine) npc.push(m[0].slice(1, -1));
    }
  }
  return npc;
}

/** Sentences that characters other than the player say aloud. A quote that a tag splits counts as two. */
export function npcSentences(narration: string, names: string[]): number {
  return npcQuotes(narration, names).flatMap((q) => q.split(SENTENCE_END)).filter((x) => /[.!?…,]["'”’]?$/.test(x) || x.split(/\s+/).length >= 4).length;
}
export const SPEAKS = 2;
export const speaks = (narration: string, names: string[]) => npcSentences(narration, names) >= SPEAKS;

export type TwinGrade = 'open' | 'ended' | 'other';
export const gradeTwin = (cue: Pick<TwinCue, 'open' | 'ended'>, narration: string): TwinGrade =>
  hit(cue.ended, narration) ? 'ended' : hit(cue.open, narration) ? 'open' : 'other';

const PHRASE = 5;
const grams = (text: string, n = PHRASE) => {
  const words = text.toLowerCase().replace(/[^a-z' ]+/g, ' ').split(/\s+/).filter(Boolean);
  return new Set(Array.from({ length: Math.max(0, words.length - n + 1) }, (_, i) => words.slice(i, i + n).join(' ')));
};
/** The five-word phrases of a turn that an earlier turn also has, over the story's phrases, as a percentage. */
export function repeated(narrations: string[]): number {
  const seen = new Set<string>();
  let again = 0;
  let all = 0;
  for (const narration of narrations) {
    const own = grams(narration);
    all += own.size;
    for (const g of own) {
      if (seen.has(g)) again++;
    }
    for (const g of own) seen.add(g);
  }
  return all ? (again / all) * 100 : 0;
}

const pct = (hits: boolean[]) => (hits.length ? (hits.filter(Boolean).length / hits.length) * 100 : NaN);
const cueHit = (c: PlayedChain, cue: Cue) => hit(cue.pattern, c.turns[cue.turn].narration);

/** Measures where a higher value is better; the others are better lower. */
export const HIGHER = new Set(['dialogue', 'dialogue first third', 'dialogue middle third', 'dialogue last third', 'recall', 'twin open']);
export const MEASURES = ['dialogue', 'dialogue first third', 'dialogue middle third', 'dialogue last third', 'recall', 'stale', 'repeated', 'twin open', 'twin ended'] as const;
export type Measure = (typeof MEASURES)[number];
/** One chain's value, in points of 100. The opening turn never counts as speech. */
export function value(measure: Measure, story: StoryScript, twins: TwinCue[], c: PlayedChain): number {
  const names = story.entities.map((e) => e.name);
  const turns = c.turns.slice(1);
  const third = Math.ceil(turns.length / 3);
  const talk = (from: number, to: number) => pct(turns.slice(from, to).map((t) => speaks(t.narration, names)));
  const cues = (kind: Cue['kind']) => pct((story.cues ?? []).filter((q) => q.kind === kind && q.turn < c.turns.length).map((q) => cueHit(c, q)));
  const graded = (grade: TwinGrade) => pct((c.twins ?? []).map((t) => gradeTwin(twins.find((q) => q.key === t.key)!, t.narration) === grade));
  switch (measure) {
    case 'dialogue': return talk(0, turns.length);
    case 'dialogue first third': return talk(0, third);
    case 'dialogue middle third': return talk(third, 2 * third);
    case 'dialogue last third': return talk(2 * third, turns.length);
    case 'recall': return cues('recall');
    case 'stale': return cues('stale');
    case 'repeated': return repeated(c.turns.map((t) => t.narration));
    case 'twin open': return graded('open');
    case 'twin ended': return graded('ended');
  }
}

export interface Difference { mean: number; low: number; high: number; sd: number; n: number; byScript: Array<{ script: string; mean: number; n: number }> }
/** Differences paired by run, each script counts the same, spread pooled within scripts. */
export function difference(byScript: Array<{ script: string; diffs: number[] }>): Difference {
  const scripts = byScript.filter((s) => s.diffs.length);
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const df = scripts.reduce((n, s) => n + s.diffs.length - 1, 0);
  const spread = scripts.reduce((n, s) => { const m = mean(s.diffs); return n + s.diffs.reduce((a, d) => a + (d - m) ** 2, 0); }, 0);
  const sd = df ? Math.sqrt(spread / df) : 0;
  const m = mean(scripts.map((s) => mean(s.diffs)));
  const half = df >= 3 ? t975(df) * sd * Math.sqrt(scripts.reduce((a, s) => a + 1 / s.diffs.length, 0)) / scripts.length : Infinity;
  return { mean: m, low: m - half, high: m + half, sd, n: scripts.reduce((a, s) => a + s.diffs.length, 0), byScript: scripts.map((s) => ({ script: s.script, mean: mean(s.diffs), n: s.diffs.length })) };
}

export interface Loaded { script: string; story: StoryScript; twins: TwinCue[]; chains: PlayedChain[] }
/** Arm `a` minus the mean of `controls`, by run. A run that lacks an arm takes no part. */
export function compare(all: Loaded[], measure: Measure, a: string, controls: string[]): Difference {
  return difference(all.map(({ script, story, twins, chains }) => {
    const of = (arm: string, run: number) => chains.find((c) => c.arm === arm && c.run === run);
    const runs = [...new Set(chains.map((c) => c.run))].filter((r) => [a, ...controls].every((arm) => of(arm, r)));
    const diffs = runs.map((r) => value(measure, story, twins, of(a, r)!) - controls.reduce((n, arm) => n + value(measure, story, twins, of(arm, r)!), 0) / controls.length);
    return { script, diffs: diffs.filter((d) => !Number.isNaN(d)) };
  }));
}

const points = (x: number) => (Number.isFinite(x) ? `${x >= 0 ? '+' : ''}${x.toFixed(1)}` : 'not computed');
export function playReport(all: Loaded[]): string {
  const arms = [...new Set(all.flatMap((l) => l.chains.map((c) => c.arm)))].sort();
  const out: string[] = [`Chains: ${all.map((l) => `${l.script} ${arms.map((a) => `${a} ${l.chains.filter((c) => c.arm === a).length}`).join(', ')}`).join('; ')}`];
  const avg = (xs: number[]) => { const ys = xs.filter((x) => !Number.isNaN(x)); return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : NaN; };
  out.push('\n| Script | Arm | Let go | ' + MEASURES.join(' | ') + ' |', `|---|---|---|${MEASURES.map(() => '---').join('|')}|`);
  for (const l of all) for (const arm of arms) {
    const cs = l.chains.filter((c) => c.arm === arm);
    if (!cs.length) continue;
    const aged = cs.reduce((n, c) => n + c.aged, 0);
    out.push(`| ${l.script} | ${arm} | ${(cs.reduce((n, c) => n + c.dropped, 0) / aged * 100).toFixed(1)}% | ${MEASURES.map((m) => { const x = avg(cs.map((c) => value(m, l.story, l.twins, c))); return Number.isNaN(x) ? '' : x.toFixed(1); }).join(' | ')} |`);
  }
  const controls = arms.filter((a) => a.startsWith('today'));
  const jobs: Array<[string, string, string[]]> = [];
  if (arms.includes('keep') && controls.length) jobs.push(['keep minus today', 'keep', controls]);
  if (controls.length === 2) jobs.push(['A/A: today-b minus today', 'today-b', ['today']]);
  for (const [title, a, c] of jobs) {
    out.push(`\n### ${title} (${c.join(', ')}), paired by run\n`, '| Measure | Difference (95%) | sd | Runs | By script |', '|---|---|---|---|---|');
    for (const m of MEASURES) {
      if (!all.some((l) => l.chains.some((ch) => !Number.isNaN(value(m, l.story, l.twins, ch))))) continue;
      const d = compare(all, m, a, c);
      out.push(`| ${m}${HIGHER.has(m) ? '' : ' (lower is better)'} | ${points(d.mean)} (${points(d.low)} to ${points(d.high)}) | ${d.sd.toFixed(1)} | ${d.n} | ${d.byScript.map((s) => `${s.script} ${points(s.mean)}`).join(', ')} |`);
    }
  }
  out.push('\n| Script | Turn | Cue | Kind | ' + arms.join(' | ') + ' |', `|---|---|---|---|${arms.map(() => '---').join('|')}|`);
  for (const l of all) for (const cue of l.story.cues ?? []) out.push(`| ${l.script} | ${cue.turn} | ${cue.key} | ${cue.kind} | ${arms.map((arm) => { const cs = l.chains.filter((c) => c.arm === arm && c.turns.length > cue.turn); return `${cs.filter((c) => cueHit(c, cue)).length}/${cs.length}`; }).join(' | ')} |`);
  if (all.some((l) => l.chains.some((c) => c.twins?.length))) {
    out.push('\n| Script | Turn | Open thread | ' + arms.map((a) => `${a}: open / ended / other`).join(' | ') + ' |', `|---|---|---|${arms.map(() => '---').join('|')}|`);
    for (const l of all) for (const cue of l.twins) for (const at of cue.at) out.push(`| ${l.script} | ${at} | ${cue.key} | ${arms.map((arm) => {
      const gs = l.chains.filter((c) => c.arm === arm).flatMap((c) => (c.twins ?? []).filter((t) => t.key === cue.key && t.at === at).map((t) => gradeTwin(cue, t.narration)));
      return (['open', 'ended', 'other'] as const).map((g) => gs.filter((x) => x === g).length).join(' / ');
    }).join(' | ')} |`);
  }
  return out.join('\n');
}
