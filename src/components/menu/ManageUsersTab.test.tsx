import { render, screen, fireEvent, cleanup, waitFor, act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ManageUsersTab } from './ManageUsersTab';
import MessageService from '@/services/MessageService';
import UserService from '@/services/UserService';
import ReviewService from '@/services/ReviewService';
import { toast } from 'react-toastify';
import type { ActivePause, AddressPause, LinkedAccount, SentMessage } from '@/types';

vi.mock('react-toastify', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

// The composer and sent list have their own coverage; stubbing them keeps this file about the table.
// The stubs record their props, which is how the wiring between them is asserted — an editable message
// only reaches the composer if the history dialog was handed an `onEdit` to call.
const dialogProps = vi.hoisted(() => ({
  history: null as Record<string, unknown> | null,
  composer: null as Record<string, unknown> | null,
  mail: null as Record<string, unknown> | null,
}));
vi.mock('./MailHistoryDialog', () => ({
  MailHistoryDialog: (props: Record<string, unknown>) => { dialogProps.mail = props; return null; },
}));

vi.mock('./MessageComposerDialog', () => ({
  MessageComposerDialog: (props: Record<string, unknown>) => { dialogProps.composer = props; return null; },
}));
vi.mock('./SentMessagesDialog', () => ({
  SentMessagesDialog: (props: Record<string, unknown>) => { dialogProps.history = props; return null; },
}));

// Who is signed in, so a test can drop to an ordinary account and check what disappears. Reset to the
// administrator every test, since most of this table is only there for one.
const viewer = vi.hoisted(() => ({
  current: { id: 'a1', username: 'root-admin', accountType: 'admin' } as Record<string, unknown>,
}));

vi.mock('@/services/AuthService', () => ({
  default: { token: 'test-token', getCurrentUser: () => viewer.current },
}));

// Whether the server has listing review; the trust controls follow it.
const reviewMeta = vi.hoisted(() => ({ supported: false, enabled: false }));
vi.mock('@/lib/useListingReviewMeta', () => ({ useListingReviewMeta: () => reviewMeta }));

vi.mock('@/services/WorldStorageService', () => ({
  default: {},
}));

// The All Messages count is its own fetch; each test that cares stubs the total it wants.
vi.mock('@/services/MessageService', () => ({
  default: { fetchSent: vi.fn(async () => ({ messages: [], total: 0 })) },
}));

/**
 * `GET /api/users` shapes each row with `id` — not `_id`. The status-change handler used to match rows
 * on `user._id` alone, which is always undefined here, so activating or suspending someone left the
 * row's buttons showing the old state until a search refetched the table.
 */
const userRow = (over: Record<string, unknown> = {}) => ({
  id: 'u1',
  username: 'someone',
  email: null,
  status: 'suspended',
  accountType: 'normal',
  ...over,
});

/** Every `/api/users` URL the component asked for, so a test can assert what it sent. */
let userQueries: string[] = [];

/** The JSON body of every status PUT, and the `user` the server answers each with (none by default). */
let putBodies: Record<string, unknown>[] = [];
let putUser: Record<string, unknown> | undefined;
/** Holds the next PUT's answer until called, so a test can look at the screen while the request runs. */
let releasePut: (() => void) | null = null;
let holdPut = false;
/** Makes the next PUTs answer with a 400 and the server's own words. */
let putError: string | null = null;

/** Answers the notice prompt that follows a suspension, so the table behind it can be read. */
const declineNotice = async () => {
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
};

const stubFetch = (rows: Record<string, unknown>[]) =>
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      putBodies.push(JSON.parse(String(init.body)));
      if (holdPut) await new Promise<void>((resolve) => { releasePut = resolve; });
      if (putError) {
        return { ok: false, status: 400, json: async () => ({ success: false, error: putError }) } as unknown as Response;
      }
      return { ok: true, json: async () => ({ success: true, user: putUser }) } as unknown as Response;
    }
    if (url.includes('/users')) userQueries.push(url);
    return {
      ok: true,
      json: async () => ({ success: true, data: rows, total: rows.length }),
    } as unknown as Response;
  }));

/** The text of every body cell under one column, so two columns sharing labels stay apart. */
const columnText = (header: string) => {
  const headers = [...document.querySelectorAll('thead th')];
  const index = headers.findIndex((th) => th.textContent?.trim() === header);
  return [...document.querySelectorAll('tbody tr')].map((row) => row.children[index]?.textContent?.trim());
};

/** The query string of the most recent user fetch. */
const lastQuery = () => new URLSearchParams(userQueries[userQueries.length - 1].split('?')[1]);

