/**
 * A recording fake of the Script Landing's effects port, for tests at the module's interface. Every call is
 * recorded in order with its arguments; each updater commit lands on the fake's own latest value.
 */
import { actionTotals } from '@/lib/statCodeTurn';
import type { TraitRuntimeState } from '@/lib/traitRuntime';
import type { LiveSnapshot } from '@/lib/globalSaveFields';
import type { ScriptLandingPort } from './scriptLanding';
import type { TurnScriptsPort } from './scriptLandingTurn';
import type { CodePins, EntityStatValues, PlayerStat, WorldOptionValues } from '@/types';

export interface ScriptLandingCall {
  name: keyof TurnScriptsPort;
  args: unknown[];
}

/** The values the fake's updater commits land on. A test may move one while a run executes. */
export interface FakeScriptState {
  stats: PlayerStat[];
  entityStats: EntityStatValues;
  codePins: CodePins;
  loreToggles: NonNullable<LiveSnapshot['loreToggles']>;
  mediaOverrides: NonNullable<LiveSnapshot['mediaOverrides']>;
  optionValues: WorldOptionValues;
  beforeBoxShare: Record<string, number>;
  traitState: TraitRuntimeState;
  log: string[];
}

export interface FakeScriptPortOptions {
  stats?: PlayerStat[];
  traitState?: TraitRuntimeState;
  mounted?: () => boolean;
  /** The play signal the port hands each run. */
  play?: { readonly aborted: boolean };
  /** The trait state a land helper's settle leaves, by helper. */
  settles?: Partial<Record<'landInventory' | 'landEffects' | 'settleBodies', TraitRuntimeState>>;
}

export interface FakeScriptPort {
  port: ScriptLandingPort;
  calls: ScriptLandingCall[];
  state: FakeScriptState;
  /** The commit names in call order, the reads and stop inputs left out. */
  steps(): string[];
}

const READS = new Set<keyof TurnScriptsPort>(['readTraitState', 'startTotals', 'mounted', 'playSignal', 'readStats', 'readEntityStats', 'awaitLandedWrites']);

export function fakeScriptLandingPort(options: FakeScriptPortOptions = {}): FakeScriptPort {
  const calls: ScriptLandingCall[] = [];
  const state: FakeScriptState = {
    stats: options.stats ?? [], entityStats: {}, codePins: {}, loreToggles: {}, mediaOverrides: {}, optionValues: {}, beforeBoxShare: {},
    traitState: options.traitState ?? {
      stats: options.stats ?? [], traits: [], disabledTraitIds: [], appliedValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {},
    },
    log: [],
  };
  const record = (name: keyof ScriptLandingPort, args: unknown[]) => calls.push({ name, args });
  const settle = (name: keyof NonNullable<FakeScriptPortOptions['settles']>, args: unknown[]) => {
    record(name, args);
    state.traitState = options.settles?.[name] ?? state.traitState;
  };
  const play = options.play ?? { aborted: false };
  const port: ScriptLandingPort = {
    readTraitState: () => (record('readTraitState', []), state.traitState),
    startTotals: () => (record('startTotals', []), actionTotals(() => {})),
    log: (line) => { record('log', [line]); state.log.push(line); },
    callouts: (events) => record('callouts', [events]),
    landInventory: (...args) => settle('landInventory', args),
    landEffects: (...args) => settle('landEffects', args),
    settleBodies: (...args) => settle('settleBodies', args),
    loreToggles: (update) => { record('loreToggles', []); state.loreToggles = update(state.loreToggles); },
    mediaOverrides: (update) => { record('mediaOverrides', []); state.mediaOverrides = update(state.mediaOverrides); },
    optionValues: (update) => { record('optionValues', []); state.optionValues = update(state.optionValues); },
    entityStats: (update) => { record('entityStats', []); state.entityStats = update(state.entityStats); },
    codePins: (update) => { record('codePins', []); state.codePins = update(state.codePins); },
    traits: (traits) => record('traits', [traits]),
    stats: (update) => { record('stats', []); state.stats = update(state.stats); },
    barDeltas: (changes) => record('barDeltas', [changes]),
    beforeBoxShare: (update) => { record('beforeBoxShare', []); state.beforeBoxShare = update(state.beforeBoxShare); },
    awaitLandedWrites: async () => { record('awaitLandedWrites', []); },
    mounted: () => (record('mounted', []), options.mounted?.() ?? true),
    playSignal: () => (record('playSignal', []), play),
  };
  return { port, calls, state, steps: () => calls.filter((call) => !READS.has(call.name)).map((call) => call.name) };
}

/** The fake with what the stat response's landing reads and commits; reads answer from the fake's own state. */
export function fakeTurnScriptsPort(options: FakeScriptPortOptions & { entityStats?: EntityStatValues } = {}): FakeScriptPort & { port: TurnScriptsPort } {
  const fake = fakeScriptLandingPort(options);
  fake.state.entityStats = options.entityStats ?? {};
  const record = (name: keyof TurnScriptsPort, args: unknown[]) => fake.calls.push({ name, args });
  const port: TurnScriptsPort = {
    ...fake.port,
    readStats: () => (record('readStats', []), fake.state.stats),
    readEntityStats: () => (record('readEntityStats', []), fake.state.entityStats),
    statDiagnostics: (...args) => record('statDiagnostics', args),
    showStatDeltas: (changes) => record('showStatDeltas', [changes]),
  };
  return { ...fake, port };
}
