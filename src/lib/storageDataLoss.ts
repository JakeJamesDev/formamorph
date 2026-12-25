/**
 * IndexedDB opens where the browser reported it cleared the stored data. Chromium keeps one store per
 * origin, so one cleared database means every database was cleared. No imports: workers bundle this module.
 */

/** Chromium's non-standard field on the upgrade event (crbug.com/711586). */
interface DataLossFields {
  dataLoss?: string;
  dataLossMessage?: string;
}

let lost = false;
const listeners = new Set<() => void>();

/** Record a total data loss reported by `event`, an open request's `upgradeneeded` event for `name`. */
export function noteDataLoss(name: string, event: Event): void {
  const { dataLoss, dataLossMessage } = event as Event & DataLossFields;
  if (dataLoss !== 'total') return;
  console.error(`IndexedDB cleared ${name} at open:`, dataLossMessage ?? '');
  if (lost) return;
  lost = true;
  for (const listener of [...listeners]) listener();
}

/** Whether an open this session reported a total data loss. */
export const hasDataLoss = (): boolean => lost;

/** Calls `listener` when the first loss is recorded. Returns the unsubscribe. */
export function subscribeDataLoss(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Test seam: forget the recorded loss. */
export function resetDataLoss(): void {
  lost = false;
}
