import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useSettings } from '@/contexts/SettingsContext';
import {
  cardDue, cardGapPassed, countsAsCardTurn, engineCardDue, engineOfferAvailable, likePromptTakesSlot, mentionsCardDue,
  mentionsOfferAvailable, offerAvailable,
} from '@/lib/firstTimeFlow';
import {
  cardGapTurnCount, recordCardGapTurn, startCardGap,
  demoAITurnCount, engineTurnCount, isDemoAICardSeen, isEngineCardSeen, isMentionsCardSeen, markDemoAICardSeen, markEngineCardSeen,
  markMentionsCardSeen, markMentionsOfferAccepted, mentionsTurnCount, recordDemoAITurn, recordEngineTurn, recordMentionsTurn,
} from '@/lib/firstTimeFlowStore';
import { sendFunnelStep, type FunnelStep } from '@/lib/funnel';
import type { HostedSnapshot } from '@/lib/hostedAi/hostedSession';
import { PATREON_OFFERS_ENABLED } from '@/lib/featureFlags';
import { HOSTED_AI_AVAILABLE } from '@/lib/hostedAi/hostedUrls';
import { useCharacterMentionsState } from '@/lib/coref/characterMentionsApp';
import { useContributeAsk } from '@/lib/coref/useContributeAsk';
import { useContributeAccess } from '@/lib/coref/useContributeAccess';
import { isEnglishLanguage } from '@/lib/languages';
import { flairTier } from '@/lib/supporterFlair';
import { useVramClass } from '@/lib/vramClass';

/** A known tier or a preset state that holds a pledge. Anything else, an unread state included, counts as no pledge. */
export function isPledged({ hosted, presetState }: HostedSnapshot): boolean {
  return flairTier(hosted?.tier ? { tier: hosted.tier } : null) !== null
    || presetState === 'ready' || presetState === 'warned' || presetState === 'exhausted' || presetState === 'unconfirmed';
}

function useOfferFacts() {
  const { narrationIsDemoAI, hostedAi } = useSettings();
  return { onCardAI: narrationIsDemoAI, pledged: isPledged(hostedAi), hostedAvailable: PATREON_OFFERS_ENABLED && HOSTED_AI_AVAILABLE };
}

export function useDemoAIOfferAvailable(): boolean {
  return offerAvailable(useOfferFacts());
}

export interface CommittedTurn {
  narrationIsDemoAI: boolean;
  narrationIsBuiltInEngine: boolean;
  isOpeningTurn: boolean;
  isNewTurn: boolean;
}

interface CardTurnCounts { demoAI: number; engine: number; mentions: number }

const cardTurnListeners = new Set<() => void>();
let cardTurnSnapshot: CardTurnCounts | null = null;

const readCardTurnCounts = (): CardTurnCounts => {
  const next = { demoAI: demoAITurnCount(), engine: engineTurnCount(), mentions: mentionsTurnCount() };
  const held = cardTurnSnapshot;
  if (held && held.demoAI === next.demoAI && held.engine === next.engine && held.mentions === next.mentions) return held;
  cardTurnSnapshot = next;
  return next;
};

const subscribeCardTurns = (listener: () => void) => {
  cardTurnListeners.add(listener);
  return () => { cardTurnListeners.delete(listener); };
};

const notifyCardTurns = () => { for (const listener of [...cardTurnListeners]) listener(); };

/** Starts the gap the next offer waits for: an offer shows now. */
function takeCardGap(): void {
  startCardGap();
  notifyCardTurns();
}

const readCardGapOpen = () => cardGapPassed(cardGapTurnCount());
const useCardGapOpen = (): boolean => useSyncExternalStore(subscribeCardTurns, readCardGapOpen);

