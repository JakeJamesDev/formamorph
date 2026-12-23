// The Middle panel's state-dependent slots. Each reads its own sources, so the game view passes the panel none of it.

import type { Ref } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Database } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tip } from '@/components/ui/tooltip';
import { useGameActions } from '@/contexts/GameActionsContext';
import { useGameData } from '@/contexts/GameDataContext';
import { useGameView } from '@/contexts/useGameViewSlice';
import { usePlayPage } from '@/contexts/usePlayView';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { formatList } from '@/i18n/formatLocale';
import { useDevRoute } from '@/lib/devRouter';

import { ActionListTray } from './ActionListTray';
import { DemoAIEntryLine } from './DemoAINotice';
import { LikePrompt } from './LikePrompt';
import { useLikePrompt } from './useLikePrompt';
import { ENGINE_CARD_COPY, StoryCard } from '../road/StoryCard';
import { MentionsStoryCard } from '../road/MentionsStoryCard';
import type { StoryCardState } from './useMiddleCards';

/** The context meter: the model's window against the prompt, the history and the reserved output. */
export function MemoryBar() {
  const { t } = useTranslation('play');
  const reading = useGameView('memoryReading');
  const historyLength = usePlaythroughSlice('fullMessageHistory').length;
  if (!reading) return null;
  const { promptTokens, trimmedLength, bandCounts, historyTokens, contextWindow, reserveTokens } = reading;
  // Token breakdown of the model's context window: prompt + history + reserved output vs the window.
  const windowTokens = contextWindow || 1;
  const outputTokens = reserveTokens;
  const usedTokens = promptTokens + historyTokens + outputTokens;
  const pct = (n: number) => (n / windowTokens) * 100;
  const usedPct = pct(usedTokens);
  const availableTokens = Math.max(0, windowTokens - usedTokens);
  const fillPct = Math.min(100, usedPct);
  const barColor =
    usedPct >= 90
      ? 'bg-destructive'
      : usedPct >= 70
        ? 'bg-warning'
        : 'bg-success';
  // The percent rounds as `toFixed(0)` does, then formats as a number.
  const tokensText = (tokens: number, percent: number) =>
    t(($) => $.play.gameView.contextWindow.tokens, { tokens, percent: Number(percent.toFixed(0)) });
  const row = (label: string, tokens: number) => (
    <div className="flex justify-between"><span>{label}</span><span>{tokensText(tokens, pct(tokens))}</span></div>
  );
  const turnParts = bandCounts ? [
    t(($) => $.play.gameView.contextWindow.turnsFull, { turns: bandCounts.turnsVerbatim }),
    t(($) => $.play.gameView.contextWindow.turnsSummarized, { turns: bandCounts.turnsBanded }),
    ...(bandCounts.turnsTotal - bandCounts.turnsVerbatim - bandCounts.turnsBanded > 0
      ? [t(($) => $.play.gameView.contextWindow.turnsDropped, { turns: bandCounts.turnsTotal - bandCounts.turnsVerbatim - bandCounts.turnsBanded })]
      : []),
    ...(bandCounts.turnsRelevanceDropped > 0
      ? [t(($) => $.play.gameView.contextWindow.turnsByRelevance, { turns: bandCounts.turnsRelevanceDropped })]
      : []),
    ...(bandCounts.turnsRehydrated > 0
      ? [t(($) => $.play.gameView.contextWindow.turnsRecalled, { turns: bandCounts.turnsRehydrated })]
      : []),
  ] : [];
  return (
    <div className="flex items-center gap-2 mb-1">
      <Popover>
        <Tip tip={t(($) => $.play.gameView.contextWindow.tip)}>
          <PopoverTrigger asChild>
            <button className="text-muted-foreground hover:text-foreground">
              <Database className="h-4 w-4" />
            </button>
          </PopoverTrigger>
        </Tip>
        <PopoverContent align="start" className="w-64 text-meta space-y-1">
          <div className="font-semibold">{t(($) => $.play.gameView.contextWindow.heading, { tokens: windowTokens })}</div>
          {row(t(($) => $.play.gameView.contextWindow.prompt), promptTokens)}
          {row(t(($) => $.play.gameView.contextWindow.history), historyTokens)}
          {bandCounts && (
            <div className="pl-3 text-muted-foreground space-y-0.5">
              {row(t(($) => $.play.gameView.contextWindow.summaries), bandCounts.bandTokens)}
              {/* TODO(rehydration): restore when rehydration is re-enabled — it is disabled in
                  turnBanding.ts (drove the charged-scene freeze), so this row is always 0. */}
              {/* {row("Rehydrated", bandCounts.rehydratedTokens)} */}
            </div>
          )}
          {row(t(($) => $.play.gameView.contextWindow.reservedOutput), outputTokens)}
          <div className="flex justify-between font-medium"><span>{t(($) => $.play.gameView.contextWindow.available)}</span><span>{tokensText(availableTokens, Math.max(0, 100 - usedPct))}</span></div>
          {bandCounts ? (
            // Banding keeps every turn — verbatim or folded into the digest band — so frame it as
            // "full vs digested", not "kept vs lost". Dropped only shows if a turn truly fell off.
            <div className="flex justify-between">
              <span>{t(($) => $.play.gameView.contextWindow.turns)}</span>
              <span>{t(($) => $.play.gameView.contextWindow.turnsBreakdown, { total: bandCounts.turnsTotal, parts: formatList(turnParts, 'unit') })}</span>
            </div>
          ) : (
            <div className="flex justify-between">
              <span>{t(($) => $.play.gameView.contextWindow.turnsKept)}</span>
              <span>{t(($) => $.play.gameView.contextWindow.turnsKeptValue, { kept: Math.floor(trimmedLength / 2), total: Math.floor(historyLength / 2) })}</span>
            </div>
          )}
        </PopoverContent>
      </Popover>
      <div className="flex-grow h-2 rounded-full bg-muted/70 overflow-hidden">
        <div
          className={`h-full ${barColor} transition-all`}
          style={{ width: `${fillPct}%` }}
        />
      </div>
    </div>
  );
}

