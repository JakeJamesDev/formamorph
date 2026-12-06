import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import {
  FIXED_HUB_LABEL, FIXED_OVERVIEW_LABEL, FIXED_PROMPT_LABELS, FIXED_SURFACE_LABELS, hubLabel, overviewLabel, PROMPT_LABELS, SURFACE_LABELS,
} from './promptGroups';
import { FIXED_WEATHER_NAMES, WEATHER_LABELS } from './weather';
import { FIXED_SCRIPT_TIMING_NAMES, SCRIPT_TIMING_LABEL } from './scripts';
import { DAYPART_LABELS, FIXED_DAYPART_NAMES } from './routineTime';

/** Each screen label beside the fixed copy a prompt, a script or the help AI reads (Q7). */
const PAIRS = [
  ['prompt labels', () => ({ ...PROMPT_LABELS }), FIXED_PROMPT_LABELS],
  ['prompt editor names', () => ({ ...SURFACE_LABELS, hub: hubLabel(), overview: overviewLabel() }),
    { ...FIXED_SURFACE_LABELS, hub: FIXED_HUB_LABEL, overview: FIXED_OVERVIEW_LABEL }],
  ['weather names', () => ({ ...WEATHER_LABELS }), FIXED_WEATHER_NAMES],
  ['script timing names', () => ({ ...SCRIPT_TIMING_LABEL }), FIXED_SCRIPT_TIMING_NAMES],
  ['daypart names', () => ({ ...DAYPART_LABELS }), FIXED_DAYPART_NAMES],
] as const;

describe('fixed English copies of screen labels', () => {
  it.each(PAIRS)('the English %s equal their fixed copies', (_name, screen, fixed) => {
    expect(screen()).toEqual(fixed);
  });

  it.each(PAIRS)('the %s follow the UI Language while the fixed copies stay English', async (_name, screen, fixed) => {
    await act(() => i18n.changeLanguage(TEST_LANGUAGE));
    const shown = screen();
    for (const [key, text] of Object.entries(fixed)) expect(shown[key as keyof typeof shown]).not.toBe(text);
  });
});
