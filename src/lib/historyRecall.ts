import { rehydrationCooldownBlocked } from './semanticRehydration';
import type { ScenePicker, TakeScene } from './turnBanding';

/** The memories one history trim sent, which a re-render of the same turn's history keeps. */
export interface HistoryPicks {
  scenes: readonly string[];
  stickyIds: ReadonlySet<string>;
}

/** What Scene Recall remembers between turns: the turn it last ran for, and when each turn last came back. */
export interface RecallBook {
  lastRecallTurn: number | null;
  lastFired: Map<string, number>;
}

/** One trim's recall: what it may bring back, then the record of what it sent. */
export interface HistoryRecall {
  scenes: readonly string[] | ScenePicker | null;
  stickyIds: ReadonlySet<string>;
  /** Call once the history is built, with the scenes it holds. */
  settle: (sent: readonly string[]) => HistoryPicks;
}

/**
 * The memories a trim recalls. A live trim records the scenes it sent in `book`; a preview reads the book without
 * writing it. `picks` re-renders a turn's history with the memories its first trim sent (Q52).
 */
export function planHistoryRecall({ picks, live, turnCount, book, sticky, select }: {
  picks?: HistoryPicks;
  live: boolean;
  turnCount: number;
  book: RecallBook;
  sticky: ReadonlySet<string>;
  /** Offers the old scenes worth rehydrating, minus the blocked ones. Null when Scene Recall cannot run. */
  select: ((blocked: ReadonlySet<string>, take: TakeScene) => void) | null;
}): HistoryRecall {
  if (picks) return { scenes: picks.scenes, stickyIds: picks.stickyIds, settle: (sent) => ({ ...picks, scenes: sent }) };
  const recallTurn = live ? turnCount : book.lastRecallTurn ?? turnCount;
  return {
    scenes: select && ((take) => select(rehydrationCooldownBlocked(book.lastFired, recallTurn), take)),
    stickyIds: sticky,
    settle: (sent) => {
      if (live && select) {
        book.lastRecallTurn = recallTurn;
        for (const id of sent) book.lastFired.set(id, recallTurn);
      }
      return { scenes: sent, stickyIds: sticky };
    },
  };
}

/** Ends the cooldown of each scene that the turn's first trim sent and the request that replaced it leaves out. */
export function freeUnsentScenes(book: Pick<RecallBook, 'lastFired'>, first: HistoryPicks | undefined, sent: HistoryPicks | undefined): void {
  if (!first || !sent) return;
  for (const id of first.scenes) if (!sent.scenes.includes(id)) book.lastFired.delete(id);
}
