/* eslint-disable react-refresh/only-export-components -- shared world-detail module: exports the
   WorldRecord type and the splitColumnClasses helper alongside its presentation components. */
import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { parseServerDate } from "@/lib/serverDate"
import { cn } from "@/lib/utils";
import { CHIP_BASE } from "@/components/Chip";
import { MarkdownRenderer } from "@/components/game/MarkdownRenderer";
import { Tip } from "@/components/ui/tooltip";
import { formatDate, TIME_WITH_SECONDS } from '@/i18n/formatLocale';

/** Loose shape for server/catalog world payloads, whose fields vary by endpoint and save version.
 *  Shared by the main menu and the Community Creations browser; the one sanctioned dynamic-JSON bag. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- intentional dynamic-JSON bag (pending a precise interface)
export type WorldRecord = Record<string, any>;

/** Renders a timestamp as a normal date with the hour:minute:second darkened like other secondary text.
 *  Falls back to a dash when there's no value. */
export function DateTimeText({ value }: { value?: string }) {
  if (!value) return <>-</>;
  // Server timestamps are UTC without a zone marker; locally-written ISO strings pass through as-is.
  const d = parseServerDate(value);
  if (!d) return <>-</>;
  return (
    <>
      {formatDate(d)}{' '}
      <span className="text-muted-foreground/60">{formatDate(d, TIME_WITH_SECONDS)}</span>
    </>
  );
}

/** Shared `{wrapper,left,right}` Tailwind class strings for the two-column detail modals; `collapsed`
 *  forces the single-column (portrait) layout regardless of viewport width. */
export function splitColumnClasses(collapsed: boolean) {
  // `overflow-y-auto` alone makes the browser compute overflow-x to `auto` too, so a child a hair too wide (at
  // narrow mobile widths) adds a stray horizontal scrollbar. Pin overflow-x hidden and let the flex children
  // shrink (`min-w-0`) so content wraps instead of forcing width.
  return {
    wrapper: collapsed
      ? "flex-1 min-h-0 min-w-0 flex flex-col gap-6 overflow-y-auto overflow-x-hidden pr-2"
      : "flex-1 min-h-0 min-w-0 flex flex-col md:flex-row gap-6 overflow-y-auto overflow-x-hidden pr-2 md:pr-0 md:overflow-hidden",
    left: collapsed
      ? "min-w-0"
      : "md:w-1/2 md:min-h-0 min-w-0 md:overflow-y-auto md:pr-1",
    right: collapsed
      ? "border-t pt-4 min-w-0"
      : "md:w-1/2 md:min-h-0 min-w-0 md:overflow-y-auto border-t pt-4 md:border-t-0 md:pt-0 md:border-l md:pl-6",
  };
}

/** The labeled tag chips of a details view. */
export function DetailTags({ tags }: { tags: string[] }) {
  const { t } = useTranslation('shared');
  return (
    <div>
      <h3 className="text-helper font-semibold text-muted-foreground">{t(($) => $.shared.worldDetails.tags)}</h3>
      <div className="flex flex-wrap gap-2 mt-1">
        {tags.length > 0 ? (
          tags.map((tag, index) => (
            <span
              key={index}
              className={cn(CHIP_BASE, "bg-primary text-primary-foreground")}
            >
              {tag}
            </span>
          ))
        ) : (
          <span className="text-muted-foreground text-helper">{t(($) => $.shared.worldDetails.noTags)}</span>
        )}
      </div>
    </div>
  );
}

/** The single-column world-details layout shared by the local-world modal and the community details
 *  modal (where it's the left column). Order: thumbnail → actions → description → meta → tags → after. */
