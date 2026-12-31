// Storage is real (in-memory) rather than mocked: GameDataProvider opens IndexedDB on mount, and the
// model library behind the player VRM reads it too. Must be imported before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { GameDataProvider, useGameData } from '@/contexts/GameDataContext';
import { GameplayProvider, usePlaythroughStore } from '@/contexts/GameplayContext';
import { GameActionsContext, type GameActionsHost } from '@/contexts/GameActionsContext';
import type { GameActions } from '@/lib/gameActions/gameActions';
import { CLOCK_PANEL_SHAPE, type ClockPanelActions } from '@/lib/gameActions/clockPanelActions';
import { NARRATION_TOOL_SHAPE, type NarrationToolActions } from '@/lib/gameActions/narrationToolActions';
import { PAGE_HISTORY_SHAPE, type PageHistoryActions } from '@/lib/gameActions/pageHistoryActions';
import { NEW_GAME_SHAPE } from '@/lib/gameActions/newGameActions';
import { SAVE_SHAPE } from '@/lib/gameActions/saveActions';
import { SCENE_IMAGE_SHAPE, type SceneImageActions } from '@/lib/gameActions/sceneImageActions';
import { TURN_SHAPE, type TurnActions } from '@/lib/gameActions/turnActions';
import type { FamilyShape } from '@/lib/gameActions/familyShape';
import { createPlayContext, type PlayInputs } from '@/lib/gameActions/playContext';
import { useGameViewStore } from '@/contexts/GameViewStoreContext';
import type { GameViewState } from '@/lib/gameViewState';
import type { TraitCascade } from '@/components/game/SetupTraitList';
import type { InventoryPanelSettle } from '@/components/game/useInventoryPanel';
import type { CommandChoices, TTSProgress } from '@/lib/gameViewState';
import type { ScriptImageTell } from '@/lib/scriptTells';
import { createRunControl } from '@/lib/gameActions/runControl';
import { deltasShown } from '@/lib/statDeltaState';
import type { OwnerId } from '@/lib/scope';
import type { PlaythroughStore } from '@/lib/playthroughState';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import { setGameplayText } from '@/lib/gameplayTextStore';
import { pageAssistantIndex } from '@/lib/turnHistory';
import { rescanSceneOver } from '@/lib/gameActions/narrationToolActions';
import { LeftPanel, MiddlePanel, RightPanel } from '@/components/game/GamePanels';
import { TooltipProvider } from '@/components/ui/tooltip';

import { castCourses } from '@/lib/entityKind';
import { storyMinute } from '@/lib/gameClock';
import { EMPTY_BOOK, type PositionBook } from '@/lib/positionEngine';
import { placeAll, positionWorld } from '@/lib/positionPlay';
import { resolveStartingLocation } from '@/lib/startingLocation';
import { migrateWorld } from '@/lib/version';
import type { PersonaRef, AITurnResult, ChatMessage, Entity, EntityStatChanges, EntityStatValues, GameState, ItemInstance, PlayerStat, SceneEntity, Stat, Trait, World } from '@/types';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

/**
 * Render helper for the three gameplay panels (`GamePanels.tsx`).
 *
 * The panels are thin readers of three contexts — Settings, GameData (the authored world) and Gameplay
 * (the live playthrough) — and GameViewer, which owns every callback they take, is far too large to mount in
 * a test. So the real providers go up, the runtime state is staged into them, and the panel under test runs
 * for real against spy callbacks.
 *
 * Two dependencies can't run in jsdom and are stubbed by the calling test file (`vi.mock` is hoisted per
 * file, so it can't live here):
 *
 * ```ts
 * vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
 * vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));
 * ```
 *
 * The VRM stub is only load-bearing for `LeftPanel` with a player model staged; the TTS stub is what lets a
 * test put a panel into its "audio exists" state.
 */

/** The Game Actions a panel takes from its context, kept here under today's handler prop names as spies. */
type MiddleActionProps = TurnActions & SceneImageActions & PageHistoryActions
  & Pick<NarrationToolActions, 'onRegenerateTTS' | 'onDismissCommandPreview' | 'onRescanNarration' | 'runSlashCommand'>;
