import { useCallback, useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ListDetail } from '@/components/ui/list-detail';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useMountedRef } from '@/lib/useMountedRef';
import { cn } from '@/lib/utils';
import CorrectionService from '@/services/CorrectionService';
import type { ReviewQueueItem, ReviewerRole, TranslationLanguage } from '@/types';
import { messageOf, useCorrectionAccess, type CorrectionAccessOptions } from '@/components/corrections/correctionAccess';
import { entryLine, stringId } from '@/components/corrections/CorrectionEntryText';
import { CorrectionStateBadge } from '@/components/corrections/CorrectionStateBadge';
import { ReviewDetail, type HandledString } from '@/components/corrections/ReviewDetail';

/** Rows per request. */
export const QUEUE_PAGE = 100;

/** A queue row as this visit holds it: the string as the queue gave it, and what the reviewer did. */
interface QueueRow {
  item: ReviewQueueItem;
  handled: HandledString | null;
}

/** The row to select after an action on `index`: the next one not handled, else the next one, else the same. */
export function nextRow(rows: readonly { handled: unknown }[], index: number): number {
  const open = rows.findIndex((row, at) => at > index && row.handled === null);
  if (open >= 0) return open;
  return Math.min(index + 1, rows.length - 1);
}

/** The languages a role opens, from the server's list: every one for staff. */
const languagesFor = (role: ReviewerRole, all: TranslationLanguage[]) =>
  role.staff ? all : all.filter((item) => role.languages.includes(item.language));

/**
 * The strings of one language that wait for a reviewer, by votes, beside the string being decided.
 * A handled row keeps its place, marked, until the reviewer leaves; the next row is then selected.
 */
