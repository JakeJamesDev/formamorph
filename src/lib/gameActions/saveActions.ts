import { i18n } from '@/i18n/instance';
import { storyMinute } from '@/lib/gameClock';
import type { GameViewStore } from '@/lib/gameViewState';
import { setGameplayText } from '@/lib/gameplayTextStore';
import type { PlaythroughState, PlaythroughStore } from '@/lib/playthroughState';
import { logTo } from '@/lib/playthroughWrites';
import { setLiveReasoning } from '@/lib/reasoningStreamStore';
import { loadedStoreState, type FlattenSave, type LoadNotice, type SaveWorld } from '@/lib/saveCodec';
import { decodeRead, loadedLine, readSave, shownBeforeRestore, showLoadNotice, type LoadToasts } from '@/lib/saveRead';
import { createSaveWriter, type SaveWriterPort } from '@/lib/saveWriter';
import { cancelOpenPrompts, scriptPrompts } from '@/lib/scriptPrompts';
import { settleOnLoad } from '@/lib/settleOnLoad';
import { pageCount } from '@/lib/turnHistory';
import type { PositionWorld } from '@/lib/positionPlay';
import { landed } from '@/lib/turnPipeline/landTarget';
import type { PlayEffects, PlayLanding } from '@/lib/turnPipeline/playEffects';
import { commitGatedTraits } from '@/lib/turnPipeline/storeSettle';
import { seedAvatarOnLoad } from '@/lib/useLibraryAvatars';
import { randomUUID } from '@/lib/uuid';
import type { RunningTurn, RunningTurnEnd } from '@/lib/turnPipeline/runningTurn';
import WorldStorageService from '@/services/WorldStorageService';
import type { GatedTraitResult } from '@/lib/traitRuntime';
import type { World } from '@/types';
import { crossWorldSaveWorld, libraryPersonaIn, playWorldOfStored, savedLibraryPersonaId } from './crossWorldLoad';
import type { FamilyShape } from './familyShape';
import { storedLibraryEntity } from './libraryPersona';
import { loadedIds } from './loadIds';
import { loadSettleOver } from './loadSettle';
import type { PlayContext } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import type { RunControl } from './runControl';
import { endViewPlay } from './viewLifetimes';

/** Save actions: the menu save, the autosave after a turn and the load. */
export interface SaveActions {
  /** Saves the current turn under `name` once outside actions are idle; `overwriteId` replaces that record in place.
   *  A loaded save that ends the wait first leaves the turn as it stood at the press. Resolves to success. */
  save: (name: string, opts?: { overwriteId?: string; includeSceneImages?: boolean }) => Promise<boolean>;
  /** Autosaves the turn whose snapshot just landed, under the settings and world as they stand. Resolves to success;
   *  false when autosave is off. */
  autosave: () => Promise<boolean>;
  /** Loads the save `saveId` into the open world, or into the installed world `targetWorldId`. Resolves to success;
   *  a failed load changes nothing. */
  load: (saveId: string, targetWorldId?: string) => Promise<boolean>;
}

export const SAVE_SHAPE: FamilyShape<SaveActions> = { save: true, autosave: true, load: true };

/** The effects the family needs outside the stores. */
export interface SaveActionsPort extends SaveWriterPort {
  settings: () => { autosaveEnabled: boolean; autosaveSlots: number };
  toasts: LoadToasts;
  /** A cross-world load could not read its world. */
  worldReadFailed: (error: unknown) => void;
  /** The game view is still mounted. */
  mounted: () => boolean;
  /** Opens the stored world in place of the open one. */
  swapWorld: (world: World) => void;
  clearWeatherChange: () => void;
  cancelSceneImage: () => void;
  /** Ends the background pass session and aborts its queue. */
  abortPasses: () => void;
  /** Stops a slash-command preview, its quotes and its timer. */
  stopCommandPreview: () => void;
  /** Empties the narration reveal, so nothing of it is typed out later. */
  resetReveal: () => void;
  /** Ends every read-aloud: the audio that plays and the audio still being made. */
  stopReadAloud: () => void;
  clearStatDeltas: () => void;
  rebaseDots: () => void;
  /** Places the cast by `world`. */
  placeCast: (world: PositionWorld) => void;
  /** Resolves true once the render carrying save load `loads` has refreshed the play context with no library persona
   *  pending; false when the game unmounts or a later load passes it first. */
  loadRendered: (loads: number) => Promise<boolean>;
}

