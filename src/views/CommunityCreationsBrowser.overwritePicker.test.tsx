import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import CommunityCreationsBrowser from './CommunityCreationsBrowser';
import type { WorldRecord } from '@/components/WorldDetails';

vi.mock('react-toastify', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

vi.mock('@/services/AuthService', () => ({
  default: { token: 'test-token', getCurrentUser: () => ({ username: 'reader' }) },
}));

vi.mock('@/services/WorldStorageService', () => ({
  default: {},
}));

const world = { _id: 'w1', id: 'w1', kind: 'world', name: 'Sedge Landing', description: 'A blurb.', author: { id: 'author-1', username: 'alice' }, tags: [] };

/** Storage keeps `lastAccessed` as ISO text; local time keeps the shown clock the same in every zone. */
const opened = new Date(2026, 11, 4, 10, 5, 9).toISOString();

const copies = vi.hoisted(() => ({ list: [] as Record<string, unknown>[] }));

// The picker open on two local copies; the coordinator's own tests cover how it gets there.
vi.mock('@/lib/useDownloadCoordinator', () => ({
  useDownloadCoordinator: () => ({
    downloadProgress: {},
    contextualAction: { mode: 'overwrite', world }, setContextualAction: vi.fn(),
    overwriteSelectedId: null, setOverwriteSelectedId: vi.fn(),
    showOverwriteSelect: true, setShowOverwriteSelect: vi.fn(),
    localCopiesBySource: new Map(), copiesForWorld: () => copies.list,
    overwriteCopiesForWorld: () => copies.list,
    downloadStateForWorld: () => 'none',
    handleContextualDownload: vi.fn(),
    handleChooseOverwrite: vi.fn(), handleConfirmOverwrite: vi.fn(),
    handleDownloadWorld: vi.fn(),
    pendingDownload: null, retryDownload: vi.fn(), dismissPendingDownload: vi.fn(),
    worldUpdateReview: null, applyWorldUpdate: vi.fn(), cancelWorldUpdate: vi.fn(),
  }),
}));

vi.mock('@/lib/useLibraryDownload', () => ({
  useLibraryDownload: () => ({
    downloadProgress: {},
    copyBySource: new Map(),
    downloadStateFor: () => 'none',
    startDownload: vi.fn(),
    dirtyConfirm: null,
    confirmDirtyDownload: vi.fn(),
    cancelDirtyDownload: vi.fn(),
  }),
}));

vi.mock('@/lib/useCatalogSync', () => ({
  useCatalogSync: () => ({
    remoteWorlds: [world],
    setRemoteWorlds: () => {},
    isLoadingRemoteWorlds: false,
    isSyncingCatalog: false,
    catalogSettled: true,
    loadCatalog: vi.fn(),
  }),
}));

const reader = { id: 'u1', username: 'reader', accountType: 'normal' } as unknown as WorldRecord;

const renderBrowser = () =>
  render(
    <CommunityCreationsBrowser
      open
      onOpenChange={() => {}}
      worlds={[]}
      setWorlds={() => {}}
      entities={[]}
      dictionaries={[]}
      models={[]}
      refreshEntities={() => {}}
      refreshDictionaries={() => {}}
      refreshModels={() => {}}
      isAuthenticated
      currentUser={reader}
      openImageViewer={() => {}}
    />,
  );

beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ success: true }) } as unknown as Response)));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the picker for the copy to overwrite', () => {
  it('shows when each copy was last opened, from the stored text', () => {
    copies.list = [
      { id: 'c1', name: 'Sedge Landing', lastAccessed: opened },
      { id: 'c2', name: 'Sedge Landing (2)' },
    ];

    renderBrowser();

    expect(screen.getByText('Choose a copy to overwrite')).toBeInTheDocument();
    expect(screen.getByText('Last edited: 12/4/2026, 10:05:09 AM')).toBeInTheDocument();
    expect(screen.getByText('Last edited: Unknown')).toBeInTheDocument();
  });

  it('still opens when a copy holds a date that cannot be read', () => {
    copies.list = [{ id: 'c1', name: 'Sedge Landing', lastAccessed: 'not a date' }];

    renderBrowser();

    expect(screen.getByText('Last edited: Invalid Date')).toBeInTheDocument();
  });
});
