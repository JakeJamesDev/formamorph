import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { PROMPT_TEXT_DEFAULTS } from '@/components/game/GamePrompts';
import { buildAiRequestSpec } from '@/lib/aiRequest/aiRequestSpec';
import { useAiSettingsSnapshot } from '@/lib/aiRequest/useAiSettingsSnapshot';
import { defaultEndpointSamplerOverrides } from '@/lib/endpointSamplers';
import { HELPER_CAPS } from '@/lib/helperPrompts';
import { parseSharedAny, serializeSharedJson } from '@/lib/promptPresetShare';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import { textEndpointPresetCodec } from '@/lib/textEndpointPresets';
import type { HelperRequestType } from '@/types';
import { SettingsProvider, useSettings } from './SettingsContext';

vi.mock('@/lib/reasoningEffort', async () => {
  const actual = await vi.importActual<typeof import('@/lib/reasoningEffort')>('@/lib/reasoningEffort');
  return {
    ...actual,
    detectReasoningCapability: vi.fn().mockResolvedValue(null),
    resolveReasoningCapability: vi.fn().mockResolvedValue(null),
  };
});
vi.mock('@/lib/contextLength', async () => ({
  ...await vi.importActual<typeof import('@/lib/contextLength')>('@/lib/contextLength'),
  fetchContextLength: vi.fn().mockResolvedValue(null),
}));

const wrapper = ({ children }: { children: ReactNode }) => <SettingsProvider>{children}</SettingsProvider>;
const KINDS: HelperRequestType[] = ['descriptionSummary', 'playerDescription', 'aiDescription'];
const endpoint = (url: string, model: string) => ({
  endpoint: url, apiToken: '', model, contextWindowOverride: 8192, maxOutputOverride: { enabled: false, value: 900 }, samplerOverrides: defaultEndpointSamplerOverrides(),
});

/** A preset that an earlier release saved, which sends Narration to another endpoint and thinks there. */
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_textEndpointPresets', textEndpointPresetCodec.serialize({
    activeId: 'big',
    presets: [
      { id: 'big', name: 'Big', values: endpoint('http://big.test/v1', 'big-24b') },
      { id: 'small', name: 'Small', values: endpoint('http://small.test/v1', 'small-1b') },
    ],
  }));
  const added = ['descriptionSummaryPrompt', 'playerDescriptionPrompt', 'aiDescriptionPrompt'];
  localStorage.setItem('FORMAMORPH_promptPresets', JSON.stringify({
    activeId: 'mine',
    presets: [{
      id: 'mine', name: 'Mine', style: 'markdown',
      values: Object.fromEntries(Object.entries(PROMPT_TEXT_DEFAULTS).filter(([key]) => !added.includes(key))),
      reasoning: { narration: { enabled: true, level: 'high' } },
      promptEndpoints: { narration: 'small' },
    }],
  }));
});

const open = () => renderHook(() => ({ settings: useSettings(), snapshot: useAiSettingsSnapshot() }), { wrapper }).result;
/** An endpoint that reasons, so a request that stops asking for no thinking shows. */
const REASONS = { ...UNKNOWN_REASONING_CAPABILITY, reasons: true, budget: true, dialect: 'engine' as const };
const sent = (result: ReturnType<typeof open>, requestType: HelperRequestType) => {
  const { snapshot } = result.current;
  const { body, target } = buildAiRequestSpec(
    { ...snapshot, resolveTarget: (kind) => ({ ...snapshot.resolveTarget(kind), reasoning: REASONS }) },
    { systemPrompt: 'Describe.', messages: [{ role: 'user', content: 'Wren' }], requestType, maxTokensOverride: HELPER_CAPS[requestType] },
  );
  const { messages: _messages, ...options } = body;
  return { model: target.model, options };
};

describe('the World Editor prompts in a preset from before they existed', () => {
  it.each([
    ['descriptionSummary', 80, 0.3],
    ['playerDescription', 400, 0.6],
    ['aiDescription', 400, 0.6],
  ] as const)('sends %s with its shipped options: the active endpoint, %i tokens, temperature %f, no thinking', (kind, max_tokens, temperature) => {
    expect(sent(open(), kind)).toEqual({
      model: 'big-24b', options: { model: 'big-24b', stream: true, max_tokens, temperature, thinking_budget_tokens: 0 },
    });
  });

  it.each(KINDS)('gives %s its own endpoint and options, and leaves the other two alone', (kind) => {
    const result = open();
    const others = KINDS.filter((other) => other !== kind);
    const before = others.map((other) => sent(result, other));
    act(() => {
      result.current.settings.setPromptEndpoint(kind, 'small');
      result.current.settings.setPromptReasoning(kind, { enabled: true, level: 'low' });
      result.current.settings.setPromptSamplerValue(kind, 'temperature', 1.5);
      result.current.settings.setPromptMaxOutputValue(kind, 300);
    });
    const restarted = open();
    expect(sent(restarted, kind)).toMatchObject({ model: 'small-1b', options: { temperature: 1.5 } });
    // The 300 limit, with the thinking room that the strength adds.
    expect(sent(restarted, kind).options.max_tokens).toBeGreaterThan(300);
    expect(others.map((other) => sent(restarted, other))).toEqual(before);
  });

  it('travel in an exported preset with their edits', () => {
    const { settings } = open().current;
    act(() => {
      settings.setDescriptionSummaryPrompt('Sum it up.');
      settings.setPlayerDescriptionPrompt('');
      settings.setAiDescriptionPrompt('List facts about <SUBJECT>.');
    });
    const shared = serializeSharedJson(open().current.settings.exportActivePreset('1.0.0'));
    expect(parseSharedAny(shared, '1.0.0').preset!.values).toMatchObject({
      descriptionSummaryPrompt: 'Sum it up.', playerDescriptionPrompt: '', aiDescriptionPrompt: 'List facts about <SUBJECT>.',
    });
  });
});
