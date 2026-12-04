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
