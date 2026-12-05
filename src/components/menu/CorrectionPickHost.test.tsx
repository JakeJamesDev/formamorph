import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SaveRecord } from '@/types';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from '@/components/ui/context-menu';
import { CorrectionMenuSection } from '@/components/corrections/CorrectionMenuSection';
import { resetCorrectionAccessForTests } from '@/components/corrections/correctionAccess';
import { i18n } from '@/i18n/instance';
import { HOLD_DRIFT_PX, HOLD_MS } from '@/lib/correctionPick/pick';
import AuthService from '@/services/AuthService';
import { englishRow, otherCorrection, serveCorrections } from '@/test/correctionsServer';

vi.mock('react-toastify', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn(), warn: vi.fn(), warning: vi.fn() }, ToastContainer: () => null }));
const db = vi.hoisted(() => ({
  getAllSaveRecords: vi.fn(), deleteSaveRecord: vi.fn(), putSaveRecord: vi.fn(), copySaveRecord: vi.fn(),
  migrateLegacySaves: vi.fn(), getOrder: vi.fn(), setOrder: vi.fn(),
}));
vi.mock('@/components/modals/dbUtils', () => db);
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ serializeJsonBlob: vi.fn(), terminateWorker: vi.fn() }));
vi.mock('@/services/WorldStorageService', () => ({ default: { getWorldMetadata: () => Promise.resolve([{ id: 'w1', name: 'Sedge Landing' }]) } }));

import { LoadGameDialog } from '@/components/modals/LoadGameDialog';
import { CorrectionPickHost } from './CorrectionPickHost';

const saveNamed = (id: string, name: string): SaveRecord => ({
  id, name, worldId: 'w1', currentState: { worldName: 'Sedge Landing', timestamp: '2026-10-01T12:00:00Z', gameTime: 0 },
} as unknown as SaveRecord);

let server: ReturnType<typeof serveCorrections>;

beforeEach(() => {
  resetCorrectionAccessForTests();
  AuthService.token = 'tok';
  Object.values(db).forEach((fn) => fn.mockReset());
  db.getAllSaveRecords.mockResolvedValue([saveNamed('s1', 'Harbor Night')]);
  db.getOrder.mockResolvedValue([]);
  db.migrateLegacySaves.mockResolvedValue(undefined);
  server = serveCorrections();
  server.state.rows = [
    englishRow('loadGame.title', 'Load Game'),
    englishRow('loadGame.deleteSave', 'Delete save'),
    englishRow('loadGame.deleteSaveTitle', 'Delete save'),
    englishRow('loadGame.deleteConfirm', 'Delete “{{name}}”? This can\'t be undone.'),
  ];
  server.state.agreement = { ...server.state.agreement, acceptance: { version: 2, acceptedAt: '2026-12-01T00:00:00.000Z' } };
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  AuthService.token = null;
  vi.unstubAllGlobals();
});

/** The Load Game dialog with the pick on, and its save list shown. */
async function mountLoadGame() {
  render(<><LoadGameDialog open onOpenChange={() => {}} current={{ id: 'w1', name: 'Sedge Landing' }} onLoad={vi.fn()} /><CorrectionPickHost /></>);
  await screen.findByText('Harbor Night');
}

/** Right-clicks `element`; true when the browser's own menu would have opened. */
const rightClick = (element: Element) => fireEvent.contextMenu(element, { clientX: 20, clientY: 20 });

const correctRow = () => screen.queryByRole('menuitem', { name: 'Correct Text' });

/** Right-clicks `element`, chooses Correct Text and returns the dialog. */
async function correct(user: ReturnType<typeof userEvent.setup>, element: Element, id?: string) {
  rightClick(element);
  await user.click(await screen.findByRole('menuitem', { name: 'Correct Text' }));
  const dialog = await screen.findByRole('dialog', { name: 'Correct Text' });
  // Other screens' keys can read the same, and the person then names the one they meant.
  const choice = id ? dialog.querySelector(`[data-candidate="${id}"]`) : null;
  if (choice) await user.click(choice);
  return dialog;
}

const loadGameTitle = () => screen.getByRole('heading', { name: 'Load Game' });

