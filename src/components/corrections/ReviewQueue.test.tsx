import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CorrectionsScreen, type CorrectionsTab } from '@/components/corrections/CorrectionsScreen';
import { resetCorrectionAccessForTests } from '@/components/corrections/correctionAccess';
import AuthService from '@/services/AuthService';
import CorrectionService from '@/services/CorrectionService';
import type { ReviewDecision } from '@/types';
import { englishRow, queueItem, refusal, reviewCorrection, serveCorrections } from '@/test/correctionsServer';

let server: ReturnType<typeof serveCorrections>;

const mount = (tab: CorrectionsTab = 'review') =>
  render(<CorrectionsScreen tab={tab} onTabChange={vi.fn()} onSignIn={vi.fn()} />);

const rowIds = () => [...document.querySelectorAll('[data-review-queue] [data-row]')].map((row) => row.getAttribute('data-row'));
const row = (id: string) => document.querySelector<HTMLElement>(`[data-review-queue] [data-row="${id}"]`)!;
const selected = () => document.querySelector('[data-review-queue] [aria-pressed="true"]')?.getAttribute('data-row');
const action = (name: 'decline' | 'confirm' | 'accept') => document.querySelector<HTMLButtonElement>(`[data-action="${name}"]`)!;
const textToAccept = () => screen.getByRole('textbox', { name: 'Text to Accept' });

const decisionCalls = () => server.calls.filter((call) => call.method === 'POST' && /\/(accept|confirm|decline|undo)$/.test(call.path));

beforeEach(() => {
  resetCorrectionAccessForTests();
  AuthService.token = 'tok';
  server = serveCorrections();
  server.state.role = { staff: true, languages: [] };
  server.state.agreement = { ...server.state.agreement, acceptance: { version: 2, acceptedAt: '2026-12-01T00:00:00.000Z' } };
  server.state.queue.set('en', [
    queueItem(englishRow('settings.textSizeHint', 'Changes the size of the narration text'), [
      reviewCorrection('c1', 'Changes the size of narration text', { votes: 5, note: 'Shorter.' }),
      reviewCorrection('c2', 'Sets the size of the narration text.', { votes: 2 }),
    ]),
    queueItem(englishRow('loadGame.deleteSaveNamed', 'Delete save “{{name}}”'), [reviewCorrection('c3', 'Delete the save “{{name}}”', { votes: 4 })]),
    queueItem(englishRow('menu.quit', 'Quit'), [reviewCorrection('c4', 'Quit Game', { votes: 1 }), reviewCorrection('c5', 'Exit')]),
    queueItem(englishRow('loadGame.title', 'Load Game'), [reviewCorrection('c6', 'Load a Game')]),
  ]);
});

afterEach(() => {
  cleanup();
  AuthService.token = null;
  vi.unstubAllGlobals();
});

