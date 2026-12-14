/** The world prompts, each with a page of its own. The World details page covers the rest of the overview. */
import type { WorldPromptKind } from '@/lib/worldPrompt';
import type { WorldPromptOverrides } from '@/types';

/** A prompt with a page of its own, and the switch that stops it applying. */
export interface PromptField { id: string; name: string; enabledBy?: keyof WorldPromptOverrides }

export type OverrideFields = { [K in keyof WorldPromptOverrides]-?: PromptField | { in: Exclude<keyof WorldPromptOverrides, K> } };

export const DESCRIPTION_PROMPT: PromptField = { id: 'systemPrompt', name: 'AI-Facing Description' };

/** The custom prompt of each kind the Overview tab edits. */
export const OVERRIDE_PROMPTS: Record<WorldPromptKind, PromptField> = {
  narration: { id: 'narration', name: 'Narration Prompt', enabledBy: 'systemPromptEnabled' },
  choices: { id: 'choices', name: 'Choices Prompt', enabledBy: 'choicesPromptEnabled' },
  statUpdates: { id: 'statUpdates', name: 'Stat Updates Prompt', enabledBy: 'statUpdatesPromptEnabled' },
};

export const OVERRIDE_FIELDS: OverrideFields = {
  systemPrompt: OVERRIDE_PROMPTS.narration,
  systemPromptEnabled: { in: 'systemPrompt' },
  choicesPrompt: OVERRIDE_PROMPTS.choices,
  choicesPromptEnabled: { in: 'choicesPrompt' },
  statUpdatesPrompt: OVERRIDE_PROMPTS.statUpdates,
  statUpdatesPromptEnabled: { in: 'statUpdatesPrompt' },
};
