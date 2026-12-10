import { describe, expect, it } from 'vitest';
import { autosaveName } from '@/lib/autosave';
import { entityStatDeltas } from '@/lib/entityStats';
import { buildSaveRecord, buildStateSnapshot, type PerSaveValues, type PlaythroughValues, type SaveWrite } from '@/lib/saveCodec';
import { APP_VERSION } from '@/lib/version';
import { FULL_PLAYTHROUGH, ILLUSTRATED_PLAYTHROUGH, playedStates, type Playthrough } from '@/test/saveFixtures/playthroughs';
import { encode, storedText } from '@/test/saveFixtures/stored';
import type { SaveRecord } from '@/types';

/** The written records' clock. */
const WRITTEN_AT = '2026-06-01T12:00:00.000Z';

/** `p`'s live values, each absent one at the provider's start value. */
function liveValues(p: Playthrough): PlaythroughValues {
  const entityStats = p.entityStats ?? p.entityStatBaseline ?? {};
  return {
    globalStats: p.globalStats ?? [],
    globalTraits: p.globalTraits ?? [],
    disabledTraitIds: p.disabledTraitIds ?? [],
    appliedTraitValues: p.appliedTraitValues ?? {},
    cascadeOffTraitIds: p.cascadeOffTraitIds ?? {},
    ownedTraits: p.ownedTraits ?? {},
    entityStats,
    entityStatChanges: entityStatDeltas(entityStats, p.entityStatBaseline ?? {}),
    entityPositions: p.entityPositions ?? {},
    uniqueStates: p.uniqueStates ?? {},
    genericStates: p.genericStates ?? {},
    metEntities: p.metEntities ?? [],
    seededOwnerIds: p.seededOwnerIds ?? null,
    playedLibraryPersonaIds: p.playedLibraryPersonaIds ?? [],
    strangerAliases: p.strangerAliases ?? {},
    codePins: p.codePins ?? {},
    loreToggles: p.loreToggles ?? {},
    mediaOverrides: p.mediaOverrides ?? {},
    worldOptionValues: p.worldOptionValues ?? {},
    itemInstances: p.itemInstances ?? [],
    runtimeItems: p.runtimeItems ?? [],
    itemEffects: p.itemEffects ?? {},
    modifiers: p.modifiers ?? {},
    bodies: p.bodies ?? {},
    visibleEntities: p.visibleEntities ?? [],
    discoveredEntities: p.discoveredEntities ?? [],
    suppressedCharacterNames: p.suppressedCharacterNames ?? [],
    logEntries: p.logEntries ?? [],
    currentLocation: p.currentLocation ?? null,
    gameTime: p.gameTime ?? 0,
    startHour: p.startHour ?? null,
    weather: p.weather ?? 'clear',
    playerStartLocationId: p.playerStartLocationId,
    openingPlacement: p.openingPlacement,
    fullMessageHistory: p.fullMessageHistory ?? [],
    characterData: p.characterData ?? null,
    choices: p.choices ?? [],
    isGameStarted: p.isGameStarted ?? false,
    playerNotes: p.playerNotes ?? '',
  };
}

/** `p` written as a save: its snapshot, its rollback states and its per-save values, all from plain values. */
function written(p: Playthrough, write: Omit<SaveWrite, 'worldName' | 'worldId'>): SaveRecord {
  const history = p.fullMessageHistory ?? [];
  // The latest page is on show: two messages to a page.
  const currentPage = Math.max(1, Math.ceil(history.length / 2));
  const snapshot = buildStateSnapshot(liveValues(p), { timestamp: WRITTEN_AT, gameplayText: p.gameplayText ?? '', currentPage });
  const { rollbackStates, actionList, sentActions } = playedStates(p, snapshot);
  const perSave: PerSaveValues = {
    runtimeDictionaries: p.runtimeDictionaries ?? [],
    placeholderRolls: p.placeholderRolls ?? {},
    memoryPins: p.memoryPins ?? {},
    entityVisualPreference: p.entityVisualPreference ?? {},
    personaRef: p.personaRef,
    milestoneSelection: p.milestoneSelection ?? null,
    turnTextEdits: p.turnTextEdits ?? {},
    memoryNotes: p.memoryNotes ?? [],
    sceneImages: p.sceneImages ?? {},
    actionAttachments: p.actionAttachments ?? {},
    scriptTells: p.scriptTells ?? {},
    mentionReadings: p.mentionReadings ?? {},
    mentionCorrections: p.mentionCorrections ?? {},
    sentActions,
    actionList,
    openingAction: p.openingAction ?? null,
    drawnOpening: p.drawnOpening ?? null,
  };
  return buildSaveRecord(snapshot, rollbackStates, perSave, { ...write, worldName: 'Sedge Landing', worldId: 'fixture-world' });
}

/** Matches `record` against the stored written record `name` as text, so key order counts. */
function expectStored(name: string, record: SaveRecord) {
  expect(record.version).toBe(APP_VERSION);
  expect(encode({ ...record, version: '<APP_VERSION>' })).toBe(storedText(`written/${name}.json`));
}

const manual = { isAutosave: false, includeSceneImages: false };

describe('the Save Codec writes the records the provider wrote', () => {
  it('a playthrough with every field set, saved with its scene images', () => {
    expectStored('full', written(FULL_PLAYTHROUGH, { ...manual, id: 'full', name: 'Full', includeSceneImages: true }));
  });

  it('a playthrough with every field empty', () => {
    expectStored('empty', written({}, { ...manual, id: 'empty', name: 'Empty' }));
  });

  it('an autosave, which drops the scene images even when they are asked for', () => {
    // The stored autosave took the provider's second counted id.
    const write = { id: 'id-2', name: autosaveName(2), isAutosave: true };
    expectStored('autosave', written(FULL_PLAYTHROUGH, { ...write, includeSceneImages: false }));
    expectStored('autosave', written(FULL_PLAYTHROUGH, { ...write, includeSceneImages: true }));
  });

  it('a manual save with its scene images', () => {
    expectStored('with-images', written(ILLUSTRATED_PLAYTHROUGH, { ...manual, id: 'with-images', name: 'Illustrated', includeSceneImages: true }));
  });

  it('a manual save without its scene images', () => {
    expectStored('without-images', written(ILLUSTRATED_PLAYTHROUGH, { ...manual, id: 'without-images', name: 'Illustrated' }));
  });
});
