import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ListDetail } from '@/components/ui/list-detail';
import { SearchField } from '@/components/ui/search-field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useMountedRef } from '@/lib/useMountedRef';
import { cn } from '@/lib/utils';
import CorrectionService from '@/services/CorrectionService';
import type { TranslationLanguage, TranslationState, TranslationStringRow } from '@/types';
import { messageOf, useCorrectionAccess, type CorrectionAccessOptions } from '@/components/corrections/correctionAccess';
import { entryLine, stringId } from '@/components/corrections/CorrectionEntryText';
import { CorrectionStateBadge, useStateLabel } from '@/components/corrections/CorrectionStateBadge';
import { StringDetail } from '@/components/corrections/StringDetail';

/** Rows per request. */
export const STRINGS_PAGE = 100;

/** How long the search waits after the last key before it asks the server. */
export const SEARCH_DELAY_MS = 300;

const states: readonly TranslationState[] = ['draft', 'reviewed', 'needs-review', 'missing'];
const anyState: TranslationState | 'all' = 'all';

/** Every string of a language, with filters and search above the list and the selected string beside it. */
export function StringsList({ accessOptions }: { accessOptions: CorrectionAccessOptions }) {
  const { t } = useTranslation('shared');
  const access = useCorrectionAccess(accessOptions);
  const stateLabel = useStateLabel();
  const mounted = useMountedRef();
  const [languages, setLanguages] = useState<TranslationLanguage[] | null>(null);
  const [language, setLanguage] = useState<string | null>(null);
  const [state, setState] = useState<TranslationState | null>(null);
  const [pendingOnly, setPendingOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<TranslationStringRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<TranslationStringRow | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const request = useRef<AbortController | null>(null);
  // The page the last request asked for, so Try Again repeats that request.
  const lastOffset = useRef(0);

  const loadLanguages = useCallback(async () => {
    setError(null);
    try {
      const list = await CorrectionService.languages();
      if (!mounted.current) return;
      setLanguages(list);
      setLanguage((held) => held ?? list.find((item) => item.source)?.language ?? list[0]?.language ?? null);
      if (list.length === 0) setLoading(false);
    } catch (failure) {
      if (!mounted.current) return;
      setError(messageOf(failure));
      setLoading(false);
    }
  }, [mounted]);

  useEffect(() => { void loadLanguages(); }, [loadLanguages]);

  // The search asks the server once the typing stops.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const source = languages?.find((item) => item.language === language)?.source ?? true;

  const loadPage = useCallback(async (offset: number) => {
    if (!language) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    lastOffset.current = offset;
    setLoading(true);
    setError(null);
    try {
      const page = await CorrectionService.strings(language, {
        state: source ? undefined : state ?? undefined,
        pending: pendingOnly || undefined,
        q: query || undefined,
        limit: STRINGS_PAGE,
        offset,
      }, controller.signal);
      if (!mounted.current || controller.signal.aborted) return;
      setRows((held) => (offset === 0 ? page.rows : [...held, ...page.rows]));
      setTotal(page.total);
    } catch (failure) {
      if (!mounted.current || controller.signal.aborted) return;
      setError(messageOf(failure));
    } finally {
      if (mounted.current && !controller.signal.aborted) setLoading(false);
    }
  }, [language, source, state, pendingOnly, query, mounted]);

  useEffect(() => {
    void loadPage(0);
    return () => request.current?.abort();
  }, [loadPage]);

  const onPendingChange = useCallback((row: TranslationStringRow, pending: number) => {
    setRows((held) => held.map((item) => (stringId(item) === stringId(row) && item.pending !== pending ? { ...item, pending } : item)));
  }, []);

  const select = (row: TranslationStringRow) => {
    setSelected(row);
    setShowDetail(true);
  };
  const back = useCallback(() => setShowDetail(false), []);

  const pickLanguage = languages !== null && languages.length > 1;

  const filters = (
    <div data-filters className="flex flex-wrap items-center gap-3 border-b p-3">
      {pickLanguage && (
        <Select value={language ?? undefined} onValueChange={(next) => { setLanguage(next); setSelected(null); }}>
          <SelectTrigger className="w-32" aria-label={t(($) => $.shared.corrections.filter.language)}><SelectValue /></SelectTrigger>
          <SelectContent>
            {languages.map((item) => <SelectItem key={item.language} value={item.language}>{item.language}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
      {/* With a language picker, the state filter keeps its box on the source too, so a language choice moves nothing. */}
      {(pickLanguage || !source) && (
        <div data-state-filter className={cn('w-44', source && 'invisible')}>
          <Select value={state ?? anyState} onValueChange={(next) => setState(states.find((item) => item === next) ?? null)} disabled={source}>
            <SelectTrigger className="w-44" aria-label={t(($) => $.shared.corrections.filter.state)}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={anyState}>{t(($) => $.shared.corrections.filter.allStates)}</SelectItem>
              {states.map((item) => <SelectItem key={item} value={item}>{stateLabel(item)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="flex items-center gap-2">
        <Checkbox id="corrections-pending-only" checked={pendingOnly} onCheckedChange={(checked) => setPendingOnly(checked === true)} />
        <Label htmlFor="corrections-pending-only">{t(($) => $.shared.corrections.filter.pending)}</Label>
      </div>
      <SearchField
        className="min-w-48 flex-1"
        value={search}
        onChange={setSearch}
        placeholder={t(($) => $.shared.corrections.filter.search)}
        aria-label={t(($) => $.shared.corrections.filter.search)}
      />
    </div>
  );

  const list = (
    <div data-strings-list>
      {rows.map((row) => {
        const isSelected = selected !== null && stringId(selected) === stringId(row);
        return (
          <button
            key={stringId(row)}
            type="button"
            data-row={stringId(row)}
            aria-pressed={isSelected}
            onClick={() => select(row)}
            className={cn(
              'flex h-14 w-full items-center gap-3 border-b px-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              isSelected ? 'bg-accent text-accent-foreground' : 'hover:bg-secondary',
            )}
          >
            <span className="min-w-0 flex-1">
              <span className={cn('block truncate text-label', row.current === null && 'italic text-muted-foreground')}>
                {row.current ? entryLine(row.current) : t(($) => $.shared.corrections.detail.notTranslated)}
              </span>
              <span className="block truncate text-meta text-muted-foreground">
                {source ? stringId(row) : entryLine(row.english)}
              </span>
            </span>
            <span
              className="w-8 shrink-0 text-right text-meta tabular-nums"
              aria-label={row.pending > 0 ? t(($) => $.shared.corrections.row.pending, { count: row.pending }) : undefined}
            >
              {row.pending > 0 ? row.pending : ''}
            </span>
            {!source && <CorrectionStateBadge state={row.state} />}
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
          t(($) => $.shared.corrections.list.empty)
        ) : rows.length < total ? (
          <Button type="button" size="xs" variant="outline" onClick={() => void loadPage(rows.length)}>
            {t(($) => $.shared.corrections.list.more)}
          </Button>
        ) : null}
      </div>
    </div>
  );

  const detail = selected && language ? (
    <StringDetail key={stringId(selected)} language={language} source={source} row={selected} access={access} onPendingChange={onPendingChange} />
  ) : (
    <p className="p-4 text-label text-muted-foreground">{t(($) => $.shared.corrections.list.pick)}</p>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {filters}
      <ListDetail
        list={list}
        detail={detail}
        showDetail={showDetail && selected !== null}
        onBack={back}
        backLabel={t(($) => $.shared.corrections.tabs.strings)}
      />
    </div>
  );
}
