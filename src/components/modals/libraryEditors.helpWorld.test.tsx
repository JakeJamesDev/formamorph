import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import EntityEditorModal from './EntityEditorModal';
import DictionaryEditorModal from './DictionaryEditorModal';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { TooltipProvider } from '@/components/ui/tooltip';
import { focusOn, helpFocus, useHelpFocus } from '@/lib/formaquestion/helpFocus';
import { aiContextExportBlock, helpWorld, type OpenWorld } from '@/lib/formaquestion/helpWorld';
import { emptyToolSnapshot } from '@/lib/tools/toolSnapshot';
import { emptyCodeWorld } from '@/test/helpFixtures';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import EntityStorageService from '@/services/EntityStorageService';
import type { Dictionary, Entity, LibrarySupporterCopyMarker } from '@/types';

/** Both library editors register their draft as Formaquestion's open world and open item while they show. */

vi.mock('@/services/EntityStorageService', () => ({
  default: { getEntityData: vi.fn(), getEntityMetadata: vi.fn().mockResolvedValue([]), storeEntity: vi.fn() },
}));
vi.mock('@/services/DictionaryStorageService', () => ({
  default: { getDictionaryData: vi.fn(), getDictionaryMetadata: vi.fn().mockResolvedValue([]), storeDictionary: vi.fn() },
}));
vi.mock('@/services/ModelStorageService', () => ({ default: { getModelMetadata: () => Promise.resolve([]) } }));
vi.mock('@/contexts/GameDataContext', () => ({
  useGameData: () => undefined,
  useGameDataOptional: () => undefined,
  NoWorld: ({ children }: { children: ReactNode }) => children,
}));

