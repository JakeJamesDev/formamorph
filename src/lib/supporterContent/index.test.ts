// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { waitSoon } from '@/test/waitSoon';

const ENTITLEMENT = '/supporter-content/entitlement';
const ACCEPT = '/policies/privacy-policy/accept';

let accepted: boolean;
let acceptStatus: number;
let requests: string[];
let stop: () => void;
let supporterContent: typeof import('./index').supporterContent;
let PolicyService: typeof import('@/services/PolicyService').default;

const count = (path: string) => requests.filter((url) => url.endsWith(path)).length;

/** The server's Privacy Policy gate: refuses the check until the policy is accepted. */
const gate = async (input: RequestInfo | URL): Promise<Response> => {
  const url = String(input);
  requests.push(url);
  if (url.endsWith(ACCEPT)) {
    accepted = acceptStatus !== 500;
    return Response.json({ success: acceptStatus === 200 }, { status: acceptStatus });
  }
  if (url.endsWith(ENTITLEMENT)) {
    return accepted
      ? Response.json({ success: true, data: { qualifies: true, items: [], expired: [] } })
      : Response.json({ success: false, code: 'PRIVACY_REQUIRED' }, { status: 403 });
  }
  return Response.json({ success: false }, { status: 404 });
};

beforeEach(async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('fetch', vi.fn(gate));
  accepted = false;
  acceptStatus = 200;
  requests = [];
  // One app start per test: the module and the session are singletons.
  vi.resetModules();
  const { default: AuthService } = await import('@/services/AuthService');
  ({ default: PolicyService } = await import('@/services/PolicyService'));
  const content = await import('./index');
  supporterContent = content.supporterContent;
  AuthService.token = 'token-a';
  AuthService.currentUser = { id: 'acct-a', username: 'alice' };
  stop = content.watchSupporterContent();
  await waitSoon(() => expect(supporterContent.getSnapshot().status).toBe('ready'));
});

afterEach(() => {
  stop();
  vi.unstubAllGlobals();
});

describe('accepting the Privacy Policy', () => {
  it.each([
    ['is recorded', 200],
    ['finds the policy switched off', 404],
  ])('checks again at once when the acceptance %s', async (_, status) => {
    acceptStatus = status;
    expect(count(ENTITLEMENT)).toBe(1);

    await PolicyService.acceptPrivacyPolicy();

    await waitSoon(() => expect(supporterContent.getSnapshot().qualifies).toBe(true));
    expect(count(ENTITLEMENT)).toBe(2);
  });

  it('does not check again when the acceptance fails', async () => {
    acceptStatus = 500;

    await expect(PolicyService.acceptPrivacyPolicy()).rejects.toThrow();
    await supporterContent.refresh();

    expect(count(ENTITLEMENT)).toBe(1);
  });

  it('stops listening once the watch ends', async () => {
    stop();

    await PolicyService.acceptPrivacyPolicy();
    await supporterContent.refresh();

    expect(count(ENTITLEMENT)).toBe(1);
  });
});
