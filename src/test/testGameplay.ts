// Tests read the playthrough as one object: the store's slices and setters beside the Game View Store's fields and GameplayContext's calls.

import { useContext, useReducer, useLayoutEffect } from 'react';
import { GameActionsContext } from '@/contexts/GameActionsContext';
import { useGameplay, useLibraryPersona, usePlaythroughStore, useStatDeltaBars, useTtsEngine } from '@/contexts/GameplayContext';
import { useGameViewStore } from '@/contexts/GameViewStoreContext';
import { usePlaceholderSession } from '@/contexts/PlaceholderSessionContext';
import { usePlaythroughState } from '@/contexts/usePlaythroughSlice';
import {
  useCalendar, useCorrectedReadings, useEntityFollowers, useEntityWaiting, useLibraryDictionaries, usePageWrites, usePlayLog, usePlayPage,
  usePlaythroughDictionaries, useRuntimeDictionary, useViewEntityStatChanges, useViewTurn, useViewed,
} from '@/contexts/usePlayView';
import * as followerBook from '@/lib/followerBook';
import type { SaveActions } from '@/lib/gameActions/saveActions';
import { saveHarness, type SaveWorldValues } from '@/test/saveActionsHost';
import { logTo } from '@/lib/playthroughWrites';
import { MESSAGES_PER_PAGE, pageCount, pageMessages, pageOn } from '@/lib/turnHistory';
import { i18n } from '@/i18n/instance';
import type { SliceSetter } from '@/lib/sliceStore';
import type { PlaythroughState } from '@/lib/playthroughState';
import type { GameViewState, GameViewStore } from '@/lib/gameViewState';
import type { TtsPlayback } from '@/lib/useTtsPlayback';
import type { FollowerState } from '@/lib/entityFollowing';
import type { PositionWorld } from '@/lib/positionPlay';
import type { StatDeltas } from '@/lib/useStatDeltas';
import type { ChatMessage, Dictionary, EntityStatValues, GameLocation } from '@/types';

type SliceSetters = { [K in keyof PlaythroughState as `set${Capitalize<K & string>}`]: SliceSetter<PlaythroughState[K]> };

/** The read-aloud values are read through the `ttsPlayback` member. */
type TtsKey = Extract<keyof GameViewState, `tts${string}`>;
type ViewKey = Exclude<keyof GameViewState, TtsKey>;
type ViewSetters = { [K in ViewKey as `set${Capitalize<K>}`]: SliceSetter<GameViewState[K]> };

