import { act, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderMainMenu } from '@/test/mainMenu';
import AuthService from '@/services/AuthService';
import { AGE_GATE_VERSION, acceptAgeGate, isAccountAgeAttested, rememberAccountAgeGate } from '@/lib/ageGate';
import { getCatalog, replaceCatalog } from '@/lib/worldCatalog';
import { getThumb, putThumb } from '@/lib/thumbnailCache';
import { getCachedImage, putCachedImage } from '@/lib/remoteImageCache';
import { serverEvent } from '@/test/serverEvents';

/**
 * The age gate, observed at the one boundary that matters: what leaves the client, and what the player
 * is shown. Every case renders the real main menu under the real providers and drives it by clicking, so
 * nothing here asserts the gate's internals — a case still passes if the flag moves house.
 *
 * The community server is answered by a stubbed `fetch` rather than by mocked services, because "no UGC
 * request leaves the client" is a claim about requests. Every call is recorded, and the load-bearing
 * assertion is that the only ones addressed at the server are the admin-authored exemptions.
 */

vi.mock('react-toastify', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn() },
  ToastContainer: () => null,
}));

const STORAGE_KEY = 'FORMAMORPH_ageGate';

/** Every URL the app asked for during a case, in order. */
let requested: string[] = [];

/** The events currently running, as `/events/active` answers. */
let running: unknown[] = [];
/** The account answer returned by the real age-gate client service. */
let accountAccepted = false;
let readAccount: () => Promise<Response>;
let failedWrites = 0;
let failedLogins = 0;
let privacyPolicy: { title: string; body: string } | null = null;
let acceptPrivacy: () => Promise<Response>;
let accountPrivacyPending = false;
let catalog: Record<string, unknown>[] = [];
/** The profile `/auth/me` answers with, when the case stored one. */
let storedProfile: { id: string; username: string } | null = null;

/** What was asked of the community server — anything else (assets, the update check) is not its business. */
const serverCalls = () => requested.filter((url) => url.startsWith(AuthService.API_URL));

/** The admin-authored exemptions: events, their prose, and the contest archive read from the same route. */
const isExempt = (url: string) => url.startsWith(`${AuthService.API_URL}/events`);
const isAcceptanceLookup = (url: string) => url.endsWith('/policies/age-gate');

const answer = (body: unknown) => new Response(JSON.stringify(body), {
  status: 200,
  headers: { 'Content-Type': 'application/json' },
});

beforeEach(() => {
  requested = [];
  running = [];
  accountAccepted = false;
  failedWrites = 0;
  failedLogins = 0;
  privacyPolicy = null;
  accountPrivacyPending = false;
  catalog = [];
  storedProfile = null;
  window.history.replaceState(null, '', '/');
  acceptPrivacy = () => Promise.resolve(answer({ success: true, accepted: true }));
  readAccount = () => Promise.resolve(answer({ accepted: accountAccepted, requiredVersion: AGE_GATE_VERSION, acceptedAt: null }));
  localStorage.clear();
  sessionStorage.clear();
  AuthService.token = null;
  AuthService.currentUser = null;

  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    requested.push(url);
    if (url.endsWith('/policies/age-gate')) {
      return readAccount();
    }
    if (url.endsWith('/policies/age-gate/accept')) {
      if (failedWrites > 0) {
        failedWrites -= 1;
        return new Response(JSON.stringify({ error: 'Could not save your answer' }), { status: 503 });
      }
      accountAccepted = true;
      return answer({ accepted: true, requiredVersion: AGE_GATE_VERSION, acceptedAt: new Date().toISOString() });
    }
    if (url.endsWith('/auth/login')) {
      if (failedLogins > 0) {
        failedLogins -= 1;
        return new Response(JSON.stringify({ message: 'Invalid credentials' }), { status: 401 });
      }
      return answer({ token: 'signed-token', user: { id: 'u1', username: 'alice' } });
    }
    if (url.endsWith('/auth/me') && storedProfile) return answer({ user: storedProfile });
    if (url.endsWith('/auth/register')) {
      return answer({ token: 'registered-token', user: { id: 'u1', username: 'alice' } });
    }
    if (url.endsWith('/policies/privacy-policy/accept')) {
      return acceptPrivacy();
    }
    if (url.endsWith('/policies/privacy-policy')) {
      return privacyPolicy
        ? answer({ privacyPolicy })
        : new Response(JSON.stringify({}), { status: 404 });
    }
    if (url.endsWith('/policies')) {
      return answer({
        uploadGate: null,
        tagNotice: null,
        privacyPolicy: accountPrivacyPending && privacyPolicy
          ? { ...privacyPolicy, tags: [], accepted: false }
          : null,
      });
    }
    if (url.startsWith(`${AuthService.API_URL}/events/active`)) return answer({ data: running });
    if (url.includes('/worlds?page=1&limit=1000&kind=')) return answer({ data: catalog });
    return answer({ data: [] });
  }));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Arrive the way a returning player does: a token already on disk, nothing else asked. */
