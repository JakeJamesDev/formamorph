import { describe, it, expect, vi, afterEach, onTestFinished } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { toast } from 'react-toastify';

vi.mock('@/components/theme-provider', () => ({ useTheme: () => ({ resolvedTheme: 'dark' }) }));
const openExternal = vi.fn();
vi.mock('@/lib/openExternal', () => ({ openExternal: (url: string) => openExternal(url) }));
import { ThemedToastContainer } from '@/components/ThemedToastContainer';
import { PATREON_PAGE_URL } from '@/components/PatreonSection';
import { HostedSession } from '@/lib/hostedAi/hostedSession';
import { HOSTED_ENDPOINT } from '@/contexts/settingsDefaults';
import { normalizeEndpointUrl } from '@/lib/endpointUrl';
import { toastError } from '@/lib/linkToast';
import { HOSTED_CHAT_URL, HOSTED_STATE_URL } from '@/lib/hostedAi/hostedUrls';
import { closeErrorDetails } from '@/lib/errorDetails';
import { defaultEndpointSamplerOverrides } from '@/lib/endpointSamplers';
import { UNKNOWN_REASONING_CAPABILITY } from '@/lib/reasoningEffort';
import type { AiRequestSpec } from './aiRequestSpec';
import { isCantFit, streamAiRequest } from './aiStream';
import { hostedPromptEstimate } from '@/lib/hostedAi/hostedPromptCount';
import { CANT_FIT_TURN_TOAST_ID, type CantFitTurn } from '@/lib/hostedAi/cantFitTurn';
import { toastAiRequestFailure } from './aiRequestFailureToast';
import { onOutsideSurfaceRequest } from '@/lib/surface/outsideSurfaceRequest';
import type { SurfaceRoute } from '@/lib/surface/surfaceRoute';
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
async function streamFailure(respond: () => Promise<Response>, request: AiRequestSpec = spec): Promise<unknown> {
  const fetchImpl = (() => respond()) as unknown as typeof fetch;
  try {
    for await (const _event of streamAiRequest(request, { fetchImpl })) { /* drain */ }
  } catch (error) {
    return error;
  }
  throw new Error('The stream did not fail');
}

const rejection = (status: number, error: Record<string, string>, request?: AiRequestSpec) =>
  streamFailure(async () => new Response(JSON.stringify({ error }), { status }), request);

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

describe('toastAiRequestFailure for a refused token', () => {
  it('names the API Token and offers the connection guide on a 401', async () => {
    const error = await rejection(401, { message: 'Missing Authentication header' });
    const openGuide = vi.fn();
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, openGuide));

    await screen.findByText("Your AI server didn't accept your “API Token”.");
    fireEvent.click(screen.getByRole('button', { name: 'Fix connection →' }));
    expect(openGuide).toHaveBeenCalledOnce();
  });

  it('keeps a 403 a plain failure, since moderation refusals use it too', async () => {
    const error = await rejection(403, { message: 'Input was flagged' });
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn()));

    await screen.findByText('Failed to process AI request');
    expect(screen.queryByRole('button', { name: 'Fix connection →' })).toBeNull();
  });
});

