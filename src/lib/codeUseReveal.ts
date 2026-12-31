/** A Find All Uses row on its way from the World Editor's selection to the box that shows its line. */

import type { CodeUse } from './codeUses';
import { revealStore } from './revealStore';

export type CodeUseReveal = Pick<CodeUse, 'entityId' | 'rowId' | 'trait' | 'world' | 'tool' | 'item' | 'effect' | 'skill' | 'timing' | 'scriptId' | 'line'>;

const store = revealStore<CodeUseReveal>();

export const requestCodeUseReveal = store.request;
/** Drops `reveal` once its box has shown the line. A newer request stays. */
export const settleCodeUseReveal = store.settle;
export const clearCodeUseReveal = store.clear;

/** The waiting reveal when it is for the `panel` of `rowId` on `entityId`, else null. */
export function useCodeUseReveal(
  // eslint-disable-next-line no-restricted-syntax -- a panel id
  rowId: string, entityId: string | null, panel: 'stat' | 'trait' | 'world' | 'tool' | 'item' | 'effect' | 'skill' = 'stat',
): CodeUseReveal | null {
  const reveal = store.useReveal();
  // eslint-disable-next-line i18next/no-literal-string -- panel ids
  const at = reveal?.trait ? 'trait' : reveal?.world ? 'world' : reveal?.tool ? 'tool' : reveal?.item ? 'item' : reveal?.effect ? 'effect' : reveal?.skill ? 'skill' : 'stat';
  return reveal && reveal.rowId === rowId && reveal.entityId === entityId && at === panel ? reveal : null;
}
