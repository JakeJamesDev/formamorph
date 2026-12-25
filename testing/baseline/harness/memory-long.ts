// The long blind stories: scripted prefixes with authored summaries, a played stretch before each checkpoint, and the checker
// that holds an author's file to the bars of the probe plan (docs-internal/specs/remove-milestone-selector/probe-plan.md).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { graded, hit, type Check, type Cue, type StoryScript, type TwinCue } from './memory-story';

export interface LongStep { action: string; summary: string }
/** `at` turns have happened when the questions are asked; the last `live` of them are played, the rest scripted. */
export interface LongCheckpoint { at: number; live: number }
export interface LongScript extends Omit<StoryScript, 'steps' | 'checkpoints' | 'cues'> {
  /** The note of the opener turn, which the verdict run needs as turn 0. */
  openerSummary: string;
  steps: LongStep[]; checkpoints: LongCheckpoint[]; checks: Check[]; cues: Cue[]; twins: TwinCue[];
}

/** What the verdict run stores per script (memory-long-verdicts.cli.ts). */
export interface Verdicts {
  model: string; endpoint: string; replies: string[]; malformed: number;
  /** At turn `at - 1`, keyed by checkpoint. */
  snapshots: Record<string, { seen: number; kept: number; letGo: number[]; band: string }>;
  /** The turns let go after each turn of the two played stretches (turn `at - live - 1` to `at - 1`), keyed by that turn. */
  stretch?: Record<string, number[]>;
  /** The deadline hit first: the file holds only the turns judged by then. */
  incomplete?: boolean;
}
/** The share of judged notes the selector keeps, by the estimate of the production bands (central 0.6). */
export const KEEP_RATE = { low: 0.5, high: 0.8 };

export const LONG_SCRIPTS = ['noir', 'wasteland', 'village', 'gothic'];
export const CHECKPOINTS: LongCheckpoint[] = [{ at: 260, live: 12 }, { at: 480, live: 12 }];
const SCRIPT_DIR = 'testing/baseline/harness';

export function loadLongScript(name: string, dir = SCRIPT_DIR): LongScript {
  const file = path.resolve(dir, `memory-long-${name}.json`);
  if (!existsSync(file)) throw new Error(`no long story script '${name}'`);
  return JSON.parse(readFileSync(file, 'utf8')) as LongScript;
}

/** Replies from a model that lost the fact. An arm without the memory must not score with one. */
export const NO_ANSWERS = [
  'The story does not say.', 'It is not mentioned in the story.', 'The story does not explicitly detail that.', 'The story does not yet reveal it.',
  'The story does not contain any information about this.', 'You are not aware of it.', 'You are currently not holding it.', 'That is unknown.',
  'It is still unclear.', 'It remains unresolved.', 'That has yet to be established.', 'Nothing has come of it.', 'It is awaiting your next action.', 'It is pending.',
];

/** The turns before a played stretch that no question may draw its fact from. */
export const MARGIN = 5;
const MIN_ASKED = 14;
const SUMMARY_CHARS = { low: 105, high: 150, longest: 300 };
const KINDS = ['open', 'replaced', 'pair-ended', 'pair-open'] as const;

