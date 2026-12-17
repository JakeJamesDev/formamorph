import { describe, expect, it } from 'vitest';
import { createGameViewStore } from '@/lib/gameViewState';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { ChatMessage } from '@/types';
import { createPageHistoryActions, pageHistoryOver } from './pageHistoryActions';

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

  it('is reached through the delegating family', () => {
    const { viewStore, actions } = setup(3);
    createPageHistoryActions(() => actions).handlePageChange(1);
    expect(viewStore.get('userPage')).toBe(1);
  });
});
