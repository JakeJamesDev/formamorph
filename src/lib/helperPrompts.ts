// The helper prompts behind the World Editor's description buttons: where each is stored, its cap and its chips.

import type { HelperRequestType } from '@/types';
import { fixedEnglish } from './fixedEnglish';
import type { PromptTextKey } from './promptPresets';
import { SUBJECT, SUBJECT_DETAILS, type PromptVariable } from './promptVariables';

/** What a description is about. Entities and locations want different things covered. */
export type DescribedKind = 'character' | 'location';

/** The Prompt Preset field that holds each helper prompt. */
export const HELPER_PROMPT_KEYS = {
  descriptionSummary: 'descriptionSummaryPrompt',
  playerDescription: 'playerDescriptionPrompt',
  aiDescription: 'aiDescriptionPrompt',
} as const satisfies Record<HelperRequestType, PromptTextKey>;

/** The Max Output each helper prompt ships with. A description has room for six sentences and a long subject. */
export const HELPER_CAPS: Record<HelperRequestType, number> = {
  descriptionSummary: 80,
  playerDescription: 400,
  aiDescription: 400,
};

/** The chips each helper prompt offers. */
export const HELPER_PROMPT_VARIABLES: Record<HelperRequestType, PromptVariable[]> = {
  descriptionSummary: [],
  playerDescription: [SUBJECT, SUBJECT_DETAILS],
  aiDescription: [SUBJECT, SUBJECT_DETAILS],
};

/** What the chips of a description prompt put in, for one kind of subject. */
export const SUBJECT_VALUES: Record<DescribedKind, Record<string, string>> = {
  character: {
    [SUBJECT.token]: fixedEnglish('this character'),
    [SUBJECT_DETAILS.token]: fixedEnglish('appearance, manner, and how they carry themselves'),
  },
  location: {
    [SUBJECT.token]: fixedEnglish('this place'),
    [SUBJECT_DETAILS.token]: fixedEnglish('layout, atmosphere, and what stands out on arrival'),
  },
};