const withStoredSession = () => {
  localStorage.setItem('authToken', 'stored-token');
  AuthService.token = 'stored-token';
};

/** A returning player whose profile is on disk too, so the device knows which account holds the token. */
const withStoredAccount = (id: string) => {
  withStoredSession();
  const user = { id, username: 'alice' };
  storedProfile = user;
  localStorage.setItem('currentUser', JSON.stringify(user));
  AuthService.currentUser = user as typeof AuthService.currentUser;
};

/** An account lookup that never answers. */
const stallAccountLookup = () => { readAccount = () => new Promise<Response>(() => {}); };

const openCommunity = () => fireEvent.click(screen.getByRole('button', { name: /Community Creations/ }));
const gate = () => screen.queryByRole('dialog', { name: /Adult Content Ahead/ });
const browser = () => screen.queryByRole('region', { name: 'Community Creations' });

const submitLogin = () => {
  fireEvent.change(screen.getByPlaceholderText('Enter your username or email'), { target: { value: 'alice' } });
  fireEvent.change(screen.getByPlaceholderText('Enter your password'), { target: { value: 'hunter22' } });
  fireEvent.click(screen.getByRole('button', { name: 'Login' }));
};

describe('the account lookup at boot', () => {
  it('asks the server for nothing but the acceptance lookup and announcements while a held session has not answered', async () => {
    withStoredSession();
    renderMainMenu();

    await waitFor(() => expect(serverCalls().some(isAcceptanceLookup)).toBe(true));
    expect(serverCalls().filter((url) => !isExempt(url) && !isAcceptanceLookup(url))).toEqual([]);
  });

  it('holds the warning while a current account answer is loading, then restores it without a flash', async () => {
    withStoredSession();
    let resolveRead: (response: Response) => void = () => {};
    readAccount = () => new Promise<Response>((resolve) => { resolveRead = resolve; });

    renderMainMenu();

    await waitFor(() => expect(serverCalls().some(isAcceptanceLookup)).toBe(true));
    expect(gate()).not.toBeInTheDocument();
    expect(serverCalls().filter((url) => !isExempt(url) && !isAcceptanceLookup(url))).toEqual([]);

    await act(async () => resolveRead(answer({ accepted: true, requiredVersion: AGE_GATE_VERSION, acceptedAt: '2026-09-06T00:00:00.000Z' })));

    await waitFor(() => expect(gate()).not.toBeInTheDocument());
    expect(localStorage.getItem(STORAGE_KEY)).toContain(`"acceptanceVersion":${AGE_GATE_VERSION}`);
  });

  it('does not treat a historical guest answer as proof for a signed-in account', async () => {
    acceptAgeGate();
    withStoredSession();

    renderMainMenu();

    expect(await screen.findByRole('dialog', { name: /Adult Content Ahead/ })).toBeInTheDocument();
    expect(requested.some((url) => url.endsWith('/policies/age-gate/accept'))).toBe(false);
  });

  it('keeps a failed account write on screen and records the retry', async () => {
    withStoredSession();
    failedWrites = 1;

    renderMainMenu();
    fireEvent.click(await screen.findByRole('button', { name: 'Accept' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save your answer');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(accountAccepted).toBe(true));
    expect(gate()).not.toBeInTheDocument();
    expect(requested.filter((url) => url.endsWith('/policies/age-gate/accept'))).toHaveLength(2);
  });

  it('retries a failed account read and opens Community Creations that was waiting behind it', async () => {
    withStoredSession();
    let reads = 0;
    readAccount = () => {
      reads += 1;
      return reads === 1
        ? Promise.reject(new Error('Could not check your answer'))
        : Promise.resolve(answer({ accepted: true, requiredVersion: AGE_GATE_VERSION, acceptedAt: '2026-09-06T00:00:00.000Z' }));
    };

    renderMainMenu();
    openCommunity();

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not check your answer');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('region', { name: 'Community Creations' })).toBeInTheDocument();
    expect(reads).toBe(2);
  });

  it('cannot let a delayed answer from another account unlock the active session', async () => {
    withStoredSession();
    let resolveFirst: (response: Response) => void = () => {};
    let reads = 0;
    readAccount = () => {
      reads += 1;
      return reads === 1
        ? new Promise<Response>((resolve) => { resolveFirst = resolve; })
        : Promise.resolve(answer({ accepted: false, requiredVersion: AGE_GATE_VERSION, acceptedAt: null }));
    };

    renderMainMenu();
    await waitFor(() => expect(reads).toBe(1));

    localStorage.setItem('authToken', 'second-token');
    localStorage.setItem('currentUser', JSON.stringify({ id: 'second', username: 'second' }));
    fireEvent(window, new StorageEvent('storage', { key: 'authToken', newValue: 'second-token' }));

    expect(await screen.findByRole('dialog', { name: /Adult Content Ahead/ })).toBeInTheDocument();
    await act(async () => resolveFirst(answer({ accepted: true, requiredVersion: AGE_GATE_VERSION, acceptedAt: '2026-09-06T00:00:00.000Z' })));

    expect(gate()).toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe('an account answer this device remembers', () => {
  it('opens Community Creations before the server has answered', async () => {
    withStoredAccount('u1');
    rememberAccountAgeGate('u1');
    stallAccountLookup();

    renderMainMenu();
    openCommunity();

    expect(gate()).not.toBeInTheDocument();
    expect(browser()).toBeInTheDocument();
  });

  it('is written once the server confirms the account', async () => {
    accountAccepted = true;
    withStoredAccount('u1');

    renderMainMenu();

    await waitFor(() => expect(isAccountAgeAttested('u1')).toBe(true));
  });

  it('does not unlock a different account', async () => {
    rememberAccountAgeGate('u1');
    withStoredAccount('u2');

    renderMainMenu();

    expect(await screen.findByRole('dialog', { name: /Adult Content Ahead/ })).toBeInTheDocument();
  });

  it('is dropped, and the warning shown, once the server stops confirming it', async () => {
    withStoredAccount('u1');
    rememberAccountAgeGate('u1');

    renderMainMenu();

    expect(await screen.findByRole('dialog', { name: /Adult Content Ahead/ })).toBeInTheDocument();
    expect(isAccountAgeAttested('u1')).toBe(false);
  });

  it('keeps the account in while the server cannot be reached', async () => {
    withStoredAccount('u1');
    rememberAccountAgeGate('u1');
    readAccount = () => Promise.reject(new Error('offline'));

    renderMainMenu();

    await waitFor(() => expect(serverCalls().some(isAcceptanceLookup)).toBe(true));
    openCommunity();
    expect(gate()).not.toBeInTheDocument();
    expect(browser()).toBeInTheDocument();
  });
});

describe('the age gate in front of Community Creations', () => {
  it('opens an external listing only after acceptance and consumes its target', async () => {
    catalog = [{
      id: 'w1', _id: 'w1', kind: 'world', name: 'Sedge Landing', description: '', tags: [],
      author: { id: 'author-1', username: 'rowan' },
    }];
    window.history.replaceState(null, '', '/play/?communityListingId=w1&communityListingKind=world');
    renderMainMenu();

    expect(await screen.findByRole('dialog', { name: /Adult Content Ahead/ })).toBeInTheDocument();
    expect(browser()).not.toBeInTheDocument();
    await waitFor(() => expect(serverCalls().length).toBeGreaterThan(0));
    expect(serverCalls().filter((url) => !isExempt(url))).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    expect(await screen.findByRole('dialog', { name: 'Sedge Landing' })).toBeInTheDocument();
    expect(window.location.search).toBe('');
  });

  it('returns to the ordinary menu when an external target is malformed or declined', async () => {
    window.history.replaceState(null, '', '/play/?communityListingId=%20&communityListingKind=contest');
    renderMainMenu();

    expect(gate()).not.toBeInTheDocument();
    expect(browser()).not.toBeInTheDocument();

    cleanup();
    window.history.replaceState(null, '', '/play/?communityListingId=w1&communityListingKind=world');
    renderMainMenu();
    fireEvent.click(await screen.findByRole('button', { name: 'Decline' }));

    expect(gate()).not.toBeInTheDocument();
    expect(browser()).not.toBeInTheDocument();
  });

  it('asks before the browser opens, and nothing user-written is fetched while it waits', async () => {
    renderMainMenu();
    openCommunity();

    expect(await screen.findByRole('dialog', { name: /Adult Content Ahead/ })).toBeInTheDocument();
    expect(browser()).not.toBeInTheDocument();
    // The load-bearing one: whatever else went out, none of it was somebody's uploaded work.
    await waitFor(() => expect(serverCalls().length).toBeGreaterThan(0));
    expect(serverCalls().filter((url) => !isExempt(url))).toEqual([]);
  });

  it('opens the browser in the same session once accepted — no reload', () => {
    renderMainMenu();
    openCommunity();
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    expect(gate()).not.toBeInTheDocument();
    expect(browser()).toBeInTheDocument();
  });

  it('leaves the browser shut on a decline, and asks again on the next try', () => {
    renderMainMenu();
    openCommunity();
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }));

    expect(gate()).not.toBeInTheDocument();
    expect(browser()).not.toBeInTheDocument();

    openCommunity();
    expect(gate()).toBeInTheDocument();
  });

  it('closes only by being answered — no Escape, no X to click past it with', () => {
    renderMainMenu();
    openCommunity();

    fireEvent.keyDown(screen.getByRole('dialog', { name: /Adult Content Ahead/ }), { key: 'Escape' });

    expect(gate()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /close/i })).not.toBeInTheDocument();
  });

  it('does not ask a player who has already attested', () => {
    acceptAgeGate();
    renderMainMenu();
    openCommunity();

    expect(gate()).not.toBeInTheDocument();
    expect(browser()).toBeInTheDocument();
  });

  it('asks on the side door too — the contest banner that offers to show the entries', async () => {
    running = [serverEvent()];
    renderMainMenu();

    fireEvent.click(await screen.findByRole('button', { name: 'View Entries' }));

    expect(gate()).toBeInTheDocument();
    expect(browser()).not.toBeInTheDocument();
  });

  it('answers once, not twice — the asking surface is not run again by a repeated render', () => {
    // React may call a state updater more than once, so the answer's side effects must not live inside
    // one. Accepting from a signed-in boot used to log the session out twice through exactly that.
    const warnings: unknown[] = [];
    vi.spyOn(console, 'warn').mockImplementation((...args) => warnings.push(args));
    const errors: unknown[] = [];
    vi.mocked(console.error).mockImplementation((...args: unknown[]) => { errors.push(args); });

    renderMainMenu();
    openCommunity();
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    const complaints = [...warnings, ...errors].map((args) => String(args));
    expect(complaints.filter((text) => text.includes('while rendering a different component'))).toEqual([]);
  });

  it('asks again once the wording of the attestation has moved on', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      accepted: true,
      acceptanceVersion: AGE_GATE_VERSION - 1,
      acceptedAt: new Date().toISOString(),
    }));

    renderMainMenu();
    openCommunity();

    expect(gate()).toBeInTheDocument();
  });
});

