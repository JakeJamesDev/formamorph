import type { GameViewStore } from '@/lib/gameViewState';
import type { PlaythroughStore } from '@/lib/playthroughState';
import { pageCount } from '@/lib/turnHistory';
import type { FamilyShape } from './familyShape';

/** Page and history actions. */
export interface PageHistoryActions {
  handlePageChange: (page: number) => void;
}

export const PAGE_HISTORY_SHAPE: FamilyShape<PageHistoryActions> = { handlePageChange: true };

/** The family over both stores. It has no effects, so it takes no port. */
export const pageHistoryOver = (stores: { playStore: PlaythroughStore; viewStore: GameViewStore }): PageHistoryActions => ({
  // Paging to the latest page resumes following (null); paging back pins that page.
  handlePageChange: (page) => {
    const totalPages = pageCount(stores.playStore.get('fullMessageHistory').length);
    stores.viewStore.set('userPage', page >= totalPages ? null : page);
  },
});

