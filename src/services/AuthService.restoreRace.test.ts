// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENGLISH, i18n } from '@/i18n/instance';
import { appliedUiLanguage, applyRootLanguage, applyUiLanguage, forgetAppliedUiLanguageForTests, SAVED_UI_LANGUAGE_KEY } from '@/i18n/uiLanguage';
import { LANGUAGE_HEADER, watchClientVersion } from '@/lib/clientIdentity';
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

/** Starts the first apply of the saved test language, with its catalog held until `release` runs. */
function startHeldApply(): { applying: Promise<string>; release: () => void } {
  localStorage.setItem(SAVED_UI_LANGUAGE_KEY, TEST_LANGUAGE);
  const change = i18n.changeLanguage.bind(i18n);
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  vi.spyOn(i18n, 'changeLanguage').mockImplementationOnce(async (language) => { await held; return change(language); });
  return { applying: applyUiLanguage(shipped), release };
}

function signedInSession(language: string | null) {
  localStorage.setItem('authToken', 'tok');
  AuthService.token = 'tok';
  vi.mocked(fetch).mockImplementation(async (url) => (String(url).endsWith('/auth/me')
    ? res({ user: { username: 'bob', language } })
    : res({ token: 'tok', user: { username: 'bob' } })));
}

beforeEach(() => {
  localStorage.clear();
  AuthService.logout();
  forgetAppliedUiLanguageForTests();
  vi.stubGlobal('fetch', vi.fn(async () => res({})));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
});
afterEach(async () => {
  AuthService.logout();
  localStorage.clear();
  await i18n.changeLanguage(ENGLISH);
  applyRootLanguage(ENGLISH);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a profile reply that beats the first UI Language', () => {
  it('reports nothing for an account that holds the picked language', async () => {
    const { applying, release } = startHeldApply();
    signedInSession(TEST_LANGUAGE);
    await AuthService.fetchUserProfile();
    await settle();
    expect(reports()).toEqual([]);
    release();
    await applying;
    await settle();
    expect(reports()).toEqual([]);
  });

  it('sends no start-language report and reports the picked one once it applies', async () => {
    const { applying, release } = startHeldApply();
    signedInSession(null);
    await AuthService.fetchUserProfile();
    await settle();
    expect(reports()).toEqual([]);
    release();
    await applying;
    await settle();
    expect(reports()).toEqual([{ language: TEST_LANGUAGE }]);
  });
});

describe('a sign-in that beats the first UI Language', () => {
  it('reports the picked language at sign-in', async () => {
    const { applying, release } = startHeldApply();
    signedInSession(null);
    await AuthService.login('bob', 'pw');
    await settle();
    expect(reports()).toEqual([]);
    release();
    await applying;
    await settle();
    expect(reports()).toEqual([{ language: TEST_LANGUAGE }]);
  });

  it('reports the picked language at registration', async () => {
    const { applying, release } = startHeldApply();
    signedInSession(null);
    await AuthService.register('bobby', 'password');
    await settle();
    expect(reports()).toEqual([]);
    release();
    await applying;
    await settle();
    expect(reports()).toEqual([{ language: TEST_LANGUAGE }]);
  });
});

describe('Accept-Language around the first UI Language', () => {
  const API = 'https://api.test';

  it('sends no override before the apply and the picked tag after it', async () => {
    const network = vi.mocked(fetch);
    /** The `Accept-Language` one stamped request to the API carried. */
    const sentLanguage = async (): Promise<string | null> => {
      network.mockClear();
      await window.fetch(`${API}/anything`);
      return new Headers(network.mock.calls[0][1]?.headers).get(LANGUAGE_HEADER);
    };
    const stop = watchClientVersion(API, () => {}, appliedUiLanguage);
    try {
      const { applying, release } = startHeldApply();
      expect(await sentLanguage()).toBeNull();
      release();
      await applying;
      expect(await sentLanguage()).toBe(TEST_LANGUAGE);
    } finally {
      stop();
    }
  });
});