describe('the age gate in front of signing in', () => {
  it('asks before the account dialog, since an account is what unlocks the profiles', () => {
    renderMainMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));

    expect(gate()).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /sign in|log in|account/i })).not.toBeInTheDocument();
  });

  it('asks nothing further of a player who attested on the way into the browser', () => {
    acceptAgeGate();
    renderMainMenu();

    fireEvent.click(screen.getByRole('button', { name: 'Login' }));

    expect(gate()).not.toBeInTheDocument();
  });

  it('shows the account in the footer once the shared sign-in dialog succeeds', async () => {
    acceptAgeGate();
    accountAccepted = true;
    renderMainMenu();

    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    submitLogin();

    expect(await screen.findByRole('button', { name: 'User Profile' })).toBeInTheDocument();
  });

  it('records the answer made for this login and continues without asking twice', async () => {
    renderMainMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    submitLogin();

    await waitFor(() => expect(accountAccepted).toBe(true));
    expect(gate()).not.toBeInTheDocument();
    expect(AuthService.isAuthenticated()).toBe(true);
    expect(requested.filter((url) => url.endsWith('/auth/login'))).toHaveLength(1);
    expect(requested.filter((url) => url.endsWith('/policies/age-gate/accept'))).toHaveLength(1);
    const accountCalls = () => requested.filter((url) => /\/auth\/login$|\/policies(?:\/age-gate(?:\/accept)?)?$/.test(url));
    // The app re-reads the age-gate answer once the account is signed in, so that read ends the list.
    await waitFor(() => expect(accountCalls()).toHaveLength(5));
    expect(accountCalls()).toEqual([
      expect.stringMatching(/\/auth\/login$/),
      expect.stringMatching(/\/policies\/age-gate$/),
      expect.stringMatching(/\/policies\/age-gate\/accept$/),
      expect.stringMatching(/\/policies$/),
      expect.stringMatching(/\/policies\/age-gate$/),
    ]);

    cleanup();
    requested = [];
    localStorage.removeItem(STORAGE_KEY);
    renderMainMenu();
    await waitFor(() => expect(requested.some(isAcceptanceLookup)).toBe(true));
    expect(gate()).not.toBeInTheDocument();
  });

  it('keeps an in-page login flow when session storage is unavailable', async () => {
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (this === window.sessionStorage) {
        throw new DOMException('Storage is unavailable', 'SecurityError');
      }
      setItem.call(this, key, value);
    });
    renderMainMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    submitLogin();

    await waitFor(() => expect(accountAccepted).toBe(true));
    expect(requested.filter((url) => url.endsWith('/policies/age-gate/accept'))).toHaveLength(1);
  });

  it('keeps the explicit answer through a failed login retry', async () => {
    failedLogins = 1;
    renderMainMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    submitLogin();

    expect(await screen.findByText('Invalid credentials')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));

    await waitFor(() => expect(accountAccepted).toBe(true));
    expect(requested.filter((url) => url.endsWith('/auth/login'))).toHaveLength(2);
    expect(requested.filter((url) => url.endsWith('/policies/age-gate/accept'))).toHaveLength(1);
  });

  it('retries persistence after login without submitting the credentials again', async () => {
    failedWrites = 1;
    renderMainMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    submitLogin();

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save your answer');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(accountAccepted).toBe(true));
    expect(requested.filter((url) => url.endsWith('/auth/login'))).toHaveLength(1);
    expect(requested.filter((url) => url.endsWith('/policies/age-gate/accept'))).toHaveLength(2);
  });

  it('does not upload an older local answer when this login showed no warning', async () => {
    acceptAgeGate();
    renderMainMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    submitLogin();

    expect(await screen.findByRole('dialog', { name: /Adult Content Ahead/ })).toBeInTheDocument();
    expect(requested.filter((url) => url.endsWith('/policies/age-gate/accept'))).toHaveLength(0);
  });

  it('drops an explicit answer when the login dialog is canceled', async () => {
    renderMainMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    await act(async () => { await AuthService.login('alice', 'hunter22'); });

    expect(await screen.findByRole('dialog', { name: /Adult Content Ahead/ })).toBeInTheDocument();
    expect(requested.filter((url) => url.endsWith('/policies/age-gate/accept'))).toHaveLength(0);
  });

  it('cannot finish the login callback for an account replaced during persistence', async () => {
    let resolveFirst: (response: Response) => void = () => {};
    let reads = 0;
    readAccount = () => {
      reads += 1;
      return reads === 1
        ? new Promise<Response>((resolve) => { resolveFirst = resolve; })
        : Promise.resolve(answer({ accepted: false, requiredVersion: AGE_GATE_VERSION, acceptedAt: null }));
    };
    renderMainMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    submitLogin();
    await waitFor(() => expect(reads).toBe(1));

    localStorage.setItem(AuthService.tokenKey, 'other-token');
    localStorage.setItem(AuthService.userKey, JSON.stringify({ id: 'u2', username: 'other' }));
    fireEvent(window, new StorageEvent('storage', {
      key: AuthService.tokenKey,
      newValue: 'other-token',
    }));
    await waitFor(() => expect(reads).toBe(2));
    await act(async () => resolveFirst(answer({
      accepted: false,
      requiredVersion: AGE_GATE_VERSION,
      acceptedAt: null,
    })));

    expect(gate()).toBeInTheDocument();
    expect(requested.filter((url) => url.endsWith('/policies/age-gate/accept'))).toHaveLength(0);
  });

  it('records the same explicit answer after creating an account', async () => {
    renderMainMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    fireEvent.change(screen.getByPlaceholderText('Enter your username'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), { target: { value: 'hunter22' } });
    fireEvent.change(screen.getByPlaceholderText('Confirm your password'), { target: { value: 'hunter22' } });
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));

    await waitFor(() => expect(accountAccepted).toBe(true));
    expect(requested.filter((url) => url.endsWith('/auth/register'))).toHaveLength(1);
    expect(requested.filter((url) => url.endsWith('/policies/age-gate/accept'))).toHaveLength(1);
  });

  it('does not carry a signup answer into an account adopted while Privacy is being accepted', async () => {
    privacyPolicy = { title: 'Privacy Policy', body: 'What we store.' };
    let finishPrivacy: (response: Response) => void = () => {};
    acceptPrivacy = () => new Promise<Response>((resolve) => { finishPrivacy = resolve; });
    renderMainMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    fireEvent.change(screen.getByPlaceholderText('Enter your username'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), { target: { value: 'hunter22' } });
    fireEvent.change(screen.getByPlaceholderText('Confirm your password'), { target: { value: 'hunter22' } });
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Accept and Create Account' }));
    await waitFor(() => expect(AuthService.token).toBe('registered-token'));

    localStorage.setItem(AuthService.tokenKey, 'other-token');
    localStorage.setItem(AuthService.userKey, JSON.stringify({ id: 'u2', username: 'other' }));
    fireEvent(window, new StorageEvent('storage', {
      key: AuthService.tokenKey,
      newValue: 'other-token',
    }));
    await act(async () => finishPrivacy(answer({ success: true, accepted: true })));

    await waitFor(() => expect(gate()).toBeInTheDocument());
    expect(requested.filter((url) => url.endsWith('/policies/age-gate/accept'))).toHaveLength(0);
  });

  it('does not check a new account warning answer before Privacy finishes', async () => {
    acceptAgeGate();
    privacyPolicy = { title: 'Privacy Policy', body: 'What we store.' };
    let finishPrivacy: (response: Response) => void = () => {};
    acceptPrivacy = () => new Promise<Response>((resolve) => { finishPrivacy = resolve; });
    renderMainMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    fireEvent.change(screen.getByPlaceholderText('Enter your username'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), { target: { value: 'hunter22' } });
    fireEvent.change(screen.getByPlaceholderText('Confirm your password'), { target: { value: 'hunter22' } });
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Accept and Create Account' }));
    await waitFor(() => expect(AuthService.token).toBe('registered-token'));

    expect(requested.filter((url) => url.endsWith('/policies/age-gate'))).toHaveLength(0);

    await act(async () => finishPrivacy(answer({ success: true, accepted: true })));
    expect(await screen.findByRole('dialog', { name: /Adult Content Ahead/ })).toBeInTheDocument();
  });

  it('finishes Privacy recovery before retrying the carried warning answer', async () => {
    privacyPolicy = { title: 'Privacy Policy', body: 'What we store.' };
    accountPrivacyPending = true;
    let privacyWrites = 0;
    acceptPrivacy = () => {
      privacyWrites += 1;
      if (privacyWrites <= 2) return Promise.reject(new Error('Privacy save failed'));
      accountPrivacyPending = false;
      return Promise.resolve(answer({ success: true, accepted: true }));
    };
    renderMainMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    fireEvent.change(screen.getByPlaceholderText('Enter your username'), { target: { value: 'alice' } });
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), { target: { value: 'hunter22' } });
    fireEvent.change(screen.getByPlaceholderText('Confirm your password'), { target: { value: 'hunter22' } });
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Accept and Create Account' }));

    expect(await screen.findByRole('button', { name: 'Sign Out' })).toBeInTheDocument();
    expect(gate()).not.toBeInTheDocument();
    expect(requested.filter((url) => url.endsWith('/policies/age-gate'))).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(accountAccepted).toBe(true));
    expect(requested.filter((url) => url.endsWith('/policies/age-gate/accept'))).toHaveLength(1);
  });
});