type LeftActionProps = Pick<NarrationToolActions, 'onRegenerateMemory' | 'onRegenerateDiary'>;
type RightActionProps = Partial<Pick<ClockPanelActions, 'onSetClock' | 'queueSkill' | 'cancelSkill'>> & Pick<ClockPanelActions, 'onToggleTrait' | 'onChangeWorldOption' | 'onPersonaChange' | 'onDismissTraitCascade'>
  & { onRegenerateStats: (page: number) => void };
type ActionSpies = Partial<MiddleActionProps & LeftActionProps> & Partial<RightActionProps>;

/** Methods that call the spy the latest render supplied, or one fresh spy kept for a test that left it out. */
const familyOf = <T,>(shape: FamilyShape<T>, latest: () => Record<string, unknown>): T => {
  const fallback: Record<string, unknown> = {};
  return Object.fromEntries(Object.keys(shape).map((key) => [key, (...args: unknown[]) => {
    const spy = latest()[key] ?? (fallback[key] ??= vi.fn());
    return (spy as (...a: unknown[]) => unknown)(...args);
  }])) as T;
};

/** A Game Actions host whose methods are the spies, and a fresh spy for any the test left out. */
function recordingHost(latest: () => ActionSpies, settle: () => InventoryPanelSettle | undefined): GameActionsHost {
  const bag = (): Record<string, unknown> => {
    const spies = latest();
    return { ...spies, handleRegenerateStats: spies.handleRegenerateStats ?? spies.onRegenerateStats };
  };
  const actions: GameActions = {
    turn: familyOf(TURN_SHAPE, bag),
    sceneImage: familyOf(SCENE_IMAGE_SHAPE, bag),
    pageHistory: familyOf(PAGE_HISTORY_SHAPE, bag),
    clockPanel: familyOf(CLOCK_PANEL_SHAPE, bag),
    narrationTools: familyOf(NARRATION_TOOL_SHAPE, bag),
    save: familyOf(SAVE_SHAPE, bag),
    newGame: familyOf(NEW_GAME_SHAPE, bag),
  };
  // A test's own settle stands in for the Action List Runner: its `act` lands the fact, its `runUnlisted` sees the ops.
  const { play, set } = createPlayContext();
  const listRunner = {
    act: (facts: never) => settle()?.act(facts) ?? 'refused',
    runUnlisted: (run: () => void) => { run(); },
  };
  const listLanding = {
    inventory: {
      instances: () => [],
      apply: (instances: never[], ops: never[]) => { settle()?.runUnlisted(ops); return instances; },
      commit: () => {},
    },
  };
  set({ listRunner, listLanding, playWorld: { playEntities: [] }, libraryPersona: { libraryPersona: null, personaPending: false } } as unknown as PlayInputs);
  return { actions, runControl: createRunControl(), play, provide: () => {}, setInputs: () => {} };
}

/** Gives the panel its Game Actions from the spies; one host per mount. */
// eslint-disable-next-line react-refresh/only-export-components -- test-only module; nothing is hot-reloaded
const WithActions = ({ spies, settle, children }: { spies: ActionSpies; settle?: InventoryPanelSettle; children: ReactNode }) => {
  const latest = useRef(spies);
  latest.current = spies;
  const latestSettle = useRef(settle);
  latestSettle.current = settle;
  const [host] = useState(() => recordingHost(() => latest.current, () => latestSettle.current));
  return <GameActionsContext.Provider value={host}>{children}</GameActionsContext.Provider>;
};

/**
 * What the panels took as props before they read their own state. A case still names them: the harness stages each
 * into the store the panel now reads, as GameViewer's own writes would.
 */
