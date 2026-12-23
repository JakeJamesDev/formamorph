import { useTranslation } from 'react-i18next';
import { useCallback, useId, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { ChevronRight, Clock, Eye, EyeOff, ListChecks, SlidersHorizontal, Undo2, X, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { Meta } from '@/components/ui/typography';
import { ScrollArea } from '@/components/ui/scroll-area';
import { entryLine, isWaiting, listCounts, neverTold, newestLanded, type ListedAction, type ListedActionKind, type SentActionList } from '@/lib/actionList';
import { ItemIcon, LocationIcon, PersonaIcon, SkillIcon, StatIcon, TraitIcon } from '@/lib/elementIcons';
import { cn } from '@/lib/utils';

/** Each entry wears the icon of the panel tab it came from (Q27). */
const SOURCE_ICON: Record<ListedActionKind, LucideIcon> = {
  use: ItemIcon, equip: ItemIcon, unequip: ItemIcon, give: ItemIcon, drop: ItemIcon, pickup: ItemIcon, delete: ItemIcon, edit: ItemIcon, stat: StatIcon,
  trait: TraitIcon, travel: LocationIcon, persona: PersonaIcon, option: SlidersHorizontal, clock: Clock, skill: SkillIcon,
};

function RowButton({ tip, icon: Icon, disabled, onClick }: { tip: string; icon: LucideIcon; disabled: boolean; onClick: () => void }) {
  return (
    <Tip tip={tip}>
      <Button variant="ghost" size="xs" className="h-7 w-7 shrink-0 p-0 text-muted-foreground hover:text-foreground" disabled={disabled} onClick={onClick}>
        <Icon className="h-4 w-4" aria-hidden />
      </Button>
    </Tip>
  );
}

/** A sent page's list under its action line, read-only. A row the AI never heard reads as player-only (Q4, Q31). */
export function SentActions({ sent, className }: { sent: SentActionList<unknown> | undefined; className?: string }) {
  const { t } = useTranslation('play');
  if (!sent?.entries.length) return null;
  return (
    <ul className={cn('mt-1.5 space-y-0.5', className)} aria-label={t(($) => $.play.actionList.title)} data-testid="sent-action-list">
      {sent.entries.map((entry) => {
        const Icon = SOURCE_ICON[entry.facts.kind];
        const onlyYou = entry.hidden || !sent.told || neverTold(entry.facts.kind);
        return (
          <li key={entry.id} className="flex items-center gap-2" data-only-you={onlyYou || undefined}>
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="min-w-0 truncate">{entryLine(entry)}</span>
            {onlyYou && <Meta className="shrink-0">{t(($) => $.play.actionList.onlyYou)}</Meta>}
          </li>
        );
      })}
    </ul>
  );
}

/** A sent Chat turn's list, folded to one line with its row count. The caller keeps the open state. */
export function SentActionsFold({ sent, open, onToggle }: {
  sent: SentActionList<unknown>;
  open: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation('play');
  const bodyId = useId();
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={onToggle}
        className="ml-auto flex items-center gap-2 rounded-sm px-1 py-0.5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <ListChecks className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {t(($) => $.play.actionList.count, { count: sent.entries.length })}
        <ChevronRight aria-hidden className={cn('h-3.5 w-3.5 shrink-0 transition-transform duration-150 motion-reduce:transition-none', open && 'rotate-90')} />
      </button>
      <div
        id={bodyId}
        inert={!open}
        className="grid transition-[grid-template-rows] duration-150 ease-out motion-reduce:transition-none"
        style={{ gridTemplateRows: open ? '1fr' : '0fr' }}
      >
        <div className="min-h-0 overflow-hidden">
          <SentActions sent={sent} className="mt-0 px-1 pt-1 [&>li]:justify-end" />
        </div>
      </div>
    </>
  );
}

/**
 * Keeps the newest row at the bottom edge of the rows' scroll area: when that row is new, repeats or changes, and when the area
 * changes size while it already sits at the bottom. Returns the props of the element that scrolls.
 */
function useNewestInView(newest: ListedAction<unknown> | undefined) {
  const viewport = useRef<HTMLDivElement | null>(null);
  const atBottom = useRef(true);
  const pin = () => {
    const el = viewport.current;
    if (el) el.scrollTop = el.scrollHeight;
  };
  // A change can leave the line's text as it was, so the facts themselves are watched. A hide toggle keeps them.
  useLayoutEffect(() => {
    atBottom.current = true;
    pin();
  }, [newest?.id, newest?.count, newest?.facts]);
  // The area shrinks with the on-screen keyboard, which moves no scroll position by itself.
  const ref = useCallback((el: HTMLDivElement | null) => {
    viewport.current = el;
    if (!el) return;
    const observer = new ResizeObserver(() => { if (atBottom.current) pin(); });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const onScroll = () => {
    const el = viewport.current;
    if (el) atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 1;
  };
  return { ref, onScroll };
}

/** The Action List above the action box: a header that counts and folds, then one row per entry. */
export function ActionListTray({ ref, entries, disabled, onUndo, onCancel, onToggleHidden }: {
  /** The tray's own element. */
  ref?: Ref<HTMLElement>;
  entries: readonly ListedAction<unknown>[];
  /** Off while a turn runs. */
  disabled: boolean;
  /** Undoes the newest action that landed. */
  onUndo: () => void;
  /** Takes a queued Skill out of the list. */
  onCancel: (id: string) => void;
  onToggleHidden: (id: string) => void;
}) {
  const { t } = useTranslation('play');
  const [open, setOpen] = useState(true);
  const bodyId = useId();
  const rows = useNewestInView(entries.at(-1));
  if (entries.length === 0) return null;
  const { shown, hidden } = listCounts(entries);
  const undoable = newestLanded(entries)?.entry.id;
  return (
    <section ref={ref} className="rounded-md border bg-card" aria-label={t(($) => $.play.actionList.title)} data-testid="action-list-tray">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-label focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <ListChecks className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="font-medium">{t(($) => $.play.actionList.title)}</span>
        <Meta className="min-w-0 truncate">
          {hidden > 0
            ? t(($) => $.play.actionList.forTheAiHidden, { count: shown, hidden })
            : t(($) => $.play.actionList.forTheAi, { count: shown })}
        </Meta>
        <ChevronRight
          aria-hidden
          className={cn('ml-auto h-4 w-4 shrink-0 transition-transform duration-150 motion-reduce:transition-none', open && 'rotate-90')}
        />
      </button>
      <div
        id={bodyId}
        data-state={open ? 'open' : 'closed'}
        inert={!open}
        className="grid transition-[grid-template-rows] duration-150 ease-out motion-reduce:transition-none"
        style={{ gridTemplateRows: open ? '1fr' : '0fr' }}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="border-t py-1 pl-1.5">
            {/* Five rows, or a third of the app's height, which the on-screen keyboard shrinks. */}
            <ScrollArea className="max-h-[min(10rem,calc(var(--app-h,100dvh)/3))]" viewportRef={rows.ref} viewportProps={{ onScroll: rows.onScroll }}>
              <ul>
                {entries.map((entry) => {
                  const Icon = SOURCE_ICON[entry.facts.kind];
                  const onlyYou = entry.hidden || neverTold(entry.facts.kind);
                  return (
                    <li key={entry.id} className={cn('flex min-h-8 items-center gap-2 rounded-sm px-1.5 text-label', onlyYou && 'text-muted-foreground')}>
                      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden data-testid="action-list-icon" />
                      <span className="min-w-0 flex-1 truncate">{entryLine(entry)}</span>
                      {onlyYou && <Meta className="shrink-0">{t(($) => $.play.actionList.onlyYou)}</Meta>}
                      {/* A never-told entry has no switch. */}
                      {neverTold(entry.facts.kind) ? <span className="w-7 shrink-0" aria-hidden /> : (
                        <RowButton
                          tip={entry.hidden ? t(($) => $.play.actionList.tell) : t(($) => $.play.actionList.hide)} icon={entry.hidden ? EyeOff : Eye}
                          disabled={disabled} onClick={() => onToggleHidden(entry.id)}
                        />
                      )}
                      {isWaiting(entry)
                        ? <RowButton tip={t(($) => $.play.actionList.cancel)} icon={X} disabled={disabled} onClick={() => onCancel(entry.id)} />
                        : entry.id === undoable
                        ? <RowButton tip={entry.count > 1 ? t(($) => $.play.actionList.undoOne) : t(($) => $.play.actionList.undo)} icon={Undo2} disabled={disabled} onClick={onUndo} />
                        : <span className="w-7 shrink-0" aria-hidden />}
                    </li>
                  );
                })}
              </ul>
            </ScrollArea>
          </div>
        </div>
      </div>
    </section>
  );
}
