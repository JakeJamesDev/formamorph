// The capture harness: one mounted gameplay provider per fixture, read through the value list.
/* eslint-disable react-refresh/only-export-components -- test-only module; nothing is hot-reloaded */

import { act, render } from '@testing-library/react';
import { GameDataProvider, useGameData } from '@/contexts/GameDataContext';
import { GameplayProvider, useGameplay } from '@/contexts/GameplayContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { copySaveRecord } from '@/components/modals/dbUtils';
import { getGameplayText, setGameplayText } from '@/lib/gameplayTextStore';
import type { ActionSnapshot } from '@/lib/actionList';
import type { SaveRecord, World } from '@/types';
import { actionListOf, type Playthrough } from './playthroughs';
import { readIn, type ProviderValue } from './valueList';
import { loadArgsOf } from './worlds';

type Gameplay = ReturnType<typeof useGameplay>;
interface Live {
  gameplay: Gameplay;
  gameData: ReturnType<typeof useGameData>;
}

const Expose = ({ expose }: { expose: (live: Live) => void }) => {
  expose({ gameplay: useGameplay(), gameData: useGameData() });
  return null;
};

/** A fresh provider stack, as the game view mounts it. */
export function mountGameplay(): () => Live {
  let live: Live | null = null;
  render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <GameplayProvider>
          <Expose expose={(l) => { live = l; }} />
        </GameplayProvider>
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  return () => {
    if (!live) throw new Error('contexts not available (did the render throw?)');
    return live as Live;
  };
}

/** Opens `world` in the world store, as the main menu does before entering the game; returns it as loaded. */
export async function openWorld(live: () => Live, world: World): Promise<World> {
  let loaded: World | undefined;
  await act(async () => { loaded = live().gameData.loadWorldData(world).world; });
  if (!loaded) throw new Error('the world did not load');
  return loaded;
}

/** Sets every value `play` names, then the rollback states and the Action List from a snapshot of it. */
export async function play(live: () => Live, p: Playthrough): Promise<void> {
  await act(async () => {
    const g = live().gameplay;
    if (p.globalStats) g.setGlobalStats(p.globalStats);
    if (p.globalTraits) g.setGlobalTraits(p.globalTraits);
    if (p.disabledTraitIds) g.setDisabledTraitIds(p.disabledTraitIds);
    if (p.appliedTraitValues) g.setAppliedTraitValues(p.appliedTraitValues);
    if (p.cascadeOffTraitIds) g.setCascadeOffTraitIds(p.cascadeOffTraitIds);
    if (p.ownedTraits) g.setOwnedTraits(p.ownedTraits);
    if (p.entityStatBaseline) g.resetEntityStats(p.entityStatBaseline);
    if (p.entityStats) g.setEntityStats(p.entityStats);
    if (p.entityPositions) g.setEntityPositions(p.entityPositions);
    if (p.uniqueStates) g.setUniqueStates(p.uniqueStates);
    if (p.genericStates) g.setGenericStates(p.genericStates);
    if (p.metEntities) g.setMetEntities(p.metEntities);
    if (p.seededOwnerIds) g.setSeededOwnerIds(p.seededOwnerIds);
    if (p.playedLibraryPersonaIds) g.setPlayedLibraryPersonaIds(p.playedLibraryPersonaIds);
    if (p.strangerAliases) g.setStrangerAliases(p.strangerAliases);
    if (p.codePins) g.setCodePins(p.codePins);
    if (p.loreToggles) g.setLoreToggles(p.loreToggles);
    if (p.mediaOverrides) g.setMediaOverrides(p.mediaOverrides);
    if (p.worldOptionValues) g.setWorldOptionValues(p.worldOptionValues);
    if (p.itemInstances) g.setItemInstances(p.itemInstances);
    if (p.runtimeItems) g.setRuntimeItems(p.runtimeItems);
    if (p.itemEffects) g.setItemEffects(p.itemEffects);
    if (p.modifiers) g.setModifiers(p.modifiers);
    if (p.bodies) g.setBodies(p.bodies);
    if (p.visibleEntities) g.setVisibleEntities(p.visibleEntities);
    if (p.discoveredEntities) g.setDiscoveredEntities(p.discoveredEntities);
    if (p.suppressedCharacterNames) g.setSuppressedCharacterNames(p.suppressedCharacterNames);
    if (p.logEntries) g.setLogEntries(p.logEntries);
    if (p.gameplayText !== undefined) setGameplayText(p.gameplayText);
    if (p.currentLocation) g.setCurrentLocation(p.currentLocation);
    if (p.gameTime !== undefined) g.setGameTime(p.gameTime);
    if (p.startHour !== undefined) g.setStartHour(p.startHour);
    if (p.weather) g.setWeather(p.weather);
    if (p.playerStartLocationId) g.setPlayerStartLocationId(p.playerStartLocationId);
    if (p.openingPlacement) g.setOpeningPlacement(p.openingPlacement);
    if (p.fullMessageHistory) g.setFullMessageHistory(p.fullMessageHistory);
    if (p.characterData) g.setCharacterData(p.characterData);
    if (p.choices) g.setChoices(p.choices);
    if (p.isGameStarted !== undefined) g.setIsGameStarted(p.isGameStarted);
    if (p.playerNotes !== undefined) g.setPlayerNotes(p.playerNotes);
    if (p.runtimeDictionaries) g.setRuntimeDictionaries(p.runtimeDictionaries);
    if (p.placeholderRolls) g.setPlaceholderRolls(p.placeholderRolls);
    if (p.memoryPins) g.setMemoryPins(p.memoryPins);
    if (p.entityVisualPreference) g.setEntityVisualPreference(p.entityVisualPreference);
    if (p.personaRef) g.setPersonaRef(p.personaRef);
    if (p.milestoneSelection) g.setMilestoneSelection(p.milestoneSelection);
    if (p.turnTextEdits) g.setTurnTextEdits(p.turnTextEdits);
    if (p.memoryNotes) g.setMemoryNotes(p.memoryNotes);
    if (p.sceneImages) g.setSceneImages(p.sceneImages);
    if (p.actionAttachments) g.setActionAttachments(p.actionAttachments);
    if (p.scriptTells) g.setScriptTells(p.scriptTells);
    if (p.mentionReadings) g.setMentionReadings(p.mentionReadings);
    if (p.mentionCorrections) g.setMentionCorrections(p.mentionCorrections);
    if (p.openingAction !== undefined) g.setOpeningAction(p.openingAction);
    if (p.drawnOpening) g.setDrawnOpening(p.drawnOpening);
    if (p.entityImageIndex) g.setEntityImageIndex(p.entityImageIndex);
    if (p.selectedEntityId) g.setSelectedEntityId(p.selectedEntityId);
    if (p.pendingAttachments) g.setPendingAttachments(p.pendingAttachments);
  });
  await act(async () => {
    const g = live().gameplay;
    const snapshot = g.saveCurrentGameState();
    if (p.rollbackStates) g.setGameStates(Array.from({ length: p.rollbackStates }, () => snapshot));
    if (p.actionListed) {
      const listed: ActionSnapshot = { state: snapshot, persona: p.personaRef ?? null };
      g.setActionList(actionListOf(listed));
      g.setSentActions({ 'turn-2': { told: true, entries: actionListOf(listed), after: listed } });
    }
  });
}

