import { describe, it, expect } from 'vitest';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { responseError } from './responseError';

const failed = (body: unknown): Response =>
  ({ ok: false, status: 400, statusText: 'Bad Request', url: 'https://api.test/x', text: async () => JSON.stringify(body) } as unknown as Response);

describe('responseError reasons', () => {
  it('reads the reason from an errors array', async () => {
    const error = await responseError(failed({ errors: [{ msg: 'Thumbnail is required' }] }), 'Failed to publish');
    expect(error.message).toBe('Thumbnail is required');
  });

  it('shows several reasons together', async () => {
    const error = await responseError(
      failed({ errors: [{ msg: 'Thumbnail is required' }, { msg: 'Name is too short' }] }),
      'Failed to publish',
    );
    expect(error.message).toContain('Thumbnail is required');
    expect(error.message).toContain('Name is too short');
  });

  it('keeps error and message ahead of the array', async () => {
    expect((await responseError(failed({ error: 'Nope', errors: [{ msg: 'Other' }] }), 'Fallback')).message).toBe('Nope');
    expect((await responseError(failed({ message: 'Said so' }), 'Fallback', ['message'])).message).toBe('Said so');
  });

  it('keeps the fallback for an empty array or entries without a msg', async () => {
    expect((await responseError(failed({ errors: [] }), 'Fallback')).message).toBe('Fallback');
    expect((await responseError(failed({ errors: [{}, 'x', null] }), 'Fallback')).message).toBe('Fallback');
  });
});

// The proof codes as the server sends them.
const changePasswordBody = (params: unknown = { count: 6 }) =>
  ({ error: 'New password must be at least 6 characters long', code: 'NEW_PASSWORD_TOO_SHORT', params });
const registerItem = (params: unknown = { count: 6 }) =>
  ({ msg: 'Password must be at least 6 characters long', code: 'PASSWORD_TOO_SHORT', params });

describe('coded errors', () => {
  it('gives the catalog sentence for each proof code, equal to the server sentence in English', async () => {
    expect((await responseError(failed(changePasswordBody()), 'Fallback')).message)
      .toBe('New password must be at least 6 characters long');
    expect((await responseError(failed({ errors: [registerItem()] }), 'Fallback')).message)
      .toBe('Password must be at least 6 characters long');
  });

  it('gives the catalog sentence in the test-only language, with the value filled in', async () => {
    await i18n.changeLanguage(TEST_LANGUAGE);
    expect((await responseError(failed(changePasswordBody({ count: 8 })), 'Fallback')).message)
      .toBe('Ñéŵ þáššŵöŕð ḿûšţ ƀé áţ ļéášţ 8 çĥáŕáçţéŕš ļöñĝ');
    expect((await responseError(failed({ errors: [registerItem({ count: 8 })] }), 'Fallback')).message)
      .toBe('Þáššŵöŕð ḿûšţ ƀé áţ ļéášţ 8 çĥáŕáçţéŕš ļöñĝ');
  });

  it('uses the plural form the value needs', async () => {
    expect((await responseError(failed(changePasswordBody({ count: 1 })), 'Fallback')).message)
      .toBe('New password must be at least 1 character long');
  });

  it('gives the server sentence for a code the catalog does not hold', async () => {
    await i18n.changeLanguage(TEST_LANGUAGE);
    expect((await responseError(failed({ error: 'Name is taken', code: 'USERNAME_TAKEN', params: {} }), 'Fallback')).message)
      .toBe('Name is taken');
    expect((await responseError(failed({ error: 'Nope', code: 'constructor', params: { count: 6 } }), 'Fallback')).message)
      .toBe('Nope');
    expect((await responseError(failed({ error: 'Over the limit', code: 'quota_exceeded' }), 'Fallback')).message)
      .toBe('Over the limit');
  });

  it('gives the same text as before when no code is sent, for each field the module reads', async () => {
    await i18n.changeLanguage(TEST_LANGUAGE);
    expect((await responseError(failed({ error: 'New password must be at least 6 characters long' }), 'Fallback')).message)
      .toBe('New password must be at least 6 characters long');
    expect((await responseError(failed({ message: 'Said so' }), 'Fallback', ['message'])).message).toBe('Said so');
    expect((await responseError(failed({ errors: [{ msg: 'Password must be at least 6 characters long.' }] }), 'Fallback')).message)
      .toBe('Password must be at least 6 characters long');
  });

  it('translates each validation item that has a code and keeps the msg of one without', async () => {
    await i18n.changeLanguage(TEST_LANGUAGE);
    const error = await responseError(failed({ errors: [{ msg: 'Username is required' }, registerItem()] }), 'Fallback');
    expect(error.message).toBe('Username is required. Þáššŵöŕð ḿûšţ ƀé áţ ļéášţ 6 çĥáŕáçţéŕš ļöñĝ');
  });

  it('gives the server sentence when params lack a value or carry the wrong type', async () => {
    await i18n.changeLanguage(TEST_LANGUAGE);
    for (const params of [undefined, null, {}, { count: '6' }, { count: Number.NaN }, { total: 6 }]) {
      // Spread, not the helpers' argument: a default would replace `undefined` with a full `params`.
      expect((await responseError(failed({ ...changePasswordBody(), params }), 'Fallback')).message)
        .toBe('New password must be at least 6 characters long');
      expect((await responseError(failed({ errors: [{ ...registerItem(), params }] }), 'Fallback')).message)
        .toBe('Password must be at least 6 characters long');
    }
  });

  it('falls back as before when a known code lacks its value and the server sent no sentence', async () => {
    expect((await responseError(failed({ code: 'NEW_PASSWORD_TOO_SHORT', params: {} }), 'Fallback')).message).toBe('Fallback');
  });
});

