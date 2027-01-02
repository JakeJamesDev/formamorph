import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { PROMPT_TEXT_DEFAULTS } from '@/components/game/GamePrompts';
import { buildAiRequestSpec, type AiCall } from '@/lib/aiRequest/aiRequestSpec';
import { useAiSettingsSnapshot } from '@/lib/aiRequest/useAiSettingsSnapshot';
import { defaultEndpointSamplerOverrides } from '@/lib/endpointSamplers';
import { parseSharedAny, serializeSharedCode, serializeSharedJson } from '@/lib/promptPresetShare';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import { textEndpointPresetCodec } from '@/lib/textEndpointPresets';
import type { AIRequestType } from '@/types';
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

/** An id that shipped prompt text cannot hold, so a leak into a shared preset shows. */
const ROUTE = 'zzz-item-route-canary';
const endpoint = (url: string, model: string) => ({
  endpoint: url, apiToken: '', model, contextWindowOverride: 8192, maxOutputOverride: { enabled: true, value: 900 }, samplerOverrides: defaultEndpointSamplerOverrides(),
});

/** Every option of Inventory away from its default, in a preset list that an earlier release saved. */
function seed() {
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_textEndpointPresets', textEndpointPresetCodec.serialize({
    activeId: 'big',
    presets: [
      { id: 'big', name: 'Big', values: endpoint('http://big.test/v1', 'big-24b') },
      { id: ROUTE, name: 'Small', values: endpoint('http://small.test/v1', 'small-1b') },
    ],
  }));
  const values = Object.fromEntries(Object.entries(PROMPT_TEXT_DEFAULTS).filter(([key]) => !key.startsWith('itemDescription')));
  localStorage.setItem('FORMAMORPH_promptPresets', JSON.stringify({
    activeId: 'mine',
    presets: [{
      id: 'mine', name: 'Mine', style: 'markdown', values,
      samplers: { inventory: { temperature: { custom: true, value: 0.42 }, repetitionPenalty: { custom: true, value: 1.21 } } },
      reasoning: { inventory: { enabled: true, level: 'high' } },
      reasoningBudget: { inventory: 160 },
      maxOutput: { inventory: { custom: true, value: 1024 } },
      promptEndpoints: { inventory: ROUTE },
    }],
  }));
}

const open = () => renderHook(() => ({ settings: useSettings(), snapshot: useAiSettingsSnapshot() }), { wrapper }).result;
/** An endpoint that reasons and takes a token budget, so the strength and the budget show in the request. */
const REASONS = { ...UNKNOWN_REASONING_CAPABILITY, reasons: true, budget: true, dialect: 'engine' as const };
/** What one description request sends when it goes out as `requestType`. */
const sent = (result: ReturnType<typeof open>, requestType: AIRequestType) => {
  const call: AiCall = { systemPrompt: 'Describe.', messages: [{ role: 'user', content: 'Tide Map' }], requestType, maxTokensOverride: 80 };
  const { snapshot } = result.current;
  const { body, target } = buildAiRequestSpec({ ...snapshot, resolveTarget: (kind) => ({ ...snapshot.resolveTarget(kind), reasoning: REASONS }) }, call);
  return { body, endpointId: target.endpointId, url: target.url, model: target.model };
};

describe('Item Descriptions in a preset from before the prompt', () => {
  beforeEach(seed);

  it('sends the request that Inventory Updates sent, with its endpoint and options', () => {
    const result = open();
    const request = sent(result, 'itemDescription');
    expect(request).toMatchObject({ endpointId: ROUTE, model: 'small-1b', body: { temperature: 0.42 } });
    // The 1024 limit, with the thinking room that the copied strength and budget add.
    expect(request.body.max_tokens).toBeGreaterThan(1024);
    expect(request).toEqual(sent(result, 'inventory'));
  });

  it('keeps its options when Inventory Updates changes later, also after a restart', () => {
    const first = open();
    const before = sent(first, 'itemDescription');
    act(() => {
      first.current.settings.setPromptEndpoint('inventory', 'big');
      first.current.settings.setPromptReasoning('inventory', { enabled: false, level: 'global' });
      first.current.settings.setPromptReasoningBudget('inventory', 50);
      first.current.settings.setPromptSamplerValue('inventory', 'temperature', 1.5);
      first.current.settings.setPromptMaxOutputValue('inventory', 300);
    });
    expect(sent(first, 'inventory')).not.toEqual(before);
    expect(sent(first, 'itemDescription')).toEqual(before);
    expect(sent(open(), 'itemDescription')).toEqual(before);
  });

  it('exports its text and options, and never the copied endpoint', () => {
    const { settings } = open().current;
    act(() => settings.setItemDescriptionPrompt('Describe it in verse.'));
    const shared = open().current.settings.exportActivePreset('1.0.0');
    for (const text of [serializeSharedJson(shared), serializeSharedCode(shared)]) {
      const { preset } = parseSharedAny(text, '1.0.0');
      expect(preset!.values).toMatchObject({ itemDescriptionPrompt: 'Describe it in verse.', itemDescriptionUserPrompt: PROMPT_TEXT_DEFAULTS.itemDescriptionUserPrompt });
      expect(preset!.samplers!.itemDescription).toEqual(preset!.samplers!.inventory);
      expect(preset!.reasoning!.itemDescription).toEqual({ enabled: true, level: 'high' });
      expect(preset!.reasoningBudget!.itemDescription).toBe(160);
      expect(preset!.maxOutput!.itemDescription).toEqual({ custom: true, value: 1024 });
      expect(preset).not.toHaveProperty('promptEndpoints');
    }
    expect(serializeSharedJson(shared)).not.toContain(ROUTE);
  });
});
