import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { SettingsProvider, useSettings } from './SettingsContext';
import { presetStoreCodec, type PromptPreset, type PromptPresetStore } from '@/lib/promptPresets';
import { parseSharedContent, type ImportedPreset } from '@/lib/promptPresetShare';
import { textEndpointPresetCodec, DEFAULT_TEXT_ENDPOINT_VALUES, type TextEndpointPresetStore } from '@/lib/textEndpointPresets';
import { COMPLETE_PRESET } from '@/test/completePreset';

// The provider probes the active endpoint; keep the network out of it.
vi.mock('@/lib/reasoningEffort', async () => {
  const actual = await vi.importActual<typeof import('@/lib/reasoningEffort')>('@/lib/reasoningEffort');
  return { ...actual, detectReasoningCapability: vi.fn().mockResolvedValue(null), resolveReasoningCapability: vi.fn().mockResolvedValue(null) };
});
vi.mock('@/lib/contextLength', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/lib/contextLength');
  return { ...actual, fetchContextLength: vi.fn().mockResolvedValue(32768) };
});

const PROMPTS_KEY = 'FORMAMORPH_promptPresets';
const wrapper = ({ children }: { children: ReactNode }) => <SettingsProvider>{children}</SettingsProvider>;
const stored = () => presetStoreCodec.parse(localStorage.getItem(PROMPTS_KEY)!);
const storedPreset = (id: string) => stored().presets.find((p) => p.id === id)!;
const { sourceId: _s, sourceUpdatedAt: _u, sourceAuthorId: _a, sourceAuthorName: _n, downloadedAt: _d, editedAt: _e, dirty: _dirty, ...UNLINKED } = COMPLETE_PRESET;
const OTHER: PromptPreset = { id: 'mine', name: 'Mine', values: { systemPrompt: 'B' } as never, style: 'markdown' };
const LINK = { sourceId: 'listing-1', sourceUpdatedAt: '2026-10-01T00:00:00.000Z', sourceAuthorName: 'Uploader', dirty: false };

function setup(store: PromptPresetStore = { activeId: 'full', presets: [COMPLETE_PRESET, OTHER] }) {
  localStorage.setItem(PROMPTS_KEY, presetStoreCodec.serialize(store));
  return renderHook(() => useSettings(), { wrapper }).result;
}

/** A file or listing's content, read through the share sanitizer. */
function content(raw: Record<string, unknown> = {}): ImportedPreset {
  const parsed = parseSharedContent({ kind: 'formamorph-prompt-preset', formatVersion: 1, appVersion: '2.0.3', name: 'New', style: 'markdown', values: { systemPrompt: 'Incoming' }, ...raw }, '2.0.3');
  if (!parsed.ok || !parsed.preset) throw new Error(parsed.error);
  return parsed.preset;
}

beforeEach(() => {
  localStorage.clear();
  const values = { ...DEFAULT_TEXT_ENDPOINT_VALUES, endpoint: 'http://small.test/v1', model: 'small-1b' };
  const endpoints: TextEndpointPresetStore = { activeId: 'big', presets: [{ id: 'big', name: 'Big', values }, { id: 'small', name: 'Small', values }] };
  localStorage.setItem('FORMAMORPH_textEndpointPresets', textEndpointPresetCodec.serialize(endpoints));
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
});

describe('SettingsContext: duplicate and add', () => {
  it('duplicates every field but the id, name and link, on the same endpoints', () => {
    const result = setup();
    const routed = () => (['summary', 'choices', 'narration'] as const).map((k) => result.current.resolveEndpointForKind(k).presetId);
    const before = routed();
    let id = '';
    act(() => { id = result.current.duplicatePreset('Copy'); });

    expect(storedPreset(id)).toEqual({ ...UNLINKED, id, name: 'Copy' });
    expect(stored().activeId).toBe(id);
    expect(before).toEqual(['small', 'small', null]);
    expect(routed()).toEqual(before);
  });

  it('duplicates a built-in with its text, style and current Tool switches', () => {
    const result = setup({ activeId: 'simple', presets: [] });
    act(() => result.current.setToolEnabled('get_entity', true));
    const text = result.current.systemPrompt;
    let id = '';
    act(() => { id = result.current.duplicatePreset('Copy'); });

    expect(storedPreset(id)).toMatchObject({ style: 'labels', enabledTools: { get_entity: true } });
    expect(storedPreset(id).values.systemPrompt).toBe(text);
  });

  it.each([false, true])('adds a new preset as a duplicate of Default (world pinned: %s)', (pinned) => {
    const result = setup();
    act(() => result.current.selectPreset('default'));
    act(() => result.current.setToolEnabled('get_entity', true));
    let copy = '';
    act(() => { copy = result.current.duplicatePreset('New'); });
    act(() => result.current.selectPreset('full'));
    if (pinned) act(() => result.current.beginSessionPreset('full'));
    let id = '';
    act(() => { id = result.current.addPreset('New'); });

    expect(storedPreset(id)).toEqual({ ...storedPreset(copy), id });
    expect(storedPreset(id).enabledTools).toEqual({ get_entity: true });
    expect(result.current.activePresetId).toBe(id);
    expect(stored().activeId).toBe(pinned ? 'full' : id);
  });
});

