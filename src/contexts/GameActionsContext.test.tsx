import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { GameActions } from '@/lib/gameActions/bindGameActions';
import type { PlayInputs } from '@/lib/gameActions/playContext';
import { CLOCK_PANEL_SHAPE } from '@/lib/gameActions/clockPanelActions';
import { NARRATION_TOOL_SHAPE } from '@/lib/gameActions/narrationToolActions';
import { PAGE_HISTORY_SHAPE } from '@/lib/gameActions/pageHistoryActions';
import { SCENE_IMAGE_SHAPE } from '@/lib/gameActions/sceneImageActions';
import { TURN_SHAPE } from '@/lib/gameActions/turnActions';
import type { FamilyShape } from '@/lib/gameActions/delegate';
import { GameActionsProvider, useGameActions, usePlayContext, useRefreshGameActions, useRunControl } from './GameActionsContext';

const inputs = {} as PlayInputs;

/** Every method of every family as a spy, so a test reads which render's handler ran. */
const handlersOf = (): { handlers: GameActions; spies: Record<string, ReturnType<typeof vi.fn>> } => {
  const spies: Record<string, ReturnType<typeof vi.fn>> = {};
  const family = <T,>(shape: FamilyShape<T>): T =>
    Object.fromEntries(Object.keys(shape).map((key) => [key, (spies[key] = vi.fn())])) as T;
  return {
    spies,
    handlers: {
      turn: family(TURN_SHAPE), sceneImage: family(SCENE_IMAGE_SHAPE), pageHistory: family(PAGE_HISTORY_SHAPE),
      clockPanel: family(CLOCK_PANEL_SHAPE), narrationTools: family(NARRATION_TOOL_SHAPE),
    },
  };
};

/** Mounts the provider with a view that refreshes the actions from `current()` each render. */
function mount(current: () => GameActions) {
  const seen: { actions: GameActions[]; runControl: unknown[]; play: unknown[] } = { actions: [], runControl: [], play: [] };
  const View = ({ tick }: { tick: number }) => {
    useRefreshGameActions(current(), inputs);
    seen.actions.push(useGameActions());
    seen.runControl.push(useRunControl());
    seen.play.push(usePlayContext());
    return <span>{tick}</span>;
  };
  const tree = (tick: number) => <GameActionsProvider><View tick={tick} /></GameActionsProvider>;
  const view = render(tree(0));
  return { seen, rerender: (tick: number) => view.rerender(tree(tick)) };
}

describe('Game Actions context', () => {
  it('keeps one actions object, run-control holder and play context across renders', () => {
    const { seen, rerender } = mount(() => handlersOf().handlers);
    rerender(1);
    rerender(2);
    expect(new Set(seen.actions).size).toBe(1);
    expect(new Set(seen.runControl).size).toBe(1);
    expect(new Set(seen.play).size).toBe(1);
  });

  it('calls the handler of the latest committed render, not the first', () => {
    const first = handlersOf();
    const second = handlersOf();
    let current = first;
    const { seen, rerender } = mount(() => current.handlers);
    current = second;
    rerender(1);
    seen.actions[0].turn.handleSendAction();
    seen.actions[0].clockPanel.onSetClock(5);
    expect(first.spies.handleSendAction).not.toHaveBeenCalled();
    expect(second.spies.handleSendAction).toHaveBeenCalledTimes(1);
    expect(second.spies.onSetClock).toHaveBeenCalledWith(5);
  });

  it('reaches every method of the five families', () => {
    const { handlers, spies } = handlersOf();
    const { seen } = mount(() => handlers);
    for (const family of Object.values(seen.actions[0])) {
      for (const method of Object.values(family as Record<string, () => void>)) method();
    }
    expect(Object.values(spies).every((spy) => spy.mock.calls.length === 1)).toBe(true);
  });

  it('gives each mounted game its own run-control holder and play context', () => {
    const a = mount(() => handlersOf().handlers);
    const b = mount(() => handlersOf().handlers);
    expect(a.seen.runControl[0]).not.toBe(b.seen.runControl[0]);
    expect(a.seen.play[0]).not.toBe(b.seen.play[0]);
    expect(a.seen.actions[0]).not.toBe(b.seen.actions[0]);
  });

  it('reads the play context the game view refreshed', () => {
    const { seen } = mount(() => handlersOf().handlers);
    expect((seen.play[0] as { read: () => PlayInputs }).read()).toBe(inputs);
  });
});
