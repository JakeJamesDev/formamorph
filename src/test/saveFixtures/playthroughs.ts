// The playthroughs behind the written records, as the provider's live values; every data URL has an empty payload.

import type { ActionSnapshot, ListedAction, SentActionMap } from '@/lib/actionList';
import type { MentionCorrectionMap } from '@/lib/coref/mentionCorrections';
import type { MentionReadingMap } from '@/lib/coref/mentionReadings';
import type { OpeningKey } from '@/lib/drawnOpening';
import type { MemoryNote } from '@/lib/memoryOverrides';
import type { TellMap } from '@/lib/scriptTells';
import type { TurnTextEdits } from '@/lib/turnTextEdits';
import type { AppliedTraitValues } from '@/lib/traitRuntime';
import type {
  BodyRuntime, CascadeOffTraitIds, CharacterData, ChatMessage, CodePins, Dictionary, DiscoveredEntity, EntityHides, EntityPositions,
  EntityStatValues, EntityVisualPreference, GameLocation, GameState, GenericStates, ImageAttachment, ItemEffectLedger, ItemInstance,
  LogEntry, LoreToggles, MediaOverrides, ModifierLedger, OpeningPlacement, OpeningRecord, OpeningSetup, OwnedTraitStates, PersonaRef, PlaceholderRolls,
  PlayerStat, RuntimeItem, SceneEntity, SkillCooldowns, Trait, UniqueStates, WeatherKind, WorldOptionValues,
} from '@/types';
import { openingBeforeOf } from '@/lib/saveCodec';
import { numberStat, PIER, RESTLESS, STEADY } from './worlds';

/** The live values a playthrough sets, by the provider's names. The turn's entity stat changes run from `entityStatBaseline` to `entityStats`. */
export interface Playthrough {
  globalStats?: PlayerStat[];
  globalTraits?: Trait[];
  disabledTraitIds?: string[];
  appliedTraitValues?: AppliedTraitValues;
  cascadeOffTraitIds?: CascadeOffTraitIds;
  ownedTraits?: OwnedTraitStates;
  entityStatBaseline?: EntityStatValues;
  entityStats?: EntityStatValues;
  entityPositions?: EntityPositions;
  uniqueStates?: UniqueStates;
  genericStates?: GenericStates;
  entityHides?: EntityHides;
  metEntities?: string[];
  seededOwnerIds?: string[];
  playedLibraryPersonaIds?: string[];
  strangerAliases?: Record<string, string>;
  codePins?: CodePins;
  loreToggles?: LoreToggles;
  mediaOverrides?: MediaOverrides;
  worldOptionValues?: WorldOptionValues;
  itemInstances?: ItemInstance[];
  runtimeItems?: RuntimeItem[];
  itemEffects?: ItemEffectLedger;
  modifiers?: ModifierLedger;
  skillCooldowns?: SkillCooldowns;
  bodies?: BodyRuntime;
  visibleEntities?: SceneEntity[];
  discoveredEntities?: DiscoveredEntity[];
  suppressedCharacterNames?: string[];
  logEntries?: LogEntry[];
  gameplayText?: string;
  currentLocation?: GameLocation;
  gameTime?: number;
  startHour?: number;
  weather?: WeatherKind;
  playerStartLocationId?: string;
  openingPlacement?: OpeningPlacement;
  fullMessageHistory?: ChatMessage[];
  characterData?: CharacterData;
  choices?: string[];
  isGameStarted?: boolean;
  playerNotes?: string;
  /** How many rollback states to hold: each a snapshot of the playthrough as set. */
  rollbackStates?: number;
  runtimeDictionaries?: Dictionary[];
  placeholderRolls?: PlaceholderRolls;
  memoryPins?: Record<string, 'keep' | 'drop'>;
  entityVisualPreference?: EntityVisualPreference;
  personaRef?: PersonaRef;
  turnTextEdits?: TurnTextEdits;
  memoryNotes?: MemoryNote[];
  sceneImages?: Record<string, string[]>;
  actionAttachments?: Record<string, ImageAttachment[]>;
  scriptTells?: TellMap;
  mentionReadings?: MentionReadingMap;
  mentionCorrections?: MentionCorrectionMap;
  /** The Action List and the newest turn's sent list, each holding a snapshot of the playthrough as set. */
  actionListed?: boolean;
  openingAction?: string;
  drawnOpening?: OpeningKey;
  playthroughSeed?: string;
  /** The setup of its opening record, whose `before` is a snapshot of the playthrough. */
  openingSetup?: OpeningSetup;
  /** Runtime only, never written: set so a later load shows that it resets them. */
  entityImageIndex?: Record<string, number>;
  locationImageIndex?: Record<string, number>;
  selectedEntityId?: string;
  pendingAttachments?: ImageAttachment[];
}

