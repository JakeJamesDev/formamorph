import { i18n } from '@/i18n/instance';
import {
  BUG_CATEGORIES, BUG_STATUSES, QUESTION_CATEGORIES, QUESTION_STATUSES, SUGGESTION_CATEGORIES, SUGGESTION_STATUSES,
  isVotableBoard, type FeedbackCategory, type FeedbackStatus, type FeedbackType,
} from '@/types';

/** How each branch of the tree reads, wherever one has to be named. */
export const FEEDBACK_TYPE_LABELS: Record<FeedbackType, { tab: string; one: string; many: string }> = {
  bug: {
    get tab() { return i18n.t(($) => $.shared.feedbackPresentation.types.bug.tab); },
    get one() { return i18n.t(($) => $.shared.feedbackPresentation.types.bug.one); },
    get many() { return i18n.t(($) => $.shared.feedbackPresentation.types.bug.many); },
  },
  suggestion: {
    get tab() { return i18n.t(($) => $.shared.feedbackPresentation.types.suggestion.tab); },
    get one() { return i18n.t(($) => $.shared.feedbackPresentation.types.suggestion.one); },
    get many() { return i18n.t(($) => $.shared.feedbackPresentation.types.suggestion.many); },
  },
  question: {
    get tab() { return i18n.t(($) => $.shared.feedbackPresentation.types.question.tab); },
    get one() { return i18n.t(($) => $.shared.feedbackPresentation.types.question.one); },
    get many() { return i18n.t(($) => $.shared.feedbackPresentation.types.question.many); },
  },
};

/** Each board's plural name as the Formaquestion prompt reads it: fixed English (Q7). A screen reads `FEEDBACK_TYPE_LABELS`. */
/* eslint-disable no-restricted-syntax -- prompt copy (Q7); the account site imports this file, so no fixedEnglish */
export const FEEDBACK_BOARD_PROMPT_NAMES: Record<FeedbackType, string> = {
  bug: 'Bugs',
  suggestion: 'Suggestions',
  question: 'Questions',
};
/* eslint-enable no-restricted-syntax */

/** How each category reads in the dropdown and on a thread. Every branch, keyed by its own values. */
export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  // Bugs
  get crash() { return i18n.t(($) => $.shared.feedbackPresentation.categories.crash); },
  get ai() { return i18n.t(($) => $.shared.feedbackPresentation.categories.ai); },
  get editor() { return i18n.t(($) => $.shared.feedbackPresentation.categories.editor); },
  get community() { return i18n.t(($) => $.shared.feedbackPresentation.categories.community); },
  get visuals() { return i18n.t(($) => $.shared.feedbackPresentation.categories.visuals); },
  get other() { return i18n.t(($) => $.shared.feedbackPresentation.categories.other); },
  // Suggestions — `editor`, `community` and `other` are shared with the list above.
  get gameplay() { return i18n.t(($) => $.shared.feedbackPresentation.categories.gameplay); },
  get writing() { return i18n.t(($) => $.shared.feedbackPresentation.categories.writing); },
  get interface() { return i18n.t(($) => $.shared.feedbackPresentation.categories.interface); },
  // Questions — `gameplay`, `editor`, `community` and `other` are shared with the lists above.
  get setup() { return i18n.t(($) => $.shared.feedbackPresentation.categories.setup); },
  get account() { return i18n.t(($) => $.shared.feedbackPresentation.categories.account); },
};

