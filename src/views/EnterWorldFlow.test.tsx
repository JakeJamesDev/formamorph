import { act, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { renderEnterWorld } from '@/test/enterWorldBench';
import WorldStorageService from '@/services/WorldStorageService';
import EntityStorageService from '@/services/EntityStorageService';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import ModelStorageService from '@/services/ModelStorageService';
import { DEFAULT_WORLDS, tombstoneDefaultWorld } from '@/lib/defaultWorlds';
import { acceptAgeGate } from '@/lib/ageGate';
import type { StoredWorldRecord } from '@/services/WorldStorageService';
import { toast } from 'react-toastify';
import { toastTexts } from '@/test/toastText';
import { readWorldPersona, rememberWorldPersona, setDefaultPersona } from '@/lib/personaPick';
import { saveWorldAdditionDefaults } from '@/lib/worldAdditionDefaults';
import { buildInitialSelection } from '@/lib/dictionarySelection';
import { optionRows } from '@/test/traitRows';
import type { Dictionary, GameLocation, PersonaRef, WorldOption, WorldOverview } from '@/types';
import { oneRoutine } from '@/test/routines';
import { phValues } from '@/test/placeholderValues';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { accentText } from '../../electron/generatedLanguage.cjs';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';

vi.mock('react-toastify', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn() },
  ToastContainer: () => null,
}));
// WebGL rendering is outside the entry contract; Avatar's controls and handoff stay real.
vi.mock('./VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

/** Click Finalize Avatar once the library's models load: the button stays disabled until then. */
async function finalize() {
  const button = await screen.findByRole('button', { name: 'Finalize Avatar' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
}

const world = (avatar = false): StoredWorldRecord => ({
  id: 'entry-world', name: 'Entry World',
  data: {
    version: __APP_VERSION__,
    worldOverview: { name: 'Entry World', description: '', author: '', systemPrompt: '', tags: [], ...(avatar ? { legacyVrmFallback: { kind: 'default' } } : {}) },
    stats: [], entities: [], statUpdates: [],
    traits: [
      { id: 'default', name: 'Default trait', isDefault: true, modifiers: [] },
      { id: 'extra', name: 'Extra trait', groupId: 'group', modifiers: [] },
    ],
    traitGroups: [{ id: 'group', name: 'Other traits' }],
    locations: [
      { id: 'harbor', name: 'Harbor', isStarting: true },
      { id: 'hill', name: 'Hill', isStarting: true },
    ],
    dictionaries: [
      { id: 'shared', name: 'World book', enabled: true, entries: [] },
      { id: 'off', name: 'Disabled book', enabled: false, entries: [] },
    ],
  },
});

beforeEach(async () => {
  localStorage.clear();
  DEFAULT_WORLDS.forEach(({ id }) => tombstoneDefaultWorld(id));
  acceptAgeGate();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [] }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  })));
  // The player has one Avatar, so a User's Default pick still earns the Avatar step.
  vi.spyOn(ModelStorageService, 'getModelMetadata').mockResolvedValue([
    { id: 'heron', name: 'Heron', type: 'model/vrm', size: 1, createdAt: '2026-01-01', thumbnail: 'data:,', hasFileThumbnail: false },
  ]);
  await WorldStorageService.storeWorld(world());
  await EntityStorageService.storeEntity({
    id: 'companion', name: 'Companion',
    data: { id: 'companion', name: 'Companion', playerDescription: '', aiDescription: '', aiSummary: '' },
  });
  await DictionaryStorageService.storeDictionary({
    id: 'shared', name: 'Library book',
    data: {
      id: 'shared', name: 'Library book', enabled: true,
      entries: [{ id: 'library-entry', name: 'Library entry', key: ['note'], value: 'A note.' }],
    },
  });
});
const NO_PERSONA = { ref: { source: 'none' } };

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function enter() {
  fireEvent.click(await screen.findByText('Entry World'));
  fireEvent.click(await screen.findByRole('button', { name: 'Enter World' }));
  await screen.findByRole('dialog', { name: 'Enter Entry World' });
}

