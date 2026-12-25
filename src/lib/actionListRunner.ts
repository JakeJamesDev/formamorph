/**
 * The Action List Runner: the panel side of the Action List (ADR-0022). Every listed panel action enters through
 * `act`; the view passes one effects port with a handler for each kind. After a stat re-roll, `reland` lands the
 * live list again through the same handlers.
 */

import { i18n } from '@/i18n/instance';
import {
  addAction, cancelWaiting, entryLine, isWaiting, queueSkill, relandEntries, reversalOf, undoNewest, type ActionList, type ListedAction,
  type ListedActionFacts, type ListedActionKind, type SkillFacts,
} from '@/lib/actionList';
import type { WorldCalendar } from '@/lib/gameClock';
import type { InventoryOp } from '@/lib/inventory';
import type { GameState, PersonaRef } from '@/types';
import type { OutsideActions } from '@/lib/gameActions/outsideActions';

type FactsOf<K extends ListedActionKind> = Extract<ListedActionFacts, { kind: K }>;

/** What only a first land knows: an inventory action's exact panel op, a persona action's reference. Never listed. */
export interface FirstLandInput {
  op?: InventoryOp;
  ref?: PersonaRef;
}

/** What enters `act`. A Skill waits for Send, so it enters `queue`. */
export type ActionInput = Exclude<ListedActionFacts, SkillFacts> & FirstLandInput;

/** What a re-land knows of the entry it lands again. */
export interface Relanding<S> {
  /** The entry's states before each of its first landings. */
  snapshots: readonly S[];
  /** The persona the entry moved to. */
  persona: PersonaRef;
  signal: AbortSignal;
}

/** A landed action: its facts as they landed now and the runs it started. */
export interface ActionLanding<K extends ListedActionKind = ListedActionKind> {
  facts: FactsOf<K>;
  runs?: Promise<unknown>;
  /** Busy until `personaLoaded(key)`, then `settle` starts the runs. Dropped at dispose; a re-land ignores it. */
  awaits?: { key: string; settle(): Promise<unknown> | undefined };
}

/** One kind's landing, for the first land and the re-land (`again`). `land` decides "unlanded" before any run. */
export interface ActionHandler<K extends ListedActionKind, S = unknown> {
  land(facts: FactsOf<K> & FirstLandInput, again?: Relanding<S>): ActionLanding<K> | 'unlanded';
  /** Extra undo work for the kind. */
  undo?(facts: FactsOf<K>): void;
  /** The act-only extra: runs on a first land, never on a reverse or a re-land. */
  actOnly?(facts: FactsOf<K>): void;
}

/** Partial: a kind with no handler throws when it lands. */
export type ActionHandlers<S = unknown> = { [K in ListedActionKind]?: ActionHandler<K, S> };

export type ListUpdate<S> = (list: ActionList<S>) => ListedAction<S>[];

/** The Runner's effects port: trusted callbacks it decides when to run. */
export interface ActionListRunnerPort<S> {
  readList(): ActionList<S>;
  writeList(update: ListUpdate<S>): void;
  aiRuns(): boolean;
  viewingPast(): boolean;
  /** The game view has unmounted. */
  viewLeft(): boolean;
  /** The state now, holding `persona` when given, else the live persona. */
  takeSnapshot(persona?: PersonaRef | null): S;
  /** Puts back the state from before an entry, keeping what the player wrote by hand since. */
  restoreSnapshot(snapshot: S): void;
  stateOf(snapshot: S): GameState;
  personaOf(snapshot: S): PersonaRef | null;
  livePersona(): PersonaRef | null;
  handlers(): ActionHandlers<S>;
  newId(): string;
  clockNow(): number;
  calendar(): WorldCalendar | undefined;
  /** Lays the location, weather and followers of `state` on the live game. */
  layWorld(state: GameState): void;
  log(line: string): void;
  /** The panel actions that wait while a Script Landing runs (Q6). Absent ⇒ none wait. */
  outsideActions?: OutsideActions;
}

/** `queued`: a Script Landing runs, so the action applies once it ends (Q6). */
export type ActOutcome = 'landed' | 'reversed' | 'unlanded' | 'refused' | 'queued';