describe('the review queue', () => {
  it('shows the server’s order and counts', async () => {
    mount();
    await waitFor(() => expect(rowIds()).toEqual([
      'game:settings.textSizeHint', 'game:loadGame.deleteSaveNamed', 'game:menu.quit', 'game:loadGame.title',
    ]));
    expect(row('game:settings.textSizeHint')).toHaveTextContent('7 votes');
    expect(within(row('game:settings.textSizeHint')).getByLabelText('2 pending corrections')).toHaveTextContent('2');
    expect(within(row('game:menu.quit')).getByLabelText('2 pending corrections')).toHaveTextContent('2');
    expect(row('game:loadGame.title')).toHaveTextContent('0 votes');
    expect(selected()).toBe('game:settings.textSizeHint');
  });

  it('puts a chosen correction’s text in the field, and sends an edit of it as the edit', async () => {
    const user = userEvent.setup();
    mount();
    await waitFor(() => expect(textToAccept()).toHaveValue('Changes the size of narration text'));
    expect(screen.getByText('author-c1 · 5 votes')).toBeInTheDocument();
    expect(screen.getByText('Note: Shorter.')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /Sets the size/ }));
    expect(textToAccept()).toHaveValue('Sets the size of the narration text.');
    await user.clear(textToAccept());
    await user.type(textToAccept(), 'Sets the size of narration text.');
    await user.click(action('accept'));

    await waitFor(() => expect(decisionCalls()).toHaveLength(1));
    expect(decisionCalls()[0]).toMatchObject({
      path: '/translations/en/strings/game/settings.textSizeHint/accept',
      body: { correctionId: 'c2', text: 'Sets the size of narration text.' },
    });
  });

  it('accepts a correction as written with its id alone, and the reviewer’s own text with no id', async () => {
    const user = userEvent.setup();
    mount();
    await waitFor(() => expect(selected()).toBe('game:settings.textSizeHint'));
    await user.click(action('accept'));
    await waitFor(() => expect(decisionCalls()).toHaveLength(1));
    expect(decisionCalls()[0].body).toEqual({ correctionId: 'c1' });

    await waitFor(() => expect(selected()).toBe('game:loadGame.deleteSaveNamed'));
    await user.click(screen.getByRole('radio', { name: 'Your Own Text' }));
    expect(textToAccept()).toHaveValue('Delete save “{{name}}”');
    // The shown text unchanged is no correction.
    expect(action('accept')).toBeDisabled();
    await user.type(textToAccept(), ' now');
    await user.click(action('accept'));
    await waitFor(() => expect(decisionCalls()).toHaveLength(2));
    expect(decisionCalls()[1].body).toEqual({ text: 'Delete save “{{name}}” now' });
  });

  it('runs accept and decline all on their routes, marks each row handled and selects the next', async () => {
    const user = userEvent.setup();
    mount();
    await waitFor(() => expect(selected()).toBe('game:settings.textSizeHint'));

    await user.click(action('accept'));
    await waitFor(() => expect(row('game:settings.textSizeHint')).toHaveAttribute('data-handled', 'accepted'));
    expect(selected()).toBe('game:loadGame.deleteSaveNamed');

    // Decline All waits for a reason; a ready reason fills the field and sends nothing by itself.
    expect(action('decline')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'This changes the meaning.' }));
    expect(screen.getByRole('textbox', { name: 'Reason' })).toHaveValue('This changes the meaning.');
    expect(decisionCalls()).toHaveLength(1);
    await user.click(action('decline'));
    await waitFor(() => expect(row('game:loadGame.deleteSaveNamed')).toHaveAttribute('data-handled', 'declined'));
    expect(decisionCalls()[1]).toMatchObject({
      path: '/translations/en/strings/game/loadGame.deleteSaveNamed/decline',
      body: { reason: 'This changes the meaning.' },
    });
    expect(selected()).toBe('game:menu.quit');

    // Handled rows keep their place.
    expect(rowIds()).toEqual(['game:settings.textSizeHint', 'game:loadGame.deleteSaveNamed', 'game:menu.quit', 'game:loadGame.title']);
  });

  it('confirms a draft as right on its route, and refuses the action on English with the reason in a tip', async () => {
    const user = userEvent.setup();
    server.state.languages = [{ language: 'qaa', source: false, draft: true, reviewedShare: 0 }];
    server.state.queue.set('qaa', [
      queueItem({ ...englishRow('menu.quit', 'Quit'), current: { text: 'Qüït' }, state: 'draft' }),
      queueItem({ ...englishRow('menu.newGame', 'New Game'), current: { text: 'Ñéw Gämé' }, state: 'needs-review' }),
    ]);
    mount();
    await waitFor(() => expect(selected()).toBe('game:menu.quit'));
    expect(within(document.querySelector<HTMLElement>('[data-review-detail]')!).getByText('Shown Now')).toBeInTheDocument();
    expect(document.querySelector('[data-review-detail]')).toHaveTextContent('Qüït');
    await user.click(action('confirm'));
    await waitFor(() => expect(row('game:menu.quit')).toHaveAttribute('data-handled', 'confirmed'));
    expect(decisionCalls()[0].path).toBe('/translations/qaa/strings/game/menu.quit/confirm');
    expect(selected()).toBe('game:menu.newGame');

    cleanup();
    server.state.languages = [{ language: 'en', source: true, draft: false, reviewedShare: 1 }];
    mount();
    await waitFor(() => expect(selected()).toBe('game:settings.textSizeHint'));
    expect(action('confirm')).toHaveAttribute('aria-disabled', 'true');
    await user.click(action('confirm'));
    expect(decisionCalls()).toHaveLength(1);
  });

  it('marks a row handled when its decision lands after the reviewer picked another row', async () => {
    const user = userEvent.setup();
    let land: (decision: ReviewDecision) => void = () => {};
    vi.spyOn(CorrectionService, 'accept').mockImplementationOnce(() => new Promise((resolve) => { land = resolve; }));
    mount();
    await waitFor(() => expect(selected()).toBe('game:settings.textSizeHint'));
    await user.click(action('accept'));
    await user.click(row('game:menu.quit'));
    land({ decisionId: 'd-late', corrections: [] });

    await waitFor(() => expect(row('game:settings.textSizeHint')).toHaveAttribute('data-handled', 'accepted'));
    // The reviewer's own pick stands.
    expect(selected()).toBe('game:menu.quit');
  });

  it('shows a refusal in words and leaves the row not handled', async () => {
    const user = userEvent.setup();
    server.override(({ path }) => (path.endsWith('/accept') ? refusal(400, 'CORRECTION_PLACEHOLDER_MISSING', { placeholder: '{{name}}' }) : undefined));
    mount();
    await waitFor(() => expect(selected()).toBe('game:settings.textSizeHint'));
    await user.click(row('game:loadGame.deleteSaveNamed'));
    await user.clear(textToAccept());
    await user.type(textToAccept(), 'Delete the save');
    await user.click(action('accept'));

    expect(await screen.findByText('The text must keep {{name}} from the English text.')).toBeInTheDocument();
    expect(row('game:loadGame.deleteSaveNamed')).not.toHaveAttribute('data-handled');
    expect(selected()).toBe('game:loadGame.deleteSaveNamed');
    expect(action('accept')).toBeEnabled();
  });

  it('undoes a handled row, which then takes an action again', async () => {
    const user = userEvent.setup();
    mount();
    await waitFor(() => expect(selected()).toBe('game:settings.textSizeHint'));
    await user.click(action('accept'));
    await waitFor(() => expect(row('game:settings.textSizeHint')).toHaveAttribute('data-handled', 'accepted'));

    await user.click(row('game:settings.textSizeHint'));
    expect(screen.getByRole('status')).toHaveTextContent('Accepted.');
    expect(action('accept')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Undo' }));

    await waitFor(() => expect(row('game:settings.textSizeHint')).not.toHaveAttribute('data-handled'));
    expect(server.state.queue.get('en')?.map((item) => item.key)).toContain('settings.textSizeHint');
    expect(decisionCalls()[1].path).toMatch(/^\/translations\/en\/decisions\/d-\d+\/undo$/);
    expect(action('accept')).toBeEnabled();
    expect(selected()).toBe('game:settings.textSizeHint');
  });

  it('offers the undo when a string already has an accepted text', async () => {
    const user = userEvent.setup();
    server.override(({ path }) => (path.endsWith('/accept') && !server.calls.some((call) => call.path.endsWith('/undo'))
      ? refusal(409, 'STRING_ALREADY_ACCEPTED', { correctionId: 'old', decisionId: 'd-old' })
      : undefined));
    server.override(({ path }) => (path.endsWith('/d-old/undo') ? { body: { data: { decisionId: 'd-old', corrections: [] } } } : undefined));
    mount();
    await waitFor(() => expect(selected()).toBe('game:settings.textSizeHint'));
    await user.click(action('accept'));
    expect(await screen.findByText('This text already has an accepted correction.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo It' }));
    expect(await screen.findByText('The earlier text is no longer accepted. You can accept a text now.')).toBeInTheDocument();
    expect(server.calls.at(-1)?.path).toBe('/translations/en/decisions/d-old/undo');

    await user.click(action('accept'));
    await waitFor(() => expect(row('game:settings.textSizeHint')).toHaveAttribute('data-handled', 'accepted'));
  });

  it('asks for the contributor agreement before an edited accept', async () => {
    const user = userEvent.setup();
    server.state.agreement = { ...server.state.agreement, acceptance: null };
    mount();
    await waitFor(() => expect(selected()).toBe('game:settings.textSizeHint'));
    await user.type(textToAccept(), '!');
    await user.click(action('accept'));
    await waitFor(() => expect(document.querySelector('[data-access-step="agreement"]')).not.toBeNull());
    expect(decisionCalls()).toHaveLength(0);
    await user.click(within(document.querySelector<HTMLElement>('[data-access-step="agreement"]')!).getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(row('game:settings.textSizeHint')).toHaveAttribute('data-handled', 'accepted'));
    expect(server.callsTo('POST', '/translations/agreement/accept')).toHaveLength(1);
  });
});

