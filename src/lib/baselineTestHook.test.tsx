// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useBaselineTestHook } from './baselineTestHook';
import { createRunControl } from './gameActions/runControl';
import { createGameViewStore } from './gameViewState';
import { createPlaythroughStore, emptyPlaythrough } from './playthroughState';
import type { ChatMessage } from '@/types';

type Baseline = { runScript: (actions: string[]) => Promise<void> };

const message = (content: string) => ({ role: 'user', content }) as ChatMessage;

/** A store whose send starts a turn; the test ends it. */
const harness = (log: string[] = []) => {
  const play = createPlaythroughStore({ ...emptyPlaythrough(), fullMessageHistory: [] });
  const send = async (action: string) => {
    log.push(`send:${action}`);
    play.set('isWaitingForAI', true);
    play.set('fullMessageHistory', (prev) => [...prev, message(action)]);
  };
  return { play, send, run: createRunControl(), view: createGameViewStore() };
};

describe('the probe hook', () => {
  it('sends the next action only once the store settles on the last turn with no turn running', async () => {
    const sent: string[] = [];
    const { play, send, run, view } = harness(sent);
    renderHook(() => useBaselineTestHook(send, run, view, play));
    const baseline = (window as unknown as { __baseline: Baseline }).__baseline;

    let done = false;
    const script = baseline.runScript(['look', 'wait']).then(() => { done = true; });
    await act(async () => {});
    expect(sent).toEqual(['send:look']);

    // A write while the turn still runs is no settled turn.
    await act(async () => { play.set('fullMessageHistory', (prev) => [...prev, message('narration')]); });
    expect(sent).toEqual(['send:look']);

    await act(async () => { play.set('isWaitingForAI', false); });
    expect(sent).toEqual(['send:look', 'send:wait']);
    expect(done).toBe(false);

    await act(async () => { play.set('isWaitingForAI', false); });
    await act(async () => script);
    expect(done).toBe(true);
  });

  it('sends the next action after a store watch has read the settled turn, though the watch subscribed after it', async () => {
    const log: string[] = [];
    const { play, send, run, view } = harness(log);
    renderHook(() => useBaselineTestHook(send, run, view, play));
    // A pass queue watch, subscribed after the hook: it reads the store once the writing task is done.
    play.subscribe(() => queueMicrotask(() => {
      if (!play.get('isWaitingForAI')) log.push(`watch:${play.get('fullMessageHistory').length}`);
    }));
    const baseline = (window as unknown as { __baseline: Baseline }).__baseline;

    const script = baseline.runScript(['look', 'wait']);
    await act(async () => {});
    await act(async () => { play.set('isWaitingForAI', false); });
    await act(async () => { play.set('isWaitingForAI', false); });
    await act(async () => script);
    expect(log).toEqual(['send:look', 'watch:1', 'send:wait', 'watch:2']);
  });
});
