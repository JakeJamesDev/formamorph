import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { MarkdownRenderer } from '@/components/game/MarkdownRenderer';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { SearchField } from '@/components/ui/search-field';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Hint } from '@/components/ui/typography';
import { PACKAGES_SECTION, parseNotices, type NoticeEntry } from '@/lib/noticesFormat';

type State =
  | { status: 'loading' }
  | { status: 'ready'; entries: NoticeEntry[] }
  | { status: 'failed' };

/** Section names as the file spells them, in the tab's order. The summary repeats the software rows, so it has none. */
type Section = 'Bundled assets' | 'Standards & specifications' | typeof PACKAGES_SECTION;
const sections: readonly Section[] = ['Bundled assets', 'Standards & specifications', PACKAGES_SECTION];

async function readNotices(signal: AbortSignal): Promise<NoticeEntry[]> {
  const response = await fetch(`${import.meta.env.BASE_URL}THIRD-PARTY-NOTICES.md`, { signal });
  if (!response.ok) throw new Error(`Notices read failed: ${response.status}`);
  return parseNotices(await response.text());
}

/**
 * Reads the shipped notices file once, the first time `wanted` turns true.
 * The caller keeps the hook mounted, so closing and reopening the tab reads nothing again.
 */
export function useNotices(wanted: boolean) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!wanted) return;
    const controller = new AbortController();
    readNotices(controller.signal)
      .then((entries) => { if (!controller.signal.aborted) setState({ status: 'ready', entries }); })
      .catch(() => { if (!controller.signal.aborted) setState({ status: 'failed' }); });
    return () => controller.abort();
  }, [wanted, attempt]);

  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  };
  return { state, retry };
}

function LicenseRow({ entry }: { entry: NoticeEntry }) {
  return (
    <Collapsible className="border-b border-border last:border-b-0">
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="group flex w-full items-center justify-between gap-2 rounded-sm py-2 text-left text-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <span className="min-w-0 break-words">{entry.name}</span>
          <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        {/* License text wraps, because a narrow dialog can't hold its 80-column lines. Only the tab scrolls, so a fence drops its own 400px scroller. */}
        <div className="pb-3 text-label text-muted-foreground [&_:first-child]:mt-0 [&_[data-streamdown=code-block-body]]:!max-h-none [&_code]:whitespace-pre-wrap [&_pre]:whitespace-pre-wrap [&_pre]:break-words">
          <MarkdownRenderer text={entry.text} lineNumbers={false} />
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** The Licenses tab: every notice as a collapsed row under its section, with a filter by name. */
export function LicensesPanel({ state, retry }: ReturnType<typeof useNotices>) {
  const { t } = useTranslation('game');
  const idBase = useId();
  const [filter, setFilter] = useState('');
  const entries = state.status === 'ready' ? state.entries : null;

  const groups = useMemo(() => {
    if (!entries) return [];
    const needle = filter.trim().toLowerCase();
    // `at` is the row's place in the file, so a row keeps its open state while the filter changes.
    const matching = entries
      .map((entry, at) => ({ entry, at }))
      .filter(({ entry }) => entry.name.toLowerCase().includes(needle));
    return sections
      .map((section) => ({ section, rows: matching.filter(({ entry }) => entry.section === section) }))
      .filter((group) => group.rows.length > 0);
  }, [entries, filter]);

  const heading = (section: Section): string => {
    switch (section) {
      case 'Bundled assets': return t(($) => $.game.licensesPanel.bundledAssets);
      case 'Standards & specifications': return t(($) => $.game.licensesPanel.standards);
      case PACKAGES_SECTION: return t(($) => $.game.licensesPanel.software);
    }
  };

  if (state.status === 'loading') {
    return <Hint>{t(($) => $.game.licensesPanel.loading)}</Hint>;
  }

  if (state.status === 'failed') {
    return (
      <div className="space-y-3">
        <p role="alert" className="text-label text-destructive">{t(($) => $.game.licensesPanel.loadFailed)}</p>
        <Button variant="outline" size="sm" onClick={retry}>{t(($) => $.game.licensesPanel.tryAgain)}</Button>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <SearchField
        value={filter}
        onChange={setFilter}
        placeholder={t(($) => $.game.licensesPanel.filterByName)}
        aria-label={t(($) => $.game.licensesPanel.filterByName)}
      />
      {groups.length === 0 ? (
        <p className="text-body text-muted-foreground">{t(($) => $.game.licensesPanel.noMatch)}</p>
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          <div className="space-y-4 pr-3">
            {groups.map(({ section, rows }, index) => {
              const headingId = `${idBase}-${index}`;
              return (
                <section key={section} aria-labelledby={headingId} className="space-y-1">
                  <h2 id={headingId} className="text-title font-semibold">{heading(section)}</h2>
                  <div>
                    {rows.map(({ entry, at }) => <LicenseRow key={at} entry={entry} />)}
                  </div>
                </section>
              );
            })}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}
