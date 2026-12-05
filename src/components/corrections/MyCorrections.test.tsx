import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MyCorrections } from '@/components/corrections/MyCorrections';
import { resetCorrectionAccessForTests } from '@/components/corrections/correctionAccess';
import AuthService from '@/services/AuthService';
import { refusal, serveCorrections } from '@/test/correctionsServer';
import type { OwnCorrection } from '@/types';

let server: ReturnType<typeof serveCorrections>;
const onSignIn = vi.fn();

const own = (id: string, text: string, status: OwnCorrection['status'], fields: Partial<OwnCorrection> = {}): OwnCorrection => ({
  id, language: 'en', namespace: 'game', key: `key.${id}`, proposed: { text }, note: null, status, reason: null, closedReason: null,
  votes: 0, olderEnglish: false, writtenAgainst: null, createdAt: '2026-12-04T00:00:00.000Z', decidedAt: null, shippedRelease: null, editedFrom: null, ...fields,
});

const rowOf = (id: string) => within(document.querySelector<HTMLElement>(`[data-correction-id="${id}"]`)!);

beforeEach(() => {
  resetCorrectionAccessForTests();
  AuthService.token = 'tok';
  server = serveCorrections();
  server.state.mine = [
    own('p1', 'Load a Game', 'pending', { votes: 2 }),
    own('a1', 'Open Save', 'accepted'),
    own('d1', 'Resume', 'declined', { reason: 'The button continues the last game.' }),
    own('s1', 'Import a Save', 'shipped', { shippedRelease: '3.9.0' }),
    own('x1', 'Leave the Game', 'closed', { closedReason: 'text-removed' }),
  ];
});

afterEach(() => {
  cleanup();
  AuthService.token = null;
  vi.unstubAllGlobals();
});

describe('My Corrections', () => {
  it('shows each correction’s outcome, with the reviewer’s reason on a declined one', async () => {
    render(<MyCorrections accessOptions={{ onSignIn }} />);
    await screen.findByText('Load a Game');

    expect(rowOf('p1').getByText('Pending')).toBeInTheDocument();
    expect(rowOf('p1').getByText('2 votes')).toBeInTheDocument();
    expect(rowOf('a1').getByText('Accepted')).toBeInTheDocument();
    expect(rowOf('d1').getByText('Declined')).toBeInTheDocument();
    expect(rowOf('d1').getByText("Reviewer's reason: The button continues the last game.")).toBeInTheDocument();
    expect(rowOf('s1').getByText('In a Release')).toBeInTheDocument();
    expect(rowOf('s1').getByText('In release 3.9.0')).toBeInTheDocument();
    expect(rowOf('x1').getByText('Closed')).toBeInTheDocument();
    expect(rowOf('x1').getByText('This text is no longer in Formamorph.')).toBeInTheDocument();
    // Only a pending correction can be withdrawn.
    expect(screen.getAllByRole('button', { name: 'Withdraw' })).toHaveLength(1);
  });

  it('says another text was accepted when a decline has no reason, and shows the text a reviewer edited', async () => {
    server.state.mine = [
      own('d2', 'Quit Now', 'declined'),
      own('a2', 'Sets the size of narration text.', 'accepted', { editedFrom: { text: 'Sets the size of the narration text.' } }),
      own('s2', 'Export Save', 'shipped', { shippedRelease: '3.10.0', editedFrom: { text: 'Export save file' } }),
      own('a3', 'Open Save', 'accepted'),
    ];
    render(<MyCorrections accessOptions={{ onSignIn }} />);
    await screen.findByText('Quit Now');

    expect(rowOf('d2').getByText('Another text was accepted.')).toBeInTheDocument();
    expect(rowOf('d2').queryByText(/Reviewer's reason/)).toBeNull();
    expect(rowOf('a2').getByText('The reviewer edited your text. You sent:')).toBeInTheDocument();
    expect(rowOf('a2').getByText('Sets the size of the narration text.')).toBeInTheDocument();
    expect(rowOf('s2').getByText('Export save file')).toBeInTheDocument();
    expect(rowOf('s2').getByText('In release 3.10.0')).toBeInTheDocument();
    expect(rowOf('a3').queryByText(/edited/)).toBeNull();
  });

  it('withdraws a pending correction after the person confirms', async () => {
    const user = userEvent.setup();
    render(<MyCorrections accessOptions={{ onSignIn }} />);
    await screen.findByText('Load a Game');
    await user.click(rowOf('p1').getByRole('button', { name: 'Withdraw' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(server.callsTo('POST', '/translations/corrections/p1/withdraw')).toEqual([]);

    await user.click(within(confirm).getByRole('button', { name: 'Withdraw' }));
    await waitFor(() => expect(screen.queryByText('Load a Game')).toBeNull());
    expect(server.callsTo('POST', '/translations/corrections/p1/withdraw')).toHaveLength(1);
    expect(screen.getByText('Open Save')).toBeInTheDocument();
  });

  it('asks a signed-out person to sign in before it reads anything', async () => {
    const user = userEvent.setup();
    AuthService.token = null;
    render(<MyCorrections accessOptions={{ onSignIn }} />);

    expect(await screen.findByText('Sign in to see your corrections.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(onSignIn).toHaveBeenCalledTimes(1);
    expect(server.callsTo('GET', '/translations/corrections/mine')).toEqual([]);
  });
});

describe('the credit choice', () => {
  const choice = () => screen.queryByRole('checkbox', { name: 'Show My Username in the Credits' });

  it.each([
    ['pending', 'pending'],
    ['declined', 'declined'],
    ['closed', 'closed'],
  ] as const)('does not show before an accepted correction (only %s)', async (_name, status) => {
    server.state.mine = [own('o1', 'Load a Game', status)];
    render(<MyCorrections accessOptions={{ onSignIn }} />);
    await screen.findByText('Load a Game');
    expect(choice()).toBeNull();
    expect(server.callsTo('GET', '/translations/credits/choice')).toEqual([]);
  });

  it.each([['accepted'], ['shipped']] as const)('shows off after a %s correction, and stores the choice', async (status) => {
    const user = userEvent.setup();
    server.state.mine = [own('o1', 'Load a Game', status)];
    render(<MyCorrections accessOptions={{ onSignIn }} />);
    await waitFor(() => expect(choice()).toBeEnabled());
    expect(choice()).not.toBeChecked();

    await user.click(choice()!);
    await waitFor(() => expect(choice()).toBeChecked());
    expect(server.callsTo('PUT', '/translations/credits/choice').map((call) => call.body)).toEqual([{ show: true }]);
    expect(server.state.creditShow).toBe(true);

    await user.click(choice()!);
    await waitFor(() => expect(choice()).not.toBeChecked());
    expect(server.state.creditShow).toBe(false);
  });

  it('shows the stored choice on', async () => {
    server.state.creditShow = true;
    render(<MyCorrections accessOptions={{ onSignIn }} />);
    await waitFor(() => expect(choice()).toBeChecked());
  });

  it('keeps the box as the server holds it when the save fails, and says why', async () => {
    const user = userEvent.setup();
    server.override(({ method, path }) => (method === 'PUT' && path === '/translations/credits/choice' ? refusal(400, 'CREDIT_CHOICE_INVALID') : undefined));
    render(<MyCorrections accessOptions={{ onSignIn }} />);
    await waitFor(() => expect(choice()).toBeEnabled());
    await user.click(choice()!);
    expect(await screen.findByText('Send show as true or false.')).toBeInTheDocument();
    expect(choice()).not.toBeChecked();
  });
});
