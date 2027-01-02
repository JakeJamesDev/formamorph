import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SemanticModelNoticeHost } from '@/components/menu/SemanticModelNotice';
import { resetTranslationNoticeForTests } from '@/components/menu/TranslationNotice';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { i18n } from '@/i18n/instance';
import { BACKUP_REMINDER_KEY, BACKUP_REMINDER_MS, resetBackupReminderForTests } from '@/lib/backupReminder';
import { downloads, useDownloadsSync } from '@/lib/downloads/downloadsApp';
import { isSemanticModelTold } from '@/lib/firstTimeFlowStore';
import { setMenuCornerSlot } from '@/lib/menuCornerSlot';
import { markTutorialSeen, resetTutorials, TUTORIALS } from '@/lib/tutorials';
import { pastClickGuard } from '@/test/clickGuard';
import { passTime, useMovingClock } from '@/test/fakeClock';
import { resetEmbeddingModel, stubEmbeddingDevice, type FakeEmbeddingDevice } from '@/test/fakeEmbeddingWorker';
import { funnelPosts } from '@/test/funnelPosts';
import { renderMainMenu } from '@/test/mainMenu';
import { serverEvent } from '@/test/serverEvents';

vi.mock('virtual:language-summary', () => ({ default: { ru: { draft: true, reviewedShare: 0.12 } } }));
vi.mock('react-toastify', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), update: vi.fn(), isActive: vi.fn(() => false) },
  ToastContainer: () => null,
}));
vi.mock('./VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});
// The probe reads IndexedDB in a worker, which jsdom has none of.
vi.mock('@/lib/jsonFileWorkerUtils', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/jsonFileWorkerUtils')>(),
  probeAutoBackupInWorker: () => Promise.resolve({ hasContent: true, skipped: 0 }),
}));

let settings: ReturnType<typeof useSettings>;
/** Stands in for the app root, which gives the downloads module the settings. */
function Root() {
  settings = useSettings();
  useDownloadsSync();
  return null;
}
const open = () => renderMainMenu({}, { children: <Root /> });

const notice = () => screen.queryByRole('region', { name: 'Semantic Model' });
const findNotice = () => screen.findByRole('region', { name: 'Semantic Model' });
/** Time for the device read and any card that would follow it. */
const settle = (ms = 150) => passTime(ms);

let device: FakeEmbeddingDevice;

beforeEach(() => { useMovingClock(); });
afterEach(() => { vi.useRealTimers(); });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetTutorials();
  TUTORIALS.filter((t) => t.screen === 'mainMenu').forEach((t) => markTutorialSeen(t.id));
  resetTranslationNoticeForTests();
  resetBackupReminderForTests();
  window.history.replaceState(null, '', '/');
  device = stubEmbeddingDevice();
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"data":[]}', { status: 200, headers: { 'Content-Type': 'application/json' } })));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  cleanup();
  await act(() => i18n.changeLanguage('en'));
  await resetEmbeddingModel();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('the steps that the notice counts', () => {
  let slot: HTMLElement;
  const host = (menuShowing = true) => (
    <SettingsProvider>
      <Root />
      <SemanticModelNoticeHost introSeenAtLaunch menuShowing={menuShowing} held={!menuShowing} queued={false} onStateChange={() => {}} />
    </SettingsProvider>
  );
  const mountHost = async () => {
    const view = render(host());
    await findNotice();
    await waitFor(() => expect(device.loads()).toBe(1));
    await waitFor(() => expect(downloads().getItems().find(({ id }) => id === 'semanticModel')?.phase).toBe('downloading'));
    await pastClickGuard();
    return view;
  };
  beforeEach(() => {
    vi.stubEnv('PROD', true);
    slot = document.createElement('div');
    document.body.appendChild(slot);
    setMenuCornerSlot(slot);
  });
  afterEach(() => {
    act(() => setMenuCornerSlot(null));
    slot.remove();
  });

  it.each([
    ['Turn Off', 'turned_off', () => { fireEvent.click(screen.getByRole('button', { name: 'Turn Off' })); }],
    ['Cancel in Downloads', 'turned_off', () => downloads().cancel('semanticModel')],
    ['Keep It', 'kept', () => { fireEvent.click(screen.getByRole('button', { name: 'Keep It' })); }],
  ])('counts %s as %s', async (_name, step, answer) => {
    await mountHost();
    expect(funnelPosts()).toEqual(['semantic_notice_shown']);
    await act(async () => { answer(); });
    await waitFor(() => expect(notice()).not.toBeInTheDocument());
    expect(funnelPosts()).toEqual(['semantic_notice_shown', `semantic_notice_${step}`]);
  });

  it('counts leaving the menu as kept, and a later Cancel adds nothing', async () => {
    const view = await mountHost();
    view.rerender(host(false));
    await act(async () => { downloads().cancel('semanticModel'); });
    await settle();
    expect(funnelPosts()).toEqual(['semantic_notice_shown', 'semantic_notice_kept']);
  });

  it('counts a download that fails while the notice shows', async () => {
    await mountHost();
    act(() => device.fail('offline'));
    await screen.findByRole('button', { name: 'Retry Semantic Model Download' });
    expect(funnelPosts()).toEqual(['semantic_notice_shown', 'semantic_notice_failed']);
  });
});