/** What a test reads and writes: every slice (live), its setter, GameplayContext, and the playthrough calls. */
export type TestGameplay = ReturnType<typeof useGameplay>
  & {
    saveGame: SaveActions['save'];
    autosaveGame: SaveActions['autosave'];
    loadGame: (saveId: string, world?: SaveWorldValues, targetWorldId?: string) => Promise<boolean>;
  }
  & Pick<GameViewState, ViewKey>
  & ViewSetters
  & { ttsPlayback: TtsPlayback }
  & Omit<PlaythroughState, 'statDeltas'>
  & Omit<SliceSetters, 'setRuntimeDictionaries'>
  & ReturnType<typeof usePageWrites>
  & ReturnType<typeof usePlayLog>
  & ReturnType<typeof useLibraryPersona>
  & {
    statDeltas: StatDeltas;
    setRuntimeDictionaries: (books: Dictionary[] | ((prev: Dictionary[]) => Dictionary[])) => void;
    changeLocation: (location: GameLocation) => void;
    resetEntityStats: (values: EntityStatValues) => void;
    currentBook: () => FollowerState;
    currentFollowers: () => string[];
    applyFollowerState: (book: FollowerState) => void;
    placeCast: (world: PositionWorld) => void;
    placeholderRolls: ReturnType<typeof usePlaceholderSession>['rolls'];
    setPlaceholderRolls: ReturnType<typeof usePlaceholderSession>['setRolls'];
    calendar: ReturnType<typeof useCalendar>;
    correctedReadings: ReturnType<typeof useCorrectedReadings>;
    entityFollowers: readonly string[];
    entityWaiting: readonly string[];
    libraryDictionaries: ReturnType<typeof useLibraryDictionaries>;
    playthroughDictionaries: ReturnType<typeof usePlaythroughDictionaries>;
    runtimeDictionary: ReturnType<typeof useRuntimeDictionary>;
    currentPage: number;
    totalPages: number;
    isViewingPast: boolean;
    viewStats: PlaythroughState['globalStats'];
    viewEntityStats: PlaythroughState['entityStats'];
    viewItemInstances: PlaythroughState['itemInstances'];
    viewEntityStatChanges: ReturnType<typeof useViewEntityStatChanges>;
    viewChoices: ReturnType<typeof useViewTurn>['viewChoices'];
    viewCharacterData: PlaythroughState['characterData'];
    viewWeather: PlaythroughState['weather'];
    viewWorldOptionValues: PlaythroughState['worldOptionValues'];
    /** The messages on the page on show, which the panels derive from the history and the page. */
    displayedMessages: ChatMessage[];
    /** Stages `messages` as the page on show: the page that holds them, else a history of just them. */
    setDisplayedMessages: (messages: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => void;
  };

const shownMessages = (history: readonly ChatMessage[], userPage: number | null) =>
  pageMessages(history, pageOn(history.length, userPage));

const setterName = (key: string) => `set${key[0].toUpperCase()}${key.slice(1)}`;

/** Re-renders the probe on every Game View Store change. */
function useGameViewTick(view: GameViewStore) {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useLayoutEffect(() => view.subscribe(rerender), [view]);
}

/** The playthrough as one object, for a test probe. Slices read the store live, so a read after a write sees it. */
export function useTestGameplay(): TestGameplay {
  const ui = useGameplay();
  const host = useContext(GameActionsContext);
  const engine = useTtsEngine();
  const view = useGameViewStore();
  useGameViewTick(view);
  const store = usePlaythroughStore();
  // Re-renders the probe on every store change, as the provider value did.
  usePlaythroughState();
  const { rolls, setRolls } = usePlaceholderSession();
  const page = usePlayPage();
  const family = () => {
    const save = host?.actions?.save;
    if (!save) throw new Error('save actions are read outside a Game Actions host');
    return save;
  };
  const extras = {
    ...ui,
    // The save actions family, from the mounted game's host.
    saveGame: (name: string, opts?: { overwriteId?: string; includeSceneImages?: boolean }) => family().save(name, opts),
    autosaveGame: () => family().autosave(),
    // `world` stages the values a load reads in place of the open world's; a load that names none reads the open world.
    loadGame: (saveId: string, world?: SaveWorldValues, targetWorldId?: string) => {
      saveHarness.values = world ?? null;
      return family().load(saveId, targetWorldId);
    },
    ...usePageWrites(),
    ...usePlayLog(),
    ...useLibraryPersona(),
    statDeltas: useStatDeltaBars(),
    setRuntimeDictionaries: (books: Dictionary[] | ((prev: Dictionary[]) => Dictionary[])) => {
      store.set('carriedSupporterCopy', null);
      store.set('runtimeDictionaries', books);
    },
    changeLocation: (location: GameLocation) => {
      store.set('currentLocation', location);
      logTo(store, i18n.t(($) => $.game.gameLog.enteredLocation, { name: location.name }), 'world', store.get('gameTime'));
    },
    resetEntityStats: (values: EntityStatValues) => {
      store.set('entityStats', values);
      store.set('entityStatBaseline', values);
    },
    currentBook: () => followerBook.currentBook(store),
    currentFollowers: () => followerBook.currentFollowers(store),
    applyFollowerState: (book: FollowerState) => followerBook.applyFollowerState(store, book),
    placeCast: (world: PositionWorld) => followerBook.placeCast(store, world),
    placeholderRolls: rolls,
    setPlaceholderRolls: setRolls,
    calendar: useCalendar(),
    correctedReadings: useCorrectedReadings(),
    entityFollowers: useEntityFollowers(),
    entityWaiting: useEntityWaiting(),
    libraryDictionaries: useLibraryDictionaries(),
    playthroughDictionaries: usePlaythroughDictionaries(),
    runtimeDictionary: useRuntimeDictionary(),
    currentPage: page.currentPage,
    totalPages: page.totalPages,
    isViewingPast: page.isViewingPast,
    viewStats: useViewed('globalStats'),
    viewEntityStats: useViewed('entityStats'),
    viewItemInstances: useViewed('itemInstances'),
    viewEntityStatChanges: useViewEntityStatChanges(),
    viewChoices: useViewTurn().viewChoices,
    viewCharacterData: useViewed('characterData'),
    viewWeather: useViewed('weather'),
    viewWorldOptionValues: useViewed('worldOptionValues'),
  };
  const value: Record<string, unknown> = { ...extras };
  Object.defineProperty(value, 'displayedMessages', {
    enumerable: true, get: () => shownMessages(store.get('fullMessageHistory'), view.get('userPage')),
  });
  value.setDisplayedMessages = (update: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => {
    const history = store.get('fullMessageHistory');
    const messages = typeof update === 'function' ? update(shownMessages(history, view.get('userPage'))) : update;
    const at = messages.length ? history.indexOf(messages[0]) : -1;
    const holds = at >= 0 && at % MESSAGES_PER_PAGE === 0 && messages.every((message, i) => history[at + i] === message);
    if (holds) {
      const page = at / MESSAGES_PER_PAGE + 1;
      view.set('userPage', page === pageCount(history.length) ? null : page);
    } else {
      store.set('fullMessageHistory', messages);
      view.set('userPage', null);
    }
  };
  for (const key of Object.keys(view.getSnapshot()) as (keyof GameViewState)[]) {
    if (key.startsWith('tts')) continue;
    Object.defineProperty(value, key, { get: () => view.get(key), enumerable: true });
    value[setterName(key)] = view.setters[key];
  }
  Object.defineProperty(value, 'ttsPlayback', {
    enumerable: true,
    get: () => ({
      ...engine,
      position: view.get('ttsPosition'),
      duration: view.get('ttsDuration'),
      paused: view.get('ttsPaused'),
      ended: view.get('ttsEnded'),
      activeSentenceIndex: view.get('ttsActiveSentenceIndex'),
      sentenceTexts: view.get('ttsSentenceTexts'),
    }),
  });
  for (const key of Object.keys(store.getSnapshot()) as (keyof PlaythroughState)[]) {
    if (key === 'statDeltas') continue;
    Object.defineProperty(value, key, { get: () => store.get(key), enumerable: true });
    if (key !== 'runtimeDictionaries') value[setterName(key)] = store.setters[key];
  }
  return value as TestGameplay;
}
