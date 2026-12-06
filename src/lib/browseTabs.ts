/**
 * The tabs the Community Creations browser switches between: one per catalog kind, plus Contest.
 *
 * Contest is deliberately not a `CatalogKind`. A kind is what a listing *is*, and the server's kinds are
 * the whole of that list; a contest is a narrowing of the worlds already in the catalog. Widening the
 * kind enum instead would put a value the server has never heard of into every request, every stored
 * filter record and every kind label.
 */
import { CATALOG_KINDS, FIXED_KIND_LABELS, KIND_LABELS, type CatalogKind } from './catalogKinds';
import { i18n } from '@/i18n/instance';

// eslint-disable-next-line no-restricted-syntax -- tab ids, which define their union
export const BROWSE_TABS = [...CATALOG_KINDS, 'contest'] as const;

export type BrowseTab = (typeof BROWSE_TABS)[number];

/** Which kind of listing a tab shows. Contest entries are worlds; the rest name themselves. */
export function catalogKindOfTab(tab: BrowseTab): CatalogKind {
  return tab === 'contest' ? 'world' : tab;
}

/**
 * Player-facing name for what a tab holds, singular and plural.
 *
 * Contest entries are worlds, and are called that when one of them is the subject — it is the browsing
 * of them that is a contest, not the thing itself.
 */
export const BROWSE_TAB_LABELS: Record<BrowseTab, { readonly one: string; readonly many: string }> = {
  ...KIND_LABELS,
  contest: {
    get one() { return i18n.t(($) => $.shared.browseTabs.contest.one); },
    get many() { return i18n.t(($) => $.shared.browseTabs.contest.many); },
  },
};

/** The tabs' names as the help prompt's surface labels read them: fixed English (Q7). */
export const FIXED_BROWSE_TAB_LABELS: Record<BrowseTab, { one: string; many: string }> = {
  ...FIXED_KIND_LABELS,
  // eslint-disable-next-line no-restricted-syntax -- prompt copy (Q7); the account site imports this file, so no fixedEnglish
  contest: { one: 'World', many: 'Entries' },
};

/** Narrows an arbitrary string — a dev-router tab, a stored value — to a tab this browser has. */
export function asBrowseTab(value: string | undefined): BrowseTab | undefined {
  return (BROWSE_TABS as readonly string[]).includes(value ?? '') ? (value as BrowseTab) : undefined;
}

/** Where Community Creations remembers its rail expanded or collapsed, apart from the World Editor's. */
export const COMMUNITY_NAV_RAIL_KEY = 'formamorph.community.navRail';
