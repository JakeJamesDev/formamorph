/**
 * A recording fake of the stat re-roll's port group over one real store: the re-roll's draft opens on it, and the
 * Running Turn calls go through the real record. The Turn Landing it hands out is the recording fake, whose calls join
 * one order with the replay's runs.
 */
import { silentPrompts } from '@/lib/scriptPrompts';
import type { StatResponse } from '@/lib/statRequest';
import { liveItemsOf } from '@/lib/playReads';
import type { MemoryFields } from '@/lib/memoryUndo';
import type { PlaythroughState, PlaythroughStore } from '@/lib/playthroughState';
import { openDraftLanding, type DraftLanding, type LandTarget } from '@/lib/turnPipeline/landTarget';
import { discardRunningTurn, endRunningTurn, startRunningTurn, type RunningTurn, type RunningTurnEnd } from '@/lib/turnPipeline/runningTurn';
import type { TurnCodeState } from '@/lib/turnPipeline/scriptLanding';
import type { FakePort } from './turnLandingFakePort';
import type { RerollStatRequest, StatRerollHandle, StatRerollPort } from '@/lib/turnPipeline/turnReplay';

/** What the fake's landing reaches: the recording Turn Landing, the shared order and the stat request's answer. */
export interface FakeLandOptions {
  /** The recording Turn Landing the re-roll lands through. */
  landing: FakePort;
  /** One list of what ran, in order: the Turn Landing's calls join it as `landing:<name>`, each land step that writes
   *  the player's stats as `run <values>`. */
  order: string[];
  /** Answers the stat request after it is recorded. */
  statRequest?: (reads: RerollStatRequest) => Promise<StatResponse>;
  /** Runs as each Turn Landing call starts, with the draft's state then. */
  onLanding?: (name: string, state: PlaythroughState) => void;
}

/** What the live list's re-land saw as it started. */
export interface Reland {
  draftOpen: boolean;
  state: PlaythroughState;
}

const NO_ASKS: StatResponse = { requestId: 'req-1', updates: [], diagnostics: [] };

/** `target` with each call recorded in `order` as `landing:<name>`. */
function logged<T extends object>(target: T, order: string[], onCall: (name: string) => void): T {
  return new Proxy(target, {
    get: (held, key) => {
      const value: unknown = Reflect.get(held, key);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        order.push(`landing:${String(key)}`);
        onCall(String(key));
        return (value as (...values: unknown[]) => unknown).apply(held, args);
      };
    },
  });
}

export function fakeStatRerollPort(store: PlaythroughStore, land: FakeLandOptions) {
  const runs = { started: [] as RunningTurn[], ended: [] as [RunningTurn, RunningTurnEnd][], discarded: [] as RunningTurn[] };
  const requests: RerollStatRequest[] = [];
  const relands: Reland[] = [];
  const drafts: DraftLanding[] = [];
  let slot: StatRerollHandle | null = null;
  let running: RunningTurn | null = null;
  const draftOpen = () => drafts.some((draft) => draft.isOpen());
  /** What the re-roll reads: its draft while open, else the store. */
  const stateNow = (): PlaythroughState => drafts.at(-1)?.target.state() ?? store.snapshot();
  const onCall = (name: string) => land.onLanding?.(name, stateNow());
  const port: StatRerollPort = {
    openDraft: () => {
      const draft = openDraftLanding(store);
      const target: LandTarget = {
        ...draft.target,
        land: (fn) => {
          const written = draft.target.land(fn);
          if (written && 'globalStats' in written) land.order.push(`run ${draft.target.state().globalStats.map((row) => row.value).join(' ')}`);
          return written;
        },
      };
      const opened: DraftLanding = { ...draft, target };
      drafts.push(opened);
      return opened;
    },
    land: {
      liveCode: (): TurnCodeState => {
        const state = stateNow();
        return {
          codePins: state.codePins, loreToggles: state.loreToggles, mediaOverrides: state.mediaOverrides, globalStats: state.globalStats,
          globalTraits: state.globalTraits, disabledTraitIds: state.disabledTraitIds, appliedTraitValues: state.appliedTraitValues,
          cascadeOffTraitIds: state.cascadeOffTraitIds, ownedTraits: state.ownedTraits, entityStats: state.entityStats,
        };
      },
      liveItems: () => liveItemsOf(stateNow()),
      callPrompts: silentPrompts,
      runningTurn: () => running,
      // The recording landing passes labels where the module passes code states; the module only hands them on.
      turnLanding: () => {
        const { landing } = land.landing;
        return { ...landing, context: logged(landing.context, land.order, onCall), port: logged(landing.port, land.order, onCall) } as never;
      },
      turnScripts: () => logged(land.landing.scripts, land.order, onCall) as never,
      statRequest: async (reads) => {
        requests.push(reads);
        land.order.push('statRequest');
        return land.statRequest ? land.statRequest(reads) : NO_ASKS;
      },
      armSnapshot: () => land.order.push('armSnapshot'),
      diaryNames: () => undefined,
      relandLiveList: async () => { relands.push({ draftOpen: draftOpen(), state: store.snapshot() }); },
    },
    startRunningTurn: () => {
      running = startRunningTurn('reroll');
      runs.started.push(running);
      return running;
    },
    endTurn: (turn, how) => {
      endRunningTurn(turn, how);
      runs.ended.push([turn, how]);
      if (running === turn) running = null;
    },
    discardTurn: (turn) => {
      discardRunningTurn(turn);
      runs.discarded.push(turn);
      if (running === turn) running = null;
    },
    current: () => slot,
    hold: (handle) => { slot = handle; },
  };
  const heldMemory = (): MemoryFields => {
    const state = stateNow();
    return { pins: state.memoryPins, textEdits: state.turnTextEdits, notes: state.memoryNotes };
  };
  return { port, runs, requests, relands, drafts, draftOpen, heldMemory };
}
