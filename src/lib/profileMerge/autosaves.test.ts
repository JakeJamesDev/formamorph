// @vitest-environment jsdom
// Must load before the services: their singletons open IndexedDB.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { deleteSaveRecord, getAllSaveRecords, getOrder, putSaveRecord } from '@/components/modals/dbUtils';
import { groupSaves } from '@/lib/saveOrdering';
import { appDataSaves, autosaveOf, saveOf } from '@/test/appDataSaves';
import type { SaveRecord } from '@/types';
import { applyMerge, planIsEmpty, planMerge, snapshotsOf } from './engine';
import { mergeCategories } from './categories';
import { MERGE_KEYS } from './keys';

/** Merge an AppData profile's `saves` while Autosaves Kept is `kept`. Returns the plan and the result for saves. */
async function merge(saves: SaveRecord[], kept: number) {
  const categories = mergeCategories(appDataSaves(saves), kept).filter((category) => category.key === MERGE_KEYS.saves);
  const { source, target } = await snapshotsOf(categories);
  const plans = planMerge(categories, source, target);
  const [result] = await applyMerge(plans, categories);
  const ids = (items: { id: string }[]) => items.map((item) => item.id).sort();
  const [plan] = plans;
  return { add: ids(plan.add), replace: ids(plan.replace), keep: ids(plan.keep), overLimit: plan.overLimit, empty: planIsEmpty(plans), result };
}

/** Every stored save as `id`, with `*` on an autosave. */
const stored = async () => (await getAllSaveRecords()).map((save) => `${save.id}${save.isAutosave ? '*' : ''}`).sort();

beforeEach(async () => {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
});

describe('merging autosaves', () => {
  it('brings over the newest of both sides as autosaves, counts the rest, and deletes none', async () => {
    await putSaveRecord(autosaveOf('here-new', 9));
    await putSaveRecord(autosaveOf('here-old', 1));
    const plan = await merge([autosaveOf('there-new', 6), autosaveOf('there-mid', 5), autosaveOf('there-old', 4), saveOf('by-hand', 1)], 2);

    expect(await stored()).toEqual(['by-hand', 'here-new*', 'here-old*', 'there-new*']);
    expect(plan).toMatchObject({ add: ['by-hand', 'there-new'], replace: [], keep: [], overLimit: 2 });
    expect(plan.result).toMatchObject({ added: 2, replaced: 0, kept: 0, skipped: [] });
  });

  it('counts each world on its own', async () => {
    await putSaveRecord(autosaveOf('fen-here', 9, 'fen'));
    expect(await merge([autosaveOf('fen-there', 5, 'fen'), autosaveOf('moor-there', 1, 'moor')], 1)).toMatchObject({ add: ['moor-there'], overLimit: 1 });
  });

  it('counts saves with no world id by their world name', async () => {
    const nameless = (id: string, day: number, world: string) => saveOf(id, day, { isAutosave: true, worldId: undefined }, world);
    await putSaveRecord(nameless('fen-here', 9, 'fen'));
    expect(await merge([nameless('fen-there', 5, 'fen'), nameless('moor-there', 1, 'moor')], 1)).toMatchObject({ add: ['moor-there'], overLimit: 1 });
  });

  it('leaves the AppData autosave behind on a tie', async () => {
    await putSaveRecord(autosaveOf('here', 5));
    expect(await merge([autosaveOf('there', 5)], 1)).toMatchObject({ add: [], overLimit: 1 });
  });

  it('counts a save on both sides once, and never leaves it behind', async () => {
    await putSaveRecord(autosaveOf('here-new', 9));
    await putSaveRecord(autosaveOf('both-old', 2));
    const plan = await merge([autosaveOf('both-old', 3), autosaveOf('there', 5)], 2);
    expect(plan).toMatchObject({ add: ['there'], replace: ['both-old'], keep: [] });
    expect(plan.overLimit).toBeUndefined();
  });

  it('ranks an autosave it replaces by the AppData time', async () => {
    await putSaveRecord(autosaveOf('here', 9));
    await putSaveRecord(autosaveOf('both', 2));
    expect(await merge([autosaveOf('both', 8), autosaveOf('there', 5)], 2)).toMatchObject({ add: [], replace: ['both'], overLimit: 1 });
    expect(await stored()).toEqual(['both*', 'here*']);
  });

  it('ranks an autosave it keeps by the folder time', async () => {
    await putSaveRecord(autosaveOf('here', 9));
    await putSaveRecord(autosaveOf('both', 8));
    expect(await merge([autosaveOf('both', 2), autosaveOf('there', 5)], 2)).toMatchObject({ add: [], keep: ['both'], overLimit: 1 });
  });

  it('does not count a save made by hand here, even when an AppData autosave replaces it', async () => {
    await putSaveRecord(saveOf('both', 2));
    const plan = await merge([autosaveOf('both', 8), autosaveOf('there', 5)], 1);
    expect(plan).toMatchObject({ add: ['there'], replace: ['both'] });
    expect(plan.overLimit).toBeUndefined();
  });

  it("keeps the folder's autosave flag on a save the AppData copy replaces", async () => {
    await putSaveRecord(autosaveOf('auto-here', 1));
    await putSaveRecord(saveOf('by-hand-here', 1));
    expect(await merge([saveOf('auto-here', 5), autosaveOf('by-hand-here', 5)], 1)).toMatchObject({ replace: ['auto-here', 'by-hand-here'] });
    expect(await stored()).toEqual(['auto-here*', 'by-hand-here']);
  });

  it('has nothing to merge when only autosaves over the limit are left', async () => {
    await putSaveRecord(autosaveOf('here', 9));
    expect(await merge([autosaveOf('there', 5)], 1)).toMatchObject({ empty: true, overLimit: 1 });
  });

  it("puts a merged autosave after the world's existing saves", async () => {
    await putSaveRecord(saveOf('mine', 1));
    await merge([autosaveOf('there', 9)], 1);
    const [folder] = groupSaves((await getAllSaveRecords()).map((save) => ({
      id: save.id, name: save.name, worldId: save.worldId, worldName: save.currentState?.worldName ?? null, timestamp: 0,
    })), []);
    expect(await getOrder(folder.key)).toEqual(['mine', 'there']);
  });
});
