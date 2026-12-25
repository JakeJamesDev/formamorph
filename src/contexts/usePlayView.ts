import { useCallback, useMemo } from 'react';
import { usePlaythroughStore, useStatDeltaBars } from '@/contexts/GameplayContext';
import { useGameView } from '@/contexts/useGameViewSlice';
import { useGameData } from '@/contexts/GameDataContext';
import { usePlaythroughSelector, usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { calendarOf } from '@/lib/playReads';
import { NO_BODIES, NO_CODE_PINS, NO_ITEM_EFFECTS, NO_ITEM_INSTANCES, NO_MEDIA_OVERRIDES, NO_SKILL_COOLDOWNS, emptyPlaythrough, type PlaythroughState } from '@/lib/playthroughState';
import { correctedMentionReadings } from '@/lib/coref/mentionCorrections';
import { matchChoicesToAction, CONTINUE_CHOICE } from '@/lib/choices';
import { pageStatDeltas } from '@/lib/statChanges';
import { pageAssistantIndex, pageCount, pageNextActionIndex, pageOn, viewedSnapshotOf, MESSAGES_PER_PAGE } from '@/lib/turnHistory';
import { parseTurnContent } from '@/lib/turnDigest';
import { NO_WORLD_OPTION_VALUES } from '@/lib/worldOptions';
import { appliedValuesOf, withTraitCopies } from '@/lib/traitCopies';
import { entityStatDeltas } from '@/lib/entityStats';
import { followerIds, waitingIds } from '@/lib/positionPlay';
import { loreEntries, playthroughBooks } from '@/lib/loreToggles';
import { libraryBooksInPlay } from '@/lib/dictionarySelection';
import { deltasOf } from '@/lib/useStatDeltas';
import { logTo, writeEntityHidden, writeViewNotes } from '@/lib/playthroughWrites';
import { writeManualEntityStat, writeManualGlobalStats } from '@/lib/manualStatEdit';
import type { WorldCalendar } from '@/lib/gameClock';
import type { Choice, DiscoveredEntity, EntityStatChanges, PlayerStat, EntityStatValues, GameLocation, GameState, GenericStates, OwnedTraitStates, WeatherKind } from '@/types';

// Frozen empties for the past-page fallbacks: a fresh `[]` per render would drive a render loop on a past page.
const EMPTY_IDS: string[] = [];
const EMPTY_OWNED: OwnedTraitStates = {};
const EMPTY_ENTITY_CHANGES: EntityStatChanges = {};
const EMPTY_CHOICES: Choice[] = [];
const EMPTY_INDICES: number[] = [];
const NO_GENERIC_STATES: GenericStates = {};
const EMPTY_ENTITY_STATS: EntityStatValues = {};
const NO_DISCOVERED: DiscoveredEntity[] = [];

/** The page on show and, while it is a past page with a snapshot, that snapshot. A page with none shows live. */
export function usePlayPage(): { currentPage: number; totalPages: number; isViewingPast: boolean; viewedSnapshot: GameState | null } {
  const userPage = useGameView('userPage');
  const historyLength = usePlaythroughSelector((s) => s.fullMessageHistory.length);
  const totalPages = pageCount(historyLength);
  const currentPage = pageOn(historyLength, userPage);
  const viewedSnapshot = usePlaythroughSelector((s) => viewedSnapshotOf(historyLength, s.gameStates, userPage));
  return { currentPage, totalPages, isViewingPast: viewedSnapshot !== null, viewedSnapshot };
}

/** A viewed value: the live slice, or the past page's snapshot field, where undefined reads the live slice. */
const START_WEATHER = emptyPlaythrough().weather;

const VIEWED = {
  globalStats: (snap: GameState) => snap.globalStats,
  globalTraits: (snap: GameState) => snap.globalTraits,
  disabledTraitIds: (snap: GameState) => snap.disabledTraitIds ?? EMPTY_IDS,
  ownedTraits: (snap: GameState) => snap.ownedTraits ?? EMPTY_OWNED,
  discoveredEntities: (snap: GameState) => snap.discoveredEntities ?? NO_DISCOVERED,
  entityStats: (snap: GameState) => snap.entityStats ?? EMPTY_ENTITY_STATS,
  bodies: (snap: GameState) => snap.bodies ?? NO_BODIES,
  itemInstances: (snap: GameState) => snap.itemInstances ?? NO_ITEM_INSTANCES,
  itemEffects: (snap: GameState) => snap.itemEffects ?? NO_ITEM_EFFECTS,
  codePins: (snap: GameState) => snap.codePins ?? NO_CODE_PINS,
  worldOptionValues: (snap: GameState) => snap.worldOptionValues ?? NO_WORLD_OPTION_VALUES,
  mediaOverrides: (snap: GameState) => snap.mediaOverrides ?? NO_MEDIA_OVERRIDES,
  genericStates: (snap: GameState) => snap.genericStates ?? NO_GENERIC_STATES,
  characterData: (snap: GameState) => snap.characterData,
  skillCooldowns: (snap: GameState) => snap.skillCooldowns ?? NO_SKILL_COOLDOWNS,
  gameTime: (snap: GameState) => snap.gameTime,
  // A snapshot omits the starting weather.
  weather: (snap: GameState): WeatherKind => snap.weather ?? START_WEATHER,
} satisfies { [K in keyof PlaythroughState]?: (snap: GameState) => PlaythroughState[K] | undefined };

/** The location `id` names, else `live`: a page with no location, or one the world has dropped, reads the current place. */
export const viewedLocationOf = (id: string | undefined, locations: readonly GameLocation[], live: GameLocation | null): GameLocation | null =>
  (id === undefined || id === live?.id ? live : locations.find((l) => l.id === id) ?? live);

/** `state` with the past page's own value in each slice its snapshot holds; `state` itself on a live page. */
export function viewedStateOf(state: PlaythroughState, viewedSnapshot: GameState | null, locations: readonly GameLocation[]): PlaythroughState {
  if (!viewedSnapshot) return state;
  const viewed: Record<string, unknown> = { ...state };
  for (const [key, read] of Object.entries(VIEWED)) {
    const past = (read as (snap: GameState) => unknown)(viewedSnapshot);
    if (past !== undefined) viewed[key] = past;
  }
  viewed.currentLocation = viewedLocationOf(viewedSnapshot.locationId, locations, state.currentLocation);
  // Each key is overwritten with the value its VIEWED reader gives for that slice, so the shape holds.
  return viewed as unknown as PlaythroughState;
}

/** The slices a page snapshot holds as they are. */
export type ViewedSlice = keyof typeof VIEWED;

/** `key` on the page on show: the live slice, or the past page's own value. */
export function useViewed<K extends ViewedSlice>(key: K): PlaythroughState[K] {
  const { viewedSnapshot } = usePlayPage();
  const live = usePlaythroughSlice(key);
  if (!viewedSnapshot) return live;
  const past = (VIEWED[key] as (snap: GameState) => PlaythroughState[K] | undefined)(viewedSnapshot);
  return past ?? live;
}

/** The location id on the page on show. */
export function useViewLocationId(): string | undefined {
  const { viewedSnapshot } = usePlayPage();
  const liveId = usePlaythroughSelector((s) => s.currentLocation?.id);
  return viewedSnapshot?.locationId ?? liveId;
}

/** What each active trait's stat changes moved, on the page on show. */
export function useViewAppliedTraitValues(): PlaythroughState['appliedTraitValues'] {
  const { viewedSnapshot } = usePlayPage();
  const live = usePlaythroughSlice('appliedTraitValues');
  const ledger = viewedSnapshot?.modifiers;
  const past = useMemo(() => appliedValuesOf(ledger), [ledger]);
  return viewedSnapshot ? past : live;
}

/** The shown turn's Modifier copies, the traits' value copies included. */
export function useViewModifiers(): PlaythroughState['modifiers'] | undefined {
  const { viewedSnapshot } = usePlayPage();
  const modifiers = usePlaythroughSlice('modifiers');
  const applied = usePlaythroughSlice('appliedTraitValues');
  const live = useMemo(() => withTraitCopies(modifiers, applied), [modifiers, applied]);
  return viewedSnapshot ? viewedSnapshot.modifiers : live;
}

/** What this turn moved each entity stat. */
export function useEntityStatChanges(): EntityStatChanges {
  const entityStats = usePlaythroughSlice('entityStats');
  const baseline = usePlaythroughSlice('entityStatBaseline');
  return useMemo(() => entityStatDeltas(entityStats, baseline), [entityStats, baseline]);
}

/** What the shown turn moved each entity stat: live, this turn's; on a past page, that turn's record. */
export function useViewEntityStatChanges(): EntityStatChanges {
  const { viewedSnapshot } = usePlayPage();
  const live = useEntityStatChanges();
  return viewedSnapshot ? (viewedSnapshot.entityStatChanges ?? EMPTY_ENTITY_CHANGES) : live;
}

/** The ids following the player. */
export function useEntityFollowers(): readonly string[] {
  const uniques = usePlaythroughSlice('uniqueStates');
  return useMemo(() => followerIds(uniques), [uniques]);
}

/** The ids waiting for the player. */
export function useEntityWaiting(): readonly string[] {
  const uniques = usePlaythroughSlice('uniqueStates');
  return useMemo(() => waitingIds(uniques), [uniques]);
}

/** The followers on the page on show. */
export function useViewEntityFollowers(): readonly string[] {
  const { viewedSnapshot } = usePlayPage();
  const live = useEntityFollowers();
  const pastUniques = viewedSnapshot?.uniqueStates;
  const past = useMemo(() => followerIds(pastUniques ?? {}), [pastUniques]);
  return viewedSnapshot ? past : live;
}

/** The paged turn's choices, the ones the player acted on, and whether the continue choice was taken. */
export function useViewTurn(): { viewChoices: Choice[]; viewSelectedChoice: number[]; viewContinueUsed: boolean; viewNotes: string } {
  const { currentPage, viewedSnapshot } = usePlayPage();
  const liveChoices = usePlaythroughSlice('choices');
  const liveNotes = usePlaythroughSlice('playerNotes');
  const history = usePlaythroughSlice('fullMessageHistory');
  const viewedTurn = useMemo(
    () => (viewedSnapshot ? parseTurnContent(history[pageAssistantIndex(currentPage, MESSAGES_PER_PAGE)]?.content ?? '') : null),
    [viewedSnapshot, history, currentPage],
  );
  const viewChoices = viewedSnapshot ? (viewedTurn?.choices ?? EMPTY_CHOICES) : liveChoices;
  const nextAction = viewedSnapshot ? (history[pageNextActionIndex(currentPage, MESSAGES_PER_PAGE)]?.content ?? '') : '';
  // Several indices when the action stacked several choices; [] is a custom action.
  const viewSelectedChoice = useMemo(
    () => (viewedSnapshot ? matchChoicesToAction(nextAction, viewChoices) : EMPTY_INDICES),
    [viewedSnapshot, nextAction, viewChoices],
  );
  // A past page's frozen notes, falling back to the snapshot's global notes for pre-per-turn-notes saves.
  const viewNotes = viewedSnapshot ? (viewedTurn?.notes ?? viewedSnapshot.playerNotes ?? '') : liveNotes;
  return { viewChoices, viewSelectedChoice, viewContinueUsed: !!viewedSnapshot && nextAction.includes(CONTINUE_CHOICE), viewNotes };
}

/** The global stat changes on show: the live chips, or the change the past page made over the page before it. */
export function useViewStatChanges(): Readonly<Record<string, number>> {
  const { currentPage, viewedSnapshot } = usePlayPage();
  const viewStats = useViewed('globalStats');
  const previous = usePlaythroughSelector((s) => (viewedSnapshot ? s.gameStates[currentPage - 2]?.globalStats : undefined));
  const live = deltasOf(useStatDeltaBars().recent, null);
  return useMemo(() => (viewedSnapshot ? pageStatDeltas(viewStats, previous) : live), [viewedSnapshot, viewStats, previous, live]);
}

/** The story calendar; undefined while the story has no measured opening. */
export function useCalendar(): WorldCalendar | undefined {
  const startHour = usePlaythroughSlice('startHour');
  return useMemo(() => calendarOf(startHour), [startHour]);
}

/** The Mention Readings with the player's corrections overlaid. */
export function useCorrectedReadings() {
  const readings = usePlaythroughSlice('mentionReadings');
  const corrections = usePlaythroughSlice('mentionCorrections');
  return useMemo(() => correctedMentionReadings(readings, corrections), [readings, corrections]);
}

/** The books in play: the save's, plus the world's shipped-off books a script may switch on. */
export function usePlaythroughDictionaries() {
  const books = usePlaythroughSlice('runtimeDictionaries');
  const { dictionaries: worldBooks } = useGameData();
  return useMemo(() => playthroughBooks(books, worldBooks), [books, worldBooks]);
}

/** The enabled entries the injection pipeline reads, with the lore overlay applied. */
export function useRuntimeDictionary() {
  const books = usePlaythroughDictionaries();
  const toggles = usePlaythroughSlice('loreToggles');
  return useMemo(() => loreEntries(books, toggles), [books, toggles]);
}

/** The library books in play. */
export function useLibraryDictionaries() {
  const books = usePlaythroughSlice('runtimeDictionaries');
  const { dictionaries: worldBooks } = useGameData();
  return useMemo(() => libraryBooksInPlay(books, worldBooks), [books, worldBooks]);
}

/** Log calls over the store, stamped with the clock this render holds; a story line shows it. */
export function usePlayLog() {
  const store = usePlaythroughStore();
  const gameTime = usePlaythroughSlice('gameTime');
  const addLogEntry = useCallback((entry: string) => logTo(store, entry, 'world', gameTime), [store, gameTime]);
  const addSystemLogEntry = useCallback((entry: string) => logTo(store, entry, 'system', gameTime), [store, gameTime]);
  return { addLogEntry, addSystemLogEntry };
}

/** The page-aware writes: notes, Hides and hand stat edits land on the page on show. */
export function usePageWrites() {
  const store = usePlaythroughStore();
  const { currentPage, totalPages } = usePlayPage();
  const setViewNotes = useCallback((text: string) => writeViewNotes(store, text, currentPage, totalPages), [store, currentPage, totalPages]);
  const setEntityHidden = useCallback(
    (entityId: string, hidden: boolean) => writeEntityHidden(store, entityId, hidden, currentPage), [store, currentPage],
  );
  // A manual stat edit patches the latest page's snapshot too.
  const commitManualStatEdit = useCallback((stats: PlayerStat[]) => writeManualGlobalStats(store, stats, currentPage), [store, currentPage]);
  const commitManualEntityStatEdit = useCallback(
    (ownerId: string, statId: string, value: number) => writeManualEntityStat(store, ownerId, statId, value, currentPage), [store, currentPage],
  );
  return { setViewNotes, setEntityHidden, commitManualStatEdit, commitManualEntityStatEdit };
}
