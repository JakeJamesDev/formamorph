import type { FeedbackType } from '@/types';

/** Tabs per branch in the Admin Panel's Feedback tab and the Feedback dialog. Guarded by `devRouter.test.ts`. */
// eslint-disable-next-line no-restricted-syntax -- tab ids
export const FEEDBACK_TABS = ['bugs', 'suggestions', 'questions'] as const;
export type FeedbackTab = (typeof FEEDBACK_TABS)[number];

/** The branch each tab lists. */
/* eslint-disable no-restricted-syntax -- feedback type ids */
export const FEEDBACK_TAB_TYPES: Record<FeedbackTab, FeedbackType> = {
  bugs: 'bug',
  suggestions: 'suggestion',
  questions: 'question',
};
/* eslint-enable no-restricted-syntax */