export function ReviewQueue({ role, accessOptions }: { role: ReviewerRole; accessOptions: CorrectionAccessOptions }) {
  const { t } = useTranslation('shared');
  const access = useCorrectionAccess(accessOptions);
  const mounted = useMountedRef();
  const [languages, setLanguages] = useState<TranslationLanguage[] | null>(null);
  const [language, setLanguage] = useState<string | null>(null);
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  // The people flagged in this visit, per language; the queue does not say who is flagged.
  const [flagged, setFlagged] = useState<ReadonlySet<string>>(() => new Set());
  const request = useRef<AbortController | null>(null);
  const lastOffset = useRef(0);
  const onFlagged = useCallback((key: string) => setFlagged((held) => new Set(held).add(key)), []);

  const loadLanguages = useCallback(async () => {
    setError(null);
    try {
      const open = languagesFor(role, await CorrectionService.languages());
      if (!mounted.current) return;
      setLanguages(open);
      setLanguage((held) => held ?? open.find((item) => item.source)?.language ?? open[0]?.language ?? null);
      if (open.length === 0) setLoading(false);
    } catch (failure) {
      if (!mounted.current) return;
      setError(messageOf(failure));
      setLoading(false);
    }
  }, [role, mounted]);

  useEffect(() => { void loadLanguages(); }, [loadLanguages]);

  const loadPage = useCallback(async (offset: number) => {
    if (!language) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    lastOffset.current = offset;
    setLoading(true);
    setError(null);
    try {
      const page = await CorrectionService.queue(language, { limit: QUEUE_PAGE, offset }, controller.signal);
      if (!mounted.current || controller.signal.aborted) return;
      const added = page.items.map((item) => ({ item, handled: null }));
      setRows((held) => (offset === 0 ? added : [...held, ...added]));
      setTotal(page.total);
      if (offset === 0) setSelected(added.length > 0 ? 0 : null);
    } catch (failure) {
      if (!mounted.current || controller.signal.aborted) return;
      setError(messageOf(failure));
    } finally {
      if (mounted.current && !controller.signal.aborted) setLoading(false);
    }
  }, [language, mounted]);

  useEffect(() => {
    void loadPage(0);
    return () => request.current?.abort();
  }, [loadPage]);

  const source = languages?.find((item) => item.language === language)?.source ?? true;

  const changeLanguage = (next: string) => {
    setLanguage(next);
    setRows([]);
    setSelected(null);
    setShowDetail(false);
  };

  // The latest rows, so a decision that lands after "Show More" picks its next row from the whole list.
  const rowsNow = useRef(rows);
  useEffect(() => { rowsNow.current = rows; }, [rows]);

  // A decision lands on its row even when the reviewer picked another row meanwhile; only then is the selection kept.
  const decided = (index: number) => (handled: HandledString) => {
    if (!mounted.current) return;
    const next = rowsNow.current.map((row, at) => (at === index ? { ...row, handled } : row));
    rowsNow.current = next;
    setRows(next);
    setSelected((held) => (held === index ? nextRow(next, index) : held));
  };

  const undone = (index: number) => () => {
    if (!mounted.current) return;
    setRows((held) => held.map((row, at) => (at === index ? { ...row, handled: null } : row)));
  };

  const back = useCallback(() => setShowDetail(false), []);

  const header = (
    <div data-queue-header className="flex min-h-[3.75rem] flex-wrap items-center gap-3 border-b p-3">
      {languages && languages.length > 1 && (
        <Select value={language ?? undefined} onValueChange={changeLanguage}>
          <SelectTrigger className="w-32" aria-label={t(($) => $.shared.corrections.filter.language)}><SelectValue /></SelectTrigger>
          <SelectContent>
            {languages.map((item) => <SelectItem key={item.language} value={item.language}>{item.language}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
      <span className="text-label text-muted-foreground">
        {loading && rows.length === 0 ? '' : t(($) => $.shared.corrections.review.count, { count: total })}
      </span>
    </div>
  );

  const list = (
    <div data-review-queue>
      {rows.map(({ item, handled }, index) => {
        const isSelected = index === selected;
        return (
          <button
            key={stringId(item)}
            type="button"
            data-row={stringId(item)}
            data-handled={handled ? handled.action : undefined}
            aria-pressed={isSelected}
            onClick={() => { setSelected(index); setShowDetail(true); }}
            className={cn(
              'flex h-14 w-full items-center gap-3 border-b px-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              isSelected ? 'bg-accent text-accent-foreground' : 'hover:bg-secondary',
            )}
          >
            <span className="flex w-5 shrink-0 justify-center" aria-label={handled ? t(($) => $.shared.corrections.review.handledMark) : undefined}>
              {handled && <Check aria-hidden className="h-4 w-4 text-success" />}
            </span>
            <span className={cn('min-w-0 flex-1', handled && 'text-muted-foreground')}>
              <span data-content-clamp className="block truncate text-label">{entryLine(item.current ?? item.english)}</span>
              <span data-content-clamp className="block truncate text-meta text-muted-foreground">{source ? stringId(item) : entryLine(item.english)}</span>
            </span>
            <span className="w-16 shrink-0 text-right text-meta tabular-nums text-muted-foreground">
              {t(($) => $.shared.corrections.review.votesShort, { count: item.votes })}
            </span>
            <span
              className="w-8 shrink-0 text-right text-meta tabular-nums"
              aria-label={t(($) => $.shared.corrections.row.pending, { count: item.corrections.length })}
            >
              {item.corrections.length}
            </span>
            {!source && <CorrectionStateBadge state={item.state} />}
          </button>
        );
      })}
      <div className="flex min-h-12 items-center justify-center p-3 text-label text-muted-foreground">
        {error ? (
          <span className="flex items-center gap-2">
            <span role="alert" className="text-destructive">{error}</span>
            <Button type="button" size="xs" variant="outline" onClick={() => void (languages ? loadPage(lastOffset.current) : loadLanguages())}>
              {t(($) => $.shared.corrections.tryAgain)}
            </Button>
          </span>
        ) : loading ? (
          t(($) => $.shared.corrections.loading)
        ) : rows.length === 0 ? (
          t(($) => $.shared.corrections.review.empty)
        ) : rows.length < total ? (
          <Button type="button" size="xs" variant="outline" onClick={() => void loadPage(rows.length)}>
            {t(($) => $.shared.corrections.list.more)}
          </Button>
        ) : null}
      </div>
    </div>
  );

  const current = selected !== null ? { index: selected, row: rows[selected] } : null;
  const detail = current?.row && language ? (
    <ReviewDetail
      key={`${language}:${stringId(current.row.item)}`}
      language={language}
      source={source}
      item={current.row.item}
      handled={current.row.handled}
      access={access}
      onDecided={decided(current.index)}
      onUndone={undone(current.index)}
      flagged={flagged}
      onFlagged={onFlagged}
    />
  ) : (
    <p className="p-4 text-label text-muted-foreground">{t(($) => $.shared.corrections.review.pick)}</p>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {header}
      <ListDetail
        list={list}
        detail={detail}
        scrollDetail={false}
        showDetail={showDetail && current?.row !== undefined}
        onBack={back}
        backLabel={t(($) => $.shared.corrections.tabs.review)}
      />
    </div>
  );
}