export interface SaveActionsDeps {
  playStore: PlaythroughStore;
  viewStore: GameViewStore;
  play: PlayContext;
  run: RunControl;
  port: SaveActionsPort;
  /** The legacy flatten step: the conversion worker in play. */
  flatten: FlattenSave;
  /** Ends the running turn as `how` names. */
  endTurn: (turn: RunningTurn | null, how: RunningTurnEnd) => void;
  /** Where the load settle lands. */
  scriptLanding: Omit<PlayLanding<PlayEffects>, 'context'>;
}

/** The family over both stores. The play context supplies the world and the placeholder rolls. */
export const saveActionsOver = ({ playStore, viewStore, play, run, port, flatten, endTurn, scriptLanding }: SaveActionsDeps): SaveActions => {
  const writer = createSaveWriter({
    store: playStore, view: viewStore, port,
    rolls: () => play.read().placeholderSession.rolls,
    world: () => play.read().gameData,
  });
  const worldNow = () => {
    const { worldOverview, worldId } = play.read().gameData;
    return { name: worldOverview.name, id: worldId ? String(worldId) : undefined };
  };

  /** The open world's codec values, its In-Play World placing the entities. */
  const openSaveWorld = (): SaveWorld => {
    const { gameData } = play.read();
    const at = playReadsFrom(playStore.getSnapshot(), play, run);
    return {
      locations: gameData.locations, worldStats: gameData.playStats, worldEntities: gameData.playEntities, vrmStore: gameData.worldOverview.vrmStore,
      items: gameData.items, connections: gameData.connections, entityOn: at.inPlay().isEntityOn, effects: gameData.effects ?? [],
      statGroups: gameData.statGroups,
      // A loading save's entity stat traits in force, which its orphan drop re-derives bounds under.
      ownerStatTraits: (state, persona) => {
        const reads = playReadsFrom(playStore.getSnapshot(), play, run);
        return reads.entityInForceUnder(state.ownedTraits ?? {}, reads.gatedWorld(persona));
      },
    };
  };

  /** Ends everything still running from the play a loaded save replaced: nothing of it lands or goes back. */
  const endOldPlay = () => {
    // Cleared before any abort: an aborted Script Landing lets go of its hold, which would run them over the loaded state.
    run.outsideActions.clear();
    port.clearWeatherChange();
    port.cancelSceneImage();
    port.abortPasses();
    run.playController.current?.abort();
    run.reroll.current?.abandon();
    run.choicesReroll.current?.abandon();
    run.abortController.current?.abort();
    run.landingController.current?.abort();
    cancelOpenPrompts(scriptPrompts);
    playStore.set('heldWrites', undefined);
    playStore.set('heldChanges', undefined);
    endTurn(run.runningTurn.current, 'dropped');
    playStore.set('effectTime', null);
    port.stopCommandPreview();
    // After the aborts and the preview's end: each can still move the reveal.
    port.resetReveal();
    port.stopReadAloud();
    playStore.set('isWaitingForAI', false);
    // After every teardown: the loaded save opens on defaults, and draws its own opening on first need.
    endViewPlay(viewStore, run);
  };

  /** Fails a load: toasts the headline and logs it at the load's clock. */
  const loadFailed = (error: unknown, headline: string, at: number) => {
    port.toasts.error(error, headline);
    logTo(playStore, headline, 'system', at);
  };

  /** Applies the save; answers its save-load count, or null when the load failed and changed nothing. */
  const apply = async (saveId: string, targetWorldId?: string): Promise<number | null> => {
    // The load's log lines carry the clock the game had when the load started.
    const clock = playStore.get('gameTime');
    const show = (notice: LoadNotice) => showLoadNotice(notice, clock, playStore, port.toasts);
    let holdsWork = false;
    const otherWorld = targetWorldId !== undefined && targetWorldId !== worldNow().id ? targetWorldId : undefined;
    try {
      const read = await readSave(saveId);
      if (!port.mounted()) return null;
      if (!read) {
        logTo(playStore, i18n.t(($) => $.game.gameLog.noSaveData), 'system', clock);
        return null;
      }
      let world: SaveWorld;
      let storedWorld: World | undefined;
      if (otherWorld === undefined) {
        world = openSaveWorld();
      } else {
        try {
          // The stored world's data is untyped JSON; migrateWorld inside playWorldOfStored reads it.
          storedWorld = await WorldStorageService.getWorldData(otherWorld) as World;
          const target = playWorldOfStored(storedWorld);
          const personaId = read.form.kind === 'envelope' ? savedLibraryPersonaId(read.form.record) : null;
          const stored = personaId ? await storedLibraryEntity(personaId) : null;
          world = crossWorldSaveWorld(target, stored && libraryPersonaIn(stored, target), play.read().sceneSwitches);
        } catch (error) {
          if (!port.mounted()) return null;
          console.error('Cross-world load failed:', error);
          port.worldReadFailed(error);
          return null;
        }
      }
      if (!port.mounted()) return null;
      const { playthrough, notices } = await decodeRead(read, world, flatten, port.toasts);
      if (!port.mounted()) return null;
      notices.filter(shownBeforeRestore).forEach(show);
      const shownAfterRestore = notices.filter((n) => !shownBeforeRestore(n));
      if (!playthrough) {
        shownAfterRestore.forEach(show);
        return null;
      }
      // From here to the counter, nothing awaits: the old play ends in the block that applies the new one.
      let next: PlaythroughState;
      try {
        const loaded = loadedStoreState(playStore.snapshot(), playthrough, world.locations);
        // A save from before Skills holds no seed.
        next = { ...loaded, playthroughSeed: loaded.playthroughSeed ?? randomUUID() };
      } catch (error) {
        console.error('Error loading game state:', error);
        loadFailed(error, i18n.t(($) => $.game.gameLog.loadStateFailed), clock);
        return null;
      }
      // Set before the loaded turns are in, so the passes and a new turn never read one without its ids.
      viewStore.set('idsPending', true);
      holdsWork = true;
      // Replaced before the old play ends, so a re-roll's draft and queue drop with the old state (Q4).
      playStore.replace(next);
      endOldPlay();
      if (storedWorld) port.swapWorld(storedWorld);
      port.clearStatDeltas();
      setLiveReasoning({ text: '', ms: 0, active: false });
      setGameplayText(playthrough.state.gameplayText);
      const { placeholderRolls, entityImageIndex, locationImageIndex, pendingAttachments } = playthrough.perSave;
      play.read().placeholderSession.setRolls(placeholderRolls);
      viewStore.land((draft) => {
        draft.set('entityImageIndex', entityImageIndex);
        draft.set('locationImageIndex', locationImageIndex);
        draft.set('pendingAttachments', pendingAttachments);
        // Loading the autosave leaves the Save box empty (it's a system slot you can't manually overwrite).
        if (read.saveBoxName !== undefined) draft.set('lastSaveName', read.saveBoxName);
      });
      logTo(playStore, loadedLine(read.name, notices.some((n) => n.kind === 'conversionFailed')), 'system', clock);
      shownAfterRestore.forEach(show);
      viewStore.set('saveLoads', (n) => n + 1);
      return viewStore.get('saveLoads');
    } catch (error) {
      if (!port.mounted()) return null;
      console.error('Error loading game:', error);
      // A load that failed before it changed anything leaves the wait of an earlier load.
      if (holdsWork) viewStore.set('idsPending', false);
      loadFailed(error, i18n.t(($) => $.game.gameLog.loadFailed), clock);
      return null;
    }
  };

  const settleInputs = loadSettleOver({ playStore, play, run });
  /** Settles the loaded traits against the current world; resolves once the settle landed. */
  const settleLoaded = (): Promise<unknown> => {
    let settled: Promise<unknown> = Promise.resolve();
    // The load settle fires no item script and writes no Body line; what Bodies took off is one diagnostic (Q42).
    const commit = (result: GatedTraitResult) => {
      const quiet = result.items ? { ...result, items: { ...result.items, bodyLog: [], events: [], changes: [] } } : result;
      settled = landed(scriptLanding.target, (step) => commitGatedTraits(
        step, scriptLanding.reads(step.state), scriptLanding.port, quiet, { kind: 'worldChange' }, settleInputs.state(),
      ));
      const unequipped = result.items?.bodyUnequipped ?? 0;
      if (unequipped) logTo(playStore, i18n.t(($) => $.play.gameView.log.unequippedNoFit, { count: unequipped }), 'system', playStore.get('gameTime'));
    };
    settleOnLoad(
      settleInputs.state(), settleInputs.world(), settleInputs.nameOf, commit, settleInputs.history(), settleInputs.settle, settleInputs.recordOwned,
    );
    return settled;
  };

  /** Places the cast again under the loaded state's gates; a load placed it under the gates of the state before (Q52). */
  const placeCastAgain = () => {
    const state = playStore.getSnapshot();
    const at = playReadsFrom(state, play, run);
    const inPlay = at.inPlay();
    if (play.read().gameData.locations.every((l) => inPlay.isLocationOn(l.id))) return;
    port.placeCast(at.positionWorld(storyMinute(state.gameTime, at.calendar()), at.location()?.id));
  };

  /** The steps after the load, once its render is in (Q5), then the dots rebase (Q13) and the character ids of its turns. */
  const afterLoad = async (loads: number) => {
    // An unmount or a later load ends these steps.
    const current = () => port.mounted() && viewStore.get('saveLoads') === loads;
    if (!(await port.loadRendered(loads)) || !current()) return;
    run.reroll.current?.abandon();
    run.choicesReroll.current?.abandon();
    await settleLoaded().catch((error: unknown) => console.error('The load settle failed to land:', error));
    if (!current()) return;
    seedAvatarOnLoad(playStore, playReadsFrom(playStore.getSnapshot(), play, run).cast().persona, play.read().gameData);
    placeCastAgain();
    // A loaded game starts with no dots, from its own settled state.
    port.rebaseDots();
    try {
      playStore.set('fullMessageHistory', loadedIds(playStore.snapshot(), play, run));
    } catch (error) {
      console.error('The loaded turns got no character ids:', error);
    }
  };

  const load = async (saveId: string, targetWorldId?: string): Promise<boolean> => {
    const loads = await apply(saveId, targetWorldId);
    if (loads === null) return false;
    // The steps wait for a render the caller may hold, so the load resolves at the apply and they follow it.
    void afterLoad(loads).catch((error: unknown) => console.error('The steps after a load failed:', error)).finally(() => {
      // A later load has its own wait.
      if (viewStore.get('saveLoads') === loads) viewStore.set('idsPending', false);
    });
    return true;
  };

  return {
    // A save waits for a Script Landing in progress, so it records the state after it (Q6). A load that ends the wait
    // leaves the state of the press.
    save: async (name, opts) => {
      const capture = () => {
        const world = worldNow();
        return writer.prepareSave(name, world.name, world.id, opts?.overwriteId, { includeSceneImages: opts?.includeSceneImages });
      };
      const outside = run.outsideActions;
      const atPress = capture();
      if (!outside.held()) return atPress();
      const generation = outside.generation();
      await outside.idle();
      // Captured after the wait, not as it ends: a Stop ends it first and then puts its half turn back.
      return outside.generation() === generation ? capture()() : atPress({ playEnded: true });
    },
    autosave: async () => {
      const { autosaveEnabled, autosaveSlots } = port.settings();
      if (!autosaveEnabled) return false;
      const world = worldNow();
      // Captured before the wait, so a turn or a loaded save that lands meanwhile does not take this turn's autosave.
      const write = writer.prepareAutosave(world.name, world.id, pageCount(playStore.get('fullMessageHistory').length), autosaveSlots);
      await run.outsideActions.idle();
      return write();
    },
    load,
  };
};