/** Adds a committed turn to each card it counts for, and to the gap between offers. */
export function countCardTurn({ narrationIsDemoAI, narrationIsBuiltInEngine, isOpeningTurn, isNewTurn }: CommittedTurn): void {
  const turn = { isOpeningTurn, isNewTurn };
  if (countsAsCardTurn({ ...turn, onCardAI: narrationIsDemoAI, cardSeen: isDemoAICardSeen() })) recordDemoAITurn();
  if (countsAsCardTurn({ ...turn, onCardAI: narrationIsBuiltInEngine, cardSeen: isEngineCardSeen() })) recordEngineTurn();
  // Character Mentions counts turns on any AI.
  if (countsAsCardTurn({ ...turn, onCardAI: true, cardSeen: isMentionsCardSeen() })) recordMentionsTurn();
  if (!isOpeningTurn && isNewTurn) recordCardGapTurn();
  notifyCardTurns();
}

/** Every card's turn count, and the call that adds a committed turn; a reader renders when a turn adds to a count. */
export function useCardTurnCounts(): CardTurnCounts & { countTurn: typeof countCardTurn } {
  const counts = useSyncExternalStore(subscribeCardTurns, readCardTurnCounts);
  return useMemo(() => ({ ...counts, countTurn: countCardTurn }), [counts]);
}

interface CardTurn {
  turnCount: number;
  settled: boolean;
  /** Another card holds the one card slot; this card waits for a settled turn after it lets go. */
  yieldTo?: boolean;
}

interface EarnedCardInputs extends CardTurn {
  due: boolean;
  available: boolean;
  markSeen: () => void;
  /** The funnel step of the first show; none for a card outside the Formamorph AI funnel. */
  step?: FunnelStep;
}

/**
 * Shows the card once `due` holds on a settled turn past the gap, writing its seen record and funnel step on that
 * first show. A card that yields waits for a later turn than the last one it yielded on. `claimed` holds from the settled
 * turn the card is due while it shows, so another card can yield to it.
 */
function useEarnedCard({ due, available, turnCount, settled, yieldTo = false, markSeen, step }: EarnedCardInputs) {
  const [earned, setEarned] = useState(false);
  const [yieldedAt, setYieldedAt] = useState<number | null>(null);
  useEffect(() => {
    if (yieldTo) setYieldedAt(turnCount);
  }, [yieldTo, turnCount]);
  const gapOpen = useCardGapOpen();
  const dueNow = due && gapOpen && !yieldTo && yieldedAt !== turnCount;
  useEffect(() => {
    if (!settled || !dueNow) return;
    markSeen();
    takeCardGap();
    if (step) sendFunnelStep(step);
    setEarned(true);
  }, [settled, dueNow, markSeen, step]);

  const dismiss = useCallback(() => setEarned(false), []);
  const showing = earned && available;
  return { showing, claimed: showing || (settled && dueNow), dismiss };
}

/**
 * Whether the Demo AI card shows in this game view. The first show writes the seen record, so a reload or a later
 * game never brings it back. `settled` holds the card until the turn on screen has finished.
 */
export function useDemoAIStoryCard(turn: CardTurn) {
  const facts = useOfferFacts();
  return useEarnedCard({
    ...turn,
    due: cardDue({ ...facts, turnCount: turn.turnCount, cardSeen: isDemoAICardSeen() }),
    available: offerAvailable(facts),
    markSeen: markDemoAICardSeen,
    step: 'demo_offer_shown',
  });
}

function useEngineOfferFacts() {
  const { narrationIsBuiltInEngine, hostedAi } = useSettings();
  const vramClass = useVramClass({ enabled: narrationIsBuiltInEngine });
  return { onCardAI: narrationIsBuiltInEngine, vramClass, pledged: isPledged(hostedAi), hostedAvailable: PATREON_OFFERS_ENABLED && HOSTED_AI_AVAILABLE };
}

/** The built-in engine card, on the same terms as `useDemoAIStoryCard` with its own count and records. */
export function useEngineStoryCard(turn: CardTurn) {
  const facts = useEngineOfferFacts();
  return useEarnedCard({
    ...turn,
    due: engineCardDue({ ...facts, turnCount: turn.turnCount, cardSeen: isEngineCardSeen() }),
    available: engineOfferAvailable(facts),
    markSeen: markEngineCardSeen,
    step: 'engine_offer_shown',
  });
}

