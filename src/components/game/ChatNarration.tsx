import { useTranslation } from 'react-i18next';
import React, { useEffect, useMemo, useRef } from 'react';
import { ArrowDown } from 'lucide-react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useGameView, useGameViewSetter } from '@/contexts/useGameViewSlice';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { useSettings } from '@/contexts/SettingsContext';
import { useGameplayText } from '@/lib/gameplayTextStore';
import type { SpeakerColors } from '@/lib/quoteSegments';
import { useLiveReasoning } from '@/lib/reasoningStreamStore';
import { revealActive, revealVars } from '@/lib/narrationRevealConfig';
import { parseTurnContent } from '@/lib/turnDigest';
import { parseSavedReasoning, type SavedReasoning } from '@/lib/savedReasoning';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { NARRATION_END_SPACE, NARRATION_FADE, NARRATION_FADE_UNDER_STRIP, useEdgeFades } from './narrationFade';
import { MarkdownRenderer } from './MarkdownRenderer';
import { turnCardTriggers } from './MentionCards';
import type { LiveQuotes } from '@/lib/coref/streamingQuotes';
import { useChatPin } from './useChatPin';
import { useReadingLine } from './useReadingLine';
import { useKeepEndInView } from './useKeepEndInView';
import { READING_LINE } from '@/lib/chatReadingLine';
import { hasNativeScrollAnchoring } from '@/lib/scrollAnchoring';
import { ReasoningBlock } from './ReasoningBlock';
import { BubbleMenu } from './BubbleMenu';
import { TurnCard } from './TurnCard';
import { ScenePlate } from './ScenePlate';
import { AttachmentThumbs } from './AttachmentThumbs';
import { SentActionsFold } from './ActionListTray';
import { turnAttachments } from '@/lib/actionAttachments';
import { liveTurnTells, NO_SHOWS, placeTells, type ScriptImageTell } from '@/lib/scriptTells';
import { TurnNarration } from './InlineNarration';
import { ScriptImagesAbove, ScriptTellLines } from './ScriptPromptLine';
import type { BubbleAction } from '@/lib/bubbleActions';
import type { ChatMessage } from '@/types';
import { useCorrectedReadings, usePlayPage } from '@/contexts/usePlayView';

// A first guess at a turn's height, until it mounts and measures.
const ESTIMATED_TURN_PX = 400;
// Open-at-bottom gives up after this many frames if the bottom never holds.
const MAX_AIM_FRAMES = 30;
const NATIVE_ANCHORING = hasNativeScrollAnchoring();

/** One turn of the list: the player's action (null on the opening) and the narration message, once it exists. */
interface ChatTurn {
  action: string | null;
  narration?: ChatMessage;
  turnId?: string;
  reasoning: SavedReasoning | null;
}

/** What the panel needs to build one narration bubble's actions. `text` is the narration's markdown source. */
export interface ChatBubbleTurn {
  index: number;
  isLatest: boolean;
  live: boolean;
  hasImage: boolean;
  text: string;
}

/** What the panel needs to build one player action bubble's actions. `text` is the action's markdown source. */
export interface ChatPlayerTurn {
  index: number;
  live: boolean;
  text: string;
}

/** The flat history as turns of two messages: the action, then the narration that answers it. */
function chatTurns(history: ChatMessage[]): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (let i = 0; i * 2 < history.length; i++) {
    const narration = history[i * 2 + 1];
    turns.push({
      // The opening's action is the hidden "START GAME" proxy, not something the player wrote.
      action: i === 0 ? null : (history[i * 2]?.content ?? null),
      narration,
      turnId: narration ? parseTurnContent(narration.content)?.turnId : undefined,
      reasoning: narration ? parseSavedReasoning(narration.content) : null,
    });
  }
  return turns;
}

/** The player's sent action in Chat. No dialogue color: the quote color loses contrast on the primary fill. */
export const PLAYER_ACTION_BUBBLE = 'ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-primary-foreground';

/** The sent actions line under a player's bubble, no wider than the bubble. */
export const SENT_ACTIONS_LINE = 'ml-auto w-fit max-w-[85%] text-label text-muted-foreground';

