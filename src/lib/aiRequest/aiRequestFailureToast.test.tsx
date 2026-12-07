import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { toast } from 'react-toastify';

vi.mock('@/components/theme-provider', () => ({ useTheme: () => ({ resolvedTheme: 'dark' }) }));
const openExternal = vi.fn();
vi.mock('@/lib/openExternal', () => ({ openExternal: (url: string) => openExternal(url) }));
import { ThemedToastContainer } from '@/components/ThemedToastContainer';
import { PATREON_PAGE_URL } from '@/components/PatreonSection';
import { HostedSession } from '@/lib/hostedAi/hostedSession';
import { HOSTED_CHAT_URL, HOSTED_STATE_URL } from '@/lib/hostedAi/hostedUrls';
import { closeErrorDetails } from '@/lib/errorDetails';
import { defaultEndpointSamplerOverrides } from '@/lib/endpointSamplers';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import type { AiRequestSpec } from './aiRequestSpec';
import { isCantFit, streamAiRequest } from './aiStream';
import { hostedPromptEstimate } from '@/lib/hostedAi/hostedPromptCount';
import type { CantFitTurn } from '@/lib/hostedAi/cantFitTurn';
import { toastAiRequestFailure } from './aiRequestFailureToast';
import { rejectedEndpointOverride } from './rejectedOverride';
import { surfaceRejectedEndpointOverride } from './rejectedOverrideNotice';

const spec: AiRequestSpec = {
  url: 'https://example.test/v1/chat/completions',
  headers: { Authorization: 'Bearer token' },
  body: { model: 'test-model', messages: [{ role: 'user', content: 'Continue.' }], stream: true, top_p: 0.83 },
  target: {
    endpointId: 'rejected', url: 'https://example.test/v1/chat/completions', apiToken: 'token', model: 'test-model',
    maxTokens: 512, localEngine: false, samplerOverrides: defaultEndpointSamplerOverrides(), reasoning: UNKNOWN_REASONING_CAPABILITY,
  },
  requestType: 'narration', samplerSources: { topP: 'endpoint' },
};

/** The error the real stream throws when the endpoint answers with this response. */
async function streamFailure(respond: () => Promise<Response>): Promise<unknown> {
  const fetchImpl = (() => respond()) as unknown as typeof fetch;
  try {
    for await (const _event of streamAiRequest(spec, { fetchImpl })) { /* drain */ }
  } catch (error) {
    return error;
  }
  throw new Error('The stream did not fail');
}

const rejection = (status: number, error: Record<string, string>) =>
  streamFailure(async () => new Response(JSON.stringify({ error }), { status }));

afterEach(() => act(() => {
  toast.dismiss();
  closeErrorDetails();
}));

describe('toastAiRequestFailure', () => {
  it('keeps the toast words and shows the server reason in Error Details', async () => {
    const error = await rejection(404, { message: 'model not found', code: 'model_not_found' });
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn()));

    await screen.findByText('Failed to process AI request');
    fireEvent.click(screen.getByRole('button', { name: 'View Details →' }));
    const dialog = await screen.findByRole('dialog', { name: 'Error Details' });
    expect(dialog.textContent).toContain('Message: model not found');
    expect(dialog.textContent).toContain('Status: 404');
  });

  it('offers the connection guide, not Error Details, when the server is unreachable', async () => {
    const error = await streamFailure(() => Promise.reject(new TypeError('Failed to fetch')));
    const openGuide = vi.fn();
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, openGuide));

    fireEvent.click(await screen.findByRole('button', { name: 'Fix connection →' }));
    expect(openGuide).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'View Details →' })).toBeNull();
  });
});

describe('rejected endpoint override after a stream failure', () => {
  it('still disables the override and names the server reason', async () => {
    const error = await rejection(400, { message: 'top_p is not supported', param: 'top_p' });
    const disable = vi.fn();
    render(<ThemedToastContainer />);

    const override = rejectedEndpointOverride(error, spec);
    expect(override).toBe('topP');
    act(() => surfaceRejectedEndpointOverride({ kind: 'rejectedOverride', error, override: override!, endpointId: spec.target.endpointId, presetName: 'Rejected' }, disable));
    expect(disable).toHaveBeenCalledWith('rejected', 'topP');
    await screen.findByText('top_p is not supported');
    await screen.findByText('Top P override disabled for Rejected.');
  });
});

