/**
 * Entity blocks: the fenced `entity` blocks a Formaquestion reply drafts entities in. `readEntityBlock` is the
 * only reader of the format; it passes the entity schema to `readBlockFields`.
 */

import { readBlockFields, type BlockSchema } from './blockFields';

/** The fence language of an entity block. */
export const ENTITY_BLOCK_LANGUAGE = 'entity';

/** What an entity block drafts. Every other field of the entity keeps the blank entity's value. */
export interface EntityDraft {
  name: string;
  aiDescription: string;
}

/** Why Add cannot build an entity from a block. */
export type EntityProblem = 'noName' | 'noAiDescription' | 'twoNames';

/** A block's draft, or its problems with the fields read so far. Problems come most important first, the order the card names them in. */
export type EntityBlockRead =
  | { ok: true; draft: EntityDraft }
  | { ok: false; problems: EntityProblem[]; partial: Partial<EntityDraft> };

/** Name, and the AI Description that also takes the block's unlabeled lines. */
export const ENTITY_BLOCK_SCHEMA: BlockSchema<keyof EntityDraft> = {
  fields: [
    { key: 'name', labels: ['name'], multiline: false },
    { key: 'aiDescription', labels: ['ai description', 'description'], multiline: true },
  ],
  body: 'aiDescription',
};

/** Reads a block's text. Valid: one Name line with a value, and an AI Description. */
export function readEntityBlock(text: string): EntityBlockRead {
  const { values, repeated } = readBlockFields(text, ENTITY_BLOCK_SCHEMA);
  const { name, aiDescription } = values;
  const problems: EntityProblem[] = [];
  if (!name) problems.push('noName');
  if (repeated.includes('name')) problems.push('twoNames');
  if (!aiDescription) problems.push('noAiDescription');
  if (problems.length === 0 && name && aiDescription) return { ok: true, draft: { name, aiDescription } };
  return { ok: false, problems, partial: values };
}

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})\s*(\S*)/;
const FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})\s*$/;

/** The text of the `entity` fence a streaming reply has opened and not yet closed, or null. */
export function openEntityFence(markdown: string): string | null {
  let fence: { mark: string; language: string; body: string[] } | null = null;
  for (const line of markdown.split('\n')) {
    if (!fence) {
      const open = FENCE_OPEN.exec(line);
      if (open) fence = { mark: open[1], language: open[2].toLowerCase(), body: [] };
      continue;
    }
    const close = FENCE_CLOSE.exec(line);
    if (close && close[1][0] === fence.mark[0] && close[1].length >= fence.mark.length) fence = null;
    else fence.body.push(line);
  }
  return fence?.language === ENTITY_BLOCK_LANGUAGE ? fence.body.join('\n').replace(/\n+$/, '') : null;
}

/** The rider that asks for entities in entity blocks: the full request carries it in a World Editor while Creation is on. */
export const ENTITY_RIDER = `When the player asks you to make an entity, write each entity in its own fenced entity block, in this form:

\`\`\`entity
Name: <the entity's name>
AI Description: <one to four sentences, which may run several lines>
\`\`\`

A block holds one entity. For each further entity, close the block and open a new one. Write only the Name and AI Description lines in a block. The player adds each block to the open world from your reply.`;

/** The line the next help request carries after the player adds entities from cards. */
export const entityAddNote = (names: readonly string[]): string =>
  `The player added ${names.length === 1 ? 'this entity' : 'these entities'} to the world from your entity blocks: ${names.join(', ')}.`;