describe('the age gate at boot', () => {
  it('asks a signed-in player before anything else is put on screen', async () => {
    withStoredSession();
    running = [serverEvent()];

    renderMainMenu();

    expect(await screen.findByRole('dialog', { name: /Adult Content Ahead/ })).toBeInTheDocument();
    // The event poster is the other blocking dialog at boot. It waits its turn rather than stacking.
    await waitFor(() => expect(serverCalls().some(isExempt)).toBe(true));
    expect(screen.queryByText('A Contest Has Started')).not.toBeInTheDocument();
  });

  it('lets the poster through once the gate is answered', async () => {
    withStoredSession();
    running = [serverEvent()];

    renderMainMenu();
    fireEvent.click(await screen.findByRole('button', { name: 'Accept' }));

    expect(await screen.findByText('A Contest Has Started')).toBeInTheDocument();
  });

  it('leaves the session standing on an accept', async () => {
    withStoredSession();
    renderMainMenu();

    fireEvent.click(await screen.findByRole('button', { name: 'Accept' }));

    expect(AuthService.isAuthenticated()).toBe(true);
  });

  it('signs the session out on a decline, and drops what it had cached', async () => {
    await replaceCatalog([{ id: 'w1', name: 'Somebody else, published' }]);
    await putThumb('thumb-1.webp', new Blob(['pixels']), 1);
    withStoredSession();

    renderMainMenu();
    fireEvent.click(await screen.findByRole('button', { name: 'Decline' }));

    expect(AuthService.isAuthenticated()).toBe(false);
    await waitFor(async () => expect(await getCatalog()).toEqual([]));
    expect(await getThumb('thumb-1.webp')).toBeNull();
  });

  it('says nothing at all to a signed-out player until they reach for something', () => {
    renderMainMenu();

    expect(gate()).not.toBeInTheDocument();
  });

  it('restores a fresh game device whose signed-in account has already accepted', async () => {
    accountAccepted = true;
    withStoredSession();

    renderMainMenu();

    await waitFor(() => expect(localStorage.getItem(STORAGE_KEY)).toContain(`"acceptanceVersion":${AGE_GATE_VERSION}`));
    expect(gate()).not.toBeInTheDocument();
  });
});

