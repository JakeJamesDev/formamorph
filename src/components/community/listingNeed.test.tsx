// Must load before the service singleton, whose constructor opens IndexedDB.
import 'fake-indexeddb/auto';
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react';
import { toast } from 'react-toastify';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { RemoteWorldCard } from './RemoteWorldCard';
import { RemoteWorldDetailsModal } from './RemoteWorldDetailsModal';
import { DownloadLinkedContent } from './DownloadLinkedContent';
import { SupporterListingButton, SupporterNeedsVersion } from './SupporterListingButton';
import { NeedsVersion } from '@/components/NeedsVersion';
import WorldStorageService from '@/services/WorldStorageService';
import type { SupporterContentSnapshot } from '@/lib/supporterContent';
import { READABLE_FORMATS } from '@/lib/contentFormat';
import { offeredState, requiredSourceNeed } from '@/lib/listingFormat';
import { addonTabs, type AddonRow, type DependencyRow } from '@/lib/worldDependencies';
import type { WorldDownloadPlan } from '@/lib/useWorldDownloadPlan';
import type { DownloadState } from '@/lib/downloadState';
import type { WorldRecord } from '@/components/WorldDetails';

const requestClientUpdate = vi.fn();
vi.mock('@/components/modals/UpdateRequiredDialog', () => ({ requestClientUpdate: (r: unknown) => requestClientUpdate(r) }));
vi.mock('@/lib/supporterContent', async (importOriginal) => {
  // An account entitled to the listing, so the button offers its content.
  const snapshot = { status: 'ready', qualifies: true, tier: null, entitled: [{ id: 'w1' }], installed: [] };
  return {
    ...(await importOriginal<object>()),
    supporterContent: {
      subscribe: () => () => {},
      getSnapshot: () => snapshot as unknown as SupporterContentSnapshot,
      install: async () => { throw new (await import('@/lib/contentFormat')).NewerContentError('mascot', 99); },
    },
  };
});
vi.mock('react-toastify', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() } }));
vi.mock('@/lib/useCachedThumbnail', () => ({
  CachedThumbnail: () => <div />,
  useCachedThumbnail: () => ({ src: '' }),
}));
vi.mock('@/components/game/MarkdownRenderer', () => ({
  MarkdownRenderer: ({ text }: { text: string }) => <div>{text}</div>,
}));
vi.mock('@/components/prompt/PromptField', () => ({ default: () => <textarea /> }));

/** A format this app reads, and one no release is known for. */
const READ = READABLE_FORMATS.world;
const NEWER = READABLE_FORMATS.world + 1;

const listing = (over: Record<string, unknown> = {}): WorldRecord => ({
  id: 'w1',
  name: 'Sedge Landing',
  description: 'A drowned coastal town.',
  kind: 'world',
  format: READ,
  author: { id: 'author-1', username: 'wren_hallow' },
  tags: [],
  downloads: 0,
  moderation_state: 'approved',
  ...over,
}) as unknown as WorldRecord;

const source = (format: number, over: Record<string, unknown> = {}): DependencyRow => ({
  id: 'd1', status: 'ok', listing: { _id: 'd1', name: 'Shared Lore', kind: 'dictionary', format, ...over },
});

