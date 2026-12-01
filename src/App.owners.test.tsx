import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderAppShell, type FetchCall } from '@/test/appShell';
import type { StoredWorldRecord } from '@/services/WorldStorageService';
import type { AuthUser } from '@/types';

// WebGL rendering is outside what jsdom runs.
vi.mock('@/views/VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ownersWorld: StoredWorldRecord = {
  id: 'owners-world', name: 'Owners World',
  data: {
    version: __APP_VERSION__,
    worldOverview: { name: 'Owners World', description: '', author: '', systemPrompt: '', tags: [] },
    stats: [], entities: [], statUpdates: [], traits: [],
    locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }],
  },
} as unknown as StoredWorldRecord;

const reader: AuthUser = { username: 'reader' };
const moderator = { username: 'mod', accountType: 'mod' } as AuthUser;

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

/** The account endpoints, with counts the test sets as it goes. */
function accountAnswers(user: AuthUser, counts: { messages: number; feedback?: number; follows?: number; reports?: number }) {
  return (call: FetchCall) => {
    if (call.path === '/auth/me') return json(user);
    if (call.path === '/messages/unread-count') return json({ unread: counts.messages });
    if (call.path === '/feedback/unread-count') return json({ unread: counts.feedback ?? 0 });
    if (call.path === '/users/me/notifications/unread-count') return json({ unread: counts.follows ?? 0 });
    if (call.path === '/reports/open-count') return json({ open: counts.reports ?? 0 });
    return undefined;
  };
}

async function enterGame(shell: Awaited<ReturnType<typeof renderAppShell>>) {
  fireEvent.click(await screen.findByText('Owners World'));
  fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
  await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
}

async function exitGame(shell: Awaited<ReturnType<typeof renderAppShell>>) {
  fireEvent.click(await screen.findByRole('button', { name: 'Exit to Main Menu' }));
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm' }));
  await waitFor(() => expect(shell.surfaces().screen).toBe('mainMenu'));
}

/** The window regaining focus once the events poll's focus floor has passed. */
function refocusLater(minutes: number) {
  const now = Date.now() + minutes * 60_000;
  vi.spyOn(Date, 'now').mockReturnValue(now);
  act(() => { window.dispatchEvent(new Event('focus')); });
}

describe('the App-level session, counts and updates', () => {
  it('drops the account and closes Profile when the session ends elsewhere', async () => {
    const shell = await renderAppShell({ signedIn: reader, answer: accountAnswers(reader, { messages: 0 }) });
    fireEvent.click(await screen.findByRole('button', { name: /^User Profile/ }));
    await screen.findByRole('dialog', { name: 'User Profile' });

    localStorage.removeItem('authToken');
    localStorage.removeItem('currentUser');
    fireEvent(window, new StorageEvent('storage', { key: 'authToken', newValue: null }));

    expect(await screen.findByRole('button', { name: 'Login' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'User Profile' })).toBeNull());
    expect(shell.surfaces().dialog).toBeNull();
  });

  it('shows each badge count, read by one owner', async () => {
    const shell = await renderAppShell({
      signedIn: moderator,
      answer: accountAnswers(moderator, { messages: 2, feedback: 3, follows: 1, reports: 4 }),
    });

    expect(await screen.findByRole('button', { name: 'User Profile (3 unread)' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Feedback (3 unread)' })).toBeInTheDocument();
    const admin = await screen.findByRole('button', { name: /Admin Panel/ });
    await waitFor(() => expect(admin).toHaveTextContent('4'));
    await shell.settle();

    for (const path of ['/feedback/unread-count', '/users/me/notifications/unread-count']) {
      expect(shell.requests(path), path).toHaveLength(1);
    }
    expect(shell.requests('/auth/me')).toHaveLength(1);
    // Read for the stored account, then again for the account the profile check returns.
    expect(shell.requests('/reports/open-count')).toHaveLength(2);
    expect(shell.requests('/events/active')).toHaveLength(1);
    // The session's read plus the first events poll's.
    expect(shell.requests('/messages/unread-count')).toHaveLength(2);
  });

  it('polls events and checks for updates once across a game round trip', async () => {
    const shell = await renderAppShell({ worlds: [ownersWorld], updateBridge: true });
    await screen.findByText('Owners World');
    await waitFor(() => expect(shell.requests('/events/active')).toHaveLength(1));
    const releaseChecks = () => shell.fetchLog.filter((call) => call.path.includes('api.github.com')).length;
    await waitFor(() => expect(releaseChecks()).toBe(1));

    await enterGame(shell);
    await exitGame(shell);
    await shell.settle();

    expect(shell.requests('/events/active')).toHaveLength(1);
    expect(releaseChecks()).toBe(1);
  }, 20000);

  it('keeps polling during a game, refreshing the contests list and holding the unread toast for the menu', async () => {
    const counts = { messages: 0 };
    const shell = await renderAppShell({ worlds: [ownersWorld], signedIn: reader, answer: accountAnswers(reader, counts) });
    await screen.findByText('Owners World');
    await waitFor(() => expect(shell.requests('/events/active')).toHaveLength(1));
    const contestReads = shell.requests('/events?slim=1').length;
    await waitFor(() => expect(shell.requests('/messages/unread-count')).toHaveLength(2));

    await enterGame(shell);
    counts.messages = 2;
    // Past the focus floor, inside the cache's stale window: the poll reads contests anyway.
    refocusLater(2);
    await waitFor(() => expect(shell.requests('/events/active')).toHaveLength(2));
    await waitFor(() => expect(shell.requests('/events?slim=1').length).toBeGreaterThan(contestReads));
    await waitFor(() => expect(shell.requests('/messages/unread-count')).toHaveLength(3));
    await shell.settle();
    expect(screen.queryByText('You have 2 unread messages')).toBeNull();

    vi.restoreAllMocks();
    await exitGame(shell);
    expect(await screen.findByText('You have 2 unread messages')).toBeInTheDocument();
  }, 20000);

  it('carries download progress across a menu remount', async () => {
    const shell = await renderAppShell({ worlds: [ownersWorld], updateBridge: true });
    await screen.findByText('Owners World');
    await waitFor(() => expect(shell.update!.addListener).toHaveBeenCalledWith('downloadProgress', expect.any(Function)));
    const progress = shell.update!.addListener.mock.calls.find(([event]) => event === 'downloadProgress')![1] as (data: { received: number; total: number }) => void;

    await enterGame(shell);
    act(() => progress({ received: 50, total: 100 }));
    await exitGame(shell);

    expect(await screen.findByText(/\(50%\)/)).toBeInTheDocument();
  }, 20000);
});
