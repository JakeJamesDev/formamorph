/**
 * The Action List Runner over its own Playthrough Store and the module's real handlers, for tests at the module's
 * interface. The play reads are the real ones over a small world; the effects record their calls. No world script
 * runs.
 */
import { namesAsStored } from '@/lib/turnParticipants';
import { actionItemKey } from '@/lib/actionList';
import { actionListOver } from '@/lib/actionListLanding';
import { createActionListRunner, type ActionListRunner } from '@/lib/actionListRunner';
import { createPlayReads, type PlayContext, type PlayWorld } from '@/lib/playReads';
import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState, type PlaythroughStore } from '@/lib/playthroughState';
import { withMembership } from '@/lib/entityPlaces';
import { buildStateSnapshot } from '@/lib/saveCodec';
import { actionTotals } from '@/lib/statCodeTurn';
import { routedLandTarget, storeLandTarget } from '@/lib/turnPipeline/landTarget';
import type { ScriptLandingContext } from '@/lib/turnPipeline/scriptLanding';
import type { TurnScriptsPort } from '@/lib/turnPipeline/scriptLandingTurn';
import { bodyFixture } from '@/test/bodyFixture';
import { stat, strength } from '@/test/scriptLandingFixture';
import { fakeTurnLandingPort } from '@/test/turnLandingFakePort';
import type { OutsideActions } from '@/lib/gameActions/outsideActions';
import type { Connection, Entity, GameLocation, Item, ItemInstance, PersonaRef, RuntimeItem, Slot, Trait, ValuedWorldOption } from '@/types';

export const harbor: GameLocation = { id: 'harbor', name: 'Harbor', isStarting: true, ambientSound: { mediaId: 'gulls' } };
/** Under a roof, so rain outside reads as a change on the way in. */
export const market: GameLocation = { id: 'market', name: 'Market', sheltered: true };
const road: Connection = { id: 'road', a: 'harbor', b: 'market', aToB: {}, bToA: {} };
export const mira = withMembership<Entity>({ id: 'mira', name: 'Mira', persona: true }, ['harbor']);
export const rook = withMembership<Entity>({ id: 'rook', name: 'Rook', persona: true }, ['harbor']);
export const asMira: PersonaRef = { source: 'world', entityId: 'mira' };
export const asRook: PersonaRef = { source: 'world', entityId: 'rook' };
/** A trait the player may switch in play. */
export const bold: Trait = { id: 'bold', name: 'Bold', modifiers: [], playerToggle: true };
/** A mid-game Option. */
export const lit: ValuedWorldOption = { id: 'lit', name: 'Lanterns Lit', type: 'boolean', shownToPlayer: true, midGame: true, default: false };
const hand: Slot = { id: 'hand', name: 'Hand' };
const humanoid = bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'hand' }] });
const gem: Item = { id: 'gem', name: 'Gem', stackable: true, modifiers: [], equipRequires: [], uses: 3 };
const sword: Item = { id: 'sword', name: 'Sword', stackable: false, modifiers: [], equipRequires: [], slotRule: { mode: 'either', slotIds: ['hand'] } };
const pebble: Item = { id: 'pebble', name: 'Pebble', stackable: true, modifiers: [], equipRequires: [] };
export const note: RuntimeItem = { id: 'note', name: 'Note', description: 'Blank.' };
export const noteKey = actionItemKey({ kind: 'runtime', runtimeItemId: 'note' });
/** Strength 6, Calm 3. */
export const START_STATS = [strength(6), stat({ id: 'calm', name: 'Calm', value: 3 })];

const instance = (id: string, itemId: string, over: Partial<ItemInstance> = {}): ItemInstance =>
  ({ id, item: { kind: 'item', itemId }, where: { kind: 'you' }, quantity: 1, visibility: 'visible', ...over });
/** Two gems held, a sword held, a worn sword, three pebbles on the harbor's ground. */
export const INSTANCES: ItemInstance[] = [
  instance('c-gem', 'gem', { quantity: 2 }),
  instance('c-sword', 'sword'),
  instance('c-worn', 'sword', { equipped: { slotId: 'hand', order: 1 } }),
  instance('c-pebble', 'pebble', { quantity: 3, where: { kind: 'location', id: 'harbor' } }),
];

