import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { openSseReply, sseFrame, sseResponse, sseReply } from '@/test/aiTextFixtures';

import { scriptPrompts } from '@/lib/scriptPrompts';
import type { PlayerStat, Script, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** `player.*` in play: the inline prompt line holds the turn, and a tell stays with its turn and out of requests. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
const toastInfo = vi.hoisted(() => vi.fn());
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: toastInfo, warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const health = (): PlayerStat =>
  ({ id: 'health', name: 'Health', type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [], value: 10 });

// Each turn tells the bell count, then asks; Yes adds one Health.
const bell: Script = {
  id: 'bell', timing: 'before', name: 'Bell',
  code: 'player.tell("The bell tolls " + stats.Health.value + " times."); player.toast("A bell!"); if (player.confirm("Ring it?")) stats.Health.value += 1;',
};
const world = (): World => ({ ...harborWorld({ stats: [health()] }), scripts: [bell] });

let play: TestGameplay | null = null;
function Probe() {
  play = useTestGameplay();
  return null;
}
const live = () => play!;

function stubEndpoint() {
  const bodies: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    bodies.push(init.body as string);
    const body = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
    const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
    if (system.includes('stat tracker')) return sseResponse(sseReply('No changes'));
    if (system.includes('player choice writer')) return sseResponse(sseReply('1. Wait\n2. Go'));
    return sseResponse(sseReply('The harbor is quiet.'));
  }));
  return bodies;
}

beforeEach(() => {
  play = null;
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});

afterEach(() => vi.restoreAllMocks());