describe('toastAiRequestFailure for a request over the Formamorph AI window', () => {
  // The margin is the server's tolerance, never part of the window the message names.
  const WINDOW = 5;
  const MARGIN = 3;

  /** The error the real stream throws for a hosted call no window holds. */
  async function cantFit(largerTier: boolean): Promise<unknown> {
    const state = {
      tier: 'supporter', state: 'ready', window: WINDOW, maxTokens: 800, tokenMargin: MARGIN, tokenRatio: 4, largerTier,
      model: { id: 'entry-1', capabilities: {} }, percentUsed: 10, turnsLeft: 90, resetAt: '2026-11-01T00:00:00.000Z', acknowledged: [], warnThresholds: [75],
    };
    const fetchImpl = (async (url: string) => {
      if (url === HOSTED_STATE_URL) return new Response(JSON.stringify({ success: true, data: state }));
      throw new Error('A request over the window was sent');
    }) as unknown as typeof fetch;
    const hostedSession = new HostedSession({ credential: () => 'token-a', fetchImpl });
    await hostedSession.refresh();
    const hostedSpec: AiRequestSpec = { ...spec, url: HOSTED_CHAT_URL, target: { ...spec.target, url: HOSTED_CHAT_URL, hosted: true } };
    try {
      for await (const _event of streamAiRequest(hostedSpec, { fetchImpl, hostedSession })) { /* drain */ }
    } catch (error) {
      return error;
    }
    throw new Error('The stream did not fail');
  }

  const estimate = hostedPromptEstimate(spec.body, 4);
  const turn = (subject: CantFitTurn['subject']) => ({ subject, openEditor: vi.fn() });

  it('names a prompt’s estimate and the window, with the tier link and no World Editor or Error Details', async () => {
    const error = await cantFit(true);
    // The toast's number is the one the pre-send check compared.
    expect(isCantFit(error) && error.cantFit.estimate).toBe(estimate);
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn()));

    await screen.findByText(`This prompt needs ~${estimate} tokens. Your Formamorph AI context window holds ${WINDOW} tokens.`);
    fireEvent.click(screen.getByRole('button', { name: 'See Tiers on Patreon' }));
    expect(openExternal).toHaveBeenCalledWith(PATREON_PAGE_URL);
    expect(screen.queryByRole('button', { name: 'Open in World Editor' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'View Details →' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Report/ })).toBeNull();
  });

  it('shows no tier link on the largest window', async () => {
    const error = await cantFit(false);
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn(), turn({ kind: 'opening' })));

    await screen.findByText(/^The opening turn/);
    expect(screen.queryByRole('button', { name: 'See Tiers on Patreon' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'View Details →' })).toBeNull();
  });

  it('names the opening turn on turn one and opens the World Editor', async () => {
    const error = await cantFit(true);
    const opening = turn({ kind: 'opening' });
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn(), opening));

    await screen.findByText(`The opening turn for this world needs ~${estimate} tokens. Your Formamorph AI context window holds ${WINDOW} tokens.`);
    expect(screen.getByRole('button', { name: 'See Tiers on Patreon' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open in World Editor' }));
    expect(opening.openEditor).toHaveBeenCalledOnce();
  });

  it('replaces an open turn toast with the newer turn, so its numbers and landing are current', async () => {
    const error = await cantFit(true);
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn(), turn({ kind: 'opening' })));
    await screen.findByText(/^The opening turn/);
    const later = turn({ kind: 'location', name: 'Old Mill' });
    act(() => toastAiRequestFailure(error, vi.fn(), later));

    await screen.findByText(/^A turn at Old Mill/);
    expect(screen.queryByText(/^The opening turn/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open in World Editor' }));
    expect(later.openEditor).toHaveBeenCalledOnce();
  });

  it('names the player’s location on a later turn', async () => {
    const error = await cantFit(true);
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn(), turn({ kind: 'location', name: 'Old Mill' })));

    await screen.findByText(`A turn at Old Mill needs ~${estimate} tokens. Your Formamorph AI context window holds ${WINDOW} tokens.`);
    expect(screen.getByRole('button', { name: 'Open in World Editor' })).toBeTruthy();
  });
});