const world: PlayWorld = {
  traits: [bold], traitGroups: [], locations: [harbor, market], connections: [road], playEntities: [mira, rook],
  playStats: [], statGroups: [], options: [lit], items: [gem, sword, pebble], slots: [hand], bodies: [humanoid], effects: [],
  worldOverview: null, stats: [], worldPlaceholders: [], placeholderGroups: [], placeholders: [], placeholderOwners: new Map(),
  dictionaries: [], currencies: [], placements: [],
};
const playContext: PlayContext = {
  libraryPersona: null, session: { placeholders: [], rolls: {} }, verbatimTurns: 1, characterMentions: false,
  switches: { timeContext: false, aiClock: false, startWeatherSet: false },
  participants: () => namesAsStored,
};

/** One turn at the harbor whose narration names Rook, so he is in scene. */
const HISTORY = [
  { role: 'user' as const, content: 'Look around.' },
  { role: 'assistant' as const, content: JSON.stringify({ turnId: 't1', narration: 'Rook waves.', choices: [], entities: ['Rook'] }) },
];

export interface ListFixture {
  runner: ActionListRunner;
  store: PlaythroughStore;
  state(): PlaythroughState;
  /** The effect calls in order, by name. */
  calls: string[];
  /** The play signal each clock edit landed under. */
  clockSignals: (AbortSignal | undefined)[];
  flags: { viewingPast: boolean; mounted: boolean };
}

/** `outsideActions`: the queue a Script Landing holds the list's actions in (Q6). */
export function listFixture(over: Partial<PlaythroughState> = {}, { outsideActions }: { outsideActions?: OutsideActions } = {}): ListFixture {
  const start: PlaythroughState = {
    ...emptyPlaythrough(), personaRef: asMira, currentLocation: harbor, gameTime: 10, isGameStarted: true,
    globalStats: START_STATS, itemInstances: INSTANCES, runtimeItems: [note],
    seededOwnerIds: ['mira'], fullMessageHistory: HISTORY, ...over,
  };
  const store = createPlaythroughStore({
    ...start, gameStates: [buildStateSnapshot(start, { timestamp: 't', gameplayText: '', currentPage: 1 })],
  });
  const calls: string[] = [];
  const clockSignals: (AbortSignal | undefined)[] = [];
  const flags = { viewingPast: false, mounted: true };
  const target = routedLandTarget(storeLandTarget(store), () => null);
  const reads = (state: PlaythroughState) => createPlayReads(state, world, playContext);
  const scriptContext: ScriptLandingContext = {
    mounted: () => flags.mounted,
    playSignal: () => ({ aborted: false }),
    turnRead: () => ({ action: 'wait', number: 1, narration: '', choices: [] }),
    assemble: () => null,
    turnRunning: () => false,
    reroll: () => null,
    items: world.items,
    effects: [],
    skills: [],
    holderOf: () => ({ kind: 'you' }),
    resolvePH: (text) => text,
    itemRunGeneration: () => 0,
    runningTurn: () => null,
    diaryNames: {},
  };
  const scriptPort: TurnScriptsPort = {
    log: (line) => { calls.push(`log:${line}`); },
    callouts: () => {},
    startTotals: () => actionTotals(() => {}),
    statDiagnostics: () => {},
    chipsShown: () => {},
    weatherChange: (change) => { if (change) calls.push('weatherChange'); },
  };
  let ids = 0;
  const { port } = actionListOver({
    scripts: { target, reads, context: scriptContext, port: scriptPort },
    context: {
      world,
      libraryPersona: () => null,
      ...(outsideActions && { outsideActions }),
      viewingPast: () => flags.viewingPast,
      clockLanding: (play) => {
        clockSignals.push(play);
        // `never`: the fake lands the clock edit's own steps, whatever its code-state type.
        return fakeTurnLandingPort({ store }).landing as never;
      },
    },
    port: {
      systemLog: (line) => { calls.push(`systemLog:${line}`); },
      ambientSound: (sound) => { calls.push(`ambientSound:${String(sound)}`); },
      restoreFailed: () => { calls.push('restoreFailed'); },
      itemRunsEnded: () => { calls.push('itemRunsEnded'); },
      newId: () => { ids += 1; return `id${ids}`; },
    },
  });
  const runner = createActionListRunner(() => port);
  return { runner, store, state: () => store.snapshot() as PlaythroughState, calls, clockSignals, flags };
}