describe('the review entry point', () => {
  it('shows no Review tab and no queue to an account with no role', async () => {
    server.state.role = { staff: false, languages: [] };
    mount();
    expect(await screen.findByText("You don't review any language.")).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Review' })).toBeNull();
    expect(server.calls.some((call) => call.path.includes('/queue'))).toBe(false);
  });

  it('reads a role answer of another shape as no role', async () => {
    server.override(({ path }) => (path === '/translations/reviewers/mine' ? { body: { data: { staff: 'yes' } } } : undefined));
    mount();
    expect(await screen.findByText("You don't review any language.")).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Review' })).toBeNull();
  });

  it('asks a guest nothing and shows no Review tab', async () => {
    AuthService.token = null;
    mount('strings');
    await screen.findByRole('tab', { name: 'All Text' });
    expect(screen.queryByRole('tab', { name: 'Review' })).toBeNull();
    expect(server.calls.some((call) => call.path.startsWith('/translations/reviewers'))).toBe(false);
  });

  it('shows the Review tab to a reviewer, with only their languages to choose from', async () => {
    const user = userEvent.setup();
    server.state.role = { staff: false, languages: ['en', 'qaa'] };
    server.state.languages = [
      { language: 'en', source: true, draft: false, reviewedShare: 1 },
      { language: 'qaa', source: false, draft: true, reviewedShare: 0 },
      { language: 'de', source: false, draft: true, reviewedShare: 0 },
    ];
    mount();
    expect(await screen.findByRole('tab', { name: 'Review' })).toBeInTheDocument();
    await waitFor(() => expect(selected()).toBe('game:settings.textSizeHint'));
    await user.click(screen.getByRole('combobox', { name: 'Language' }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['en', 'qaa']);
  });
});

describe('flags in the review queue', () => {
  const flagCalls = () => server.callsTo('POST', '/translations/en/flags');
  const correctionBox = (id: string) => within(document.querySelector<HTMLElement>(`[data-review-detail] [data-correction-id="${id}"]`)!);

  afterEach(() => { AuthService.currentUser = null; });

  it('flags a correction’s author with a note, then marks the author flagged on every string of the visit', async () => {
    const user = userEvent.setup();
    server.state.queue.set('en', [
      queueItem(englishRow('menu.quit', 'Quit'), [reviewCorrection('c4', 'Quit Game', { author: { id: 'u3', username: 'sol' } })]),
      queueItem(englishRow('loadGame.title', 'Load Game'), [reviewCorrection('c6', 'Load a Game', { author: { id: 'u3', username: 'sol' } })]),
    ]);
    mount();
    await waitFor(() => expect(selected()).toBe('game:menu.quit'));
    await user.click(correctionBox('c4').getByRole('button', { name: 'Flag sol' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Flag sol' }));
    await user.type(dialog.getByRole('textbox', { name: 'Note for Staff (Optional)' }), 'Same joke on every string.');
    await user.click(dialog.getByRole('button', { name: 'Flag' }));

    await waitFor(() => expect(flagCalls()).toHaveLength(1));
    expect(flagCalls()[0].body).toEqual({ userId: 'u3', note: 'Same joke on every string.' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Flag sol' })).toBeNull());
    expect(correctionBox('c4').getByRole('button', { name: 'Flagged' })).toBeDisabled();

    await user.click(row('game:loadGame.title'));
    await waitFor(() => expect(correctionBox('c6').getByRole('button', { name: 'Flagged' })).toBeDisabled());
  });

  it('sends no note when none is written, and shows a refusal in the dialog', async () => {
    const user = userEvent.setup();
    server.override(({ method, path }) => (method === 'POST' && path === '/translations/en/flags'
      ? refusal(409, 'FLAG_NO_CORRECTION', { userId: 'author-c1', language: 'en' }) : undefined));
    mount();
    await waitFor(() => expect(selected()).toBe('game:settings.textSizeHint'));
    await user.click(correctionBox('c1').getByRole('button', { name: 'Flag author-c1' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Flag' }));
    expect(await dialog.findByText('This person sent no correction in this language.')).toBeInTheDocument();
    expect(flagCalls()[0].body).toEqual({ userId: 'author-c1' });
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(correctionBox('c1').getByRole('button', { name: 'Flag author-c1' })).toBeEnabled();
  });

  it('offers no flag on the reviewer’s own correction or on one whose author is gone', async () => {
    AuthService.currentUser = { id: 'author-c1', username: 'author-c1' };
    server.state.queue.set('en', [
      queueItem(englishRow('settings.textSizeHint', 'Changes the size of the narration text'), [
        reviewCorrection('c1', 'Changes the size of narration text'),
        reviewCorrection('c2', 'Sets the size of the narration text.', { author: null }),
        reviewCorrection('c3', 'Sets the narration text size.'),
      ]),
    ]);
    mount();
    await waitFor(() => expect(selected()).toBe('game:settings.textSizeHint'));
    expect(correctionBox('c3').getByRole('button', { name: 'Flag author-c3' })).toBeInTheDocument();
    expect(correctionBox('c1').queryByRole('button', { name: /^Flag/ })).toBeNull();
    expect(correctionBox('c2').queryByRole('button', { name: /^Flag/ })).toBeNull();
  });

  it('shows a reviewer no block action', async () => {
    server.state.role = { staff: false, languages: ['en'] };
    mount();
    await waitFor(() => expect(selected()).toBe('game:settings.textSizeHint'));
    expect(screen.queryByRole('button', { name: /Block/ })).toBeNull();
  });

  it('shows a blocked reviewer’s own text refused in words', async () => {
    const user = userEvent.setup();
    server.state.callerBlocked = true;
    mount();
    await waitFor(() => expect(textToAccept()).toHaveValue('Changes the size of narration text'));
    await user.click(screen.getByRole('radio', { name: 'Your Own Text' }));
    await user.clear(textToAccept());
    await user.type(textToAccept(), 'Sets the narration text size');
    await user.click(action('accept'));
    expect(await screen.findByText('You can no longer send corrections.')).toBeInTheDocument();
  });
});
