// The stored records the save fixtures load, built by hand; the current envelope is written/full.json.

import numericEnvelope from '@/lib/__fixtures__/legacy-save-1.2.1.json';
import type { GameState, SaveRecord, SupporterCopyMarker, World } from '@/types';
import { ADDED_STAT_WORLD, AVATAR_WORLD, BASE_WORLD, numberStat } from './worlds';

/** The marker a save of a Supporter Copy carries; the stored envelope holds it. */
export const SUPPORTER_COPY: SupporterCopyMarker = { listingId: 'listing-1', accountId: 'account-1', revision: 2 };

/** A released envelope stamped with the numeric version 2, from before the flat message history. */
export const NUMERIC_ENVELOPE_RECORD = { ...numericEnvelope, id: 'numeric-envelope' } as unknown as SaveRecord;

/** A pre-flat turn: traits and stats under their legacy names, the scene as bare names, the rollback nested. */
const legacyTurn = (turn: number, gameStates: Record<string, unknown>[]): Record<string, unknown> => ({
  turn, isGameStarted: true, gameTime: turn * 30, locationId: 'cellar', gameplayText: `Turn ${turn} at the cellar.`,
  logEntries: [{ text: `Turn ${turn}.`, gameTime: turn * 30, repeat: 0 }], choices: ['Wait.'], visibleEntities: ['Wren'],
  playerTraits: [{ id: 'steady', name: 'Steady', description: 'You are steady.', modifiers: [] }],
  playerStats: [numberStat('grit', 'Grit', 40 + turn)],
  characterData: { bodyMorphs: {}, currentHairStyle: '', hairLength: 0, playerModelId: 'world' },
  playerNotes: `Notes at turn ${turn}.`,
  gameStates,
});

// The stored forms predate the save types, so the records are cast through `unknown`.
/** A nested legacy record, three turns deep: turn 3 holds turn 2, which holds turn 1. */
export const NESTED_RECORD = {
  id: 'nested', name: 'Nested', ...legacyTurn(3, [legacyTurn(2, [legacyTurn(1, [])])]),
} as unknown as SaveRecord;

/** A legacy record whose conversion fails, so it takes the raw best-effort load. */
export const RAW_RECORD = {
  id: 'raw', name: 'Raw', ...legacyTurn(2, [legacyTurn(1, [])]), dictionaries: [{ id: 'harbor', name: 'Harbor', entries: [] }],
} as unknown as SaveRecord;

/** A current-shape state with nothing set beyond what every save holds. */
const state = (over: Partial<GameState> & Record<string, unknown> = {}): GameState => ({
  globalStats: [numberStat('grit', 'Grit', 40)],
  globalTraits: [], visibleEntities: [], discoveredEntities: [], suppressedCharacterNames: [], logEntries: [], gameplayText: 'The pier.',
  locationId: 'pier', gameTime: 60, characterData: null, choices: [], isGameStarted: true, timestamp: '2026-01-01T00:00:00.000Z',
  worldName: 'Sedge Landing', playerNotes: '', previousStateIndex: null, stateVersion: 2, ...over,
});

const envelope = (id: string, current: GameState, history: GameState[] = [current]): SaveRecord => ({
  id, name: id, version: '3.9.0', worldId: 'fixture-world', currentState: current, stateHistory: history,
  messageHistory: [{ role: 'user', content: 'START GAME' }],
});

/** A turn of the 3.9.0 record's history. */
const shippedTurn = (turnId: string, narration: string) => JSON.stringify({ narration, choices: ['Wait.'], stat_changes: [], turnId });

/** A state as 3.9.0's saveGame wrote it, keys in its order: no Modifier ledger, the item rows' deltas in the item
 *  ledger and on the stat, and the trait records under `appliedTraitValues`. */
const shippedState = (gameTime: number, previousStateIndex: number | null = 0): Record<string, unknown> => ({
  globalStats: [{ ...numberStat('grit', 'Grit', 45), max: 105, baseMin: 0, baseMax: 100, baseRegen: 0 }],
  globalTraits: [{ id: 'steady', name: 'Steady', modifiers: [{ statId: 'grit', value: 5, type: 'max' }] }],
  appliedTraitValues: { global: { steady: { grit: 5 } } },
  ownedTraits: { wren: { chosen: ['brave'] } },
  entityStats: { wren: [{ ...numberStat('calm', 'Calm', 58), max: 105, baseMin: 0, baseMax: 100, baseRegen: 0, itemDelta: { max: 5 } }] },
  entityPositions: { wren: 'pier' },
  metEntities: ['wren'],
  strangerAliases: { bram: 'the cook' },
  entityStatChanges: { wren: { calm: 2 } },
  itemInstances: [{ id: 'lamp-1', item: { kind: 'item', itemId: 'lamp' }, where: { kind: 'entity', id: 'wren' }, quantity: 1, visibility: 'visible' }],
  itemEffects: {
    applied: { 'owned:wren:lamp': { ownerId: 'wren', itemId: 'lamp', timing: 'owned', values: {} } },
    firstObtained: { wren: ['lamp'] },
    timed: { 'wren:lamp:glow': { row: 'stat', ownerId: 'wren', itemId: 'lamp', rowId: 'glow', endsAt: gameTime + 1, values: { calm: 2 } } },
  },
  visibleEntities: [{ name: 'Wren', revealed: true }],
  discoveredEntities: [],
  suppressedCharacterNames: ['Stranger'],
  logEntries: [{ text: 'You arrive at the pier.', gameTime: 0, repeat: 0, kind: 'world' }],
  gameplayText: 'Wren sets down a lamp.',
  locationId: 'pier',
  gameTime,
  startHour: 7,
  weather: 'rain',
  playerStartLocationId: 'pier',
  characterData: null,
  choices: ['Wait.', 'Leave.'],
  isGameStarted: true,
  timestamp: '2026-05-01T00:00:00.000Z',
  worldName: null,
  playerNotes: 'Ask Wren about the lamp.',
  previousStateIndex,
  stateVersion: 2,
});