if (typeof window.matchMedia !== 'function') {
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

const marker: LibrarySupporterCopyMarker = { listingId: 'L1', accountId: 'A1', revision: 1, sourceWorldId: 'w-source' };
const wren = { id: 'wren', name: 'Wren', playerDescription: 'A heron keeper.' } as Entity;
const lore = { id: 'lore', name: 'Fen Lore', enabled: true, entries: [{ id: 'pact', name: 'Ashen Pact', key: ['pact'], value: 'An oath.' }] } as Dictionary;

/** The World Editor's registration and its open entity panel, as they stand before a library editor opens over them. */
const worldEditorOpen = vi.fn();
const WORLD_EDITOR: OpenWorld = {
  lean: 'editor', snapshot: emptyToolSnapshot, authored: emptyCodeWorld, world: () => ({ ...emptyCodeWorld(), entities: [] }) as never,
  open: worldEditorOpen, addEntity: vi.fn(), supporterCopy: () => null,
};
function WorldEditorPanel() {
  useHelpFocus(focusOn('entity', { id: 'mara', name: 'Mara' }));
  return null;
}

const shell = (children: ReactNode) => <SettingsProvider><TooltipProvider>{children}</TooltipProvider></SettingsProvider>;
const entityEditor = (props: { entityId?: string | null; draft?: Entity | null; initialTab?: 'entity' | 'stats' }) =>
  shell(<><EntityEditorModal entityId={props.entityId ?? null} draft={props.draft} initialTab={props.initialTab} onClose={vi.fn()} /><WorldEditorPanel /></>);

let unregisterWorldEditor: () => void;
beforeEach(() => { unregisterWorldEditor = helpWorld.register(WORLD_EDITOR); });
afterEach(() => { cleanup(); unregisterWorldEditor(); });

describe('the library entity editor', () => {
  it('registers nothing while closed', () => {
    render(entityEditor({}));
    expect(helpWorld.get()).toBe(WORLD_EDITOR);
  });

  it('is the open world over the World Editor, with its draft above the World Editor\'s open entity, and gives it back on close', async () => {
    // Mounted closed first, as its host does, so the World Editor's panel registers after it. The Stats tab has no entity panel of its own.
    const view = render(entityEditor({}));
    view.rerender(entityEditor({ draft: wren, initialTab: 'stats' }));
    await waitFor(() => expect(helpWorld.get()?.library).toBe(true));
    const open = helpWorld.get()!;
    expect(helpFocus.get()).toMatchObject({ kind: 'entity', id: 'wren' });
    expect(open.world!().entities).toEqual([wren]);
    // The code test and the Tools read the same draft.
    expect(open.authored().entities).toEqual([wren]);
    expect(open.snapshot().world.entities.map(({ name }) => name)).toEqual(['Wren']);
    // A source is a plain name: nothing opens the World Editor behind it, and nothing adds an entity.
    expect(open.open).toBeUndefined();
    expect(open.addEntity).toBeUndefined();
    expect(aiContextExportBlock(open)).toBeNull();

    view.rerender(entityEditor({}));
    expect(helpWorld.get()).toBe(WORLD_EDITOR);
    expect(helpFocus.get()).toMatchObject({ id: 'mara' });
    expect(worldEditorOpen).not.toHaveBeenCalled();
  });

  it('refuses a trace export while a stored entity\'s marker loads, and after it loads a Supporter Copy', async () => {
    let load!: (entity: Entity) => void;
    vi.mocked(EntityStorageService.getEntityData).mockReturnValue(new Promise((resolve) => { load = resolve; }));
    vi.mocked(EntityStorageService.getEntityMetadata).mockResolvedValue([{ id: 'wren', name: 'Wren', supporterCopy: marker }]);
    render(entityEditor({ entityId: 'wren' }));
    await waitFor(() => expect(helpWorld.get()?.library).toBe(true));
    expect(helpWorld.get()!.supporterCopy!()).toBeUndefined();
    expect(aiContextExportBlock(helpWorld.get())).not.toBeNull();

    await act(async () => { load(wren); });
    await waitFor(() => expect(helpWorld.get()!.world!().entities).toEqual([wren]));
    expect(helpWorld.get()!.supporterCopy!()).toEqual(marker);
    expect(aiContextExportBlock(helpWorld.get())).not.toBeNull();
  });
});

describe('the library dictionary editor', () => {
  it('is the open world, with the selected entry as the open item, and gives the World Editor back on close', async () => {
    const editor = (draft: Dictionary | null) => shell(<DictionaryEditorModal dictionaryId={null} draft={draft} onClose={vi.fn()} />);
    const view = render(editor(null));
    view.rerender(editor(lore));
    await waitFor(() => expect(helpFocus.get()).toMatchObject({ kind: 'dictionary', id: 'pact' }));
    expect(helpWorld.get()!.world!().dictionaries).toEqual([lore]);
    expect(aiContextExportBlock(helpWorld.get())).toBeNull();

    view.rerender(editor(null));
    expect(helpWorld.get()).toBe(WORLD_EDITOR);
  });

  it('reads no book while the next one loads, though its store still holds the last', async () => {
    const ember = { id: 'ember', name: 'Ember Lore', enabled: true, entries: [] } as unknown as Dictionary;
    let load!: (book: Dictionary) => void;
    vi.mocked(DictionaryStorageService.getDictionaryData).mockReturnValue(new Promise((resolve) => { load = resolve; }));
    const editor = (dictionaryId: string | null, draft: Dictionary | null = null) => shell(<DictionaryEditorModal dictionaryId={dictionaryId} draft={draft} onClose={vi.fn()} />);
    const view = render(editor(null, lore));
    await waitFor(() => expect(helpWorld.get()!.world!().dictionaries).toEqual([lore]));
    view.rerender(editor(null));
    view.rerender(editor('ember'));
    await waitFor(() => expect(helpWorld.get()?.library).toBe(true));
    expect(helpWorld.get()!.world!().dictionaries).toEqual([]);
    expect(helpFocus.get()).toBeUndefined();

    await act(async () => { load(ember); });
    await waitFor(() => expect(helpWorld.get()!.world!().dictionaries).toEqual([ember]));
  });
});
