/** Reads from the AppData profile through the desktop bridge, shared by the merge categories. */
import { i18n } from '@/i18n/instance';
import type { AutosaveMark } from '@/lib/autosaveLimit';
import type { IdRecord } from '@/lib/backupIndex';
import { MergeHalt, reasonOf, type MergeItem } from './engine';
import type { ProfileMergeBridge, SourceSummary } from './bridge';
import { reviveBlobs } from './blobWire';
import type { MergeKey } from './keys';
import type { PLAYER_STORES } from '../../../electron/playerStores.cjs';

/** A key the desktop reader serves: a category's, or the Mascot images, which have no category. */
type ReadKey = MergeKey | typeof PLAYER_STORES.mascotImages.mergeKey;

export const textOr = (value: unknown, fallback: string) => (typeof value === 'string' && value ? value : fallback);

/** The AppData items of one store, labeled and stamped by `stampOf`. */
export const sourceItems = async (
  bridge: ProfileMergeBridge,
  key: MergeKey,
  stampOf: (summary: SourceSummary) => string | undefined,
  skip: (summary: SourceSummary) => boolean = () => false,
  markOf: (summary: SourceSummary) => AutosaveMark | undefined = () => undefined,
) =>
  ((await bridge.summaries([key]))[key] ?? []).filter((summary) => !skip(summary)).map((summary): MergeItem => ({
    id: summary.id,
    label: textOr(summary.name, summary.id),
    stamp: stampOf(summary),
    size: summary.size,
    autosave: markOf(summary),
  }));

/** One AppData record with its Blobs restored. A reader failure halts the run; a missing record skips the item. */
export async function readRecord(bridge: ProfileMergeBridge, key: ReadKey, id: string): Promise<IdRecord> {
  let record: unknown;
  try {
    record = await bridge.record(key, id);
  } catch (err) {
    throw new MergeHalt(i18n.t(($) => $.game.profileMergeCopy.stoppedAnswering, { reason: reasonOf(err) }));
  }
  if (!record || typeof record !== 'object' || (record as { id?: unknown }).id !== id) {
    throw new Error(i18n.t(($) => $.game.profileMergeCopy.noLongerHolds));
  }
  return reviveBlobs(record as IdRecord);
}
