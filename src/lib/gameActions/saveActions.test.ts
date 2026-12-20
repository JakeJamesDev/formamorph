import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAllSaveRecords, deleteSaveRecord } from '@/components/modals/dbUtils';
import { createGameViewStore } from '@/lib/gameViewState';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import type { ChatMessage } from '@/types';
import { createOutsideActions } from './outsideActions';
import { createPlayContext, type PlayInputs } from './playContext';
import { saveActionsOver, type SaveActionsPort } from './saveActions';

const turns = (count: number): ChatMessage[] =>
  Array.from({ length: count * 2 }, (_, i) => ({ role: i % 2 === 0 ? 'user' : 'assistant', content: `m${i}` }) as ChatMessage);

const setup = (autosave: { autosaveEnabled: boolean; autosaveSlots: number } = { autosaveEnabled: true, autosaveSlots: 3 }) => {
  const playStore = createPlaythroughStore({ ...emptyPlaythrough(), fullMessageHistory: turns(2) });
  const viewStore = createGameViewStore();
  const outsideActions = createOutsideActions();
  const { play, set } = createPlayContext();
  set({
    gameData: { worldOverview: { name: 'Sedge Landing' }, worldId: 'world-1', supporterCopy: null },
    placeholderSession: { rolls: {} },
  } as unknown as PlayInputs);
  const port = {
    settings: () => autosave,
    log: vi.fn(),
    saveFailed: vi.fn(),
    autosaveFailed: vi.fn(),
  } satisfies SaveActionsPort;
  const actions = saveActionsOver({ playStore, viewStore, play, run: { outsideActions }, port });
  return { playStore, viewStore, outsideActions, port, actions };
};

describe('save actions', () => {
  beforeEach(async () => {
    for (const record of await getAllSaveRecords()) await deleteSaveRecord(record.id);
  });

  it('waits for outside actions to go idle, then saves the world as it stands', async () => {
    const { actions, outsideActions, viewStore, port } = setup();
    const release = outsideActions.hold();
    const saved = actions.save('Slot A');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await getAllSaveRecords()).toEqual([]);
    release();
    expect(await saved).toBe(true);
    const [record] = await getAllSaveRecords();
    expect(record).toMatchObject({ name: 'Slot A', worldId: 'world-1', currentState: { worldName: 'Sedge Landing' } });
    expect(record.isAutosave).toBeFalsy();
    expect(viewStore.get('lastSaveName')).toBe('Slot A');
    expect(port.log).toHaveBeenCalledTimes(1);
  });

  it('writes nothing when a loaded save clears the waiting actions', async () => {
    const { actions, outsideActions } = setup();
    outsideActions.hold();
    const saved = actions.save('Slot A');
    outsideActions.clear();
    expect(await saved).toBe(false);
    expect(await getAllSaveRecords()).toEqual([]);
  });

  it('overwrites the record the menu names', async () => {
    const { actions } = setup();
    await actions.save('Slot A');
    const [first] = await getAllSaveRecords();
    await actions.save('Slot A again', { overwriteId: first.id });
    const records = await getAllSaveRecords();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ id: first.id, name: 'Slot A again' });
  });

  it('writes the autosave slot for the turn on show, without touching the Save box', async () => {
    const { actions, viewStore, port } = setup();
    expect(await actions.autosave()).toBe(true);
    const [record] = await getAllSaveRecords();
    expect(record).toMatchObject({ isAutosave: true, worldId: 'world-1', currentState: { worldName: 'Sedge Landing' } });
    expect(viewStore.get('lastSaveName')).toBe('');
    expect(port.log).not.toHaveBeenCalled();
  });

  it('writes no autosave while autosave is off', async () => {
    const { actions } = setup({ autosaveEnabled: false, autosaveSlots: 3 });
    expect(await actions.autosave()).toBe(false);
    expect(await getAllSaveRecords()).toEqual([]);
  });
});