describe('Report Bug on a refusal', () => {
  const openDetails = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'View Details →' }));
    return screen.findByRole('dialog', { name: 'Error Details' });
  };
  const demoAiUrl = normalizeEndpointUrl(HOSTED_ENDPOINT);
  const demoAi: AiRequestSpec = { ...spec, url: demoAiUrl, target: { ...spec.target, url: demoAiUrl } };
  const engine: AiRequestSpec = { ...spec, target: { ...spec.target, localEngine: true } };

  it('names the limit on a 429 from the player\'s own server and leaves out Report Bug', async () => {
    const error = await rejection(429, { message: 'temporarily rate-limited upstream' });
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn()));

    await screen.findByText('Your AI server is limiting requests. Try again later.');
    const dialog = await openDetails();
    expect(dialog.textContent).toContain('Status: 429');
    expect(dialog.textContent).toContain('Message: temporarily rate-limited upstream');
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Report Bug' })).toBeNull();
  });

  it.each([
    ['the Demo AI', 401, demoAi], ['the Demo AI', 429, demoAi],
    ['the built-in engine', 401, engine], ['the built-in engine', 429, engine],
  ])('keeps the plain failure and Report Bug when %s answers %i', async (_name, status, request) => {
    const error = await rejection(status, { message: 'refused' }, request);
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn()));

    await screen.findByText('Failed to process AI request');
    await openDetails();
    expect(screen.getByRole('button', { name: 'Report Bug' })).toBeTruthy();
  });

  it('keeps Report Bug when Formamorph AI answers 429', async () => {
    const hosted: AiRequestSpec = { ...spec, url: HOSTED_CHAT_URL, target: { ...spec.target, url: HOSTED_CHAT_URL, hosted: true } };
    const fetchImpl = (async () => new Response(JSON.stringify({ error: { message: 'Slow down' } }), { status: 429 })) as unknown as typeof fetch;
    // No state read, so the call goes out and the refusal comes from the server's answer.
    const hostedSession = new HostedSession({ credential: () => 'token-a', fetchImpl });
    const error = await (async () => {
      try { for await (const _event of streamAiRequest(hosted, { fetchImpl, hostedSession })) { /* drain */ } } catch (e) { return e; }
      throw new Error('The stream did not fail');
    })();
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn()));

    await openDetails();
    expect(screen.queryByText('Your AI server is limiting requests. Try again later.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Report Bug' })).toBeTruthy();
  });

  // The World Editor's generate buttons and the scene tags toast the error without toastAiRequestFailure.
  it.each([
    [401, "Your AI server didn't accept your “API Token”."],
    [429, 'Your AI server is limiting requests. Try again later.'],
  ])('carries the %i sentence and the missing Report Bug to a plain error toast', async (status, sentence) => {
    const error = await rejection(status, { message: 'refused' });
    render(<ThemedToastContainer />);
    act(() => toastError(error, { headline: 'Could not generate text' }));

    await screen.findByText('Could not generate text');
    expect((await openDetails()).textContent).toContain(sentence);
    expect(screen.queryByRole('button', { name: 'Report Bug' })).toBeNull();
  });
});

describe('toastAiRequestFailure for a server that is down', () => {
  /** A gateway's reply: Cloudflare sends an HTML page for a tunnel error, plain text for an origin one. */
  const gatewayFailure = (status: number, body: string, type: string) =>
    streamFailure(async () => new Response(body, { status, headers: { 'Content-Type': type } }));
  const TUNNEL_PAGE = '<html><head><title>Cloudflare Tunnel error | example.test | Cloudflare</title></head><body>Ray ID: <strong>a6a68c1309810b56</strong></body></html>';

  it.each([
    [530, TUNNEL_PAGE, 'text/html'],
    [502, 'error code: 502', 'text/plain'],
    [503, 'Service Unavailable', 'text/plain'],
    [504, 'Gateway Timeout', 'text/plain'],
    [520, 'error code: 520', 'text/plain'],
  ])('says the server is not responding on a %i and keeps the reply in Error Details', async (status, body, type) => {
    const error = await gatewayFailure(status, body, type);
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn()));

    await screen.findByText("Your AI server isn't responding. Try again later.");
    fireEvent.click(screen.getByRole('button', { name: 'View Details →' }));
    const dialog = await screen.findByRole('dialog', { name: 'Error Details' });
    expect(dialog.textContent).toContain(`Status: ${status}`);
  });

  it('keeps a 503 the server words itself a plain failure, since the server is up', async () => {
    const error = await rejection(503, { message: 'Loading model' });
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn()));

    await screen.findByText('Failed to process AI request');
  });

  it.each([500, 501, 505, 519, 531])('keeps a %i a plain failure', async (status) => {
    const error = await gatewayFailure(status, 'error', 'text/plain');
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn()));

    await screen.findByText('Failed to process AI request');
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
    expect(screen.queryByRole('button', { name: 'Open Engine Settings' })).toBeNull();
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
    expect(screen.queryByRole('button', { name: 'Open Engine Settings' })).toBeNull();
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