describe('the retained entry draft', () => {
  it('starts remembered additions as independent runtime copies, leaving the library and the world as stored', async () => {
    const original = await WorldStorageService.getWorldData('entry-world');
    // The choices the test above saves through the step: the Companion, and the library book enabled and first.
    const items = buildInitialSelection(
      world().data.dictionaries as Dictionary[], await DictionaryStorageService.getDictionaryMetadata(),
    );
    const library = items.find((item) => item.source === 'library')!;
    saveWorldAdditionDefaults('entry-world', {
      entityIds: new Set(['companion']),
      dictionaryItems: [{ ...library, enabled: true }, ...items.filter((item) => item !== library)],
    });
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].dictionaries).toEqual([
      expect.objectContaining({ name: 'Library book', id: expect.not.stringMatching(/^shared$/) }),
      expect.objectContaining({ name: 'World book', id: 'shared' }),
    ]);
    expect(onStartGame.mock.calls[0][0].characters).toEqual([expect.objectContaining({ name: 'Companion', id: expect.not.stringMatching(/^companion$/) })]);
    expect((await DictionaryStorageService.getDictionaryData('shared')).entries[0].id).toBe('library-entry');
    expect(await WorldStorageService.getWorldData('entry-world')).toEqual(original);
  });

  it('keeps saved none across restart and one-game overrides, without persisting traits or location', async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Default trait' }));
    fireEvent.click(screen.getByRole('button', { name: 'Starting Location' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Hill' }));
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable World book from World' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remember Additions' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include Companion' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable Library book from Library' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].traits).toEqual([]);
    expect(onStartGame.mock.calls[0][0].locationId).toBe('hill');
    expect(onStartGame.mock.calls[0][0].dictionaries).toEqual([expect.objectContaining({ name: 'Library book' })]);
    expect(onStartGame.mock.calls[0][0].characters).toEqual([expect.objectContaining({ name: 'Companion' })]);
    cleanup();
    onStartGame.mockClear();
    renderEnterWorld({ onStartGame });
    await enter();
    expect(screen.getByRole('checkbox', { name: 'Default trait' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Starting Location' }));
    expect(screen.getByRole('radio', { name: /Random/ })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    expect(screen.getByRole('checkbox', { name: 'Include Companion' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Enable Library book from Library' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Enable World book from World' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledWith({
      traits: ['default'], avatar: null, locationId: null, dictionaries: [], characters: [], persona: NO_PERSONA, ownedTraits: {}, options: {},
    }));
    cleanup();
    onStartGame.mockClear();
    renderEnterWorld({ onStartGame });
    fireEvent.click(await screen.findByText('Entry World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledWith({
      traits: ['default'], avatar: null, locationId: null, persona: NO_PERSONA, ownedTraits: {},
    }));
  });

  it('keeps defaults independent for two local worlds', async () => {
    const second = { ...world(), id: 'second-world', name: 'Second World' };
    await WorldStorageService.storeWorld(second);
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include Companion' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remember Additions' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(await screen.findByText('Second World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Enter World' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Library Additions' }));
    expect(screen.getByRole('checkbox', { name: 'Include Companion' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable World book from World' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remember Additions' }));
    cleanup();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    expect(screen.getByRole('checkbox', { name: 'Include Companion' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Enable World book from World' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(await screen.findByText('Second World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Enter World' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Library Additions' }));
    expect(screen.getByRole('checkbox', { name: 'Enable World book from World' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledWith({
      traits: ['default'], avatar: null, locationId: null, dictionaries: [], characters: [], persona: NO_PERSONA, ownedTraits: {}, options: {},
    }));
  });

  it('keeps a remembered lone world dictionary editable after the library is removed', async () => {
    const w = world();
    w.data.traits = [];
    w.data.locations = [{ id: 'harbor', name: 'Harbor', isStarting: true }];
    w.data.dictionaries = [{ id: 'shared', name: 'World book', enabled: true, entries: [] }];
    await WorldStorageService.storeWorld(w);
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable World book from World' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remember Additions' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    cleanup();
    await EntityStorageService.deleteEntity('companion');
    await DictionaryStorageService.deleteDictionary('shared');
    renderEnterWorld({ onStartGame });
    await enter();
    expect(onStartGame).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox', { name: 'Enable World book from World' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable World book from World' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remember Additions' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame.mock.calls[0][0].dictionaries).toEqual([expect.objectContaining({ id: 'shared' })]));
  });

  it('reports a failed save without false success, retains the draft, and saves on retry', async () => {
    renderEnterWorld();
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include Companion' }));
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage full', 'QuotaExceededError');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Remember Additions' }));
    expect(screen.queryByRole('button', { name: 'Remembered' })).not.toBeInTheDocument();
    expect(toastTexts(vi.mocked(toast.error))).toContain("Couldn't save these additions. Try again.View Details →");
    expect(screen.getByRole('checkbox', { name: 'Include Companion' })).toBeChecked();
    write.mockRestore();
    fireEvent.click(screen.getByRole('button', { name: 'Remember Additions' }));
    expect(screen.getByRole('button', { name: 'Remembered' })).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    cleanup();
    renderEnterWorld();
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    expect(screen.getByRole('checkbox', { name: 'Include Companion' })).toBeChecked();
  });

  it.each([false, true])('keeps Introduction first with no pickers (Avatar: %s)', async avatar => {
    const w = world(avatar);
    w.data.traits = [];
    w.data.locations = [{ id: 'harbor', name: 'Harbor', isStarting: true }];
    w.data.dictionaries = [{ id: 'shared', name: 'World book', enabled: true, entries: [] }];
    w.data.worldOverview = { ...w.data.worldOverview as object, introReadme: '# Welcome\nRead before entering.' };
    await WorldStorageService.storeWorld(w);
    await EntityStorageService.deleteEntity('companion');
    await DictionaryStorageService.deleteDictionary('shared');
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    fireEvent.click(await screen.findByText('Entry World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Enter World' }));
    const intro = await screen.findByRole('dialog', { name: 'Introduction' });
    expect(within(intro).getByRole('heading', { name: 'Welcome' })).toBeInTheDocument();
    expect(onStartGame).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Finalize Avatar' })).not.toBeInTheDocument();
    fireEvent.click(within(intro).getByRole('button', { name: 'Close' }));
    if (avatar) await finalize();
    await waitFor(() => expect(onStartGame).toHaveBeenCalledTimes(1));
    expect(onStartGame.mock.calls[0][0].dictionaries).toEqual([expect.objectContaining({ id: 'shared', name: 'World book' })]);
  });

  it('starts Quick Start with a group short of its minimum, which disables Start Game in setup', async () => {
    const w = world();
    w.data.traitGroups = [{ id: 'group', name: 'Other traits', parentId: null, minPicks: 1 }];
    await WorldStorageService.storeWorld(w);
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    expect(screen.getByRole('button', { name: 'Start Game' })).toBeDisabled();
    cleanup();
    renderEnterWorld({ onStartGame });
    fireEvent.click(await screen.findByText('Entry World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledWith({
      traits: ['default'], avatar: null, locationId: null, persona: NO_PERSONA, ownedTraits: {},
    }));
  });

  it('starts from the workspace when no library or Avatar continuation remains', async () => {
    const w = world();
    w.data.dictionaries = [];
    await WorldStorageService.storeWorld(w);
    await EntityStorageService.deleteEntity('companion');
    await DictionaryStorageService.deleteDictionary('shared');
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();

    fireEvent.click(screen.getByRole('button', { name: /Other traits/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Extra trait' }));
    fireEvent.click(screen.getByRole('button', { name: 'Starting Location' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Hill' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));

    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame).toHaveBeenCalledWith({
      traits: ['default', 'extra'],
      avatar: null,
      locationId: 'hill',
      dictionaries: [expect.objectContaining({ name: 'Default', enabled: true })],
      characters: [],
      persona: NO_PERSONA,
      ownedTraits: {},
      options: {},
    });
  });

  it("puts an added library character's owned traits in the tree and starts the game with them on its copy", async () => {
    await EntityStorageService.storeEntity({
      id: 'wolf', name: 'Wolf',
      data: {
        id: 'wolf', name: 'Wolf',
        traits: [
          { id: 'loyal', name: 'Loyal', isDefault: true, modifiers: [] },
          { id: 'oath', name: 'Oath', modifiers: [], requires: [{ all: [{ kind: 'trait', id: 'elsewhere', name: 'Extra trait' }] }] },
        ],
      },
    });
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include Wolf' }));
    // The entity node's nav row appears once the library data loads; it reads its pick count.
    fireEvent.click(await screen.findByRole('button', { name: /^Wolf/ }));
    expect(await screen.findByRole('checkbox', { name: 'Loyal' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Oath/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    const copy = (onStartGame.mock.calls[0][0].characters as { id: string; name: string; traits: { requires?: { id: string }[] }[] }[])
      .find((e) => e.name === 'Wolf')!;
    expect(copy.id).not.toBe('wolf');
    expect(copy.traits[1].requires).toEqual([{ all: [{ kind: 'trait', id: 'extra', name: 'Extra trait' }] }]);
    expect(onStartGame.mock.calls[0][0].ownedTraits).toEqual({ [copy.id]: ['loyal'] });
  });

  it('retains workspace and library choices through navigation and starts from those choices', async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Default trait' }));
    fireEvent.click(screen.getByRole('button', { name: /Other traits/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Extra trait' }));
    fireEvent.click(screen.getByRole('button', { name: 'Starting Location' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Hill' }));
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include Companion' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable Library book from Library' }));
    fireEvent.click(screen.getByRole('button', { name: 'Inspect Library book from Library' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move Library book from Library Up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move Library book from Library Up' }));

    fireEvent.click(screen.getByRole('button', { name: 'Starting Location' }));
    expect(screen.getByRole('radio', { name: 'Hill' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: /Other traits/ }));
    expect(screen.getByRole('checkbox', { name: 'Extra trait' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    expect(screen.getByRole('checkbox', { name: 'Include Companion' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Enable World book from World' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Enable Library book from Library' })).toBeChecked();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search Library Additions' }), { target: { value: 'World book' } });
    expect(screen.queryByText('Library book')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledTimes(1));
    expect(onStartGame).toHaveBeenCalledWith({
      traits: ['extra'], avatar: null, locationId: 'hill',
      dictionaries: [
        expect.objectContaining({
          name: 'Library book',
          id: expect.not.stringMatching(/^shared$/),
          entries: [expect.objectContaining({ id: expect.not.stringMatching(/^library-entry$/) })],
        }),
        expect.objectContaining({ name: 'World book', id: 'shared' }),
      ],
      characters: [expect.objectContaining({ name: 'Companion', id: expect.not.stringMatching(/^companion$/) })],
      persona: NO_PERSONA, ownedTraits: {}, options: {},
    });
    expect((await EntityStorageService.getEntityData('companion')).id).toBe('companion');
    expect(await DictionaryStorageService.getDictionaryData('shared')).toMatchObject({
      id: 'shared', entries: [{ id: 'library-entry' }],
    });
  });

  it('starts the next visit fresh after an Avatar handoff, and resets it on cancel and re-entry', async () => {
    await WorldStorageService.storeWorld(world(true));
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    // A handed-off draft that would show through: the Companion added, and the library book first.
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include Companion' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable Library book from Library' }));
    fireEvent.click(screen.getByRole('button', { name: 'Inspect Library book from Library' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move Library book from Library Up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move Library book from Library Up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue to Avatar' }));
    await finalize();
    expect(onStartGame).toHaveBeenCalledOnce();
    const order = () => within(screen.getByRole('list', { name: 'Dictionary Order' }))
      .getAllByRole('listitem').map((item) => item.textContent);
    // The harness keeps the flow mounted after handoff; start another ordinary visit.
    await enter();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Default trait' }));
    fireEvent.click(screen.getByRole('button', { name: 'Starting Location' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Hill' }));
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include Companion' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable World book from World' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await enter();
    expect(screen.getByRole('checkbox', { name: 'Default trait' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Starting Location' }));
    expect(screen.getByRole('radio', { name: /Random/ })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    expect(screen.getByRole('checkbox', { name: 'Include Companion' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Enable World book from World' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Enable Library book from Library' })).not.toBeChecked();
    expect(order()[0]).toContain('World book');
  });

  it('replaces and click-again clears traits in an exclusive category', async () => {
    const w = world();
    w.data.traits = [
      { id: 'first', name: 'First path', groupId: 'group', modifiers: [] },
      { id: 'second', name: 'Second path', groupId: 'group', modifiers: [] },
    ];
    w.data.traitGroups = [{ id: 'group', name: 'Paths', parentId: null, maxPicks: 1 }];
    await WorldStorageService.storeWorld(w);
    renderEnterWorld();
    await enter();

    const first = screen.getByRole('radio', { name: 'First path' });
    const second = screen.getByRole('radio', { name: 'Second path' });
    fireEvent.click(first);
    expect(first).toBeChecked();
    fireEvent.click(second);
    expect(first).not.toBeChecked();
    expect(second).toBeChecked();
    fireEvent.click(second);
    expect(second).not.toBeChecked();
    expect(screen.getByLabelText('0 of 2 selected')).toHaveTextContent('0/2');
  });

  it('ignores duplicate starts and a library load that completes after cancellation', async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable Library book from Library' }));
    const book = await DictionaryStorageService.getDictionaryData('shared');
    let finish!: (value: typeof book) => void;
    const load = vi.spyOn(DictionaryStorageService, 'getDictionaryData')
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const start = screen.getByRole('button', { name: 'Start Game' });
    act(() => { fireEvent.click(start); fireEvent.click(start); });
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Loading…' }));
    expect(load).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await enter();
    await act(async () => finish(book));
    expect(onStartGame).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Enter Entry World' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledTimes(1));
  });

  it('skips selected library records that disappear before finalization', async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include Companion' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable Library book from Library' }));
    await EntityStorageService.deleteEntity('companion');
    await DictionaryStorageService.deleteDictionary('shared');

    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame).toHaveBeenCalledWith({
      traits: ['default'], avatar: null, locationId: null,
      dictionaries: [expect.objectContaining({ id: 'shared', name: 'World book' })],
      characters: [],
      persona: NO_PERSONA, ownedTraits: {}, options: {},
    });
  });

  it.each(['entity', 'dictionary'] as const)(
    'keeps the editable draft and permits retry when %s resolution fails',
    async (kind) => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    const selectedName = kind === 'entity' ? 'Include Companion' : 'Enable Library book from Library';
    fireEvent.click(screen.getByRole('checkbox', { name: selectedName }));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const resolution = kind === 'entity'
      ? vi.spyOn(EntityStorageService, 'getEntityData').mockRejectedValueOnce(new Error('IndexedDB unavailable'))
      : vi.spyOn(DictionaryStorageService, 'getDictionaryData').mockRejectedValueOnce(new Error('IndexedDB unavailable'));

    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(toastTexts(vi.mocked(toast.error))).toContain(
      "Couldn't prepare those library additions. Try again.View Details →",
    ));
    expect(consoleError).toHaveBeenCalledWith(
      'Could not finalize enter-world library additions',
      expect.objectContaining({ message: 'IndexedDB unavailable' }),
    );
    expect(screen.getByRole('dialog', { name: 'Enter Entry World' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: selectedName })).toBeChecked();
    expect(onStartGame).not.toHaveBeenCalled();

    resolution.mockRestore();
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
  });
});

describe('the persona at world entry', () => {
  const storePersona = (id: string, name: string, over: Record<string, unknown> = {}) => EntityStorageService.storeEntity({
    id, name,
    data: { id, name, playerDescription: '', aiDescription: '', aiSummary: '', persona: true, ...over },
  });
  const libraryRef = (entityId: string) => ({ source: 'library', entityId });
  // The shared setup does not clear the entity library, so each persona stored here is removed after.
  afterEach(async () => {
    for (const id of ['self', 'other']) await EntityStorageService.deleteEntity(id).catch(() => {});
  });

  it('lands a None pick as an explicit None and remembers it over the default', async () => {
    await storePersona('self', 'Self');
    setDefaultPersona('self');
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(screen.getByRole('radio', { name: 'None' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].persona).toEqual(NO_PERSONA);
    expect(readWorldPersona('entry-world')).toEqual({ source: 'none' });
  });

  it('keeps the persona out of the added characters, so its openings never reach the pool', async () => {
    await storePersona('self', 'Self', { openings: [{ id: 'hello', text: 'Hello.', kind: 'action' }] });
    saveWorldAdditionDefaults('entry-world', { entityIds: new Set(['self', 'companion']), dictionaryItems: [] });
    setDefaultPersona('self');
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    expect(screen.queryByRole('checkbox', { name: 'Include Self' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].characters).toEqual([expect.objectContaining({ name: 'Companion' })]);
    expect(onStartGame.mock.calls[0][0].persona.ref).toEqual(libraryRef('self'));
  });

  it('lists the Custom Persona entity in None’s place and starts the game with the entered name and description', async () => {
    const record = world();
    record.data.entities = [{
      id: 'you', name: 'Wanderer', playerDescription: 'A newcomer.', aiDescription: '', aiSummary: '', customPersona: true,
      traits: [{ id: 'curious', name: 'Curious', modifiers: [] }],
    }];
    await WorldStorageService.storeWorld(record);
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    const nav = () => within(screen.getByRole('navigation', { name: 'World setup categories' }));
    expect(screen.queryByRole('radio', { name: 'None' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Wanderer' })).toBeChecked();
    expect(screen.getByText('A newcomer.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Ash' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Description' }), { target: { value: 'Quiet.' } });
    // The marked entity's page wears the entered name and the You mark.
    expect(nav().getByRole('button', { name: /^Ash/ })).toHaveTextContent('You');
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    const ref: PersonaRef = { source: 'none', name: 'Ash', description: 'Quiet.' };
    expect(onStartGame.mock.calls[0][0].persona).toEqual({ ref });
    expect(readWorldPersona('entry-world')).toEqual(ref);
  });

  it('hides the category with no persona, starts on None, and leaves the world with no remembered pick', async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    expect(screen.queryByRole('button', { name: 'Persona' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].persona).toEqual(NO_PERSONA);
    expect(readWorldPersona('entry-world')).toBeUndefined();
  });

  it('falls through a default that names a deleted or unmarked entity', async () => {
    await storePersona('self', 'Self');
    for (const missing of ['gone', 'companion']) {
      setDefaultPersona(missing);
      renderEnterWorld();
      await enter();
      expect(screen.getByRole('radio', { name: 'None' })).toBeChecked();
      cleanup();
    }
  });

  it('gives Quick Start the remembered pick over the default, and does not remember for it', async () => {
    await storePersona('self', 'Self');
    await storePersona('other', 'Other');
    setDefaultPersona('self');
    rememberWorldPersona('entry-world', libraryRef('other') as PersonaRef);
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    fireEvent.click(await screen.findByText('Entry World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].persona).toEqual({
      ref: libraryRef('other'), libraryEntity: expect.objectContaining({ name: 'Other' }),
    });
    cleanup();
    localStorage.removeItem('FORMAMORPH_worldPersona');
    onStartGame.mockClear();
    renderEnterWorld({ onStartGame });
    fireEvent.click(await screen.findByText('Entry World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].persona.ref).toEqual(libraryRef('self'));
    expect(readWorldPersona('entry-world')).toBeUndefined();
  });
});

describe('a world with nothing else to choose at world entry', () => {
  // One starting location, no traits, no dictionaries, and a player whose library holds nothing to add.
  const bareWorld = (entities: StoredWorldRecord['data']['entities']): StoredWorldRecord => {
    const record = world();
    return {
      ...record,
      data: {
        ...record.data, entities, traits: [], traitGroups: [], dictionaries: [],
        locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }],
      },
    };
  };
  const emptyLibrary = async () => {
    // Earlier cases in this file leave records behind, and the store outlives each case.
    for (const { id } of await EntityStorageService.getEntityMetadata()) await EntityStorageService.deleteEntity(id);
    for (const { id } of await DictionaryStorageService.getDictionaryMetadata()) await DictionaryStorageService.deleteDictionary(id);
  };
  const selectEnterWorld = async () => {
    fireEvent.click(await screen.findByText('Entry World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Enter World' }));
  };

  it('opens the dialog for a Custom Persona and starts the game with the entered name', async () => {
    await emptyLibrary();
    await WorldStorageService.storeWorld(bareWorld([{
      id: 'you', name: 'Wanderer', playerDescription: '', aiDescription: '', aiSummary: '', customPersona: true,
    }]));
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await selectEnterWorld();
    await screen.findByRole('dialog', { name: 'Enter Entry World' });
    expect(onStartGame).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Ash' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].persona).toEqual({ ref: { source: 'none', name: 'Ash' } });
  });

  it('skips the dialog with no Custom Persona', async () => {
    await emptyLibrary();
    await WorldStorageService.storeWorld(bareWorld([{
      id: 'npc', name: 'Innkeeper', playerDescription: '', aiDescription: '', aiSummary: '',
    }]));
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await selectEnterWorld();
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(screen.queryByRole('dialog', { name: 'Enter Entry World' })).not.toBeInTheDocument();
    expect(onStartGame.mock.calls[0][0].persona).toEqual(NO_PERSONA);
  });
});

describe('a world persona at world entry', () => {
  const keeperRef: PersonaRef = { source: 'world', entityId: 'keeper' };
  // One marked world entity that starts at the second location and keeps a row at the first, and no library persona.
  const keeperWorld = () => {
    const record = world();
    record.data.entities = [{
      id: 'keeper', name: 'Harbor Keeper', playerDescription: '', aiDescription: '', aiSummary: '',
      persona: true, kind: 'unique',
      routines: oneRoutine([{
        id: 'start-1', place: 'hill', weight: 1,
        schedule: [{ id: 'row-1', time: 'allDay', action: { kind: 'stay', place: 'inn' } }],
      }]),
    }];
    return record;
  };
  beforeEach(async () => {
    await WorldStorageService.storeWorld(keeperWorld());
  });

  it('preselects its starting location on a pick, starts there, and remembers the pick', async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    expect(screen.getByRole('heading', { name: 'From This World' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Harbor Keeper' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].locationId).toBe('hill');
    expect(onStartGame.mock.calls[0][0].persona).toEqual({ ref: keeperRef });
    expect(readWorldPersona('entry-world')).toEqual(keeperRef);
  });

  it('never preselects or offers its start when that location is off at the start (Q12)', async () => {
    // The Hill, the keeper's only start, is on only while the Veil is up, and it starts down.
    const record = keeperWorld();
    record.data.stats = [{ id: 'veil', name: 'Veil', type: 'number', description: '', min: 0, max: 10, value: 0, regen: 0, descriptors: [] }];
    record.data.locations = (record.data.locations as GameLocation[]).map((l) => (l.id === 'hill'
      ? { ...l, enabledWhen: [{ all: [{ kind: 'stat' as const, id: 'veil', operator: '>=' as const, value: 1, unit: 'raw' as const }] }] } : l));
    await WorldStorageService.storeWorld(record);
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(screen.getByRole('radio', { name: 'Harbor Keeper' }));
    expect(screen.queryByRole('radio', { name: 'Hill' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].locationId).not.toBe('hill');
  });

  it('offers a starting location that is on only at the time the world starts', async () => {
    const record = world();
    record.data.worldOverview = { ...record.data.worldOverview as object, defaultTime: 'night' };
    const onlyAt = (daypart: 'night' | 'morning') => [{ all: [{ kind: 'time' as const, dayparts: [daypart] }] }];
    record.data.locations = [
      { id: 'harbor', name: 'Harbor', isStarting: true },
      { id: 'hill', name: 'Hill', isStarting: true, enabledWhen: onlyAt('night') },
      { id: 'market', name: 'Market', isStarting: true, enabledWhen: onlyAt('morning') },
    ];
    await WorldStorageService.storeWorld(record);
    renderEnterWorld();
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Starting Location' }));
    expect(screen.getByRole('radio', { name: 'Hill' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Market' })).not.toBeInTheDocument();
  });

  it('opens the step on a remembered world persona with its location selected', async () => {
    rememberWorldPersona('entry-world', keeperRef);
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    expect(screen.getByRole('radio', { name: 'Harbor Keeper' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].locationId).toBe('hill');
  });

  it('starts Quick Start at the remembered world persona\'s location', async () => {
    rememberWorldPersona('entry-world', keeperRef);
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    fireEvent.click(await screen.findByText('Entry World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledWith({
      traits: ['default'], avatar: null, locationId: 'hill', persona: { ref: keeperRef }, ownedTraits: {},
    }));
  });
});

describe("the world's Starting Persona at world entry", () => {
  const keeperRef: PersonaRef = { source: 'world', entityId: 'keeper' };
  // A library persona set as the global default, and optionally one marked world entity.
  const setUp = async (rules: Pick<WorldOverview, 'startPersona'>, withKeeper: boolean) => {
    const record = world();
    Object.assign(record.data.worldOverview as WorldOverview, rules);
    if (withKeeper) {
      record.data.entities = [{
        id: 'keeper', name: 'Harbor Keeper', playerDescription: '', aiDescription: '', aiSummary: '',
        persona: true, locations: ['inn', 'hill'],
      }];
    }
    await WorldStorageService.storeWorld(record);
    await EntityStorageService.storeEntity({
      id: 'self', name: 'Self',
      data: { id: 'self', name: 'Self', playerDescription: '', aiDescription: '', aiSummary: '', persona: true },
    });
    setDefaultPersona('self');
  };
  afterEach(async () => { await EntityStorageService.deleteEntity('self').catch(() => {}); });

  it("lists the world's personas beside the library and None, on the global default", async () => {
    await setUp({}, true);
    renderEnterWorld();
    await enter();
    expect(screen.getByRole('radio', { name: 'Self' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Harbor Keeper' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'None' })).toBeInTheDocument();
  });

  it('starts the step on None and still offers the global default', async () => {
    await setUp({ startPersona: { source: 'none' } }, false);
    renderEnterWorld();
    await enter();
    expect(screen.getByRole('radio', { name: 'None' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Self' })).toBeInTheDocument();
  });

  it('starts Quick Start on a world persona over the global default under Any', async () => {
    await setUp({ startPersona: { source: 'world', entityId: 'keeper' } }, true);
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    fireEvent.click(await screen.findByText('Entry World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].persona).toEqual({ ref: keeperRef });
  });

  it('starts Quick Start on None when told to, over the global default', async () => {
    await setUp({ startPersona: { source: 'none' } }, false);
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    fireEvent.click(await screen.findByText('Entry World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].persona).toEqual(NO_PERSONA);
  });
});

describe("an entity's owned traits at world entry", () => {
  beforeEach(async () => {
    const record = world();
    record.data.entities = [{
      id: 'wolf', name: 'Grey Wolf', playerDescription: 'A wolf at the gate.', aiDescription: '', aiSummary: '',
      traits: [
        { id: 'tamed', name: 'Tamed', isDefault: true, modifiers: [] },
        { id: 'wild', name: 'Wild', modifiers: [] },
      ],
    }];
    await WorldStorageService.storeWorld(record);
  });

  it("starts the game with the player's picks on the entity's page", async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(within(screen.getByRole('navigation', { name: 'World setup categories' })).getByRole('button', { name: /Grey Wolf/ }));
    expect(screen.getByText('A wolf at the gate.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Tamed' })).toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tamed' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Wild' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].traits).toEqual(['default']);
    expect(onStartGame.mock.calls[0][0].ownedTraits).toEqual({ wolf: ['wild'] });
  });

  it("starts Quick Start with the entity's defaults", async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    fireEvent.click(await screen.findByText('Entry World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].ownedTraits).toEqual({ wolf: ['tamed'] });
  });

  it('names a pick whose stat gate a removed pick held up (Q26e)', async () => {
    const record = world();
    record.data.stats = [{ id: 'str', name: 'Strength', type: 'number', description: '', min: 0, max: 20, value: 4, regen: 0, descriptors: [] }];
    record.data.traits = [
      { id: 'bodybuilder', name: 'Bodybuilder', groupId: 'group', statChanges: [{ statId: 'str', type: 'starting', value: 3 }] },
      { id: 'carry', name: 'Carry Capacity', groupId: 'group', modifiers: [], requires: [{ all: [{ kind: 'stat', id: 'str', operator: '>=', value: 7, unit: 'raw' }] }] },
    ];
    await WorldStorageService.storeWorld(record);
    renderEnterWorld({ onStartGame: vi.fn() });
    await enter();
    fireEvent.click(screen.getByRole('button', { name: /Other traits/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bodybuilder' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Carry Capacity' }));
    expect(screen.getByRole('checkbox', { name: 'Carry Capacity' })).toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bodybuilder' }));
    expect(screen.getByRole('checkbox', { name: 'Carry Capacity' })).not.toBeChecked();
    expect(within(screen.getByRole('main')).getByText(/^Turned off/)).toHaveTextContent('Turned off Carry Capacity, because of Bodybuilder.');
  });

  it('brings back a "playing as" pick when the player switches persona away and back', async () => {
    const record = world();
    record.data.entities = [
      {
        id: 'ash', name: 'Ash', playerDescription: '', aiDescription: '', aiSummary: '', persona: true,
        traits: [{ id: 'guard', name: 'Royal Guard', modifiers: [], requires: [{ all: [{ kind: 'playingAs', id: 'ash' }] }] }],
      },
      { id: 'bob', name: 'Bob', playerDescription: '', aiDescription: '', aiSummary: '', persona: true },
    ];
    await WorldStorageService.storeWorld(record);
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    const nav = () => within(screen.getByRole('navigation', { name: 'World setup categories' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Ash' }));
    fireEvent.click(nav().getByRole('button', { name: /^Ash/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Royal Guard' }));
    fireEvent.click(nav().getByRole('button', { name: 'Persona' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Bob' }));
    expect(within(screen.getByRole('main')).getByText(/^Turned off/)).toHaveTextContent('Turned off Royal Guard, because of Bob.');
    // A pick in between keeps the waiting trait waiting.
    fireEvent.click(nav().getByRole('button', { name: /^Other traits/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Extra trait' }));
    fireEvent.click(nav().getByRole('button', { name: 'Persona' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Ash' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].ownedTraits).toEqual({ ash: ['guard'] });
  });
});

describe('a Preset Option at world entry', () => {
  beforeEach(async () => {
    const record = world();
    const options: WorldOption[] = [
      { id: 'lit', name: 'Lanterns Lit', type: 'boolean', shownToPlayer: true, midGame: false, default: true },
      { id: 'heat', name: 'Heat', type: 'number', shownToPlayer: true, midGame: false, min: 0, max: 10, default: 3 },
      {
        id: 'start', name: 'Start', type: 'preset', mode: 'overlay',
        values: [
          { id: 'dark', name: 'Dark Start', description: 'The lanterns are out and the air is hot', rows: [
            { kind: 'option', optionId: 'lit', value: false }, { kind: 'option', optionId: 'heat', value: 9 },
          ] },
          { id: 'mild', name: 'Mild Start', description: 'Cool air', rows: [{ kind: 'option', optionId: 'heat', value: 1 }] },
        ],
      },
    ];
    Object.assign(record.data, { options });
    // The torch needs the lanterns lit.
    record.data.traits = [
      ...record.data.traits,
      { id: 'torch', name: 'Torch', modifiers: [], requires: [{ all: [{ kind: 'option', id: 'lit' }] }] },
    ];
    await WorldStorageService.storeWorld(record);
  });

  it('applies a value in one click, selects its radio, and clears it when a listed Option changes', async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    const nav = () => within(screen.getByRole('navigation', { name: 'World setup categories' }));
    fireEvent.click(nav().getByRole('button', { name: /^General/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Torch' }));
    expect(screen.getByRole('checkbox', { name: 'Torch' })).toBeChecked();

    fireEvent.click(nav().getByRole('button', { name: /^World Options/ }));
    const dark = screen.getByRole('radio', { name: 'Dark Start' });
    expect(dark).not.toBeChecked();
    expect(screen.getByText('The lanterns are out and the air is hot')).toBeInTheDocument();
    fireEvent.click(dark);
    expect(screen.getByRole('radio', { name: 'Dark Start' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Lanterns Lit' })).not.toBeChecked();
    expect(screen.getByRole('slider', { name: 'Heat' })).toHaveAttribute('aria-valuenow', '9');
    fireEvent.click(nav().getByRole('button', { name: /^General/ }));
    expect(screen.getByRole('checkbox', { name: 'Torch' })).not.toBeChecked();
    expect(screen.getByRole('status')).toHaveTextContent('Applied Dark Start. Turned off Torch.');

    fireEvent.click(nav().getByRole('button', { name: /^World Options/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Lanterns Lit' }));
    expect(screen.getByRole('radio', { name: 'Dark Start' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Mild Start' })).not.toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].options).toEqual({ lit: true, heat: 9 });
  });
});

describe('a default trait gated on a World Option', () => {
  beforeEach(async () => {
    const record = world();
    const options: WorldOption[] = [
      { id: 'lit', name: 'Lanterns Lit', type: 'boolean', shownToPlayer: true, midGame: false, default: true },
    ];
    Object.assign(record.data, { options });
    record.data.traits = [
      ...record.data.traits,
      { id: 'torch', name: 'Torch', isDefault: true, modifiers: [], requires: [{ all: [{ kind: 'option', id: 'lit' }] }] },
    ];
    await WorldStorageService.storeWorld(record);
  });

  it('starts on in setup when the Option default opens its gate', async () => {
    renderEnterWorld({ onStartGame: vi.fn() });
    await enter();
    fireEvent.click(within(screen.getByRole('navigation', { name: 'World setup categories' })).getByRole('button', { name: /^General/ }));
    expect(screen.getByRole('checkbox', { name: 'Torch' })).toBeChecked();
  });

  it('starts on with Quick Start when the Option default opens its gate', async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    fireEvent.click(await screen.findByText('Entry World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].traits).toEqual(['default', 'torch']);
  });
});

describe('a Preset with trait rows at world entry', () => {
  beforeEach(async () => {
    const record = world();
    const options: WorldOption[] = [{
      id: 'start', name: 'Start', type: 'preset', mode: 'overlay',
      values: [{ id: 'raider', name: 'Raider', description: 'An orc who serves no one', rows: [
        { kind: 'trait', traitId: 'orc', on: true }, { kind: 'trait', traitId: 'evil', on: true },
        { kind: 'trait', traitId: 'default', on: false }, { kind: 'trait', traitId: 'gone', on: true },
        { kind: 'trait', traitId: 'feral', ownerId: 'wolf', on: true },
      ] }],
    }];
    // The wolf is Persona-Only and not played, so it is out of the cast.
    const wolf = {
      id: 'wolf', name: 'Wolf', playerDescription: '', aiDescription: '', aiSummary: '', persona: true, personaOnly: true,
      traits: [{ id: 'feral', name: 'Feral', modifiers: [] }],
    };
    Object.assign(record.data, { options, entities: [wolf] });
    // Elf blocks Evil, so by hand the player must swap Elf for Orc first.
    record.data.traitGroups = [...(record.data.traitGroups ?? []), { id: 'race', name: 'Race', minPicks: 1, maxPicks: 1 }];
    record.data.traits = [
      ...record.data.traits,
      { id: 'elf', name: 'Elf', groupId: 'race', isDefault: true, modifiers: [] },
      { id: 'orc', name: 'Orc', groupId: 'race', modifiers: [] },
      { id: 'evil', name: 'Evil', groupId: 'group', modifiers: [], requires: [{ all: [{ kind: 'trait', id: 'elf', not: true }] }] },
    ];
    await WorldStorageService.storeWorld(record);
  });

  it('changes picks in other categories and names them in the notice on the World Options page', async () => {
    renderEnterWorld({ onStartGame: vi.fn() });
    await enter();
    const nav = () => within(screen.getByRole('navigation', { name: 'World setup categories' }));
    fireEvent.click(nav().getByRole('button', { name: /^Race/ }));
    expect(screen.getByRole('radio', { name: 'Elf' })).toBeChecked();

    fireEvent.click(nav().getByRole('button', { name: /^World Options/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Raider' }));
    expect(screen.getByRole('radio', { name: 'Raider' })).toBeChecked();
    const notice = screen.getByRole('status');
    expect(notice).toHaveTextContent(/^Applied Raider\. Turned on Orc and Evil\. Turned off (Default trait and Elf|Elf and Default trait)\. Couldn’t apply Wolf: Feral\.Dismiss$/);

    fireEvent.click(nav().getByRole('button', { name: /^Race/ }));
    expect(screen.getByRole('radio', { name: 'Orc' })).toBeChecked();
    fireEvent.click(nav().getByRole('button', { name: /^Other traits/ }));
    expect(screen.getByRole('checkbox', { name: 'Evil' })).toBeChecked();
  });
});

describe('a Preset over placeholder names and a linked Blueprint trait at world entry', () => {
  // One value each, so every roll reads the same.
  const kin = { id: 'ph-kin', name: 'Kin', values: phValues(['Fox']) };
  const place = { id: 'ph-place', name: 'Place', values: phValues(['Den']) };
  const tokenOf = (id: string) => encodePlaceholderToken({ id, mode: 'world', placementId: `pl-${id}` });
  beforeEach(async () => {
    const record = world();
    const options: WorldOption[] = [{
      id: 'start', name: 'Start', type: 'preset', mode: 'overlay', values: [
        { id: 'hunt', name: 'Hunt', description: '', rows: [
          { kind: 'trait', traitId: 'smite', ownerId: 'hound', on: true },
          { kind: 'trait', traitId: 'howl', ownerId: 'hound', on: true },
        ] },
        { id: 'stalk', name: 'Stalk', description: '', rows: [
          { kind: 'persona', entityId: 'stalker' }, { kind: 'location', locationId: 'den' },
        ] },
      ],
    }];
    const person = { playerDescription: '', aiDescription: '', aiSummary: '' };
    // The hound owns Howl and links Smite from Blueprints; the stalker is a world persona.
    const hound = {
      id: 'hound', name: tokenOf('ph-kin'), ...person,
      traits: [{ id: 'howl', name: `${tokenOf('ph-kin')} Howl`, modifiers: [] }],
      traitLinks: [{ id: 'l-smite', originalId: 'smite', kind: 'trait' as const, originalName: 'Smite', groupId: null }],
    };
    const stalker = { id: 'stalker', name: `${tokenOf('ph-kin')} Stalker`, ...person, persona: true };
    Object.assign(record.data, { options, entities: [hound, stalker], placeholders: [kin, place] });
    record.data.traitGroups = [...(record.data.traitGroups ?? []), { id: 'bp', name: 'Blueprints', system: 'blueprints' }];
    record.data.traits = [...record.data.traits, { id: 'smite', name: 'Smite', groupId: 'bp', modifiers: [] }];
    record.data.locations = [...record.data.locations, { id: 'den', name: tokenOf('ph-place'), isStarting: true }];
    await WorldStorageService.storeWorld(record);
  });

  const pick = async (value: string) => {
    renderEnterWorld({ onStartGame: vi.fn() });
    await enter();
    fireEvent.click(within(screen.getByRole('navigation', { name: 'World setup categories' })).getByRole('button', { name: /^World Options/ }));
    fireEvent.click(screen.getByRole('radio', { name: value }));
    return screen.getByRole('status');
  };

  it('turns on the linked trait and names owner and traits resolved (Q42)', async () => {
    expect(await pick('Hunt')).toHaveTextContent(/^Applied Hunt\. Turned on Fox: Smite and Fox: Fox Howl\.Dismiss$/);
  });

  it('names the persona and Starting Location resolved (Q42)', async () => {
    expect(await pick('Stalk')).toHaveTextContent(/^Applied Stalk\. Persona set to Fox Stalker\. Starting Location set to Den\.Dismiss$/);
  });
});

describe("Option stat rows on an entity's stat at world entry (Q15, Q27, Q28)", () => {
  const fury = { id: 'ph-fury', name: 'Fury', values: phValues(['Wary']) };
  const furyToken = encodePlaceholderToken({ id: 'ph-fury', mode: 'world', placementId: 'pl-fury' });
  beforeEach(async () => {
    const record = world();
    // Easy raises the Dragon's Health into its high band; Hard raises it too, but Health's Enabled gate fails under Hard.
    const raise = { statId: 'health', ownerId: 'dragon', type: 'starting' as const, value: 20 };
    const options: WorldOption[] = [{
      id: 'diff', name: 'Difficulty', type: 'choice', shownToPlayer: true, midGame: false, default: 'normal', values: [
        { id: 'normal', name: 'Normal' },
        { id: 'easy', name: 'Easy', modifiers: optionRows([raise]) },
        { id: 'hard', name: 'Hard', modifiers: optionRows([raise]) },
      ],
    }];
    const health = {
      id: 'health', name: 'Health', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0,
      enabledWhen: [{ all: [{ kind: 'option' as const, id: 'diff', valueId: 'hard', not: true }] }],
      descriptors: [
        { id: 'low', threshold: 60, description: 'Low' },
        { id: 'high', threshold: 100, description: 'High', placeholderPins: [{ placeholderId: 'ph-fury', value: 'Fierce' }] },
      ],
    };
    const dragon = { id: 'dragon', name: 'Dragon', playerDescription: '', aiDescription: '', aiSummary: '', stats: [health] };
    Object.assign(record.data, { options, entities: [dragon], placeholders: [fury] });
    record.data.locations = [{ id: 'harbor', name: `${furyToken} Harbor`, isStarting: true }, { id: 'hill', name: 'Hill', isStarting: true }];
    await WorldStorageService.storeWorld(record);
  });

  const harborAfter = async (value: string) => {
    renderEnterWorld({ onStartGame: vi.fn() });
    await enter();
    const nav = within(screen.getByRole('navigation', { name: 'World setup categories' }));
    fireEvent.click(nav.getByRole('button', { name: /^World Options/ }));
    fireEvent.click(screen.getByRole('radio', { name: value }));
    fireEvent.click(nav.getByRole('button', { name: 'Starting Location' }));
    return screen.getByRole('radio', { name: /Harbor$/ });
  };

  it("reads the Dragon's band from Health as the picked value's starting row leaves it", async () => {
    expect(await harborAfter('Easy')).toHaveAccessibleName('Fierce Harbor');
  });

  it('leaves the band unpinned below it, and when the Option switches the stat off', async () => {
    expect(await harborAfter('Normal')).toHaveAccessibleName('Wary Harbor');
    cleanup();
    expect(await harborAfter('Hard')).toHaveAccessibleName('Wary Harbor');
  });
});

describe('a Preset with persona and location rows at world entry', () => {
  beforeEach(async () => {
    const record = world();
    const options: WorldOption[] = [{
      id: 'start', name: 'Start', type: 'preset', mode: 'snapshot',
      values: [{ id: 'watch', name: 'Night Watch', description: 'Keep the harbor', rows: [
        { kind: 'persona', entityId: 'keeper' }, { kind: 'location', locationId: 'harbor' },
      ] }, { id: 'lamp', name: 'Lamplighter', description: '', rows: [
        { kind: 'persona', entityId: 'keeper' }, { kind: 'trait', traitId: 'lantern', ownerId: 'keeper', on: true },
      ] }, { id: 'lost', name: 'Lost Watch', description: '', rows: [
        { kind: 'persona', entityId: 'deleted' }, { kind: 'location', locationId: 'harbor' },
      ] }],
    }];
    // The keeper starts on the hill, so the location row must win over the persona's own start.
    const keeper = {
      id: 'keeper', name: 'Harbor Keeper', playerDescription: '', aiDescription: '', aiSummary: '', persona: true, locations: ['hill'],
      traits: [{ id: 'lantern', name: 'Lantern', modifiers: [] }],
    };
    Object.assign(record.data, { options, entities: [keeper] });
    await WorldStorageService.storeWorld(record);
  });

  it('picks the persona and Starting Location, names both, and starts the game with them', async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    const nav = within(screen.getByRole('navigation', { name: 'World setup categories' }));
    fireEvent.click(nav.getByRole('button', { name: /^World Options/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Night Watch' }));
    expect(screen.getByRole('radio', { name: 'Night Watch' })).toBeChecked();
    expect(screen.getByRole('status')).toHaveTextContent(
      /^Applied Night Watch\. Persona set to Harbor Keeper\. Starting Location set to Harbor\.Dismiss$/,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].locationId).toBe('harbor');
    expect(onStartGame.mock.calls[0][0].persona).toEqual({ ref: { source: 'world', entityId: 'keeper' } });
  });

  it('names the new persona’s own traits without an owner, since that persona is now played', async () => {
    renderEnterWorld({ onStartGame: vi.fn() });
    await enter();
    fireEvent.click(within(screen.getByRole('navigation', { name: 'World setup categories' })).getByRole('button', { name: /^World Options/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Lamplighter' }));
    expect(screen.getByRole('status')).toHaveTextContent(/^Applied Lamplighter\. Turned on Lantern\. Persona set to Harbor Keeper\./);
  });

  it('leaves a row whose persona was deleted out of the notice', async () => {
    renderEnterWorld({ onStartGame: vi.fn() });
    await enter();
    fireEvent.click(within(screen.getByRole('navigation', { name: 'World setup categories' })).getByRole('button', { name: /^World Options/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Lost Watch' }));
    expect(screen.getByRole('status')).toHaveTextContent(/^Applied Lost Watch\. Starting Location set to Harbor\.Dismiss$/);
  });
});

describe('a UI Language change', () => {
  beforeEach(async () => {
    const record = world();
    // The oath needs the extra trait, which no pick holds at entry.
    record.data.traits = [
      ...record.data.traits,
      { id: 'oath', name: 'Oath', groupId: 'group', modifiers: [], requires: [{ all: [{ kind: 'trait', id: 'extra' }] }] },
    ];
    await WorldStorageService.storeWorld(record);
  });

  it('shows a locked trait’s Requirements in the new UI Language with no data change', async () => {
    renderEnterWorld({ onStartGame: vi.fn() });
    await enter();
    fireEvent.click(within(screen.getByRole('navigation', { name: 'World setup categories' })).getByRole('button', { name: /^Other traits/ }));
    expect(screen.getByText('Requires: Extra trait is active.')).toBeInTheDocument();

    await act(() => i18n.changeLanguage(TEST_LANGUAGE));

    expect(screen.getByText(`${accentText('Requires:')} Extra trait ${accentText('is active')}.`)).toBeInTheDocument();
    expect(screen.queryByText('Requires: Extra trait is active.')).toBeNull();
  });
});

describe('a starting item that gates world entry', () => {
  const needsKey = [{ all: [{ kind: 'item' as const, id: 'key', status: 'owned' as const }] }];
  beforeEach(async () => {
    const record = world();
    Object.assign(record.data, {
      items: [{ id: 'key', name: 'Brass Key', modifiers: [], equipRequires: [] }],
      placements: [{ id: 'p-key', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'key' } }],
      traits: [{ id: 'bearer', name: 'Key bearer', isDefault: true, modifiers: [], requires: needsKey }],
      traitGroups: [],
      locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }, { id: 'vault', name: 'Vault', isStarting: true, enabledWhen: needsKey }],
    });
    await WorldStorageService.storeWorld(record);
  });

  it('preselects the default trait and offers the gated start', async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Starting Location' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Vault' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0]).toMatchObject({ traits: ['bearer'], locationId: 'vault' });
  });

  it('starts Quick Start with the gated default trait', async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    fireEvent.click(await screen.findByText('Entry World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].traits).toEqual(['bearer']);
  });
});

describe('a picked start that closes', () => {
  beforeEach(async () => {
    const record = world();
    record.data.locations = [
      { id: 'harbor', name: 'Harbor', isStarting: true },
      // A third start keeps the Starting Location category listed while the Vault is closed.
      { id: 'hill', name: 'Hill', isStarting: true },
      { id: 'vault', name: 'Vault', isStarting: true, enabledWhen: [{ all: [{ kind: 'trait' as const, id: 'extra', not: true }] }] },
    ];
    await WorldStorageService.storeWorld(record);
  });

  const open = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const toggleExtra = () => {
    fireEvent.click(within(screen.getByRole('navigation', { name: 'World setup categories' })).getByRole('button', { name: /^Other traits/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Extra trait' }));
    open(/^Starting Location/);
  };
  const pickVaultThenCloseIt = async () => {
    await enter();
    open(/^Starting Location/);
    fireEvent.click(screen.getByRole('radio', { name: 'Vault' }));
    toggleExtra();
  };

  it('shows Random, then the pick again once it opens, and starts at random while closed', async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await pickVaultThenCloseIt();
    expect(screen.getByRole('radio', { name: 'Random' })).toBeChecked();
    expect(screen.queryByRole('radio', { name: 'Vault' })).not.toBeInTheDocument();
    toggleExtra();
    expect(screen.getByRole('radio', { name: 'Vault' })).toBeChecked();
    toggleExtra();
    open('Start Game');
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].locationId).toBeNull();
  });

  it('drops the closed pick when the player picks Random', async () => {
    renderEnterWorld();
    await pickVaultThenCloseIt();
    fireEvent.click(screen.getByRole('radio', { name: 'Random' }));
    toggleExtra();
    expect(screen.getByRole('radio', { name: 'Random' })).toBeChecked();
  });
});

describe('a picked start that closes with two starts', () => {
  beforeEach(async () => {
    const record = world();
    record.data.locations = [
      { id: 'harbor', name: 'Harbor', isStarting: true },
      { id: 'vault', name: 'Vault', isStarting: true, enabledWhen: [{ all: [{ kind: 'trait' as const, id: 'extra', not: true }] }] },
    ];
    await WorldStorageService.storeWorld(record);
  });

  const nav = () => within(screen.getByRole('navigation', { name: 'World setup categories' }));
  const category = () => nav().queryByRole('button', { name: /^Starting Location/ });
  const closeVaultAfterPicking = async (pick: string) => {
    await enter();
    fireEvent.click(category()!);
    fireEvent.click(screen.getByRole('radio', { name: pick }));
    fireEvent.click(nav().getByRole('button', { name: /^Other traits/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Extra trait' }));
  };

  it.each(['Random', 'Harbor'])('keeps the category listed through a click on %s', async (next) => {
    renderEnterWorld();
    await closeVaultAfterPicking('Vault');
    fireEvent.click(category()!);
    expect(screen.getByRole('radio', { name: 'Random' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: next }));
    expect(screen.getByRole('radio', { name: next })).toBeChecked();
    expect(category()).toBeInTheDocument();
  });

  it('drops the category when the closed start was not the picked one', async () => {
    renderEnterWorld();
    await closeVaultAfterPicking('Harbor');
    expect(category()).not.toBeInTheDocument();
  });
});

describe('a persona click that opens its own start', () => {
  it('preselects a start that is open only to that persona (Q9)', async () => {
    const record = world();
    record.data.entities = [{
      id: 'scout', name: 'Scout', playerDescription: '', aiDescription: '', aiSummary: '', persona: true, kind: 'unique',
      routines: oneRoutine([{ id: 'start-1', place: 'loft', weight: 1, schedule: [] }]),
    }];
    record.data.locations = [
      { id: 'harbor', name: 'Harbor', isStarting: true },
      { id: 'hill', name: 'Hill', isStarting: true },
      { id: 'loft', name: 'Loft', enabledWhen: [{ all: [{ kind: 'playingAs' as const, id: 'scout' }] }] },
    ];
    await WorldStorageService.storeWorld(record);
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    await enter();
    // Random clicked with nothing picked is no pick, so the persona still preselects its start.
    fireEvent.click(screen.getByRole('button', { name: 'Starting Location' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Random' }));
    fireEvent.click(screen.getByRole('button', { name: 'Persona' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Scout' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].locationId).toBe('loft');
  });
});

describe('a library persona that brings its own start', () => {
  const libraryRef: PersonaRef = { source: 'library', entityId: 'brute' };
  /** Strength starts at 5 and the persona adds 5. The Custom Persona starts in the Cellar. */
  const storeCellar = async (operator: '>=' | '<') => {
    const record = world();
    record.data.stats = [{ id: 'strength', name: 'Strength', type: 'number', description: '', min: 0, max: 100, value: 5, regen: 0, descriptors: [] }];
    record.data.entities = [{
      id: 'self', name: 'Self', playerDescription: '', aiDescription: '', aiSummary: '', customPersona: true, kind: 'unique',
      routines: oneRoutine([{ id: 'start-1', place: 'cellar', weight: 1, schedule: [] }]),
    }];
    record.data.locations = [
      { id: 'harbor', name: 'Harbor', isStarting: true },
      { id: 'hill', name: 'Hill', isStarting: true },
      { id: 'cellar', name: 'Cellar', enabledWhen: [{ all: [{ kind: 'stat' as const, id: 'strength', operator, value: 8, unit: 'raw' as const }] }] },
    ];
    await WorldStorageService.storeWorld(record);
    await EntityStorageService.storeEntity({
      id: 'brute', name: 'Brute',
      data: {
        id: 'brute', name: 'Brute', playerDescription: '', aiDescription: '', aiSummary: '', persona: true,
        traits: [{ id: 'brawn', name: 'Brawn', isDefault: true, modifiers: [{ id: 'brawn-strength', kind: 'stat', statId: 'strength', facet: 'value', amount: 5 }] }],
      },
    });
  };
  afterEach(async () => { await EntityStorageService.deleteEntity('brute').catch(() => {}); });

  const category = (name: RegExp) => fireEvent.click(
    within(screen.getByRole('navigation', { name: 'World setup categories' })).getByRole('button', { name }),
  );
  const locationRadio = (name: string) => {
    category(/^Starting Location/);
    return screen.getByRole('radio', { name });
  };
  const persona = (name: string) => {
    category(/^Persona/);
    fireEvent.click(screen.getByRole('radio', { name }));
  };
  /** The persona's data is in once its trait category lists. */
  const loaded = () => screen.findByRole('button', { name: /^Brute/ });
  const quickStarted = async () => {
    const onStartGame = vi.fn();
    renderEnterWorld({ onStartGame });
    fireEvent.click(await screen.findByText('Entry World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    return onStartGame.mock.calls[0][0];
  };

  it('selects it on a remembered persona, and Quick Start begins there', async () => {
    await storeCellar('>=');
    rememberWorldPersona('entry-world', libraryRef);
    renderEnterWorld();
    await enter();
    await loaded();
    expect(locationRadio('Cellar')).toBeChecked();
    cleanup();
    expect((await quickStarted()).locationId).toBe('cellar');
  });

  it('selects it on a persona click, and on a second pick of the same persona', async () => {
    await storeCellar('>=');
    renderEnterWorld();
    await enter();
    persona('Brute');
    await loaded();
    expect(locationRadio('Cellar')).toBeChecked();
    persona('Self');
    category(/^Starting Location/);
    expect(screen.getByRole('radio', { name: 'Random' })).toBeChecked();
    persona('Brute');
    expect(locationRadio('Cellar')).toBeChecked();
  });

  it('keeps Random picked by hand while the persona loads', async () => {
    await storeCellar('>=');
    renderEnterWorld();
    await enter();
    const record = await EntityStorageService.getEntityData('brute');
    let release = () => {};
    vi.spyOn(EntityStorageService, 'getEntityData').mockImplementationOnce(
      () => new Promise((resolve) => { release = () => resolve(record); }),
    );
    persona('Brute');
    fireEvent.click(locationRadio('Random'));
    await act(async () => release());
    await loaded();
    expect(locationRadio('Random')).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Cellar' })).not.toBeChecked();
  });

  it('does not use a start the persona closes, also once its trait is off again', async () => {
    await storeCellar('<');
    rememberWorldPersona('entry-world', libraryRef);
    renderEnterWorld();
    await enter();
    await loaded();
    expect(locationRadio('Random')).toBeChecked();
    category(/^Brute/);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Brawn' }));
    // The Cellar opens now, and no trait change preselects it.
    category(/^Starting Location/);
    expect(screen.getByRole('radio', { name: 'Cellar' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'Random' })).toBeChecked();
    cleanup();
    expect((await quickStarted()).locationId).toBeNull();
  });
});

describe('a starting item that gates a placeholder pin', () => {
  it("reads the Dragon's band from a stat that needs the starting item", async () => {
    const fury = { id: 'ph-fury', name: 'Fury', values: phValues(['Wary']) };
    const furyToken = encodePlaceholderToken({ id: 'ph-fury', mode: 'world', placementId: 'pl-fury' });
    const record = world();
    const health = {
      id: 'health', name: 'Health', type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0,
      enabledWhen: [{ all: [{ kind: 'item' as const, id: 'key', status: 'owned' as const, owner: { kind: 'you' as const } }] }],
      descriptors: [{ id: 'high', threshold: 100, description: 'High', placeholderPins: [{ placeholderId: 'ph-fury', value: 'Fierce' }] }],
    };
    Object.assign(record.data, {
      items: [{ id: 'key', name: 'Brass Key', modifiers: [], equipRequires: [] }],
      placements: [{ id: 'p-key', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'key' } }],
      placeholders: [fury],
      entities: [{ id: 'dragon', name: 'Dragon', playerDescription: '', aiDescription: '', aiSummary: '', stats: [health] }],
      locations: [{ id: 'harbor', name: `${furyToken} Harbor`, isStarting: true }, { id: 'hill', name: 'Hill', isStarting: true }],
    });
    await WorldStorageService.storeWorld(record);
    renderEnterWorld();
    await enter();
    fireEvent.click(screen.getByRole('button', { name: 'Starting Location' }));
    expect(screen.getByRole('radio', { name: /Harbor$/ })).toHaveAccessibleName('Fierce Harbor');
  });
});