const grit = (value: number): PlayerStat => ({
  id: 'grit', name: 'Grit', type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [], value, baseMin: 0, baseMax: 100, baseRegen: 0,
});

const turn = (turnId: string, narration: string) => JSON.stringify({ narration, choices: ['Wait.'], stat_changes: [], turnId });
const HISTORY: ChatMessage[] = [
  { role: 'user', content: 'START GAME' },
  { role: 'assistant', content: turn('turn-1', 'The pier creaks under the tide.') },
  { role: 'user', content: 'I wait.' },
  { role: 'assistant', content: turn('turn-2', 'Wren sets down a lamp.') },
];

/** An image with no bytes, which every image reader accepts. */
const NO_BYTES = 'data:image/webp;base64,';

/** A playthrough with every field set. */
export const FULL_PLAYTHROUGH: Required<Playthrough> = {
  globalStats: [grit(40)],
  globalTraits: [STEADY, RESTLESS],
  disabledTraitIds: ['restless'],
  appliedTraitValues: { steady: { grit: 5 } },
  cascadeOffTraitIds: { global: ['restless'], owners: { wren: ['brave'] } },
  ownedTraits: { wren: { chosen: ['brave'], disabled: ['brave'] } },
  entityStatBaseline: { wren: [numberStat('calm', 'Calm', 50)] },
  entityStats: { wren: [numberStat('calm', 'Calm', 55)] },
  entityPositions: { wren: 'pier', bram: 'cellar', mara: 'cellar' },
  uniqueStates: { wren: { startId: 'at-pier', lastRun: 420 }, bram: { startId: 'at-cellar', lastRun: 420 }, mara: { startId: 'at-pier', lastRun: 120 } },
  genericStates: { crowd: { 'crowd-start': { position: 'pier', lastRun: 420 } } },
  entityHides: { crowd: 'pier' },
  metEntities: ['wren'],
  seededOwnerIds: ['wren', 'bram'],
  playedLibraryPersonaIds: ['library-heron'],
  strangerAliases: { bram: 'the cook' },
  codePins: { mood: 'calm' },
  loreToggles: { harbor: { enabled: true } },
  mediaOverrides: { music: 'tide-song' },
  worldOptionValues: { difficulty: 'hard' },
  itemInstances: [{ id: 'lamp-1', item: { kind: 'item', itemId: 'lamp' }, where: { kind: 'you' }, quantity: 1, visibility: 'visible' }],
  runtimeItems: [{ id: 'pebble', name: 'Pebble' }],
  itemEffects: { firstObtained: { wren: ['lamp'] } },
  modifiers: { wren: [{ copyId: 'copy-1', origin: { kind: 'row', itemId: 'lamp', rowId: 'glow' }, startedAt: 60, values: { calm: 1 } }] },
  skillCooldowns: { wren: { 'steady-hand': 96 } },
  bodies: { sourcesOn: [{ kind: 'trait', ownerId: null, traitId: 'steady' }] },
  visibleEntities: [{ name: 'Wren', revealed: true }, { name: 'Bram', alias: 'the cook', revealed: false }],
  discoveredEntities: [{ entity: { id: 'runtime-kit', name: 'Kit' }, locationId: 'pier', sourceTurnId: 'turn-2' }],
  suppressedCharacterNames: ['Stranger'],
  logEntries: [{ text: 'You arrive at the pier.', gameTime: 0, repeat: 0, kind: 'world' }],
  gameplayText: 'Wren sets down a lamp.',
  currentLocation: PIER,
  gameTime: 90,
  startHour: 7,
  weather: 'rain',
  playerStartLocationId: 'pier',
  openingPlacement: { positions: { wren: 'pier' }, genericPlaces: { crowd: ['pier'] } },
  fullMessageHistory: HISTORY,
  characterData: { bodyMorphs: { height: 0.5 }, currentHairStyle: 'short', hairLength: 1, chosenVrm: null },
  choices: ['Wait.', 'Leave.'],
  isGameStarted: true,
  playerNotes: 'Ask Wren about the lamp.',
  rollbackStates: 2,
  runtimeDictionaries: [{ id: 'harbor', name: 'Harbor', entries: [] }],
  placeholderRolls: { world: { hair: 'red' }, unique: { 'wren-eyes': 'green' } },
  memoryPins: { 'turn-1': 'keep' },
  entityVisualPreference: { wren: 'image' },
  personaRef: { source: 'world', entityId: 'wren' },
  turnTextEdits: { 'turn-1': { memory: { text: 'The tide was high.', source: 'player' } } },
  memoryNotes: [{ id: 'note-1', text: 'Wren owes a favor.', anchorTurn: 2 }],
  sceneImages: { 'turn-1': [NO_BYTES] },
  actionAttachments: { 'turn-2': [{ id: 'attachment-1', mime: 'image/webp', dataUrl: NO_BYTES }] },
  scriptTells: { 'turn-2': [{ text: 'A bell rings.', timing: 'after' }] },
  mentionReadings: {
    'turn-2': { model: 'small', version: 3, textHash: '22:abc', reading: { mentions: [{ start: 0, end: 4, entityId: 'wren' }], quotes: [] } },
  },
  mentionCorrections: { 'turn-2': { textHash: '22:abc', corrections: [{ kind: 'mention', start: 0, end: 4, entityId: 'wren' }] } },
  actionListed: true,
  openingAction: 'I walk the pier.',
  drawnOpening: { ownerId: null, openingId: 'dawn', locationId: 'pier' },
  playthroughSeed: 'full-seed',
  openingSetup: { traits: ['steady'], ownedTraits: { wren: ['restless'] }, options: { hard: true }, mintedIds: ['minted-1'], startLogLines: 1 },
  entityImageIndex: { wren: 1 },
  locationImageIndex: { pier: 1 },
  selectedEntityId: 'wren',
  pendingAttachments: [{ id: 'attachment-2', mime: 'image/webp', dataUrl: NO_BYTES }],
};

