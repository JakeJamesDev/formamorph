// Real in-memory storage for saves; must load before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { copySaveRecord, getSaveRecord } from '@/components/modals/dbUtils';
import { SAVE_FORMAT } from '@/lib/saveFormat';
import type { SaveRecord } from '@/types';
import legacySave from '@/lib/__fixtures__/legacy-save-1.2.1.json';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import { SaveActionsHost } from '@/test/saveActionsHost';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));
const update = vi.hoisted(() => ({ requestClientUpdate: vi.fn() }));
vi.mock('@/components/modals/UpdateRequiredDialog', () => update);

const Expose = ({ expose }: { expose: (g: TestGameplay) => void }) => {
  expose(useTestGameplay());
  return null;
};

const mount = () => {
  let live: TestGameplay | null = null;
  render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <GameplayProvider><SaveActionsHost>
          <Expose expose={(g) => { live = g; }} />
        </SaveActionsHost></GameplayProvider>
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  return () => {
    if (!live) throw new Error('contexts not available (did the render throw?)');
    return live;
  };
};

beforeEach(() => update.requestClientUpdate.mockClear());

describe('loading a stored save by its format', () => {
  it('loads nothing from a newer-format save and offers the update', async () => {
    const live = mount();
    await act(async () => { live().setOpeningAction('I walk the pier.'); });
    await act(async () => { await live().saveGame('slot', { overwriteId: 'newer' }); });
    const stored = await getSaveRecord('newer') as SaveRecord;
    await copySaveRecord({ ...stored, format: SAVE_FORMAT + 1 } as SaveRecord);

    await act(async () => { live().setOpeningAction('Stale.'); });
    let loaded: boolean | undefined;
    await act(async () => { loaded = await live().loadGame('newer', { locations: [] }); });

    expect(loaded).toBe(false);
    expect(live().openingAction).toBe('Stale.');
    expect(update.requestClientUpdate).toHaveBeenCalledWith({ feature: 'This save', minVersion: '' });
  });

  it('still loads a released numeric-version save', async () => {
    const live = mount();
    await copySaveRecord({ ...legacySave, id: 'legacy' } as unknown as SaveRecord);
    await act(async () => { expect(await live().loadGame('legacy', { locations: [] })).toBe(true); });
    expect(update.requestClientUpdate).not.toHaveBeenCalled();
  });

  it('loads a save stamped with a format this app reads', async () => {
    const live = mount();
    await act(async () => { live().setOpeningAction('I walk the pier.'); });
    await act(async () => { await live().saveGame('slot', { overwriteId: 'readable' }); });
    const stored = await getSaveRecord('readable') as SaveRecord;
    await copySaveRecord({ ...stored, format: SAVE_FORMAT } as SaveRecord);

    await act(async () => { live().setOpeningAction('Stale.'); });
    await act(async () => { expect(await live().loadGame('readable', { locations: [] })).toBe(true); });
    expect(live().openingAction).toBe('I walk the pier.');
    expect(update.requestClientUpdate).not.toHaveBeenCalled();
  });
});
