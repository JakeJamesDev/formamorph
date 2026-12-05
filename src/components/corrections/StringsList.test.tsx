import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StringsList } from '@/components/corrections/StringsList';
import { resetCorrectionAccessForTests } from '@/components/corrections/correctionAccess';
import { LICENSE_URL } from '@/components/corrections/CorrectionMarkdown';
import { watchRefusals } from '@/lib/refusalWatch';
import AuthService from '@/services/AuthService';
import { englishRow, otherCorrection, refusal, serveCorrections } from '@/test/correctionsServer';

let server: ReturnType<typeof serveCorrections>;
const onSignIn = vi.fn();

const mount = (privacyPromptElsewhere = false) =>
  render(<StringsList accessOptions={{ onSignIn, privacyPromptElsewhere }} />);

const signIn = () => { AuthService.token = 'tok'; };

/** The text of every list row, in order. */
const rowTexts = () => [...document.querySelectorAll('[data-row]')].map((row) => row.getAttribute('data-row'));

const pick = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${text}`) }));
  return screen.findByRole('button', { name: 'Send Correction' });
};

/** Picks a string, adds a word to its text and presses Send. */
const sendOn = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
  await pick(user, text);
  await user.type(screen.getByRole('textbox', { name: 'Your Text' }), ' now');
  await user.click(screen.getByRole('button', { name: 'Send Correction' }));
};

beforeEach(() => {
  resetCorrectionAccessForTests();
  AuthService.token = null;
  onSignIn.mockReset();
  server = serveCorrections();
  server.state.rows = [
    englishRow('loadGame.title', 'Load Game'),
    englishRow('loadGame.import', 'Import'),
    englishRow('loadGame.deleteSaveNamed', 'Delete save “{{name}}”'),
    englishRow('loadGame.folderSaves', '', { english: { forms: { one: '{{count}} save', other: '{{count}} saves' } }, current: { forms: { one: '{{count}} save', other: '{{count}} saves' } } }),
  ];
  server.state.corrections.set('game:loadGame.import', [otherCorrection('c1', 'Import a Save', { votes: 2 })]);
});

afterEach(() => {
  cleanup();
  AuthService.token = null;
  vi.unstubAllGlobals();
});

describe('the strings list', () => {
  it('shows the server’s strings, and the filter and the search change the rows as the server answers', async () => {
    const user = userEvent.setup();
    mount();
    await waitFor(() => expect(rowTexts()).toEqual([
      'game:loadGame.title', 'game:loadGame.import', 'game:loadGame.deleteSaveNamed', 'game:loadGame.folderSaves',
    ]));
    expect(within(document.querySelector('[data-row="game:loadGame.import"]')!).getByLabelText('1 pending correction')).toHaveTextContent('1');

    await user.click(screen.getByRole('checkbox', { name: 'Has Corrections' }));
    await waitFor(() => expect(rowTexts()).toEqual(['game:loadGame.import']));
    expect(server.calls.at(-1)?.path).toContain('pending=true');

    await user.click(screen.getByRole('checkbox', { name: 'Has Corrections' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search Text or Key' }), 'delete');
    await waitFor(() => expect(rowTexts()).toEqual(['game:loadGame.deleteSaveNamed']));
    expect(server.calls.at(-1)?.path).toContain('q=delete');
  });

  it('repeats the failed request on Try Again, so a failed filter change never mixes two lists', async () => {
    const user = userEvent.setup();
    let down = true;
    server.override(({ path }) => (down && path.includes('pending=true') ? { status: 503, body: { error: 'Catalog is closed' } } : undefined));
    mount();
    await waitFor(() => expect(rowTexts()).toHaveLength(4));

    await user.click(screen.getByRole('checkbox', { name: 'Has Corrections' }));
    await user.click(await screen.findByRole('button', { name: 'Try Again' }));
    expect(server.calls.at(-1)?.path).not.toContain('offset=');
    down = false;
    await user.click(await screen.findByRole('button', { name: 'Try Again' }));
    await waitFor(() => expect(rowTexts()).toEqual(['game:loadGame.import']));
  });

  it('offers the state filter only for a language that is not the source', async () => {
    const user = userEvent.setup();
    mount();
    await waitFor(() => expect(rowTexts()).toHaveLength(4));
    expect(screen.queryByRole('combobox', { name: 'State' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Language' })).toBeNull();
    cleanup();

    server.state.languages.push({ language: 'qaa', source: false, draft: true, reviewedShare: 0.5 });
    server.state.rows = [
      englishRow('loadGame.title', 'Load Game', { current: { text: 'Lôàd Gàmé' }, state: 'draft' }),
      englishRow('loadGame.import', 'Import', { current: { text: 'Ìmpört' }, state: 'reviewed' }),
    ];
    mount();
    await user.click(await screen.findByRole('combobox', { name: 'Language' }));
    await user.click(await screen.findByRole('option', { name: 'qaa' }));
    await user.click(await screen.findByRole('combobox', { name: 'State' }));
    await user.click(await screen.findByRole('option', { name: 'AI Draft' }));

    await waitFor(() => expect(rowTexts()).toEqual(['game:loadGame.title']));
    expect(server.calls.at(-1)?.path).toMatch(/^\/translations\/qaa\/strings\?state=draft/);
  });

  it('shows one input per plural form', async () => {
    const user = userEvent.setup();
    mount();
    await pick(user, '\\{\\{count\\}\\} save');
    expect(screen.getByRole('textbox', { name: 'One' })).toHaveValue('{{count}} save');
    expect(screen.getByRole('textbox', { name: 'Other' })).toHaveValue('{{count}} saves');
    expect(screen.queryByRole('textbox', { name: 'Your Text' })).toBeNull();
  });

  it('keeps one layout for a string with no corrections, with several, and with an older English line', async () => {
    const user = userEvent.setup();
    server.state.corrections.set('game:loadGame.title', [
      otherCorrection('c2', 'Load a Game', { votes: 3 }),
      otherCorrection('c3', 'Open a Game', { olderEnglish: true, writtenAgainst: { text: 'Load Saved Game' } }),
    ]);
    mount();

    /** The pane's sections in order, with the corrections box's own classes. */
    const layout = () => {
      const pane = document.querySelector('[data-string-detail]')!;
      const marks = [...pane.querySelectorAll('[data-terms], [data-outcome], [data-others]')]
        .map((element) => [...element.attributes].find((attribute) => attribute.name.startsWith('data-'))!.name);
      return { marks, box: pane.querySelector('[data-others]')!.className };
    };

    await pick(user, 'Delete save');
    const none = layout();
    await pick(user, 'Load Game');
    await screen.findByText('Written for older English:');
    const several = layout();
    expect(screen.getByText('Load Saved Game')).toBeInTheDocument();

    expect(none.marks).toEqual(['data-terms', 'data-outcome', 'data-others']);
    expect(several).toEqual(none);
  });
});

describe('the steps before a send', () => {
  it('asks a signed-out person to sign in and sends nothing', async () => {
    const user = userEvent.setup();
    mount();
    await sendOn(user, 'Load Game');

    expect(await screen.findByText('Sign in to send a correction.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(onSignIn).toHaveBeenCalledTimes(1);
    expect(server.callsTo('POST', '/translations/corrections')).toEqual([]);
  });

  it('shows the agreement to a person with no acceptance, then sends with no second prompt', async () => {
    const user = userEvent.setup();
    signIn();
    mount();
    await sendOn(user, 'Load Game');

    const step = await screen.findByText('Read the agreement and accept it before your first correction.');
    expect(within(step.closest('section')!).getByRole('link', { name: 'license' })).toHaveAttribute('href', LICENSE_URL);
    expect(server.callsTo('POST', '/translations/corrections')).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(await screen.findByText('Correction sent.')).toBeInTheDocument();
    expect(server.callsTo('POST', '/translations/agreement/accept').map((call) => call.body)).toEqual([{ version: 2, bodyHash: 'hash-2' }]);
    expect(server.callsTo('POST', '/translations/corrections').map((call) => call.body)).toEqual([
      { language: 'en', namespace: 'game', key: 'loadGame.title', text: 'Load Game now' },
    ]);

    await sendOn(user, 'Import');
    await waitFor(() => expect(server.callsTo('POST', '/translations/corrections')).toHaveLength(2));
    expect(screen.queryByText('Read the agreement and accept it before your first correction.')).toBeNull();
    expect(server.callsTo('GET', '/translations/agreement')).toHaveLength(1);
  });

  it('asks for the Privacy Policy first and the agreement after it', async () => {
    const user = userEvent.setup();
    signIn();
    server.state.policy = { title: 'Privacy Policy', body: 'We keep what you send.', enabled: true, accepted: false } as never;
    mount();
    await sendOn(user, 'Load Game');

    expect(await screen.findByText('Accept the Privacy Policy to continue.')).toBeInTheDocument();
    expect(screen.getByText('We keep what you send.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(await screen.findByText('Read the agreement and accept it before your first correction.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(await screen.findByText('Correction sent.')).toBeInTheDocument();
    expect(server.callsTo('POST', '/policies/privacy-policy/accept')).toHaveLength(1);
  });

  it('shows the new text when the agreement changed since it was read, and sends nothing until it is accepted', async () => {
    const user = userEvent.setup();
    signIn();
    mount();
    await sendOn(user, 'Load Game');
    await screen.findByText('Read the agreement and accept it before your first correction.');

    server.state.agreement = { ...server.state.agreement, body: '# Agreement\n\nThe new text.', bodyHash: 'hash-3' };
    server.override(({ method, path, body }) => (method === 'POST' && path === '/translations/agreement/accept' && (body as { bodyHash: string }).bodyHash !== 'hash-3'
      ? refusal(409, 'AGREEMENT_TEXT_CHANGED', { version: 2 }) : undefined));
    await user.click(screen.getByRole('button', { name: 'Accept' }));

    expect(await screen.findByText('The agreement changed. Read the new text, then accept it.')).toBeInTheDocument();
    expect(screen.getByText('The new text.')).toBeInTheDocument();
    expect(server.callsTo('POST', '/translations/corrections')).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(await screen.findByText('Correction sent.')).toBeInTheDocument();
  });

  it('tries a send again once after an agreement refusal, then shows the refusal', async () => {
    const user = userEvent.setup();
    signIn();
    server.state.agreement = { ...server.state.agreement, acceptance: { version: 2, acceptedAt: '2026-12-01T00:00:00.000Z' } };
    // The read says the agreement is accepted, and the send says it is not.
    server.override(({ method, path }) => (method === 'POST' && path === '/translations/corrections'
      ? refusal(403, 'AGREEMENT_REQUIRED', { version: 2 }) : undefined));
    mount();
    await sendOn(user, 'Load Game');

    expect(await screen.findByRole('alert')).toHaveTextContent('Accept the contributor agreement before you send text.');
    expect(server.callsTo('POST', '/translations/corrections')).toHaveLength(2);
  });

  it('in the app, leaves a Privacy Policy refusal to the app’s own prompt, one prompt per refusal', async () => {
    const user = userEvent.setup();
    signIn();
    server.state.agreement = { ...server.state.agreement, acceptance: { version: 2, acceptedAt: '2026-12-01T00:00:00.000Z' } };
    server.state.policy = { title: 'Privacy Policy', body: 'Version one.', enabled: true, accepted: false } as never;
    const appPrompt = vi.fn();
    const unwatch = watchRefusals(AuthService.API_URL, 'PRIVACY_REQUIRED', appPrompt);
    try {
      mount(true);
      await sendOn(user, 'Load Game');
      // The flow reads the policy first, so the server refuses nothing and only this step shows.
      await screen.findByText('Accept the Privacy Policy to continue.');
      expect(appPrompt).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: 'Accept' }));
      await screen.findByText('Correction sent.');

      // A new policy version after this session passed the step: the server refuses the send.
      server.state.policy = { title: 'Privacy Policy', body: 'Version two.', enabled: true, accepted: false } as never;
      await sendOn(user, 'Import');
      await waitFor(() => expect(appPrompt).toHaveBeenCalledTimes(1));
      expect(screen.queryByText('Accept the Privacy Policy to continue.')).toBeNull();
      // The refused send says so, so the person knows to send it again after the app's prompt.
      expect(await screen.findByRole('alert')).toHaveTextContent('Refused: PRIVACY_REQUIRED');
      expect(server.callsTo('POST', '/translations/corrections')).toHaveLength(2);
    } finally {
      unwatch();
    }
  });

  it('on the site, answers a Privacy Policy refusal with its own policy step', async () => {
    const user = userEvent.setup();
    signIn();
    server.state.agreement = { ...server.state.agreement, acceptance: { version: 2, acceptedAt: '2026-12-01T00:00:00.000Z' } };
    mount(false);
    await sendOn(user, 'Load Game');
    await screen.findByText('Correction sent.');

    server.state.policy = { title: 'Privacy Policy', body: 'Version two.', enabled: true, accepted: false } as never;
    await sendOn(user, 'Import');
    expect(await screen.findByText('Accept the Privacy Policy to continue.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(server.callsTo('POST', '/translations/corrections')).toHaveLength(3));
  });
});

describe('a refused send', () => {
  beforeEach(() => {
    signIn();
    server.state.agreement = { ...server.state.agreement, acceptance: { version: 2, acceptedAt: '2026-12-01T00:00:00.000Z' } };
  });

  it.each([
    [refusal(400, 'CORRECTION_PLACEHOLDER_MISSING', { placeholder: '{{name}}' }), 'The text must keep {{name}} from the English text.'],
    [refusal(400, 'CORRECTION_FORM_MISSING', { form: 'few' }), 'Write the "few" form.'],
    [refusal(429, 'CORRECTION_RATE_LIMITED'), 'Too many corrections at once. Try again later.'],
    [{ status: 403, body: { success: false, code: 'ADDRESS_BLOCKED', until: null, error: 'Refused: ADDRESS_BLOCKED' } }, 'Some actions from your network are paused. Try again later.'],
  ])('shows its catalog sentence with its value (%#)', async (reply, sentence) => {
    const user = userEvent.setup();
    server.override(({ method, path }) => (method === 'POST' && path === '/translations/corrections' ? reply : undefined));
    mount();
    await sendOn(user, 'Delete save');
    expect(await screen.findByRole('alert')).toHaveTextContent(sentence);
  });

  it('offers to replace the person’s pending correction, says its votes stay behind, and withdraws before it sends', async () => {
    const user = userEvent.setup();
    server.state.corrections.set('game:loadGame.import', [otherCorrection('c9', 'Import a Save', { votes: 2, mine: true })]);
    server.override(({ method, path }) => (method === 'POST' && path === '/translations/corrections' && server.state.corrections.get('game:loadGame.import')!.length > 0
      ? refusal(409, 'CORRECTION_ALREADY_PENDING', { correctionId: 'c9' }) : undefined));
    mount();
    await sendOn(user, 'Import');

    expect(await screen.findByText(/You already have a pending correction for this text\. Its 2 votes don't move to the new text\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Replace It' }));
    expect(await screen.findByText('Correction sent.')).toBeInTheDocument();
    const order = server.calls.filter((call) => call.method === 'POST' && call.path.startsWith('/translations/corrections')).map((call) => call.path);
    expect(order).toEqual(['/translations/corrections', '/translations/corrections/c9/withdraw', '/translations/corrections']);
  });

  it('shows the accepted text of the next release, and offers no vote when the send equals it', async () => {
    const user = userEvent.setup();
    server.state.accepted.set('game:loadGame.title', { text: 'Load a Game' });
    server.override(({ method, path }) => (method === 'POST' && path === '/translations/corrections'
      ? refusal(409, 'CORRECTION_DUPLICATE', { correctionId: 'accepted-1' }) : undefined));
    mount();
    await pick(user, 'Load Game');
    expect(await screen.findByText('Load a Game')).toBeInTheDocument();
    expect(screen.getByText('Next release:')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Your Text' }), ' now');
    await user.click(screen.getByRole('button', { name: 'Send Correction' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This text is already accepted. It comes with the next release.');
    expect(screen.queryByRole('button', { name: 'Vote for It' })).toBeNull();
  });

  it('offers the vote when another person sent the same text', async () => {
    const user = userEvent.setup();
    server.override(({ method, path }) => (method === 'POST' && path === '/translations/corrections'
      ? refusal(409, 'CORRECTION_DUPLICATE', { correctionId: 'c1' }) : undefined));
    mount();
    await sendOn(user, 'Import');

    await user.click(await screen.findByRole('button', { name: 'Vote for It' }));
    await waitFor(() => expect(server.callsTo('PUT', '/translations/corrections/c1/vote').map((call) => call.body)).toEqual([{ voted: true }]));
    expect(screen.getByRole('button', { name: 'Vote for this correction, 3 votes' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('the vote button', () => {
  it('changes the count and its state, takes the vote back on a second click, and is off on your own correction', async () => {
    const user = userEvent.setup();
    signIn();
    server.state.corrections.set('game:loadGame.import', [
      otherCorrection('c1', 'Import a Save', { votes: 2 }),
      otherCorrection('c2', 'Bring In', { votes: 1, mine: true }),
    ]);
    mount();
    await pick(user, 'Import');

    const vote = await screen.findByRole('button', { name: 'Vote for this correction, 2 votes' });
    expect(vote).toHaveAttribute('aria-pressed', 'false');
    await user.click(vote);
    const voted = await screen.findByRole('button', { name: 'Vote for this correction, 3 votes' });
    expect(voted).toHaveAttribute('aria-pressed', 'true');
    await user.click(voted);
    expect(await screen.findByRole('button', { name: 'Vote for this correction, 2 votes' })).toHaveAttribute('aria-pressed', 'false');
    expect(server.callsTo('PUT', '/translations/corrections/c1/vote').map((call) => call.body)).toEqual([{ voted: true }, { voted: false }]);

    expect(screen.getByRole('button', { name: 'Vote for this correction, 1 vote' })).toBeDisabled();
  });

  it('keeps the person’s text and says the earlier correction was withdrawn when the send after a Replace fails', async () => {
    const user = userEvent.setup();
    signIn();
    server.state.agreement = { ...server.state.agreement, acceptance: { version: 2, acceptedAt: '2026-12-01T00:00:00.000Z' } };
    server.state.corrections.set('game:loadGame.import', [otherCorrection('c9', 'Import a Save', { mine: true })]);
    let sends = 0;
    server.override(({ method, path }) => {
      if (method !== 'POST' || path !== '/translations/corrections') return undefined;
      sends += 1;
      return sends === 1 ? refusal(409, 'CORRECTION_ALREADY_PENDING', { correctionId: 'c9' }) : refusal(429, 'CORRECTION_RATE_LIMITED');
    });
    mount();
    await sendOn(user, 'Import');
    await user.click(await screen.findByRole('button', { name: 'Replace It' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Replace withdrew your earlier correction and could not send the new one. Too many corrections at once. Try again later.',
    );
    expect(screen.getByRole('textbox', { name: 'Your Text' })).toHaveValue('Import now');
    expect(server.callsTo('POST', '/translations/corrections/c9/withdraw')).toHaveLength(1);
  });

  it('keeps the vote offer when the text after a Replace equals another person’s, and says the earlier one was withdrawn', async () => {
    const user = userEvent.setup();
    signIn();
    server.state.agreement = { ...server.state.agreement, acceptance: { version: 2, acceptedAt: '2026-12-01T00:00:00.000Z' } };
    server.state.corrections.set('game:loadGame.import', [
      otherCorrection('c9', 'Import a Save', { mine: true }), otherCorrection('c2', 'Import now'),
    ]);
    let sends = 0;
    server.override(({ method, path }) => {
      if (method !== 'POST' || path !== '/translations/corrections') return undefined;
      sends += 1;
      return sends === 1 ? refusal(409, 'CORRECTION_ALREADY_PENDING', { correctionId: 'c9' }) : refusal(409, 'CORRECTION_DUPLICATE', { correctionId: 'c2' });
    });
    mount();
    await sendOn(user, 'Import');
    await user.click(await screen.findByRole('button', { name: 'Replace It' }));

    expect(await screen.findByText('Replace withdrew your earlier correction. Someone already sent this text.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vote for It' })).toBeInTheDocument();
  });

  it('forgets a Replace that a step stopped, so a later plain send shows its own refusal, and the list drops the withdrawn one', async () => {
    const user = userEvent.setup();
    signIn();
    server.state.agreement = { ...server.state.agreement, acceptance: { version: 2, acceptedAt: '2026-12-01T00:00:00.000Z' } };
    server.state.corrections.set('game:loadGame.import', [otherCorrection('c9', 'Import a Save', { mine: true })]);
    let sends = 0;
    server.override(({ method, path }) => {
      if (method !== 'POST' || path !== '/translations/corrections') return undefined;
      sends += 1;
      if (sends === 1) return refusal(409, 'CORRECTION_ALREADY_PENDING', { correctionId: 'c9' });
      if (sends === 2) {
        // The agreement changed since it was read, so the send stops at the agreement step.
        server.state.agreement = { ...server.state.agreement, acceptance: null };
        return refusal(403, 'AGREEMENT_REQUIRED', { version: 2 });
      }
      return refusal(429, 'CORRECTION_RATE_LIMITED');
    });
    mount();
    await sendOn(user, 'Import');
    await user.click(await screen.findByRole('button', { name: 'Replace It' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(within(document.querySelector<HTMLElement>('[data-others]')!).queryByText('Import a Save')).toBeNull());

    server.state.agreement = { ...server.state.agreement, acceptance: { version: 2, acceptedAt: '2026-12-05T00:00:00.000Z' } };
    await user.click(screen.getByRole('button', { name: 'Send Correction' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/^Too many corrections at once\. Try again later\.$/);
  });

  it('shows a blocked person the block refusal in words', async () => {
    const user = userEvent.setup();
    signIn();
    server.state.agreement = { ...server.state.agreement, acceptance: { version: 2, acceptedAt: '2026-12-01T00:00:00.000Z' } };
    server.state.callerBlocked = true;
    mount();
    await sendOn(user, 'Load Game');
    expect(await screen.findByRole('alert')).toHaveTextContent('You can no longer send corrections.');
  });

  it('keeps the state filter’s box on the source language once there is a language to pick, so a language choice adds no control', async () => {
    const user = userEvent.setup();
    server.state.languages.push({ language: 'qaa', source: false, draft: true, reviewedShare: 0.5 });
    const controls = () => [...document.querySelector('[data-filters]')!.children].map((child) =>
      child.hasAttribute('data-state-filter') ? `state:${child.classList.contains('invisible') ? 'hidden' : 'shown'}` : child.tagName);
    mount();
    await waitFor(() => expect(rowTexts()).toHaveLength(4));
    const onSource = controls();
    expect(onSource).toContain('state:hidden');
    expect(screen.getByRole('combobox', { name: 'State' })).toBeDisabled();

    await user.click(screen.getByRole('combobox', { name: 'Language' }));
    await user.click(await screen.findByRole('option', { name: 'qaa' }));
    await waitFor(() => expect(controls()).toContain('state:shown'));
    expect(controls().map((control) => control.replace('shown', 'hidden'))).toEqual(onSource);
  });
});
