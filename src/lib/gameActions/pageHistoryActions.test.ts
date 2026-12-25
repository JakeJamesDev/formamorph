import { describe, expect, it } from 'vitest';
import { createGameViewStore } from '@/lib/gameViewState';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { ChatMessage } from '@/types';
import { pageHistoryOver } from './pageHistoryActions';
import { createOutsideActions } from './outsideActions';

const turns = (count: number): ChatMessage[] =>
  Array.from({ length: count * 2 }, (_, i) => ({ role: i % 2 === 0 ? 'user' : 'assistant', content: `m${i}` }) as ChatMessage);

const setup = (turnCount: number) => {
  const playStore = createPlaythroughStore({ ...emptyPlaythrough(), fullMessageHistory: turns(turnCount) });
  const viewStore = createGameViewStore();
  return { playStore, viewStore, actions: pageHistoryOver({ playStore, viewStore }) };
};

describe('page and history actions', () => {
  it('pins a page back from the latest', () => {
    const { viewStore, actions } = setup(4);
    actions.handlePageChange(2);
    expect(viewStore.get('userPage')).toBe(2);
  });

  it('resumes following when paging to the latest page', () => {
    const { viewStore, actions } = setup(4);
    actions.handlePageChange(2);
    actions.handlePageChange(4);
    expect(viewStore.get('userPage')).toBeNull();
  });

  it('sees a history write made after binding', () => {
    const { playStore, viewStore, actions } = setup(2);
    playStore.set('fullMessageHistory', turns(5));
    actions.handlePageChange(4);
    expect(viewStore.get('userPage')).toBe(4);
  });

  it('turns the page after the panel actions a Script Landing holds, in click order (Q6)', () => {
    const outsideActions = createOutsideActions();
    const playStore = createPlaythroughStore({ ...emptyPlaythrough(), fullMessageHistory: turns(4) });
    const viewStore = createGameViewStore();
    const actions = pageHistoryOver({ playStore, viewStore, outsideActions });
    const release = outsideActions.hold();
    const pageAtClick: (number | null)[] = [];
    outsideActions.run(() => { pageAtClick.push(viewStore.get('userPage')); });
    actions.handlePageChange(2);
    expect(viewStore.get('userPage')).toBeNull();
    release();
    expect(pageAtClick).toEqual([null]);
    expect(viewStore.get('userPage')).toBe(2);
  });
});