/** A started playthrough with scene images and little else. */
export const ILLUSTRATED_PLAYTHROUGH: Playthrough = {
  fullMessageHistory: HISTORY,
  gameplayText: 'Wren sets down a lamp.',
  isGameStarted: true,
  rollbackStates: 1,
  sceneImages: { 'turn-1': [NO_BYTES], 'turn-2': [NO_BYTES, NO_BYTES] },
};

/** The Action List built from one snapshot of the playthrough, as play records it. */
export const actionListOf = (snapshot: ActionSnapshot): ListedAction<ActionSnapshot>[] => [
  { id: 'use-lamp', facts: { kind: 'use', item: { key: 'lamp', name: 'Lamp' }, instanceId: 'lamp-1' }, count: 1, hidden: false, snapshots: [snapshot] },
];

/** The rollback states, the Action List, the sent list and the opening record `p` holds, each from one `snapshot` of it. */
export function playedStates(p: Playthrough, snapshot: GameState): {
  rollbackStates: GameState[];
  actionList: ListedAction<ActionSnapshot>[];
  sentActions: SentActionMap<ActionSnapshot>;
  openingRecord: OpeningRecord;
} {
  const listed: ActionSnapshot = { state: snapshot, persona: p.personaRef ?? null };
  return {
    rollbackStates: Array.from({ length: p.rollbackStates ?? 0 }, () => snapshot),
    actionList: p.actionListed ? actionListOf(listed) : [],
    sentActions: p.actionListed ? { 'turn-2': { told: true, entries: actionListOf(listed), after: listed } } : {},
    openingRecord: p.openingSetup ? { setup: p.openingSetup, before: openingBeforeOf(snapshot, listed.persona) } : {},
  };
}
