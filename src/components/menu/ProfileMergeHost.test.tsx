// Must load before the services: their singletons open IndexedDB.
import 'fake-indexeddb/auto';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteSaveRecord, getAllSaveRecords, putSaveRecord } from '@/components/modals/dbUtils';
import type { ProfileMergeBridge } from '@/lib/profileMerge/bridge';
import { appDataSaves, autosaveOf, saveOf } from '@/test/appDataSaves';
import { currentCustomMascots } from '@/components/formaquestion/useHelpSettings';
import { DEFAULT_HELP_SETTINGS, helpSettingsCodec } from '@/lib/formaquestion/helpSettings';
import { defaultMascotRig } from '@/lib/formaquestion/mascot';
import type { MascotPreset } from '@/lib/formaquestion/mascotPresets';
import type { SaveRecord } from '@/types';
import { PLAYER_STORES } from '../../../electron/playerStores.cjs';
import { ProfileMergeHost } from './ProfileMergeHost';

/** Start the app beside an AppData profile that holds `saves`. */
function start(saves: SaveRecord[], autosavesKept: number, autosaveEnabled = true) {
  const mark = vi.fn<ProfileMergeBridge['mark']>(async () => true);
  // Only the merge bridge is read here; the rest of the desktop API stays absent.
  window.formamorphDesktop = { profileMerge: appDataSaves(saves, { mark }) } as unknown as typeof window.formamorphDesktop;
  const { unmount } = render(<ProfileMergeHost onMerged={() => {}} held={false} autosaveEnabled={autosaveEnabled} autosavesKept={autosavesKept} />);
  return { mark, unmount };
}

const storedIds = async () => (await getAllSaveRecords()).map((save) => save.id).sort();

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  localStorage.clear();
});
afterEach(() => { delete window.formamorphDesktop; });

const THREE = [autosaveOf('a1', 1), autosaveOf('a2', 2), autosaveOf('a3', 3)];

describe('ProfileMergeHost', () => {
  it('uses a higher Autosaves Kept on the start after Not Now', async () => {
    const first = start(THREE, 1);
    expect(await screen.findByText(/^2 autosaves won't be merged/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Not Now' }));
    first.unmount();
    expect(first.mark).not.toHaveBeenCalled();

    start(THREE, 2);
    expect(await screen.findByText(/^1 autosave won't be merged/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Merge' }));
    await screen.findByText('Merge Finished');
    expect(await storedIds()).toEqual(['a2', 'a3']);
  });

  it('applies the limit while Autosave is off', async () => {
    start(THREE, 2, false);
    expect(await screen.findByText(/^1 autosave won't be merged/)).toBeTruthy();
  });

  it('marks the merge done with no dialog when only autosaves over the limit are left', async () => {
    await putSaveRecord(autosaveOf('here', 9));
    const { mark } = start(THREE, 1);
    await waitFor(() => expect(mark).toHaveBeenCalledWith('done', expect.arrayContaining(['saves'])));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await storedIds()).toEqual(['here']);
  });

  /** A marker from before the Mascots category, which names the images-only one. */
  const EARLIER = ['settings', 'modelFolder', 'statTemplates', 'dictionaries', 'entities', 'worlds', 'saves', 'mascotImages', 'avatars', 'models'];

  /** Start a merged player beside an AppData profile with a save and, when given, a Mascot in its help settings. */
  function startMerged(mascots: MascotPreset[]) {
    const mark = vi.fn<ProfileMergeBridge['mark']>(async () => true);
    const settings = { [PLAYER_STORES.mascots.key]: helpSettingsCodec.serialize({ ...DEFAULT_HELP_SETTINGS, mascotPresets: { activeId: 'default', mascots } }) };
    const bridge = appDataSaves([saveOf('unmerged', 1)], { mark, offer: async () => ({ merged: EARLIER }), settings: async () => settings });
    window.formamorphDesktop = { profileMerge: bridge } as unknown as typeof window.formamorphDesktop;
    render(<ProfileMergeHost onMerged={() => {}} held={false} autosaveEnabled autosavesKept={1} />);
    return mark;
  }

  it('offers a player who already merged the Mascots row alone', async () => {
    const mark = startMerged([{ id: 'reed', name: 'Captain Reed', rig: defaultMascotRig() }]);
    expect(await screen.findByText('Mascots')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Merge' }));
    await screen.findByText('Merge Finished');
    expect(mark).toHaveBeenCalledWith('done', ['mascots']);
    expect(currentCustomMascots().map((mascot) => mascot.id)).toEqual(['reed']);
    expect(await storedIds()).toEqual([]);
  });

  it('shows that player no dialog and marks Mascots done when there is none to bring', async () => {
    const mark = startMerged([]);
    await waitFor(() => expect(mark).toHaveBeenCalledWith('done', ['mascots']));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
