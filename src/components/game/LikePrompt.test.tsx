import { render, screen, cleanup, waitFor, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { toast } from 'react-toastify';
import { LikePrompt } from './LikePrompt';
import { ANONYMOUS_LIKE_CODES } from '@/lib/anonymousLikes';
import { promptedListings } from '@/lib/likePromptStore';
import WorldStorageService, { AnonymousLikeRefused } from '@/services/WorldStorageService';
import { openLatestDetails, toastTexts } from '@/test/toastText';

/**
 * The in-game card, through its real JSX.
 *
 * What these guard is the mark: which answers stop this device asking about a listing, and which leave
 * the question open. Marking a failure would lose a like the player meant to give; not marking an answer
 * would turn the one ask into nagware.
 */

vi.mock('react-toastify', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const auth = vi.hoisted(() => ({ signedIn: false }));

vi.mock('@/services/AuthService', () => ({
  default: { isAuthenticated: () => auth.signedIn, getCurrentUser: () => null, token: null },
}));

vi.mock('@/services/WorldStorageService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/WorldStorageService')>();
  return {
    ...actual,
    default: {
      setRemoteWorldLiked: vi.fn(),
      setAnonymousWorldLiked: vi.fn(),
    },
  };
});

const service = vi.mocked(WorldStorageService);

beforeEach(() => {
  localStorage.clear();
  auth.signedIn = false;
  vi.clearAllMocks();
});
afterEach(cleanup);

/** Render the card as the slot does, over a listing the hook has already read. */
function show() {
  const onClosed = vi.fn();
  render(<LikePrompt listingId="listing-1" worldName="Sedge Landing" onClosed={onClosed} />);
  return onClosed;
}

