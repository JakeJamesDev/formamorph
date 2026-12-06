import { describe, expect, it } from 'vitest';
import { FORMAQUESTION_TABS, formaquestionTabLabel } from './formaquestionTabs';
import {
  ENDPOINT_COPY, FORMAQUESTION_SETTINGS_TABS, GENERAL_COPY, WIKI_CONFIRM_COPY, formaquestionSettingsTabLabel,
} from './formaquestionSettingsTabs';

// The fixed English labels feed the surface labels and the help prompt; the catalog names are what the player reads.
describe('Formaquestion tab names', () => {
  it.each(FORMAQUESTION_SETTINGS_TABS.map((tab) => [tab.value, tab.label] as const))('settings tab %s reads its fixed label in English', (value, label) => {
    expect(formaquestionSettingsTabLabel(value)).toBe(label);
  });

  it.each(FORMAQUESTION_TABS.map((tab) => [tab.value, tab.label] as const))('window tab %s reads its fixed label in English', (value, label) => {
    expect(formaquestionTabLabel(value)).toBe(label);
  });

  it('gives the Open Wiki confirm its fixed title in English', () => {
    expect(WIKI_CONFIRM_COPY.heading).toBe(WIKI_CONFIRM_COPY.title);
  });
});

describe('the Backdrop setting', () => {
  it('has the Q48 label and hint', () => {
    expect(GENERAL_COPY.scrimOpacity).toEqual({ label: 'Backdrop', hint: 'Shades the screen behind the chat so the text stands out' });
  });
});

describe('the Q50 lines', () => {
  it('are each 12 words or fewer', () => {
    expect(GENERAL_COPY.keyword.hint).toBe('Matches the words in your question to guide sections');
    expect(GENERAL_COPY.aiPicks.hint).toBe('Asks your AI to choose guide sections first. Adds one request.');
    expect(GENERAL_COPY.semantic.hint).toBe('Finds guide sections by meaning. Downloads a small model once.');
    expect(ENDPOINT_COPY.pick.description).toBe('Runs the search request. A small, fast model is enough.');
    for (const line of [GENERAL_COPY.keyword.hint, GENERAL_COPY.aiPicks.hint, GENERAL_COPY.semantic.hint, ENDPOINT_COPY.pick.description]) {
      expect(line.split(/\s+/).length, line).toBeLessThanOrEqual(12);
    }
  });
});
