import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildRequestBody, type AiSettingsSnapshot } from '@/lib/aiRequest/aiRequestSpec';
import { HOSTED_ENDPOINT } from '@/contexts/settingsDefaults';
import { defaultEndpointSamplerOverrides } from '@/lib/endpointSamplers';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import { callHosted, NARRATION_PARAMS, PLANNER_PARAMS } from './hosted';

const answer = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
const request = { ...NARRATION_PARAMS, messages: [{ role: 'user', content: 'Go.' }] };
afterEach(() => { vi.unstubAllGlobals(); });

/** The app's settings as they ship, on the cloud default endpoint. */
const shipped = (thinkingMode: 'off' | 'precall'): AiSettingsSnapshot => ({
  resolveTarget: () => ({
    endpointId: 'default', url: `${HOSTED_ENDPOINT}/chat/completions`, apiToken: '', model: 'default', maxTokens: 1024, localEngine: false,
    samplerOverrides: defaultEndpointSamplerOverrides(), reasoning: UNKNOWN_REASONING_CAPABILITY,
  }),
  thinkingMode, reasoningEffort: 'auto', reasoningEngaged: thinkingMode !== 'off', promptReasoning: {}, promptReasoningBudget: {}, promptSamplers: {},
  promptMaxOutput: {}, genTemperature: 0.7, genRepetitionPenalty: 1.1, genTopP: 0.9, genTopK: 40, genMinP: 0, paragraphLimit: 'auto', disableThinking: false,
});
/** The app's body without its messages and the two fields the probe fixes: no stream, and reasoning stated off. */
const appParams = (mode: 'off' | 'precall', requestType: 'narration' | 'thinking', maxTokensOverride: number | null) => {
  const { messages: _messages, stream: _stream, ...params } = buildRequestBody(shipped(mode), { systemPrompt: '', messages: [], requestType, maxTokensOverride });
  return { ...params, reasoning_effort: 'none' };
};

describe('the request parameters', () => {
  it('match what the app sends for a narration and a planner call', () => {
    expect(NARRATION_PARAMS).toEqual(appParams('off', 'narration', null));
    expect(NARRATION_PARAMS).toEqual(appParams('precall', 'narration', null));
    expect({ ...PLANNER_PARAMS, max_tokens: 256 }).toEqual(appParams('precall', 'thinking', 256));
  });
});

describe('callHosted', () => {
  it('reads the reply, why it ended, and its cost', async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => answer({ choices: [{ message: { content: 'He falls.' }, finish_reason: 'length' }], usage: { prompt_tokens: 30, completion_tokens: 5 } }));
    vi.stubGlobal('fetch', fetch);
    const reply = await callHosted(request);
    expect(reply).toMatchObject({ text: 'He falls.', finish: 'length', promptTokens: 30, replyTokens: 5 });
    expect(reply.ms).toBeGreaterThanOrEqual(0);
    expect(JSON.parse(String(fetch.mock.calls[0][1].body))).toEqual({ ...request, stream: false });
  });

  it('tries again after a failed request, and leaves an unreported cost empty', async () => {
    const replies = [() => answer({ error: 'busy' }, 503), () => { throw new Error('reset'); }, () => answer({ choices: [{ message: { content: 'Yes.' } }] })];
    vi.stubGlobal('fetch', vi.fn(async () => replies.shift()!()));
    expect(await callHosted(request, 0)).toMatchObject({ text: 'Yes.', finish: null, promptTokens: null, replyTokens: null });
  });

  it('stops after four attempts with the last cause', async () => {
    const fetch = vi.fn(async () => answer({ error: 'busy' }, 503));
    vi.stubGlobal('fetch', fetch);
    await expect(callHosted(request, 0)).rejects.toThrow('the model call failed 4 times: 503 {"error":"busy"}');
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});
