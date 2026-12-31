import { emptyGameView, type GameViewState, type GameViewStore } from '@/lib/gameViewState';
import { createRunControl, type RunControl } from './runControl';

/** How long a value lasts: as long as the mounted game, one loaded play, or one turn. */
export type ViewLifetime = 'session' | 'play' | 'turn';

export type ViewValueLifetimes = Record<keyof GameViewState, ViewLifetime>;
export type RunHandleLifetimes = Record<keyof RunControl, ViewLifetime>;

// A value its own writer keeps current is session: a clear would leave it empty until its source changes.
const viewLifetimes: ViewValueLifetimes = {
  // Counters: late work compares against them.
  saveLoads: 'session', committedTurns: 'session', landedTurns: 'session', commandRunId: 'session',
  activeTab: 'session',
  // The load sets it before it ends the old play.
  idsPending: 'session',
  playerLookStats: 'session', viewEntityStatEnabled: 'session', viewEntityLookTraits: 'session', ambientSound: 'session',
  ttsPosition: 'session', ttsDuration: 'session', ttsPaused: 'session', ttsEnded: 'session', ttsActiveSentenceIndex: 'session',
  ttsSentenceTexts: 'session', voiceLoaded: 'session', voiceGenerating: 'session', voiceProgress: 'session',
  listBusy: 'session', passesRunning: 'session', aiGateDue: 'session', bodyPicks: 'session', mentionPickBase: 'session',
  memoryReading: 'session', shownRightTab: 'session', dotsWatching: 'session',
  // No writer in the app.
  isFlashing: 'session',
  entityImageIndex: 'play', locationImageIndex: 'play', pendingAttachments: 'play', playerInput: 'play',
  selectedEntityId: 'play', traitsView: 'play', lastSaveName: 'play', isEditMode: 'play', sceneImageJob: 'play',
  sceneImageProgress: 'play', sceneImagePreview: 'play', lastPromptChars: 'play', openSentLists: 'play', rightDots: 'play',
  statCallouts: 'play', debugTurns: 'play', aiContextView: 'play',
  isRevealingNarration: 'turn', narrationSettled: 'turn', userPage: 'turn', liveTurnId: 'turn', liveShows: 'turn',
  liveQuotes: 'turn', choicesReady: 'turn', aiRequestType: 'turn', toolLookups: 'turn', commandPreview: 'turn',
  commandChoices: 'turn', suggestedLocation: 'turn',
};

const runLifetimes: RunHandleLifetimes = {
  // Loaded once from the shipped file, or counters that late work compares against.
  knownSceneTags: 'session', turnSeq: 'session', commandRun: 'session', itemRunGeneration: 'session',
  playController: 'play', sceneImageAbort: 'play', derivedSceneTags: 'play', openingAction: 'play', openingSession: 'play',
  replacedNames: 'play', keptNames: 'play',
  // The load clears these itself, before any abort (ADR-0025).
  outsideActions: 'play',
  abortController: 'turn', landingController: 'turn', pendingSceneImage: 'turn', runningTurn: 'turn', reroll: 'turn',
  rerollDraft: 'turn', choicesReroll: 'turn', choicesHeld: 'turn', heldChoices: 'turn', choicesScripted: 'turn',
  landing: 'turn', entityOffer: 'turn', turnReasoning: 'turn', pendingDictionaryDebug: 'turn', sceneListContext: 'turn',
  currentTurnId: 'turn', commandTimer: 'turn', unlandedList: 'turn', redoTurn: 'turn', tellTurn: 'turn',
  userTurnAdded: 'turn',
};

/** Puts the values and handles of `ending` back to their factories' defaults. Aborts, stops and settles nothing. */
const end = (ending: readonly ViewLifetime[], viewStore: GameViewStore, run: RunControl) => {
  const view = emptyGameView();
  viewStore.land((draft) => {
    const reset = <K extends keyof GameViewState>(key: K) => draft.set(key, view[key]);
    for (const key of Object.keys(viewLifetimes) as (keyof GameViewState)[]) if (ending.includes(viewLifetimes[key])) reset(key);
  });
  const handles = createRunControl();
  for (const key of Object.keys(runLifetimes) as (keyof RunControl)[]) {
    // The handle objects stay: the view and the actions hold them.
    if (key !== 'outsideActions' && ending.includes(runLifetimes[key])) Object.assign(run[key], handles[key]);
  }
};

/** Ends what lasts one turn. */
export const endViewTurn = (viewStore: GameViewStore, run: RunControl) => end(['turn'], viewStore, run);

/** Ends what lasts one play, the turn with it. */
export const endViewPlay = (viewStore: GameViewStore, run: RunControl) => end(['play', 'turn'], viewStore, run);
