import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sseResponse, sseReply } from '@/test/aiTextFixtures';

import { TURN_CHROME_ENTER_MS, turnChromeEnterMs } from '@/lib/turnChrome';
import { DEFAULT_REVEAL_MIN_DURATION } from '@/lib/narrationRevealConfig';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/** When a turn's choices release on the helper's default turn end and on the app's own, counted on a fake clock. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

const NARRATION = 'The ferry bell rings twice across the water.';
const CHOICES = ['Ring the bell', 'Wait at the dock'];
let play: TestGameplay | null = null;
const Probe = () => { play = useTestGameplay(); return null; };
const gameplay = () => {
  if (!play) throw new Error('no gameplay yet');
  return play;
};
const released = () => gameplay().choices.length > 0;

beforeEach(() => {
  play = null;
  localStorage.setItem('FORMAMORPH_endpointUrl', 'http://127.0.0.1:5190/v1/chat/completions');
  localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
});
afterEach(() => { vi.useRealTimers(); });

const STEP = 10;
const realSetImmediate = setImmediate;
/**
 * Runs what waits on no clock: streams, storage, renders, and the timers due now. The fake clock stands still.
 * The clock moves only in synchronous steps, so no timer the app sets from its own work counts as set mid-step.
 */
const flush = () => act(async () => {
  for (let n = 0; n < 20; n += 1) {
    await new Promise((resolve) => { realSetImmediate(resolve); });
    vi.advanceTimersByTime(0);
  }
});
const flushUntil = async (done: () => boolean) => {
  for (let n = 0; n < 200 && !done(); n += 1) await flush();
};

/** Sends one turn on a fake clock and lets the model's answers arrive. `elapsed` reads the clock since the send. */
async function sendTurn(options: { realRevealTiming?: boolean }) {
  renderGameViewer(harborWorld(), { inGameplay: <Probe />, ...options });
  const box = await screen.findByPlaceholderText(/Type your action/);
  let choicesAnswered = false;
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (!init?.body) return new Response(JSON.stringify({ data: [{ id: 'm' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const system = (JSON.parse(init.body as string) as { messages: { role: string; content: string }[] }).messages.find((m) => m.role === 'system')?.content ?? '';
    if (!system.includes('player choice writer')) return sseResponse(sseReply(NARRATION));
    choicesAnswered = true;
    return sseResponse(sseReply(CHOICES.map((choice, i) => `${i + 1}. ${choice}`).join('\n')));
  }));
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'Date', 'performance'] });
  const sent = Date.now();
  fireEvent.change(box, { target: { value: 'I walk the pier.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await flushUntil(() => choicesAnswered);
  expect(choicesAnswered).toBe(true);
  await flush();
  return { elapsed: () => Date.now() - sent };
}

// The test after the default one reads what that one left behind.
let defaultTurnPlayed = false;

describe('the turn end of a game view test', () => {
  it('waits on no clock by default', async () => {
    const { elapsed } = await sendTurn({});
    await flushUntil(released);
    expect(gameplay().narrationSettled).toBe(true);
    expect(gameplay().choices).toEqual(CHOICES);
    expect(elapsed()).toBe(0);
    defaultTurnPlayed = true;
  });

  it('leaves the app’s own timing behind it', () => {
    expect(defaultTurnPlayed).toBe(true);
    expect(turnChromeEnterMs()).toBe(TURN_CHROME_ENTER_MS);
    for (const key of ['revealFade', 'revealMove', 'revealScaleOn', 'revealBlur']) expect(localStorage.getItem(`FORMAMORPH_${key}`)).toBeNull();
  });

  it('waits for the reveal, then for the action row, with the real timing', async () => {
    const { elapsed } = await sendTurn({ realRevealTiming: true });
    expect([gameplay().narrationSettled, released()]).toEqual([false, false]);
    let settledAt = 0;
    while (!released() && elapsed() < 5000) {
      act(() => { vi.advanceTimersByTime(STEP); });
      await flush();
      if (gameplay().narrationSettled && !settledAt) settledAt = elapsed();
    }
    expect(settledAt).toBeGreaterThanOrEqual(DEFAULT_REVEAL_MIN_DURATION);
    expect(elapsed() - settledAt).toBe(TURN_CHROME_ENTER_MS);
    expect(gameplay().choices).toEqual(CHOICES);
  });
});
