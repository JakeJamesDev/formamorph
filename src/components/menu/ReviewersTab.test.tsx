import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewersTab } from '@/components/menu/ReviewersTab';
import AuthService from '@/services/AuthService';
import { serveCorrections } from '@/test/correctionsServer';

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