describe('the in-game like prompt', () => {
  it('asks about the listing it is given', () => {
    show();
    expect(screen.getByText('Enjoying Sedge Landing?')).toBeInTheDocument();
  });

  it('sends a guest press to the anonymous route and stops asking', async () => {
    service.setAnonymousWorldLiked.mockResolvedValue({ liked: true, likes: 4 });
    const onClosed = show();

    fireEvent.click(screen.getByRole('button', { name: /like/i }));

    await waitFor(() => expect(service.setAnonymousWorldLiked).toHaveBeenCalledWith('listing-1', true));
    expect(service.setRemoteWorldLiked).not.toHaveBeenCalled();
    await waitFor(() => expect(promptedListings().has('listing-1')).toBe(true));
    expect(onClosed).toHaveBeenCalled();
    expect(screen.queryByTestId('like-prompt')).not.toBeInTheDocument();
  });

  it("sends a signed-in press to the account route, so the player's liked list stays complete", async () => {
    auth.signedIn = true;
    service.setRemoteWorldLiked.mockResolvedValue({ liked: true, likes: 4 });
    show();

    fireEvent.click(screen.getByRole('button', { name: /like/i }));

    await waitFor(() => expect(service.setRemoteWorldLiked).toHaveBeenCalledWith('listing-1', true));
    expect(service.setAnonymousWorldLiked).not.toHaveBeenCalled();
    await waitFor(() => expect(promptedListings().has('listing-1')).toBe(true));
  });

  it('stops asking when the player turns it down, and sends no like', async () => {
    const onClosed = show();

    fireEvent.click(screen.getByRole('button', { name: 'Not Now' }));

    expect(promptedListings().has('listing-1')).toBe(true);
    expect(onClosed).toHaveBeenCalled();
    expect(service.setAnonymousWorldLiked).not.toHaveBeenCalled();
    expect(screen.queryByTestId('like-prompt')).not.toBeInTheDocument();
  });

  it('reports a like that did not send, and leaves the question open', async () => {
    service.setAnonymousWorldLiked.mockRejectedValue(new TypeError('Failed to fetch'));
    const onClosed = show();

    fireEvent.click(screen.getByRole('button', { name: /like/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toastTexts(vi.mocked(toast.error))).toEqual(["That like didn't send. Try again on a later turn.View Details →"]);
    expect(openLatestDetails(vi.mocked(toast.error))?.details).toContain('TypeError: Failed to fetch');
    expect(promptedListings().has('listing-1')).toBe(false);
    expect(onClosed).toHaveBeenCalled();
  });

  it('offers the way past the connection cap, and leaves the question open', async () => {
    service.setAnonymousWorldLiked.mockRejectedValue(
      new AnonymousLikeRefused(ANONYMOUS_LIKE_CODES.ADDRESS_CAP, 'capped'),
    );
    show();

    fireEvent.click(screen.getByRole('button', { name: /like/i }));

    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(expect.stringContaining('Log in')));
    expect(promptedListings().has('listing-1')).toBe(false);
  });

  it('goes quiet about a listing that went quiet between the read and the press', async () => {
    service.setAnonymousWorldLiked.mockRejectedValue(
      new AnonymousLikeRefused(ANONYMOUS_LIKE_CODES.NOT_VISIBLE, 'gone'),
    );
    show();

    fireEvent.click(screen.getByRole('button', { name: /like/i }));

    await waitFor(() => expect(promptedListings().has('listing-1')).toBe(true));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("goes quiet about a guest's own listing, which only the press can discover", async () => {
    service.setAnonymousWorldLiked.mockRejectedValue(
      new AnonymousLikeRefused(ANONYMOUS_LIKE_CODES.ACCOUNT_OWN_LISTING, 'yours'),
    );
    show();

    fireEvent.click(screen.getByRole('button', { name: /like/i }));

    await waitFor(() => expect(promptedListings().has('listing-1')).toBe(true));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('says nothing about a switch-off between the read and the press, and leaves the question open', async () => {
    service.setAnonymousWorldLiked.mockRejectedValue(
      new AnonymousLikeRefused(ANONYMOUS_LIKE_CODES.OFF, 'off'),
    );
    show();

    fireEvent.click(screen.getByRole('button', { name: /like/i }));

    await waitFor(() => expect(screen.queryByTestId('like-prompt')).not.toBeInTheDocument());
    expect(promptedListings().has('listing-1')).toBe(false);
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('asks nothing at all while there is no listing to ask about', () => {
    render(<LikePrompt listingId={null} worldName="Sedge Landing" />);
    expect(screen.queryByTestId('like-prompt')).not.toBeInTheDocument();
  });

  it('draws nothing while hidden, and asks again after', () => {
    const prompt = (hidden: boolean) => <LikePrompt listingId="listing-1" worldName="Sedge Landing" hidden={hidden} />;
    const { rerender } = render(prompt(true));
    expect(screen.queryByTestId('like-prompt')).not.toBeInTheDocument();
    rerender(prompt(false));
    expect(screen.getByTestId('like-prompt')).toBeInTheDocument();
  });

  it('asks again about a listing offered a second time, after it closed with no mark', async () => {
    service.setAnonymousWorldLiked.mockRejectedValue(new TypeError('Failed to fetch'));
    const prompt = (listingId: string | null) => <LikePrompt listingId={listingId} worldName="Sedge Landing" />;
    const { rerender } = render(prompt('listing-1'));
    fireEvent.click(screen.getByRole('button', { name: /like/i }));
    await waitFor(() => expect(screen.queryByTestId('like-prompt')).not.toBeInTheDocument());
    rerender(prompt(null));
    rerender(prompt('listing-1'));
    expect(screen.getByTestId('like-prompt')).toBeInTheDocument();
  });

  it('records a like that lands after the card unmounted', async () => {
    let land = () => {};
    service.setAnonymousWorldLiked.mockReturnValue(new Promise((resolve) => {
      land = () => resolve({ liked: true, likes: 4 });
    }));
    const onClosed = vi.fn();
    const { unmount } = render(<LikePrompt listingId="listing-1" worldName="Sedge Landing" onClosed={onClosed} />);
    fireEvent.click(screen.getByRole('button', { name: /like/i }));
    unmount();
    await act(async () => land());
    expect(promptedListings().has('listing-1')).toBe(true);
    expect(onClosed).toHaveBeenCalled();
  });
});