export interface ActionListRunner {
  act(facts: ActionInput): ActOutcome;
  /** Lists a Skill that waits for Send (R11). It writes nothing else. */
  queue(facts: SkillFacts): void;
  /** Takes the waiting Skill `id` out of the list, wherever it stands. */
  cancel(id: string): void;
  /** Undoes the newest landed entry: the facts it undid, or null when refused, queued (Q6) or nothing landed. */
  undo(): ListedActionFacts | null;
  /** Starts a panel write that never lists, under the guard and the busy count, or queues it (Q6). False when refused. */
  runUnlisted(start: () => Promise<unknown> | undefined): boolean;
  /**
   * Lands the live list again on a stat re-rolled turn, once its page has rendered. Busy while it runs. Stops at
   * `signal` or when the view leaves, and then leaves the list as it was.
   */
  reland(signal: AbortSignal): Promise<void>;
  /** `live` with the location, weather and cast from before the live list: a stat re-roll's page. */
  statRerollPage(live: GameState): GameState;
  /** `live` as a choices re-roll's page keeps it: the state before the live clock entries, with the turn and the
   *  player's own text as they stand now. */
  choicesRerollPage(live: GameState): GameState;
  /** Runs from an earlier action still go on, or a landed persona still loads. */
  busy(): boolean;
  /** The live persona `key` has loaded: ends a wait for it (Q9). */
  personaLoaded(key: string): void;
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

/** What the player wrote by hand, which an undo and a choices re-roll's page keep. */
export const handWrittenOf = ({ characterData, playerNotes, gameplayText }: GameState) => ({ characterData, playerNotes, gameplayText });

function handlerFor<K extends ListedActionKind, S>(handlers: ActionHandlers<S>, kind: K): ActionHandler<K, S> {
  const handler = handlers[kind] as ActionHandler<K, S> | undefined;
  if (!handler) throw new Error(`No Action List handler for ${kind}`);
  return handler;
}

/** `portOf` answers the newest port at each call, so a Runner made once reads the newest render's. */
export function createActionListRunner<S>(portOf: () => ActionListRunnerPort<S>): ActionListRunner {
  let runs = 0;
  let waiting: ActionLanding['awaits'] | null = null;
  let disposed = false;
  const listeners = new Set<() => void>();
  // The actions a Script Landing held (Q6), in click order, and the play they were clicked in.
  const pending: (() => void)[] = [];
  let pendingPlay = 0;
  let draining = false;
  const busy = () => runs > 0 || waiting !== null;
  /** Runs `change` and tells the listeners when busy flipped; once idle, starts the actions that waited on it. */
  const changing = (change: () => void) => {
    const was = busy();
    change();
    if (busy() !== was) for (const listener of [...listeners]) listener();
    if (!busy()) drain();
  };

  const track = (run: Promise<unknown> | undefined) => {
    if (!run || disposed) return;
    changing(() => { runs += 1; });
    const done = () => {
      if (!disposed) changing(() => { runs -= 1; });
    };
    void run.then(done, done);
  };
  const refused = () => {
    const port = portOf();
    return disposed || busy() || port.aiRuns() || port.viewingPast();
  };

  const reland = async (signal: AbortSignal) => {
    const left = () => disposed || signal.aborted || portOf().viewLeft();
    const port = portOf();
    const list = port.readList();
    const landed = list.filter((entry) => !isWaiting(entry));
    const first = landed[0]?.snapshots[0];
    if (first === undefined || left()) return;
    // Each entry's persona after it: the next entry's before, or the live one for the last.
    const live = port.livePersona();
    const after = new Map(landed.map((entry, i): [string, PersonaRef] => {
      const next = landed[i + 1]?.snapshots[0];
      return [entry.id, (next === undefined ? live : port.personaOf(next)) ?? { source: 'none' }];
    }));
    port.layWorld(port.stateOf(first));
    /** Lands `facts` again for `entry` through the newest render's handler, its runs awaited. */
    const landAgain = async (entry: ListedAction<S>, facts: ListedActionFacts): Promise<ListedActionFacts | 'unlanded'> => {
      // `never`: the handler is the one for `facts.kind`, which the table's type cannot tie.
      const landing = handlerFor(portOf().handlers(), facts.kind)
        .land(facts as never, { snapshots: entry.snapshots, persona: after.get(entry.id)!, signal });
      if (landing === 'unlanded') return 'unlanded';
      await landing.runs;
      return landing.facts;
    };
    const relanded = await relandEntries(list, port.clockNow(), {
      // The re-roll leaves the persona as it is now, so each snapshot takes the persona from before its entry.
      snapshot: (entry) => {
        const before = entry.snapshots[0];
        return portOf().takeSnapshot(before === undefined ? null : portOf().personaOf(before));
      },
      landClock: async (from, to, entry) => {
        if (left()) return false;
        await landAgain(entry, { kind: 'clock', from, to });
        return !left();
      },
      land: async (entry) => (left() ? 'left' : landAgain(entry, entry.facts)),
      dropped: (entry) => {
        if (!left()) portOf().log(i18n.t(($) => $.play.gameView.log.notLandedAgain, { action: entryLine({ ...entry, count: 1 }) }));
      },
    }, port.calendar());
    if (relanded && !left()) portOf().writeList(() => relanded);
  };

  /** Runs the held actions in click order while nothing holds them and no earlier one's runs go on. */
  function drain() {
    if (draining) return;
    draining = true;
    try {
      const outside = portOf().outsideActions;
      while (pending.length && !disposed) {
        if (outside && outside.generation() !== pendingPlay) pending.length = 0;
        else if (outside?.held()) return outside.run(drain);
        else if (busy()) return;
        else pending.shift()!();
      }
    } finally {
      draining = false;
    }
  }
  /** Whether `action` waits behind a Script Landing's hold (Q6); false when it may run now. */
  const heldBack = (action: () => void): boolean => {
    const outside = portOf().outsideActions;
    if (!outside?.held()) return false;
    if (outside.generation() !== pendingPlay) {
      pending.length = 0;
      pendingPlay = outside.generation();
    }
    pending.push(action);
    outside.run(drain);
    return true;
  };

  const actNow = (facts: ActionInput): ActOutcome => {
    if (refused()) return 'refused';
    const port = portOf();
    const reversal = reversalOf(port.readList(), facts);
    if (reversal) {
      port.writeList((list) => reversalOf(list, facts)?.list ?? [...list]);
      port.restoreSnapshot(reversal.restore);
      return 'reversed';
    }
    const snapshot = port.takeSnapshot();
    const handler = handlerFor(port.handlers(), facts.kind);
    const landing = handler.land(facts);
    if (landing === 'unlanded') return 'unlanded';
    const id = port.newId();
    port.writeList((list) => addAction(list, landing.facts, snapshot, id));
    handler.actOnly?.(landing.facts);
    track(landing.runs);
    if (landing.awaits) {
      const awaits = landing.awaits;
      changing(() => { waiting = awaits; });
    }
    return 'landed';
  };

  const undoNow = (): ListedActionFacts | null => {
    if (refused()) return null;
    const port = portOf();
    const undo = undoNewest(port.readList());
    if (!undo) return null;
    port.writeList((now) => undoNewest(now)?.list ?? [...now]);
    port.restoreSnapshot(undo.restore);
    // `never`: the handler is the one for the entry's kind, which the table's type cannot tie.
    port.handlers()[undo.undone.kind]?.undo?.(undo.undone as never);
    return undo.undone;
  };

  /** Runs a list write that lands nothing, under the guard, or holds it with the other panel actions (Q6). */
  const writeWaiting = (update: ListUpdate<S>) => {
    const write = () => { if (!refused()) portOf().writeList(update); };
    if (!refused() && !heldBack(write)) write();
  };

  return {
    act(facts) {
      if (refused()) return 'refused';
      return heldBack(() => { actNow(facts); }) ? 'queued' : actNow(facts);
    },
    queue(facts) {
      const id = portOf().newId();
      writeWaiting((list) => queueSkill(list, facts, id));
    },
    cancel(id) {
      writeWaiting((list) => cancelWaiting(list, id));
    },
    undo() {
      if (refused()) return null;
      return heldBack(() => { undoNow(); }) ? null : undoNow();
    },
    runUnlisted(start) {
      if (refused()) return false;
      if (heldBack(() => { if (!refused()) track(start()); })) return true;
      track(start());
      return true;
    },
    reland(signal) {
      // The re-land runs inside the re-roll, while the AI runs, so it skips the guard.
      const run = reland(signal);
      track(run);
      return run;
    },
    statRerollPage(live) {
      const port = portOf();
      const first = port.readList().find((entry) => !isWaiting(entry))?.snapshots[0];
      if (first === undefined) return live;
      const { locationId, weather, entityPositions, uniqueStates, genericStates, entityHides } = port.stateOf(first);
      return { ...live, locationId, weather, entityPositions, uniqueStates, genericStates, entityHides };
    },
    choicesRerollPage(live) {
      const port = portOf();
      const before = port.readList().find((entry) => entry.facts.kind === 'clock')?.snapshots[0];
      if (before === undefined) return live;
      return { ...port.stateOf(before), ...handWrittenOf(live), fullMessageHistory: live.fullMessageHistory, choices: live.choices };
    },
    busy,
    personaLoaded(key) {
      const loaded = waiting;
      if (disposed || loaded?.key !== key) return;
      // The runs count before the wait ends, so busy never flickers off.
      track(loaded.settle());
      changing(() => { waiting = null; });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    dispose() {
      disposed = true;
      listeners.clear();
    },
  };
}
