import { useLayoutEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Megaphone, Trophy } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { MarkdownRenderer } from '@/components/game/MarkdownRenderer';
import { EventPosterBand } from '@/components/events/EventPosterBand';
import MessageService from '@/services/MessageService';
import { eventPhase, firstPlaceOf, isContestEvent, phaseMessageId, resultsAnnounced } from '@/lib/serverEvents';
import { tiedForFirstTitle } from '@/lib/placeLabels';
import { isEventAcknowledged, markEventAcknowledged } from '@/lib/eventSeenStore';
import { useEventProse } from '@/lib/useEventProse';
import { SurfaceTab } from '@/components/ui/surface';
import type { ServerEvent } from '@/types';

interface EventAckModalProps {
  /** The events to announce; the first one not yet acknowledged on this device is shown. */
  events: ServerEvent[];
  /** Whether a session is signed in, which is what decides if the linked broadcast can be marked read. */
  isAuthenticated: boolean;
  /** Open the place the event's content lives — the contest tab, for a contest. */
  onOpenEvent?: (event: ServerEvent) => void;
  /**
   * Hold the poster back while something else has the screen — the first-run intro animation, or the age
   * gate, which has to be answered before anything community-run is shown at all.
   *
   * A poster that lands over the intro asks for attention before the menu it belongs to has arrived. It
   * is a hold rather than a delay: with nothing else on screen there is nothing to wait for, so a
   * returning player still gets it as soon as the menu is up.
   */
  held?: boolean;
  /** Hears whether a poster waits for an answer, also while its text loads or `held` keeps it back. */
  onDueChange?: (due: boolean) => void;
}

/**
 * The poster a player is shown once per event phase: what started, or how it ended.
 *
 * It closes only by being acknowledged — no backdrop click, no Escape, no X — because its whole job is
 * to be seen rather than scrolled past. Acknowledgment is per-device, so it works signed out; a signed-in
 * player's acknowledgment also marks the event's broadcast read, so the inbox badge agrees with what
 * they just read.
 */
export function EventAckModal({ events, isAuthenticated, onOpenEvent, held = false, onDueChange }: EventAckModalProps) {
  const { t } = useTranslation('game');
  // Acknowledgments made in this session, alongside the ones this device already had: keeping both
  // means answering one poster reveals the next rather than emptying the queue.
  const [acknowledged, setAcknowledged] = useState<string[]>([]);

  const unacknowledged = useMemo(
    () => events.find((candidate) => {
      const key = `${candidate.id}:${eventPhase(candidate)}`;
      return !acknowledged.includes(key) && !isEventAcknowledged(candidate.id, eventPhase(candidate));
    }) ?? null,
    [events, acknowledged],
  );

  // The poster is the one player-facing surface that shows an event's body, and the archive it may come
  // from is served without one — so the body is read back for the poster actually about to be shown.
  // It waits for that read the same way it waits for the intro: acknowledging is once and for good, and
  // a poster answered in the moment before its body landed is a body nobody ever sees.
  const { event, pending } = useEventProse(unacknowledged, !held);

  const due = unacknowledged !== null;
  useLayoutEffect(() => { onDueChange?.(due); }, [due, onDueChange]);

  if (!event || held || pending) return null;

  const phase = eventPhase(event);
  const contest = isContestEvent(event);
  const Icon = phase === 'end' ? Trophy : Megaphone;

  const decided = resultsAnnounced(event);
  // The poster's headline is the result, so a shared 1st is the headline: naming one of two winners here
  // is the first thing a player reads about the contest, and it would be wrong.
  const first = firstPlaceOf(event);
  const result = first.length > 1
    ? tiedForFirstTitle(first.length)
    : (first[0] ? t(($) => $.game.eventAck.winner, { world: first[0].worldName, author: first[0].authorName }) : null);

  const eyebrow = phase === 'end'
    ? (decided ? t(($) => $.game.eventAck.resultsAnnounced) : t(($) => $.game.eventAck.eventEnded))
    : (contest ? t(($) => $.game.eventAck.contestStarted) : t(($) => $.game.eventAck.announcement));

  const title = phase === 'end' && decided && result ? result : event.title;

  const acknowledge = () => {
    markEventAcknowledged(event.id, phase);
    setAcknowledged((prev) => [...prev, `${event.id}:${phase}`]);

    const messageId = phaseMessageId(event, phase);
    if (!isAuthenticated || !messageId) return;
    // The badge agreeing is a courtesy; failing to mark it read leaves an unread broadcast, which is
    // recoverable from the inbox and not worth interrupting the acknowledgment for.
    void MessageService.markRead(messageId).catch((error: unknown) => {
      console.error('Failed to mark the event broadcast read:', error);
    });
  };

  return (
    <Dialog open onOpenChange={() => { /* acknowledge-only: see the component doc */ }}>
      <DialogContent
        surface="eventAck"
        hideClose
        aria-describedby={undefined}
        className="max-w-md max-h-[90dvh] p-0 gap-0 overflow-hidden flex flex-col"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <SurfaceTab ledger="eventAck" tab={phase} />
        <EventPosterBand
          event={event}
          icon={Icon}
          eyebrow={eyebrow}
          title={<DialogTitle className="text-display font-semibold text-balance">{title}</DialogTitle>}
        />
        {/* The band is a fixed header and the buttons a fixed footer; only the prose scrolls. The poster
            has no other way out, so the buttons must stay on screen however long the body runs or however
            large the system font is. */}
        <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 py-5">
          {/* The organizer writes this in the same markdown editor world prose is written in, so it is
              read the same way rather than as the symbols they typed. */}
          <ScrollArea className="min-h-0 flex-1" focusable viewportProps={{ 'data-testid': 'event-ack-body' }}>
            <div className="text-label text-muted-foreground">
              <MarkdownRenderer text={event.body ?? ''} />
            </div>
          </ScrollArea>
          <div className="flex shrink-0 justify-end gap-2">
            {contest && onOpenEvent && (
              <Button
                variant="outline"
                onClick={() => { acknowledge(); onOpenEvent(event); }}
              >
                {decided ? t(($) => $.game.eventAck.seeResults) : t(($) => $.game.eventAck.viewEntries)}
              </Button>
            )}
            <Button onClick={acknowledge}>{t(($) => $.game.eventAck.gotIt)}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