describe('toastAiRequestFailure for a prompt an endpoint refused for its context', () => {
  /** llama-server's context refusal; the engine proxy adds the room and the kept count. */
  const contextRefusal = (fields: Record<string, unknown>) => new Response(JSON.stringify({
    error: { code: 400, message: 'the request exceeds the available context size', type: 'exceed_context_size_error', ...fields },
  }), { status: 400 });
  const ENGINE_FIELDS = { n_prompt_tokens: 9400, n_ctx: 8192, n_prompt_room: 5632, n_kept_tokens: 6787 };
  const ENGINE_ROOM = 'With your “Context Size” and “Max Output Tokens”, the built-in engine has room for 5,632 tokens.';

  async function refused(localEngine: boolean, fields: Record<string, unknown>): Promise<unknown> {
    const target = { ...spec.target, localEngine };
    const fetchImpl = (async () => contextRefusal(fields)) as unknown as typeof fetch;
    try {
      for await (const _event of streamAiRequest({ ...spec, target }, { fetchImpl })) { /* drain */ }
    } catch (error) {
      return error;
    }
    throw new Error('The stream did not fail');
  }
  const turn = (subject: CantFitTurn['subject']) => ({ subject, openEditor: vi.fn() });

  it('names the opening turn with the kept count and the engine’s room, and opens the World Editor', async () => {
    const error = await refused(true, ENGINE_FIELDS);
    const opening = turn({ kind: 'opening' });
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn(), opening));

    await screen.findByText(`The opening turn for this world needs 6,787 tokens. ${ENGINE_ROOM}`);
    const buttons = screen.getAllByRole('button').map((b) => b.textContent);
    expect(buttons.indexOf('Open in World Editor')).toBeLessThan(buttons.indexOf('Open Engine Settings'));
    fireEvent.click(screen.getByRole('button', { name: 'Open in World Editor' }));
    expect(opening.openEditor).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'See Tiers on Patreon' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Report/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'View Details →' })).toBeNull();
  });

  it('names the player’s location on a later turn', async () => {
    const error = await refused(true, ENGINE_FIELDS);
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn(), turn({ kind: 'location', name: 'Old Mill' })));

    await screen.findByText(`A turn at Old Mill needs 6,787 tokens. ${ENGINE_ROOM}`);
  });

  it('reads as a prompt in Help, with no World Editor', async () => {
    const error = await refused(true, ENGINE_FIELDS);
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn()));

    await screen.findByText(`This prompt needs 6,787 tokens. ${ENGINE_ROOM}`);
    expect(screen.queryByRole('button', { name: 'Open in World Editor' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open Engine Settings' })).toBeTruthy();
  });

  it('opens the engine’s panel with Context Size, and closes the toast', async () => {
    const error = await refused(true, ENGINE_FIELDS);
    const routes: SurfaceRoute[] = [];
    const stop = onOutsideSurfaceRequest((route) => routes.push(route));
    onTestFinished(stop);
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn(), turn({ kind: 'opening' })));

    fireEvent.click(await screen.findByRole('button', { name: 'Open Engine Settings' }));
    expect(routes).toEqual([{ id: 'settingsEndpoints.engine', target: 'context-size' }]);
    expect(toast.isActive(CANT_FIT_TURN_TOAST_ID)).toBe(false);
  });

  it('names a plain llama-server’s context and its whole prompt', async () => {
    const error = await refused(false, { n_prompt_tokens: 9400, n_ctx: 8192 });
    expect(isCantFit(error) && error.details).toContain('Prompt tokens: 9400\nContext size: 8192\nStatus: 400');
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn(), turn({ kind: 'opening' })));

    await screen.findByText('The opening turn for this world needs 9,400 tokens. Your endpoint\'s context holds 8,192 tokens.');
    expect(screen.getByRole('button', { name: 'Open in World Editor' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'See Tiers on Patreon' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open Engine Settings' })).toBeNull();
  });

  it('puts the engine’s exact counts and the server’s reason in the details', async () => {
    const error = await refused(true, ENGINE_FIELDS);
    expect(isCantFit(error) && error.details).toContain(
      'Prompt tokens to keep: 6787\nPrompt room: 5632\nStatus: 400\nMessage: the request exceeds the available context size',
    );
  });

  it('reads a refusal of a body the engine proxy cut as a can\'t-fit with its numbers', async () => {
    const error = await refused(true, { ...ENGINE_FIELDS, body_cut: true });
    expect(isCantFit(error) && error.cantFit).toEqual({ source: 'engine', estimate: 6787, window: 5632 });
  });

  it('keeps a context refusal without its counts a plain HTTP failure', async () => {
    const error = await refused(true, { n_ctx: 8192 });
    expect(isCantFit(error)).toBe(false);
    render(<ThemedToastContainer />);
    act(() => toastAiRequestFailure(error, vi.fn()));

    await screen.findByText('Failed to process AI request');
  });
});