/**
 * The Chat body of the narration panel: every turn in one virtualized list, the action as a bubble on the
 * right and the narration as a full-width block. Opens at the latest turn. `latestFooter` renders under the
 * latest turn's narration.
 */
export function ChatNarration({ parseAssistantMessage, liveTurnId, liveShows = NO_SHOWS, speakerColors, liveQuotes = null, latestFooter, actionsFor, playerActionsFor, onDeleteSceneImage, fadeUnderStrip = false, trayRef }: {
  parseAssistantMessage: (content: string) => string;
  /** The sent turn's id while it runs, before its narration is in the history. */
  liveTurnId?: string;
  /** The running reply's During AI Output images, until the reply lands. */
  liveShows?: readonly ScriptImageTell[];
  /** Each cast entity's quote color, by id. */
  speakerColors: SpeakerColors;
  /** The live turn's quotes read while it streams (Q72). */
  liveQuotes?: LiveQuotes | null;
  latestFooter?: React.ReactNode;
  /** The actions of one committed narration bubble. */
  actionsFor?: (turn: ChatBubbleTurn) => BubbleAction[];
  /** The actions of one player action bubble. */
  playerActionsFor?: (turn: ChatPlayerTurn) => BubbleAction[];
  /** Deletes one scene image of the named turn. */
  onDeleteSceneImage: (turnId: string, index: number) => void;
  /** Fades the turns out above the request status strip, which floats over the bottom. */
  fadeUnderStrip?: boolean;
  /** The Action List tray under the list; its growth never covers the end of the latest turn. */
  trayRef: React.RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation('play');
  const isRevealingNarration = useGameView('isRevealingNarration');
  const narrationSettled = useGameView('narrationSettled');
  const setUserPage = useGameViewSetter('userPage');
  const { currentPage, totalPages } = usePlayPage();
  const correctedReadings = useCorrectedReadings();
  const fullMessageHistory = usePlaythroughSlice('fullMessageHistory');
  const isWaitingForAI = usePlaythroughSlice('isWaitingForAI');
  const sceneImages = usePlaythroughSlice('sceneImages');
  const actionAttachments = usePlaythroughSlice('actionAttachments');
  const scriptTells = usePlaythroughSlice('scriptTells');
  const sentActions = usePlaythroughSlice('sentActions');
  const openLists = useGameView('openSentLists');
  const setOpenLists = useGameViewSetter('openSentLists');
  const toggleList = (id: string) => setOpenLists((open) => {
    const next = new Set(open);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const { revealSpec, showReasoning, characterMentions } = useSettings();
  const gameplayText = useGameplayText();
  const liveReasoning = useLiveReasoning();
  const revealOn = revealActive(revealSpec);
  const revealStyle = revealVars(revealSpec) as React.CSSProperties;

  const turns = useMemo(() => chatTurns(fullMessageHistory), [fullMessageHistory]);
  const turnsRef = useRef(turns);
  turnsRef.current = turns;
  const scroller = useRef<HTMLDivElement>(null);
  useEdgeFades(scroller);
  const virtualizer = useVirtualizer({
    count: turns.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ESTIMATED_TURN_PX,
    overscan: 3,
    // Keyed by index: a turn keeps its key while its narration arrives, so its measured size carries over.
    // A measure inside a ref callback cannot flush, and React warns on each one.
    useFlushSync: false,
  });
  // Native scroll anchoring corrects for turns in flow; a second correction would interrupt a wheel scroll.
  // An engine without it keeps the virtualizer's own correction.
  if (NATIVE_ANCHORING) virtualizer.shouldAdjustScrollPositionOnItemSizeChange = () => false;

  // The past turn the panels show at mount, so a switch from Pages opens on it; null follows the latest.
  const openTurn = useRef(currentPage < totalPages ? currentPage - 1 : null);
  // True while the open aim places the list, so the barrier drops its scrolls.
  const opening = useRef(false);

  // A game opens at the bottom, or with a past viewed turn on the reading line, re-aimed until it holds
  // while the turns above it measure.
  const gameKey = fullMessageHistory[1]?.content ?? null;
  useEffect(() => {
    if (gameKey === null) return;
    const target = openTurn.current;
    openTurn.current = null;
    let frame = 0;
    let tries = 0;
    let stable = 0;
    const aim = () => {
      const el = scroller.current;
      if (!el) { opening.current = false; return; }
      const index = target ?? turnsRef.current.length - 1;
      const turn = el.querySelector(`[data-index="${index}"]`);
      if (!turn) {
        stable = 0;
        virtualizer.scrollToIndex(index, { align: target === null ? 'end' : 'start' });
      } else {
        const max = el.scrollHeight - el.clientHeight;
        const offset = el.scrollTop + turn.getBoundingClientRect().top - el.getBoundingClientRect().top;
        const goal = target === null ? max : Math.min(max, Math.max(0, offset - el.clientHeight * READING_LINE));
        if (Math.abs(el.scrollTop - goal) < 2) stable += 1;
        else { stable = 0; el.scrollTop = goal; }
      }
      if (stable < 3 && ++tries < MAX_AIM_FRAMES) frame = requestAnimationFrame(aim);
      else opening.current = false;
    };
    opening.current = true;
    aim();
    return () => { cancelAnimationFrame(frame); opening.current = false; };
  }, [gameKey, virtualizer]);

  const items = virtualizer.getVirtualItems();
  const before = items.length ? items[0].start : 0;
  const after = items.length ? virtualizer.getTotalSize() - items[items.length - 1].end : 0;
  const lastIndex = turns.length - 1;
  const { pinnedIndex, showJump, newTextBelow, jumpToLatest, isProgrammaticScroll } = useChatPin({
    scroller, virtualizer, history: fullMessageHistory, gameKey, lastIndex,
  });
  // The barrier writes the same page state as the Pager: the latest turn follows (null), a past one pins.
  useReadingLine(scroller, {
    viewedIndex: currentPage - 1,
    latestIndex: lastIndex,
    onViewedTurn: (index) => setUserPage(index >= lastIndex ? null : index + 1),
    isProgrammaticScroll,
    isPlacing: () => opening.current,
  });
  const streaming = isWaitingForAI || isRevealingNarration;
  useKeepEndInView({
    scroller, tray: trayRef, lastIndex,
    canScroll: () => !streaming && currentPage === totalPages && !isProgrammaticScroll(),
  });

  return (
    <div className="relative flex min-h-0 flex-grow flex-col">
      <ScrollArea
        className="min-h-0 flex-grow"
        viewportRef={scroller}
        viewportProps={{ 'data-chat-scroller': '', className: cn('[container-type:size] [overflow-anchor:auto]', fadeUnderStrip ? NARRATION_FADE_UNDER_STRIP : NARRATION_FADE) }}
      >
        <div className="mx-auto max-w-3xl px-2">
          <div style={{ height: before, overflowAnchor: 'none' }} />
          {items.map((item) => {
            const turn = turns[item.index];
            const isLatest = item.index === lastIndex;
            const liveReveal = isLatest && isRevealingNarration && !!turn.narration;
            const reasoningLive = isLatest && !!liveReasoning.text;
            const reasoning = reasoningLive ? liveReasoning : turn.reasoning;
            const narrationText = liveReveal ? gameplayText : turn.narration ? parseAssistantMessage(turn.narration.content) : '';
            const { turnId } = turn;
            // A sent turn has no id in the history until its narration lands.
            const sentId = turn.narration ? turnId : isLatest ? liveTurnId : undefined;
            const record = turn.action !== null && sentId ? sentActions[sentId] : undefined;
            const sent = record?.entries.length ? record : undefined;
            // A turn sent without text draws no bubble: its sent list takes the bubble's place and menu.
            const lineOnly = !!sent && !turn.action?.trim();
            const triggers = turnCardTriggers(liveReveal, characterMentions, correctedReadings, speakerColors, turnId, narrationText, isLatest ? liveQuotes : null);
            const tells = placeTells(liveTurnTells(scriptTells, turnId ?? (isLatest ? liveTurnId : undefined), liveTurnId, liveShows));
            const images = (!liveReveal && turnId && sceneImages[turnId]) || [];
            // The card holds its actions while live, so its row can open in place once the narration settles.
            const narrationActions = (turn.narration && actionsFor?.({
              index: item.index, isLatest, live: false, hasImage: images.length > 0, text: narrationText,
            })) || [];
            const chromeHeld = liveReveal && !narrationSettled;
            // The turn is live from submit, before its narration exists, until the reveal ends.
            const playerActions = (turn.action !== null && playerActionsFor?.({
              index: item.index, live: isLatest && (liveReveal || (isWaitingForAI && !turn.narration)), text: turn.action,
            })) || [];
            return (
              <article
                key={item.key}
                data-index={item.index}
                ref={virtualizer.measureElement}
                aria-label={t(($) => $.play.turn, { number: item.index + 1 })}
                className="flow-root py-3"
                style={{
                  // The submitted turn fills the viewport, so the list is tall enough to pin its top. The unit
                  // follows the scroller in the same layout, so a resize never clamps the pinned offset.
                  minHeight: item.index === pinnedIndex ? '100cqh' : undefined,
                  // A streaming turn only grows at its end; an anchor inside it would drag the view along.
                  overflowAnchor: isLatest && streaming ? 'none' : undefined,
                }}
              >
                {turn.action !== null && !lineOnly && (
                  <BubbleMenu actions={playerActions}>
                    <div data-testid="player-action" className={`mb-3 ${PLAYER_ACTION_BUBBLE}`}>
                      <MarkdownRenderer text={turn.action} />
                    </div>
                  </BubbleMenu>
                )}
                {turn.action !== null && (
                  <AttachmentThumbs attachments={turnAttachments(actionAttachments, sentId)} className="mb-3 justify-end" />
                )}
                {sent && sentId && (
                  <BubbleMenu actions={lineOnly ? playerActions : []}>
                    <div data-testid="sent-actions-line" className={`mb-3 ${SENT_ACTIONS_LINE}`}>
                      <SentActionsFold sent={sent} open={openLists.has(sentId)} onToggle={() => toggleList(sentId)} />
                    </div>
                  </BubbleMenu>
                )}
                <ScriptImagesAbove images={tells.above} layout="chat" className="mb-3" />
                {(turn.narration || (showReasoning && reasoning?.text)) && (
                  <TurnCard actions={narrationActions} turnNumber={item.index + 1} live={chromeHeld} style={revealStyle}>
                    {showReasoning && reasoning?.text && (
                      <ReasoningBlock text={reasoning.text} ms={reasoning.ms} active={reasoningLive && liveReasoning.active} />
                    )}
                    {turn.narration && (
                      <div data-testid="narration">
                        <TurnNarration
                          turnId={turnId}
                          text={narrationText}
                          images={tells.inline}
                          live={liveReveal}
                          revealOn={revealOn}
                          triggers={triggers}
                        />
                      </div>
                    )}
                    {turnId && (
                      <ScenePlate
                        turnId={turnId}
                        images={images}
                        onDelete={(index) => onDeleteSceneImage(turnId, index)}
                        className="mt-2.5"
                      />
                    )}
                  </TurnCard>
                )}
                <ScriptTellLines tells={tells.below} layout="chat" className="mt-3" />
                {isLatest && latestFooter}
                {isLatest && <div aria-hidden className={NARRATION_END_SPACE} />}
                <div data-content-end />
              </article>
            );
          })}
          <div style={{ height: after, overflowAnchor: 'none' }} />
        </div>
      </ScrollArea>
      {showJump && (
        <button
          type="button"
          onClick={jumpToLatest}
          className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-meta shadow-md hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <ArrowDown className="h-4 w-4" aria-hidden />
          <span>{t(($) => $.play.chat.jumpToLatest)}</span>
          {streaming && newTextBelow && <span className="text-muted-foreground">· {t(($) => $.play.chat.newTextBelow)}</span>}
        </button>
      )}
    </div>
  );
}
