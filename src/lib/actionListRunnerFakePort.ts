/**
 * A recording fake of the Action List Runner's effects port, for tests at the module's interface. The list lives
 * in a fake context that applies queued writes only at `render()`, as React does; the Runner reads it through the
 * real list cell. Snapshots are strings: `s1`, `s2`, …
 */
import { createListCell, type ActionHandler, type ActionHandlers, type ActionListRunnerPort, type ListUpdate } from '@/lib/actionListRunner';
import type { ListedAction, ListedActionKind } from '@/lib/actionList';
import { personaKey } from '@/lib/personaPick';
import type { GameState, PersonaRef } from '@/types';

export interface FakeRunnerPort {
  port: ActionListRunnerPort<string>;
  /**
   * Port calls and handler calls in order: `takeSnapshot`, `restore:s1`, `land:clock`, `write`, `undo:stat`,
   * `render`, `lay:<locationId>`, `log:<line>`. A snapshot taken with a persona records `takeSnapshot:<persona key>`.
   */
  calls: string[];
  /** Applies the queued writes to the fake context and syncs the cell, as a render does. */
  render(): ListedAction<string>[];
  flags: { aiRuns: boolean; viewingPast: boolean; viewLeft: boolean };
  handlers: ActionHandlers<string>;
  /** The game state and persona each snapshot holds, for the reads a re-land and the page reads make. */
  states: Record<string, GameState>;
  personas: Record<string, PersonaRef | null>;
  game: { now: number; persona: PersonaRef | null };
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
  const flags = { aiRuns: false, viewingPast: false, viewLeft: false };
  const handlers: ActionHandlers<string> = {};
  const states: Record<string, GameState> = {};
  const personas: Record<string, PersonaRef | null> = {};
  const game = { now: 0, persona: null as PersonaRef | null };
  let snapshots = 0;
  let ids = 0;
  const render = () => {
    for (const update of queued) context = update(context);
    queued = [];
    cell.sync(context);
    return context;
  };
  const port: ActionListRunnerPort<string> = {
    readList: cell.read,
    writeList: (update) => { calls.push('write'); cell.write(update); },
    aiRuns: () => flags.aiRuns,
    viewingPast: () => flags.viewingPast,
    viewLeft: () => flags.viewLeft,
    takeSnapshot: (persona) => {
      calls.push(persona === undefined ? 'takeSnapshot' : `takeSnapshot:${personaKey(persona ?? { source: 'none' })}`);
      snapshots += 1;
      const id = `s${snapshots}`;
      personas[id] = persona === undefined ? game.persona : persona;
      return id;
    },
    restoreSnapshot: (snapshot) => { calls.push(`restore:${snapshot}`); },
    stateOf: (snapshot) => {
      const state = states[snapshot];
      if (!state) throw new Error(`No fake state for ${snapshot}`);
      return state;
    },
    personaOf: (snapshot) => personas[snapshot] ?? null,
    livePersona: () => game.persona,
    handlers: () => handlers,
    newId: () => { ids += 1; return `e${ids}`; },
    clockNow: () => game.now,
    calendar: () => undefined,
    layWorld: (state) => { calls.push(`lay:${state.locationId}`); },
    awaitRender: async () => { calls.push('render'); render(); },
    log: (line) => { calls.push(`log:${line}`); },
  };
  return { port, calls, flags, handlers, states, personas, game, render };
}
