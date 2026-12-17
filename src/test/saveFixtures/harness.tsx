// The capture harness: one mounted gameplay provider per fixture, read through the value list.
/* eslint-disable react-refresh/only-export-components -- test-only module; nothing is hot-reloaded */

import { act, render } from '@testing-library/react';
import { GameDataProvider, useGameData } from '@/contexts/GameDataContext';
import { GameplayProvider } from '@/contexts/GameplayContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { copySaveRecord } from '@/components/modals/dbUtils';
import { getGameplayText, setGameplayText } from '@/lib/gameplayTextStore';
import type { SaveRecord, World } from '@/types';
import { playedStates, type Playthrough } from './playthroughs';
import { readIn, type ProviderValue } from './valueList';
import { loadArgsOf, type LoadArgs } from './worlds';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

export { CAPTURING, decode, encode, storedText, writeStored } from './stored';

type Gameplay = TestGameplay;
interface Live {
  gameplay: Gameplay;
  gameData: ReturnType<typeof useGameData>;
}

const Expose = ({ expose }: { expose: (live: Live) => void }) => {
  expose({ gameplay: useTestGameplay(), gameData: useGameData() });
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
    if (p.entityHides) g.setEntityHides(p.entityHides);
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
    if (p.locationImageIndex) g.setLocationImageIndex(p.locationImageIndex);
    if (p.selectedEntityId) g.setSelectedEntityId(p.selectedEntityId);
    if (p.pendingAttachments) g.setPendingAttachments(p.pendingAttachments);
  });
  await act(async () => {
    const g = live().gameplay;
    const played = playedStates(p, g.saveCurrentGameState());
    if (p.rollbackStates) g.setGameStates(played.rollbackStates);
    if (p.actionListed) {
      g.setActionList(played.actionList);
      g.setSentActions(played.sentActions);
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

/** Loads the stored save `id`, as the load dialog does. */
export async function loadStored(live: () => Live, id: string, args: LoadArgs, locationsOnly = false): Promise<boolean> {
  let loaded = false;
  await act(async () => {
    loaded = locationsOnly
      ? await live().gameplay.loadGame(id, args.locations)
      : await live().gameplay.loadGame(
        id, args.locations, args.worldStats, args.worldEntities, args.vrmStore, args.items, args.ownerStatTraits,
        args.connections, undefined, args.effects,
      );
  });
  // One more tick lets the effects a load starts settle.
  await act(async () => {});
  return loaded;
}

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
  const loaded = await loadStored(live, record.id, args, locationsOnly);
  const g = live().gameplay;
  return { loaded, toasts: toasts().slice(shownBefore), gameplayText: getGameplayText(), state: readGroup(g, 'state'), perSave: readGroup(g, 'perSave'), provider: readGroup(g, 'provider') };
}