/** One toast as the player sees it: its level and its text. */
export interface ShownToast {
  level: string;
  text: string;
}

/** What one load left: its result, its toasts, and every read value by group. */
export interface LoadedState {
  loaded: boolean;
  toasts: ShownToast[];
  /** The module text store, which the state restore writes beside the provider. */
  gameplayText: string;
  state: Partial<Record<ProviderValue, unknown>>;
  perSave: Partial<Record<ProviderValue, unknown>>;
  provider: Partial<Record<ProviderValue, unknown>>;
}

const readGroup = (g: Gameplay, group: 'state' | 'perSave' | 'provider') =>
  Object.fromEntries(readIn(group).map((key) => [key, g[key]]));

/** Stores `record` as it is, loads it against `world` over a played `before`, and reads what the load left. With
 *  `locationsOnly`, the load gets the locations and no other world value. */
export async function captureLoad(
  record: SaveRecord, world: World, toasts: () => ShownToast[], before: Playthrough, locationsOnly = false,
): Promise<LoadedState> {
  const live = mountGameplay();
  const args = loadArgsOf(await openWorld(live, world));
  await play(live, before);
  await copySaveRecord(record);
  const shownBefore = toasts().length;
  let loaded = false;
  await act(async () => {
    loaded = locationsOnly
      ? await live().gameplay.loadGame(record.id, args.locations)
      : await live().gameplay.loadGame(
        record.id, args.locations, args.worldStats, args.worldEntities, args.vrmStore, args.items, args.ownerStatTraits,
        args.connections, undefined, args.effects,
      );
  });
  // One more tick lets the effects a load starts settle.
  await act(async () => {});
  const g = live().gameplay;
  return { loaded, toasts: toasts().slice(shownBefore), gameplayText: getGameplayText(), state: readGroup(g, 'state'), perSave: readGroup(g, 'perSave'), provider: readGroup(g, 'provider') };
}

// --- Stored as data -----------------------------------------------------------------------------------------

/** How a stored fixture marks `undefined`, which JSON has no word for. */
const UNDEFINED = { $undefined: true };
const isUndefinedMark = (value: unknown) =>
  !!value && typeof value === 'object' && Object.keys(value).length === 1 && (value as Record<string, unknown>).$undefined === true;

/** `value` as fixture text: JSON with `undefined` kept and functions left out. */
export const encode = (value: unknown): string =>
  `${JSON.stringify(value, (_key, v: unknown) => (v === undefined ? UNDEFINED : v), 2)}\n`;

/** Fixture text read back. An `undefined` property reads as absent, which an equality check treats the same. */
export const decode = <T,>(text: string): T => JSON.parse(text, (_key, v: unknown) => (isUndefinedMark(v) ? undefined : v)) as T;

const stored = import.meta.glob<string>(['./expected/*.json', './written/*.json'], { query: '?raw', import: 'default', eager: true });
const capturedThisRun = new Map<string, string>();

/** Whether this run writes the fixtures instead of comparing against them. */
export const CAPTURING = process.env.CAPTURE_SAVE_FIXTURES === '1';

/** The stored fixture text at `path` (`expected/<name>.json` or `written/<name>.json`), this run's write first. */
export function storedText(path: string): string {
  const text = capturedThisRun.get(path) ?? stored[`./${path}`];
  if (text === undefined) throw new Error(`No stored fixture ${path}: run once with CAPTURE_SAVE_FIXTURES=1`);
  return text;
}

/** Writes `text` as the fixture at `path`. Capture runs only. */
export async function writeStored(path: string, text: string): Promise<void> {
  const { writeFileSync } = await import('node:fs');
  const { dirname, join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  // Not `new URL(path, import.meta.url)`: Vite rewrites that form into an asset lookup.
  writeFileSync(join(dirname(fileURLToPath(import.meta.url)), path), text);
  capturedThisRun.set(path, text);
}
