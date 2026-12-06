import { useContext, useLayoutEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { ArrowLeft, ChevronDown, type LucideIcon } from 'lucide-react';
import { MarkdownRenderer } from '@/components/game/MarkdownRenderer';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { CompactSelectionRow } from '@/components/ui/compact-selection-row';
import { SearchField } from '@/components/ui/search-field';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Hint, Meta } from '@/components/ui/typography';
import type { DocSection, DocsContentsPage } from '@/lib/docs/docsIndex';
import { sectionBody, sectionExcerpt, withReaderLinks } from '@/lib/docs/docsReader';
import type { Guide } from '@/lib/formaquestion/guide';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { cn } from '@/lib/utils';
import { isSearchable } from './formaquestionTabs';
import { FOCUS_RING, readerComponents } from './readerLinks';
import { ReaderScrollContext } from './readerScroll';
import { useGuideSearch } from './useGuideSearch';

/** The most sections one search shows. */
const RESULT_LIMIT = 20;

/** What the Guide shows until the docs load: a loading line, or a retry after a failed load. */
export function GuideUnavailable({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  const { t } = useTranslation('help');
  return failed ? (
    <div role="alert" className="flex flex-col items-start gap-2 p-3">
      <Hint>{t(($) => $.help.guide.didNotLoad)}</Hint>
      <Button variant="outline" size="sm" onClick={onRetry}>{t(($) => $.help.guide.tryAgain)}</Button>
    </div>
  ) : (
    <Hint role="status" className="p-3">{t(($) => $.help.guide.loading)}</Hint>
  );
}

export function GuideSearchField({ value, onChange, takesFocus = true, className }: {
  value: string;
  onChange: (text: string) => void;
  /** The cursor goes here when the window opens. False where the question field is on show too. */
  takesFocus?: boolean;
  className?: string;
}) {
  const { t } = useTranslation('help');
  return (
    <div className={className} {...targetAttribute('formaquestion.search', 'search-field')}>
      <SearchField
        data-fq-autofocus={takesFocus ? '' : undefined}
        aria-label={t(($) => $.help.guide.searchField)}
        placeholder={t(($) => $.help.guide.searchField)}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}

export function SearchResults({ guide, query, semantic, onOpen, compact = false }: {
  guide: Guide;
  query: string;
  /** The Semantic Search switch is on. */
  semantic: boolean;
  onOpen: (id: string) => void;
  /** Leaves out the excerpt, for the wide layout's rail. */
  compact?: boolean;
}) {
  const { t } = useTranslation('help');
  const text = query.trim();
  const results = useGuideSearch(guide, text, semantic, RESULT_LIMIT);
  if (!isSearchable(text)) return <Hint className="p-3">{t(($) => $.help.guide.typeMore)}</Hint>;
  if (results.length === 0) return <Hint role="status" className="p-3">{t(($) => $.help.guide.noMatch, { text })}</Hint>;
  return <SectionRows guide={guide} sections={results} onOpen={onOpen} compact={compact} className="p-1" />;
}

/** Docs sections as result rows: the section, its page, and the start of its text. */
export function SectionRows({ guide, sections, onOpen, compact = false, className }: {
  guide: Guide;
  sections: readonly DocSection[];
  onOpen: (id: string) => void;
  compact?: boolean;
  className?: string;
}) {
  const { t } = useTranslation('help');
  return (
    <ul className={cn('flex flex-col', className)} aria-label={t(($) => $.help.guide.searchResults)}>
      {sections.map((section) => (
        <li key={section.id}>
          <button
            type="button"
            onClick={() => onOpen(section.id)}
            className={cn('flex w-full flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground', FOCUS_RING)}
          >
            <span className="text-label font-medium">{section.label}</span>
            <Meta>{guide.titleOf(section.page)}</Meta>
            {!compact && <Hint as="span" className="line-clamp-2">{sectionExcerpt(section)}</Hint>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The name of a section in a list under its page. The page's own heading holds its introduction. */
function rowLabel(section: DocsContentsPage['sections'][number]): string {
  return section.level <= 1 ? i18n.t(($) => $.help.guide.introduction) : section.label;
}

export function ContentsList({ guide, current, openPages, onPageOpenChange, onOpen }: {
  guide: Guide;
  current: string | null;
  /** The pages whose sections show. */
  openPages: readonly string[];
  onPageOpenChange: (page: string, open: boolean) => void;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation('help');
  return (
    <nav aria-label={t(($) => $.help.guide.contentsLabel)} className="flex flex-col p-3">
      {guide.contents.map(({ page, title, sections }) => (
        <Collapsible key={page} open={openPages.includes(page)} onOpenChange={(open) => onPageOpenChange(page, open)}>
          {/* The whole row toggles. The chevron is a plain mark, so the row does not read as a button. */}
          <CollapsibleTrigger className={cn('flex min-h-8 w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-label font-medium', FOCUS_RING)}>
            <span className="min-w-0 break-words">{title}</span>
            <ChevronDown aria-hidden className={cn('h-3.5 w-3.5 shrink-0 text-muted-foreground', openPages.includes(page) && 'rotate-180')} />
          </CollapsibleTrigger>
          <CollapsibleContent className="mb-2 flex flex-col">
            {sections.map((section) => (
              <CompactSelectionRow
                key={section.id}
                selected={current === section.id}
                onClick={() => onOpen(section.id)}
                className={cn(section.level > 2 ? 'pl-7' : 'pl-4')}
              >
                {rowLabel(section)}
              </CompactSelectionRow>
            ))}
          </CollapsibleContent>
        </Collapsible>
      ))}
    </nav>
  );
}

/** The row above a section. It goes back to where the section came from: the contents list, or the conversation. */
export function BackRow({ label, icon: Icon = ArrowLeft, onBack }: {
  label: string;
  icon?: LucideIcon;
  onBack: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center border-b px-2 py-1">
      <Button variant="link" size="sm" className="gap-1 px-1 text-foreground" onClick={onBack}>
        <Icon aria-hidden className="h-4 w-4" />
        {label}
      </Button>
    </div>
  );
}

export function Reader({ guide, sectionId, onOpen }: {
  guide: Guide;
  sectionId: string;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation('help');
  const section = guide.section(sectionId);
  const scroll = useContext(ReaderScrollContext);
  const viewport = useRef<HTMLDivElement>(null);
  // Runs when the entry changes, just after the keyed ScrollArea below remounts: it puts the entry's position back.
  useLayoutEffect(() => {
    if (viewport.current && scroll) viewport.current.scrollTop = scroll.get();
  }, [scroll]);
  const components = useMemo(() => readerComponents(onOpen), [onOpen]);
  const body = useMemo(
    () => (section ? withReaderLinks(sectionBody(section), section.page, guide.resolve) : ''),
    [section, guide],
  );
  if (!section) return <Hint className="p-3">{t(($) => $.help.guide.sectionMissing)}</Hint>;
  const siblings = guide.contents.find((entry) => entry.page === section.page)?.sections ?? [];
  const title = guide.titleOf(section.page);
  return (
    // Keyed by section and entry, so each entry starts at its own position.
    <ScrollArea
      key={`${section.id}:${scroll?.entryId ?? ''}`}
      className="min-h-0 flex-1"
      viewportRef={viewport}
      // eslint-disable-next-line i18next/no-literal-string -- data attribute value
      viewportProps={{ 'data-fq-scroll': 'reader', onScroll: (event) => scroll?.set(event.currentTarget.scrollTop) }}
    >
      <article className="flex flex-col gap-3 p-3 text-label" aria-label={t(($) => $.help.guide.articleLabel, { page: title, section: section.label })}>
        {/* A page's introduction is named after the page, so the page line would repeat it. */}
        {section.label !== title && <Meta>{title}</Meta>}
        <h3 className="text-title font-semibold">{section.label}</h3>
        <div className="[&_:first-child]:mt-0">
          <MarkdownRenderer text={body} components={components} />
        </div>
        {siblings.length > 1 && (
          <div className="flex flex-col gap-1 border-t pt-3">
            <Meta>{t(($) => $.help.guide.onThisPage)}</Meta>
            {siblings.map((sibling) => (
              <CompactSelectionRow key={sibling.id} selected={sibling.id === section.id} onClick={() => onOpen(sibling.id)}>
                {rowLabel(sibling)}
              </CompactSelectionRow>
            ))}
          </div>
        )}
      </article>
    </ScrollArea>
  );
}
