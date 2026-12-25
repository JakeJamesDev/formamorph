import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'react-toastify';
import AuthService from '@/services/AuthService';
import { acceptAgeGate } from '@/lib/ageGate';
import { RETRY_REFUSED_MS } from '@/lib/supporterContent/supporterContent';

vi.mock('react-toastify', () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn(), warn: vi.fn() } }));
vi.mock('@/lib/featureFlags', async (original) => ({ ...await original<object>(), COMMUNITY_ENABLED: true }));
vi.mock('@/contexts/SessionContext', () => ({ useSession: () => ({ isAuthenticated: true, currentUser: { username: 'bob' } }) }));
vi.mock('@/lib/useContests', () => ({ useContests: () => ({ contests: [] }) }));
vi.mock('@/lib/eventsCache', async (original) => ({ ...await original<object>(), refreshEvents: async () => {} }));
vi.mock('@/lib/useListingReviewMeta', () => ({ useListingReviewMeta: () => ({ supported: false }) }));
const poll = vi.hoisted(() => ({ run: () => {} }));
vi.mock('@/lib/useActiveEvents', async (original) => ({
  ...await original<object>(),
  useActiveEvents: ({ onPoll }: { onPoll: () => void }) => { poll.run = onPoll; return []; },
}));

const { CommunityCountsProvider } = await import('./CommunityCountsContext');

/** What each route answers, by the end of its URL. */
let answers: { unread: number; me: number };
const calls = (path: string) => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith(path)).length;
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
const pollAgain = async () => { act(() => poll.run()); await settle(); };

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  acceptAgeGate();
  AuthService.token = 'tok';
  localStorage.setItem('authToken', 'tok');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const status = url.endsWith('/messages/unread-count') ? answers.unread : url.endsWith('/auth/me') ? answers.me : 200;
    return new Response(JSON.stringify({ unread: 0, user: { username: 'bob' } }), { status });
  }));
});
afterEach(() => {
  AuthService.logout();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(toast.info).mockClear();
});

describe('an unread check the server refuses', () => {
  it('signs out and says so when the profile read is refused too', async () => {
    answers = { unread: 401, me: 401 };
    render(<CommunityCountsProvider>app</CommunityCountsProvider>);
    await settle();

    expect(AuthService.token).toBeNull();
    expect(toast.info).toHaveBeenCalledTimes(1);
    await pollAgain();
    expect(calls('/messages/unread-count')).toBe(1);
  });

  it('keeps a session the profile read accepts, and waits before asking again', async () => {
    answers = { unread: 401, me: 200 };
    render(<CommunityCountsProvider>app</CommunityCountsProvider>);
    await settle();
    await pollAgain();

    expect(AuthService.token).toBe('tok');
    expect(toast.info).not.toHaveBeenCalled();
    expect(calls('/messages/unread-count')).toBe(1);

    await act(async () => { await vi.advanceTimersByTimeAsync(RETRY_REFUSED_MS); });
    await pollAgain();
    expect(calls('/messages/unread-count')).toBe(2);
  });

  it('asks at once under a new token', async () => {
    answers = { unread: 401, me: 200 };
    render(<CommunityCountsProvider>app</CommunityCountsProvider>);
    await settle();
    answers = { unread: 200, me: 200 };
    AuthService.token = 'new';
    localStorage.setItem('authToken', 'new');
    await pollAgain();

    expect(calls('/messages/unread-count')).toBe(2);
  });

  it('keeps polling and keeps the session on a server fault', async () => {
    answers = { unread: 500, me: 500 };
    render(<CommunityCountsProvider>app</CommunityCountsProvider>);
    await settle();
    await pollAgain();

    expect(calls('/messages/unread-count')).toBe(2);
    expect(calls('/auth/me')).toBe(0);
    expect(AuthService.token).toBe('tok');
  });
});