interface LegacyMiddleState {
  sceneImageJob?: 'tags' | 'image' | null;
  sceneImageProgress?: number | null;
  sceneImagePreview?: string | null;
  liveTurnId?: string;
  liveShows?: readonly ScriptImageTell[];
  ttsLoaded?: boolean;
  ttsGenerating?: boolean;
  ttsProgress?: TTSProgress | null;
  commandPreview?: boolean;
  commandChoices?: CommandChoices | null;
  commandRunId?: number;
  /** True holds the input as a running turn does; false lets a turn that is waiting still take one. */
  disabled?: boolean;
  /** The images of the viewed turn, or of `sceneTurnId`. */
  sceneImages?: string[];
  sceneTurnId?: string;
}
interface LegacyRightState {
  traitCascade?: TraitCascade | null;
  sceneImageJob?: 'tags' | 'image' | null;
  actionsBusy?: boolean;
  /** The Action List Runner's half of the Inventory panel. */
  inventorySettle?: InventoryPanelSettle;
}

type MiddlePanelProps = ComponentProps<typeof MiddlePanel> & MiddleActionProps & LegacyMiddleState;
/** The rescan defaults to the view's real one, mounted by the harness, unless a case passes its own. */
type HarnessMiddlePanelProps = Omit<MiddlePanelProps, 'onRescanNarration'> & Partial<Pick<MiddlePanelProps, 'onRescanNarration'>>;
/** What the left panel took as props: the harness stages the cast into the world and the prompt into its overview. */
interface LegacyLeftState {
  entities?: Entity[];
  narrationPrompt?: string;
}
type LeftPanelProps = ComponentProps<typeof LeftPanel> & Partial<LeftActionProps> & LegacyLeftState;
type RightPanelProps = ComponentProps<typeof RightPanel> & RightActionProps & LegacyRightState;

/** The live Gameplay context, as the panels see it. */
export type Gameplay = TestGameplay;
/** The live GameData context (the authored world). */
export type GameData = ReturnType<typeof useGameData>;
/** The live Settings context. */
export type Settings = ReturnType<typeof useSettings>;

/** One committed turn: the player's action and the assistant JSON the panels read back. */
export interface TurnFixture {
  /** What the player typed. */
  action?: string;
  narration: string;
  choices?: string[];
  /** Stable turn id — what keys scene images and the memory digest to this turn. */
  turnId?: string;
  /** The booru tag line this turn's images were drawn from. */
  sceneTags?: string;
  /** This turn's frozen player notes. */
  notes?: string;
  /** Who took part, as the narration parse recorded them. */
  entities?: string[];
  /** This turn's memory digest, once the drainer has written one. */
  summary?: string;
  /** Per-character diary entries for this turn. */
  diaries?: Record<string, string>;
  /** The traits the player held on this turn, for the history view's trait list. */
  traits?: Trait[];
  /** The stats as this turn left them, for the history view's stat rows. Defaults to the harness-wide
   *  `stats`, which is what makes every turn read the same unless a case wants them to move. */
  stats?: PlayerStat[];
  /** Who stood in this turn's scene, with each name's reveal state. */
  scene?: SceneEntity[];
  /** Where the player stood when the turn ended. */
  locationId?: string;
  /** Each entity's stat values as this turn left them. */
  entityStats?: EntityStatValues;
  /** What this turn moved each entity stat. */
  entityStatChanges?: EntityStatChanges;
  /** The owned traits each entity held when this turn ended. */
  ownedTraits?: GameState['ownedTraits'];
  /** The Item Instances in play when this turn ended. */
  itemInstances?: ItemInstance[];
  /** The story time when this turn ended; 0 by default. */
  gameTime?: number;
  /** The running Skill cooldowns when this turn ended. */
  skillCooldowns?: GameState['skillCooldowns'];
  /** The weather when this turn ended; absent, the starting weather. */
  weather?: GameState['weather'];
  /** The World Option values when this turn ended. */
  worldOptionValues?: GameState['worldOptionValues'];
  /** The traits switched off when this turn ended. */
  disabledTraitIds?: GameState['disabledTraitIds'];
  /** The script-set media when this turn ended. */
  mediaOverrides?: GameState['mediaOverrides'];
  /** The characters met or added in play when this turn ended. */
  discoveredEntities?: GameState['discoveredEntities'];
}

