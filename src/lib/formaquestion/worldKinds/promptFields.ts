/** How each field of the World details reads: the world prompts have a page each. */
import type { WorldOverview, WorldPromptOverrides } from '@/types';
import { skip, temporarySkip, type Skip } from './skips';

/** A prompt with a page of its own, and the switch that stops it applying. */
export interface PromptField { id: string; name: string; enabledBy?: keyof WorldPromptOverrides }

export type OverrideFields = { [K in keyof WorldPromptOverrides]-?: PromptField | { in: Exclude<keyof WorldPromptOverrides, K> } };

const OVERRIDE_FIELDS: OverrideFields = {
  systemPrompt: { id: 'narration', name: 'Narration Prompt', enabledBy: 'systemPromptEnabled' },
  systemPromptEnabled: { in: 'systemPrompt' },
  choicesPrompt: { id: 'choices', name: 'Choices Prompt', enabledBy: 'choicesPromptEnabled' },
  choicesPromptEnabled: { in: 'choicesPrompt' },
  statUpdatesPrompt: { id: 'statUpdates', name: 'Stat Updates Prompt', enabledBy: 'statUpdatesPromptEnabled' },
  statUpdatesPromptEnabled: { in: 'statUpdatesPrompt' },
};

const DETAILS = temporarySkip('14', 'The World details page');

export const OVERVIEW_FIELDS: { [K in keyof WorldOverview]-?: PromptField | { overrides: OverrideFields } | Skip } = {
  systemPrompt: { id: 'systemPrompt', name: 'AI-Facing Description' },
  promptOverrides: { overrides: OVERRIDE_FIELDS },
  name: DETAILS,
  description: DETAILS,
  tags: DETAILS,
  readme: DETAILS,
  introReadme: DETAILS,
  openings: DETAILS,
  openingWeights: DETAILS,
  defaultTime: DETAILS,
  weather: DETAILS,
  startPersona: DETAILS,
  author: skip('A credit, not in World details'),
  thumbnail: skip('Media: the cover'),
  bgm: skip('Media: the music'),
  vrmStore: skip('Media: the Avatars'),
  mediaList: skip('Media: the Media List'),
  mapBackground: skip('Media: the map art'),
  legacyVrmFallback: skip('Never shown in the editor'),
};
