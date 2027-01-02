// Storage is real (in-memory): SettingsProvider and the modal both read it on mount.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { ThemeProvider } from '@/components/theme-provider';
import { SettingsModal } from './SettingsModal';
import { PROMPT_LABELS, SURFACE_LABELS } from '@/lib/promptGroups';
import { normalizeEndpointUrl } from '@/lib/endpointUrl';
import { DEFAULT_ENDPOINT, DEFAULT_MODEL_NAME } from '@/contexts/settingsDefaults';
import type { ReasoningCapability } from '@/lib/reasoningEffort';
import { DEFAULT_TEXT_ENDPOINT_VALUES, textEndpointPresetCodec } from '@/lib/textEndpointPresets';
import { presetStoreCodec, type PromptPreset, type PromptValues } from '@/lib/promptPresets';
import { settingsCopy } from './settingsCopy';

/** The footer Reset of a prompt's Options: what it clears, what it keeps, and when it is enabled. */

vi.mock('@/components/modals/LocalModelPanel', () => ({ LocalModelPanel: () => null }));
vi.mock('@/lib/embeddingWorkerClient', () => ({
  loadEmbeddingModel: () => Promise.resolve(),
  disposeEmbeddingModel: () => {},
}));

const PROMPTS_KEY = 'FORMAMORPH_promptPresets';
const stored = () => presetStoreCodec.parse(localStorage.getItem(PROMPTS_KEY)!).presets[0];

/** A reasoning model that takes a level and a budget. */
const takesBoth: ReasoningCapability = {
  reasons: true, levels: ['none', 'low', 'medium', 'high'], budget: true, dialect: 'lmstudio', offAllowed: null, tools: null, structuredOutput: null,
  sources: { reasons: 'native', levels: 'probe', budget: 'native' },
};
const seedCapability = (capability: ReasoningCapability, url = DEFAULT_ENDPOINT, model = DEFAULT_MODEL_NAME) => {
  const key = 'FORMAMORPH_reasoningSupport';
  const held = JSON.parse(localStorage.getItem(key) ?? '{}');
  localStorage.setItem(key, JSON.stringify({ ...held, [`${normalizeEndpointUrl(url)}|${model}`]: capability }));
};

function seed(tuning: Partial<PromptPreset> = {}, activeId = 'mine') {
  localStorage.setItem(PROMPTS_KEY, presetStoreCodec.serialize({
    activeId,
    presets: [{ id: 'mine', name: 'Mine', values: {} as PromptValues, style: 'markdown', ...tuning }],
  }));
}

/** Adds a saved endpoint beside the active Default, at `http://<id>.test`. */
function seedEndpoint(id: string, capability: ReasoningCapability) {
  const values = { ...DEFAULT_TEXT_ENDPOINT_VALUES, endpoint: `http://${id}.test/v1`, model: id };
  localStorage.setItem('FORMAMORPH_textEndpointPresets', textEndpointPresetCodec.serialize({ activeId: 'default', presets: [{ id, name: id, values }] }));
  seedCapability(capability, values.endpoint, values.model);
}

const openOptions = (tab: keyof typeof PROMPT_LABELS) => {
  render(
    <ThemeProvider>
      <SettingsProvider>
        <SettingsModal isOpen onOpenChange={() => {}} forcedMode="advanced" initialTab="prompts" initialPromptTab={tab} />
      </SettingsProvider>
    </ThemeProvider>,
  );
  fireEvent.click(screen.getAllByRole('button', { name: SURFACE_LABELS.options }).at(-1)!);
};

const resetButton = (tab: keyof typeof PROMPT_LABELS = 'narration') =>
  screen.getByRole<HTMLButtonElement>('button', { name: `Reset ${PROMPT_LABELS[tab]} Options` });
const confirm = (answer: 'Confirm' | 'Cancel' = 'Confirm', tab: keyof typeof PROMPT_LABELS = 'narration') => {
  fireEvent.click(resetButton(tab));
  const dialog = screen.getByRole('alertdialog', { name: `Reset ${PROMPT_LABELS[tab]} Options` });
  expect(within(dialog).getByText(`Reset the ${PROMPT_LABELS[tab]} options to their defaults? This can't be undone.`)).toBeTruthy();
  fireEvent.click(within(dialog).getByRole('button', { name: answer }));
};
const box = (name: string) => screen.getAllByRole('checkbox', { name })[0];
const attachments = () => box(settingsCopy().promptAttachments.label);
const reasoning = () => box('Native Reasoning');

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_imageAttachments', 'true');
  seedCapability(takesBoth);
});

