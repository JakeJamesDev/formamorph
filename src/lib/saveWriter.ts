import type { useGameData } from '@/contexts/GameDataContext';
import { i18n } from '@/i18n/instance';
import { autosaveName, autosavesToTrim } from '@/lib/autosave';
import { putSaveRecord, getAllSaveRecords, deleteSaveRecord } from '@/components/modals/dbUtils';
import type { GameViewStore } from '@/lib/gameViewState';
import { getGameplayText } from '@/lib/gameplayTextStore';
import { toastError } from '@/lib/linkToast';
import type { PlaythroughState, PlaythroughStore } from '@/lib/playthroughState';
import { logTo } from '@/lib/playthroughWrites';
import { buildSaveRecord, buildStateSnapshot, perSaveOf } from '@/lib/saveCodec';
import { toastAutosaveFailure } from '@/lib/saveFailureToast';
import { pageOn } from '@/lib/turnHistory';
import { randomUUID } from '@/lib/uuid';
import WorldStorageService from '@/services/WorldStorageService';
import type { GameState, SaveRecord } from '@/types';

/** The state snapshot of the store's state `s`, stamped now, on the page `s` shows. */
export const stateSnapshotOf = (view: GameViewStore, s: Readonly<PlaythroughState>): GameState => buildStateSnapshot(s, {
  timestamp: new Date().toISOString(), gameplayText: getGameplayText(), currentPage: pageOn(s.fullMessageHistory.length, view.get('userPage')),
});

/** What a save tells the player. */
export interface SaveWriterPort {
  /** A line in the game log, shown without a timestamp. */
  log: (entry: string) => void;
  /** A manual save failed. */
  saveFailed: (error: unknown) => void;
  /** An autosave failed; the writer calls it once until a later autosave succeeds. */
  autosaveFailed: (error: unknown) => void;
}

/** The player-facing effects of a save: the toasts, and the log line in the playthrough's own log. */
export const saveEffectsOver = (store: PlaythroughStore): SaveWriterPort => ({
  log: (entry) => logTo(store, entry, 'system', store.get('gameTime')),
  saveFailed: (error) => toastError(error, { headline: i18n.t(($) => $.game.gameLog.saveFailed) }),
  autosaveFailed: toastAutosaveFailure,
});

type GameData = ReturnType<typeof useGameData>;

export interface SaveWriterDeps {
  store: PlaythroughStore;
  view: GameViewStore;
  port: SaveWriterPort;
  /** The session's placeholder rolls, as they stand. */
  rolls: () => Parameters<typeof perSaveOf>[1];
  /** The open world, as it stands. */
  world: () => Pick<GameData, 'supporterCopy' | 'worldId'>;
}

/** A save write's outcome; a failure carries what the write rejected with. */
type SaveWriteResult = { ok: true } | { ok: false; error: unknown };

export interface SaveWriter {
  /** Captures the current turn now as a flat envelope, stamping `worldName`/`worldId` for per-world folders. A fresh id
   *  creates a new save; `saveId` overwrites that record in place. The returned write resolves to success. With
   *  `playEnded`, it leaves the save name and the log to the loaded game. */
  prepareSave: (
    saveName: string, worldName: string, worldId?: string, saveId?: string, opts?: { includeSceneImages?: boolean },
  ) => (write?: { playEnded?: boolean }) => Promise<boolean>;
  /** Writes this turn as a new autosave, then deletes the world's oldest past `slots`, so the last `slots` turns can
   *  always be gone back to. `turn` names the save, and a regenerate replaces its turn's autosave. Silent on success;
   *  fails once per session and keeps trying on later turns. */
  autosave: (worldName: string, worldId?: string, turn?: number, slots?: number) => Promise<boolean>;
  /** Captures the autosave record now; the returned write runs as `autosave` does. */
  prepareAutosave: (worldName: string, worldId?: string, turn?: number, slots?: number) => () => Promise<boolean>;
}

/** The one save implementation: GameplayContext's calls and the save actions family both run it. */
export function createSaveWriter(deps: SaveWriterDeps): SaveWriter {
  const { store, view, port } = deps;
  let autosaveFailed = false;
  /** The autosave in flight, so each one trims against the store its predecessor left. */
  let autosaveQueue: Promise<unknown> = Promise.resolve();

  /** Captures the save record now and returns its write, so a later write still holds this moment's state. */
  const prepare = (
    saveName: string, worldName: string, worldId?: string, saveId?: string, opts?: { isAutosave?: boolean; includeSceneImages?: boolean },
  ): ((write?: { playEnded?: boolean }) => Promise<SaveWriteResult>) => {
    const isAutosave = opts?.isAutosave ?? false;
    const failed = (error: unknown, playEnded: boolean): SaveWriteResult => {
      console.error('Error saving game:', error);
      if (!isAutosave) port.saveFailed(error);
      if (!isAutosave && !playEnded) port.log(i18n.t(($) => $.game.gameLog.saveFailed));
      return { ok: false, error };
    };
    const s = store.snapshot();
    let draft: SaveRecord;
    try {
      draft = buildSaveRecord(stateSnapshotOf(view, s), s.gameStates, perSaveOf(s, deps.rolls()), {
        id: saveId ?? randomUUID(), name: saveName, worldName, worldId, isAutosave, includeSceneImages: opts?.includeSceneImages ?? false,
      });
    } catch (error) {
      return ({ playEnded = false } = {}) => Promise.resolve(failed(error, playEnded));
    }
    const record = draft;
    // A save holds its world's books, so a save of a Supporter Copy keeps the marker after the world is gone.
    // The open world's answer stands only once read and only for that world; otherwise ask the store.
    const carried = s.carriedSupporterCopy;
    const open = deps.world();
    const known = worldId === open.worldId && open.supporterCopy !== undefined;
    return async ({ playEnded = false } = {}) => {
      try {
        const supporterCopy = carried ?? (known || !worldId
          ? open.supporterCopy ?? null
          : await Promise.resolve().then(() => WorldStorageService.getSupporterCopy(worldId)).catch(() => null));
        await putSaveRecord(supporterCopy ? { ...record, supporterCopy } : record);
        // Autosave is silent and doesn't become the "current slot": no prefill name, no log line, no toast.
        if (!isAutosave && !playEnded) {
          view.set('lastSaveName', saveName);
          port.log(i18n.t(($) => $.game.gameLog.savedAs, { name: saveName }));
        }
        return { ok: true };
      } catch (error) {
        return failed(error, playEnded);
      }
    };
  };

  const prepareAutosave: SaveWriter['prepareAutosave'] = (worldName, worldId, turn, slots) => {
    const write = prepare(autosaveName(turn), worldName, worldId, undefined, { isAutosave: true });
    return () => {
      const run = autosaveQueue.then(async () => {
        const trim = autosavesToTrim(await getAllSaveRecords(), worldName, worldId, slots, turn);
        const result = await write();
        if (result.ok) {
          for (const id of trim) await deleteSaveRecord(id);
          autosaveFailed = false;
        } else if (!autosaveFailed) {
          autosaveFailed = true;
          port.autosaveFailed(result.error);
        }
        return result.ok;
      });
      autosaveQueue = run.catch(() => undefined);
      return run;
    };
  };

  return {
    prepareSave: (...args) => {
      const write = prepare(...args);
      return async (opts) => (await write(opts)).ok;
    },
    autosave: (...args) => prepareAutosave(...args)(),
    prepareAutosave,
  };
}
