import { screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { renderMainMenu } from '@/test/mainMenu';
import WorldStorageService from '@/services/WorldStorageService';
import { DEFAULT_WORLDS, tombstoneDefaultWorld } from '@/lib/defaultWorlds';
import { acceptAgeGate } from '@/lib/ageGate';
import { AUTHORING_TOUR_OFFER_ID, markTutorialSeen, resetTutorials } from '@/lib/tutorials';
import { readTourRecord, reloadTourProgress, writeTourRecord } from '@/lib/authoringTour/progress';
import { writeSourceCheck } from '@/lib/sourceCheckStore';
import type { StoredWorldRecord } from '@/services/WorldStorageService';
import { toast } from 'react-toastify';

/** The Authoring Tour's Play, from the World Editor back through the main menu's own Enter World flow. */

vi.mock('react-toastify', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn() },
  ToastContainer: () => null,
}));
vi.mock('./VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

/** A world with an Introduction and choices to make, so entry shows both the readme and the setup screen. */
const TOUR_WORLD: StoredWorldRecord = {
  id: 'tour-world', name: 'Brinewell',
  data: {
    version: __APP_VERSION__,
    worldOverview: {
      name: 'Brinewell', description: '', author: '', systemPrompt: 'A cold coast.', tags: [],
      introReadme: '# Welcome to Brinewell\nThe tide is coming in.',
    },
    stats: [], entities: [], statUpdates: [], dictionaries: [],
    traits: [
      { id: 'touched', name: 'Tide-Touched', isDefault: true, modifiers: [] },
      { id: 'dry', name: 'Landlubber', modifiers: [] },
    ],
    locations: [
      { id: 'tidewell', name: 'The Tidewell', isStarting: true },
      { id: 'lantern', name: 'The Salt Lantern', isStarting: true },
    ],
  },
};

beforeEach(async () => {
  localStorage.clear();
  resetTutorials();
  reloadTourProgress();
  DEFAULT_WORLDS.forEach(({ id }) => tombstoneDefaultWorld(id));
  acceptAgeGate();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [] }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  })));
  await WorldStorageService.storeWorld(TOUR_WORLD);
});

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Authoring Tour Play', () => {
  it('saves the world and enters it through the Introduction and the setup screen', async () => {
    // An author who took the tour and left it on its last step.
    markTutorialSeen(AUTHORING_TOUR_OFFER_ID);
    writeTourRecord(TOUR_WORLD.id, { step: 'play', items: {} });
    const storeWorld = vi.spyOn(WorldStorageService, 'storeWorld');
    const onStartGame = vi.fn();
    renderMainMenu({ onStartGame });
    fireEvent.click(await screen.findByText('Brinewell'));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit World' }));

    const step = await screen.findByRole('dialog', { name: 'Play Your World' });
    fireEvent.click(within(step).getByRole('button', { name: 'Play' }));

    const intro = await screen.findByRole('dialog', { name: 'Introduction' });
    expect(within(intro).getByRole('heading', { name: 'Welcome to Brinewell' })).toBeInTheDocument();
    expect(storeWorld).toHaveBeenCalledWith(expect.objectContaining({ id: TOUR_WORLD.id }));
    expect(readTourRecord(TOUR_WORLD.id)).toBeNull();
    expect(screen.queryByRole('heading', { name: 'World Editor' })).not.toBeInTheDocument();

    fireEvent.click(within(intro).getByRole('button', { name: 'Close' }));
    const setup = await screen.findByRole('dialog', { name: 'Enter Brinewell' });
    expect(within(setup).getByRole('checkbox', { name: 'Tide-Touched' })).toBeChecked();
    fireEvent.click(within(setup).getByRole('button', { name: 'Start Game' }));
    await waitFor(() => expect(onStartGame).toHaveBeenCalledOnce());
    expect(onStartGame.mock.calls[0][0].traits).toEqual(['touched']);
  });

  it('stops at the same source gate Enter World stops at', async () => {
    // The author linked a library entity outside the tour, and a check found its required source removed.
    await WorldStorageService.storeWorld({
      ...TOUR_WORLD,
      data: {
        ...TOUR_WORLD.data,
        entities: [{
          id: 'keeper', name: 'Lamp Keeper', playerDescription: '', aiDescription: '', aiSummary: '',
          link: { libraryId: 'lib-a', sourceId: 'src-a', sourceName: 'Lamp Keeper' },
        }],
      },
    } as unknown as StoredWorldRecord);
    writeSourceCheck(TOUR_WORLD.id, {
      checkedAt: '2026-09-23T10:00:00.000Z', results: { 'src-a': 'not_found' }, required: ['src-a'],
    });
    markTutorialSeen(AUTHORING_TOUR_OFFER_ID);
    writeTourRecord(TOUR_WORLD.id, { step: 'play', items: {} });
    const onStartGame = vi.fn();
    renderMainMenu({ onStartGame });
    fireEvent.click(await screen.findByText('Brinewell'));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit World' }));

    const step = await screen.findByRole('dialog', { name: 'Play Your World' });
    fireEvent.click(within(step).getByRole('button', { name: 'Play' }));

    // An unblocked Play shows the Introduction well inside 2 s of the editor closing.
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'World Editor' })).not.toBeInTheDocument());
    await expect(screen.findByRole('dialog', { name: 'Introduction' }, { timeout: 2_000 })).rejects.toThrow();
    expect(readTourRecord(TOUR_WORLD.id)).toBeNull();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('This world requires a source its author removed: Lamp Keeper.');
    expect(within(alert).getByRole('button', { name: 'Repair Sources' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enter World/ })).toBeDisabled();
    expect(screen.queryByRole('dialog', { name: 'Enter Brinewell' })).not.toBeInTheDocument();
    expect(onStartGame).not.toHaveBeenCalled();
  });

  it('says where the world is when the library cannot be read back', async () => {
    markTutorialSeen(AUTHORING_TOUR_OFFER_ID);
    writeTourRecord(TOUR_WORLD.id, { step: 'play', items: {} });
    const onStartGame = vi.fn();
    renderMainMenu({ onStartGame });
    fireEvent.click(await screen.findByText('Brinewell'));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit World' }));
    const step = await screen.findByRole('dialog', { name: 'Play Your World' });

    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(WorldStorageService, 'getWorldMetadata').mockRejectedValueOnce(new Error('storage closed'));
    fireEvent.click(within(step).getByRole('button', { name: 'Play' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Your world is saved. Open it from the library to play.'));
    expect(screen.queryByRole('dialog', { name: 'Introduction' })).not.toBeInTheDocument();
    expect(onStartGame).not.toHaveBeenCalled();
  });
});