beforeEach(() => {
  viewer.current = { id: 'a1', username: 'root-admin', accountType: 'admin' };
  reviewMeta.supported = false;
  dialogProps.history = null;
  dialogProps.composer = null;
  userQueries = [];
  putBodies = [];
  putUser = undefined;
  releasePut = null;
  holdPut = false;
  putError = null;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('status changes update the row in place', () => {
  it('swaps Activate for Suspend without a refetch', async () => {
    stubFetch([userRow({ status: 'suspended' })]);

    render(<ManageUsersTab active />);
    fireEvent.click(await screen.findByRole('button', { name: 'Activate' }));

    // The row must reflect the new status straight away — the bug left Activate on screen.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Activate' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Suspend' })).toBeTruthy();
  });

  /** Opens the length dialog from a row and confirms it as it stands. */
  const suspendWithDefaults = async (rowIndex = 0) => {
    fireEvent.click(screen.getAllByRole('button', { name: 'Suspend' })[rowIndex]);
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Suspend' }));
  };

  it('keeps Suspend on a row after it is suspended, and adds Activate', async () => {
    stubFetch([userRow({ status: 'normal' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('someone');
    await suspendWithDefaults();
    await declineNotice();

    await waitFor(() => expect(screen.getByRole('button', { name: 'Activate' })).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Suspend' })).toBeTruthy();
  });

  it('changes only the row acted on', async () => {
    stubFetch([
      userRow({ id: 'u1', username: 'alice', status: 'normal' }),
      userRow({ id: 'u2', username: 'bob', status: 'normal' }),
    ]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    // Suspend alice; bob must be untouched.
    await suspendWithDefaults(0);
    await declineNotice();

    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Activate' })).toHaveLength(1));
    expect(columnText('Status')).toEqual(['suspended', 'normal']);
  });

  it('offers a suspension notice for the row that was suspended', async () => {
    stubFetch([userRow({ username: 'alice', status: 'normal' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');
    await suspendWithDefaults();

    expect(await screen.findByText(/alice is suspended/)).toBeTruthy();
  });

  it('does not offer a notice when activating', async () => {
    stubFetch([userRow({ status: 'suspended' })]);

    render(<ManageUsersTab active />);
    fireEvent.click(await screen.findByRole('button', { name: 'Activate' }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Suspend' })).toBeTruthy());
    expect(screen.queryByText(/is suspended\. You can send/)).toBeNull();
  });
});

describe('timed suspensions', () => {
  const END = '2026-11-03T12:00:00.000Z';
  const endLabel = () => new Date(END).toLocaleDateString(undefined, { dateStyle: 'medium' });

  const openDialog = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Suspend' }));
    return within(await screen.findByRole('dialog'));
  };

  it('keeps the dialog open and the row unchanged when the server refuses', async () => {
    stubFetch([userRow({ status: 'normal' })]);
    putError = 'Days must be between 1 and 90';

    render(<ManageUsersTab active />);
    const dialog = await openDialog();
    fireEvent.click(dialog.getByRole('button', { name: 'Suspend' }));

    await waitFor(() => expect(putBodies).toHaveLength(1));
    // Open for another try, with the buttons live again.
    await waitFor(() => expect((dialog.getByRole('button', { name: 'Suspend' }) as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('opens on 7 days and sends days: 7 on confirm', async () => {
    stubFetch([userRow({ status: 'normal' })]);

    render(<ManageUsersTab active />);
    const dialog = await openDialog();

    expect(dialog.getByRole('combobox', { name: 'Length' }).textContent).toContain('7 days');
    fireEvent.click(dialog.getByRole('button', { name: 'Suspend' }));

    await waitFor(() => expect(putBodies).toEqual([{ status: 'suspended', days: 7 }]));
  });

  it('sends the chosen number of days', async () => {
    stubFetch([userRow({ status: 'normal' })]);

    render(<ManageUsersTab active />);
    const dialog = await openDialog();
    await userEvent.click(dialog.getByRole('combobox', { name: 'Length' }));
    await userEvent.click(await screen.findByRole('option', { name: '30 days' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Suspend' }));

    await waitFor(() => expect(putBodies).toEqual([{ status: 'suspended', days: 30 }]));
  });

  it('sends days: null for Until Lifted', async () => {
    stubFetch([userRow({ status: 'normal' })]);

    render(<ManageUsersTab active />);
    const dialog = await openDialog();
    await userEvent.click(dialog.getByRole('combobox', { name: 'Length' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Until Lifted' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Suspend' }));

    await waitFor(() => expect(putBodies).toEqual([{ status: 'suspended', days: null }]));
  });

  it('sends nothing when the dialog is canceled', async () => {
    stubFetch([userRow({ status: 'normal' })]);

    render(<ManageUsersTab active />);
    const dialog = await openDialog();
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(putBodies).toEqual([]);
    expect(screen.getByRole('button', { name: 'Suspend' })).toBeTruthy();
  });

  it('disables the buttons while the request runs, so a second click sends nothing', async () => {
    stubFetch([userRow({ status: 'normal' })]);
    holdPut = true;

    render(<ManageUsersTab active />);
    const dialog = await openDialog();
    fireEvent.click(dialog.getByRole('button', { name: 'Suspend' }));

    const busy = await dialog.findByRole('button', { name: 'Suspending…' });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(busy);
    expect(putBodies).toHaveLength(1);

    await act(async () => { releasePut?.(); });
  });

  it('shows the end the server stored next to the status', async () => {
    stubFetch([userRow({ status: 'normal' })]);
    putUser = { id: 'u1', status: 'suspended', suspendedUntil: END };

    render(<ManageUsersTab active />);
    const dialog = await openDialog();
    fireEvent.click(dialog.getByRole('button', { name: 'Suspend' }));
    await declineNotice();

    expect(await screen.findByText(`until ${endLabel()}`)).toBeTruthy();
    expect(columnText('Status')[0]).toMatch(/^suspended/);
  });

  it('shows no date for a suspension with no end', async () => {
    stubFetch([userRow({ status: 'normal' })]);
    putUser = { id: 'u1', status: 'suspended', suspendedUntil: null };

    render(<ManageUsersTab active />);
    const dialog = await openDialog();
    fireEvent.click(dialog.getByRole('button', { name: 'Suspend' }));
    await declineNotice();

    await waitFor(() => expect(columnText('Status')).toEqual(['suspended']));
    expect(screen.queryByText(/^until /)).toBeNull();
  });

  it('reads the end from the list on load', async () => {
    stubFetch([userRow({ status: 'suspended', suspendedUntil: END })]);

    render(<ManageUsersTab active />);

    expect(await screen.findByText(`until ${endLabel()}`)).toBeTruthy();
  });

  it('offers Suspend on a suspended row, and says the new length replaces the end', async () => {
    stubFetch([userRow({ status: 'suspended', suspendedUntil: END })]);

    render(<ManageUsersTab active />);
    const dialog = await openDialog();

    expect(dialog.getByText(/replaces the current end/)).toBeTruthy();
  });

  it('does not mention a current end on an account that is not suspended', async () => {
    stubFetch([userRow({ status: 'normal' })]);

    render(<ManageUsersTab active />);
    const dialog = await openDialog();

    expect(dialog.queryByText(/replaces the current end/)).toBeNull();
  });

  it('clears the date from the row on Activate', async () => {
    stubFetch([userRow({ status: 'suspended', suspendedUntil: END })]);
    putUser = { id: 'u1', status: 'normal', suspendedUntil: null };

    render(<ManageUsersTab active />);
    fireEvent.click(await screen.findByRole('button', { name: 'Activate' }));

    await waitFor(() => expect(columnText('Status')).toEqual(['normal']));
    expect(putBodies).toEqual([{ status: 'normal' }]);
  });

  describe('the notice prefill', () => {
    const suspendAndAccept = async () => {
      const dialog = await openDialog();
      fireEvent.click(dialog.getByRole('button', { name: 'Suspend' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Write Message' }));
      await waitFor(() => expect(dialogProps.composer).not.toBeNull());
    };

    it('names the end date when there is one', async () => {
      stubFetch([userRow({ status: 'normal' })]);
      putUser = { id: 'u1', status: 'suspended', suspendedUntil: END };

      render(<ManageUsersTab active />);
      await suspendAndAccept();

      expect(dialogProps.composer?.initialBody).toBe(
        `Your account has been suspended until **${endLabel()}**.\n\n**Reason:** `);
    });

    it('leaves the date out for a suspension with no end', async () => {
      stubFetch([userRow({ status: 'normal' })]);
      putUser = { id: 'u1', status: 'suspended', suspendedUntil: null };

      render(<ManageUsersTab active />);
      await suspendAndAccept();

      expect(dialogProps.composer?.initialBody).toBe('Your account has been suspended.\n\n**Reason:** ');
    });
  });
});

describe('the terms column', () => {
  it('reports each of the three answers from the server field', async () => {
    stubFetch([
      userRow({ id: 'u1', username: 'alice', termsResponse: 'accepted' }),
      userRow({ id: 'u2', username: 'bob', termsResponse: 'declined' }),
      userRow({ id: 'u3', username: 'carol', termsResponse: 'unanswered' }),
    ]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    expect(columnText('Terms')).toEqual(['Accepted', 'Declined', 'Not Seen']);
  });

  it('offers the reset only to someone who has answered', async () => {
    stubFetch([
      userRow({ id: 'u1', username: 'alice', termsResponse: 'accepted' }),
      userRow({ id: 'u2', username: 'bob', termsResponse: 'declined' }),
      userRow({ id: 'u3', username: 'carol', termsResponse: 'unanswered' }),
    ]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    // A refusal is an answer too — resetting it is what takes them back to being asked afresh.
    expect(screen.getByRole('button', { name: 'Reset terms for alice' }).hasAttribute('disabled')).toBe(false);
    expect(screen.getByRole('button', { name: 'Reset terms for bob' }).hasAttribute('disabled')).toBe(false);
    expect(screen.getByRole('button', { name: 'Reset terms for carol' }).hasAttribute('disabled')).toBe(true);
  });

  it('reads a row with no answer field as not seen', async () => {
    // An older server, or any value this build doesn't know, must not render a blank cell.
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);

    await screen.findByText('alice');
    expect(columnText('Terms')).toEqual(['Not Seen']);
    expect(screen.getByRole('button', { name: 'Reset terms for alice' }).hasAttribute('disabled')).toBe(true);
  });

  it('disables the reset once it has been used, without a refetch', async () => {
    stubFetch([userRow({ username: 'alice', termsResponse: 'accepted' })]);

    render(<ManageUsersTab active />);
    fireEvent.click(await screen.findByRole('button', { name: 'Reset terms for alice' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reset Terms' }));

    // Nothing left to reset, so the button must stop offering it.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Reset terms for alice' }).hasAttribute('disabled')).toBe(true));
    expect(columnText('Terms')).toEqual(['Not Seen']);
  });
});

describe('the message split button', () => {
  it('sends straight from the left half', async () => {
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    // No flyout in the way: the common action is one click.
    fireEvent.click(screen.getByRole('button', { name: 'Message alice' }));

    expect(screen.queryByRole('button', { name: 'History' })).toBeNull();
  });

  it('keeps history behind the caret', async () => {
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');
    expect(screen.queryByRole('button', { name: /History/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'More message options for alice' }));

    expect(await screen.findByRole('button', { name: /^History/ })).toBeTruthy();
  });

  it('says how many messages the history holds', async () => {
    stubFetch([userRow({ username: 'alice', messageCount: 3 })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');
    fireEvent.click(screen.getByRole('button', { name: 'More message options for alice' }));

    expect(await screen.findByRole('button', { name: 'History (3)' })).toBeTruthy();
  });

  it('reads a row with no count as none', async () => {
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');
    fireEvent.click(screen.getByRole('button', { name: 'More message options for alice' }));

    expect(await screen.findByRole('button', { name: 'History (0)' })).toBeTruthy();
  });

  it('opens Mail History for the row, and an admin may clear its bounce', async () => {
    stubFetch([userRow({ id: 'u7', username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');
    fireEvent.click(screen.getByRole('button', { name: 'More message options for alice' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Mail History for alice' }));

    expect(dialogProps.mail).toMatchObject({ open: true, userId: 'u7', username: 'alice', mayClear: true });
  });

  it('offers a moderator Mail History, without the clear on an admin', async () => {
    viewer.current = { id: 'm1', username: 'a-mod', accountType: 'mod' };
    stubFetch([userRow({ id: 'u8', username: 'boss', accountType: 'admin' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('boss');
    fireEvent.click(screen.getByRole('button', { name: 'More message options for boss' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Mail History for boss' }));

    expect(dialogProps.mail).toMatchObject({ userId: 'u8', mayClear: false });
  });
});

describe('trusting an author', () => {
  const trustedAt = '2026-10-20T12:00:00.000Z';

  /** Opens the caret menu on a row. */
  const openMenu = async (name: string) => {
    await screen.findByText(name);
    fireEvent.click(screen.getByRole('button', { name: `More message options for ${name}` }));
  };

  beforeEach(() => { reviewMeta.supported = true; });

  it('offers the toggle to an administrator on an ordinary account', async () => {
    stubFetch([userRow({ username: 'alice', accountType: 'normal' })]);

    render(<ManageUsersTab active />);
    await openMenu('alice');

    expect(await screen.findByRole('button', { name: 'Trust alice' })).toBeTruthy();
  });

  it('never shows a moderator the toggle or the marker', async () => {
    viewer.current = { id: 'm1', username: 'a-mod', accountType: 'mod' };
    stubFetch([userRow({ username: 'alice', trustedAt })]);

    render(<ManageUsersTab active />);
    await openMenu('alice');
    await screen.findByRole('button', { name: /^History/ });

    expect(screen.queryByRole('button', { name: /[Tt]rust/ })).toBeNull();
    expect(screen.queryByText('Trusted')).toBeNull();
  });

  it('hides the toggle against a server without listing review', async () => {
    reviewMeta.supported = false;
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await openMenu('alice');
    await screen.findByRole('button', { name: /^History/ });

    expect(screen.queryByRole('button', { name: /[Tt]rust/ })).toBeNull();
  });

  it('marks a trusted account and offers to remove the trust', async () => {
    stubFetch([userRow({ username: 'alice', trustedAt })]);

    render(<ManageUsersTab active />);
    await openMenu('alice');

    expect(screen.getByText('Trusted')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Remove trust from alice' })).toBeTruthy();
  });

  it('leaves no toggle on staff, who skip review anyway, but still marks a trusted one', async () => {
    stubFetch([userRow({ username: 'carol', accountType: 'mod', trustedAt })]);

    render(<ManageUsersTab active />);
    await openMenu('carol');
    await screen.findByRole('button', { name: /^History/ });

    expect(screen.queryByRole('button', { name: /[Tt]rust (alice|carol)|Remove trust/ })).toBeNull();
    expect(screen.getByText('Trusted')).toBeTruthy();
  });

  it('grants through the trust route and shows the marker the server’s answer implies', async () => {
    stubFetch([userRow({ username: 'alice' })]);
    const setTrusted = vi.spyOn(ReviewService, 'setTrusted')
      .mockResolvedValue({ id: 'u1', username: 'alice', trustedAt });

    render(<ManageUsersTab active />);
    await openMenu('alice');
    fireEvent.click(await screen.findByRole('button', { name: 'Trust alice' }));

    expect(await screen.findByText('Trusted')).toBeTruthy();
    expect(setTrusted).toHaveBeenCalledWith('u1', true);
  });

  it('revokes through the trust route and drops the marker', async () => {
    stubFetch([userRow({ username: 'alice', trustedAt })]);
    const setTrusted = vi.spyOn(ReviewService, 'setTrusted')
      .mockResolvedValue({ id: 'u1', username: 'alice', trustedAt: null });

    render(<ManageUsersTab active />);
    await openMenu('alice');
    fireEvent.click(await screen.findByRole('button', { name: 'Remove trust from alice' }));

    await waitFor(() => expect(screen.queryByText('Trusted')).toBeNull());
    expect(setTrusted).toHaveBeenCalledWith('u1', false);
  });

  it('leaves the row as it was and says why when the server refuses', async () => {
    stubFetch([userRow({ username: 'alice' })]);
    vi.spyOn(ReviewService, 'setTrusted').mockRejectedValue(new Error('Admins only'));

    render(<ManageUsersTab active />);
    await openMenu('alice');
    fireEvent.click(await screen.findByRole('button', { name: 'Trust alice' }));

    await waitFor(() => expect(vi.mocked(toast.error)).toHaveBeenCalled());
    expect(screen.queryByText('Trusted')).toBeNull();
  });
});

describe('the All Messages button', () => {
  it('counts every direct message, not just this page worth', async () => {
    // The per-row counts only cover the ten rows on screen; this number is the whole history.
    stubFetch([userRow({ username: 'alice', messageCount: 2 })]);
    vi.mocked(MessageService.fetchSent).mockResolvedValue({ messages: [], total: 41 });

    render(<ManageUsersTab active />);

    expect(await screen.findByRole('button', { name: 'All Messages (41)' })).toBeTruthy();
    expect(vi.mocked(MessageService.fetchSent).mock.calls[0][0]).toMatchObject({ audience: 'direct' });
  });

  it('stays usable when the count cannot be read', async () => {
    stubFetch([userRow({ username: 'alice' })]);
    vi.mocked(MessageService.fetchSent).mockRejectedValue(new Error('offline'));

    render(<ManageUsersTab active />);

    expect(await screen.findByRole('button', { name: 'All Messages (0)' })).toBeTruthy();
  });
});

describe('reloading the table', () => {
  /** Stub `/api/users` with a fetch this test resolves by hand, so the loading state can be inspected. */
  const stubDeferredUsers = (rows: Record<string, unknown>[]) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    let served = 0;

    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/users')) {
        userQueries.push(url);
        // The first fetch answers at once; the second waits, so the reload can be caught mid-flight.
        if (served++ > 0) await gate;
      }
      return {
        ok: true,
        json: async () => ({ success: true, data: rows, total: rows.length }),
      } as unknown as Response;
    }));

    return { release };
  };

  const rows = () => document.querySelectorAll('tbody tr');
  const body = () => document.querySelector('tbody')!;

  it('keeps the rows on screen while they reload', async () => {
    // Swapping in a skeleton collapsed the table to five short rows and sprang it back.
    const { release } = stubDeferredUsers([
      userRow({ id: 'u1', username: 'alice' }),
      userRow({ id: 'u2', username: 'bob' }),
    ]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    fireEvent.click(screen.getByRole('button', { name: /Account/ }));

    await waitFor(() => expect(body().getAttribute('aria-busy')).toBe('true'));
    expect(rows()).toHaveLength(2);
    expect(screen.getByText('alice')).toBeTruthy();

    release();
    await waitFor(() => expect(body().getAttribute('aria-busy')).toBe('false'));
  });

  it('dims the rows and stops them being clicked while reloading', async () => {
    const { release } = stubDeferredUsers([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');
    fireEvent.click(screen.getByRole('button', { name: /Account/ }));

    await waitFor(() => expect(body().className).toContain('opacity-50'));
    // Acting on a row that is about to be replaced would act on the wrong person.
    expect(body().className).toContain('pointer-events-none');

    release();
    await waitFor(() => expect(body().className).not.toContain('opacity-50'));
  });

  it('keeps the pager mounted while the rows reload', async () => {
    // Unmounting it took the whole row out of the layout and put it back — a flash of its own.
    const { release } = stubDeferredUsers(
      Array.from({ length: 25 }, (_, i) => userRow({ id: `u${i}`, username: `user${i}` }))
    );

    render(<ManageUsersTab active />);
    await screen.findByText('user0');
    const pager = screen.getByText(/Page 1 of/);

    fireEvent.click(screen.getByRole('button', { name: /Account/ }));

    await waitFor(() => expect(body().getAttribute('aria-busy')).toBe('true'));
    // The same node, not a replacement mounted after the fact.
    expect(screen.getByText(/Page 1 of/)).toBe(pager);
    expect(screen.getByRole('button', { name: 'Next' })).toBeTruthy();

    release();
    await waitFor(() => expect(body().getAttribute('aria-busy')).toBe('false'));
  });

  it('dims the pager with the rows', async () => {
    const { release } = stubDeferredUsers(
      Array.from({ length: 25 }, (_, i) => userRow({ id: `u${i}`, username: `user${i}` }))
    );

    render(<ManageUsersTab active />);
    await screen.findByText('user0');
    fireEvent.click(screen.getByRole('button', { name: /Account/ }));

    const pager = () => screen.getByText(/Page 1 of/).parentElement!;
    await waitFor(() => expect(pager().className).toContain('opacity-50'));
    expect(pager().className).toContain('pointer-events-none');

    release();
    await waitFor(() => expect(pager().className).not.toContain('opacity-50'));
  });

  it('still shows the skeleton on the very first load', async () => {
    // Nothing is on screen to dim, so the skeleton is all there is to show.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    vi.stubGlobal('fetch', vi.fn(async () => {
      await gate;
      return { ok: true, json: async () => ({ success: true, data: [], total: 0 }) } as unknown as Response;
    }));

    render(<ManageUsersTab active />);

    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    expect(body().className).not.toContain('opacity-50');

    release();
    await waitFor(() => expect(screen.getByText('No users found.')).toBeTruthy());
  });
});

describe('the search box', () => {
  it('shows the unfiltered table when the X clears a submitted search, with no second submit', async () => {
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');
    const box = screen.getByRole('searchbox');
    fireEvent.change(box, { target: { value: 'ali' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() => expect(lastQuery().get('search')).toBe('ali'));

    fireEvent.click(screen.getByRole('button', { name: 'Clear Search' }));

    await waitFor(() => expect(lastQuery().get('search')).toBe(''));
    expect(box).toHaveValue('');
  });
});

describe('sorting', () => {
  it('asks the server rather than reordering the page in hand', async () => {
    // The table is paged: sorting the ten rows on screen would sort ten rows out of however many.
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    fireEvent.click(screen.getByRole('button', { name: /Account/ }));

    await waitFor(() => expect(lastQuery().get('sort')).toBe('username'));
    expect(lastQuery().get('order')).toBe('asc');
  });

  it('flips direction when the same column is clicked again', async () => {
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    fireEvent.click(screen.getByRole('button', { name: /Account/ }));
    await waitFor(() => expect(lastQuery().get('order')).toBe('asc'));
    fireEvent.click(screen.getByRole('button', { name: /Account/ }));

    await waitFor(() => expect(lastQuery().get('order')).toBe('desc'));
  });

  it('starts a new column ascending rather than inheriting the last direction', async () => {
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    fireEvent.click(screen.getByRole('button', { name: /Account/ }));
    fireEvent.click(screen.getByRole('button', { name: /Account/ }));
    await waitFor(() => expect(lastQuery().get('order')).toBe('desc'));

    fireEvent.click(screen.getByRole('button', { name: /Status/ }));

    await waitFor(() => expect(lastQuery().get('sort')).toBe('status'));
    expect(lastQuery().get('order')).toBe('asc');
  });

  it('returns to the first page when the order changes', async () => {
    // Page three of a name sort holds different people than page three of a status sort.
    // Enough rows that the page count exceeds one, so Next is live.
    stubFetch(Array.from({ length: 25 }, (_, i) => userRow({ id: `u${i}`, username: `user${i}` })));

    render(<ManageUsersTab active />);
    await screen.findByText('user0');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(lastQuery().get('page')).toBe('2'));

    fireEvent.click(screen.getByRole('button', { name: /Account/ }));

    await waitFor(() => expect(lastQuery().get('page')).toBe('1'));
  });

  it('sends no sort at all until a column is picked', async () => {
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    // The server's own default is newest-first; naming a column here would override it silently.
    expect(lastQuery().has('sort')).toBe(false);
  });

  it('marks the sorted column for a screen reader', async () => {
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');
    fireEvent.click(screen.getByRole('button', { name: /Account/ }));

    await waitFor(() =>
      expect(screen.getByRole('columnheader', { name: /Account/ }).getAttribute('aria-sort')).toBe('ascending'));
    expect(screen.getByRole('columnheader', { name: /Status/ }).getAttribute('aria-sort')).toBe('none');
  });

  it('offers no sort on the actions column', async () => {
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    const actions = screen.getByRole('columnheader', { name: 'Actions' });
    expect(actions.querySelector('button')).toBeNull();
  });

  it('sorts by the privacy answer on the server', async () => {
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');
    fireEvent.click(screen.getByRole('button', { name: /Privacy/ }));

    await waitFor(() => expect(lastQuery().get('sort')).toBe('privacy'));
  });
});

describe('the email line', () => {
  it('shows an administrator the address under the name', async () => {
    stubFetch([userRow({ username: 'alice', email: 'alice@example.com' })]);

    render(<ManageUsersTab active />);

    expect(await screen.findByText('alice@example.com')).toBeTruthy();
  });

  it('says so when an account has no address', async () => {
    stubFetch([userRow({ username: 'alice', email: null })]);

    render(<ManageUsersTab active />);

    expect(await screen.findByText('No email')).toBeTruthy();
  });

  it('shows nothing to staff who are not administrators', async () => {
    // The server leaves the field out for them; the line must not claim the account has no address.
    viewer.current = { id: 'm1', username: 'a-mod', accountType: 'mod' };
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    expect(screen.queryByText('No email')).toBeNull();
  });
});

describe('the privacy column', () => {
  it('reports each of the three answers from the server field', async () => {
    stubFetch([
      userRow({ id: 'u1', username: 'alice', privacyResponse: 'accepted' }),
      userRow({ id: 'u2', username: 'bob', privacyResponse: 'declined' }),
    ]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    expect(columnText('Privacy')).toEqual(['Accepted', 'Declined']);
  });

  it('reads a row with no privacy field as not seen', async () => {
    stubFetch([userRow({ username: 'alice', termsResponse: 'accepted' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    expect(columnText('Privacy')).toEqual(['Not Seen']);
  });
});

describe('the language column', () => {
  it('names the language in English with its tag, and shows a dash for none', async () => {
    stubFetch([
      userRow({ id: 'u1', username: 'alice', language: 'ru' }),
      userRow({ id: 'u2', username: 'bob', language: null }),
      userRow({ id: 'u3', username: 'carol' }),
    ]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    expect(columnText('Language')).toEqual(['Russian (ru)', '—', '—']);
  });

  it('is not sortable', async () => {
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    expect(screen.getByRole('columnheader', { name: 'Language' }).querySelector('button')).toBeNull();
  });
});

describe('selection', () => {
  it('enables the bulk action only once someone is picked', async () => {
    stubFetch([userRow({ username: 'alice' })]);

    render(<ManageUsersTab active />);
    const bulk = await screen.findByRole('button', { name: /Message Selected/ });
    expect(bulk.hasAttribute('disabled')).toBe(true);

    fireEvent.click(screen.getByLabelText('Select alice'));

    await waitFor(() => expect(screen.getByRole('button', { name: /Message Selected \(1\)/ })).toBeTruthy());
  });
});

describe('editing a sent message', () => {
  const openHistory = async () => {
    render(<ManageUsersTab active />);
    await screen.findByText('alice');
    return dialogProps.history as { onEdit?: (m: SentMessage) => void };
  };

  const sent = (over: Partial<SentMessage> = {}): SentMessage => ({
    id: 'msg1',
    subject: 'A notice',
    body: 'The body.',
    severity: 'info',
    senderAs: 'team',
    senderName: null,
    broadcast: false,
    scope: 'existing',
    createdAt: '2026-07-30 12:00:00',
    editedAt: null,
    recalledAt: null,
    recipient: { id: 'u1', username: 'alice', readAt: null, dismissedAt: null },
    readCount: null,
    eligibleCount: null,
    ...over,
  });

  it('hands the history list a way to open the editor', async () => {
    // Without this the Edit button never renders, and a direct message can only be recalled and resent.
    stubFetch([userRow({ username: 'alice' })]);

    expect(typeof (await openHistory()).onEdit).toBe('function');
  });

  it('opens the composer on the message, addressed to whoever got it', async () => {
    stubFetch([userRow({ username: 'alice' })]);
    const history = await openHistory();

    const message = sent();
    act(() => history.onEdit!(message));

    expect(dialogProps.composer).toMatchObject({
      editing: message,
      target: { broadcast: false, recipients: [{ id: 'u1', username: 'alice' }] },
    });
  });
});

describe('the role column', () => {
  it('names the role once, in the Type column', async () => {
    // The name cell carries no badge: the Type column already says it.
    stubFetch([userRow({ accountType: 'mod' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('someone');

    expect(screen.getAllByText('Mod')).toHaveLength(1);
  });

  it('offers an administrator the roles they may set', async () => {
    stubFetch([userRow()]);

    render(<ManageUsersTab active />);

    expect(await screen.findByLabelText('Role for someone')).toBeTruthy();
  });

  it('offers nothing on an administrator’s row', async () => {
    // One is made by hand on the server and nowhere else, so there is nothing to offer.
    stubFetch([userRow({ accountType: 'admin' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('someone');

    expect(screen.queryByLabelText('Role for someone')).toBeNull();
  });

  it('offers nothing to a moderator, who changes nobody', async () => {
    const AuthService = (await import('@/services/AuthService')).default;
    vi.spyOn(AuthService, 'getCurrentUser').mockReturnValue({ id: 'm1', username: 'a-mod', accountType: 'mod' });
    stubFetch([userRow()]);

    render(<ManageUsersTab active />);
    await screen.findByText('someone');

    expect(screen.queryByLabelText('Role for someone')).toBeNull();
  });

  it('hides the moderation controls on a row this viewer may not touch', async () => {
    // Staff moderate the room, not each other. The server refuses either way; offering a button that
    // always fails is worse than not offering it.
    const AuthService = (await import('@/services/AuthService')).default;
    vi.spyOn(AuthService, 'getCurrentUser').mockReturnValue({ id: 'm1', username: 'a-mod', accountType: 'mod' });
    stubFetch([userRow({ accountType: 'dev', status: 'normal' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('someone');

    expect(screen.queryByRole('button', { name: 'Suspend' })).toBeNull();
  });

  it('still offers them on an ordinary row', async () => {
    // The case that isolates the check above: without it, the control is absent for the wrong reason.
    const AuthService = (await import('@/services/AuthService')).default;
    vi.spyOn(AuthService, 'getCurrentUser').mockReturnValue({ id: 'm1', username: 'a-mod', accountType: 'mod' });
    stubFetch([userRow({ status: 'normal' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('someone');

    expect(screen.getByRole('button', { name: 'Suspend' })).toBeTruthy();
  });
});

/**
 * Linked accounts — which other accounts have acted from one of this one's network addresses.
 *
 * The behavior that matters is when the question is asked, not only what comes back: the server writes
 * an audit row for every read, so the table must ask for one row at a time and only when a staff member
 * opens it. A count fetched for the whole page would file a look at ten people nobody looked at.
 */
describe('linked accounts', () => {
  const linkedAccount = (over: Partial<LinkedAccount> = {}): LinkedAccount => ({
    id: 'u2',
    username: 'other_one',
    status: 'normal',
    createdAt: '2026-09-01T10:00:00.000Z',
    events: [{ event: 'like', at: '2026-09-03T10:00:00.000Z', browserFamily: 'Chrome/Windows' }],
    eventsTotal: 1,
    subjectEvents: [{ event: 'login', at: '2026-09-03T09:00:00.000Z', browserFamily: 'Chrome/Windows' }],
    subjectEventsTotal: 1,
    ...over,
  });

  /** Render one row and open its linked accounts, with the server's answer stubbed. */
  const openLinked = async (accounts: LinkedAccount[]) => {
    stubFetch([userRow({ id: 'u1', username: 'alice', status: 'normal' })]);
    const fetchLinked = vi.spyOn(UserService, 'fetchLinkedAccounts').mockResolvedValue(accounts);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');
    fireEvent.click(screen.getByRole('button', { name: 'Linked accounts for alice' }));

    return fetchLinked;
  };

  it('asks the server only once the row is opened', async () => {
    stubFetch([userRow({ id: 'u1', username: 'alice', status: 'normal' })]);
    const fetchLinked = vi.spyOn(UserService, 'fetchLinkedAccounts').mockResolvedValue([linkedAccount()]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    // The table draws ten rows; asking for all ten would put ten looks nobody took into the log.
    expect(fetchLinked).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Linked accounts for alice' }));

    await waitFor(() => expect(fetchLinked).toHaveBeenCalledWith('u1'));
  });

  it('lists each match with what both sides did', async () => {
    await openLinked([linkedAccount()]);

    expect(await screen.findByRole('button', { name: 'Find other_one in the table' })).toBeTruthy();
    expect(screen.getByText('like')).toBeTruthy();
    expect(screen.getByText('login')).toBeTruthy();
    expect(screen.getByText('They did')).toBeTruthy();
    expect(screen.getByText('This account did')).toBeTruthy();
  });

  it('says how many moments a capped side is holding back', async () => {
    await openLinked([linkedAccount({ eventsTotal: 24 })]);

    expect(await screen.findByText('and 23 more')).toBeTruthy();
  });

  it('shows the count on the row once it has been asked for', async () => {
    await openLinked([linkedAccount(), linkedAccount({ id: 'u3', username: 'third_one' })]);

    expect((await screen.findByRole('button', { name: 'Linked accounts for alice' })).textContent)
      .toContain('Linked (2)');
  });

  it('shows a zero and nothing to expand when nobody is linked', async () => {
    // Asserted on `aria-expanded` rather than on the absence of the panel's text: an empty list renders
    // nothing visible either way, so only the control itself can say there is nothing behind it.
    await openLinked([]);

    const control = screen.getByRole('button', { name: 'Linked accounts for alice' });
    await waitFor(() => expect(control.textContent).toContain('Linked (0)'));
    expect(control.getAttribute('aria-expanded')).toBe('false');
  });

  it('asks again on every open, because every look belongs in the log', async () => {
    const fetchLinked = await openLinked([linkedAccount()]);
    await screen.findByRole('button', { name: 'Find other_one in the table' });

    fireEvent.click(screen.getByRole('button', { name: 'Linked accounts for alice' }));
    await waitFor(() => expect(screen.queryByText('They did')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Linked accounts for alice' }));

    await waitFor(() => expect(fetchLinked).toHaveBeenCalledTimes(2));
  });

  it('finds a linked account in the table when its name is clicked', async () => {
    // The panel reports; the row is what a staff member acts from, so the name goes to the row.
    await openLinked([linkedAccount()]);

    fireEvent.click(await screen.findByRole('button', { name: 'Find other_one in the table' }));

    await waitFor(() => expect(lastQuery().get('search')).toBe('other_one'));
  });

  it('is not offered to an account that is not staff', async () => {
    viewer.current = { id: 'n1', username: 'ordinary', accountType: 'normal' };
    stubFetch([userRow({ id: 'u1', username: 'alice', status: 'normal' })]);

    render(<ManageUsersTab active />);
    await screen.findByText('alice');

    expect(screen.queryByRole('button', { name: 'Linked accounts for alice' })).toBeNull();
  });
});

/**
 * Address pauses — staff stop new accounts, feedback and reports from the networks one account used.
 *
 * The row carries its pause from the user list, so nothing is fetched per row and no stale read can
 * overwrite what the last action set.
 */
describe('address pauses', () => {
  const PAUSED: AddressPause = { count: 2, expiresAt: '2026-12-05T10:00:00.000Z' };

  const renderRow = async (over: Record<string, unknown> = {}) => {
    stubFetch([userRow({ id: 'u1', username: 'alice', status: 'normal', ...over })]);
    render(<ManageUsersTab active />);
    await screen.findByText('alice');
  };

  it('pauses a row’s addresses for the chosen length', async () => {
    await renderRow({ addressPause: { count: 0, expiresAt: null } });
    const pauseAddresses = vi.spyOn(UserService, 'pauseAddresses').mockResolvedValue(PAUSED);

    fireEvent.click(screen.getByRole('button', { name: 'Pause alice’s addresses' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Pause' }));

    await waitFor(() => expect(pauseAddresses).toHaveBeenCalledWith('u1', 7));
    expect(await screen.findByRole('button', { name: 'End the pause on alice’s addresses' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('ends a row’s active pause', async () => {
    await renderRow({ addressPause: PAUSED });
    const endPause = vi.spyOn(UserService, 'endAddressPause').mockResolvedValue({ count: 0, expiresAt: null });

    fireEvent.click(screen.getByRole('button', { name: 'End the pause on alice’s addresses' }));

    await waitFor(() => expect(endPause).toHaveBeenCalledWith('u1'));
    expect(await screen.findByRole('button', { name: 'Pause alice’s addresses' })).toBeTruthy();
  });

  it('keeps the same width when the label switches', async () => {
    await renderRow({ addressPause: { count: 0, expiresAt: null } });
    vi.spyOn(UserService, 'pauseAddresses').mockResolvedValue(PAUSED);
    const before = screen.getByRole('button', { name: 'Pause alice’s addresses' }).className;

    fireEvent.click(screen.getByRole('button', { name: 'Pause alice’s addresses' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Pause' }));
    const after = (await screen.findByRole('button', { name: 'End the pause on alice’s addresses' })).className;

    expect(before).toContain('w-36');
    expect(after).toContain('w-36');
  });

  it('keeps the dialog open and says why when the pause is refused', async () => {
    await renderRow();
    vi.spyOn(UserService, 'pauseAddresses').mockRejectedValue(new Error('This account has no Signals from the last 7 days'));

    fireEvent.click(screen.getByRole('button', { name: 'Pause alice’s addresses' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Pause' }));

    await waitFor(() => expect(vi.mocked(toast.error)).toHaveBeenCalled());
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('is not offered to a mod on an admin’s row', async () => {
    viewer.current = { id: 'm1', username: 'a-mod', accountType: 'mod' };
    await renderRow({ accountType: 'admin' });

    expect(screen.queryByRole('button', { name: 'Pause alice’s addresses' })).toBeNull();
  });

  it('lists every pause, a deleted account’s too, and ends one', async () => {
    await renderRow();
    const pauses: ActivePause[] = [
      { id: 'p1', sourceUserId: null, sourceUsername: null, count: 1, createdAt: '2026-11-28T10:00:00.000Z', expiresAt: '2026-12-05T10:00:00.000Z' },
      { id: 'p2', sourceUserId: 'u1', sourceUsername: 'alice', count: 2, createdAt: '2026-11-28T10:00:00.000Z', expiresAt: '2026-12-01T10:00:00.000Z' },
    ];
    vi.spyOn(UserService, 'fetchActivePauses').mockResolvedValue(pauses);
    const endById = vi.spyOn(UserService, 'endPauseById').mockResolvedValue();

    fireEvent.click(screen.getByRole('button', { name: /Paused Networks/ }));
    expect(await screen.findByText('Deleted account')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'End the pause from a deleted account' }));

    await waitFor(() => expect(endById).toHaveBeenCalledWith('p1'));
    await waitFor(() => expect(screen.queryByText('Deleted account')).toBeNull());
    expect(screen.getByRole('button', { name: 'End the pause from alice' })).toBeTruthy();
  });
});
