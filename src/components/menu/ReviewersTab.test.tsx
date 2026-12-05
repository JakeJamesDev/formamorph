import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewersTab } from '@/components/menu/ReviewersTab';
import AuthService from '@/services/AuthService';
import { serveCorrections } from '@/test/correctionsServer';
import type { StaffCorrection } from '@/types';

let server: ReturnType<typeof serveCorrections>;

const reviewerNames = (language: string) =>
  [...document.querySelectorAll(`[data-language="${language}"] [data-reviewer]`)].map((row) => row.getAttribute('data-reviewer'));

beforeEach(() => {
  AuthService.token = 'tok';
  server = serveCorrections();
  server.state.role = { staff: true, languages: [] };
  server.state.accounts = [{ id: 'u1', username: 'rowan' }, { id: 'u2', username: 'mika' }];
  server.state.reviewers = [
    { language: 'en', user: { id: 'u2', username: 'mika' }, grantedBy: { id: 's1', username: 'staffer' }, grantedAt: '2026-12-01T00:00:00.000Z' },
  ];
});

afterEach(() => {
  cleanup();
  AuthService.token = null;
  vi.unstubAllGlobals();
});

describe('the Reviewers tab', () => {
  it('reads nothing while hidden', () => {
    render(<ReviewersTab active={false} />);
    expect(server.calls).toEqual([]);
  });

  it('lists reviewers per language, gives the role to a found account and removes it, and the list follows', async () => {
    const user = userEvent.setup();
    render(<ReviewersTab active />);
    await waitFor(() => expect(reviewerNames('en')).toEqual(['mika']));
    expect(screen.getByText(/Added by staffer on/)).toBeInTheDocument();

    const give = screen.getByRole('button', { name: 'Add Reviewer' });
    expect(give).toBeDisabled();
    await user.type(screen.getByRole('searchbox', { name: 'Account' }), 'row');
    await user.click(await within(screen.getByRole('list', { name: 'Matching Accounts' })).findByRole('button', { name: 'rowan' }));
    await user.click(give);

    await waitFor(() => expect(reviewerNames('en')).toEqual(['mika', 'rowan']));
    expect(server.callsTo('PUT', '/translations/reviewers/en/u1')).toHaveLength(1);
    expect(server.calls.some((call) => call.method === 'GET' && call.path.startsWith('/users?') && call.path.includes('search=row'))).toBe(true);

    const mika = document.querySelector<HTMLElement>('[data-reviewer="mika"]')!;
    await user.click(within(mika).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(reviewerNames('en')).toEqual(['rowan']));
    expect(server.callsTo('DELETE', '/translations/reviewers/en/u2')).toHaveLength(1);
  });

  it('shows a refusal in words', async () => {
    const user = userEvent.setup();
    render(<ReviewersTab active />);
    await waitFor(() => expect(reviewerNames('en')).toEqual(['mika']));
    server.state.accounts.push({ id: 'gone', username: 'ghost' });
    await user.type(screen.getByRole('searchbox', { name: 'Account' }), 'ghost');
    await user.click(await screen.findByRole('button', { name: 'ghost' }));
    server.state.accounts = server.state.accounts.filter((item) => item.id !== 'gone');
    await user.click(screen.getByRole('button', { name: 'Add Reviewer' }));
    expect(await screen.findByText('No account with that id.')).toBeInTheDocument();
    expect(reviewerNames('en')).toEqual(['mika']);
  });
});