describe('the Semantic Model notice on the main menu', () => {
  it('tells an existing player once, and downloads only from then on', async () => {
    const first = open();
    expect(await findNotice()).toHaveTextContent('Memory Priority and Semantic Lore');
    expect(isSemanticModelTold()).toBe(true);
    await waitFor(() => expect(device.loads()).toBe(1));

    // A failed download leaves the model absent, so only the record keeps the notice away.
    act(() => device.fail('offline'));
    await screen.findByRole('button', { name: 'Retry Semantic Model Download' });
    first.unmount();
    open();
    await settle();
    expect(notice()).not.toBeInTheDocument();
  });

  it('shows the failure, and Retry starts the download again', async () => {
    open();
    const card = await findNotice();
    await waitFor(() => expect(device.loads()).toBe(1));
    act(() => device.fail('offline'));
    const retry = await within(card).findByRole('button', { name: 'Retry Semantic Model Download' });
    await pastClickGuard();
    fireEvent.click(retry);
    await waitFor(() => expect(device.loads()).toBe(2));
    expect(within(card).getByRole('progressbar')).toBeInTheDocument();
  });

  it('Turn Off turns off every setting that uses the model and closes the notice', async () => {
    open();
    await findNotice();
    await waitFor(() => expect(device.loads()).toBe(1));
    await pastClickGuard();
    // The body names the button in bold.
    expect(screen.getByText('Turn Off', { selector: 'strong' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Turn Off' }));
    expect(notice()).not.toBeInTheDocument();
    expect(settings.semanticLore).toBe(false);
    expect(settings.memoryPriority).toBe(0);
    await waitFor(() => expect(downloads().getItems().find(({ id }) => id === 'semanticModel')?.phase).toBe('absent'));
  });

  it('Keep It closes the notice and leaves the download and the settings alone', async () => {
    open();
    await findNotice();
    await waitFor(() => expect(device.loads()).toBe(1));
    fireEvent.click(screen.getByRole('button', { name: 'Keep It' }));
    // The second click of a double click on what was there before.
    expect(notice()).toBeInTheDocument();
    await pastClickGuard();
    fireEvent.click(screen.getByRole('button', { name: 'Keep It' }));
    expect(notice()).not.toBeInTheDocument();
    expect(settings.semanticLore).toBe(true);
    act(() => device.finish());
    await waitFor(() => expect(downloads().getItems().find(({ id }) => id === 'semanticModel')?.phase).toBe('ready'));
  });

  it('closes when the download is canceled in Downloads', async () => {
    open();
    await findNotice();
    await waitFor(() => expect(device.loads()).toBe(1));
    act(() => downloads().cancel('semanticModel'));
    await waitFor(() => expect(notice()).not.toBeInTheDocument());
  });

  it.each([
    ['the model is on the device', () => { device = stubEmbeddingDevice({ cached: true }); }],
    ['no game setting uses the model', () => {
      localStorage.setItem('FORMAMORPH_memoryDefaultsMigrated', '1');
      localStorage.setItem('FORMAMORPH_memoryPriority', '0');
      localStorage.setItem('FORMAMORPH_semanticLore', 'false');
    }],
  ])('stays away when %s', async (_name, arrange) => {
    arrange();
    open();
    await act(() => downloads().look('semanticModel'));
    await settle();
    expect(notice()).not.toBeInTheDocument();
    expect(device.loads()).toBe(0);
  });

  it('steps aside for a dialog and returns after it', async () => {
    open();
    await findNotice();
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('data-state', 'open');
    act(() => { document.body.appendChild(dialog); });
    await waitFor(() => expect(notice()).not.toBeInTheDocument());
    act(() => { dialog.remove(); });
    expect(await findNotice()).toBeInTheDocument();
  });

  it('closes for good when the player leaves the menu, and keeps the model', async () => {
    const slot = document.createElement('div');
    document.body.appendChild(slot);
    setMenuCornerSlot(slot);
    const host = (menuShowing: boolean) => (
      <SettingsProvider>
        <Root />
        <SemanticModelNoticeHost introSeenAtLaunch menuShowing={menuShowing} held={!menuShowing} queued={false} onStateChange={() => {}} />
      </SettingsProvider>
    );
    const view = render(host(true));
    await findNotice();
    await waitFor(() => expect(device.loads()).toBe(1));
    view.rerender(host(false));
    view.rerender(host(true));
    await settle();
    expect(notice()).not.toBeInTheDocument();
    expect(settings.semanticLore).toBe(true);
    expect(downloads().getItems().find(({ id }) => id === 'semanticModel')?.phase).toBe('downloading');
    act(() => setMenuCornerSlot(null));
    slot.remove();
  });

  it('leaves the backup reminder for the next launch', async () => {
    localStorage.setItem(BACKUP_REMINDER_KEY, String(Date.now() - BACKUP_REMINDER_MS));
    open();
    await findNotice();
    await pastClickGuard();
    fireEvent.click(screen.getByRole('button', { name: 'Keep It' }));
    await settle(900);
    expect(screen.queryByRole('button', { name: 'Back Up' })).not.toBeInTheDocument();
  });

  it('waits for an event poster whose text still loads', async () => {
    const event = serverEvent();
    const { body, ...row } = event;
    let answerDetail = () => {};
    const json = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes('/events/active')) return Promise.resolve(json([row]));
      if (url.includes(`/events/${event.id}`)) return new Promise<Response>((resolve) => { answerDetail = () => resolve(json({ ...row, body })); });
      return Promise.resolve(json([]));
    }));
    open();
    await settle(400);
    expect(notice()).not.toBeInTheDocument();
    expect(device.loads()).toBe(0);
    act(() => answerDetail());
    fireEvent.click(await screen.findByRole('button', { name: 'Got It' }));
    expect(await findNotice()).toBeInTheDocument();
  });

  it('follows the translation notice, and leaves the backup reminder for the next launch', async () => {
    localStorage.setItem(BACKUP_REMINDER_KEY, String(Date.now() - BACKUP_REMINDER_MS));
    await act(() => i18n.changeLanguage('ru'));
    open();
    const gotIt = await screen.findByRole('button', { name: 'Got It' });
    await settle();
    expect(screen.queryByRole('button', { name: 'Keep It' })).not.toBeInTheDocument();
    expect(isSemanticModelTold()).toBe(false);
    expect(device.loads()).toBe(0);
    fireEvent.click(gotIt);
    await settle();
    expect(screen.queryByRole('button', { name: 'Keep It' })).not.toBeInTheDocument();

    const keep = await screen.findByRole('button', { name: 'Keep It' });
    await pastClickGuard();
    fireEvent.click(keep);
    await settle(900);
    expect(screen.queryByRole('button', { name: 'Back Up' })).not.toBeInTheDocument();
  });
});