/** How each state reads, and the badge that carries it. */
export const FEEDBACK_STATUS_STYLES: Record<FeedbackStatus, { label: string; badge: string; dot: string }> = {
  // Bugs
  open: { get label() { return i18n.t(($) => $.shared.feedbackPresentation.statuses.open); }, badge: 'bg-primary/10 text-primary', dot: 'bg-primary' },
  need_info: { get label() { return i18n.t(($) => $.shared.feedbackPresentation.statuses.needInfo); }, badge: 'bg-warning/10 text-warning', dot: 'bg-warning' },
  confirmed: { get label() { return i18n.t(($) => $.shared.feedbackPresentation.statuses.confirmed); }, badge: 'bg-info/10 text-info', dot: 'bg-info' },
  pending_release: { get label() { return i18n.t(($) => $.shared.feedbackPresentation.statuses.pendingRelease); }, badge: 'bg-info/10 text-info', dot: 'bg-info' },
  resolved: { get label() { return i18n.t(($) => $.shared.feedbackPresentation.statuses.resolved); }, badge: 'bg-success/10 text-success', dot: 'bg-success' },
  wontfix: { get label() { return i18n.t(($) => $.shared.feedbackPresentation.statuses.wontfix); }, badge: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground' },
  duplicate: { get label() { return i18n.t(($) => $.shared.feedbackPresentation.statuses.duplicate); }, badge: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground' },
  // Suggestions — `open` and `pending_release` are shared with the list above.
  considering: { get label() { return i18n.t(($) => $.shared.feedbackPresentation.statuses.considering); }, badge: 'bg-warning/10 text-warning', dot: 'bg-warning' },
  planned: { get label() { return i18n.t(($) => $.shared.feedbackPresentation.statuses.planned); }, badge: 'bg-info/10 text-info', dot: 'bg-info' },
  done: { get label() { return i18n.t(($) => $.shared.feedbackPresentation.statuses.done); }, badge: 'bg-success/10 text-success', dot: 'bg-success' },
  declined: { get label() { return i18n.t(($) => $.shared.feedbackPresentation.statuses.declined); }, badge: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground' },
  // Questions — `open` is shared with the lists above.
  answered: { get label() { return i18n.t(($) => $.shared.feedbackPresentation.statuses.answered); }, badge: 'bg-success/10 text-success', dot: 'bg-success' },
  closed: { get label() { return i18n.t(($) => $.shared.feedbackPresentation.statuses.closed); }, badge: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground' },
};

/**
 * The style for a thread's status, with a muted fallback for a status a newer server added after this build.
 *
 * @param status - The status as the server sent it
 * @returns The status's style, or a muted badge that names the raw value
 */
export function statusStyle(status: FeedbackStatus): { label: string; badge: string; dot: string } {
  const known = (FEEDBACK_STATUS_STYLES as Partial<Record<string, { label: string; badge: string; dot: string }>>)[status];
  if (known) return known;

  const label = String(status).split('_').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  return { label, badge: 'bg-muted text-muted-foreground', dot: 'bg-muted-foreground' };
}

/** A category option whose label reads the catalog when shown. */
const categoryOption = (value: FeedbackCategory) => ({ value, get label() { return FEEDBACK_CATEGORY_LABELS[value]; } });

/** A status option whose label reads the catalog when shown. */
const statusOption = (value: FeedbackStatus) => ({ value, get label() { return FEEDBACK_STATUS_STYLES[value].label; } });

/** The categories each branch offers, in the order the server declares them. */
export const CATEGORY_OPTIONS: Record<FeedbackType, { value: FeedbackCategory; label: string }[]> = {
  bug: BUG_CATEGORIES.map(categoryOption),
  suggestion: SUGGESTION_CATEGORIES.map(categoryOption),
  question: QUESTION_CATEGORIES.map(categoryOption),
};

/** The statuses each branch offers, in triage order. */
export const STATUS_OPTIONS: Record<FeedbackType, { value: FeedbackStatus; label: string }[]> = {
  bug: BUG_STATUSES.map(statusOption),
  suggestion: SUGGESTION_STATUSES.map(statusOption),
  question: QUESTION_STATUSES.map(statusOption),
};

/** The statuses staff may set by hand. A question is answered only by accepting a reply. */
export const SET_STATUS_OPTIONS: Record<FeedbackType, { value: FeedbackStatus; label: string }[]> = {
  bug: STATUS_OPTIONS.bug,
  suggestion: STATUS_OPTIONS.suggestion,
  question: STATUS_OPTIONS.question.filter((option) => option.value !== 'answered'),
};

/** The category a blank draft of each kind starts on. */
/* eslint-disable no-restricted-syntax -- category ids */
export const DEFAULT_CATEGORY: Record<FeedbackType, FeedbackCategory> = {
  bug: 'crash',
  suggestion: 'gameplay',
  question: 'gameplay',
};
/* eslint-enable no-restricted-syntax */

/** The status filter's "no filter" value. A `Select` cannot hold an empty string as an item value. */
// eslint-disable-next-line no-restricted-syntax -- filter value id
export const ANY_STATUS = 'any';

/** The status filter's "still needs looking at" value — every state that isn't a closed one. */
// eslint-disable-next-line no-restricted-syntax -- filter value id
export const UNRESOLVED_STATUS = 'unresolved';

/**
 * The states that still want attention, per branch: everything a thread can sit in short of being
 * closed. A bug is closed by being fixed, turned down or marked a duplicate; a suggestion by being built
 * or turned down; a question by being answered or closed. Pending Release stays open until it ships.
 */
export const UNRESOLVED_STATUSES: Record<FeedbackType, FeedbackStatus[]> = {
  bug: BUG_STATUSES.filter((value) => value !== 'resolved' && value !== 'wontfix' && value !== 'duplicate'),
  suggestion: SUGGESTION_STATUSES.filter((value) => value !== 'done' && value !== 'declined'),
  question: QUESTION_STATUSES.filter((value) => value !== 'answered' && value !== 'closed'),
};

/** How the unresolved filter reads over each branch — a suggestion is never "unresolved". */
export const UNRESOLVED_LABELS: Record<FeedbackType, string> = {
  get bug() { return i18n.t(($) => $.shared.feedbackPresentation.unresolved.bug); },
  get suggestion() { return i18n.t(($) => $.shared.feedbackPresentation.unresolved.suggestion); },
  get question() { return i18n.t(($) => $.shared.feedbackPresentation.unresolved.question); },
};

/** Everything the status filter can hold: one state, every state, or every state still needing work. */
export type StatusFilter = FeedbackStatus | typeof ANY_STATUS | typeof UNRESOLVED_STATUS;

/** What a list says when its filters leave nothing to show. */
export const FILTERED_EMPTY_LABELS: Record<FeedbackType, string> = {
  get bug() { return i18n.t(($) => $.shared.feedbackPresentation.filteredEmpty.bug); },
  get suggestion() { return i18n.t(($) => $.shared.feedbackPresentation.filteredEmpty.suggestion); },
  get question() { return i18n.t(($) => $.shared.feedbackPresentation.filteredEmpty.question); },
};

/** What every feedback list opens on: the threads that still need work. */
export const DEFAULT_STATUS_FILTER: Record<FeedbackType, StatusFilter> = {
  bug: UNRESOLVED_STATUS,
  suggestion: UNRESOLVED_STATUS,
  question: UNRESOLVED_STATUS,
};

/** The category filter's "no filter" value, for the same reason. */
// eslint-disable-next-line no-restricted-syntax -- filter value id
export const ANY_CATEGORY = 'any';

/** Everything the category filter can hold: one category, or every category. */
export type CategoryFilter = FeedbackCategory | typeof ANY_CATEGORY;

/**
 * The status filter as the list wants it: one real status, the set that is still open, or nothing at all.
 *
 * @param value - The dropdown's current value
 * @param type - Which branch is being filtered, which decides what counts as closed
 * @returns The status or statuses to filter by, or undefined for every status
 */
export const statusFilterValue = (
  value: StatusFilter,
  type: FeedbackType,
): FeedbackStatus | FeedbackStatus[] | undefined => {
  if (value === ANY_STATUS) return undefined;
  if (value === UNRESOLVED_STATUS) return UNRESOLVED_STATUSES[type];
  return value;
};

/**
 * The category filter as the list wants it: a real category, or nothing at all.
 *
 * @param value - The dropdown's current value
 * @returns The category to filter by, or undefined for every category
 */
export const categoryFilterValue = (value: CategoryFilter): FeedbackCategory | undefined =>
  (value === ANY_CATEGORY ? undefined : value);

/** Which threads a Feedback window tab is showing. */
// eslint-disable-next-line no-restricted-syntax -- scope ids
export const FEEDBACK_SCOPES = ['mine', 'all'] as const;
export type FeedbackScope = (typeof FEEDBACK_SCOPES)[number];

/** The scope dropdown's labels, per branch — "My Reports" reads wrong over a list of suggestions. */
export const SCOPE_LABELS: Record<FeedbackType, Record<FeedbackScope, string>> = {
  bug: {
    get mine() { return i18n.t(($) => $.shared.feedbackPresentation.scopes.bug.mine); },
    get all() { return i18n.t(($) => $.shared.feedbackPresentation.scopes.bug.all); },
  },
  suggestion: {
    get mine() { return i18n.t(($) => $.shared.feedbackPresentation.scopes.suggestion.mine); },
    get all() { return i18n.t(($) => $.shared.feedbackPresentation.scopes.suggestion.all); },
  },
  question: {
    get mine() { return i18n.t(($) => $.shared.feedbackPresentation.scopes.question.mine); },
    get all() { return i18n.t(($) => $.shared.feedbackPresentation.scopes.question.all); },
  },
};

/**
 * The scope as the list wants it: `all` asks the server for everyone's, and the caller's own is the
 * default it applies when nothing is passed.
 *
 * @param value - The dropdown's current value
 * @returns `'all'`, or undefined for the caller's own
 */
export const scopeFilterValue = (value: FeedbackScope): 'all' | undefined => (value === 'all' ? 'all' : undefined);

/** The search bar's name and placeholder, per branch. */
export const SEARCH_LABELS: Record<FeedbackType, string> = {
  get bug() { return i18n.t(($) => $.shared.feedbackPresentation.search.bug); },
  get suggestion() { return i18n.t(($) => $.shared.feedbackPresentation.search.suggestion); },
  get question() { return i18n.t(($) => $.shared.feedbackPresentation.search.question); },
};

/** Every way a feedback list may be ordered. */
// eslint-disable-next-line no-restricted-syntax -- sort ids
export const FEEDBACK_SORTS = ['newest', 'oldest', 'active', 'votes'] as const;
export type FeedbackSort = (typeof FEEDBACK_SORTS)[number];

/** The sort dropdown's labels. */
export const SORT_LABELS: Record<FeedbackSort, string> = {
  get newest() { return i18n.t(($) => $.shared.feedbackPresentation.sorts.newest); },
  get oldest() { return i18n.t(($) => $.shared.feedbackPresentation.sorts.oldest); },
  get active() { return i18n.t(($) => $.shared.feedbackPresentation.sorts.active); },
  get votes() { return i18n.t(($) => $.shared.feedbackPresentation.sorts.votes); },
};

/**
 * The sorts a branch offers, in dropdown order. Only votable boards carry votes, so only they rank by them.
 *
 * @param type - Which branch the list shows
 * @returns The offered sorts
 */
export const sortsFor = (type: FeedbackType): FeedbackSort[] =>
  (isVotableBoard(type) ? [...FEEDBACK_SORTS] : FEEDBACK_SORTS.filter((value) => value !== 'votes'));

/** Which scope each Feedback window tab opens on. */
/* eslint-disable no-restricted-syntax -- scope ids */
export const DEFAULT_SCOPE: Record<FeedbackType, FeedbackScope> = {
  // Their own: this is where their replies are, and the badge counts their threads.
  bug: 'mine',
  // Everyone's: a board is for browsing and voting, and mine-first buries the point.
  suggestion: 'all',
  question: 'all',
};
/* eslint-enable no-restricted-syntax */

/** The staff queue's filters. */
export type StaffFilterValues = { status: StatusFilter; category: CategoryFilter; sort: FeedbackSort };
/** A Feedback window tab's filters: the staff set plus whose threads to show. */
export type UserFilterValues = StaffFilterValues & { scope: FeedbackScope };

/** The staff queue's filters behind the Filters button. */
// eslint-disable-next-line no-restricted-syntax -- filter field names
export const STAFF_HIDDEN_FILTERS = ['category'] as const satisfies readonly (keyof StaffFilterValues)[];
/** A Feedback window tab's filters behind the Filters button. */
// eslint-disable-next-line no-restricted-syntax -- filter field names
export const USER_HIDDEN_FILTERS = ['status', 'category', 'sort'] as const satisfies readonly (keyof UserFilterValues)[];

/**
 * What the staff queue opens on and resets to. Staff triage votable boards by demand, so they open on votes.
 *
 * @param type - Which branch the queue shows
 * @returns The queue's default filters
 */
export const staffFilterDefaults = (type: FeedbackType): StaffFilterValues => ({
  status: DEFAULT_STATUS_FILTER[type],
  category: ANY_CATEGORY,
  sort: isVotableBoard(type) ? 'votes' : 'newest',
});

/** Which sort each Feedback window tab opens on: newest, to find what is new to vote on, except questions, which
 *  open on the ones most players still need answered. */
/* eslint-disable no-restricted-syntax -- sort ids */
export const DEFAULT_USER_SORT: Record<FeedbackType, FeedbackSort> = {
  bug: 'newest',
  suggestion: 'newest',
  question: 'votes',
};
/* eslint-enable no-restricted-syntax */

/**
 * What a Feedback window tab opens on and resets to.
 *
 * @param type - Which branch the tab shows
 * @returns The tab's default filters
 */
export const userFilterDefaults = (type: FeedbackType): UserFilterValues => ({
  status: DEFAULT_STATUS_FILTER[type],
  category: ANY_CATEGORY,
  sort: DEFAULT_USER_SORT[type],
  scope: DEFAULT_SCOPE[type],
});

// A thread timestamp is a server timestamp like any other — see `lib/serverDate`.
export { formatServerDateTime as formatFeedbackDate } from './serverDate';

/** Tab-strip grid classes by tab count, spelled out so Tailwind's scan finds them. */
export const TAB_GRID_COLUMNS: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' };