describe('Flagged People', () => {
  const staffCorrection = (id: string, text: string, status: StaffCorrection['status']): StaffCorrection => ({
    id, language: 'en', namespace: 'game', key: `key.${id}`, proposed: { text }, editedFrom: null, note: null, status,
    reason: null, closedReason: null, createdAt: '2026-12-04T00:00:00.000Z', decidedAt: null,
  });
  const person = (name: string) => within(document.querySelector<HTMLElement>(`[data-person="${name}"]`)!);
  /** The person's card once the list has loaded. */
  const loadedPerson = async (name: string) => {
    await waitFor(() => expect(document.querySelector(`[data-person="${name}"]`)).not.toBeNull());
    return person(name);
  };
  const confirmIn = async (user: ReturnType<typeof userEvent.setup>, label: string) =>
    user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: label }));

  beforeEach(() => {
    server.state.flagged = [{
      user: { id: 'u3', username: 'sol' },
      block: null,
      flags: [{
        id: 'f1', language: 'en', note: 'Same joke on every string.', flaggedBy: { id: 'u1', username: 'rowan' },
        createdAt: '2026-12-04T00:00:00.000Z', updatedAt: '2026-12-04T00:00:00.000Z',
      }],
      corrections: [staffCorrection('s1', 'Rage Quit', 'pending'), staffCorrection('s2', 'New Gaem', 'declined')],
    }];
  });

  it('shows each flag with the person’s corrections', async () => {
    render(<ReviewersTab active />);
    expect(await screen.findByText(/rowan flagged in en on/)).toBeInTheDocument();
    expect(person('sol').getByText('Same joke on every string.')).toBeInTheDocument();
    expect(within(person('sol').getByText('Rage Quit').closest('li')!).getByText('Pending')).toBeInTheDocument();
    expect(within(person('sol').getByText('New Gaem').closest('li')!).getByText('Declined')).toBeInTheDocument();
    expect(server.callsTo('GET', '/translations/flags')).toHaveLength(1);
  });

  it('blocks after a confirm that says the pending corrections close, then unblocks', async () => {
    const user = userEvent.setup();
    render(<ReviewersTab active />);
    await user.click((await loadedPerson('sol')).getByRole('button', { name: 'Block' }));
    expect(await screen.findByText(/Their pending corrections close/)).toBeInTheDocument();
    await confirmIn(user, 'Block');

    await waitFor(() => expect(person('sol').getByText(/^Blocked on/)).toBeInTheDocument());
    expect(server.callsTo('PUT', '/translations/blocks/u3')).toHaveLength(1);
    expect(within(person('sol').getByText('Rage Quit').closest('li')!).getByText('Closed')).toBeInTheDocument();

    await user.click(person('sol').getByRole('button', { name: 'Unblock' }));
    await waitFor(() => expect(person('sol').getByRole('button', { name: 'Block' })).toBeInTheDocument());
    expect(server.callsTo('DELETE', '/translations/blocks/u3')).toHaveLength(1);
  });

  it('sends no block when the confirm is canceled', async () => {
    const user = userEvent.setup();
    render(<ReviewersTab active />);
    await user.click((await loadedPerson('sol')).getByRole('button', { name: 'Block' }));
    await confirmIn(user, 'Cancel');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(server.callsTo('PUT', '/translations/blocks/')).toEqual([]);
  });

  it('keeps a blocked person whose flags are cleared, so Unblock stays in reach', async () => {
    const user = userEvent.setup();
    server.state.flagged[0].block = { blockedBy: { id: 's1', username: 'staffer' }, blockedAt: '2026-12-04T00:00:00.000Z' };
    render(<ReviewersTab active />);
    await user.click((await loadedPerson('sol')).getByRole('button', { name: 'Clear Flags' }));
    await confirmIn(user, 'Clear Flags');

    await waitFor(() => expect(person('sol').queryByText('Same joke on every string.')).toBeNull());
    expect(person('sol').queryByRole('button', { name: 'Clear Flags' })).toBeNull();
    await user.click(person('sol').getByRole('button', { name: 'Unblock' }));
    expect(await screen.findByText('No one is flagged.')).toBeInTheDocument();
    expect(server.callsTo('DELETE', '/translations/blocks/u3')).toHaveLength(1);
  });

  it('clears the flags after a confirm, and the person leaves the list', async () => {
    const user = userEvent.setup();
    render(<ReviewersTab active />);
    await user.click((await loadedPerson('sol')).getByRole('button', { name: 'Clear Flags' }));
    await confirmIn(user, 'Clear Flags');
    expect(await screen.findByText('No one is flagged.')).toBeInTheDocument();
    expect(server.callsTo('DELETE', '/translations/flags/u3')).toHaveLength(1);
  });
});