async function send(action: string) {
  fireEvent.change(await screen.findByPlaceholderText(/Type your action/), { target: { value: action } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
}
const settled = () => waitFor(() => expect(screen.getByRole('button', { name: 'Regenerate Stats' })).toBeEnabled());
const tells = () => screen.queryAllByTestId('script-tell').map((line) => line.textContent);
const valueOf = () => live().globalStats.find((s) => s.id === 'health')?.value;

describe('script prompts in play', () => {
  it('holds the turn on the confirm line, and the script reads the pick', async () => {
    renderGameViewer(world(), { inGameplay: <Probe /> });
    stubEndpoint();

    await send('I wait.');
    expect(await screen.findByRole('group', { name: 'Ring it?' })).toBeInTheDocument();
    expect(live().isWaitingForAI).toBe(true);
    expect(toastInfo).toHaveBeenCalledWith('A bell!');
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await settled();
    expect(valueOf()).toBe(11);
    expect(screen.queryByTestId('script-prompt')).toBeNull();
  });

  it('names the wait on the status strip while the question is open', async () => {
    renderGameViewer(world(), { inGameplay: <Probe /> });
    stubEndpoint();

    await send('I wait.');
    await screen.findByRole('group', { name: 'Ring it?' });
    expect(screen.getByText('Waiting for your answer…')).toBeInTheDocument();
    expect(screen.queryByText(/^Generating /)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(screen.queryByText('Waiting for your answer…')).toBeNull());
    await settled();
  });

  it('keeps each tell with its turn, pages it with that turn, and never sends it', async () => {
    renderGameViewer(world(), { inGameplay: <Probe /> });
    const bodies = stubEndpoint();

    await send('I wait.');
    fireEvent.click(await screen.findByRole('button', { name: 'Yes' }));
    await settled();
    expect(tells()).toEqual(['The bell tolls 10 times.']);

    await send('I wait more.');
    fireEvent.click(await screen.findByRole('button', { name: 'No' }));
    await settled();
    expect(tells()).toEqual(['The bell tolls 11 times.']);
    expect(Object.values(live().scriptTells)).toEqual([
      [{ text: 'The bell tolls 10 times.', timing: 'before' }], [{ text: 'The bell tolls 11 times.', timing: 'before' }],
    ]);

    act(() => { live().setUserPage(1); });
    expect(tells()).toEqual(['The bell tolls 10 times.']);

    expect(bodies.length).toBeGreaterThan(2);
    expect(bodies.filter((body) => body.includes('The bell tolls'))).toEqual([]);
  });

  it('replaces a turn’s tells with the re-rolled ones on Regenerate Stats', async () => {
    const ask: Script = { id: 'ask', timing: 'before', code: 'if (player.confirm("Ring it?")) stats.Health.value += 1;' };
    const report: Script = { id: 'report', timing: 'after', code: 'player.tell("Health is " + stats.Health.value + ".");' };
    renderGameViewer({ ...world(), scripts: [ask, report] }, { inGameplay: <Probe /> });
    stubEndpoint();

    await send('I wait.');
    fireEvent.click(await screen.findByRole('button', { name: 'Yes' }));
    await settled();
    expect(tells()).toEqual(['Health is 11.']);

    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
    fireEvent.click(await screen.findByRole('button', { name: 'No' }));
    await settled();
    await waitFor(() => expect(tells()).toEqual(['Health is 10.']));
    expect(Object.values(live().scriptTells)).toEqual([[{ text: 'Health is 10.', timing: 'after' }]]);
  });

  it('cancels the open prompt on Stop, so the stopped turn ends', async () => {
    const failure = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderGameViewer(world(), { inGameplay: <Probe /> });
    stubEndpoint();

    await send('I wait.');
    await screen.findByRole('group', { name: 'Ring it?' });
    fireEvent.click(screen.getByRole('button', { name: /Stop/ }));
    await waitFor(() => expect(scriptPrompts.pending()).toEqual([]));
    await waitFor(() => expect(live().isWaitingForAI).toBe(false));
    expect(screen.queryByTestId('script-prompt')).toBeNull();
    failure.mockRestore();
  });

  it('cancels an open prompt when the game unmounts', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { unmountView } = renderGameViewer(world(), { inGameplay: <Probe /> });
    stubEndpoint();

    await send('I wait.');
    await screen.findByRole('group', { name: 'Ring it?' });
    unmountView();
    expect(scriptPrompts.pending()).toEqual([]);
  });

  it('stores nothing more when the game unmounts during the landing', async () => {
    const failure = vi.spyOn(console, 'error').mockImplementation(() => {});
    const ask: Script = { id: 'ask', timing: 'after', code: 'player.confirm("Ring it?");' };
    const { unmountView } = renderGameViewer({ ...world(), scripts: [ask] }, { inGameplay: <Probe /> });
    stubEndpoint();

    await send('I wait.');
    await screen.findByRole('group', { name: 'Ring it?' });
    const history = live().fullMessageHistory;
    unmountView();
    // The canceled run reports its failure, and the landing goes on from there.
    await waitFor(() => expect(failure).toHaveBeenCalled());
    await act(async () => { await new Promise((done) => setTimeout(done, 100)); });
    expect(live().fullMessageHistory).toBe(history);
  });
});

describe('script images in play', () => {
  const harbor = { image: 'm-harbor', size: 'medium', wrap: 'block', timing: 'before' };
  const gull = { image: 'm-gull', size: 'small', wrap: 'block', timing: 'after' };
  const caption = { text: 'The gull leaves.', timing: 'after' };
  const opening: Script = { id: 'open', timing: 'before', code: 'player.show("Harbor"); if (player.confirm("Ring it?")) stats.Health.value += 1;' };
  const closing: Script = { id: 'close', timing: 'after', code: 'player.show("Gull", { size: "small" }); player.tell("The gull leaves.");' };
  const imageWorld = (): World => {
    const base = world();
    return {
      ...base, scripts: [opening, closing],
      worldOverview: {
        ...base.worldOverview,
        mediaList: {
          'm-harbor': { id: 'm-harbor', name: 'Harbor', kind: 'image', data: 'data:image/png;base64,AAAA' },
          'm-gull': { id: 'm-gull', name: 'Gull', kind: 'image', data: 'data:image/png;base64,BBBB' },
        },
      },
    };
  };
  // The latest page's images, narration and tells, in document order.
  const order = () => [...document.querySelectorAll('[data-testid="narration"], [data-testid="script-tell"], [data-testid="script-image"] img')]
    .map((node) => (node instanceof HTMLImageElement ? `image ${node.alt}` : node.textContent ?? ''));

  it('shows the Before image while the turn waits, then above the narration, and the After image below it', async () => {
    renderGameViewer(imageWorld(), { inGameplay: <Probe /> });
    stubEndpoint();

    await send('I wait.');
    await screen.findByRole('group', { name: 'Ring it?' });
    expect(order()).toEqual(['image Harbor']);
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await settled();
    expect(order()).toEqual(['image Harbor', 'The harbor is quiet.', 'image Gull', 'The gull leaves.']);
    expect(Object.values(live().scriptTells)).toEqual([[harbor, gull, caption]]);
  });

  describe('in During AI Output', () => {
    const anchored = { image: 'm-harbor', size: 'medium', wrap: 'block', sentence: 1, timing: 'output' };
    const showing: Script = { id: 'show', timing: 'output', code: 'if (narration.sentence.includes("gull")) player.show("Harbor");' };
    const outputWorld = (): World => ({ ...imageWorld(), scripts: [showing] });
    /** The endpoint, with the narration answered by `narrate`. */
    function stubNarration(narrate: () => Response) {
      vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
        if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        const body = JSON.parse(init.body as string) as { messages: { role: string; content: string }[] };
        const system = body.messages.find((m) => m.role === 'system')?.content ?? '';
        if (system.includes('stat tracker')) return sseResponse(sseReply('No changes'));
        if (system.includes('player choice writer')) return sseResponse(sseReply('1. Wait\n2. Go'));
        return narrate();
      }));
    }
    const inlineOrder = () => [...screen.getByTestId('narration').querySelectorAll('p, img')]
      .map((node) => (node instanceof HTMLImageElement ? `image ${node.alt}` : node.textContent ?? ''));

    it('saves the image with its sentence when the reply lands, and draws it after that sentence', async () => {
      renderGameViewer(outputWorld(), { inGameplay: <Probe /> });
      stubNarration(() => sseResponse(sseReply('The harbor is quiet. A gull lands. Rain starts.')));

      await send('I wait.');
      await settled();
      expect(Object.values(live().scriptTells)).toEqual([[anchored]]);
      expect(inlineOrder()).toEqual(['The harbor is quiet. A gull lands.', 'image Harbor', 'Rain starts.']);
    });

    it('keeps none of a stopped reply’s images (Q4)', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      // The image shows once the reveal has released its sentence; the crawl waits for the next one.
      renderGameViewer(outputWorld(), { inGameplay: <Probe />, realRevealTiming: true });
      const reply = openSseReply([sseFrame({ content: 'The harbor is quiet. A gull lands. Rain' })]);
      stubNarration(reply.respond);

      await send('I wait.');
      expect(await screen.findByRole('img', { name: 'Harbor' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Stop/ }));
      await waitFor(() => expect(live().isWaitingForAI).toBe(false));
      await waitFor(() => expect(screen.queryByRole('img', { name: 'Harbor' })).toBeNull());
      expect(live().scriptTells).toEqual({});
      expect(screen.getByTestId('narration').textContent).toContain('A gull lands.');
    });

  });

  it('replays the images on Regenerate Stats, and puts them back when the re-roll is stopped', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderGameViewer(imageWorld(), { inGameplay: <Probe /> });
    stubEndpoint();

    await send('I wait.');
    fireEvent.click(await screen.findByRole('button', { name: 'Yes' }));
    await settled();

    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
    fireEvent.click(await screen.findByRole('button', { name: 'No' }));
    await settled();
    await waitFor(() => expect(Object.values(live().scriptTells)).toEqual([[harbor, gull, caption]]));

    fireEvent.click(screen.getByRole('button', { name: 'Regenerate Stats' }));
    await screen.findByRole('group', { name: 'Ring it?' });
    // The replay's images wait in its draft: the panels keep the turn's until it lands (Q10).
    expect(Object.values(live().scriptTells)).toEqual([[harbor, gull, caption]]);
    fireEvent.click(screen.getByRole('button', { name: /Stop/ }));
    await waitFor(() => expect(live().isWaitingForAI).toBe(false));
    await waitFor(() => expect(Object.values(live().scriptTells)).toEqual([[harbor, gull, caption]]));
    expect(order()).toEqual(['image Harbor', 'The harbor is quiet.', 'image Gull', 'The gull leaves.']);
  });
});
