// The draft change gate prompt: one short call that says whether the Stats pass and the Inventory pass have work.
import type { ResponseSchema } from '@/lib/aiRequest/responseSchema';
import type { GateField } from './change-gate-score';

export type GateArm = 'verdict' | 'evidence' | 'balanced';
/** What the gate reads about the world's stats: their names and meanings, their names alone, or nothing. */
export type StatList = 'meanings' | 'names' | 'none';

/**
 * A second question the gate answers beside the stats one, and nobody reads: the item question, or one about the
 * rest of the scene, asked after the stats or before them.
 */
export type SecondQuestion = 'alone' | 'items' | 'scene' | 'scene-first';

const JOBS: Record<GateField, string> = {
  stats: `stats: "yes" when this turn moved at least one listed stat, up or down, even a little. Read each stat's meaning, then look for a moment that fits it: effort, rest, harm, healing, a strong feeling, a deed others saw, or a shift in how someone regards the player. A stat belongs to the owner above it, and any owner's change counts. "no" when every listed stat stays where it was.`,
  items: `items: "yes" when an item or money changed this turn: someone took, gave, dropped, bought, sold, paid, used, ate, drank, broke, found, put on, drew or put away something. Any person's item counts. "no" when items are only seen, carried, handled in place or talked about.`,
};

const EVIDENCE: Record<GateField, string> = {
  stats: `stats_moment: the moment that moves a listed stat and that stat's name, in under twelve words. Empty when there is none.`,
  items: `items_moment: the moment an item or money changes, in under twelve words. Empty when there is none.`,
};

/** What the `balanced` arm adds to each verdict: talk moves no stat, and equipping moves an item. */
const BALANCE: Record<GateField, string> = {
  stats: ` The moment is something a person does, feels or goes through in this turn. Questions, answers, explanations and atmosphere on their own leave every stat where it was.`,
  items: ` Wearing, wielding or drawing an item they already carry is a change too, even in the middle of another action.`,
};

const SCENE = {
  moment: `scene_moment: what else this turn shows, in under twelve words. Empty when there is none.`,
  job: `scene: "yes" when this turn has talk, news, looking, thinking or mood that moves no listed stat. "no" when it has none.`,
};

/** The reply's question keys in order, with the second question in its place. */
const questionsOf = (asked: readonly GateField[], second: SecondQuestion): Array<GateField | 'scene'> => {
  if (second === 'alone') return [...asked];
  if (second === 'items') return [...new Set<GateField>([...asked, 'items'])];
  return second === 'scene' ? [...asked, 'scene'] : ['scene', ...asked];
};

/** The stats lines reworded for a request that shows less than the meanings. */
const forList = (text: string, list: StatList): string => {
  if (list === 'meanings') return text;
  if (list === 'names') return text.replace("Read each stat's meaning, then", 'Read each stat name, then');
  return text
    .replace("the moment that moves a listed stat and that stat's name,", 'the moment that moves a stat,')
    .replace('moved at least one listed stat, up or down, even a little. Read each stat\'s meaning, then look for a moment that fits it:', 'moved at least one stat, up or down, even a little. A stat is a number the game keeps about a character or the world. Look for a moment that fits one:')
    .replace("A stat belongs to the owner above it, and any owner's change counts.", "Any character's change counts, and so does the world's.")
    .replace('every listed stat', 'every stat');
};

/** The stat block under one list setting. Owners stay above the names. */
export const statBlock = (stats: string, list: StatList): string => (
  list === 'names' ? stats.replace(/^(- [^:\n]+):.*$/gm, '$1') : stats
);

export const gateSystemPrompt = (arm: GateArm, asked: readonly GateField[], list: StatList = 'meanings', second: SecondQuestion = 'alone'): string => `You are the change checker for an interactive story. A record keeper updates the game's numbers and items after each turn. You read the turn first and say whether the keeper has anything to update. The keeper works out the details, so you only answer yes or no.

## Answers
${questionsOf(asked, second).flatMap((field) => (field === 'scene'
  ? [...(arm === 'verdict' ? [] : [`- ${SCENE.moment}`]), `- ${SCENE.job}`]
  : [...(arm === 'verdict' ? [] : [`- ${EVIDENCE[field]}`]), `- ${JOBS[field]}${arm === 'balanced' ? BALANCE[field] : ''}`])).map((line) => forList(line, list)).join('\n')}

Many turns change nothing: people talk, look, wait or walk. Judge only what this turn shows happening. When a moment could count as a change, answer "yes", because the keeper checks it again.
Reply with one JSON object that holds the keys above.`;

export const gateUserPrompt = (c: { action: string; narration: string; stats: string }, list: StatList = 'meanings'): string => `${list === 'none' ? '' : `## Listed Stats
${statBlock(c.stats, list)}

`}## The player's action
${c.action || '(The story opens.)'}

## What happened
${c.narration}`;

export const gateSchema = (arm: GateArm, asked: readonly GateField[], second: SecondQuestion = 'alone'): ResponseSchema => {
  const keys = questionsOf(asked, second).flatMap((field) => (arm === 'verdict' ? [field] : [`${field}_moment`, field]));
  return {
    name: 'turn_changes',
    schema: {
      type: 'object', required: keys, additionalProperties: false,
      properties: Object.fromEntries(keys.map((key) => [key, key.endsWith('_moment') ? { type: 'string' } : { type: 'string', enum: ['yes', 'no'] }])),
    },
  };
};
