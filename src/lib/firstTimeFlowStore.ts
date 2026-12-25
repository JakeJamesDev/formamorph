/** Per-device First-Time Flow records. Each stays out of the world and save exports. */
const FIRST_RUN_STEP_SEEN_KEY = 'FORMAMORPH_firstRunStepSeen';
const DEMO_AI_TURN_COUNT_KEY = 'FORMAMORPH_demoAITurnCount';
const DEMO_AI_CARD_SEEN_KEY = 'FORMAMORPH_demoAICardSeen';

function isSet(key: string): boolean {
  try { return localStorage.getItem(key) !== null; } catch { return false; }
}

function mark(key: string): void {
  try { localStorage.setItem(key, '1'); } catch { /* private mode: the record stays unset */ }
}

export const isFirstRunStepSeen = (): boolean => isSet(FIRST_RUN_STEP_SEEN_KEY);
export const markFirstRunStepSeen = (): void => mark(FIRST_RUN_STEP_SEEN_KEY);

const SEMANTIC_MODEL_TOLD_KEY = 'FORMAMORPH_semanticModelTold';

/** The player saw what the Semantic Model is for. Until then only a request of the player downloads it. */
export const isSemanticModelTold = (): boolean => isSet(SEMANTIC_MODEL_TOLD_KEY);
export const markSemanticModelTold = (): void => mark(SEMANTIC_MODEL_TOLD_KEY);

const PATREON_PAGE_OPENED_KEY = 'FORMAMORPH_patreonPageOpened';

/** This device opened the Patreon page from the support checklist. */
export const isPatreonPageOpened = (): boolean => isSet(PATREON_PAGE_OPENED_KEY);
export const markPatreonPageOpened = (): void => mark(PATREON_PAGE_OPENED_KEY);

// eslint-disable-next-line no-restricted-syntax -- storage key prefix
const FUNNEL_SENT_PREFIX = 'FORMAMORPH_funnelSent_';

/** This device already reported the funnel step. */
export const isFunnelStepSent = (step: string): boolean => isSet(FUNNEL_SENT_PREFIX + step);
export const markFunnelStepSent = (step: string): void => mark(FUNNEL_SENT_PREFIX + step);

const SETUP_LEAD_SEEN_KEY = 'FORMAMORPH_setupLeadSeen';

/** The AI setup lead showed on this device. */
export const isSetupLeadSeen = (): boolean => isSet(SETUP_LEAD_SEEN_KEY);
export const markSetupLeadSeen = (): void => mark(SETUP_LEAD_SEEN_KEY);

export const isDemoAICardSeen = (): boolean => isSet(DEMO_AI_CARD_SEEN_KEY);
export const markDemoAICardSeen = (): void => mark(DEMO_AI_CARD_SEEN_KEY);

/** Zero with no record. */
function turnCount(key: string): number {
  try {
    const count = Number(localStorage.getItem(key));
    return Number.isInteger(count) && count > 0 ? count : 0;
  } catch {
    return 0;
  }
}

/** Adds one turn and returns the new count. */
function recordTurn(key: string): number {
  const count = turnCount(key) + 1;
  try {
    localStorage.setItem(key, String(count));
  } catch { /* private mode: the count stays where it is */ }
  return count;
}

export const demoAITurnCount = (): number => turnCount(DEMO_AI_TURN_COUNT_KEY);
export const recordDemoAITurn = (): number => recordTurn(DEMO_AI_TURN_COUNT_KEY);

const ENGINE_TURN_COUNT_KEY = 'FORMAMORPH_engineTurnCount';
const ENGINE_CARD_SEEN_KEY = 'FORMAMORPH_engineCardSeen';

/** The built-in engine card's records, apart from the Demo AI card's. */
export const engineTurnCount = (): number => turnCount(ENGINE_TURN_COUNT_KEY);
export const recordEngineTurn = (): number => recordTurn(ENGINE_TURN_COUNT_KEY);
export const isEngineCardSeen = (): boolean => isSet(ENGINE_CARD_SEEN_KEY);
export const markEngineCardSeen = (): void => mark(ENGINE_CARD_SEEN_KEY);

const MENTIONS_TURN_COUNT_KEY = 'FORMAMORPH_mentionsTurnCount';
const MENTIONS_CARD_SEEN_KEY = 'FORMAMORPH_mentionsCardSeen';
const MENTIONS_OFFER_ACCEPTED_KEY = 'FORMAMORPH_mentionsOfferAccepted';

/** The Character Mentions card's records. They stay on the device; the card sends no funnel step. */
export const mentionsTurnCount = (): number => turnCount(MENTIONS_TURN_COUNT_KEY);
export const recordMentionsTurn = (): number => recordTurn(MENTIONS_TURN_COUNT_KEY);
export const isMentionsCardSeen = (): boolean => isSet(MENTIONS_CARD_SEEN_KEY);
export const markMentionsCardSeen = (): void => mark(MENTIONS_CARD_SEEN_KEY);
export const isMentionsOfferAccepted = (): boolean => isSet(MENTIONS_OFFER_ACCEPTED_KEY);
export const markMentionsOfferAccepted = (): void => mark(MENTIONS_OFFER_ACCEPTED_KEY);

const CARD_GAP_TURN_COUNT_KEY = 'FORMAMORPH_cardGapTurnCount';

/** Player turns since a story card or the like prompt last showed; null with no record. */
export const cardGapTurnCount = (): number | null => (isSet(CARD_GAP_TURN_COUNT_KEY) ? turnCount(CARD_GAP_TURN_COUNT_KEY) : null);
export function startCardGap(): void {
  try { localStorage.setItem(CARD_GAP_TURN_COUNT_KEY, '0'); } catch { /* private mode: the record stays unset */ }
}
export function recordCardGapTurn(): void {
  if (isSet(CARD_GAP_TURN_COUNT_KEY)) recordTurn(CARD_GAP_TURN_COUNT_KEY);
}

// eslint-disable-next-line no-restricted-syntax -- storage key prefix
const CONTRIBUTE_ASKED_PREFIX = 'FORMAMORPH_contributeAsked_';

/** This account answered the Contribute Corrections question on this device (Q64, Q69). */
export const isContributeAsked = (accountId: string): boolean => isSet(CONTRIBUTE_ASKED_PREFIX + accountId);
export const markContributeAsked = (accountId: string): void => mark(CONTRIBUTE_ASKED_PREFIX + accountId);

const WHATS_NEW_SEEN_VERSION_KEY = 'FORMAMORPH_whatsNewSeenVersion';

/** The last version for which What's New opened on this device; null with no record. */
export function whatsNewSeenVersion(): string | null {
  try { return localStorage.getItem(WHATS_NEW_SEEN_VERSION_KEY); } catch { return null; }
}
export function markWhatsNewSeen(version: string): void {
  try { localStorage.setItem(WHATS_NEW_SEEN_VERSION_KEY, version); } catch { /* private mode: the record stays unset */ }
}