// The translation routes' codes, each with the values its server sentence names.
const CORRECTION_CODES: [code: string, params: Record<string, unknown> | undefined, sentence: string][] = [
  ['ADDRESS_BLOCKED', undefined, 'Some actions from your network are paused. Try again later.'],
  ['TRANSLATION_LANGUAGE_UNKNOWN', { language: 'zz' }, 'There is no translation language "zz".'],
  ['TRANSLATION_STRING_UNKNOWN', { namespace: 'game', key: 'loadGame.title' }, 'There is no text game:loadGame.title.'],
  ['TRANSLATION_STATE_INVALID', { state: 'odd' }, '"odd" is not a string state.'],
  ['CORRECTION_ALREADY_PENDING', { correctionId: 'c1' }, 'You already have a pending correction for this text. Withdraw it to send another.'],
  ['CORRECTION_NOTE_INVALID', {}, 'The note must be text.'],
  ['CORRECTION_NOTE_TOO_LONG', { count: 500 }, 'The note can be at most 500 characters.'],
  ['CORRECTION_TEXT_REQUIRED', {}, 'Write the corrected text.'],
  ['CORRECTION_FORMS_REQUIRED', {}, 'Write the text for each plural form.'],
  ['CORRECTION_UNKNOWN_FORM', { form: 'two' }, 'This language has no "two" form.'],
  ['CORRECTION_FORM_MISSING', { form: 'few' }, 'Write the "few" form.'],
  ['CORRECTION_TOO_LONG', { count: 2000 }, 'The text can be at most 2,000 characters.'],
  ['CORRECTION_PLACEHOLDER_MISSING', { placeholder: '{{name}}' }, 'The text must keep {{name}} from the English text.'],
  ['CORRECTION_FORM_PLACEHOLDER_MISSING', { placeholder: '<guide>', form: 'one' }, 'The "one" form must keep <guide> from the English text.'],
  ['CORRECTION_UNCHANGED', {}, 'The text is the same as the current text.'],
  ['CORRECTION_DUPLICATE', { correctionId: 'c1' }, 'This text was already sent.'],
  ['CORRECTION_RATE_LIMITED', {}, 'Too many corrections at once. Try again later.'],
  ['CORRECTION_NOT_FOUND', {}, 'No correction with that id.'],
  ['CORRECTION_NOT_YOURS', {}, 'Only the author can withdraw a correction.'],
  ['CORRECTION_NOT_PENDING', { status: 'accepted' }, 'The correction is accepted, not pending.'],
  ['CORRECTION_VOTE_INVALID', {}, 'Send voted as true or false.'],
  ['CORRECTION_OWN_VOTE', {}, 'You cannot vote for your own correction.'],
  ['CORRECTION_VOTE_RATE_LIMITED', {}, 'Too many votes at once. Try again later.'],
  ['AGREEMENT_REQUIRED', { version: 2 }, 'Accept the contributor agreement before you send text.'],
  ['AGREEMENT_VERSION_OUTDATED', { version: 3 }, 'The contributor agreement is at version 3. Read it again to accept.'],
  ['AGREEMENT_TEXT_CHANGED', { version: 3 }, 'The text of the contributor agreement changed. Read it again to accept.'],
  ['REVIEWER_REQUIRED', { language: 'en' }, 'Not a reviewer of this language.'],
  ['REVIEWER_ACCOUNT_UNKNOWN', { userId: 'u9' }, 'No account with that id.'],
  ['STRING_ALREADY_ACCEPTED', { correctionId: 'c1', decisionId: 'd1' }, 'This text already has an accepted correction.'],
  ['STRING_NOT_REVIEWABLE', { state: 'source' }, 'Only a draft or a text marked for review can be confirmed.'],
  ['STRING_NOTHING_PENDING', {}, 'This text has no pending correction.'],
  ['DECISION_REASON_REQUIRED', {}, 'Give a reason for the decline.'],
  ['DECISION_REASON_INVALID', {}, 'The reason must be text.'],
  ['DECISION_REASON_TOO_LONG', { count: 500 }, 'The reason can be at most 500 characters.'],
  ['DECISION_NOT_FOUND', {}, 'No decision with that id.'],
  ['DECISION_SHIPPED', {}, 'This decision is in a release already.'],
  ['DECISION_NOT_YOURS', {}, "This decision is another reviewer's."],
  ['CORRECTION_BLOCKED', {}, 'You can no longer send corrections.'],
  ['FLAG_SELF', {}, 'You cannot flag yourself.'],
  ['FLAG_ACCOUNT_UNKNOWN', { userId: 'u9' }, 'No account with that id.'],
  ['FLAG_NO_CORRECTION', { userId: 'u9', language: 'en' }, 'This person sent no correction in this language.'],
  ['BLOCK_ACCOUNT_UNKNOWN', { userId: 'u9' }, 'No account with that id.'],
  ['CREDIT_CHOICE_INVALID', {}, 'Send show as true or false.'],
];

describe('the translation codes', () => {
  it.each(CORRECTION_CODES)('%s reads as its catalog sentence with its values', async (code, params, sentence) => {
    // The server's own sentence is replaced, so only the catalog can give the expected text.
    const body = { success: false, code, error: 'server words', ...(params ? { params } : {}) };
    expect((await responseError(failed(body), 'Fallback')).message).toBe(sentence);
  });

  it('keeps a value as written in the test language', async () => {
    await i18n.changeLanguage(TEST_LANGUAGE);
    const body = { code: 'CORRECTION_PLACEHOLDER_MISSING', error: 'server words', params: { placeholder: '{{name}}' } };
    const message = (await responseError(failed(body), 'Fallback')).message;
    expect(message).toContain('{{name}}');
    expect(message).not.toBe('The text must keep {{name}} from the English text.');
  });

  it('keeps the server’s sentence when a code that needs a value arrives without params', async () => {
    expect((await responseError(failed({ code: 'CORRECTION_FORM_MISSING', error: 'server words' }), 'Fallback')).message).toBe('server words');
  });
});
