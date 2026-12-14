/** Why Formaquestion leaves an authored fact, a tab, a list or a panel's item out. */

export interface Skip {
  skipped: string;
}

export const skip = (reason: string): Skip => ({ skipped: reason });

export const isSkip = (part: unknown): part is Skip => typeof part === 'object' && part !== null && 'skipped' in part;