/** The Character Mentions card (Q52). After Turn On it stays to show the download until the model is ready. */
export function useMentionsStoryCard(turn: CardTurn) {
  const { characterMentions: enabled, setCharacterMentions, language, contributeCorrections, setContributeCorrections } = useSettings();
  const english = isEnglishLanguage(language);
  const { status } = useCharacterMentionsState();
  const [accepted, setAccepted] = useState(false);

  const card = useEarnedCard({
    ...turn,
    due: mentionsCardDue({ english, enabled, turnCount: turn.turnCount, cardSeen: isMentionsCardSeen() }),
    available: mentionsOfferAvailable({ english, enabled }) || accepted,
    markSeen: markMentionsCardSeen,
  });

  const accept = useCallback(() => {
    markMentionsOfferAccepted();
    setAccepted(true);
    setCharacterMentions(true);
  }, [setCharacterMentions]);

  // After Turn On, a signed-in, attested player is asked Contribute Corrections once (Q64).
  const ask = useContributeAsk(contributeCorrections, setContributeCorrections, useContributeAccess());
  const asking = accepted && ask.asks;
  const { answer } = ask;

  // Ready once answered, or turned off again in Settings, ends the download view.
  const finished = accepted && ((status === 'ready' && !asking) || !enabled || !english);
  return { showing: card.showing && !finished, claimed: card.claimed && !finished, accepted, accept, dismiss: card.dismiss, asking, answer };
}

/** The like prompt's candidate, from `useLikePrompt`. */
interface LikeCandidate {
  listingId: string | null;
  closed: () => void;
  /** The world on screen. */
  worldId: string | null;
  /** Whether the playthrough on screen has the turns that the prompt needs. */
  longEnough: () => boolean;
}

/**
 * The game view's story cards and the like prompt, one on screen at a time and each a gap apart. On one turn a
 * Formamorph AI card goes first, then the Character Mentions card, then the like prompt; the offer on screen
 * keeps the slot until it closes.
 */
export function useStoryCards({ turns, settled, running, like }: {
  turns: CardTurnCounts;
  settled: boolean;
  running: boolean;
  like: LikeCandidate;
}) {
  // The mentions card's slot as of the last commit.
  const [mentionsOpen, setMentionsOpen] = useState(false);
  // The listing whose prompt holds the slot, and the world it is about.
  const [likeOffer, setLikeOffer] = useState<{ listingId: string; worldId: string | null } | null>(null);
  const taken = likeOffer !== null;
  const { listingId, closed, worldId, longEnough } = like;
  // A loaded save takes the prompt down. A regenerate drops a turn for a moment, so the turns count only once settled.
  const tooShort = useMemo(() => taken && settled && !longEnough(), [taken, settled, longEnough]);
  if (likeOffer && (likeOffer.worldId !== worldId || tooShort)) setLikeOffer(null);
  const demo = useDemoAIStoryCard({ turnCount: turns.demoAI, settled, yieldTo: mentionsOpen || taken });
  const engine = useEngineStoryCard({ turnCount: turns.engine, settled, yieldTo: mentionsOpen || taken });
  const mentions = useMentionsStoryCard({ turnCount: turns.mentions, settled, yieldTo: demo.claimed || engine.claimed || taken });
  useEffect(() => setMentionsOpen(mentions.showing), [mentions.showing]);

  // The prompt arrives only as a turn settles, as a card does: an answer that comes later waits for the next one.
  const cardHolds = demo.claimed || engine.claimed || mentions.claimed;
  const ranRef = useRef(false);
  useEffect(() => {
    if (running) ranRef.current = true;
  }, [running]);
  useEffect(() => {
    if (!settled || !ranRef.current) return;
    ranRef.current = false;
    if (!listingId || !likePromptTakesSlot({ turnsSinceCard: cardGapTurnCount(), cardHolds })) return;
    takeCardGap();
    setLikeOffer({ listingId, worldId });
  }, [settled, listingId, cardHolds, worldId]);

  const close = useCallback(() => {
    setLikeOffer(null);
    closed();
  }, [closed]);

  return {
    demo, engine, mentions,
    like: { listingId: likeOffer?.listingId ?? null, close },
  };
}
