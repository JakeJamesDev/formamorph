import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import { renderItemsTab } from '@/test/itemsTabBench';
import { panelWorld } from '@/test/panelBench';
import { blankItem } from '@/lib/items';
import { clearCodeUseReveal, requestCodeUseReveal } from '@/lib/codeUseReveal';
import type { Effect, World } from '@/types';

/** A Find All Uses row bound for an item's or an Effect's script, arriving at the Items tab. */

vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]), storeWorld: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn() }));
vi.mock('react-toastify', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() }, ToastContainer: () => null }));

const CODE = '// first\nreturn stats.Nerve.value;';
const effect = (id: string, name: string, extra: Partial<Effect> = {}): Effect =>
  ({ id, name, description: '', duration: { kind: 'permanent' }, statRows: [], traitRows: [], ...extra });
// Three Effects, so every row opens collapsed.
const effects = [effect('calm', 'Calm'), effect('poison', 'Poison', { scripts: [{ id: 'tick', timing: 'eachTurn', code: CODE }] }), effect('rest', 'Rest')];
const tonic = { ...blankItem('tonic', 'Tonic'), scripts: [{ id: 'drink', timing: 'used' as const, code: CODE }] };
const world = panelWorld({ items: [tonic], effects } as Partial<World>);

/** The caret's offset in the one script box on screen. */
const caret = async () => {
  const editor = await waitFor(() => {
    const found = document.querySelector('.cm-editor');
    expect(found).toBeTruthy();
    return found as HTMLElement;
  });
  return EditorView.findFromDOM(editor)!.state.selection.main.head;
};

afterEach(() => { clearCodeUseReveal(); });

describe('a Find All Uses row on the Items tab', () => {
  it('opens the Effect’s collapsed row and puts the caret on the line', async () => {
    renderItemsTab(world, 'advanced');
    fireEvent.click(screen.getByRole('button', { name: 'Select Effects' }));
    expect(document.querySelector('.cm-editor')).toBeNull();
    act(() => requestCodeUseReveal({ entityId: null, rowId: 'poison', effect: true, timing: 'eachTurn', scriptId: 'tick', line: 2 }));
    await waitFor(async () => expect(await caret()).toBe('// first\n'.length));
  });

  it('shows the item’s Scripts tab and puts the caret on the line', async () => {
    renderItemsTab(world, 'advanced');
    fireEvent.click(screen.getByText('Tonic', { exact: true }));
    expect(document.querySelector('.cm-editor')).toBeNull();
    act(() => requestCodeUseReveal({ entityId: null, rowId: 'tonic', item: true, timing: 'used', scriptId: 'drink', line: 2 }));
    await waitFor(async () => expect(await caret()).toBe('// first\n'.length));
  });
});
