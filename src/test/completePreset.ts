import { PROMPT_TEXT_KEYS, type PromptPreset, type PromptValues } from '@/lib/promptPresets';

/** A preset with every field set. `Required` makes a new preset field fail to compile here. */
export const COMPLETE_PRESET: Required<PromptPreset> = {
  id: 'full',
  name: 'Full',
  style: 'labels',
  values: Object.fromEntries(PROMPT_TEXT_KEYS.map((k) => [k, `full:${k}`])) as PromptValues,
  samplers: { summary: { temperature: { custom: true, value: 0.2 } } },
  reasoning: { summary: { enabled: false, level: 'low' } },
  reasoningBudget: { narration: 40 },
  maxOutput: { summary: { custom: true, value: 200 } },
  attachments: { narration: false },
  verbatim: { narration: 7 },
  promptEndpoints: { summary: 'small', choices: 'small' },
  overview: { author: 'Ann', description: 'About', tags: ['tag'], models: ['Model'] },
  enabledTools: { get_entity: true },
  sourceId: 'listing-1',
  sourceUpdatedAt: '2026-09-01T00:00:00.000Z',
  sourceAuthorId: 'uploader-1',
  sourceAuthorName: 'Uploader',
  downloadedAt: '2026-09-02T00:00:00.000Z',
  editedAt: '2026-09-03T00:00:00.000Z',
  dirty: true,
};