describe('the text pick on the Load Game dialog', () => {
  it('offers Correct Text on a label, outlines it, and the dialog shows its English and its group', async () => {
    const user = userEvent.setup();
    await mountLoadGame();
    const title = loadGameTitle();

    expect(rightClick(title)).toBe(false);
    expect(await screen.findByRole('menuitem', { name: 'Correct Text' })).toBeInTheDocument();
    expect(title).toHaveAttribute('data-correction-picked');

    await user.click(screen.getByRole('menuitem', { name: 'Correct Text' }));
    const dialog = await screen.findByRole('dialog', { name: 'Correct Text' });
    const choice = dialog.querySelector('[data-candidate="game:loadGame.title"]');
    if (choice) await user.click(choice);
    expect(within(dialog).getByText('game:loadGame')).toBeInTheDocument();
    expect(within(dialog).getByText('game:loadGame.title')).toBeInTheDocument();
    expect(dialog.querySelector('[data-english]')).toHaveTextContent('Load Game');
    await waitFor(() => expect(title).not.toHaveAttribute('data-correction-picked'));
  });

  it('resolves a sentence that holds a save name to its key', async () => {
    const user = userEvent.setup();
    await mountLoadGame();
    await user.click(screen.getByRole('button', { name: 'Delete save “Harbor Night”' }));
    const confirm = await screen.findByText('Delete “Harbor Night”? This can\'t be undone.');

    const dialog = await correct(user, confirm, 'game:loadGame.deleteConfirm');

    expect(within(dialog).getByText('game:loadGame.deleteConfirm')).toBeInTheDocument();
    expect(dialog.querySelector('[data-english]')).toHaveTextContent('Delete “{{name}}”? This can\'t be undone.');
  });

  it('lists the two keys that read Delete save, loads nothing before the choice, and sends to the chosen one', async () => {
    const user = userEvent.setup();
    server.state.corrections.set('game:loadGame.deleteSaveTitle', [otherCorrection('c1', 'Delete Save', { votes: 1 })]);
    await mountLoadGame();
    await user.click(screen.getByRole('button', { name: 'Delete save “Harbor Night”' }));
    const confirmTitle = await screen.findByRole('heading', { name: 'Delete save' });

    const dialog = await correct(user, confirmTitle);
    const choices = within(dialog).getAllByRole('button').filter((button) => button.hasAttribute('data-candidate'));
    expect(choices.map((choice) => choice.getAttribute('data-candidate'))).toEqual(['game:loadGame.deleteSave', 'game:loadGame.deleteSaveTitle']);
    expect(server.callsTo('GET', '/translations/en/strings/')).toEqual([]);

    await user.click(choices[1]);
    await within(dialog).findByText('Delete Save');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Write My Own Text' }));
    await user.clear(within(dialog).getByRole('textbox', { name: 'Your Text' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Your Text' }), 'Delete this save');
    await user.click(within(dialog).getByRole('button', { name: 'Send Correction' }));

    await within(dialog).findByText('Correction sent.');
    expect(server.callsTo('POST', '/translations/corrections').map((call) => call.body)).toEqual([
      { language: 'en', namespace: 'game', key: 'loadGame.deleteSaveTitle', text: 'Delete this save' },
    ]);
  });

  it('shows the English and the group before any send when a save’s name equals a catalog sentence', async () => {
    const user = userEvent.setup();
    db.getAllSaveRecords.mockResolvedValue([saveNamed('s1', 'Harbor Night'), saveNamed('s2', 'Load Game')]);
    await mountLoadGame();
    const name = within(document.querySelector('[role=dialog]')!).getAllByText('Load Game').find((element) => element.tagName !== 'H2')!;

    const dialog = await correct(user, name, 'game:loadGame.title');

    expect(within(dialog).getByText('game:loadGame.title')).toBeInTheDocument();
    expect(dialog.querySelector('[data-english]')).toHaveTextContent('Load Game');
    expect(within(dialog).getByRole('button', { name: 'Send Correction' })).toBeDisabled();
    expect(server.callsTo('POST', '/translations/corrections')).toEqual([]);
  });

  it('leaves text no key holds, and text fields, to the browser’s own menu', async () => {
    await mountLoadGame();
    // Both hold their text as content, so only the skip keeps them out.
    const field = document.body.appendChild(Object.assign(document.createElement('textarea'), { textContent: 'Load Game' }));
    const editable = document.body.appendChild(Object.assign(document.createElement('div'), { textContent: 'Load Game' }));
    editable.setAttribute('contenteditable', 'true');
    try {
      expect(rightClick(screen.getByText('Harbor Night'))).toBe(true);
      expect(rightClick(field)).toBe(true);
      expect(rightClick(editable)).toBe(true);
      expect(correctRow()).toBeNull();
    } finally {
      field.remove();
      editable.remove();
    }
  });

  it('leaves selected text to the browser’s own menu, so Copy stays', async () => {
    await mountLoadGame();
    const title = loadGameTitle();
    document.getSelection()!.selectAllChildren(title);

    expect(rightClick(title)).toBe(true);
    expect(correctRow()).toBeNull();
    document.getSelection()!.removeAllRanges();
  });

  it('resolves a text from a namespace that loaded after the first pick', async () => {
    const user = userEvent.setup();
    await mountLoadGame();
    rightClick(loadGameTitle());
    await user.keyboard('{Escape}');
    // Made-up words: this test runs on the real catalogs, where a sentence with a value ("Open {{name}}") matches real ones.
    const late =document.body.appendChild(Object.assign(document.createElement('p'), { textContent: 'Qzx late fixture qzx' }));
    expect(rightClick(late)).toBe(true);

    i18n.addResourceBundle('en', 'lateFixture', { screen: { open: 'Qzx late fixture qzx' } });
    try {
      const dialog = await correct(user, late);
      expect(within(dialog).getByText('lateFixture:screen.open')).toBeInTheDocument();
    } finally {
      i18n.removeResourceBundle('en', 'lateFixture');
      late.remove();
    }
  });
});

describe('a touch hold', () => {
  const touch = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', element: Element, x = 20, y = 20) =>
    fireEvent[type](element, { pointerType: 'touch', pointerId: 7, clientX: x, clientY: y });

  it('opens the same row after a hold, and not when the finger scrolls', async () => {
    await mountLoadGame();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    touch('pointerDown', loadGameTitle());
    touch('pointerMove', loadGameTitle(), 20, 20 + HOLD_DRIFT_PX + 5);
    act(() => { vi.advanceTimersByTime(HOLD_MS * 2); });
    expect(correctRow()).toBeNull();
    touch('pointerUp', loadGameTitle());

    touch('pointerDown', loadGameTitle());
    act(() => { vi.advanceTimersByTime(HOLD_MS); });
    vi.useRealTimers();
    expect(await screen.findByRole('menuitem', { name: 'Correct Text' })).toBeInTheDocument();
  });
});

describe('a surface with its own menu', () => {
  /** A surface menu laid out by the menu rule: an arranging set, then the item's own actions. */
  function Surface({ text, disabled = false }: { text: string; disabled?: boolean }) {
    return (
      <ContextMenu>
        <ContextMenuTrigger disabled={disabled}><span>{text}</span></ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem>Small</ContextMenuItem>
          <ContextMenuSeparator />
          <CorrectionMenuSection />
          <ContextMenuItem>Duplicate</ContextMenuItem>
          <ContextMenuItem>Delete</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    );
  }

  const rows = () => screen.getAllByRole('menuitem').map((row) => row.textContent);

  it('keeps every row and adds Correct Text above the item’s own actions when the text fits a key', async () => {
    render(<><Surface text="Load Game" /><CorrectionPickHost /></>);

    rightClick(screen.getByText('Load Game'));

    await screen.findByRole('menu');
    expect(rows()).toEqual(['Small', 'Correct Text', 'Duplicate', 'Delete']);
    expect(screen.getAllByRole('menu')).toHaveLength(1);
  });

  it('opens the pick’s own row on a touch hold over a surface whose menu is off, as a right-click does', async () => {
    render(<><Surface text="Load Game" disabled /><CorrectionPickHost /></>);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    fireEvent.pointerDown(screen.getByText('Load Game'), { pointerType: 'touch', pointerId: 3, clientX: 5, clientY: 5 });
    act(() => { vi.advanceTimersByTime(HOLD_MS); });
    vi.useRealTimers();

    await screen.findByRole('menu');
    expect(rows()).toEqual(['Correct Text']);
  });

  it('keeps every row and adds nothing when the text fits no key', async () => {
    render(<><Surface text="Harbor Night" /><CorrectionPickHost /></>);

    rightClick(screen.getByText('Harbor Night'));

    await screen.findByRole('menu');
    expect(rows()).toEqual(['Small', 'Duplicate', 'Delete']);
  });
});

describe('the correction dialog', () => {
  it('keeps the vote rows and the field in place when the person chooses their own text', async () => {
    const user = userEvent.setup();
    server.state.corrections.set('game:loadGame.title', [otherCorrection('c1', 'Load a Game', { votes: 3 }), otherCorrection('c2', 'Open Game')]);
    await mountLoadGame();
    const dialog = await correct(user, loadGameTitle(), 'game:loadGame.title');
    await within(dialog).findByText('Load a Game');
    const field = within(dialog).getByRole('textbox', { name: 'Your Text' });
    const voteRows = [...dialog.querySelectorAll('[data-correction-id]')];
    expect(field).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Send Correction' })).toBeDisabled();

    await user.click(within(dialog).getByRole('checkbox', { name: 'Write My Own Text' }));

    expect(field).toBeEnabled();
    expect(within(dialog).getByRole('textbox', { name: 'Your Text' })).toBe(field);
    expect([...dialog.querySelectorAll('[data-correction-id]')]).toEqual(voteRows);
  });

  it('shows the sign-in step inside the dialog for a signed-out person', async () => {
    const user = userEvent.setup();
    await mountLoadGame();
    AuthService.token = null;
    const dialog = await correct(user, loadGameTitle(), 'game:loadGame.title');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Write My Own Text' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Your Text' }), '!');

    await user.click(within(dialog).getByRole('button', { name: 'Send Correction' }));

    expect(await within(dialog).findByText('Sign in to send a correction.')).toBeInTheDocument();
    expect(server.callsTo('POST', '/translations/corrections')).toEqual([]);
  });

  it('shows a blocked person the block refusal in words', async () => {
    const user = userEvent.setup();
    server.state.callerBlocked = true;
    await mountLoadGame();
    const dialog = await correct(user, loadGameTitle(), 'game:loadGame.title');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Write My Own Text' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Your Text' }), '!');
    await user.click(within(dialog).getByRole('button', { name: 'Send Correction' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('You can no longer send corrections.');
  });
});