export interface PanelHarnessOptions {
  /** Committed turns to stage in the message history; drives paging, the narration shown and the turn id. */
  turns?: TurnFixture[];
  /** Which page to view, 1-based. Defaults to the latest (live) page. An earlier page puts the panels into
   *  history mode, which needs one snapshot per turn — those are staged from `turns` automatically. */
  page?: number;
  /** Fields merged over the blank authored world. */
  world?: Partial<World>;
  /** The player's stats, also seeded as the world's stat definitions unless `world.stats` names its own. */
  stats?: PlayerStat[];
  /** The live narration-reveal text, which lives in its own store rather than in context. */
  gameplayText?: string;
  /** Adjust settings before the panel reads them. */
  settings?: (settings: Settings) => void;
  /** Marks the game started, which unlocks the clock. */
  started?: boolean;
  /** Escape hatch for state the options above don't cover; runs last, once, on mount. */
  seed?: (gameplay: Gameplay) => void;
}

/** A minimal authored world, with `overrides` merged over it. */
export function worldFixture(overrides: Partial<World> = {}): World {
  return {
    id: 'test-world',
    worldOverview: {
      name: 'Sedge Landing', description: '', author: '', thumbnail: null, bgm: null,
      systemPrompt: '<NOTES>', tags: [],
    },
    stats: [], locations: [], entities: [], traits: [], statUpdates: [],
    ...overrides,
  } as unknown as World;
}

/** A number stat with a live value, for `stats`. */
export function statFixture(name: string, value: number, overrides: Partial<PlayerStat> = {}): PlayerStat {
  return {
    id: name.toLowerCase(), name, type: 'number', description: '',
    min: 0, max: 100, regen: 0, descriptors: [], value, ...overrides,
  };
}

/** The assistant JSON one turn is stored as. */
function turnContent(turn: TurnFixture): string {
  const content: AITurnResult = {
    narration: turn.narration,
    choices: turn.choices ?? [],
    stat_changes: [],
    ...(turn.turnId ? { turnId: turn.turnId } : {}),
    ...(turn.sceneTags ? { sceneTags: turn.sceneTags } : {}),
    ...(turn.notes ? { notes: turn.notes } : {}),
    ...(turn.entities ? { entities: turn.entities } : {}),
    ...(turn.summary ? { summary: turn.summary } : {}),
    ...(turn.diaries ? { diaries: turn.diaries } : {}),
  };
  return JSON.stringify(content);
}

/** The assistant turn stored for `page`, parsed back out of a history read off Gameplay. Throws if that
 *  page holds no readable turn — a silent `null` here reads as "the field was cleared". */
export function readTurn(history: ChatMessage[], page: number): AITurnResult {
  const message = history[pageAssistantIndex(page, 2)];
  if (!message || message.role !== 'assistant') throw new Error(`no assistant turn on page ${page}`);
  return JSON.parse(message.content) as AITurnResult;
}

/** Turns as the flat action/narration message history the panels page through. */
export function turnHistory(turns: TurnFixture[]): ChatMessage[] {
  return turns.flatMap((turn) => [
    { role: 'user' as const, content: turn.action ?? 'look around' },
    { role: 'assistant' as const, content: turnContent(turn) },
  ]);
}