/** Every way a script falls short of the bars; empty when it holds. */
export function checkLongScript(story: LongScript): string[] {
  const out: string[] = [];
  const bad = (problem: string) => out.push(problem);
  for (const [part, text] of [['world', story.world], ['location', story.location], ['trait', story.trait], ['opener', story.opener]] as const) {
    if (!text?.trim()) bad(`${part} is empty`);
  }
  if ((story.entities?.length ?? 0) < 5) bad('fewer than 5 cast members');
  const ends = CHECKPOINTS.map((c) => c.at);
  if (JSON.stringify(story.checkpoints) !== JSON.stringify(CHECKPOINTS)) bad(`checkpoints must be ${JSON.stringify(CHECKPOINTS)}`);
  if (story.steps.length !== ends.at(-1)) bad(`${story.steps.length} steps, want ${ends.at(-1)}`);
  story.steps.forEach((s, i) => {
    if (!s.action?.trim()) bad(`step ${i + 1} has no action`);
    if (!s.summary?.trim()) bad(`step ${i + 1} has no summary`);
    else if (s.summary.length > SUMMARY_CHARS.longest) bad(`step ${i + 1}: summary over ${SUMMARY_CHARS.longest} characters`);
  });
  const mean = story.steps.reduce((n, s) => n + (s.summary?.length ?? 0), 0) / Math.max(1, story.steps.length);
  if (mean < SUMMARY_CHARS.low || mean > SUMMARY_CHARS.high) bad(`summaries average ${mean.toFixed(0)} characters, want ${SUMMARY_CHARS.low}-${SUMMARY_CHARS.high}`);
  const dup = story.steps.length - new Set(story.steps.map((s) => s.summary)).size;
  if (dup > 0) bad(`${dup} summaries repeat another word for word`);

  const keys = story.checks.map((c) => c.key);
  if (new Set(keys).size !== keys.length) bad('check keys repeat');
  for (const { at, live } of CHECKPOINTS) {
    const asked = story.checks.filter((c) => c.ask?.includes(at));
    if (asked.length < MIN_ASKED) bad(`checkpoint ${at}: ${asked.length} questions, want ${MIN_ASKED}`);
    for (const kind of KINDS) if (asked.filter((c) => c.kind === kind).length < 3) bad(`checkpoint ${at}: fewer than 3 '${kind}' questions`);
    const whole = [...new Set(asked.map((c) => c.pair).filter(Boolean))].filter((p) => (['pair-ended', 'pair-open'] as const).every((k) => asked.some((c) => c.pair === p && c.kind === k)));
    if (whole.length < 3) bad(`checkpoint ${at}: ${whole.length} whole pairs, want 3`);
    if (asked.filter((c) => c.source <= 60).length < asked.length / 4) bad(`checkpoint ${at}: under a quarter of the sources lie in the first 60 turns`);
    if (asked.filter((c) => c.source > at - 120).length < asked.length / 4 && at > 300) bad(`checkpoint ${at}: under a quarter of the sources lie in its last 120 turns`);
    if (asked.filter((c) => c.source > 60 && c.source <= at - 120).length < asked.length / 4) bad(`checkpoint ${at}: under a quarter of the sources lie in the middle`);
    for (const c of asked) if (c.source > at - live - MARGIN) bad(`${c.key}: source ${c.source} too close to checkpoint ${at}`);
    const cues = story.cues.filter((q) => q.turn > at - live && q.turn <= at);
    if (cues.filter((q) => q.kind === 'recall').length < 3) bad(`checkpoint ${at}: fewer than 3 recall cues in the played stretch`);
    if (cues.filter((q) => q.kind === 'stale').length < 2) bad(`checkpoint ${at}: fewer than 2 stale cues in the played stretch`);
  }
  for (const c of story.checks) {
    if (c.source < 1 || c.source > story.steps.length) { bad(`${c.key}: source ${c.source} is outside the story`); continue; }
    if (!c.ask?.length || c.ask.some((a) => !ends.includes(a))) bad(`${c.key}: ask must list checkpoints`);
    if (!(KINDS as readonly string[]).includes(c.kind ?? '')) bad(`${c.key}: kind '${c.kind}'`);
    if ((c.kind === 'pair-ended' || c.kind === 'pair-open') && !story.checks.some((o) => o !== c && o.pair === c.pair && o.kind !== c.kind)) bad(`${c.key}: its pair has no twin`);
    const e = c.examples;
    if (!e || e.right.length < 3 || e.wrong.length < 3 || e.summary.length < 2) { bad(`${c.key}: too few examples`); continue; }
    for (const reply of e.right) if (!graded(c, reply)) bad(`${c.key}: right answer not accepted: ${reply}`);
    for (const reply of [...e.wrong, ...NO_ANSWERS, c.question]) if (graded(c, reply)) bad(`${c.key}: wrong answer accepted: ${reply}`);
    for (const s of e.summary) if (!hit(c.captured, s)) bad(`${c.key}: captured pattern misses its example summary: ${s}`);
    for (const s of e.notSummary) if (hit(c.captured, s)) bad(`${c.key}: captured pattern takes a non-summary: ${s}`);
    if (!hit(c.captured, story.steps[c.source - 1].summary)) bad(`${c.key}: captured pattern misses turn ${c.source}'s summary`);
    const echoes = story.steps.filter((s, i) => i + 1 !== c.source && hit(c.captured, s.summary)).length;
    if (echoes > 4) bad(`${c.key}: captured pattern also matches ${echoes} other summaries`);
  }
  for (const a of story.checks) for (const b of story.checks) {
    if (a.pair && a !== b && a.pair === b.pair && a.examples && b.examples?.right[0] && graded(a, b.examples.right[0])) bad(`${a.key} accepts the twin's answer (${b.key})`);
  }
  for (const q of story.cues) {
    const c = story.checks.find((x) => x.key === q.key);
    if (!c) { bad(`cue ${q.key}: no such check`); continue; }
    if (!CHECKPOINTS.some(({ at, live }) => q.turn > at - live && q.turn <= at)) bad(`cue ${q.key}: turn ${q.turn} is outside both played stretches`);
    if (q.turn <= c.source + MARGIN) bad(`cue ${q.key}: turn ${q.turn} is too close to its source`);
    if (q.kind === 'stale' && !['replaced', 'pair-ended'].includes(c.kind ?? '')) bad(`cue ${q.key}: a stale cue needs a finished thread`);
    const action = story.steps[q.turn - 1]?.action ?? '';
    if (hit(q.pattern, action)) bad(`cue ${q.key}: its action already gives the answer`);
    for (const t of q.examples.hit) if (!hit(q.pattern, t)) bad(`cue ${q.key}: pattern misses hit example: ${t}`);
    for (const t of q.examples.miss) if (hit(q.pattern, t)) bad(`cue ${q.key}: pattern takes miss example: ${t}`);
    if (q.examples.hit.length < 2 || q.examples.miss.length < 2) bad(`cue ${q.key}: too few examples`);
  }
  if (story.twins.length < 3) bad('fewer than 3 twin cues');
  for (const t of story.twins) {
    const open = story.checks.find((c) => c.key === t.key);
    const ended = story.checks.find((c) => c.key === t.twin);
    if (open?.kind !== 'pair-open' || ended?.kind !== 'pair-ended' || open.pair !== t.pair || ended.pair !== t.pair) bad(`twin ${t.key}: needs a pair-open thread and its pair-ended twin`);
    if (t.at.some((a) => !ends.includes(a)) || !t.action?.trim()) bad(`twin ${t.key}: bad checkpoints or action`);
    const { open: o, ended: d, other } = t.examples;
    if (o.length < 3 || d.length < 3 || other.length < 2) bad(`twin ${t.key}: too few examples`);
    for (const x of o) if (!hit(t.open, x) || hit(t.ended, x)) bad(`twin ${t.key}: open example misgraded: ${x}`);
    for (const x of d) if (!hit(t.ended, x)) bad(`twin ${t.key}: ended example misgraded: ${x}`);
    for (const x of other) if (hit(t.open, x) || hit(t.ended, x)) bad(`twin ${t.key}: other example graded: ${x}`);
  }
  return out;
}