describe('SettingsContext: replacing a preset', () => {
  it('a listing update keeps the routing, replaces the rest, and leaves the selection alone', () => {
    const result = setup({ activeId: 'mine', presets: [COMPLETE_PRESET, OTHER] });
    act(() => result.current.storeDownloadedPreset('full', content({ verbatim: { narration: 2 } }), LINK, 'New'));

    const preset = storedPreset('full');
    expect(preset).toEqual({
      id: 'full', name: 'New', style: 'markdown', values: preset.values, verbatim: { narration: 2 },
      overview: { author: 'Uploader', description: '', tags: [], models: [] },
      promptEndpoints: COMPLETE_PRESET.promptEndpoints, ...LINK,
    });
    expect(preset.values.systemPrompt).toBe('Incoming');
    expect(stored().activeId).toBe('mine');
  });

  const tuning = ({ samplers, reasoning, reasoningBudget, maxOutput, attachments, verbatim }: PromptPreset) =>
    ({ samplers, reasoning, reasoningBudget, maxOutput, attachments, verbatim });

  it.each([
    ['takes the file\'s tuning when included', true, { verbatim: { narration: 2 } }, { verbatim: { narration: 2 } }],
    ['keeps its tuning when not included', false, { verbatim: { narration: 2 } }, tuning(COMPLETE_PRESET)],
    ['clears its tuning when the file has none', true, {}, {}],
    ['keeps its tuning when not included and the file has none', false, {}, tuning(COMPLETE_PRESET)],
  ])('an overwrite %s', (_label, includeTuning, raw, expected) => {
    const result = setup();
    act(() => { result.current.importPreset(content(raw), { includeTuning, name: 'Over', overwriteId: 'full' }); });

    const preset = storedPreset('full');
    expect(tuning(preset)).toEqual(tuning(expected as PromptPreset));
    expect(preset.promptEndpoints).toEqual(COMPLETE_PRESET.promptEndpoints);
    expect(preset).not.toHaveProperty('sourceId');
    expect(preset).not.toHaveProperty('overview');
    expect(preset).not.toHaveProperty('enabledTools');
  });

  it('an import as a new preset has no routing', () => {
    const result = setup();
    let id = '';
    act(() => { id = result.current.importPreset(content({ promptEndpoints: { summary: 'small' } }), { includeTuning: true, name: 'Gift' }); });

    expect(storedPreset(id)).not.toHaveProperty('promptEndpoints');
  });
});

describe('SettingsContext: the edited mark on a linked preset', () => {
  const clean = () => setup({ activeId: 'full', presets: [{ ...COMPLETE_PRESET, dirty: false, overview: undefined }] });

  it('ignores a routing change and an Overview with no content', () => {
    const result = clean();
    act(() => result.current.setPromptEndpoint('narration', 'small'));
    act(() => result.current.setPresetOverview({ author: '' }));

    expect(storedPreset('full').promptEndpoints?.narration).toBe('small');
    expect(storedPreset('full').dirty).toBe(false);
  });

  it('marks a tuning change', () => {
    const result = clean();
    act(() => result.current.setNarrationVerbatimTurns(2));

    expect(storedPreset('full').dirty).toBe(true);
  });
});

describe('SettingsContext: reset', () => {
  it('clears text, tuning and routing, and keeps the Overview, Tool switches and link', () => {
    const result = setup();
    act(() => result.current.resetPreset('full'));
    const { id, name, style, overview, enabledTools, sourceId, sourceUpdatedAt, sourceAuthorId, sourceAuthorName, downloadedAt } = COMPLETE_PRESET;
    const reset = storedPreset('full');
    expect(reset).toEqual({ id, name, style, overview, enabledTools, sourceId, sourceUpdatedAt, sourceAuthorId, sourceAuthorName, downloadedAt,
      values: reset.values, dirty: true, editedAt: expect.any(String) });
    expect(reset.values.systemPrompt).not.toContain('full:');
  });

  it.each([
    ['only its endpoints', { promptEndpoints: { summary: 'small' } }, false],
    ['its tuning', { verbatim: { narration: 7 } }, true],
  ])('marks a linked preset edited when a reset clears %s: %s', (_, tuning, dirty) => {
    const result = setup({ activeId: 'full', presets: [{ ...OTHER, id: 'full', sourceId: 'listing-1', ...tuning }] });
    // The first reset settles the text, so the second changes only what is added back.
    act(() => result.current.resetPreset('full'));
    const clean = { ...storedPreset('full'), ...tuning, dirty: false };
    localStorage.clear();
    const again = setup({ activeId: 'full', presets: [clean] });
    act(() => again.current.resetPreset('full'));
    expect(storedPreset('full').dirty).toBe(dirty);
  });
});
