// The seeded owners record across a save and a load. Storage is real (in-memory): import before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { getSaveRecord, putSaveRecord } from '@/components/modals/dbUtils';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import { SaveActionsHost } from '@/test/saveActionsHost';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

type Gameplay = TestGameplay;

const Expose = ({ expose }: { expose: (g: Gameplay) => void }) => {
  expose(useTestGameplay());
  return null;
};

const mount = () => {
  let gameplay: Gameplay | null = null;
  render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <GameplayProvider><SaveActionsHost>
          <Expose expose={(g) => { gameplay = g; }} />
        </SaveActionsHost></GameplayProvider>
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  return () => {
    if (!gameplay) throw new Error('gameplay context not available');
    return gameplay as Gameplay;
  };
};

const save = async (live: () => Gameplay, id: string) => {
  await act(async () => { await live().saveGame('slot', { overwriteId: id }); });
};
const load = async (live: () => Gameplay, id: string) => {
  await act(async () => { await live().loadGame(id, { locations: [], entities: [] }); });
};

describe('seeded owners in the save', () => {
  it('keeps the seeded owners across a save and a load', async () => {
    const live = mount();
    await act(async () => { live().setSeededOwnerIds(['ash', 'pia']); });
    await save(live, 'save-seeded');
    await act(async () => { live().setSeededOwnerIds(['ash']); });
    await load(live, 'save-seeded');
    expect(live().seededOwnerIds).toEqual(['ash', 'pia']);
  });

  it('loads a save without the record as unrecorded', async () => {
    const live = mount();
    await act(async () => { live().setSeededOwnerIds(['ash']); });
    await save(live, 'save-old');
    const record = await getSaveRecord('save-old');
    if (!record) throw new Error('no save written');
    const { seededOwnerIds: _new, ...old } = record.currentState;
    await putSaveRecord({ ...record, currentState: old });
    await load(live, 'save-old');
    expect(live().seededOwnerIds).toBeNull();
    expect('seededOwnerIds' in live().saveCurrentGameState()).toBe(false);
  });
});