export function WorldDetailsColumn({ thumbnail, actions, description, omitEmptyDescription, tags, meta, after, split = false, collapsed = false }: {
  thumbnail: React.ReactNode;
  actions: React.ReactNode;
  description?: string;
  // Draws no Description section for an empty description instead of the fallback line.
  omitEmptyDescription?: boolean;
  tags?: string[];
  meta?: React.ReactNode;
  // Drawn last in the info column, below the tags.
  after?: React.ReactNode;
  // When set, thumbnail + actions sit in a left column and description/meta/tags in a right column.
  split?: boolean;
  // When set (with split), force the single-column layout regardless of viewport width.
  collapsed?: boolean;
}) {
  const { t } = useTranslation('shared');
  const info = (
    <div className="space-y-4">
      {(description || !omitEmptyDescription) && (
        <div>
          <h3 className="text-title font-semibold">{t(($) => $.shared.worldDetails.description)}</h3>
          <div className="text-muted-foreground mt-1">
            <MarkdownRenderer text={description || t(($) => $.shared.worldDetails.noDescription)} />
          </div>
        </div>
      )}
      {meta}
      {tags && <DetailTags tags={tags} />}
      {after}
    </div>
  );

  if (split) {
    const cols = splitColumnClasses(collapsed);
    return (
      <div className={cols.wrapper}>
        <div className={cn(cols.left, "space-y-6")}>
          {thumbnail}
          {actions}
        </div>
        <div className={cols.right}>
          {info}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {thumbnail}
      {actions}
      {info}
    </div>
  );
}

// Upper bound on chips the fit loop starts from. The loop shrinks the count by one per synchronous
// re-render until the chips fit; React aborts at 50 nested synchronous updates. Two rows can never show
// this many chips, so starting here caps the iterations well under that limit with no visible change
// (over-tagged worlds still shrink to the same fitting count, then reveal the rest via "Show More").
const MAX_MEASURED_CHIPS = 40;

/**
 * Tag chips for a world card. Collapsed view shows as many chips as fit in ~4 rows with an inline
 * "(Show More)" link (overflow chips are hidden, never overlapped by the link); hovering reveals the
 * full set as an elevated overlay that floats over the layout without reflow. `onHide` makes each chip
 * clickable to hide that tag. `omitEmpty` draws nothing for an empty set instead of "No tags".
 */
export function CardTags({ tags, onHide, omitEmpty }: { tags: string[]; onHide?: (tag: string) => void; omitEmpty?: boolean }) {
  const { t } = useTranslation('shared');
  const ref = useRef<HTMLDivElement>(null);
  const measuredFrom = Math.min(tags.length, MAX_MEASURED_CHIPS);
  const [count, setCount] = useState(measuredFrom); // visible chips before the link
  const [open, setOpen] = useState(false);
  // The width the chips were last fitted at; 0 while the row had no layout to fit against.
  const fittedWidth = useRef(0);
  // Bumped to refit when the count already stands at its starting value.
  const [fitRun, setFitRun] = useState(0);
  const truncated = count < tags.length;

  // Re-measure from scratch when the tag set changes.
  useLayoutEffect(() => { setCount(measuredFrom); }, [tags, measuredFrom]);

  // Refit when the width differs from the fitted one, before the frame paints.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      if (entries[0].contentRect.width === fittedWidth.current) return;
      flushSync(() => { setCount(measuredFrom); setFitRun((n) => n + 1); });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [tags, measuredFrom]);

  // Shrink the visible chip count until the chips (+ inline link) fit within the 4-row clamp.
  // Re-runs after each setCount (and on reset) until it fits — a converging loop.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.scrollHeight > el.clientHeight + 1 && count > 0) setCount((c) => c - 1);
    else fittedWidth.current = el.clientWidth;
  }, [count, tags, fitRun]);

  if (!tags || tags.length === 0) {
    return omitEmpty ? null : <span className="text-muted-foreground text-meta italic">{t(($) => $.shared.worldDetails.noTags)}</span>;
  }

  const chip = (tag: string, i: number) => (
    <Tip key={i} tip={onHide ? t(($) => $.shared.worldDetails.hideTagged, { tag }) : undefined} labelsChild={false}>
      <span
        onClick={onHide ? (e) => { e.stopPropagation(); onHide(tag); } : undefined}
        className={cn(
          CHIP_BASE,
          "bg-primary text-primary-foreground",
          onHide && "cursor-pointer hover:line-through",
        )}
      >
        {tag}
      </span>
    </Tip>
  );

  // One wrapper owns the hover: entering opens, leaving closes. The expanded overlay is a CHILD
  // (absolutely positioned, elevated) so the whole window counts as "inside" — and it escapes the
  // card's clip (which now lives on the thumbnail) to float over the layout without reflow.
  return (
    <div
      className="relative"
      onMouseEnter={() => { if (truncated) setOpen(true); }}
      onMouseLeave={() => setOpen(false)}
    >
      {/* ~2 rows (chip ≈ 22px + 4px gap) */}
      <div ref={ref} className="flex flex-wrap gap-1 max-h-[48px] overflow-hidden">
        {tags.slice(0, count).map(chip)}
        {truncated && (
          <span className="self-center whitespace-nowrap px-1 text-meta font-medium text-primary">
            {t(($) => $.shared.worldDetails.showMore)}
          </span>
        )}
      </div>
      {truncated && open && (
        // Offset by border(1px) + p-1(4px) so the first chip appears exactly where the collapsed
        // one was — no down/right jump when it opens.
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute z-30 rounded-md border bg-background p-1 shadow-lg"
          style={{ top: -5, left: -5, width: 'calc(100% + 10px)' }}
        >
          <div className="flex flex-wrap gap-1">{tags.map(chip)}</div>
        </div>
      )}
    </div>
  );
}
// scroll-guard: allow responsive-columns: one pane on mobile, two independent columns on desktop
