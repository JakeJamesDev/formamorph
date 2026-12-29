/**
 * A Script Landing over its own Playthrough Store, for tests at the module's interface: the real land steps and
 * settle over the fixture world, and an effects port that records every call in order with its arguments.
 */
import { actionTotals } from '@/lib/statCodeTurn';
import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState, type PlaythroughStore } from '@/lib/playthroughState';
import type { PlayState } from '@/lib/playReads';
import { asMira, fixtureLandReads, items as fixtureItems } from '@/test/scriptLandingFixture';
import { storeLandTarget, type LandTarget } from '@/lib/turnPipeline/landTarget';
import type { ScriptLandingContext } from '@/lib/turnPipeline/scriptLanding';
import type { TurnScriptsLanding, TurnScriptsPort } from '@/lib/turnPipeline/scriptLandingTurn';
import type { Effect, Entity, Item, ItemInstance, PlayerStat, Skill, Trait } from '@/types';

export interface ScriptLandingCall {
  name: keyof TurnScriptsPort;
  args: unknown[];
}

export interface FakeLandingOptions {
  /** The store's starting slices over an empty playthrough with the fixture's persona. */
  state?: Partial<PlaythroughState>;
  stats?: PlayerStat[];
  instances?: readonly ItemInstance[];
  items?: Item[];
  effects?: Effect[];
  skills?: Skill[];
  traits?: Trait[];
  /** The world's entities over the fixture's, such as a persona that owns traits. */
  entities?: Entity[];
  mounted?: () => boolean;
  /** The play signal the context hands each run. */
  play?: { readonly aborted: boolean };
  /** Context members over the defaults. */
  context?: Partial<ScriptLandingContext>;
  /** Port members over the recording defaults. */
  port?: Partial<TurnScriptsPort>;
}

export interface FakeLanding {
  landing: TurnScriptsLanding;
  store: PlaythroughStore;
  /** The port's calls in order. */
  calls: ScriptLandingCall[];
  /** The land steps run so far. */
  lands(): number;
  /** The story log lines in order. */
  log: string[];
  /** The before box's share of the bar deltas. */
  beforeBoxShare(): Record<string, number>;
  state(): PlayState;
  /** The effect names in call order, the reads left out. */
  steps(): string[];
}

const READS = new Set<keyof TurnScriptsPort>(['startTotals']);

export function fakeScriptLanding(options: FakeLandingOptions = {}): FakeLanding {
  const store = createPlaythroughStore({
    ...emptyPlaythrough(), personaRef: asMira, globalStats: options.stats ?? [], itemInstances: options.instances ?? [], ...options.state,
  });
  const calls: ScriptLandingCall[] = [];
  const log: string[] = [];
  let lands = 0;
  const base = storeLandTarget(store);
  const target: LandTarget = { ...base, land: (fn) => { lands += 1; return base.land(fn); } };
  const recorded = <K extends keyof TurnScriptsPort>(name: K, member: TurnScriptsPort[K]): TurnScriptsPort[K] => {
    if (typeof member !== 'function') return member;
    return ((...args: unknown[]) => {
      calls.push({ name, args });
      return (member as (...a: unknown[]) => unknown)(...args);
    }) as TurnScriptsPort[K];
  };
  const play = options.play ?? { aborted: false };
  const context: ScriptLandingContext = {
    mounted: () => options.mounted?.() ?? true,
    playSignal: () => play,
    turnRead: () => ({ action: 'wait', number: 1, narration: '', choices: [] }),
    assemble: () => null,
    turnRunning: () => false,
    reroll: () => null,
    items: options.items ?? fixtureItems,
    effects: options.effects,
    skills: options.skills,
    holderOf: () => ({ kind: 'you' }),
    resolvePH: (text) => text,
    itemRunGeneration: () => 0,
    runningTurn: () => null,
    diaryNames: {},
    ...options.context,
  };
  const defaults: TurnScriptsPort = {
    log: (line) => { log.push(line); },
    callouts: () => {},
    startTotals: () => actionTotals(() => {}),
    statDiagnostics: () => {},
    chipsShown: () => {},
    weatherChange: () => {},
  };
  const merged: TurnScriptsPort = { ...defaults, ...options.port };
  const port = Object.fromEntries(
    Object.entries(merged).map(([name, member]) => [name, recorded(name as keyof TurnScriptsPort, member as never)]),
  ) as unknown as TurnScriptsPort; // Each member keeps its own type through `recorded`.
  const world = { items: options.items, effects: options.effects, traits: options.traits, entities: options.entities };
  return {
    landing: { target, reads: (state) => fixtureLandReads(state, world), context, port },
    store, calls, log,
    lands: () => lands,
    beforeBoxShare: () => store.get('beforeBoxShare'),
    state: () => store.snapshot(),
    steps: () => calls.filter((call) => !READS.has(call.name)).map((call) => call.name),
  };
}
