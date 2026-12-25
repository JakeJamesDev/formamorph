import { describe, expect, it, vi } from 'vitest';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { ChatMessage } from '@/types';
import { watchBetweenTurnsCleanup } from './betweenTurnsCleanup';
import { createRunControl } from './runControl';

const turn = (text: string): ChatMessage => ({ role: 'user', content: text }) as ChatMessage;

const setup = () => {
  const playStore = createPlaythroughStore(emptyPlaythrough());
  const run = createRunControl();
  const cleanup = vi.fn();
  const stop = watchBetweenTurnsCleanup({ playStore, run, cleanup });
  return { playStore, run, cleanup, stop };
};
const tick = () => new Promise<void>((resolve) => { queueMicrotask(resolve); });

describe('the cleanup between turns watch', () => {
  it('cleans once at the start', async () => {
    const { cleanup } = setup();
    await tick();
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('cleans after a history write while no turn runs, once for the writes of one task', async () => {
    const { playStore, cleanup } = setup();
    await tick();
    cleanup.mockClear();
    playStore.set('fullMessageHistory', [turn('a')]);
    playStore.set('fullMessageHistory', [turn('a'), turn('b')]);
    expect(cleanup).not.toHaveBeenCalled();
    await tick();
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('leaves a write to another slice alone', async () => {
    const { playStore, cleanup } = setup();
    await tick();
    cleanup.mockClear();
    playStore.set('gameTime', 99);
    await tick();
    expect(cleanup).not.toHaveBeenCalled();
  });

  it('waits while the model answers or a turn holds its controller', async () => {
    const { playStore, run, cleanup } = setup();
    await tick();
    cleanup.mockClear();
    playStore.set('isWaitingForAI', true);
    playStore.set('fullMessageHistory', [turn('a')]);
    await tick();
    expect(cleanup).not.toHaveBeenCalled();
    playStore.set('isWaitingForAI', false);
    run.abortController.current = new AbortController();
    playStore.set('fullMessageHistory', [turn('a'), turn('b')]);
    await tick();
    expect(cleanup).not.toHaveBeenCalled();
    run.abortController.current = null;
    playStore.set('fullMessageHistory', [turn('c')]);
    await tick();
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('runs nothing after the stop', async () => {
    const { playStore, cleanup, stop } = setup();
    await tick();
    cleanup.mockClear();
    stop();
    playStore.set('fullMessageHistory', [turn('a')]);
    await tick();
    expect(cleanup).not.toHaveBeenCalled();
  });
});
