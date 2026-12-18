// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useBaselineTestHook } from './baselineTestHook';
import { createRunControl } from './gameActions/runControl';
import { createGameViewStore } from './gameViewState';
import { createPlaythroughStore, emptyPlaythrough } from './playthroughState';
import type { ChatMessage } from '@/types';

type Baseline = { runScript: (actions: string[]) => Promise<void> };

describe('the probe hook', () => {
  it('sends the next action only once the view has committed the last turn with no turn running', async () => {
    const play = createPlaythroughStore({ ...emptyPlaythrough(), fullMessageHistory: [] });
    const sent: string[] = [];
    // A turn ends with its store writes; the view renders them later.
    const send = async (action: string) => {
      sent.push(action);
      play.set('fullMessageHistory', (prev) => [...prev, { role: 'user', content: action } as ChatMessage]);
    };
    const run = createRunControl();
    const view = createGameViewStore();
    const { rerender } = renderHook(
      (rendered: { history: readonly ChatMessage[]; waiting: boolean }) => useBaselineTestHook(send, run, view, play, rendered),
      { initialProps: { history: play.get('fullMessageHistory'), waiting: false } },
    );
    const baseline = (window as unknown as { __baseline: Baseline }).__baseline;

    let done = false;
    const script = baseline.runScript(['look', 'wait']).then(() => { done = true; });
    await act(async () => {});
    expect(sent).toEqual(['look']);

    // A commit while a turn still runs is no settled turn.
    rerender({ history: play.get('fullMessageHistory'), waiting: true });
    await act(async () => {});
    expect(sent).toEqual(['look']);

    rerender({ history: play.get('fullMessageHistory'), waiting: false });
    await act(async () => {});
    expect(sent).toEqual(['look', 'wait']);
    expect(done).toBe(false);

    rerender({ history: play.get('fullMessageHistory'), waiting: false });
    await act(async () => script);
    expect(done).toBe(true);
  });
});
