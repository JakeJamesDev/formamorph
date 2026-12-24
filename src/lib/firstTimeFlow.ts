/**
 * What the First-Time Flow shows next, answered from plain facts. Callers read the facts and render the answer.
 */

import type { DownloadPhase } from '@/lib/downloads/downloads';
import type { VramClass } from '@/lib/vramClass';
import { compareReleaseVersions, isPatchRelease, summaryVersion } from '@/lib/whatsNew/releaseKind';

/** Player actions on the Demo AI before the card is due. */
const DEMO_AI_CARD_TURNS = 5;

export interface FirstRunFacts {
  /** The intro-seen record existed when the app launched, so a replay or the intro's own end can't change this. */
  introSeenAtLaunch: boolean;
  firstRunStepSeen: boolean;
}

export function firstRunStepDue({ introSeenAtLaunch, firstRunStepSeen }: FirstRunFacts): boolean {
  return !introSeenAtLaunch && !firstRunStepSeen;
}

/** Where first-time setup starts: with the choice of an AI model, or with the world alone. */
export type SetupStart = 'ai' | 'world';

/** Null while the engine's state is unknown. `usesEngine`: the Built-In Engine is the active AI. */
export function setupStart({ usesEngine, reachable }: { usesEngine: boolean; reachable: boolean | null }): SetupStart | null {
  if (!usesEngine) return 'world';
  if (reachable === null) return null;
  return reachable ? 'world' : 'ai';
}

export interface EntryLineFacts {
  narrationIsDemoAI: boolean;
  demoAISeen: boolean;
  /** The AI setup gate is due on this entry; null while reachability is unknown. */
  aiGateDue: boolean | null;
}

/** The line waits for the gate, and a gate that takes the entry leaves it for the next one. */
export function entryLineDue({ narrationIsDemoAI, demoAISeen, aiGateDue }: EntryLineFacts): boolean {
  return narrationIsDemoAI && !demoAISeen && aiGateDue === false;
}

/** Player actions on the built-in engine before its card is due. */
const ENGINE_CARD_TURNS = 10;

/** A committed turn as one card sees it. Each card has its own count and seen record. */
export interface CardTurnFacts {
  /** Narration runs on the AI this card offers an upgrade from: the Demo AI or the built-in engine. */
  onCardAI: boolean;
  isOpeningTurn: boolean;
  /** The commit adds a turn; false for a regenerate, which replaces one, and a canned test turn. */
  isNewTurn: boolean;
  cardSeen: boolean;
}

/** Whether a committed turn adds to a card's count: only one that follows a player action. The offer gates the card, not the count. */
export function countsAsCardTurn({ onCardAI, isOpeningTurn, isNewTurn, cardSeen }: CardTurnFacts): boolean {
  return onCardAI && !isOpeningTurn && isNewTurn && !cardSeen;
}

export interface OfferFacts {
  /** Narration runs on the AI this offer upgrades from: the Demo AI or the built-in engine. */
  onCardAI: boolean;
  /** The player's pledge already includes Formamorph AI. */
  pledged: boolean;
  /** This build has a hosted URL and community accounts. */
  hostedAvailable: boolean;
}

/** Whether this player can be offered the levels: a card, and on the Demo AI also See Levels in its longer dialog. */
export function offerAvailable({ onCardAI, pledged, hostedAvailable }: OfferFacts): boolean {
  return onCardAI && hostedAvailable && !pledged;
}

export interface EngineOfferFacts extends OfferFacts {
  vramClass: VramClass;
}

export function engineOfferAvailable({ vramClass, ...offer }: EngineOfferFacts): boolean {
  return offerAvailable(offer) && vramClass === 'low';
}

interface CardProgress {
  turnCount: number;
  cardSeen: boolean;
}

export type CardFacts = OfferFacts & CardProgress;
export type EngineCardFacts = EngineOfferFacts & CardProgress;

const earned = (available: boolean, { turnCount, cardSeen }: CardProgress, dueTurns: number): boolean =>
  available && !cardSeen && turnCount >= dueTurns;

export function cardDue(facts: CardFacts): boolean {
  return earned(offerAvailable(facts), facts, DEMO_AI_CARD_TURNS);
}

