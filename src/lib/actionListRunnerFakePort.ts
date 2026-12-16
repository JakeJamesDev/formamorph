/**
 * A recording fake of the Action List Runner's effects port, for tests at the module's interface. The list lives
 * in a fake context that applies queued writes only at `render()`, as React does; the Runner reads it through the
 * real list cell. Snapshots are strings: `s1`, `s2`, …
 */
import { createListCell, type ActionHandler, type ActionHandlers, type ActionListRunnerPort, type ListUpdate } from '@/lib/actionListRunner';
import type { ListedAction, ListedActionKind } from '@/lib/actionList';

export interface FakeRunnerPort {
  port: ActionListRunnerPort<string>;
  /** Port calls and handler calls in order: `takeSnapshot`, `restore:s1`, `land:clock`, `write`, `undo:stat`, … */
  calls: string[];
  /** Applies the queued writes to the fake context and syncs the cell, as a render does. */
  render(): ListedAction<string>[];
  flags: { aiRuns: boolean; viewingPast: boolean; waitsForPersona: boolean };
  handlers: ActionHandlers;
}

/** A handler that lands the facts as given, starting `runs()` when given; records its calls. */
export function recordingHandler<K extends ListedActionKind>(
  calls: string[], kind: K, options: { runs?: () => Promise<unknown>; unlanded?: boolean; extras?: boolean } = {},
): ActionHandler<K> {
  return {
    land: (facts) => {
      calls.push(`land:${kind}`);
      return options.unlanded ? 'unlanded' : { facts, runs: options.runs?.() };
    },
    ...(options.extras && {
      undo: () => { calls.push(`undo:${kind}`); },
      actOnly: () => { calls.push(`actOnly:${kind}`); },
    }),
  };
}

export function fakeRunnerPort(initial: ListedAction<string>[] = []): FakeRunnerPort {
  const calls: string[] = [];
  let context = initial;
  let queued: ListUpdate<string>[] = [];
  const cell = createListCell<string>((update) => { queued.push(update); }, context);
  const flags = { aiRuns: false, viewingPast: false, waitsForPersona: false };
  const handlers: ActionHandlers = {};
  let snapshots = 0;
  let ids = 0;
  const port: ActionListRunnerPort<string> = {
    readList: cell.read,
    writeList: (update) => { calls.push('write'); cell.write(update); },
    aiRuns: () => flags.aiRuns,
    viewingPast: () => flags.viewingPast,
    waitsForPersona: () => flags.waitsForPersona,
    takeSnapshot: () => { calls.push('takeSnapshot'); snapshots += 1; return `s${snapshots}`; },
    restoreSnapshot: (snapshot) => { calls.push(`restore:${snapshot}`); },
    handlers: () => handlers,
    newId: () => { ids += 1; return `e${ids}`; },
  };
  return {
    port, calls, flags, handlers,
    render() {
      for (const update of queued) context = update(context);
      queued = [];
      cell.sync(context);
      return context;
    },
  };
}
