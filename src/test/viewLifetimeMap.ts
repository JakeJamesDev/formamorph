import { expect } from 'vitest';
import { createRunControl, type RunControl } from '@/lib/gameActions/runControl';
import { emptyGameView, type GameViewState, type GameViewStore } from '@/lib/gameViewState';
import { startRunningTurn } from '@/lib/turnPipeline/runningTurn';

/**
 * How long each view value and run handle must last, with a value no factory starts with. The tests read this map,
 * never the module that ends them. A new value or handle fails the typecheck until it has a row here.
 */
export type Lasts = 'session' | 'play' | 'turn';

type Handles = Omit<RunControl, 'outsideActions'>;
type ViewRows = { [K in keyof GameViewState]: [Lasts, GameViewState[K]] };
type RunRows = { [K in keyof Handles]: [Lasts, Handles[K]['current']] };
/** The outside actions queue, which holds no `current`: a filled one has an action waiting. */
export const OUTSIDE_ACTIONS: Lasts = 'play';

const image = { id: 'filled', mime: 'image/png', dataUrl: 'data:image/png;base64,AAAA' };
const filledAs = <T>(value: unknown) => value as T;

export const viewRows = (): ViewRows => ({
  entityImageIndex: ['play', { filled: 3 }],
  locationImageIndex: ['play', { filled: 4 }],
  pendingAttachments: ['play', [image]],
  activeTab: ['session', 'traits'],
  selectedEntityId: ['play', 'filled'],
  traitsView: ['play', { query: 'filled', keys: null, open: new Set(['a']), openDisabled: new Set(), expanded: new Set() }],
  playerLookStats: ['session', filledAs({ stats: [{ id: 'filled' }], authored: [] })],
  viewEntityStatEnabled: ['session', { filled: { a: true } }],
  viewEntityLookTraits: ['session', filledAs({ filled: {} })],
  ambientSound: ['session', 'data:audio/mpeg;base64,AAAA'],
  isFlashing: ['session', true],
  isEditMode: ['play', true],
  playerInput: ['play', 'typed'],
  isRevealingNarration: ['turn', true],
  narrationSettled: ['turn', false],
  userPage: ['turn', 2],
  lastSaveName: ['play', 'Filled Slot'],
  saveLoads: ['session', 7],
  idsPending: ['session', true],
  committedTurns: ['session', 8],
  landedTurns: ['session', 9],
  ttsPosition: ['session', 1],
  ttsDuration: ['session', 2],
  ttsPaused: ['session', false],
  ttsEnded: ['session', true],
  ttsActiveSentenceIndex: ['session', 0],
  ttsSentenceTexts: ['session', ['filled']],
  sceneImageJob: ['play', 'image'],
  sceneImageProgress: ['play', 0.5],
  sceneImagePreview: ['play', 'filled'],
  liveTurnId: ['turn', 'filled'],
  liveShows: ['turn', filledAs([{}])],
  liveQuotes: ['turn', filledAs({ filled: true })],
  choicesReady: ['turn', true],
  aiRequestType: ['turn', 'inventory'],
  toolLookups: ['turn', [['filled']]],
  lastPromptChars: ['play', 10],
  memoryReading: ['session', { promptTokens: 1, trimmedLength: 1, bandCounts: null, historyTokens: 1, contextWindow: 1, reserveTokens: 1 }],
  commandPreview: ['turn', true],
  commandChoices: ['turn', { list: ['filled'], settled: true }],
  commandRunId: ['session', 11],
  suggestedLocation: ['turn', { id: 'filled', name: 'Filled' }],
  voiceLoaded: ['session', true],
  voiceGenerating: ['session', true],
  voiceProgress: ['session', { done: 1, total: 2 }],
  listBusy: ['session', true],
  passesRunning: ['session', new Set(filledAs<never[]>(['filled']))],
  aiGateDue: ['session', true],
  statCallouts: ['play', new Map([['filled', filledAs({})]])],
  bodyPicks: ['session', filledAs({ filled: {} })],
  mentionPickBase: ['session', new Set(['filled'])],
  debugTurns: ['play', [{ action: 'filled', requests: [], turnId: 'filled' }]],
  aiContextView: ['play', {
    search: 'filled', page: 2, pagedTo: 'filled', collapsed: {}, highlightMode: 'hydrations',
    disabledHighlights: {}, disabledHydrations: {}, currentContextOnly: false,
  }],
  rightDots: ['play', new Set(['filled'])],
  openSentLists: ['play', new Set(['filled'])],
  shownRightTab: ['session', 'filled'],
  dotsWatching: ['session', true],
});

