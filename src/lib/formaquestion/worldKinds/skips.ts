/** Why Formaquestion leaves an authored fact, a tab, a list or a panel's item out. */

/** The tickets of the Formaquestion Editor Gaps effort that still owe facts. A ticket that lands leaves the list, so a skip it left behind fails typecheck. */
export type GapTicket = '07' | '08' | '09' | '10' | '11' | '12' | '13' | '14';

export interface Skip {
  skipped: string;
  /** The ticket that removes a temporary skip. Absent on a permanent one. */
  ticket?: GapTicket;
}

/** A permanent skip, with its reason. */
export const skip = (reason: string): Skip => ({ skipped: reason });

/** A known gap: the ticket prints what is named here, and removes the skip. */
export const temporarySkip = (ticket: GapTicket, gap: string): Skip => ({ skipped: gap, ticket });

export const isSkip = (part: unknown): part is Skip => typeof part === 'object' && part !== null && 'skipped' in part;
