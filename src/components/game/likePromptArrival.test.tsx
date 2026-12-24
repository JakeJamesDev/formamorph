import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { useLikePrompt } from './useLikePrompt';
import { useStoryCards } from '@/components/road/useDemoAIOffer';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { LIKE_PROMPT_TURNS } from '@/lib/likePrompt';
import { promptedListings } from '@/lib/likePromptStore';
import WorldStorageService from '@/services/WorldStorageService';
import type { ChatMessage } from '@/types';

/** When the prompt appears: the real listing read and the real card slot, over one game's turns. */

vi.mock('@/services/AuthService', () => ({
  default: { isAuthenticated: () => false, getCurrentUser: () => null, token: null, onSessionChanged: () => () => {} },
}));

vi.mock('@/services/WorldStorageService', () => ({
  default: { getWorldListingLink: vi.fn(), fetchListingLikeState: vi.fn() },
}));

const service = vi.mocked(WorldStorageService);

const history = (turns: number) => Array.from({ length: turns }).flatMap((_, i) => ([
  { role: 'user', content: `action ${i}` },
  { role: 'assistant', content: JSON.stringify({ narration: `turn ${i}`, choices: [], stat_changes: [] }) },
])) as ChatMessage[];

const NO_CARD_TURNS = { demoAI: 0, engine: 0, mentions: 0 };

/** The read's answer, sent by `answer` when the test chooses. */
let answer: () => void;

beforeEach(() => {
  localStorage.clear();
  service.getWorldListingLink.mockResolvedValue({ sourceId: 'listing-1', downloadedAt: '2026-09-19T00:00:00.000Z' });
  service.fetchListingLikeState.mockImplementation(() => new Promise((resolve) => {
    answer = () => resolve({ status: 'ok', liked: false, ownListing: false, anonymousLikes: true });
  }));
});

function game() {
  let turns = LIKE_PROMPT_TURNS - 1;
  const hook = renderHook(
    ({ running, played, world }) => {
      const like = useLikePrompt(world, running, history(played));
      return useStoryCards({ turns: NO_CARD_TURNS, settled: !running, running, like });
    },
    {
      initialProps: { running: false, played: turns, world: 'world-1' },
      wrapper: ({ children }: { children: ReactNode }) => <SettingsProvider>{children}</SettingsProvider>,
    },
  );
  const start = async () => {
    hook.rerender({ running: true, played: turns, world: 'world-1' });
    await act(async () => {});
  };
  const settle = async () => {
    hook.rerender({ running: false, played: turns += 1, world: 'world-1' });
    await act(async () => {});
  };
  const load = async (world: string, played: number) => {
    hook.rerender({ running: false, played, world });
    await act(async () => {});
  };
  const regenerate = async () => {
    hook.rerender({ running: true, played: turns - 1, world: 'world-1' });
    await act(async () => {});
    hook.rerender({ running: false, played: turns, world: 'world-1' });
    await act(async () => {});
  };
  return { start, settle, load, regenerate, shown: () => hook.result.current.like.listingId };
}

describe('when the like prompt appears', () => {
  it('appears as the due turn settles, when the read answered during the turn', async () => {
    const g = game();
    await g.start();
    await act(async () => answer());
    expect(g.shown()).toBeNull();
    await g.settle();
    expect(g.shown()).toBe('listing-1');
  });

  it('waits for the next turn to settle when the read answers after the due turn settled', async () => {
    const g = game();
    await g.start();
    await g.settle();
    await act(async () => answer());
    expect(g.shown()).toBeNull();
    // A prompt that waits has asked nothing yet.
    expect(promptedListings().has('listing-1')).toBe(false);
    await g.start();
    expect(g.shown()).toBeNull();
    await g.settle();
    expect(g.shown()).toBe('listing-1');
  });

  it.each([
    ['of another world', 'world-2', LIKE_PROMPT_TURNS + 5],
    ['of the same world with too few turns', 'world-1', 3],
  ])('leaves when the player loads a save %s', async (_name, world, played) => {
    const g = game();
    await g.start();
    await act(async () => answer());
    await g.settle();
    expect(g.shown()).toBe('listing-1');
    await g.load(world, played);
    expect(g.shown()).toBeNull();
  });

  it('stays while the player regenerates the turn that made it due', async () => {
    const g = game();
    await g.start();
    await act(async () => answer());
    await g.settle();
    await g.regenerate();
    expect(g.shown()).toBe('listing-1');
  });
});
