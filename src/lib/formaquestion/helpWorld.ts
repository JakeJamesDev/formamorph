/**
 * The open world for Formaquestion. The game and the editor register it while they show; the help window
 * reads the newest one when a question is sent, and Try It reads it too. No registration means no world is
 * open: a Tool runs on an empty snapshot, and the code test checks no names.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { playBlock } from '@/lib/supporterCopy';
import type { StatCodeWorld } from '@/lib/statCodeTestRun';
import type { ToolSnapshot } from '@/lib/tools/toolSnapshot';
import type { DictionaryEntry, SupporterCopyMarker } from '@/types';
import type { EntityDraft } from './entityBlock';
import type { GameWorldInput } from './gameWorld';
import type { WorldSource } from './helpWorldSource';
import { worldIndexOf } from './worldIndex';
import type { WorldIndexInput } from './worldKinds/worldLists';

/** What a Tool reads. In game, `fired` fills each dictionary book's script entries with the question's fired entries. */
export type ToolSnapshotSource = (fired?: readonly DictionaryEntry[]) => ToolSnapshot;

/** The open world's authored data: the full world in the editor, the Player View in game. */
export type StatCodeWorldSource = () => StatCodeWorld;

/** The screen a world is open on: it sets how Formaquestion reads the world. */
export type WorldLean = 'editor' | 'game';

/** One open world, as its readers take it. */
export interface OpenWorld {
  lean: WorldLean;
  /** True for a library editor's one-item world. */
  library?: true;
  /** What a Formaquestion Tool reads. */
  snapshot: ToolSnapshotSource;
  /** The authored world the code test reads. */
  authored: StatCodeWorldSource;
  /** The editor's live world, unsaved edits included: what the World Index reads. */
  world?: () => WorldIndexInput;
  /** The game's Player View, story so far and lore: what the game lean reads. */
  game?: () => GameWorldInput;
  /** Opens a world source's item on the screen. Absent: a source is a plain name. */
  open?: (source: WorldSource) => void;
  /** Adds an entity block's draft to the world and shows it: a World Editor's only. */
  addEntity?: (draft: EntityDraft) => void;
  /** The world's Supporter Copy marker: undefined while unread, null for a plain world. */
  supporterCopy?: () => SupporterCopyMarker | null | undefined;
  /** The marker the loaded save carried: null for a plain save. Set by the game view only. */
  carriedSupporterCopy?: () => SupporterCopyMarker | null;
}

/** How a screen registers its world. */
export type OpenWorldOptions = Pick<OpenWorld, 'lean' | 'library' | 'world' | 'game' | 'open' | 'addEntity' | 'supporterCopy' | 'carriedSupporterCopy'>;

export interface HelpWorldRegistry {
  /** Registers a world; the newest registered one is the open world. Returns the step that removes it. */
  register(world: OpenWorld): () => void;
  get(): OpenWorld | undefined;
  subscribe(listener: () => void): () => void;
}

export function createHelpWorldRegistry(): HelpWorldRegistry {
  const worlds: OpenWorld[] = [];
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  return {
    register(world) {
      worlds.push(world);
      notify();
      return () => {
        const at = worlds.lastIndexOf(world);
        if (at === -1) return;
        worlds.splice(at, 1);
        notify();
      };
    },
    get: () => worlds.at(-1),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * Why a trace of `world` can't be exported, or null when it can. An unread marker blocks, and a loaded
 * Supporter save blocks even in a plain world.
 */
export function aiContextExportBlock(world: OpenWorld | undefined): string | null {
  if (!world?.supporterCopy) return null;
  return playBlock(world.supporterCopy(), world.carriedSupporterCopy?.() ?? null, 'exportAiContext');
}

/** The app's one registry. */
export const helpWorld = createHelpWorldRegistry();

/**
 * Registers the open world while the caller is mounted. One registration per mount, reading the newest
 * builders, so the source mounted last stays the open world: the in-game editor over the game.
 */
export function useHelpWorldSource(snapshot: ToolSnapshotSource, authored: StatCodeWorldSource, { lean, library, world, game, open, addEntity, supporterCopy, carriedSupporterCopy }: OpenWorldOptions): void {
  const latest = useRef({ snapshot, authored, world, game, open, addEntity, supporterCopy, carriedSupporterCopy });
  latest.current = { snapshot, authored, world, game, open, addEntity, supporterCopy, carriedSupporterCopy };
  const hasWorld = world !== undefined;
  const hasGame = game !== undefined;
  const opens = open !== undefined;
  const adds = addEntity !== undefined;
  const marks = supporterCopy !== undefined;
  const carries = carriedSupporterCopy !== undefined;
  useEffect(() => helpWorld.register({
    lean,
    ...(library && { library }),
    snapshot: (fired) => latest.current.snapshot(fired),
    authored: () => latest.current.authored(),
    ...(hasWorld && { world: () => latest.current.world!() }),
    ...(hasGame && { game: () => latest.current.game!() }),
    ...(opens && { open: (source: WorldSource) => latest.current.open!(source) }),
    ...(adds && { addEntity: (draft: EntityDraft) => latest.current.addEntity!(draft) }),
    ...(marks && { supporterCopy: () => latest.current.supporterCopy!() }),
    ...(carries && { carriedSupporterCopy: () => latest.current.carriedSupporterCopy!() }),
  }), [lean, library, hasWorld, hasGame, opens, adds, marks, carries]);
}

/** How long the World Index waits after the last edit before it rebuilds. */
export const WORLD_INDEX_DEBOUNCE_MS = 500;

let reading = false;
const readingListeners = new Set<() => void>();
const onReading = (listener: () => void) => {
  readingListeners.add(listener);
  return () => readingListeners.delete(listener);
};

/** Says whether a question could read the open world now: Formaquestion is open with Read the World on. */
export function setWorldReading(next: boolean): void {
  if (next === reading) return;
  reading = next;
  readingListeners.forEach((listener) => listener());
}

/**
 * While a question could read the world, rebuilds the World Index once the world rests, so a question after an edit
 * seldom waits for the build. A question asked sooner builds it then, from the same live world.
 */
export function useWorldIndexWarmup(
  world: () => WorldIndexInput,
  { library = false, subscribe, restMs = WORLD_INDEX_DEBOUNCE_MS }: {
    library?: boolean;
    /** For a `world` that reads edits without a new identity. */
    subscribe?: (edited: () => void) => () => void;
    restMs?: number;
  } = {},
): void {
  const wanted = useSyncExternalStore(onReading, () => reading, () => reading);
  useEffect(() => {
    if (!wanted) return;
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      clearTimeout(timer);
      // The rest starts after the edit's redraw, so a slow redraw does not count as rest.
      timer = setTimeout(() => { timer = setTimeout(() => worldIndexOf(world(), { library }), restMs); });
    };
    arm();
    const stop = subscribe?.(arm);
    return () => {
      clearTimeout(timer);
      stop?.();
    };
  }, [wanted, world, library, subscribe, restMs]);
}

/** The open world, or none. */
export function useHelpWorld(): OpenWorld | undefined {
  return useSyncExternalStore(helpWorld.subscribe, helpWorld.get, helpWorld.get);
}