const shippedSnapshot = () => ({ state: shippedState(89), persona: null });
const shippedUse = () => ({
  id: 'use-lamp', facts: { kind: 'use', item: { key: 'item:lamp', name: 'Lamp' }, instanceId: 'lamp-1' }, count: 1, hidden: false,
  snapshots: [shippedSnapshot()],
});

/** A save as 3.9.0 wrote it, with a live Listed Action and the newest turn's sent list. 3.9.0 named the world on the
 *  current state alone. The shape predates the save types, so it is cast through `unknown`. */
export const SHIPPED_RECORD = {
  id: 'shipped', name: 'Shipped', worldId: 'fixture-world',
  messageHistory: [
    { role: 'user', content: 'START GAME' },
    { role: 'assistant', content: shippedTurn('turn-1', 'The pier creaks under the tide.') },
    { role: 'user', content: 'I wait.' },
    { role: 'assistant', content: shippedTurn('turn-2', 'Wren sets down a lamp.') },
  ],
  currentState: { ...shippedState(90), worldName: 'Sedge Landing' },
  stateHistory: [shippedState(60, null), shippedState(90)],
  version: '3.9.0',
  dictionaries: [{ id: 'harbor', name: 'Harbor', entries: [] }],
  memoryPins: { 'turn-1': 'keep' },
  milestoneSelection: { seen: ['turn-1', 'turn-2'], selected: ['turn-1'] },
  memoryNotes: [{ id: 'note-1', text: 'Wren owes a favor.', anchorTurn: 2 }],
  sentActions: { 'turn-2': { told: true, entries: [shippedUse()], after: shippedSnapshot() } },
  actionList: [shippedUse()],
} as unknown as SaveRecord;

/** A stored record and the world it loads against. */
export interface WorldFitCase {
  record: SaveRecord;
  world: World;
  /** Hands the load the locations and none of the other world values. */
  locationsOnly?: true;
}

const ORPHAN_RECORD = envelope('orphan-item', state({
  itemInstances: [
    { id: 'kept', item: { kind: 'item', itemId: 'lamp' }, where: { kind: 'you' }, quantity: 1, visibility: 'visible' },
    { id: 'gone-item', item: { kind: 'item', itemId: 'cut-item' }, where: { kind: 'you' }, quantity: 1, visibility: 'visible' },
    { id: 'gone-owner', item: { kind: 'item', itemId: 'lamp' }, where: { kind: 'entity', id: 'cut-entity' }, quantity: 1, visibility: 'visible' },
  ],
}), [state({
  itemInstances: [{ id: 'gone-place', item: { kind: 'item', itemId: 'lamp' }, where: { kind: 'location', id: 'cut-place' }, quantity: 2, visibility: 'hidden' }],
})]);

export const WORLD_FIT_CASES: Record<string, WorldFitCase> = {
  /** Item Instances whose item, owner or location the world no longer holds, in the state and its history. */
  orphanItem: { world: BASE_WORLD, record: ORPHAN_RECORD },
  /** The same record loaded with only the locations, as the dev fixture loader does: each fit step skips itself. */
  withoutWorldValues: { world: BASE_WORLD, record: ORPHAN_RECORD, locationsOnly: true },
  /** A save from before the world gained a global stat and an entity stat. */
  addedStat: {
    world: ADDED_STAT_WORLD,
    record: envelope('added-stat', state({
      entityStats: { wren: [numberStat('calm', 'Calm', 70)] },
    })),
  },
  /** Owned trait state and stats of an entity the world no longer holds, in the state and in an Action List snapshot
   *  taken under a library persona, which keeps that persona's own. */
  deletedEntity: {
    world: BASE_WORLD,
    record: {
      ...envelope('deleted-entity', state({
        ownedTraits: { 'cut-entity': { chosen: ['bold'] }, wren: { chosen: ['brave'] } },
        cascadeOffTraitIds: { owners: { 'cut-entity': ['bold'] } },
        entityStats: { 'cut-entity': [numberStat('calm', 'Calm', 10)] },
      })),
      actionList: [{
        id: 'switch', facts: { kind: 'persona', from: { id: 'library:heron', name: 'Heron' }, to: { id: 'none', name: null } }, count: 1, hidden: false,
        snapshots: [{
          persona: { source: 'library', entityId: 'heron' },
          state: state({ ownedTraits: { heron: { chosen: ['quick'] }, 'cut-entity': { chosen: ['bold'] } }, entityStats: { heron: [numberStat('calm', 'Calm', 30)] } }),
        }],
      }],
    },
  },
  /** A save from before the position engine, with its followers as a bare list. */
  legacyFollowers: {
    world: BASE_WORLD,
    record: envelope('legacy-followers', state({ locationId: 'cellar', entityFollowers: ['wren', 'cut-entity'] })),
  },
  /** A save from before per-entity Avatars, whose choice names the world's Avatar. */
  olderAvatar: {
    world: AVATAR_WORLD,
    // `playerModelId` is the pre-Avatar field the current type no longer names.
    record: envelope('older-avatar', state({ characterData: { bodyMorphs: {}, currentHairStyle: '', hairLength: 0, playerModelId: 'world' } as unknown as GameState['characterData'] })),
  },
};
