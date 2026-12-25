// @vitest-environment jsdom
// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from 'react-toastify';
import { useLibraryLinking } from './useLibraryLinking';
import { closeErrorDetails, getErrorDetailsState } from './errorDetails';
import { textPng } from '@/test/textPng';

vi.mock('@/services/AuthService', () => ({ default: { getCurrentUser: () => null } }));
vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/lib/jsonFileWorkerUtils', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...(await (await import('@/test/inlineJsonWorker')).inlineJsonWorker()),
}));

const noop = vi.fn();
const addBookToWorld = vi.fn();

type OpenImport = (kind: 'dictionary' | 'entity') => void;

function Harness({ onReady }: { onReady: (open: OpenImport) => void }) {
  const { dialogs, openImportFile } = useLibraryLinking({
    items: [], worldOptions: [],
    worldId: 'w', worldName: 'Sedge', entities: [], dictionaries: [], placeholders: [], worldPlaceholders: [],
    placeholderGroups: [], locations: [], traits: [], traitGroups: [], stats: [], statGroups: [],
    updateEntity: noop, updateDictionary: noop, setEntities: noop, setDictionaries: noop,
    addEntityToWorld: noop, addBookToWorld, addPlaceholder: noop, addLocation: noop,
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

async function pickForReview(file: File, kind: 'dictionary' | 'entity' = 'dictionary') {
  let open: OpenImport | undefined;
  render(<Harness onReady={(fn) => { open = fn; }} />);
  act(() => open!(kind));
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

  it('reviews the lorebook inside a NovelAI PNG', async () => {
    const png = textPng('naidata', btoa(JSON.stringify({ lorebookVersion: 5, entries: [{ keys: ['ship'], text: 'Ships wait.', enabled: true }] })));
    const dialog = await pickForReview(new File([png], 'Dock Lore.png', { type: 'image/png' }));

    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add Dictionary' }));

    await waitFor(() => expect(addBookToWorld).toHaveBeenCalledTimes(1));
    expect(addBookToWorld.mock.calls[0][0]).toMatchObject({ name: 'Dock Lore', entries: [{ key: ['ship'], value: 'Ships wait.' }] });
  });

  it("names a card's lorebook, which doesn't come in with the entity", async () => {
    const card = new File([JSON.stringify({
      spec: 'chara_card_v2',
      data: { name: 'Wren', character_book: { name: 'Gate Lore', entries: [{ keys: ['gate'], content: 'The gate sticks.' }] } },
    })], 'Wren.json', { type: 'application/json' });
    const dialog = await pickForReview(card, 'entity');

    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add Entity' }));

    await waitFor(() => expect(toast.warning).toHaveBeenCalledTimes(1));
    const toasted = render(<>{vi.mocked(toast.warning).mock.calls[0][0] as ReactNode}</>);
    expect([...toasted.container.querySelectorAll('span')].map((line) => line.textContent))
      .toEqual(['Imported 1 entity.', "Parts of Wren.json didn't import: the lorebook “Gate Lore”."]);
    fireEvent.click(within(toasted.container).getByRole('button', { name: 'View Details →' }));
    expect(getErrorDetailsState().entry?.details).toBe('Wren.json\nLorebook not imported: Gate Lore');
    closeErrorDetails();
  });

  it('shows nothing when the author cancels', async () => {
    const dialog = await pickForReview(lossyBook);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(toast.warning).not.toHaveBeenCalled();
  });
});
