// @vitest-environment jsdom
// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from 'react-toastify';
import { useLibraryLinking } from './useLibraryLinking';
import { closeErrorDetails, getErrorDetailsState } from './errorDetails';

vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));
vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/lib/jsonFileWorkerUtils', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...(await (await import('@/test/inlineJsonWorker')).inlineJsonWorker()),
}));

const noop = vi.fn();

function Harness({ onReady }: { onReady: (open: (kind: 'dictionary') => void) => void }) {
  const { dialogs, openImportFile } = useLibraryLinking({
    worldId: 'w', worldName: 'Sedge', entities: [], dictionaries: [], placeholders: [], worldPlaceholders: [],
    placeholderGroups: [], locations: [], traits: [], traitGroups: [], stats: [], statGroups: [],
    updateEntity: noop, updateDictionary: noop, setEntities: noop, setDictionaries: noop,
    addEntityToWorld: noop, addBookToWorld: noop, addPlaceholder: noop, addLocation: noop,
    vrmStore: undefined, setVrmStore: noop, mediaList: undefined, setMediaList: noop,
    setOwnedLibraryIds: noop, reopenPicker: noop, exportEntity: noop, exportDictionary: noop, supporterCopy: null,
  });
  onReady(openImportFile);
  return <>{dialogs}</>;
}

const lossyBook = new File([JSON.stringify({
  name: 'Dock Lore',
  entries: [{ keys: ['ship'], content: 'Ships wait.', extensions: { position: 1, group: 'harbor' } }],
})], 'Dock Lore.json', { type: 'application/json' });

async function pickForReview(file: File) {
  let open: ((kind: 'dictionary') => void) | undefined;
  render(<Harness onReady={(fn) => { open = fn; }} />);
  act(() => open!('dictionary'));
  fireEvent.change(document.querySelector<HTMLInputElement>('input[type="file"][accept=".json,.png,.webp"]')!, { target: { files: [file] } });
  return screen.findByRole('dialog');
}

afterEach(() => { cleanup(); vi.mocked(toast.warning).mockClear(); });

describe("the World Editor's Import file…", () => {
  it('shows the import report once the author confirms the review', async () => {
    const dialog = await pickForReview(lossyBook);
    expect(toast.warning).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add Dictionary' }));

    await waitFor(() => expect(toast.warning).toHaveBeenCalledTimes(1));
    const toasted = render(<>{vi.mocked(toast.warning).mock.calls[0][0] as ReactNode}</>);
    expect([...toasted.container.querySelectorAll('span')].map((line) => line.textContent))
      .toEqual(['Imported 1 dictionary.', "Parts of Dock Lore.json didn't import: group."]);
    fireEvent.click(within(toasted.container).getByRole('button', { name: 'View Details →' }));
    expect(getErrorDetailsState().entry?.details).toBe("Dock Lore.json\nSettings that don't apply: group");
    closeErrorDetails();
  });

  it('shows nothing when the author cancels', async () => {
    const dialog = await pickForReview(lossyBook);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(toast.warning).not.toHaveBeenCalled();
  });
});