/** The once-only in-game like prompt. */
export function LikePromptSlot() {
  const { worldId, worldOverview } = useGameData();
  const committedTurns = useGameView('committedTurns');
  const history = usePlaythroughSlice('fullMessageHistory');
  const likeAsk = useLikePrompt(worldId ? String(worldId) : null, committedTurns, history);
  const devRoute = useDevRoute();
  // DEV dev-router: `#dev?modal=likePrompt` asks about a canned listing, because a dev world has no
  // listing and the card's answer comes from the server. Tree-shaken in prod.
  const devLikePrompt = import.meta.env.DEV && devRoute?.modal === 'likePrompt';
  return (
    <LikePrompt
      listingId={devLikePrompt ? 'dev-listing' : likeAsk.listingId}
      worldName={worldOverview.name}
      onClosed={likeAsk.closed}
      readListing={devLikePrompt
        ? async () => ({ status: 'ok' as const, liked: false, ownListing: false, anonymousLikes: true })
        : undefined}
      className="w-full max-w-xl"
    />
  );
}

/** The AI's offer to move the player. */
export function LocationOffer() {
  const { t } = useTranslation('play');
  const suggestedLocation = useGameView('suggestedLocation');
  const { goToSuggestedLocation, dismissSuggestedLocation } = useGameActions().clockPanel;
  if (!suggestedLocation) return null;
  return (
    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-30 flex items-center justify-center gap-2 whitespace-nowrap rounded-md border bg-background px-3 py-2 text-label shadow-lg">
      <span>
        <Trans t={t} i18nKey={($) => $.play.gameView.locationOffer.moveTo} components={{ place: <b>{suggestedLocation.name}</b> }} />
      </span>
      <Button size="sm" onClick={goToSuggestedLocation}>
        {t(($) => $.play.gameView.locationOffer.go)}
      </Button>
      <Button size="sm" variant="ghost" onClick={dismissSuggestedLocation}>
        {t(($) => $.play.gameView.locationOffer.dismiss)}
      </Button>
    </div>
  );
}

/** The Action List tray above the action box. */
export function ActionTray({ trayRef }: { trayRef?: Ref<HTMLElement> }) {
  const actionList = usePlaythroughSlice('actionList');
  const isWaitingForAI = usePlaythroughSlice('isWaitingForAI');
  const listBusy = useGameView('listBusy');
  const { isViewingPast } = usePlayPage();
  const { undoNewestAction, cancelSkill, toggleActionHidden } = useGameActions().clockPanel;
  return (
    <ActionListTray
      ref={trayRef}
      entries={actionList}
      disabled={isWaitingForAI || isViewingPast || !!listBusy}
      onUndo={undoNewestAction}
      onCancel={cancelSkill}
      onToggleHidden={toggleActionHidden}
    />
  );
}

/** The Demo AI entry line at the top of the narration area. */
export function EntryLineSlot({ due }: { due: boolean }) {
  return due ? <DemoAIEntryLine /> : null;
}

/** The one story card on screen, or none. `hidden` shows none while its state stays with the caller. */
export function StoryCardSlot({ cards, onOpenRoadScene, hidden = false }: { cards: StoryCardState; onOpenRoadScene: (scene: 'engine' | 'demo') => void; hidden?: boolean }) {
  const { demo, engine, mentions } = cards;
  const devRoute = useDevRoute();
  // DEV dev-router: the story card `modal=storyCard&tab=…` forces, whatever the counts say.
  const devStoryCard = import.meta.env.DEV && devRoute?.modal === 'storyCard'
    // eslint-disable-next-line i18next/no-literal-string -- dev route tab ids, not text
    ? (devRoute.tab === 'engine' || devRoute.tab === 'mentions' || devRoute.tab === 'mentionsAsk' || devRoute.tab === 'mentionsPreview' ? devRoute.tab : 'demo')
    : null;
  if (hidden) return null;
  if (engine.showing || devStoryCard === 'engine') {
    return <StoryCard className="my-4" testId="engine-story-card" {...ENGINE_CARD_COPY} onNotNow={engine.dismiss} onAction={() => { engine.dismiss(); onOpenRoadScene('engine'); }} />;
  }
  if (demo.showing || devStoryCard === 'demo') {
    return <StoryCard className="my-4" onNotNow={demo.dismiss} onAction={() => { demo.dismiss(); onOpenRoadScene('demo'); }} />;
  }
  if (devStoryCard === 'mentionsAsk') {
    return <MentionsStoryCard className="my-4" accepted asking onTurnOn={() => {}} onNotNow={() => {}} onAnswer={() => {}} />;
  }
  if (devStoryCard === 'mentionsPreview') {
    return <MentionsStoryCard className="my-4" accepted={false} previewOpen onTurnOn={() => {}} onNotNow={() => {}} />;
  }
  if (mentions.showing || devStoryCard === 'mentions') {
    return <MentionsStoryCard className="my-4" accepted={mentions.accepted} onTurnOn={mentions.accept} onNotNow={mentions.dismiss} asking={mentions.asking} onAnswer={mentions.answer} />;
  }
  return null;
}