export function engineCardDue(facts: EngineCardFacts): boolean {
  return earned(engineOfferAvailable(facts), facts, ENGINE_CARD_TURNS);
}

/** New player turns on any AI before the Character Mentions card is due (Q52). */
const MENTIONS_CARD_TURNS = 3;

export interface MentionsOfferFacts {
  /** AI Language is English. */
  english: boolean;
  /** Character Mentions is already on. */
  enabled: boolean;
}

export function mentionsOfferAvailable({ english, enabled }: MentionsOfferFacts): boolean {
  return english && !enabled;
}

export type MentionsCardFacts = MentionsOfferFacts & CardProgress;

export function mentionsCardDue(facts: MentionsCardFacts): boolean {
  return earned(mentionsOfferAvailable(facts), facts, MENTIONS_CARD_TURNS);
}

/** Player turns between two offers: a story card or the like prompt. */
const CARD_GAP_TURNS = 5;

/** `turnsSinceCard` is null on a device where no offer showed yet. */
export function cardGapPassed(turnsSinceCard: number | null): boolean {
  return turnsSinceCard === null || turnsSinceCard >= CARD_GAP_TURNS;
}

/** The like prompt is last in line: it takes the slot only past the gap, when no card holds or claims it. */
export function likePromptTakesSlot({ turnsSinceCard, cardHolds }: { turnsSinceCard: number | null; cardHolds: boolean }): boolean {
  return !cardHolds && cardGapPassed(turnsSinceCard);
}

export interface AiSetupFacts {
  vramClass: VramClass;
  hostedAvailable: boolean;
  /** The player's pledge already includes Formamorph AI. */
  pledged: boolean;
}

export function aiSetupLeadsWithHostedAi({ vramClass, hostedAvailable, pledged }: AiSetupFacts): boolean {
  return hostedAvailable && !pledged && vramClass === 'low';
}

export interface WhatsNewFacts {
  introSeenAtLaunch: boolean;
  /** The last version for which What's New opened; null with no record. */
  seenVersion: string | null;
  installedVersion: string;
  /** Dev builds never open What's New by themselves. */
  devBuild: boolean;
}

/**
 * A fresh install never opens it; a missing record on an existing install does. A Patch Release opens it only
 * for a player who has not seen its Feature Release.
 */
export function whatsNewDue({ introSeenAtLaunch, seenVersion, installedVersion, devBuild }: WhatsNewFacts): boolean {
  if (devBuild || !introSeenAtLaunch || seenVersion === installedVersion) return false;
  if (seenVersion === null || !isPatchRelease(installedVersion)) return true;
  return compareReleaseVersions(seenVersion, summaryVersion(installedVersion)) < 0;
}

/** A Patch Release that stays closed still moves the record up to itself, never down. */
export function whatsNewRecordOnly(facts: WhatsNewFacts): boolean {
  const { introSeenAtLaunch, seenVersion, installedVersion, devBuild } = facts;
  if (devBuild || !introSeenAtLaunch || seenVersion === null || whatsNewDue(facts)) return false;
  return compareReleaseVersions(seenVersion, installedVersion) < 0;
}

/** An automatic download of the Semantic Model waits until the player was told of it, and runs only for a setting that uses it. */
export function semanticDownloadMayStart({ told, needed, onDevice }: { told: boolean; needed: boolean; onDevice: boolean }): boolean {
  return told && needed && !onDevice;
}

export interface SemanticNoticeFacts {
  introSeenAtLaunch: boolean;
  /** Setup or this notice already told the player about the Semantic Model. */
  told: boolean;
  /** A game setting uses the model. */
  needed: boolean;
  /** What the device holds; null until it is read this launch. */
  phase: DownloadPhase | null;
}

/** An existing player hears once about a model that their stories use and do not have. Null while the device decides it. */
export function semanticNoticeDue({ introSeenAtLaunch, told, needed, phase }: SemanticNoticeFacts): boolean | null {
  if (!introSeenAtLaunch || told || !needed) return false;
  return phase && (phase === 'absent' || phase === 'failed');
}
