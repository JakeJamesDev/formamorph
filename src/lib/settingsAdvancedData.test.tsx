// Storage is real (in-memory): the drift guard below mounts the actual settings provider.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { settingsUseAdvancedValues, sectionHiddenFields, HIDDEN_SETTING_DEFAULTS, type SettingsAdvancedInput } from './settingsAdvancedData';

/** A fresh install: every hidden setting sitting on the value it shipped with. */
const untouched: SettingsAdvancedInput = { ...HIDDEN_SETTING_DEFAULTS };

beforeEach(() => localStorage.clear());

describe('settingsUseAdvancedValues', () => {
  it('is false when nothing hidden has been touched', () => {
    expect(settingsUseAdvancedValues(untouched)).toBe(false);
  });

  it.each([
    ['a paragraph limit', { paragraphLimit: 'single' as const }],
    ['markdown off', { markdownOutput: false }],
    ['links and images kept', { stripLinksAndImages: false }],
    ['a native reasoning level', { reasoningEffort: 'high' as const }],
    ['the character limit lifted', { limitActiveCharacters: false }],
    ['a different character limit', { activeCharacterLimit: 3 }],
    ['memory summaries off', { memoryDigests: false }],
    ['no memory limit', { limitMemories: false }],
    ['a different memory limit', { memoryLimit: 20 }],
    ['another share of relevant memories', { memoryPriority: 0 }],
    ['scene recall on', { sceneRecall: true }],
    ['time in memory on', { timeContext: true }],
    ['the measured clock off', { aiClock: false }],
    ['a different time per turn', { fixedTurnHours: 0 }],
    ['semantic lore off', { semanticLore: false }],
    ['character descriptions on', { describeCharacters: true }],
    ['diaries on', { characterDiaries: true }],
    ['no limit on the diary entries', { limitDiaryEntries: false }],
    ['a different diary limit', { diaryEntryLimit: 8 }],
    ['diary priority away from newest', { diaryPriority: 0.5 }],
    ['concurrent requests off', { concurrentTurnRequests: false }],
    ['reasoning hidden', { showReasoning: false }],
    ['silent requests shown', { showSilentRequests: true }],
    ['a raised output cap', { maxTokens: HIDDEN_SETTING_DEFAULTS.maxTokens * 2 }],
    ['a custom portrait size', { imagePortraitWidth: 1024 }],
    ['a custom landscape size', { imageLandscapeHeight: 1024 }],
    ['an edited ComfyUI workflow', { imageWorkflowCustom: true }],
    ['an InvokeAI board', { imageInvokeBoard: 'b1' }],
    ['an InvokeAI encoder', { imageInvokeEncoder: 'qwen3-4b' }],
    ['an InvokeAI VAE', { imageInvokeVae: 'flux-schnell-vae' }],
    ['a user-made prompt preset', { promptPresetCustom: true }],
  ])('is true for %s', (_label, patch) => {
    expect(settingsUseAdvancedValues({ ...untouched, ...patch })).toBe(true);
  });

  // Describing new characters is switched on for you when diaries go on, so that reading is the shipped
  // default there rather than something the player chose.
  it('is false for descriptions that came on with diaries, and true for descriptions alone', () => {
    expect(settingsUseAdvancedValues({ characterDiaries: true, describeCharacters: true })).toBe(true); // diaries alone raise it
    expect(settingsUseAdvancedValues({ describeCharacters: true, characterDiaries: false })).toBe(true);
    expect(settingsUseAdvancedValues({ describeCharacters: false, characterDiaries: false })).toBe(false);
    // Diaries on, descriptions left as they were seeded: nothing here is the player's doing.
    expect(settingsUseAdvancedValues({ describeCharacters: true })).toBe(true);
  });

  it('compares only the fields it is handed, so a row Advanced cannot draw raises nothing', () => {
    expect(settingsUseAdvancedValues({})).toBe(false);
    expect(settingsUseAdvancedValues({ markdownOutput: false })).toBe(true);
  });

  it('compares Time Per Turn only while Measured Clock is off, where its row shows', () => {
    const fields = (aiClock: boolean) => sectionHiddenFields({ ...untouched, aiClock, fixedTurnHours: 0, reasoningCapability: null });
    expect(fields(false)).toHaveProperty('fixedTurnHours', 0);
    expect(fields(true)).not.toHaveProperty('fixedTurnHours');
  });

  it('compares the diary limit and priority from the Output section', () => {
    const diaries = { limitDiaryEntries: false, diaryEntryLimit: 8, diaryPriority: 0.5 };
    expect(sectionHiddenFields({ ...untouched, ...diaries, reasoningCapability: null })).toMatchObject(diaries);
  });

  // Context Window is filled in on connect, so it says nothing about what the player chose.
  it('has no field for the auto-detected context window', () => {
    expect(Object.keys(HIDDEN_SETTING_DEFAULTS)).not.toContain('contextWindow');
  });
});

/** The settings the provider hands out on a fresh install. */
function freshSettings() {
  let seen: ReturnType<typeof useSettings> | null = null;
  const Probe = () => { seen = useSettings(); return null; };
  render(<SettingsProvider><Probe /></SettingsProvider>);
  return seen as unknown as Record<string, unknown>;
}

// Without this, changing a default in SettingsContext leaves the marker reporting the old one as "touched"
// — the dot would appear on a fresh install, and nothing else would notice.
describe('the hidden-field defaults match the live ones', () => {
  it.each(([
    'paragraphLimit', 'markdownOutput', 'stripLinksAndImages', 'reasoningEffort', 'limitActiveCharacters', 'activeCharacterLimit',
    'memoryDigests', 'limitMemories', 'memoryLimit', 'memoryPriority', 'sceneRecall', 'timeContext', 'aiClock',
    'fixedTurnHours', 'semanticLore', 'characterDiaries', 'describeCharacters', 'limitDiaryEntries', 'diaryEntryLimit', 'diaryPriority', 'concurrentTurnRequests',
    'showReasoning', 'showSilentRequests', 'maxTokens', 'imagePortraitWidth', 'imagePortraitHeight',
    'imageLandscapeWidth', 'imageLandscapeHeight', 'imageInvokeBoard', 'imageInvokeEncoder', 'imageInvokeVae',
  ] as (keyof SettingsAdvancedInput)[]))('%s', (key) => {
    expect(freshSettings()[key]).toEqual(HIDDEN_SETTING_DEFAULTS[key]);
  });
});
