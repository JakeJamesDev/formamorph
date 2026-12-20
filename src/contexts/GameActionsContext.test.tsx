import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { GameActions } from '@/lib/gameActions/gameActions';
import type { PlayInputs } from '@/lib/gameActions/playContext';
// The legacy-save worker belongs to the mounted game; the spy records when the provider ends it.
const worker = vi.hoisted(() => ({ terminate: vi.fn() }));
vi.mock('@/lib/saveConversionWorkerUtils', () => ({ convertSaveFile: vi.fn(), terminateWorker: worker.terminate }));

import { GameActionsProvider, useGameActions, usePlayContext, useProvideGameActions, useRunControl } from './GameActionsContext';

const families = {} as GameActions;

/** Mounts the provider with a view that provides `actions` and records what its panels read. */
function mount(actions: () => GameActions, inputs: () => PlayInputs) {
  const seen: { actions: GameActions[]; runControl: unknown[]; play: unknown[] } = { actions: [], runControl: [], play: [] };
  const Panel = () => {
    seen.actions.push(useGameActions());
    return null;
  };
  const View = ({ tick }: { tick: number }) => {
    useProvideGameActions(actions(), inputs());
    seen.runControl.push(useRunControl());
    seen.play.push(usePlayContext());
    return <span>{tick}<Panel /></span>;
  };
  const tree = (tick: number) => <GameActionsProvider><View tick={tick} /></GameActionsProvider>;
  const view = render(tree(0));
  return { seen, rerender: (tick: number) => view.rerender(tree(tick)) };
}

describe('Game Actions context', () => {
  it('terminates the legacy-save worker when the game unmounts, and not before', () => {
    worker.terminate.mockClear();
    const view = render(<GameActionsProvider><span /></GameActionsProvider>);
    view.rerender(<GameActionsProvider><span>1</span></GameActionsProvider>);
    expect(worker.terminate).not.toHaveBeenCalled();
    view.unmount();
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('keeps one actions object, run-control holder and play context across renders', () => {
    const { seen, rerender } = mount(() => families, () => ({}) as PlayInputs);
    rerender(1);
    rerender(2);
    expect(new Set(seen.actions).size).toBe(1);
    expect(seen.actions[0]).toBe(families);
    expect(new Set(seen.runControl).size).toBe(1);
    expect(new Set(seen.play).size).toBe(1);
  });

  it('reads the inputs of the render that committed, not the first', () => {
    const first = { narrationVerbatimTurns: 1 } as PlayInputs;
    const second = { narrationVerbatimTurns: 2 } as PlayInputs;
    let current = first;
    const { seen, rerender } = mount(() => families, () => current);
    expect((seen.play[0] as { read: () => PlayInputs }).read()).toBe(first);
    current = second;
    rerender(1);
    expect((seen.play[0] as { read: () => PlayInputs }).read()).toBe(second);
  });

  it('refuses a read of the actions before the game view provided them', () => {
    const Panel = () => { useGameActions(); return null; };
    expect(() => render(<GameActionsProvider><Panel /></GameActionsProvider>)).toThrow(/before the game view built its families/);
  });

  it('gives each mounted game its own run-control holder and play context', () => {
    const holders: unknown[] = [];
    const Reader = () => { holders.push(useRunControl(), usePlayContext()); return null; };
    render(<><GameActionsProvider><Reader /></GameActionsProvider><GameActionsProvider><Reader /></GameActionsProvider></>);
    expect(holders[0]).not.toBe(holders[2]);
    expect(holders[1]).not.toBe(holders[3]);
  });
});
