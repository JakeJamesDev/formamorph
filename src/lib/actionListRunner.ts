/**
 * The Action List Runner: the panel side of the Action List (ADR-0022). Every listed panel action enters through
 * `act`; the view passes one effects port with a handler for each kind.
 */

import { addAction, reversalOf, undoNewest, type ActionList, type ListedAction, type ListedActionFacts, type ListedActionKind } from '@/lib/actionList';
import type { InventoryOp } from '@/lib/inventory';
import type { PersonaRef } from '@/types';

type FactsOf<K extends ListedActionKind> = Extract<ListedActionFacts, { kind: K }>;

/** What only a first land knows: an inventory action's exact panel op, a persona action's reference. Never listed. */
export interface FirstLandInput {
  op?: InventoryOp;
  ref?: PersonaRef;
}

/** What enters `act`. */
export type ActionInput = ListedActionFacts & FirstLandInput;

/** A landed action: its facts as they landed now and the runs it started. */
export interface ActionLanding<K extends ListedActionKind = ListedActionKind> {
  facts: FactsOf<K>;
  runs?: Promise<unknown>;
  /** Busy until `personaLoaded(key)`, then `settle` starts the runs. Dropped at dispose. */
  awaits?: { key: string; settle(): Promise<unknown> | undefined };
}

/** One kind's landing. `land` decides "unlanded" before it starts any run. */
export interface ActionHandler<K extends ListedActionKind> {
  land(facts: FactsOf<K> & FirstLandInput): ActionLanding<K> | 'unlanded';
  /** Extra undo work for the kind. */
  undo?(facts: FactsOf<K>): void;
  /** The act-only extra: runs on a first land, never on a reverse. */
  actOnly?(facts: FactsOf<K>): void;
}

/** Partial while the kinds move onto the Runner (Q12). */
export type ActionHandlers = { [K in ListedActionKind]?: ActionHandler<K> };

export type ListUpdate<S> = (list: ActionList<S>) => ListedAction<S>[];

/** The Runner's effects port: trusted callbacks it decides when to run. */
export interface ActionListRunnerPort<S> {
  readList(): ActionList<S>;
  writeList(update: ListUpdate<S>): void;
  aiRuns(): boolean;
  viewingPast(): boolean;
  takeSnapshot(): S;
  /** Puts back the state from before an entry, keeping what the player wrote by hand since. */
  restoreSnapshot(snapshot: S): void;
  handlers(): ActionHandlers;
  newId(): string;
}

export type ActOutcome = 'landed' | 'reversed' | 'unlanded' | 'refused';

export interface ActionListRunner {
  act(facts: ActionInput): ActOutcome;
  /** Undoes the newest entry: the facts it undid, or null when refused or the list is empty. */
  undo(): ListedActionFacts | null;
  /** Starts a panel write that never lists, under the guard and the busy count. False when refused. */
  runUnlisted(start: () => Promise<unknown> | undefined): boolean;
  /** Counts `run` as busy with no guard, for sites not yet on the Runner (Q10). */
  track(run: Promise<unknown> | undefined): void;
  /** Runs from an earlier action still go on, or a landed persona still loads. */
  busy(): boolean;
  /** The live persona `key` has loaded: ends a wait for it (Q9). */
  personaLoaded(key: string): void;
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

function handlerFor<K extends ListedActionKind>(handlers: ActionHandlers, kind: K): ActionHandler<K> | undefined {
  return handlers[kind] as ActionHandler<K> | undefined;
}

/** `portOf` answers the newest port at each call, so a Runner made once reads the newest render's. */
export function createActionListRunner<S>(portOf: () => ActionListRunnerPort<S>): ActionListRunner {
  let runs = 0;
  let waiting: ActionLanding['awaits'] | null = null;
  let disposed = false;
  const listeners = new Set<() => void>();
  const busy = () => runs > 0 || waiting !== null;
  /** Runs `change` and tells the listeners when busy flipped. */
  const changing = (change: () => void) => {
    const was = busy();
    change();
    if (busy() !== was) for (const listener of [...listeners]) listener();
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

  return {
    act(facts) {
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
      if (!handler) throw new Error(`No Action List handler for ${facts.kind}`);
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
    },
    undo() {
      if (refused()) return null;
      const port = portOf();
      const list = port.readList();
      const newest = list.at(-1);
      const undo = undoNewest(list);
      if (!newest || !undo) return null;
      port.writeList((now) => undoNewest(now)?.list ?? [...now]);
      port.restoreSnapshot(undo.restore);
      handlerFor(port.handlers(), newest.facts.kind)?.undo?.(newest.facts);
      return newest.facts;
    },
    runUnlisted(start) {
      if (refused()) return false;
      track(start());
      return true;
    },
    track,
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

/**
 * The list as the Runner reads it: the context's list with this tick's writes on top, so a read after a write
 * in the same tick sees it (Q14). `sync` runs during render.
 */
export interface ListCell<S> {
  sync(list: ActionList<S>): void;
  read(): ActionList<S>;
  write(update: ListUpdate<S>): void;
}

export function createListCell<S>(set: (update: ListUpdate<S>) => void, initial: ActionList<S> = []): ListCell<S> {
  let current = initial;
  return {
    sync(list) { current = list; },
    read: () => current,
    write(update) {
      current = update(current);
      set(update);
    },
  };
}