/** The per-turn mechanical snapshot paging back reads; only the fields the panels display are filled. */
export function snapshotFixture(turn: TurnFixture, stats: PlayerStat[]): GameState {
  return {
    globalStats: turn.stats ?? stats,
    globalTraits: turn.traits ?? [],
    ...(turn.ownedTraits ? { ownedTraits: turn.ownedTraits } : {}),
    ...(turn.entityStats ? { entityStats: turn.entityStats } : {}),
    ...(turn.skillCooldowns ? { skillCooldowns: turn.skillCooldowns } : {}),
    ...(turn.itemInstances ? { itemInstances: turn.itemInstances } : {}),
    ...(turn.entityStatChanges ? { entityStatChanges: turn.entityStatChanges } : {}),
    ...(turn.weather ? { weather: turn.weather } : {}),
    ...(turn.worldOptionValues ? { worldOptionValues: turn.worldOptionValues } : {}),
    ...(turn.disabledTraitIds ? { disabledTraitIds: turn.disabledTraitIds } : {}),
    ...(turn.mediaOverrides ? { mediaOverrides: turn.mediaOverrides } : {}),
    ...(turn.discoveredEntities ? { discoveredEntities: turn.discoveredEntities } : {}),
    visibleEntities: turn.scene ?? [],
    ...(turn.locationId ? { locationId: turn.locationId } : {}),
    logEntries: [],
    gameplayText: turn.narration,
    gameTime: turn.gameTime ?? 0,
    fullMessageHistory: [],
    characterData: null,
    choices: turn.choices ?? [],
    isGameStarted: true,
    timestamp: '2026-01-01T00:00:00.000Z',
    worldName: null,
    playerNotes: '',
    previousStateIndex: null,
    stateVersion: 2,
  };
}

/** Stage a committed history (and the snapshots that make paging back work) into Gameplay. */
function seedTurns(gameplay: Gameplay, turns: TurnFixture[], page: number, stats: PlayerStat[], book: PositionBook): void {
  const history = turnHistory(turns);
  gameplay.setFullMessageHistory(history);
  // Each turn's snapshot holds where the cast stood, as a real one does.
  const standing = { entityPositions: book.positions, uniqueStates: book.uniques, genericStates: book.generics, entityHides: book.hides };
  gameplay.setGameStates(turns.map((turn) => ({ ...standing, ...snapshotFixture(turn, stats) })));
  // GameViewer shows the viewed page's pair; the panels read this rather than slicing the history themselves.
  gameplay.setDisplayedMessages(history.slice((page - 1) * 2, page * 2));
  gameplay.setChoices(turns[turns.length - 1]?.choices ?? []);
  if (page < turns.length) gameplay.setUserPage(page);
}

/** Places `world`'s cast where a new game at its starting location opens, as play does before any panel reads it. */
function placeAtOpening(gameplay: Gameplay, world: World): PositionBook {
  const start = resolveStartingLocation(world.locations ?? [], null)?.id;
  const book = placeAll(EMPTY_BOOK, positionWorld(
    castCourses(world.entities ?? []), storyMinute(0), start, world.locations ?? [], world.connections ?? [], () => 0, start,
  ));
  gameplay.setEntityPositions(book.positions);
  gameplay.setUniqueStates(book.uniques);
  gameplay.setGenericStates(book.generics);
  gameplay.setEntityHides(book.hides);
  return book;
}

