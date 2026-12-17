import { delegate, type FamilyShape } from './delegate';

/** Page and history actions. */
export interface PageHistoryActions {
  handlePageChange: (page: number) => void;
}

export const PAGE_HISTORY_SHAPE: FamilyShape<PageHistoryActions> = { handlePageChange: true };

export const createPageHistoryActions = (latest: () => PageHistoryActions): PageHistoryActions => delegate(PAGE_HISTORY_SHAPE, latest);
