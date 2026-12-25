import { act, cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderMainMenu } from '@/test/mainMenu';
import { markTutorialSeen, resetTutorials, TUTORIALS } from '@/lib/tutorials';
import { i18n } from '@/i18n/instance';
import { BACKUP_REMINDER_KEY, BACKUP_REMINDER_MS, resetBackupReminderForTests } from '@/lib/backupReminder';
import { markSemanticModelTold } from '@/lib/firstTimeFlowStore';
import { resetTranslationNoticeForTests } from '@/components/menu/TranslationNotice';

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

const reminder = () => screen.queryByRole('region', { name: 'Backup Reminder' });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetTutorials();
  TUTORIALS.filter((t) => t.screen === 'mainMenu').forEach((t) => markTutorialSeen(t.id));
  resetTranslationNoticeForTests();
  resetBackupReminderForTests();
  // The Semantic Model notice was answered in an earlier launch: a launch that shows it shows no reminder.
  markSemanticModelTold();
  localStorage.setItem(BACKUP_REMINDER_KEY, String(Date.now() - BACKUP_REMINDER_MS));
  window.history.replaceState(null, '', '/');
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"data":[]}', { status: 200, headers: { 'Content-Type': 'application/json' } })));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  cleanup();
  await act(() => i18n.changeLanguage('en'));
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the backup reminder on the main menu', () => {
  it('opens Backup & Restore on the backup list, and comes back when it closes without a backup', async () => {
    const user = userEvent.setup();
    renderMainMenu();
    await user.click(await screen.findByRole('button', { name: 'Back Up' }));
    const dialog = await screen.findByRole('dialog', { name: 'Backup & Restore' });
    expect(await within(dialog).findByText(/Select what to back up/)).toBeInTheDocument();
    expect(reminder()).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(await screen.findByRole('region', { name: 'Backup Reminder' })).toBeInTheDocument();
  });

  it('stays away after Got It on the translation notice, whose place it would take', async () => {
    const user = userEvent.setup();
    await act(() => i18n.changeLanguage('ru'));
    renderMainMenu();
    // The reminder waits for the bundled worlds, so its absence says nothing before they load.
    await screen.findAllByText('Emberwatch', undefined, { timeout: 4000 });
    await user.click(await screen.findByRole('button', { name: 'Got It' }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    expect(reminder()).not.toBeInTheDocument();
  });
});