describe('what the gate throws away, and what it leaves alone', () => {
  it('drops a catalog and thumbnails cached before the gate existed', async () => {
    await replaceCatalog([{ id: 'w1', name: 'Cached before the gate' }]);
    await putThumb('thumb-1.webp', new Blob(['pixels']), 1);

    renderMainMenu();

    await waitFor(async () => expect(await getCatalog()).toEqual([]));
    expect(await getThumb('thumb-1.webp')).toBeNull();
  });

  it('leaves the remote-image cache alone — it serves worlds already in the library', async () => {
    const url = 'https://example.test/a-world-i-downloaded.webp';
    await putCachedImage(url, new Blob(['pixels']));

    renderMainMenu();

    await waitFor(async () => expect(await getCatalog()).toEqual([]));
    expect(await getCachedImage(url)).not.toBeNull();
  });

  it('keeps the caches of a player who has already attested', async () => {
    acceptAgeGate();
    await replaceCatalog([{ id: 'w1', name: 'Mine to keep' }]);

    renderMainMenu();

    await waitFor(() => expect(serverCalls().length).toBeGreaterThan(0));
    expect(await getCatalog()).toHaveLength(1);
  });
});

describe('what an unresolved account lookup leaves alone', () => {
  it('keeps the thumbnails of a signed-in player through the lookup', async () => {
    accountAccepted = true;
    withStoredSession();
    await putThumb('thumb-1.webp', new Blob(['pixels']), 1);

    renderMainMenu();

    await waitFor(() => expect(localStorage.getItem(STORAGE_KEY)).toContain('"accepted":true'));
    expect(await getThumb('thumb-1.webp')).not.toBeNull();
  });

  it('keeps them through a lookup that fails', async () => {
    withStoredSession();
    readAccount = () => Promise.reject(new Error('offline'));
    await putThumb('thumb-1.webp', new Blob(['pixels']), 1);

    renderMainMenu();

    expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(await getThumb('thumb-1.webp')).not.toBeNull();
  });
});

describe('what the gate is not in front of', () => {
  it('still reads the running events and the contest archive while unattested', async () => {
    running = [serverEvent()];
    renderMainMenu();

    await waitFor(() => {
      expect(requested).toContain(`${AuthService.API_URL}/events/active`);
      expect(requested).toContain(`${AuthService.API_URL}/events?slim=1`);
    });
  });

  it('shows the event banner without asking anybody their age', async () => {
    running = [serverEvent()];
    renderMainMenu();

    // The banner writes its window and its blurb into one line, so this matches the blurb inside it.
    expect(await screen.findByText(/Build a world around a single season/)).toBeInTheDocument();
    expect(gate()).not.toBeInTheDocument();
  });
});
