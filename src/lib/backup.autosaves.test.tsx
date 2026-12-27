// Must load before importing anything that opens IndexedDB.
import 'fake-indexeddb/auto';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteSaveRecord, getAllSaveRecords, putSaveRecord } from '@/components/modals/dbUtils';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { analyzeBackup, readBackupIndex, restoreBackup, type RestoreRequest } from '@/lib/backup';
import { resetSaveHarness, saveHarness, SaveActionsHost } from '@/test/saveActionsHost';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import type { ChatMessage, SaveRecord } from '@/types';

// The worker's own op, run in-process: jsdom has no Worker.
vi.mock('@/lib/jsonFileWorkerUtils', async () => {
  const { runJsonFileOp } = await import('@/lib/jsonFileOps');
  return {
    indexBackupInWorker: (file: Blob) => runJsonFileOp({ op: 'indexBackup', file }),
    restoreBackupInWorker: (request: RestoreRequest) => runJsonFileOp({ op: 'restoreBackup', request }),
  };
});
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));
vi.mock('react-toastify', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn(), dismiss: vi.fn() } }));

const messages = (turns: number): ChatMessage[] => Array.from({ length: turns }, (_, i) => [
  { role: 'user' as const, content: `Action ${i + 1}.` },
  { role: 'assistant' as const, content: `Narration ${i + 1}.` },
]).flat();

/** A save taken on `day` of December, after that many turns. The harness's open world has no id and the name ''. */
const save = (id: string, day: number, extra: Partial<SaveRecord> = {}): SaveRecord => ({
  id,
  name: id,
  currentState: { worldName: '', timestamp: new Date(Date.UTC(2026, 11, day)).toISOString() },
  messageHistory: messages(day),
  ...extra,
}) as unknown as SaveRecord;
const auto = (id: string, day: number) => save(id, day, { isAutosave: true });

const NO_OVERWRITE = { worlds: false, saves: false, entities: false, dictionaries: false, avatars: false, statTemplates: false, mascots: false };

/** Restore everything a backup of `saves` offers while Autosaves Kept is `kept`; returns the plan for its saves. */
async function restore(saves: SaveRecord[], kept: number) {
  const index = await readBackupIndex(new Blob([JSON.stringify({ formamorphBackup: 1, data: { saves } })]));
  const plans = await analyzeBackup(index, kept);
  await restoreBackup({ index, plans, overwrite: NO_OVERWRITE, modes: {}, webpSupported: false });
  return plans.find((p) => p.category === 'saves')!;
}

const storedIds = async () => (await getAllSaveRecords()).map((r) => r.id).sort();
const ids = (entries: { id: string }[]) => entries.map((e) => e.id);

/** Play a turn in the open world, later than any fixture, and let it autosave. Returns the new autosave's id. */
async function playTurn(kept: number): Promise<string> {
  saveHarness.settings = { autosaveEnabled: true, autosaveSlots: kept };
  const before = new Set(await storedIds());
  let live: TestGameplay | null = null;
  const Probe = () => { live = useTestGameplay(); return null; };
  const { unmount } = render(
    <GameDataProvider><PlaceholderSessionProvider><GameplayProvider>
      <SaveActionsHost><Probe /></SaveActionsHost>
    </GameplayProvider></PlaceholderSessionProvider></GameDataProvider>,
  );
  act(() => { live!.setFullMessageHistory(messages(30)); });
  await act(async () => { await live!.autosaveGame(); });
  unmount();
  return (await storedIds()).find((id) => !before.has(id))!;
}

beforeEach(async () => {
  resetSaveHarness();
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
});

const FIVE = [auto('a1', 1), auto('a2', 2), auto('a3', 3), auto('a4', 4), auto('a5', 5)];

describe('restoring autosaves', () => {
  it('writes only the newest that Autosaves Kept allows, and names the rest', async () => {
    const plan = await restore([...FIVE, save('mine', 1)], 1);
    expect(await storedIds()).toEqual(['a5', 'mine']);
    expect(ids(plan.overLimit).sort()).toEqual(['a1', 'a2', 'a3', 'a4']);
    expect(ids(plan.fresh).sort()).toEqual(['a5', 'mine']);
  });

  it('keeps a restored autosave an autosave', async () => {
    await restore(FIVE, 2);
    expect((await getAllSaveRecords()).map((r) => r.isAutosave)).toEqual([true, true]);
  });

  it('loses only the oldest of five on the next turn when five are kept', async () => {
    await restore(FIVE, 5);
    const played = await playTurn(5);
    expect(await storedIds()).toEqual(['a2', 'a3', 'a4', 'a5', played].sort());
  });

  it('loses one autosave on the next turn when some of the backup was over the limit', async () => {
    await restore([...FIVE, save('mine', 1)], 3);
    const restored = await storedIds();
    const played = await playTurn(3);
    expect(restored).toEqual(['a3', 'a4', 'a5', 'mine']);
    expect(await storedIds()).toEqual(['a4', 'a5', 'mine', played].sort());
  });

  it('counts autosaves already here, and deletes none of them', async () => {
    await putSaveRecord(auto('here-new', 9));
    await putSaveRecord(auto('here-old', 1));
    await restore([auto('b4', 4), auto('b6', 6)], 2);
    expect(await storedIds()).toEqual(['b6', 'here-new', 'here-old']);
  });

  it('offers an autosave that is stored here too, whatever the limit', async () => {
    await putSaveRecord(auto('here-new', 9));
    await putSaveRecord(auto('both', 1));
    const plan = await restore([auto('both', 1)], 1);
    expect(ids(plan.conflicts)).toEqual(['both']);
    expect(plan.overLimit).toEqual([]);
  });

  it('does not count a save made by hand', async () => {
    await putSaveRecord(save('mine', 9));
    await restore([auto('b1', 1)], 1);
    expect(await storedIds()).toEqual(['b1', 'mine']);
  });
});
