// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENGLISH, i18n } from '@/i18n/instance';
import { applyRootLanguage, setUiLanguage } from '@/i18n/uiLanguage';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import AuthService from './AuthService';

const res = (body: unknown, ok = true, status = 200): Response =>
  ({ ok, status, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response);

const shipped = [ENGLISH, TEST_LANGUAGE];

/** Every language report the stubbed network received, as parsed bodies. */
function reports(): { language: string }[] {
  return vi.mocked(fetch).mock.calls
    .filter(([url, init]) => String(url).endsWith('/users/me/language') && init?.method === 'PUT')
    .map(([, init]) => JSON.parse(String(init?.body)));
}

/** Lets fire-and-forget reports settle. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

beforeEach(async () => {
  localStorage.clear();
  AuthService.logout();
  vi.stubGlobal('fetch', vi.fn(async () => res({})));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
  await setUiLanguage(null, shipped);
  vi.mocked(fetch).mockClear();
});
afterEach(async () => {
  AuthService.logout();
  localStorage.clear();
  await i18n.changeLanguage(ENGLISH);
  applyRootLanguage(ENGLISH);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('reporting the UI Language to the account', () => {
  it('reports the applied language at sign-in', async () => {
    await setUiLanguage(TEST_LANGUAGE, shipped);
    vi.mocked(fetch).mockClear();
    vi.mocked(fetch).mockResolvedValue(res({ token: 'tok', user: { username: 'bob' } }));
    await AuthService.login('bob', 'pw');
    await settle();
    expect(reports()).toEqual([{ language: TEST_LANGUAGE }]);
  });

  it('reports at registration', async () => {
    vi.mocked(fetch).mockResolvedValue(res({ token: 'tok', user: { username: 'bobby' } }));
    await AuthService.register('bobby', 'password');
    await settle();
    expect(reports()).toEqual([{ language: ENGLISH }]);
  });

  it('reports on a language change while signed in, with the token', async () => {
    vi.mocked(fetch).mockResolvedValue(res({ token: 'tok', user: { username: 'bob' } }));
    await AuthService.login('bob', 'pw');
    await settle();
    vi.mocked(fetch).mockClear();
    await setUiLanguage(TEST_LANGUAGE, shipped);
    await settle();
    expect(reports()).toEqual([{ language: TEST_LANGUAGE }]);
    expect(vi.mocked(fetch).mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer tok' });
  });

  it('sends nothing while signed out', async () => {
    await setUiLanguage(TEST_LANGUAGE, shipped);
    await settle();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps the change and shows no error when the report fails', async () => {
    vi.mocked(fetch).mockResolvedValue(res({ token: 'tok', user: { username: 'bob' } }));
    await AuthService.login('bob', 'pw');
    await settle();
    vi.mocked(fetch).mockRejectedValue(new TypeError('offline'));
    await expect(setUiLanguage(TEST_LANGUAGE, shipped)).resolves.toBe(TEST_LANGUAGE);
    await settle();
    await expect(AuthService.reportUiLanguage(TEST_LANGUAGE)).resolves.toBeUndefined();
    expect(i18n.language).toBe(TEST_LANGUAGE);
    expect(console.error).not.toHaveBeenCalled();
  });

  it('keeps the sign-in when the report is refused', async () => {
    vi.mocked(fetch).mockImplementation(async (url) => (String(url).endsWith('/users/me/language')
      ? res({ message: 'no' }, false, 400)
      : res({ token: 'tok', user: { username: 'bob' } })));
    await expect(AuthService.login('bob', 'pw')).resolves.toEqual({ deletionCancelled: false });
    await settle();
    expect(AuthService.isAuthenticated()).toBe(true);
  });
});

describe('a restored session', () => {
  const restore = (language: string | null) => {
    localStorage.setItem('authToken', 'tok');
    AuthService.token = 'tok';
    vi.mocked(fetch).mockImplementation(async (url) => (String(url).endsWith('/auth/me')
      ? res({ user: { username: 'bob', language } })
      : res({})));
  };

  it('reports when the account holds no language', async () => {
    restore(null);
    await AuthService.fetchUserProfile();
    await settle();
    expect(reports()).toEqual([{ language: ENGLISH }]);
  });

  it('reports when the account holds a different language', async () => {
    restore(TEST_LANGUAGE);
    await AuthService.fetchUserProfile();
    await settle();
    expect(reports()).toEqual([{ language: ENGLISH }]);
  });

  it('sends nothing when the account already holds the applied language', async () => {
    restore(ENGLISH);
    await AuthService.fetchUserProfile();
    await settle();
    expect(reports()).toEqual([]);
  });
});
