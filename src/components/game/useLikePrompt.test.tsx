import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useLikePrompt } from './useLikePrompt';
import { LIKE_PROMPT_TURNS } from '@/lib/likePrompt';
import { markListingPrompted, promptedListings } from '@/lib/likePromptStore';
import { recordCardGapTurn, startCardGap } from '@/lib/firstTimeFlowStore';
import WorldStorageService from '@/services/WorldStorageService';
import type { ChatMessage } from '@/types';

/**
 * What makes the prompt due, and when the listing is read.
 *
 * The rules themselves belong to `lib/likePrompt`; what this guards is the trigger and the read's answer. A
 * starting turn is the only thing that asks, so a save restored past the threshold is asked on its next turn
 * rather than greeted with a card, and a browsed history asks nothing.
 */

const auth = vi.hoisted(() => ({ signedIn: false }));

vi.mock('@/services/AuthService', () => ({
  default: { isAuthenticated: () => auth.signedIn },
}));

vi.mock('@/services/WorldStorageService', () => ({
  default: { getWorldListingLink: vi.fn(), fetchListingLikeState: vi.fn() },
}));

const service = vi.mocked(WorldStorageService);

/** A history of `turns` completed user→assistant pairs, as `parseTurns` reads them. */
function history(turns: number): ChatMessage[] {
  return Array.from({ length: turns }).flatMap((_, i) => ([
    { role: 'user', content: `action ${i}` },
    { role: 'assistant', content: JSON.stringify({ narration: `turn ${i}`, choices: [], stat_changes: [] }) },
  ])) as ChatMessage[];
}

const reads = (state: Partial<{ liked: boolean; ownListing: boolean; anonymousLikes: boolean }> = {}) =>
  service.fetchListingLikeState.mockResolvedValue({
    status: 'ok', liked: false, ownListing: false, anonymousLikes: true, ...state,
  });

/** The hook over a game of `turns` turns. `play` runs one turn to its end; `start` only starts it. */
function game(turns: number) {
  let count = turns;
  const hook = renderHook(
    ({ running, played }) => useLikePrompt('world-1', running, history(played)),
    { initialProps: { running: false, played: turns } },
  );
  const start = () => hook.rerender({ running: true, played: count });
  const play = async () => {
    start();
    await act(async () => {});
    count += 1;
    hook.rerender({ running: false, played: count });
  };
  return { ...hook, start, play, listing: () => hook.result.current.listingId };
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  auth.signedIn = false;
  service.getWorldListingLink.mockResolvedValue({ sourceId: 'listing-1', downloadedAt: '2026-09-19T00:00:00.000Z' });
  reads();
});

describe('when the like prompt comes due', () => {
  it('asks nothing on load, however many turns the restored save holds', async () => {
    const g = game(LIKE_PROMPT_TURNS + 20);
    await act(async () => {});
    expect(service.getWorldListingLink).not.toHaveBeenCalled();
    expect(g.listing()).toBeNull();
  });

  it('has the listing read while the turn that reaches the threshold is still running', async () => {
    const g = game(LIKE_PROMPT_TURNS - 1);
    g.start();
    await act(async () => {});
    expect(service.fetchListingLikeState).toHaveBeenCalledWith('listing-1');
    expect(g.listing()).toBeNull();
    await g.play();
    expect(g.listing()).toBe('listing-1');
  });

  it('asks on the first turn played on a save restored past the threshold', async () => {
    const g = game(LIKE_PROMPT_TURNS + 20);
    await g.play();
    expect(g.listing()).toBe('listing-1');
  });

  it('reads nothing on a turn below the threshold', async () => {
    const g = game(LIKE_PROMPT_TURNS - 2);
    await g.play();
    expect(service.fetchListingLikeState).not.toHaveBeenCalled();
    expect(g.listing()).toBeNull();
  });

  it('reads nothing while the turn cannot pass the card gap, and reads on the turn that can', async () => {
    startCardGap();
    for (let i = 0; i < 3; i += 1) recordCardGapTurn();
    const g = game(LIKE_PROMPT_TURNS);
    await g.play();
    expect(service.fetchListingLikeState).not.toHaveBeenCalled();
    recordCardGapTurn();
    await g.play();
    expect(service.fetchListingLikeState).toHaveBeenCalled();
  });

  it('reads the world it is playing once, not once a turn', async () => {
    const g = game(LIKE_PROMPT_TURNS);
    await g.play();
    await g.play();
    await g.play();
    expect(service.getWorldListingLink).toHaveBeenCalledTimes(1);
  });

  it('asks nothing about a listing this device has already answered for', async () => {
    markListingPrompted('listing-1');
    const g = game(LIKE_PROMPT_TURNS);
    await g.play();
    expect(service.fetchListingLikeState).not.toHaveBeenCalled();
    expect(g.listing()).toBeNull();
  });

  it('offers a closed listing again on a later turn only when the card left no mark', async () => {
    const g = game(LIKE_PROMPT_TURNS);
    await g.play();
    act(() => g.result.current.closed());
    expect(g.listing()).toBeNull();
    await g.play();
    expect(g.listing()).toBe('listing-1');
    act(() => { markListingPrompted('listing-1'); g.result.current.closed(); });
    await g.play();
    expect(g.listing()).toBeNull();
  });

  it.each([
    ['a world that came from no listing', () => service.getWorldListingLink.mockResolvedValue({})],
    ['a world record that cannot be read', () => service.getWorldListingLink.mockRejectedValue(new Error('store closed'))],
    ['a device that is offline', () => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)],
  ])('asks nothing for %s', async (_case, arrange) => {
    arrange();
    const g = game(LIKE_PROMPT_TURNS);
    await g.play();
    expect(g.listing()).toBeNull();
    vi.restoreAllMocks();
  });
});

describe('what the listing read answers', () => {
  it.each([
    ['is already liked', () => reads({ liked: true })],
    ["is the reader's own", () => reads({ ownListing: true })],
    ['is no longer there', () => service.fetchListingLikeState.mockResolvedValue({ status: 'gone' })],
  ])('asks nothing about a listing that %s, and stops asking about it', async (_case, arrange) => {
    arrange();
    const g = game(LIKE_PROMPT_TURNS);
    await g.play();
    expect(g.listing()).toBeNull();
    expect(promptedListings().has('listing-1')).toBe(true);
  });

  it.each([
    ['nothing answered', () => service.fetchListingLikeState.mockResolvedValue({ status: 'unreachable' })],
    ['the server takes no like from this guest', () => reads({ anonymousLikes: false })],
  ])('leaves the question open when %s', async (_case, arrange) => {
    arrange();
    const g = game(LIKE_PROMPT_TURNS);
    await g.play();
    expect(service.fetchListingLikeState).toHaveBeenCalled();
    expect(g.listing()).toBeNull();
    expect(promptedListings().has('listing-1')).toBe(false);
  });

  it('asks a signed-in player on a server that takes no anonymous like', async () => {
    auth.signedIn = true;
    reads({ anonymousLikes: false });
    const g = game(LIKE_PROMPT_TURNS);
    await g.play();
    expect(g.listing()).toBe('listing-1');
  });
});