describe('the Options Reset', () => {
  it('is disabled on an untouched Narration', () => {
    seed();
    openOptions('narration');
    expect(resetButton().disabled).toBe(true);
  });

  it('is hidden on a built-in preset', () => {
    seed({}, 'default');
    openOptions('narration');
    expect(screen.queryByRole('button', { name: /^Reset .+ Options$/ })).toBeNull();
  });

  it.each([
    ['reasoning', { reasoning: { narration: { enabled: false, level: 'global' as const } } }, reasoning],
    ['attachments', { attachments: { narration: false } }, attachments],
  ])('turns switched-off %s back on', (_, tuning, control) => {
    seed(tuning);
    openOptions('narration');
    expect(control().getAttribute('data-state')).toBe('unchecked');
    confirm();
    expect(control().getAttribute('data-state')).toBe('checked');
    expect(resetButton().disabled).toBe(true);
  });

  it('clears the shown rows of this prompt and leaves the others', () => {
    localStorage.setItem('FORMAMORPH_memoryDigests', 'true');
    const custom = { temperature: { custom: false, value: 0.9 } };
    seed({
      samplers: { narration: custom, summary: custom },
      maxOutput: { summary: { custom: true, value: 200 } },
      attachments: { narration: false, summary: true },
      verbatim: { narration: 7, summary: 2 },
      reasoning: { narration: { enabled: true, level: 'high' }, summary: { enabled: true, level: 'low' } },
      reasoningBudget: { narration: 60, summary: 60 },
      promptEndpoints: { narration: 'other', summary: 'other' },
    });
    seedEndpoint('other', takesBoth);
    openOptions('narration');
    confirm();
    const preset = stored();
    expect(preset.samplers).toEqual({ summary: custom });
    expect(preset.attachments).toEqual({ summary: true });
    expect(preset.verbatim).toEqual({ summary: 2 });
    expect(preset.reasoning).toEqual({ summary: { enabled: true, level: 'low' } });
    expect(preset.reasoningBudget).toEqual({ summary: 60 });
    expect(preset.promptEndpoints).toEqual({ summary: 'other' });
    expect(preset.maxOutput).toEqual({ summary: { custom: true, value: 200 } });
  });

  it('keeps the values of rows that do not show', () => {
    localStorage.setItem('FORMAMORPH_imageAttachments', 'false');
    localStorage.setItem('FORMAMORPH_memoryDigests', 'false');
    seed({ attachments: { narration: false }, verbatim: { narration: 7 }, samplers: { narration: { temperature: { custom: true, value: 0.9 } } } });
    openOptions('narration');
    confirm();
    expect(stored().attachments).toEqual({ narration: false });
    expect(stored().verbatim).toEqual({ narration: 7 });
    expect(stored().samplers).toEqual({});
  });

  it('changes nothing on Cancel', () => {
    seed({ attachments: { narration: false } });
    openOptions('narration');
    confirm('Cancel');
    expect(stored().attachments).toEqual({ narration: false });
  });

  it('keeps a reasoning level and budget that do not show, and ignores them', () => {
    // A switch-only target: no level dropdown and no budget slider.
    seedCapability({ ...takesBoth, levels: [], budget: false, reasons: true, dialect: 'openai' });
    seed({ reasoning: { narration: { enabled: true, level: 'high' } }, reasoningBudget: { narration: 60 } });
    openOptions('narration');
    expect(reasoning().getAttribute('data-state')).toBe('checked');
    expect(screen.queryByRole('slider', { name: 'Reasoning Budget' })).toBeNull();
    expect(resetButton().disabled).toBe(true);

    fireEvent.click(reasoning());
    confirm();
    expect(stored().reasoning).toEqual({ narration: { enabled: true, level: 'high' } });
    expect(stored().reasoningBudget).toEqual({ narration: 60 });
  });

  it.each([['global', true], ['high', false]] as const)('reads a switch the endpoint locks on as on, at level %s', (level, disabled) => {
    seedCapability({ ...takesBoth, offAllowed: false, budget: false });
    seed({ reasoning: { narration: { enabled: false, level } } });
    openOptions('narration');
    expect(reasoning().getAttribute('data-state')).toBe('checked');
    expect(resetButton().disabled).toBe(disabled);
  });

  it('counts a route to a deleted endpoint as Use Active Endpoint', () => {
    seed({ promptEndpoints: { narration: 'gone' } });
    openOptions('narration');
    expect(resetButton().disabled).toBe(true);
  });

  it('keeps a reasoning row that appears once the Endpoint clears, and stays enabled for it', () => {
    seedEndpoint('plain', { ...takesBoth, reasons: false });
    seed({ promptEndpoints: { narration: 'plain' }, reasoning: { narration: { enabled: false, level: 'global' } } });
    openOptions('narration');
    expect(screen.queryByRole('checkbox', { name: 'Native Reasoning' })).toBeNull();
    confirm();
    expect(stored().promptEndpoints).toEqual({});
    expect(reasoning().getAttribute('data-state')).toBe('unchecked');
    expect(resetButton().disabled).toBe(false);
  });

  it.each([
    ['only the Endpoint', { promptEndpoints: { summary: 'other' } }, undefined],
    ['tuning', { maxOutput: { summary: { custom: true, value: 200 } } }, true],
  ])('marks a linked preset that clears %s: %s', (_, tuning, dirty) => {
    seedEndpoint('other', takesBoth);
    seed({ sourceId: 'listing-1', ...tuning });
    openOptions('summary');
    confirm('Confirm', 'summary');
    expect(stored().dirty).toBe(dirty);
  });
});
