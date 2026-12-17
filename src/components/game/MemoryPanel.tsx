import { useEffect, useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {usePlaythroughStore} from '@/contexts/GameplayContext';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { useSettings } from '@/contexts/SettingsContext';
import { buildMemoryLedger, matchesMemoryFilter, MEMORY_FILTER_LABELS, memorySentTip, clearPinLabel, type MemoryFilter } from '@/lib/memoryView';
import { MemoryManagerModal } from '@/components/modals/MemoryManagerModal';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Pin, PinOff, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tip } from '@/components/ui/tooltip';
import { Hint, Meta } from '@/components/ui/typography';
import { useCalendar } from '@/contexts/usePlayView';

/**
 * The Memory side-panel tab: the story's long-term memory at a glance. Lists every memory with the AI
 * selector's verdict (kept vs let go) and lets the player pin one in or out; a pin overrides the
 * selection until cleared. Recent turns (the verbatim floor) are listed under the Recent divider — their
 * verdict is display-only until they age out, because they are sent verbatim regardless.
 *
 * Rewriting, deleting, regenerating and hand-writing memories live one click away in the Memory Manager
 * (`MemoryManagerModal`); both surfaces read the same ledger so they can't disagree.
 */

/** Ordered by how present a memory is. The Manager carries the rest. */
const panelFilters: MemoryFilter[] = ['all', 'verbatim', 'summary', 'held', 'custom'];

/** The header's count: a bare total under All, else how many of the total the filter shows. */
function countLine(t: TFunction<'play'>, filter: MemoryFilter, shown: number, total: number): string {
  switch (filter) {
    case 'all': return t(($) => $.play.memoryPanel.count.all, { count: total });
    case 'verbatim': return t(($) => $.play.memoryPanel.count.verbatim, { shown, count: total });
    case 'summary': return t(($) => $.play.memoryPanel.count.summary, { shown, count: total });
    case 'held': return t(($) => $.play.memoryPanel.count.held, { shown, count: total });
    case 'letGo': return t(($) => $.play.memoryPanel.count.letGo, { shown, count: total });
    case 'edited': return t(($) => $.play.memoryPanel.count.edited, { shown, count: total });
    case 'custom': return t(($) => $.play.memoryPanel.count.custom, { shown, count: total });
    case 'deleted': return t(($) => $.play.memoryPanel.count.deleted, { shown, count: total });
  }
}


/** A request to open Memories, on a diary when `diary` names one. A new `key` asks again. */
export interface MemoriesRequest {
  key: string;
  diary?: string;
}

