import type { GameViewStore } from '@/lib/gameViewState';
import type { PlaythroughStore } from '@/lib/playthroughState';
import { createSaveWriter, type SaveWriterPort } from '@/lib/saveWriter';
import { pageCount } from '@/lib/turnHistory';
import type { FamilyShape } from './familyShape';
import type { PlayContext } from './playContext';
import type { RunControl } from './runControl';

/** Save actions: the menu save and the autosave after a turn. */
export interface SaveActions {
  /** Saves the current turn under `name` once outside actions are idle; `overwriteId` replaces that record in place.
   *  Resolves to success. */
  save: (name: string, opts?: { overwriteId?: string; includeSceneImages?: boolean }) => Promise<boolean>;
  /** Autosaves the turn whose snapshot just landed, under the settings and world as they stand. Resolves to success;
   *  false when autosave is off or outside actions never went idle. */
  autosave: () => Promise<boolean>;
}

export const SAVE_SHAPE: FamilyShape<SaveActions> = { save: true, autosave: true };

/** The effects the family needs outside the stores. */
export interface SaveActionsPort extends SaveWriterPort {
  settings: () => { autosaveEnabled: boolean; autosaveSlots: number };
}

export interface SaveActionsDeps {
  playStore: PlaythroughStore;
  viewStore: GameViewStore;
  play: PlayContext;
  run: Pick<RunControl, 'outsideActions'>;
  port: SaveActionsPort;
}

/** The family over both stores. The play context supplies the world and the placeholder rolls. */
export const saveActionsOver = ({ playStore, viewStore, play, run, port }: SaveActionsDeps): SaveActions => {
  const writer = createSaveWriter({
    store: playStore, view: viewStore, port,
    rolls: () => play.read().placeholderSession.rolls,
    world: () => play.read().gameData,
  });
  const worldNow = () => {
    const { worldOverview, worldId } = play.read().gameData;
    return { name: worldOverview.name, id: worldId ? String(worldId) : undefined };
  };
  return {
    // A save waits for a Script Landing in progress, so it records the state after it (Q6).
    save: async (name, opts) => {
      if (!(await run.outsideActions.idle())) return false;
      const world = worldNow();
      return writer.save(name, world.name, world.id, opts?.overwriteId, { includeSceneImages: opts?.includeSceneImages });
    },
    autosave: async () => {
      const { autosaveEnabled, autosaveSlots } = port.settings();
      if (!autosaveEnabled) return false;
      if (!(await run.outsideActions.idle())) return false;
      const world = worldNow();
      return writer.autosave(world.name, world.id, pageCount(playStore.get('fullMessageHistory').length), autosaveSlots);
    },
  };
};