/** Mounts the providers, stages state once, and exposes the live contexts to the caller. */
// eslint-disable-next-line react-refresh/only-export-components -- test-only module; nothing is hot-reloaded
const Stage =({ options, stats, expose, children }: {
  options: PanelHarnessOptions;
  stats: PlayerStat[];
  expose: (contexts: { gameplay: Gameplay; gameData: GameData; settings: Settings; store: PlaythroughStore }) => void;
  children: ReactNode;
}) => {
  const gameplay = useTestGameplay();
  const gameData = useGameData();
  const settings = useSettings();
  const store = usePlaythroughStore();
  expose({ gameplay, gameData, settings, store });

  useEffect(() => {
    const world = worldFixture({ ...options.world, stats: options.world?.stats ?? (stats as unknown as Stat[]) });
    gameData.loadWorldData(world);
    const book = placeAtOpening(gameplay, migrateWorld(world));
    options.settings?.(settings);
    if (options.started) store.set('isGameStarted', true);
    gameplay.setGlobalStats(stats);
    if (options.turns?.length) {
      seedTurns(gameplay, options.turns, options.page ?? options.turns.length, stats, book);
    }
    if (options.gameplayText !== undefined) setGameplayText(options.gameplayText);
    options.seed?.(gameplay);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- stage once, then the panel owns the state

  return <>{children}</>;
};

/** Writes the staged legacy values into the stores the panels read, again whenever a case changes them. */
// eslint-disable-next-line react-refresh/only-export-components -- test-only module; nothing is hot-reloaded
const LegacyStaging = ({ view, sceneImages, turnId, waiting, cascade, busy }: {
  view: Partial<GameViewState>;
  sceneImages?: string[];
  turnId?: string;
  waiting?: boolean;
  cascade?: TraitCascade | null;
  busy?: boolean;
}) => {
  const viewStore = useGameViewStore();
  const store = usePlaythroughStore();
  useLayoutEffect(() => {
    for (const key of Object.keys(view) as (keyof GameViewState)[]) {
      if (!Object.is(viewStore.get(key), view[key])) viewStore.set(key, view[key] as never);
    }
    if (busy !== undefined && viewStore.get('listBusy') !== busy) viewStore.set('listBusy', busy);
    if (waiting) store.set('isWaitingForAI', true);
    if (cascade !== undefined) store.set('traitCascade', cascade);
    if (sceneImages && turnId) store.set('sceneImages', (prev) => ({ ...prev, [turnId]: sceneImages }));
  });
  return null;
};

/** The Game View Store fields a Middle case staged. */
function middleView(legacy: LegacyMiddleState): Partial<GameViewState> {
  const view: Partial<GameViewState> = {};
  const set = <K extends keyof GameViewState>(key: K, value: GameViewState[K] | undefined) => { if (value !== undefined) view[key] = value; };
  set('sceneImageJob', legacy.sceneImageJob);
  set('sceneImageProgress', legacy.sceneImageProgress);
  set('sceneImagePreview', legacy.sceneImagePreview);
  set('liveTurnId', legacy.liveTurnId);
  set('liveShows', legacy.liveShows);
  set('voiceLoaded', legacy.ttsLoaded);
  set('voiceGenerating', legacy.ttsGenerating);
  set('voiceProgress', legacy.ttsProgress);
  set('commandPreview', legacy.commandPreview);
  set('commandChoices', legacy.commandChoices);
  set('commandRunId', legacy.commandRunId);
  if (legacy.disabled !== undefined) view.choicesReady = !legacy.disabled;
  return view;
}

/** Result of rendering a panel: the RTL handles, the resolved props (spies included) and the live contexts. */
export interface PanelHarness<P> extends ReturnType<typeof render> {
  /** The props the panel was rendered with — the callbacks are `vi.fn()` spies. */
  props: P;
  /** Re-render the same panel (and the same providers) with props merged over the current ones. */
  setProps: (next: Partial<P>) => void;
  gameplay: () => Gameplay;
  gameData: () => GameData;
  settings: () => Settings;
  /** Land a stat response as the Turn Landing does: `owner`'s chips show `changes`, then time out. */
  showStatDeltas: (owner: OwnerId, changes: Record<string, number>) => void;
}

/** Shared plumbing: mount `panel(props)` under the provider stack and keep re-renders on the same tree. */
function renderPanel<P extends object>(
  defaults: P,
  overrides: Partial<P>,
  options: PanelHarnessOptions,
  panel: (props: P) => ReactNode,
): PanelHarness<P> {
  installBrowserShims();
  // Settings live in localStorage, so a previous test's toggles would otherwise carry into this one.
  localStorage.clear();
  setGameplayText('');

  const stats = options.stats ?? [];
  let contexts: { gameplay: Gameplay; gameData: GameData; settings: Settings; store: PlaythroughStore } | null = null;
  let props = { ...defaults, ...overrides };

  const tree = () => (
    <TooltipProvider>
    <SettingsProvider>
      <GameDataProvider>
        {/* Gameplay reads the playthrough's placeholder rolls from the session, same as in the app. */}
        <PlaceholderSessionProvider>
        <GameplayProvider>
          <Stage options={options} stats={stats} expose={(c) => { contexts = c; }}>
            <WithActions spies={{}}>{panel(props)}</WithActions>
          </Stage>
        </GameplayProvider>
        </PlaceholderSessionProvider>
      </GameDataProvider>
    </SettingsProvider>
    </TooltipProvider>
  );

  const view = render(tree());
  const live = () => {
    if (!contexts) throw new Error('panel harness: contexts not available (did the render throw?)');
    return contexts;
  };

  return {
    ...view,
    get props() { return props; },
    setProps: (next: Partial<P>) => { props = { ...props, ...next }; view.rerender(tree()); },
    gameplay: () => live().gameplay,
    gameData: () => live().gameData,
    settings: () => live().settings,
    showStatDeltas: (owner, changes) => {
      live().store.set('statDeltas', (prev) => deltasShown(prev, owner, changes));
      live().gameplay.statDeltas.timeChips();
    },
  };
}

/** Default `MiddlePanel` props: every callback a spy. */
export function middlePanelProps(
  overrides: Partial<MiddlePanelProps> = {},
): HarnessMiddlePanelProps {
  return {
    handlePageChange: vi.fn(),
    handleSendAction: vi.fn(),
    handleKeyPress: vi.fn(),
    handleRollback: vi.fn(),
    handleRegenerate: vi.fn(),
    handleRegenerateChoices: vi.fn(),
    handleRegenerateStats: vi.fn(),
    abortGeneration: vi.fn(),
    onSceneImage: vi.fn(),
    onSceneTags: vi.fn(),
    onCancelSceneImage: vi.fn(),
    onDeleteSceneImage: vi.fn(),
    onTTSClick: vi.fn(),
    onExportStory: vi.fn(),
    onOpenDemoAI: vi.fn(),
    onOpenRoadScene: vi.fn(),
    onRegenerateTTS: vi.fn(),
    onDismissCommandPreview: vi.fn(),
    runSlashCommand: vi.fn(),
    ...overrides,
  };
}

const NO_EXCLUSIONS = {};

/** MiddlePanel with the view's narration rescan, read against the staged world's entities and no exclusions. */
// eslint-disable-next-line react-refresh/only-export-components -- test-only module; nothing is hot-reloaded
const RescanningMiddlePanel = ({ entities, defaultTurnId, onRescanNarration, ...props }: HarnessMiddlePanelProps & { entities: Entity[]; defaultTurnId?: string }) => {
  const playStore = usePlaythroughStore();
  const rescan = (page: number, narration: string) => rescanSceneOver(playStore, { entities, exclusions: NO_EXCLUSIONS }, page, narration);
  const { onTTSClick, onExportStory, onOpenDemoAI, onOpenRoadScene, storyWidth, onStoryWidthChange } = props;
  return (
    <WithActions spies={{ ...props, onRescanNarration: onRescanNarration ?? rescan }}>
      <LegacyStaging
        view={middleView(props)}
        sceneImages={props.sceneImages}
        turnId={props.sceneTurnId ?? defaultTurnId}
        waiting={props.disabled === true}
      />
      <MiddlePanel {...{ onTTSClick, onExportStory, onOpenDemoAI, onOpenRoadScene, storyWidth, onStoryWidthChange }} />
    </WithActions>
  );
};

/** Render the narration panel over a staged playthrough. */
export function renderMiddlePanel(
  overrides: Partial<MiddlePanelProps> = {},
  options: PanelHarnessOptions = {},
): PanelHarness<HarnessMiddlePanelProps> {
  const entities = options.world?.entities ?? [];
  return renderPanel(
    middlePanelProps(overrides),
    {},
    options,
    (props) => <RescanningMiddlePanel {...props} entities={entities} defaultTurnId={options.turns?.[(options.page ?? options.turns.length) - 1]?.turnId} />,
  );
}

/** Render the character/notes/memory/log panel over a staged playthrough. */
export function renderLeftPanel(
  overrides: Partial<LeftPanelProps> = {},
  options: PanelHarnessOptions = {},
): PanelHarness<LeftPanelProps> {
  const defaults: LeftPanelProps = { onEntityClick: vi.fn(), onStrangerClick: vi.fn() };
  const { entities, narrationPrompt, ...panelOverrides } = overrides;
  const staged: PanelHarnessOptions = {
    ...options,
    world: {
      ...options.world,
      ...(entities && !options.world?.entities ? { entities } : {}),
      ...(narrationPrompt !== undefined
        ? { worldOverview: { ...(options.world?.worldOverview ?? worldFixture().worldOverview), promptOverrides: { systemPrompt: narrationPrompt } } }
        : {}),
    },
  };
  return renderPanel(defaults, panelOverrides, staged, (props) => <WithActions spies={props}><LeftPanel {...props} /></WithActions>);
}

/** Render any in-game node, such as a hook probe, under the same providers and staging as the panels. */
export function renderInGame(node: ReactNode, options: PanelHarnessOptions = {}): PanelHarness<object> {
  return renderPanel({}, {}, options, () => node);
}

/** RightPanel whose persona change sets the persona, as the view's Action List Runner does, then reports to the spy. */
// eslint-disable-next-line react-refresh/only-export-components -- test-only module; nothing is hot-reloaded
const PersonaSettingRightPanel = ({ onPersonaChange, ...props }: RightPanelProps) => {
  const { setPersonaRef } = useTestGameplay();
  const setsPersona = (ref: PersonaRef, name: string | null) => { setPersonaRef(ref); onPersonaChange(ref, name); return true; };
  const settle = props.inventorySettle;
  const { onLocationClick, onTravel, collapsed, placement, railOpen, onRailOpen, onRailClose } = props;
  return (
    <WithActions spies={{ ...props, onPersonaChange: setsPersona }} settle={settle}>
      <LegacyStaging
        view={props.sceneImageJob === undefined ? {} : { sceneImageJob: props.sceneImageJob }}
        cascade={props.traitCascade}
        busy={settle ? !!settle.busy || props.actionsBusy === true : props.actionsBusy}
      />
      <RightPanel {...{ onLocationClick, onTravel, collapsed, placement, railOpen, onRailOpen, onRailClose }} />
    </WithActions>
  );
};

/** Render the stats/traits/location panel over a staged playthrough. */
export function renderRightPanel(
  overrides: Partial<RightPanelProps> = {},
  options: PanelHarnessOptions = {},
): PanelHarness<RightPanelProps> {
  const defaults: RightPanelProps = {
    onLocationClick: vi.fn(),
    onTravel: vi.fn(),
    onToggleTrait: vi.fn(),
    onChangeWorldOption: vi.fn(),
    onPersonaChange: vi.fn(),
    onDismissTraitCascade: vi.fn(),
    onRegenerateStats: vi.fn(),
  };
  // The clock is locked until the game starts, so a test that gives it a handler starts the game.
  const started = overrides.onSetClock ? { started: true } : {};
  return renderPanel(defaults, overrides, { ...options, ...started }, (props) => <PersonaSettingRightPanel {...props} />);
}

/**
 * Element measurement for the Chat body, which jsdom lacks: every size reads 0 there, so the virtualizer
 * would mount no turns. The scroller reports a viewport tall enough to hold every staged turn, and each turn
 * a fixed height. The virtualizer reads `offsetWidth`/`offsetHeight` for both. Returns the restore.
 */
export function stubChatLayout(): () => void {
  const height = (el: HTMLElement) => (el.hasAttribute('data-chat-scroller') ? 100_000 : 120);
  const realHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
  const realWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return height(this); } });
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 600 });
  return () => {
    if (realHeight) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', realHeight);
    if (realWidth) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', realWidth);
  };
}

/** jsdom gaps the panels hit on mount: `matchMedia` (theme, mobile layout, reduced motion) and the endpoint
 *  probes the settings provider fires on a ~1.2s timer — a test that waits that long would otherwise reach
 *  the real network. Every probe treats a failure as "couldn't detect", so refusing them changes nothing the
 *  panels see. A `fetch` the test mocked itself is left alone. */
function installBrowserShims(): void {
  if (typeof window.matchMedia !== 'function') {
    window.matchMedia = ((query: string) => ({
      matches: false, media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {},
      addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  }
  if (!vi.isMockFunction(globalThis.fetch)) {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline (panel harness)'))));
  }
}