export const MemoryPanel = ({ onRegenerateMemory, onRegenerateDiary, memoriesRequest, onMemoriesOpened }: {
  onRegenerateMemory?: (turnId: string, signal: AbortSignal) => Promise<string | null | undefined>;
  onRegenerateDiary?: (turnId: string, name: string, signal: AbortSignal) => Promise<string | null | undefined>;
  memoriesRequest?: MemoriesRequest | null;
  /** The request opened the manager; the host clears it, so a later visit to the tab doesn't open it again. */
  onMemoriesOpened?: () => void;
}) => {
  const { t } = useTranslation('play');
  const calendar = useCalendar();
  const fullMessageHistory = usePlaythroughSlice('fullMessageHistory');
  const memoryPins = usePlaythroughSlice('memoryPins');
  const milestoneSelection = usePlaythroughSlice('milestoneSelection');
  const turnTextEdits = usePlaythroughSlice('turnTextEdits');
  const memoryNotes = usePlaythroughSlice('memoryNotes');
  const gameTime = usePlaythroughSlice('gameTime');
  const contextMemoryIds = usePlaythroughSlice('contextMemoryIds');
  const rehydratedMemoryIds = usePlaythroughSlice('rehydratedMemoryIds');
  const { memoryPins: setMemoryPins } = usePlaythroughStore().setters;
  const { memoryDigests, narrationVerbatimTurns, aiClock } = useSettings();
  const [managerOpen, setManagerOpen] = useState(false);
  // A subset of the Manager's chips: the ones that answer "is this in the story right now", plus Custom.
  // Editing states (Let Go, Edited, Deleted) belong to the Manager, where you can act on them.
  const [filter, setFilter] = useState<MemoryFilter>('all');

  const [managerDiary, setManagerDiary] = useState<string | undefined>(undefined);
  const openManager = (diary?: string) => {
    setManagerDiary(diary);
    setManagerOpen(true);
  };

  // A request from outside the tab opens the manager once, then is spent.
  const requestKey = memoriesRequest?.key;
  useEffect(() => {
    if (!memoriesRequest) return;
    openManager(memoriesRequest.diary);
    onMemoriesOpened?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the request alone; the callback changes identity each render
  }, [requestKey]);

  const ledger = useMemo(
    () => buildMemoryLedger({
      history: fullMessageHistory,
      overrides: { textEdits: turnTextEdits, notes: memoryNotes },
      pins: memoryPins,
      selection: milestoneSelection,
      verbatimFloor: narrationVerbatimTurns,
      // Ages are shown only while the clock measures each turn; the flat hour would date them arbitrarily.
      clock: aiClock ? { nowHours: gameTime, calendar } : undefined,
      context: { bandIds: contextMemoryIds, rehydratedIds: rehydratedMemoryIds },
    }),
    [fullMessageHistory, turnTextEdits, memoryNotes, memoryPins, milestoneSelection, narrationVerbatimTurns, aiClock, gameTime, calendar, contextMemoryIds, rehydratedMemoryIds],
  );

  const setPin = (id: string, pin: 'keep' | 'drop' | null) => {
    setMemoryPins((prev) => {
      const next = { ...prev };
      if (pin === null) delete next[id];
      else next[id] = pin;
      return next;
    });
  };

  const manageButton = (
    <Button variant="outline" size="sm" className="h-7 w-full text-meta" onClick={() => openManager()}>
      <SlidersHorizontal className="mr-1 h-3.5 w-3.5" /> {t(($) => $.play.memoryPanel.manage)}
    </Button>
  );
  const manager = (
    <MemoryManagerModal isOpen={managerOpen} onOpenChange={setManagerOpen} onRegenerate={onRegenerateMemory} onRegenerateDiary={onRegenerateDiary} initialDiary={managerDiary} />
  );

  const rows = ledger.rows.filter((r) => matchesMemoryFilter(r, filter));
  // The divider marks a boundary in the full chronological list; under a filter it would point at nothing.
  const dividerAt = filter === 'all' ? ledger.recentFrom : -1;
  // The empty states below are about the ledger, not the filter — a chip that matches nothing must not
  // read as "memory is off".
  const anyRows = ledger.rows.some((r) => !r.deleted);

  if (!memoryDigests && !anyRows) {
    return (
      <div className="space-y-2 p-2">
        <Hint>
          <Trans t={t} i18nKey={($) => $.play.memoryPanel.off} components={{ b: <b /> }} />
        </Hint>
        {manageButton}
        {manager}
      </div>
    );
  }
  if (!anyRows) {
    return (
      <div className="space-y-2 p-2">
        <Hint>{t(($) => $.play.memoryPanel.empty)}</Hint>
        {manageButton}
        {manager}
      </div>
    );
  }

  return (
    <>
      <div className="flex h-full flex-col">
        {/* Pinned: the count and the way into the manager stay reachable however far the list is scrolled. */}
        <div className="flex-shrink-0 space-y-1 border-b border-border p-2">
          {manageButton}
          <Meta as="p">
            {countLine(t, filter, rows.length, ledger.totalCount)}
          </Meta>
          <div className="flex flex-wrap gap-1">
            {panelFilters.map((f) => (
              <Button
                key={f}
                size="sm"
                variant={filter === f ? 'default' : 'outline'}
                className="h-5 px-1.5 text-[10px]"
                onClick={() => setFilter(f)}
              >
                {MEMORY_FILTER_LABELS[f]}
              </Button>
            ))}
          </div>
        </div>
        <ScrollArea className="min-h-0 flex-grow">
          <div className="p-2 space-y-1">
            {rows.length === 0 && (
              <Meta as="p" className="p-1">{t(($) => $.play.memoryPanel.noMatch)}</Meta>
            )}
            {rows.map((row, i) => (
              <div key={row.id}>
                {i === dividerAt && (
                  <div className="flex items-center gap-2 py-1" aria-label={t(($) => $.play.memoryPanel.recentLabel)}>
                    <div className="h-hairline flex-grow bg-border" />
                    <span className="text-[10px] uppercase tracking-wide text-muted-foreground">{t(($) => $.play.memoryPanel.recent)}</span>
                    <div className="h-hairline flex-grow bg-border" />
                  </div>
                )}
                {/* The accent marks the minority state — what actually reached the model last turn. In a
                    long story most kept memories sit out any given turn, so marking those instead would
                    fade the whole panel and leave the informative row unmarked. */}
                <div
                  className={cn(
                    'group flex items-start gap-1 rounded border border-border p-2',
                    !row.kept && 'opacity-50',
                    row.isNote && 'border-primary/40',
                    row.inContext && 'border-l-2 border-l-primary',
                  )}
                >
                  <div className="flex-grow">
                    {/* On the text, not the row: a row-wide trigger sits under the pin buttons and the
                        two tips would open together. */}
                    <Tip
                      tip={memorySentTip(row)}
                      labelsChild={false}
                    >
                      <p className={cn('text-meta', !row.kept && 'line-through')}>{row.text}</p>
                    </Tip>
                    {row.stamp && <p className="mt-0.5 text-[10px] text-muted-foreground">{row.stamp}</p>}
                  </div>
                  <div className="flex flex-shrink-0 items-center gap-0.5">
                    {row.pin && (
                      <Tip tip={clearPinLabel()}>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => setPin(row.id, null)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      </Tip>
                    )}
                    {/* Player-written memories are never judged, so there is nothing to pin against. */}
                    {!row.isNote && (
                      <Tip tip={row.kept ? t(($) => $.play.memoryPanel.forget) : t(($) => $.play.memoryPanel.pin)}>
                        <Button
                          variant="ghost"
                          size="icon"
                          className={cn('h-6 w-6', row.pin && 'text-primary')}
                          onClick={() => setPin(row.id, row.kept ? 'drop' : 'keep')}
                        >
                          {row.kept ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                        </Button>
                      </Tip>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </div>
      {manager}
    </>
  );
};