export const runRows = (): RunRows => ({
  abortController: ['turn', new AbortController()],
  landingController: ['turn', new AbortController()],
  playController: ['play', new AbortController()],
  sceneImageAbort: ['play', new AbortController()],
  pendingSceneImage: ['turn', { turnId: 'filled' }],
  derivedSceneTags: ['play', new Map([['filled', 'tags']])],
  knownSceneTags: ['session', new Set(['filled'])],
  runningTurn: ['turn', startRunningTurn('live')],
  reroll: ['turn', { signal: new AbortController().signal, abandon: () => {}, restore: () => {} }],
  rerollDraft: ['turn', filledAs({ isOpen: () => false })],
  choicesReroll: ['turn', { abandon: () => {}, restore: () => {} }],
  choicesHeld: ['turn', true],
  entityOffer: ['turn', filledAs({ filled: true })],
  turnSeq: ['session', 12],
  landing: ['turn', { turn: 12, landed: Promise.resolve() }],
  choicesScripted: ['turn', true],
  heldChoices: ['turn', ['filled']],
  turnReasoning: ['turn', { text: 'filled', ms: 1 }],
  pendingDictionaryDebug: ['turn', filledAs({ filled: true })],
  sceneListContext: ['turn', { cast: [], prior: 'filled' }],
  currentTurnId: ['turn', 'filled'],
  commandTimer: ['turn', setTimeout(() => {}, 0)],
  commandRun: ['session', 13],
  unlandedList: ['turn', { turnId: 'filled', list: [], sent: {}, box: null }],
  redoTurn: ['turn', 'filled'],
  itemRunGeneration: ['session', 14],
  tellTurn: ['turn', 'filled'],
  replacedNames: ['play', { names: [], length: 2, signal: new AbortController().signal }],
  keptNames: ['play', new Map([['t1', []]])],
  userTurnAdded: ['turn', true],
  openingAction: ['play', 'filled'],
  openingSession: ['play', { drawn: null, shown: ['filled'], cue: null, startLocationId: 'filled' }],
});

export type ViewKey = keyof GameViewState;
export type RunKey = keyof Handles;
export const viewKeys = () => Object.keys(viewRows()) as ViewKey[];
export const runKeys = () => Object.keys(runRows()) as RunKey[];

/** Fills every view value and run handle, and answers what each now holds. */
export const fillGame = (viewStore: GameViewStore, run: RunControl) => {
  const view = viewRows();
  const handles = runRows();
  viewStore.land((draft) => {
    const set = <K extends ViewKey>(key: K) => draft.set(key, view[key][1]);
    viewKeys().forEach(set);
  });
  for (const key of runKeys()) Object.assign(run[key], { current: handles[key][1] });
  const release = run.outsideActions.hold();
  run.outsideActions.run(() => {});
  return { view, handles, outsideActions: run.outsideActions, release };
};

/** `fillGame` for a send or a re-roll, which waits while a loaded save gets its ids. */
export const fillRunningGame = (viewStore: GameViewStore, run: RunControl) => {
  const filled = fillGame(viewStore, run);
  viewStore.set('idsPending', false);
  return { ...filled, view: { ...filled.view, idsPending: ['session', false] as ViewRows['idsPending'] } };
};

/**
 * Every value and handle against the map: one whose lifetime is in `ending` stands at its factory's default, and every
 * other one still holds its filled value. `except` names what the action under test writes itself.
 */
export const expectEnded = (
  game: { viewStore: GameViewStore; run: RunControl },
  filled: ReturnType<typeof fillGame>,
  ending: readonly Lasts[],
  except: readonly (ViewKey | RunKey)[] = [],
) => {
  const view = emptyGameView();
  for (const key of viewKeys()) {
    if (except.includes(key)) continue;
    const [lasts, value] = filled.view[key];
    if (ending.includes(lasts)) expect(game.viewStore.get(key), key).toEqual(view[key]);
    else expect(game.viewStore.get(key), key).toBe(value);
  }
  const handles = createRunControl();
  for (const key of runKeys()) {
    if (except.includes(key)) continue;
    const [lasts, value] = filled.handles[key];
    if (ending.includes(lasts)) expect(game.run[key].current, key).toEqual(handles[key].current);
    else expect(game.run[key].current, key).toBe(value);
  }
  // The queue stays the same object: the view and the actions hold it.
  expect(game.run.outsideActions).toBe(filled.outsideActions);
  expect(game.run.outsideActions.waiting(), 'outsideActions').toBe(!ending.includes(OUTSIDE_ACTIONS));
};
