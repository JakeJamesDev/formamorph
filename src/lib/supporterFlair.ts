import type { AvatarSize } from '@/components/UserAvatar';
import { i18n } from '@/i18n/instance';
import { parseServerDate } from '@/lib/serverDate';
import type { SupporterTier } from '@/types';

/** Every tier, in display order. */
// eslint-disable-next-line no-restricted-syntax -- tier ids
export const SUPPORTER_TIERS: readonly SupporterTier[] = ['supporter', 'supporter_plus', 'supporter_top'];

/** The tier to draw, or null. An absent field, a null, and a tier this build doesn't know all mean no flair. */
export const flairTier = (supporter: { tier: string } | null | undefined): SupporterTier | null =>
  supporter && (SUPPORTER_TIERS as readonly string[]).includes(supporter.tier) ? (supporter.tier as SupporterTier) : null;

const monthsText = (count: number) => i18n.t(($) => $.shared.supporterFlair.months, { count });
const yearsText = (count: number) => i18n.t(($) => $.shared.supporterFlair.years, { count });

/**
 * How long a pledge has run: whole months under a year, then years and months. Null when `since` is null
 * or unreadable. A future date counts as 0 months.
 */
export function supporterTenure(since: string | null | undefined, now: Date = new Date()): string | null {
  const start = since ? parseServerDate(since) : null;
  if (!start) return null;

  let months = (now.getFullYear() - start.getFullYear()) * 12 + now.getMonth() - start.getMonth();
  if (now.getDate() < start.getDate()) months -= 1;
  months = Math.max(0, months);

  if (months < 12) return monthsText(months);
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest === 0
    ? yearsText(years)
    : i18n.t(($) => $.shared.supporterFlair.yearsAndMonths, { years: yearsText(years), months: monthsText(rest) });
}

/** The tenure tooltip text, or null when there is no tenure to show. */
export function supporterTenureTip(since: string | null | undefined): string | null {
  const tenure = supporterTenure(since);
  return tenure ? i18n.t(($) => $.shared.supporterFlair.supportingFor, { tenure }) : null;
}

/** Name color per tier. */
export const SUPPORTER_NAME_STYLES: Record<SupporterTier, string> = {
  supporter: 'text-supporter',
  supporter_plus: 'text-supporter-plus',
  supporter_top: 'text-supporter-top',
};

/** Badge per tier. Supporter+ adds an outline and the top tier a double outline, so the tiers differ by shape as well as by hue. */
export const SUPPORTER_BADGE_STYLES: Record<SupporterTier, string> = {
  supporter: 'bg-supporter/10 text-supporter',
  supporter_plus: 'bg-supporter-plus/15 text-supporter-plus ring-1 ring-inset ring-supporter-plus/60',
  supporter_top:
    'bg-supporter-top/15 text-supporter-top ring-1 ring-inset ring-supporter-top/60 shadow-[0_0_0_2px_hsl(var(--supporter-top)/0.25)]',
};

const RING_COLORS: Record<SupporterTier, string> = {
  supporter: 'ring-supporter',
  supporter_plus: 'ring-supporter-plus',
  supporter_top: 'ring-supporter-top',
};

/** Ring width and gap per Profile Image size: small images take a thin ring so it does not crowd the face. */
const RING_WIDTHS: Record<AvatarSize, string> = {
  xs: 'ring-1 p-0.5',
  sm: 'ring-1 p-0.5',
  md: 'ring-2 p-1',
  lg: 'ring-2 p-1',
  xl: 'ring-[3px] p-[5px]',
};

/**
 * Classes that draw the tier ring on the box around a Profile Image of this size. The ring is inset and
 * the padding holds the gap, so the whole ring sits inside the element and no clipping ancestor cuts it.
 */
export const supporterRing = (tier: SupporterTier, size: AvatarSize): string =>
  `${RING_WIDTHS[size]} ring-inset ${RING_COLORS[tier]}`;