beforeEach(() => {
  requestClientUpdate.mockReset();
  vi.spyOn(WorldStorageService, 'readListingDetails')
    .mockResolvedValue({ status: 'ok', details: { anonymousLikes: false, changelog: [] } });
  vi.spyOn(WorldStorageService, 'fetchComments')
    .mockResolvedValue({ success: true, data: [], total: 0 } as never);
  vi.spyOn(WorldStorageService, 'fetchDependencies').mockResolvedValue([]);
  vi.spyOn(WorldStorageService, 'fetchAddons').mockResolvedValue([]);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const card = (world: WorldRecord, downloadState: DownloadState = 'none', props: Record<string, unknown> = {}) => render(
  <RemoteWorldCard
    world={world}
    downloadState={downloadState}
    downloadProgress={undefined}
    isAuthenticated={false}
    currentUser={null}
    onView={() => {}}
    onContextualDownload={() => {}}
    {...props}
  />,
);

describe('a card for a listing this app cannot read', () => {
  it('keeps Download in place, disabled, and says what it needs', () => {
    const onDownload = vi.fn();
    card(listing({ format: NEWER }), 'none', { onContextualDownload: onDownload });

    const download = screen.getByRole('button', { name: 'Download this world' });
    expect(download).toBeDisabled();
    fireEvent.click(download);
    expect(onDownload).not.toHaveBeenCalled();
    expect(screen.getByText('Update Required')).toBeInTheDocument();
  });

  it('names the release the server sends with the listing', () => {
    card(listing({ format: NEWER, min_version: '3.10.0' }));
    expect(screen.getByText('Requires 3.10.0')).toBeInTheDocument();
  });

  it('offers Update without opening the listing', () => {
    const onView = vi.fn();
    card(listing({ format: NEWER }), 'none', { onView });

    fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(requestClientUpdate).toHaveBeenCalledWith({ feature: 'This world', minVersion: '' });
    expect(onView).not.toHaveBeenCalled();
  });

  it('shows no update on a copy the player holds', () => {
    const { container } = card(listing({ format: NEWER }), 'update');

    expect(screen.queryByRole('button', { name: 'Update available' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Re-download this world' })).toBeDisabled();
    expect(container.querySelector('.ring-info')).toBeNull();
  });

  it('leaves a readable listing alone', () => {
    card(listing(), 'update');

    expect(screen.getByRole('button', { name: 'Update available' })).toBeEnabled();
    expect(screen.queryByText(/^Needs/)).not.toBeInTheDocument();
  });

  it('never refuses an Avatar, which has no format', () => {
    card(listing({ kind: 'model', format: null }));

    expect(screen.getByRole('button', { name: 'Download this avatar' })).toBeEnabled();
  });

  it('says nothing on the website, which only saves files', () => {
    card(listing({ format: NEWER }), 'none', { onContextualDownload: undefined, onDeviceDownload: () => {} });

    expect(screen.getByRole('button', { name: 'Download world' })).toBeEnabled();
    expect(screen.queryByText(/^Needs/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Update' })).not.toBeInTheDocument();
  });
});

describe('the state filters and sort read', () => {
  const need = { kind: 'world' as const, format: NEWER };

  it('counts no update for a listing this app cannot read, and keeps the copy held', () => {
    expect(offeredState('update', need)).toBe('refresh');
    expect(offeredState('none', need)).toBe('none');
    expect(offeredState('update', undefined)).toBe('update');
  });
});

describe('a required source this app cannot read', () => {
  it('is what the whole world needs, by name', () => {
    expect(requiredSourceNeed(listing(), [source(READABLE_FORMATS.dictionary + 1)]))
      .toEqual({ kind: 'dictionary', format: READABLE_FORMATS.dictionary + 1, subject: 'Shared Lore' });
    expect(requiredSourceNeed(listing(), [source(READABLE_FORMATS.dictionary)])).toBeUndefined();
  });

  it('reads as a required source when it has no name', () => {
    const need = requiredSourceNeed(listing(), [source(READABLE_FORMATS.dictionary + 1, { name: '' })]);
    expect(need).toEqual({ kind: 'dictionary', format: READABLE_FORMATS.dictionary + 1, unnamedSource: true });
    render(<NeedsVersion kind={need!.kind} format={need!.format} unnamedSource={need!.unnamedSource} inline />);
    expect(screen.getByText(/^A required source: /)).toBeInTheDocument();
  });

  it('refuses nothing when a Supporter-only world leaves it out', () => {
    const rows = [source(READABLE_FORMATS.dictionary + 1, { supporter_only: true })];

    expect(requiredSourceNeed(listing({ supporter_only: true }), rows)).toBeUndefined();
    expect(requiredSourceNeed(listing(), rows)).toBeDefined();
  });
});

const details = (world: WorldRecord, downloadState: DownloadState = 'none', props: Record<string, unknown> = {}) => render(
  <RemoteWorldDetailsModal
    open
    onOpenChange={() => {}}
    world={world}
    collapsed={false}
    onToggleCollapsed={() => {}}
    isAuthenticated={false}
    openImageViewer={() => {}}
    downloadStateForWorld={() => downloadState}
    downloadProgress={{}}
    onContextualDownload={() => {}}
    currentUser={null}
    {...props}
  />,
);

describe('the details of a listing this app cannot read', () => {
  it('disables Download and drops Update Available', async () => {
    details(listing({ format: NEWER }), 'update');

    expect(await screen.findByRole('button', { name: 'Re-download World' })).toBeDisabled();
    expect(screen.queryByText('Update Available')).not.toBeInTheDocument();
    expect(screen.getByText('Update Required')).toBeInTheDocument();
  });

  it('takes the fresh listing read over an older catalog row', async () => {
    vi.spyOn(WorldStorageService, 'readListingDetails')
      .mockResolvedValue({ status: 'ok', details: { anonymousLikes: false, changelog: [], format: NEWER } });
    details(listing());

    expect(await screen.findByText('Update Required')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download World' })).toBeDisabled();
  });

  it('draws the state after the actions of a tall listing, outside the block that pins Download', async () => {
    details(listing({ kind: 'entity', format: READABLE_FORMATS.entity + 1 }));

    const state = await screen.findByText('Update Required');
    const pinned = screen.getByRole('button', { name: 'Download Entity' }).closest('.mt-auto');
    expect(pinned).not.toBeNull();
    expect(pinned).not.toContainElement(state);
  });

  it('disables a readable world whose required source it cannot read, and names the source', async () => {
    vi.spyOn(WorldStorageService, 'fetchDependencies').mockResolvedValue([source(READABLE_FORMATS.dictionary + 1)]);
    details(listing());

    expect(await screen.findByText('Shared Lore: Update Required')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Download World/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    expect(requestClientUpdate).toHaveBeenCalledWith({ feature: 'This dictionary', minVersion: '' });
  });

  it('leaves a readable world downloadable', async () => {
    vi.spyOn(WorldStorageService, 'fetchDependencies').mockResolvedValue([source(READABLE_FORMATS.dictionary)]);
    details(listing());

    expect(await screen.findByRole('button', { name: /^Download World \+ 1 Item/ })).toBeEnabled();
    expect(screen.queryByText(/Update Required/)).not.toBeInTheDocument();
  });
});

const planFor = (dependencies: DependencyRow[], addons: AddonRow[]): WorldDownloadPlan => ({
  dependencies, tabs: addonTabs(addons), toggle: vi.fn(), plan: { addons: [] }, count: 0,
  hasLinkedContent: true, loading: false,
});

describe('linked content this app cannot read', () => {
  it('says so on a required row, in place of Included', () => {
    render(<DownloadLinkedContent review={planFor([source(READABLE_FORMATS.dictionary + 1)], [])} />);

    expect(screen.getByText('Dictionary · Update Required')).toBeInTheDocument();
    expect(screen.queryByText(/Included/)).not.toBeInTheDocument();
  });

  it('disables a newer add-on and says why, and leaves a readable one', () => {
    const addon = (id: string, name: string, format: number): AddonRow =>
      ({ _id: id, name, kind: 'entity', format, author: { username: 'ann' }, reviewState: 'approved' });
    render(<DownloadLinkedContent review={planFor([], [
      addon('a1', 'New Ferryman', READABLE_FORMATS.entity + 1),
      addon('a2', 'Old Ferryman', READABLE_FORMATS.entity),
    ])} />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Approved Add-ons (2)' }));

    const list = screen.getByRole('tabpanel');
    expect(within(list).getByRole('checkbox', { name: 'New Ferryman' })).toBeDisabled();
    expect(within(list).getByRole('checkbox', { name: 'Old Ferryman' })).toBeEnabled();
    expect(within(list).getByText('Entity · ann · Update Required')).toBeInTheDocument();
  });
});

describe('a Supporter-only listing this app cannot read', () => {
  const show = (signedIn: boolean, downloadState: DownloadState = 'update', format = NEWER) => {
    const world = listing({ format, supporter_only: true });
    const props = { world, kind: 'world', signedIn, downloadState };
    return render(<>
      <SupporterListingButton {...props} variant="details" onDownload={() => {}} onSignIn={() => {}} />
      <SupporterNeedsVersion {...props}>state</SupporterNeedsVersion>
    </>);
  };

  it('refuses the actions that bring content in', () => {
    show(true);

    expect(screen.getByRole('button', { name: 'Re-download' })).toBeDisabled();
    expect(screen.queryByText('Update Available')).not.toBeInTheDocument();
    expect(screen.getByText('state')).toBeInTheDocument();
  });

  it('keeps Sign In as it is', () => {
    show(false);

    expect(screen.getByRole('button', { name: 'Sign In' })).toBeEnabled();
    expect(screen.queryByText('state')).not.toBeInTheDocument();
  });

  it('raises the Update Required dialog, not a failure toast, when the downloaded content is newer', async () => {
    render(<SupporterListingButton world={listing({ supporter_only: true, min_version: '3.12.0' })} kind="mascot" signedIn variant="details" />);

    fireEvent.click(screen.getByRole('button', { name: 'Install' }));

    await waitFor(() => expect(requestClientUpdate).toHaveBeenCalledWith({ feature: 'This mascot card', minVersion: '3.12.0' }));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('keeps the update of a listing it reads', () => {
    show(true, 'update', READ);

    expect(screen.getByRole('button', { name: 'Update Available' })).toBeEnabled();
  });
});
