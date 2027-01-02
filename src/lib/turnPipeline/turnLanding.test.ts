import { describe, expect, it } from 'vitest';
import { landTurn, statRerollInput } from './turnLanding';
import { fakeTurnLandingPort, landingCommit, landingInput, OPEN_GATES, rerollLandingInput, STORED_TURN, type FakeCodeState, type FakePort, type FakePortOptions } from '@/test/turnLandingFakePort';
import { scoped, partOf } from '@/lib/scope';
import { deltasAdded, deltasShown } from '@/lib/statDeltaState';
import { EMPTY_BOOK } from '@/lib/positionEngine';
import { positionWorld } from '@/lib/positionPlay';
import { castCourses, ungatedPick } from '@/lib/entityKind';
import { oneRoutine } from '@/test/routines';
import { bold, stat, strength } from '@/test/scriptLandingFixture';
import { withScriptBook } from './scriptBook';
import { currentBook } from '@/lib/followerBook';
import type { FollowerState } from '@/lib/entityFollowing';
import type { LiveLandingInput, ScriptBook } from './turnLanding';
import type { StatCodeLanding } from './scriptLandingTurn';
import type { TurnCommit } from './computeTurnCommit';
import type { ReplayedTrigger } from '@/lib/statCodeTurn';
import type { TurnStatGates } from '@/lib/statGates';
import type { StatResponse } from '@/lib/statRequest';
import type { PlayedSideStats } from '@/lib/starvation';
import type { ItemScriptEvent } from '@/lib/inventory';
import type { AITurnResult, Effect, Entity, GameLocation, ModifierLedger, PlayerStat, Skill, Trait, TurnSkillUse } from '@/types';

const PIER: GameLocation = { id: 'loc-pier', name: 'The Long Pier' };
const HALL: GameLocation = { id: 'loc-hall', name: 'Guild Hall' };

/** After the AI code that moves the player, takes two hours, sets the weather, discovers, pins, names and meets. */
const STAT_RUN: StatCodeLanding = {
  gateStats: scoped({}),
  world: {
    location: HALL.id, minutes: 120, weather: 'storm', discover: [{ name: 'Oriel', description: 'A clerk.' }],
    pins: ['The ledger is open.'], namedWrites: [{ name: 'Ledger', text: 'Open.' }], entities: [{ kind: 'meet', entity: 'ent-9' }],
  },
  choices: ['Run for the hall'],
};

/** A copy the output run applied at the turn's first end, which the final end retimes. */
const APPLIED: ModifierLedger = {
  player: [{ copyId: 'copy-1', origin: { kind: 'effect', effectId: 'fx-1' }, startedAt: 11, endsAt: 14, values: {} }],
};

/** A copy the turn outlasts. */
const HELD: ModifierLedger = {
  player: [{ copyId: 'copy-0', origin: { kind: 'effect', effectId: 'fx-0' }, startedAt: 8, endsAt: 10.5, values: {} }],
};

/** An opening turn where every live step has something to land. */
const fullCommit = (): TurnCommit => landingCommit({
  statResponse: { requestId: 'req-1', updates: [], diagnostics: [] },
  isOpeningTurn: true,
  openingHour: 8,
  suggestedLocation: HALL.name,
  inventoryOps: [{ op: 'gain', item: 'Rope', quantity: 1, owner: 'player', to: 'player' }],
  weather: 'rain',
  passWeather: 'rain',
});

const hunger = (value: number) => stat({ id: 'stat-hunger', name: 'Hunger', value, max: 100 });
const health = (value: number) => stat({ id: 'stat-health', name: 'Health', value, max: 100 });
/** Vigor regains 1 an hour, so its gains count the regen hours. */
const vigor = (value: number) => stat({ id: 'stat-vigor', name: 'Vigor', value, regen: 1, baseRegen: 1 });
/** Bold, held only at Strength 5 or more, so every settle switches it off and fires its runs. */
const gatedBold: Trait = { ...bold, requires: [{ all: [{ kind: 'stat', id: 'strength', operator: '>=', value: 5, unit: 'raw' }] }] };

/** The stats when the turn landed: fed, so starvation fires only from the pre-turn stats. */
const STORE_STATS: PlayerStat[] = [hunger(60), health(100), vigor(50), strength(2)];
/** Hunger at the starvation threshold when the turn began. */
const PRE_TURN_STATS: PlayedSideStats = { global: [hunger(20), health(100)], played: [] };
const STARVING = "You're starving and lost 5 Health.";

const fullOptions = (over: FakePortOptions = {}): FakePortOptions => ({
  copies: HELD, copiesAfterOutput: APPLIED, statRun: STAT_RUN, stats: STORE_STATS, traits: [gatedBold],
  ...over, state: { globalTraits: [gatedBold], ...over.state },
});

/** A live landing that the player stayed for. */
const landLive = async (input: LiveLandingInput, fake: FakePort) => {
  const landed = await landTurn(input, fake.landing, fake.scripts);
  if (!landed) throw new Error('the landing ended early');
  return landed;
};

const fullInput = (commit: TurnCommit, signal?: AbortSignal) => landingInput(commit, {
  location: PIER,
  thresholdStats: PRE_TURN_STATS,
  locations: [PIER, HALL],
  entityMove: { start: EMPTY_BOOK, from: PIER.id, applied: EMPTY_BOOK },
  ...(signal ? { signal } : {}),
});

/** Where `name` was first called; a change whose `at` is at most this landed before it. */
const indexOf = (fake: FakePort, name: string) => fake.calls.findIndex((call) => call.name === name);
const choicesShown = (fake: FakePort) => fake.changesOf('choices').map((change) => change.value);
const valueOf = (fake: FakePort, id: string) => fake.state().globalStats.find((s) => s.id === id)?.value;
/** The hours each regen tick ran for, by what it gave Vigor. */
const regenHours = (fake: FakePort) => fake.changesOf('globalStats').flatMap(({ value }, n, all) => {
  const was = n ? all[n - 1].value : STORE_STATS;
  const gain = (value.find((s) => s.id === 'stat-vigor')?.value ?? 0) - (was.find((s) => s.id === 'stat-vigor')?.value ?? 0);
  return gain ? [gain] : [];
});
const starved = (fake: FakePort) => fake.log.filter((line) => line === STARVING).length;

describe('landTurn — live mode', () => {
  it('lands every step in the live order', async () => {
    const fake = fakeTurnLandingPort(fullOptions());
    await landTurn(fullInput(fullCommit()), fake.landing, fake.scripts);
    expect(fake.steps()).toEqual([
      // The AI's choices and the turn read.
      'choicesHeldForScripts', 'turnSeq', 'patchTurnRead',
      // Output-run writes, then the cast book for the pass and the Inventory pass under the sent gates.
      'landOutputRun', 'afterTriggers', 'inventoryOwnersAt', 'setScriptBook', 'startTotals', 'statGates', 'landInventoryPass',
      // Stat changes with the After the AI batch, then the wait for stat code.
      'statGates', 'applyStatChanges', 'statCode:wait',
      // Scripted choices.
      'patchTurnRead', 'turnSeq', 'clearMoveOffer',
      // Code move with the cast placed there, World Weather, follower placement.
      'set:currentLocation', 'set:uniqueStates', 'weatherChange', 'offerEntityMoves', 'set:uniqueStates',
      // Each Turn, settle with its callouts, item events.
      'runEffectTicks', 'callouts', 'runSettleRuns', 'runItemEvents', 'runSkillUses',
      'setScriptBook', 'armSnapshot', 'turnLanded',
    ]);
  });

  it('lands what the turn landed on the store', async () => {
    const fake = fakeTurnLandingPort(fullOptions());
    const landed = await landLive(fullInput(fullCommit()), fake);
    expect(landed.location).toBe(HALL);
    const state = fake.state();
    expect(state.startHour).toBe(8);
    // An hour, then the code's extra hour, each with regen and starvation over the pre-turn stats.
    expect(fake.changesOf('gameTime').map((change) => change.value)).toEqual([11, 12]);
    expect(regenHours(fake)).toEqual([1, 1]);
    expect(starved(fake)).toBe(2);
    expect(valueOf(fake, 'stat-health')).toBe(90);
    expect(fake.effectTimes).toEqual([11, 12]);
    expect(state.modifiers).toEqual({ player: [{ ...APPLIED.player[0], startedAt: 12, endsAt: 15 }] });
    expect(fake.argsOf('set:currentLocation')).toEqual([HALL]);
    expect(state.weather).toBe('storm');
    expect(fake.argsOf('weatherChange')).toEqual([expect.objectContaining({ to: 'storm' })]);
    expect(state.metEntities).toEqual(['ent-9']);
    expect(state.memoryNotes.map((note) => note.text)).toEqual(['The ledger is open.', 'Open.']);
    expect(state.discoveredEntities).toHaveLength(1);
    expect(state.disabledTraitIds).toEqual(['bold']);
    expect(fake.storedTurn()).toMatchObject({
      choices: ['Run for the hall'], aiChoices: ['Wave', 'Walk on'], locationId: HALL.id, timeDelta: 2,
      inventoryOps: [], inventoryOwners: [], inventoryLocationId: PIER.id,
    });
  });

  it('skips the steps a plain turn has nothing for', async () => {
    const fake = fakeTurnLandingPort();
    await landTurn(landingInput(landingCommit()), fake.landing, fake.scripts);
    expect(fake.steps()).toEqual([
      'choicesHeldForScripts', 'turnSeq', 'patchTurnRead', 'landOutputRun', 'afterTriggers', 'setScriptBook', 'startTotals', 'statGates',
      'landInventoryPass', 'statGates', 'runStatCode', 'statCode:wait', 'turnSeq', 'set:uniqueStates',
      'runEffectTicks', 'runItemEvents', 'runSkillUses', 'setScriptBook', 'armSnapshot', 'turnLanded',
    ]);
    expect(fake.state()).toMatchObject({ gameTime: 11, weather: 'clear', metEntities: [], memoryNotes: [], discoveredEntities: [], startHour: null });
  });

  it('logs a move by code where the player ends the turn', async () => {
    const fake = fakeTurnLandingPort(fullOptions());
    await landLive(fullInput(fullCommit()), fake);
    expect(fake.state().currentLocation).toBe(HALL);
    expect(fake.log).toContain('Moved to location: Guild Hall');
  });

  it('takes a Go the player took during the commit as the turn\'s move, and clears it', async () => {
    const fake = fakeTurnLandingPort({ earlyGo: HALL });
    const landed = await landLive(landingInput(landingCommit(), { location: PIER }), fake);
    expect(landed.location).toBe(HALL);
    expect(fake.state().earlyGo).toEqual({ pending: false });
  });

  it('clears an offer the player has not taken yet, so a Go after the landing is a move of its own', async () => {
    const fake = fakeTurnLandingPort({ state: { earlyGo: { pending: true } } });
    const landed = await landLive(landingInput(landingCommit(), { location: PIER }), fake);
    expect(landed.location).toBe(PIER);
    expect(fake.state().earlyGo).toEqual({ pending: false });
  });

  it('passes time before the wait for stat code, and merges the code writes after it', async () => {
    const fake = fakeTurnLandingPort(fullOptions());
    await landTurn(fullInput(fullCommit()), fake.landing, fake.scripts);
    const wait = indexOf(fake, 'statCode:wait');
    const [first, extra] = fake.changesOf('gameTime');
    // A change's `at` counts the calls before it, so the first lands before the wait.
    expect(first.at).toBeLessThanOrEqual(wait);
    expect(extra.at).toBeGreaterThan(wait);
    expect(wait).toBeLessThan(indexOf(fake, 'clearMoveOffer'));
    // The merged code writes reach the later steps: the move, the extra hours and the stored turn.
    expect(fake.argsOf('set:currentLocation')).toEqual([HALL]);
    expect(fake.storedTurn()?.timeDelta).toBe(2);
  });

  it('lands every step when Stop is raised during the landing, and only gates the held choices', async () => {
    const plain = fakeTurnLandingPort(fullOptions({ holdForScripts: true }));
    await landTurn(fullInput(fullCommit()), plain.landing, plain.scripts);

    const controller = new AbortController();
    const stopped = fakeTurnLandingPort(fullOptions({ holdForScripts: true, whileStatCodeRuns: () => controller.abort() }));
    await landTurn(fullInput(fullCommit(), controller.signal), stopped.landing, stopped.scripts);

    // The scripted list never reaches the turn read; every other step lands as it would.
    const scriptedRead = plain.steps().indexOf('patchTurnRead', plain.steps().indexOf('statCode:wait'));
    expect(stopped.steps()).toEqual(plain.steps().filter((_, index) => index !== scriptedRead));
    expect(plain.argsOf('releaseHeldChoices')).toEqual([true]);
    expect(stopped.argsOf('releaseHeldChoices')).toEqual([false]);
    expect(choicesShown(plain)).toEqual([['Run for the hall']]);
    expect(choicesShown(stopped)).toEqual([['Wave', 'Walk on']]);
    expect(stopped.storedTurn()).toMatchObject({ choices: ['Wave', 'Walk on'] });
    expect(stopped.storedTurn()).not.toHaveProperty('aiChoices');
    expect(stopped.state().gameTime).toBe(plain.state().gameTime);
  });

  it('shows the scripted choices of a turn that held none, even after a Stop', async () => {
    const controller = new AbortController();
    const fake = fakeTurnLandingPort(fullOptions({ whileStatCodeRuns: () => controller.abort() }));
    await landTurn(fullInput(fullCommit(), controller.signal), fake.landing, fake.scripts);
    expect(choicesShown(fake)).toEqual([['Wave', 'Walk on'], ['Run for the hall']]);
    expect(fake.steps()).toContain('armSnapshot');
  });

  it('leaves the choices to a newer turn that started during the landing', async () => {
    const fake = fakeTurnLandingPort(fullOptions({ holdForScripts: true, supersededDuringStatCode: true }));
    await landTurn(fullInput(fullCommit()), fake.landing, fake.scripts);
    expect(fake.steps()).not.toContain('releaseHeldChoices');
    expect(choicesShown(fake)).toEqual([]);
    expect(fake.steps()).toContain('turnLanded');
  });
  it('leaves the writes made before a throw mid-landing, and arms no snapshot', async () => {
    const fake = fakeTurnLandingPort(fullOptions());
    fake.scripts.runItemEvents = async () => { throw new Error('item run failed'); };
    await expect(landTurn(fullInput(fullCommit()), fake.landing, fake.scripts)).rejects.toThrow('item run failed');
    expect(fake.state()).toMatchObject({ gameTime: 12, weather: 'storm', metEntities: ['ent-9'], disabledTraitIds: ['bold'] });
    expect(fake.storedTurn()).toMatchObject({ choices: ['Run for the hall'], timeDelta: 2 });
    for (const step of ['armSnapshot', 'turnLanded'] as const) expect(fake.steps()).not.toContain(step);
  });
});

/** What a stat re-roll's request answers. */
const REROLLED: StatResponse = {
  requestId: 'req-2', diagnostics: [],
  updates: [{ ownerId: null, id: 'stat-nerve', name: 'Nerve', value: -2, max: 0 }],
};
/** What that answer writes on the stored turn. */
const REROLLED_FIELDS = { stat_changes: [{ nerve: -2 }], statAsks: [{ ownerId: null, id: 'stat-nerve', value: -2, max: 0 }] };
/** What `STAT_RUN`'s memory writes on it. */
const REROLLED_MEMORY = { scriptMemory: { edits: [], pins: [{ place: 0, call: 0, text: 'The ledger is open.' }], meets: ['ent-9'] } };
/** What a replay with no script memory writes on it. */
const NO_MEMORY = { scriptMemory: { edits: [] } };
/** The hours and clock `STAT_RUN` left the turn on. */
const LANDED = { turnHours: 2, clock: { deltaHours: 2, elapsedHours: 12 } };

/** A saved During AI Output run's writes to a stat, a trait and a pin. */
const OUTPUT_WRITES: readonly ReplayedTrigger[] = [
  { name: 'Ink', writes: { stats: [{ owner: null, writes: [{ id: 'nerve', value: 5 }] }], placeholders: [{ id: 'tone', path: [], value: 'bright' }] } },
  { name: 'Nerve', owner: 'ent-9', writes: { traits: { world: [{ name: 'Brave', enabled: true }], entities: [] } } },
];

/** `fullInput` and its fake, landed as a stat re-roll of a turn with output writes. */
const landReroll = async (over: FakePortOptions = {}, commit = fullCommit()): Promise<FakePort> => {
  const fake = fakeTurnLandingPort(fullOptions({ statResponse: REROLLED, copiesDuringStatCode: APPLIED, ...over }));
  await landTurn(rerollLandingInput(fullInput(commit), { landed: LANDED, outputWrites: OUTPUT_WRITES }), fake.landing, fake.scripts);
  return fake;
};

const argsOfEvery = (fake: FakePort, name: FakePort['calls'][number]['name']) => fake.calls.filter((call) => call.name === name).map((call) => call.args);

describe('landTurn — stat re-roll mode', () => {
  it('lands its steps in the live order, and makes no call for a skipped step', async () => {
    const fake = await landReroll();
    expect(fake.steps()).toEqual([
      'landOutputRun', 'afterTriggers', 'setScriptBook', 'startTotals', 'landInventoryPass',
      'requestStats', 'applyStatChanges', 'statCode:wait',
      'patchTurnRead', 'choicesEnabled',
      'runEffectTicks', 'callouts', 'runSettleRuns', 'runItemEvents', 'runSkillUses', 'setScriptBook', 'armSnapshot',
    ]);
  });

  it('makes no call for any named skip, and leaves the scene as it stands, over a commit where the live turn moves each', async () => {
    const discovery = { entity: { id: 'ent-7', name: 'Oriel' }, sourceTurnId: 'turn-1' } as TurnCommit['discoveries'][number];
    const commit = { ...fullCommit(), discoveries: [discovery], codeMove: HALL.id, codeWrites: { weather: 'storm' as const, entities: [{ kind: 'meet' as const, entity: 'ent-9' }] } };
    const live = fakeTurnLandingPort(fullOptions({ earlyGo: HALL }));
    await landTurn(fullInput(commit), live.landing, live.scripts);
    const reroll = await landReroll({ earlyGo: HALL }, commit);
    for (const step of ['set:currentLocation', 'set:earlyGo', 'weatherChange', 'offerEntityMoves', 'set:uniqueStates', 'clearMoveOffer', 'turnLanded'] as const) {
      expect(live.steps(), step).toContain(step);
      expect(reroll.steps(), step).not.toContain(step);
    }
    expect(live.state()).toMatchObject({ gameTime: 12, weather: 'storm', startHour: 8 });
    expect(live.state().discoveredEntities).not.toEqual([]);
    // The re-roll's clock is the turn's end, sent at 10 plus its two stored hours.
    expect(reroll.state()).toMatchObject({ gameTime: 12, weather: 'clear', discoveredEntities: [], startHour: null });
    // Code that shortens the turn moves the live clock back; a re-roll sets its clock once, to its stored end.
    const shorter: FakePortOptions = { statRun: { gateStats: scoped({}), world: { minutes: 30 } } };
    const shortLive = fakeTurnLandingPort(fullOptions(shorter));
    await landTurn(fullInput(fullCommit()), shortLive.landing, shortLive.scripts);
    expect(shortLive.changesOf('gameTime').map((change) => change.value)).toEqual([11, 10.5]);
    const shortened = fakeTurnLandingPort(fullOptions(shorter));
    const halfHour = { turnHours: 0.5, clock: { deltaHours: 0.5, elapsedHours: 10.5 } };
    await landTurn(rerollLandingInput(fullInput(fullCommit()), { landed: halfHour }), shortened.landing, shortened.scripts);
    expect(shortened.changesOf('gameTime')).toEqual([{ at: 0, value: 10.5 }]);
  });

  it('lands nothing past the request when a Stop ends it', async () => {
    const controller = new AbortController();
    const fake = fakeTurnLandingPort(fullOptions({ whileStatsRequested: () => controller.abort() }));
    const landed = await landTurn(rerollLandingInput(fullInput(fullCommit(), controller.signal)), fake.landing, fake.scripts);
    expect(landed).toBeNull();
    expect(fake.steps().at(-1)).toBe('requestStats');
    expect(regenHours(fake)).toEqual([]);
  });

  it('lands nothing more when a Stop comes during stat code', async () => {
    const controller = new AbortController();
    const fake = fakeTurnLandingPort(fullOptions({ whileStatCodeRuns: () => controller.abort() }));
    const landed = await landTurn(rerollLandingInput(fullInput(fullCommit(), controller.signal)), fake.landing, fake.scripts);
    expect(landed).toBeNull();
    expect(fake.steps().at(-1)).toBe('statCode:wait');
    expect(fake.changesOf('fullMessageHistory')).toEqual([]);
  });

  it('starts After the AI once the switch runs end, unless a Stop of a re-roll comes first', async () => {
    const stopped = async (asReroll: boolean) => {
      const controller = new AbortController();
      const switchRuns = async () => { await Promise.resolve(); controller.abort(); return { label: 'switched' }; };
      const fake = fakeTurnLandingPort(fullOptions({ switchRuns }));
      const input = fullInput(fullCommit(), controller.signal);
      const landed = asReroll
        ? await landTurn(rerollLandingInput(input), fake.landing, fake.scripts)
        : await landTurn(input, fake.landing, fake.scripts);
      return { fake, landed };
    };
    const live = await stopped(false);
    expect(live.landed).not.toBeNull();
    // After the AI starts over the state the switch runs left.
    expect(live.fake.steps().slice(live.fake.steps().indexOf('switchRuns'))).toContain('applyStatChanges');
    expect(live.fake.argsOf('applyStatChanges')?.[2]).toEqual({ label: 'switched' });
    const reroll = await stopped(true);
    expect(reroll.landed).toBeNull();
    expect(reroll.fake.steps().at(-1)).toBe('switchRuns');
  });

  it('keeps the bar change of a switch run that ends while a re-roll asks for its stats', async () => {
    const fake = fakeTurnLandingPort(fullOptions({
      switchRuns: async () => ({ label: 'switched' }), statResponse: REROLLED,
      whileStatsRequested: () => fake.store.set('statDeltas', (prev) => deltasAdded(prev, null, { strength: 7 })),
    }));
    const apply = fake.scripts.applyStatChanges;
    // The response's own change to the stat, shown as the real landing shows it.
    Object.assign(fake.scripts, { applyStatChanges: (...args: Parameters<typeof apply>) => {
      fake.store.set('statDeltas', (prev) => deltasShown(prev, null, { strength: 3 }));
      return apply(...args);
    } });
    await landTurn(rerollLandingInput(fullInput(fullCommit())), fake.landing, fake.scripts);
    expect(partOf(fake.store.get('statDeltas').held, null)).toMatchObject({ strength: 10 });
  });

  it.each(['runEffectTicks', 'runSettleRuns', 'runItemEvents', 'runSkillUses'] as const)('lands nothing past %s when a Stop comes during it, where the live turn lands on', async (step) => {
    const stopAt = (controller: AbortController) => {
      const fake = fakeTurnLandingPort(fullOptions({ statResponse: REROLLED }));
      const run = fake.scripts[step] as (...args: unknown[]) => Promise<void>;
      Object.assign(fake.scripts, { [step]: async (...args: unknown[]) => { await run(...args); controller.abort(); } });
      return fake;
    };
    const rerollStop = new AbortController();
    const reroll = stopAt(rerollStop);
    expect(await landTurn(rerollLandingInput(fullInput(fullCommit(), rerollStop.signal)), reroll.landing, reroll.scripts)).toBeNull();
    expect(reroll.steps().at(-1)).toBe(step);
    const liveStop = new AbortController();
    const live = stopAt(liveStop);
    await landTurn(fullInput(fullCommit(), liveStop.signal), live.landing, live.scripts);
    expect(live.steps()).toContain('armSnapshot');
  });

  it('gives the Inventory pass the live action and narration to check prices against, and a re-roll none', async () => {
    const commit = fullCommit();
    const live = fakeTurnLandingPort(fullOptions());
    await landTurn({ ...fullInput(commit), action: 'I buy the lantern.' }, live.landing, live.scripts);
    expect(commit.turn.narration).toBeTruthy();
    expect(live.argsOf('landInventoryPass')?.[7]).toEqual({ action: 'I buy the lantern.', narration: commit.turn.narration });
    const fake = await landReroll({});
    expect(fake.argsOf('landInventoryPass')).toBeDefined();
    expect(fake.argsOf('landInventoryPass')?.[7]).toBeUndefined();
  });

  it('has a live Inventory pass pay entity stats under the gates the turn was sent with, and a re-roll under its saved ones', async () => {
    const sent: TurnStatGates['sent'] = { global: new Set(['calm']), owners: { guard: new Set(['funds']) } };
    const live = fakeTurnLandingPort(fullOptions({ gates: { player: new Set(), sent } }));
    await landTurn(fullInput(fullCommit()), live.landing, live.scripts);
    expect(live.argsOf('landInventoryPass')?.[6]).toBeUndefined();
    expect(live.argsOf('landInventoryPass')?.[8]).toBe(sent);
    const reroll = await landReroll({ gates: { player: new Set(), sent } });
    expect(reroll.argsOf('landInventoryPass')?.[6]).toBeDefined();
    expect(reroll.argsOf('landInventoryPass')?.[8]).toBeUndefined();
  });

  it('asks and lands over the state the Inventory pass left', async () => {
    const moved = { label: 'after the pass' };
    const fake = await landReroll({ inventory: { kept: [], landed: { state: moved, events: [] } } });
    expect(fake.argsOf('landInventoryPass')?.[3]).toEqual({ label: 'replayed' });
    expect(fake.argsOf('requestStats')).toEqual([moved]);
    expect(fake.argsOf('applyStatChanges')?.slice(0, 3)).toEqual([REROLLED, { deltaHours: 1, elapsedHours: 11 }, moved]);
  });

  it.each(['live', 'reroll'] as const)('lands the Skill Uses over what the Inventory pass left, and the stat changes over what they left: %s', async (mode) => {
    const passed = { label: 'after the pass' };
    const used = { label: 'after the uses' };
    const events = [{ name: 'item' }, { name: 'skill' }] as unknown as ItemScriptEvent[];
    const stored: TurnSkillUse = { user: { kind: 'you' }, skillId: 'mend', targets: [], hit: true };
    const sent: TurnStatGates['sent'] = { global: new Set(['calm']), owners: {} };
    const over: FakePortOptions = {
      gates: { player: new Set(), sent },
      inventory: { kept: [], landed: { state: passed, events: [events[0]] } },
      skillUses: { kept: [stored], cooldowns: [], landed: { state: used, events: [events[1]], changes: { moves: [], blocked: [] } } },
    };
    const found = [{ user: { kind: 'you' as const }, skill: {} as Skill, targets: [], outcome: { kind: 'rolled' as const, hit: true } }];
    const scene = { locationId: PIER.id, present: [] };
    const fake = mode === 'reroll' ? await landReroll(over, { ...fullCommit(), turn: { ...fullCommit().turn, skillUses: [stored] } }) : fakeTurnLandingPort(fullOptions(over));
    if (mode === 'live') await landTurn(fullInput({ ...fullCommit(), skillUses: { found, scene } }), fake.landing, fake.scripts);

    const steps = fake.steps();
    expect(steps.indexOf('landSkillUses')).toBe(steps.indexOf('landInventoryPass') + 1);
    const [source, base, , gates] = fake.argsOf('landSkillUses') ?? [];
    expect(source).toMatchObject(mode === 'live' ? { found, scene } : { stored: [stored] });
    expect(base).toBe(passed);
    // A re-roll reads its saved turn's switches.
    expect(gates).toBe(mode === 'live' ? sent : OPEN_GATES.sent);
    expect(fake.argsOf('applyStatChanges')?.[2]).toBe(used);
    if (mode === 'reroll') expect(fake.argsOf('requestStats')).toEqual([used]);
    expect(fake.argsOf('runItemEvents')?.[0]).toEqual(events);
    // The uses' own scripts run once the turn's item events did.
    expect(steps.indexOf('runSkillUses')).toBe(steps.indexOf('runItemEvents') + 1);
    expect(fake.argsOf('runSkillUses')?.[0]).toEqual([stored]);
  });

  it('puts the AI list back over a saved scripted one, and leaves choices alone otherwise', async () => {
    const statRun = { gateStats: scoped({}) };
    const scripted = { ...fullCommit(), turn: { ...fullCommit().turn, aiChoices: ['Wave', 'Walk on'] } };
    const aiListStored = { state: { fullMessageHistory: [{ role: 'user' as const, content: 'Wave.' }, { role: 'assistant' as const, content: JSON.stringify({ ...STORED_TURN, choices: ['Run'], aiChoices: ['Wave', 'Walk on'] }) }] } };
    const back = await landReroll({ statRun, ...aiListStored }, scripted);
    expect(choicesShown(back)).toEqual([['Wave', 'Walk on']]);
    expect(back.storedTurn()).toEqual({ ...STORED_TURN, ...REROLLED_FIELDS, ...NO_MEMORY, choices: ['Wave', 'Walk on'] });
    const kept = await landReroll({ statRun });
    expect(choicesShown(kept)).toEqual([]);
    expect(kept.storedTurn()).toEqual({ ...STORED_TURN, ...REROLLED_FIELDS, ...NO_MEMORY });
    expect(choicesShown(await landReroll({ choicesEnabled: false }, scripted))).toEqual([]);
  });
});

describe('landTurn — parity of the two modes', () => {
  /** The calls only one mode makes over one commit, by the reason the module names. */
  const ONLY_IN_ONE_MODE: Record<string, { live?: string[]; reroll?: string[] }> = {
    'opening steps (Q26)': { live: ['choicesHeldForScripts', 'turnSeq', 'patchTurnRead'] },
    'stat request (Q26)': { reroll: ['requestStats'] },
    'choices landing (Q26, Script Run Order Q18)': { live: ['turnSeq'], reroll: ['choicesEnabled'] },
    'saved owners (Q53, Q62)': { live: ['inventoryOwnersAt'] },
    'move offer clear': { live: ['clearMoveOffer'] },
    'code move': { live: ['set:currentLocation', 'set:uniqueStates'] },
    'early Go': { live: ['set:earlyGo'] },
    'World Weather': { live: ['weatherChange'] },
    'follower placement': { live: ['offerEntityMoves', 'set:uniqueStates'] },
    'stat gates read as they stand (Q36)': { live: ['statGates'] },
    'the Inventory pass under the sent gates (Q36)': { live: ['statGates'] },
    'Running Turn end (Q27)': { live: ['turnLanded'] },
  };

  const bothModes = async (over: FakePortOptions = {}) => {
    const live = fakeTurnLandingPort(fullOptions(over));
    await landTurn(fullInput(fullCommit()), live.landing, live.scripts);
    return { live, reroll: await landReroll(over) };
  };

  it('makes the same calls, and the steps no difference names in the same order', async () => {
    const { live, reroll } = await bothModes({ earlyGo: HALL });
    const onlyIn = (mode: 'live' | 'reroll') => Object.values(ONLY_IN_ONE_MODE).flatMap((difference) => difference[mode] ?? []);
    /** How many calls of each step `fake` makes that `named` does not claim. */
    const shared = (fake: FakePort, named: string[]) => {
      const left = new Map<string, number>();
      for (const step of fake.steps()) left.set(step, (left.get(step) ?? 0) + 1);
      for (const step of named) left.set(step, (left.get(step) ?? 0) - 1);
      return Object.fromEntries([...left].filter(([, count]) => count !== 0).sort());
    };
    expect(shared(live, onlyIn('live'))).toEqual(shared(reroll, onlyIn('reroll')));
    const named = new Set([...onlyIn('live'), ...onlyIn('reroll')]);
    const common = (fake: FakePort) => fake.steps().filter((step) => !named.has(step));
    expect(common(live)).toEqual(common(reroll));
  });

  it('Q26: both modes lay the before box\'s share back once, straight after the Inventory pass and before the stat request or changes', async () => {
    const { live, reroll } = await bothModes({ beforeBoxShare: { nerve: 2 }, state: { statDeltas: { recent: scoped({ nerve: 9 }), fading: true, held: scoped({ nerve: 9, grit: 1 }), draining: scoped({}), chipsOpen: true } } });
    for (const [mode, fake] of [['live', live], ['reroll', reroll]] as const) {
      const firstAsk = indexOf(fake, mode === 'live' ? 'applyStatChanges' : 'requestStats');
      const before = fake.changesOf('statDeltas').filter((change) => change.at <= firstAsk);
      expect(before.map((change) => change.at), mode).toEqual([indexOf(fake, 'landInventoryPass') + 1]);
      expect(partOf(before[0].value.held, null), mode).toEqual({ nerve: 2 });
    }
  });

  it('gives the shared steps the same arguments, and lands the same Effect step and settle', async () => {
    const { live, reroll } = await bothModes();
    for (const step of ['afterTriggers', 'setScriptBook', 'startTotals', 'runEffectTicks', 'runSettleRuns', 'runItemEvents', 'armSnapshot'] as const) {
      expect(reroll.argsOf(step), step).toEqual(live.argsOf(step));
    }
    // The clock, the triggers and the threshold stats match; the base state has its own tests.
    for (const at of [1, 3, 4]) expect(reroll.argsOf('applyStatChanges')?.[at]).toEqual(live.argsOf('applyStatChanges')?.[at]);
    expect(reroll.effectTimes).toEqual(live.effectTimes);
    expect(reroll.state().modifiers).toEqual(live.state().modifiers);
    expect(reroll.state().disabledTraitIds).toEqual(live.state().disabledTraitIds);
  });

  it('Q9: both modes write the stored turn once, after the wait, the re-roll only the fields it changes', async () => {
    const { live, reroll } = await bothModes();
    for (const fake of [live, reroll]) {
      const writes = fake.changesOf('fullMessageHistory');
      expect(writes).toHaveLength(1);
      expect(writes[0].at).toBeGreaterThan(indexOf(fake, 'statCode:wait'));
    }
    expect(live.storedTurn()?.narration).toBe('The gulls scatter.');
    expect(reroll.storedTurn()).toEqual({
      ...STORED_TURN, ...REROLLED_FIELDS, ...REROLLED_MEMORY, choices: ['Run for the hall'], aiChoices: ['Wave', 'Walk on'],
    });
  });

  it('Q10: both modes start the rest of the landing from the state the output run left', async () => {
    const output = { written: { label: 'after the output run' } };
    const live = fakeTurnLandingPort(fullOptions({ output }));
    await landTurn(fullInput(fullCommit()), live.landing, live.scripts);
    for (const fake of [live, await landReroll({ output })]) {
      expect(fake.argsOf('landInventoryPass')?.[3]).toEqual(output.written);
      expect(fake.argsOf('applyStatChanges')?.[2]).toEqual(output.written);
    }
  });

  /** `fullInput` landed live with `statRun`, and its stored turn landed again through the saved-turn input. */
  const landedThenRerolled = async (
    statRun: StatCodeLanding, strip = (turn: AITurnResult) => turn, rerun = statRun, output?: FakePortOptions['output'],
    commit: Partial<TurnCommit> = {},
  ) => {
    const live = fakeTurnLandingPort(fullOptions({ statRun, ...(output && { output }) }));
    await landLive(fullInput({ ...fullCommit(), ...commit }), live);
    const stored = strip(live.storedTurn()!);
    const reroll = fakeTurnLandingPort(fullOptions({
      statResponse: REROLLED, statRun: rerun, copiesDuringStatCode: APPLIED,
      state: { fullMessageHistory: [{ role: 'user', content: 'Wave.' }, { role: 'assistant', content: JSON.stringify(stored) }] },
    }));
    const rerolled = await landTurn(statRerollInput(stored, {
      signal: new AbortController().signal, location: PIER, sentAt: 10, calendar: undefined, thresholdStats: PRE_TURN_STATS,
      startLocationId: PIER.id,
      saved: {
        base: { label: 'replayed' }, owners: stored.inventoryOwners ?? [], gates: OPEN_GATES, book: EMPTY_BOOK,
        bookDifference: undefined, playerChanges: { pins: [], untouched: [], names: [], rows: [] },
      },
    }), reroll.landing, reroll.scripts);
    return { live, reroll, stored, rerolled };
  };

  it('Q10: lands the stored turn\'s output writes through the Script Landing again, over the replayed state', async () => {
    const { live, reroll, stored } = await landedThenRerolled(STAT_RUN, undefined, undefined, { written: { label: 'live' }, writes: OUTPUT_WRITES });
    expect(live.argsOf('landOutputRun')).toEqual([]);
    expect(stored.outputWrites).toEqual(OUTPUT_WRITES);
    expect(reroll.argsOf('landOutputRun')).toEqual([{ base: { label: 'replayed' }, writes: OUTPUT_WRITES }]);
  });

  it('stores no output writes for a run that wrote none, and its re-roll lands none', async () => {
    for (const writes of [undefined, []]) {
      const { reroll, stored, rerolled } = await landedThenRerolled(STAT_RUN, undefined, undefined, { written: null, writes });
      expect(stored).not.toHaveProperty('outputWrites');
      expect(reroll.steps()).not.toContain('landOutputRun');
      expect(reroll.argsOf('landInventoryPass')?.[3]).toEqual({ label: 'replayed' });
      expect(rerolled).not.toBeNull();
    }
  });

  it('lands nothing past the output writes when a Stop comes during them, where the live turn lands on', async () => {
    const stop = new AbortController();
    const reroll = fakeTurnLandingPort(fullOptions({ whileOutputLands: () => stop.abort() }));
    expect(await landTurn(rerollLandingInput(fullInput(fullCommit(), stop.signal), { outputWrites: OUTPUT_WRITES }), reroll.landing, reroll.scripts)).toBeNull();
    expect(reroll.steps().at(-1)).toBe('landOutputRun');
    const liveStop = new AbortController();
    const live = fakeTurnLandingPort(fullOptions({ whileOutputLands: () => liveStop.abort() }));
    await landTurn(fullInput(fullCommit(), liveStop.signal), live.landing, live.scripts);
    expect(live.steps()).toContain('armSnapshot');
  });

  it('sets a re-roll\'s live clock to the turn\'s start plus its stored hours, ahead of its stat code', async () => {
    const { live, reroll } = await landedThenRerolled(STAT_RUN);
    // Sent at 10, stored at 2 hours: the clock lands at 12 before any step, whatever it read before.
    expect(reroll.changesOf('gameTime')).toEqual([{ at: 0, value: 12 }]);
    // The live turn advances its clock an hour at a time instead.
    expect(live.changesOf('gameTime').map((change) => change.value)).toEqual([11, 12]);
  });

  it('charges a re-roll of a turn whose script added time the live hours, in the same steps', async () => {
    const { live, reroll, stored, rerolled } = await landedThenRerolled(STAT_RUN);
    expect(stored).toMatchObject({ timeDelta: 2, timeDeltaBeforeCode: 1 });
    expect(live.argsOf('applyStatChanges')?.[1]).toEqual({ deltaHours: 1, elapsedHours: 11 });
    expect(reroll.argsOf('applyStatChanges')?.[1]).toEqual({ deltaHours: 1, elapsedHours: 11, calendar: undefined });
    expect(regenHours(live)).toEqual([1, 1]);
    expect(regenHours(reroll)).toEqual([1, 1]);
    expect(starved(reroll)).toBe(2);
    // One tick before the wait for stat code and one after it, in both modes.
    for (const fake of [live, reroll]) {
      const wait = indexOf(fake, 'statCode:wait');
      const ticks = fake.changesOf('globalStats');
      expect(ticks[0].at).toBeLessThanOrEqual(wait);
      expect(ticks.at(-1)!.at).toBeGreaterThan(wait);
    }
    // The re-roll's clock lands once, at the turn's end and ahead of every step; its regen moves no clock.
    expect(reroll.changesOf('gameTime')).toEqual([{ at: 0, value: 12 }]);
    expect(live.effectTimes).toEqual([11, 12]);
    expect(reroll.effectTimes).toEqual([11, 12]);
    expect(reroll.state().modifiers).toEqual(live.state().modifiers);
    expect(rerolled?.final).toMatchObject({ turnHours: 2, clock: { deltaHours: 2, elapsedHours: 12 } });
    // The rest of the landing matches: the saved pass, the hours and end of the Effect step.
    expect(reroll.argsOf('landInventoryPass')?.slice(0, 3)).toEqual([[], PIER, []]);
    // The pass pays under the gates the stats land under; a live one reads its own.
    expect(reroll.argsOf('landInventoryPass')?.[6]).toBeDefined();
    expect(reroll.argsOf('landInventoryPass')?.[6]).toBe(reroll.argsOf('applyStatChanges')?.[5]);
    expect(live.argsOf('landInventoryPass')?.[6]).toBeUndefined();
    expect(reroll.steps()).not.toContain('inventoryOwnersAt');
    expect(reroll.argsOf('runEffectTicks')?.slice(1, 3)).toEqual(live.argsOf('runEffectTicks')?.slice(1, 3));
    expect(reroll.argsOf('applyStatChanges')?.[4]).toEqual(PRE_TURN_STATS);
    expect(choicesShown(reroll)).toEqual([['Run for the hall']]);
    expect(reroll.storedTurn()).toEqual({ ...stored, ...REROLLED_FIELDS, ...REROLLED_MEMORY, choices: ['Run for the hall'], aiChoices: ['Wave', 'Walk on'] });
  });

  it('ticks no extra regen in either mode when the script shortened the turn', async () => {
    const { live, reroll, stored } = await landedThenRerolled({ gateStats: scoped({}), world: { minutes: 30 } });
    expect(stored).toMatchObject({ timeDelta: 0.5, timeDeltaBeforeCode: 1 });
    expect(reroll.argsOf('applyStatChanges')?.[1]).toMatchObject({ deltaHours: 1, elapsedHours: 11 });
    expect(regenHours(live)).toEqual([1]);
    expect(regenHours(reroll)).toEqual([1]);
    expect(live.changesOf('gameTime').map((change) => change.value)).toEqual([11, 10.5]);
    // The re-roll's clock lands once, at the shortened turn's end.
    expect(reroll.changesOf('gameTime')).toEqual([{ at: 0, value: 10.5 }]);
    expect(reroll.effectTimes).toEqual(live.effectTimes);
  });

  it('stores the pre-code hours only when a script changed the hours', async () => {
    for (const world of [undefined, { pins: ['A note.'] }, { minutes: 60 }]) {
      const { stored } = await landedThenRerolled({ gateStats: scoped({}), world });
      expect(stored).not.toHaveProperty('timeDeltaBeforeCode');
    }
  });

  it('starts After the AI from the On Call and During AI Output advances, and adds its own to them', async () => {
    // An On Call write already set the commit to two hours.
    const onCall = { turnHours: 2, clock: { deltaHours: 2, elapsedHours: 12, advancedHours: 2 }, codeWrites: { minutes: 120 } };
    const output = { written: null, world: { minutes: 180 }, writes: [{ name: 'Bell', writes: { minutes: 180 } }] };
    const { live, reroll, stored } = await landedThenRerolled({ gateStats: scoped({}), world: { minutes: 60 } }, undefined, undefined, output, onCall);
    expect(stored).toMatchObject({ timeDelta: 6, timeDeltaBeforeCode: 5 });
    for (const fake of [live, reroll]) {
      expect(fake.argsOf('applyStatChanges')?.[1]).toEqual({ deltaHours: 5, elapsedHours: 15, advancedHours: 5 });
      expect(regenHours(fake)).toEqual([5, 1]);
      expect(fake.state().gameTime).toBe(16);
      expect(fake.effectTimes.at(-1)).toBe(16);
    }
  });

  it('keeps the hours of a copy the output run applied, through its advance and one After the AI', async () => {
    const output = { written: null, world: { minutes: 180 }, writes: [] };
    const fake = fakeTurnLandingPort(fullOptions({ output, statRun: { gateStats: scoped({}), world: { minutes: 60 } } }));
    await landTurn(fullInput(fullCommit()), fake.landing, fake.scripts);
    // Applied at the first end, 11, for three hours; the turn ends at 14.
    expect(fake.state().modifiers.player).toMatchObject([{ startedAt: 14, endsAt: 17 }]);
  });

  it('adds an After the AI advance to the one Before the AI made', async () => {
    const before = { turnHours: 1, clock: { deltaHours: 1, elapsedHours: 11, advancedHours: 1 }, codeWrites: { minutes: 60 } };
    const { live, stored } = await landedThenRerolled({ gateStats: scoped({}), world: { minutes: 60 } }, undefined, undefined, undefined, before);
    expect(stored).toMatchObject({ timeDelta: 2, timeDeltaBeforeCode: 1 });
    expect(live.state().gameTime).toBe(12);
  });

  const EIGHT_HOURS = { turnHours: 8, clock: { deltaHours: 8, elapsedHours: 18 } };
  it('lands and ticks the ten minutes a During AI Output Script made of a measured eight hours', async () => {
    const output = { written: null, world: { minutes: 10 }, writes: [{ name: 'Bell', writes: { minutes: 10 } }] };
    const { live, reroll, stored } = await landedThenRerolled({ gateStats: scoped({}) }, undefined, undefined, output, EIGHT_HOURS);
    expect(stored.timeDelta).toBeCloseTo(1 / 6);
    expect(stored).not.toHaveProperty('timeDeltaBeforeCode');
    for (const fake of [live, reroll]) {
      expect(fake.state().gameTime).toBeCloseTo(10 + 1 / 6);
      expect(regenHours(fake)).toEqual([expect.closeTo(1 / 6)]);
      // Hunger costs 5 Health an hour.
      expect(valueOf(fake, 'stat-health')).toBeCloseTo(100 - 5 / 6);
    }
  });

  it('ticks the measured eight hours when the same advance comes in After the AI', async () => {
    const { live, reroll } = await landedThenRerolled({ gateStats: scoped({}), world: { minutes: 10 } }, undefined, undefined, undefined, EIGHT_HOURS);
    for (const fake of [live, reroll]) {
      expect(fake.state().gameTime).toBeCloseTo(10 + 1 / 6);
      expect(regenHours(fake)).toEqual([8]);
      expect(valueOf(fake, 'stat-health')).toBe(60);
    }
  });

  it('re-rolls a turn stored without the pre-code hours over its stored hours', async () => {
    const { reroll } = await landedThenRerolled(STAT_RUN, ({ timeDeltaBeforeCode: _, ...turn }) => turn);
    expect(reroll.argsOf('applyStatChanges')?.[1]).toMatchObject({ deltaHours: 2, elapsedHours: 12 });
    expect(regenHours(reroll)).toEqual([2]);
    expect(reroll.effectTimes).toEqual([12]);
    // The copies the code applied keep their times: the turn's end never moved.
    expect(reroll.state().modifiers).toEqual(APPLIED);
    expect(reroll.steps()).toContain('armSnapshot');
  });

  it('keeps the turn\'s hours when the replayed script writes others', async () => {
    const { reroll } = await landedThenRerolled(STAT_RUN, (turn) => turn, { gateStats: scoped({}), world: { minutes: 600 } });
    expect(regenHours(reroll)).toEqual([1, 1]);
    expect(reroll.effectTimes).toEqual([11, 12]);
  });
});

describe('landTurn — the cast and the places a turn\'s scripts read', () => {
  // Bram follows the player from the Pier to the Hall; an After the AI script then sends Bram back and takes two hours.
  const bram: Entity = { id: 'bram', name: 'Bram', kind: 'unique', routines: oneRoutine([{ id: 'hall', place: HALL.id, weight: 1, schedule: [] }], 'anywhere') } as Entity;
  const courses = castCourses([bram], [], ungatedPick);
  const START: FollowerState = {
    positions: { bram: PIER.id }, uniques: { bram: { startId: 'hall', lastRun: 600, follow: { mode: 'following' } } }, generics: {}, hides: {},
  };
  const SENT_BACK: StatCodeLanding = {
    gateStats: scoped({}),
    world: { location: PIER.id, minutes: 120, entities: [{ kind: 'move', entity: 'bram', location: PIER.id }] },
  };

  const withCast = (options: FakePortOptions) =>
    fakeTurnLandingPort({ ...options, positionWorld: (now, at) => positionWorld(courses, now, at, [PIER, HALL], [], () => 0) });

  const landBoth = async (statRun: StatCodeLanding) => {
    const commit = landingCommit({
      statResponse: REROLLED, turn: { ...landingCommit().turn, locationId: HALL.id },
      inventoryOps: [{ op: 'gain', item: 'Rope', quantity: 1, owner: 'player', to: 'player' }],
    });
    const live = withCast({ statRun });
    await landTurn(landingInput(commit, {
      location: HALL, locations: [PIER, HALL], thresholdStats: PRE_TURN_STATS, entityMove: { start: START, from: PIER.id, applied: START },
    }), live.landing, live.scripts);
    const stored = live.storedTurn()!;
    const landed = currentBook(live.store);
    const reroll = withCast({ statRun, statResponse: REROLLED });
    await landTurn(statRerollInput(stored, {
      signal: new AbortController().signal, location: HALL, sentAt: 10, calendar: undefined, thresholdStats: PRE_TURN_STATS,
      startLocationId: stored.startLocationId ?? stored.locationId,
      saved: {
        base: { label: 'replayed' }, owners: [], gates: OPEN_GATES,
        book: withScriptBook(landed, stored.scriptBook), bookDifference: stored.scriptBook,
      },
    }), reroll.landing, reroll.scripts);
    return { live, reroll, stored, landed };
  };

  it('gives both modes the cast and the minute of the Inventory pass, when the script then moved the player, a character and the clock', async () => {
    const { live, reroll, stored, landed } = await landBoth(SENT_BACK);
    const [read] = live.argsOf('setScriptBook') as [ScriptBook];
    expect(read.book.positions).toEqual({ bram: HALL.id });
    expect(landed.positions).toEqual({ bram: PIER.id });
    expect(reroll.argsOf('setScriptBook')).toEqual([read]);
    // The pass, the batch and the item scripts all run before the book is let go.
    for (const fake of [live, reroll]) {
      const steps = fake.steps();
      expect(steps.indexOf('setScriptBook')).toBeLessThan(steps.indexOf('landInventoryPass'));
      expect(steps.lastIndexOf('setScriptBook')).toBeGreaterThan(steps.indexOf('runItemEvents'));
      expect(argsOfEvery(fake, 'setScriptBook').at(-1)).toEqual([null]);
    }
    expect(stored).toMatchObject({ locationId: PIER.id, scriptLocationId: HALL.id, scriptBook: { positions: { bram: HALL.id } } });
    // The script's move took the player back to where the turn began.
    expect(stored).not.toHaveProperty('startLocationId');
  });

  it('stores only where the turn began when its scripts moved nobody', async () => {
    const { live, reroll, stored } = await landBoth({ gateStats: scoped({}) });
    expect(reroll.argsOf('setScriptBook')).toEqual(live.argsOf('setScriptBook'));
    expect(stored.startLocationId).toBe(PIER.id);
    expect(stored).not.toHaveProperty('scriptLocationId');
    expect(stored).not.toHaveProperty('scriptBook');
  });

  it('stores no cast when a script moved the clock alone', async () => {
    const { live, reroll, stored } = await landBoth({ gateStats: scoped({}), world: { minutes: 120 } });
    expect(stored).not.toHaveProperty('scriptBook');
    expect((reroll.argsOf('setScriptBook')?.[0] as ScriptBook).now).toBe((live.argsOf('setScriptBook')?.[0] as ScriptBook).now);
  });

  it('keeps the difference a re-roll hands it on the stored turn', async () => {
    const fake = fakeTurnLandingPort({ statResponse: REROLLED });
    await landTurn(rerollLandingInput(landingInput(landingCommit()), { bookDifference: { positions: { bram: null } } }), fake.landing, fake.scripts);
    expect(fake.storedTurn()?.scriptBook).toEqual({ positions: { bram: null } });
  });
});

describe('landTurn — the starvation threshold', () => {
  /** The turn's writes fed Hunger past the threshold it began at. */
  const fed: FakeCodeState & { globalStats: PlayerStat[] } = { label: 'fed', globalStats: [hunger(60)] };
  const crossings: [string, { base: FakeCodeState; pass: FakePortOptions['inventory'] }][] = [
    // Both reach the landing before it starts: live already, and in a re-roll as the replay's base.
    ['a before-box or On Call write', { base: fed, pass: undefined }],
    ['an Inventory pass payment', { base: { label: 'replayed' }, pass: { kept: [], landed: { state: fed, events: [] } } }],
  ];

  it.each(crossings)('starves over the pre-turn stats in both modes when %s moves a stat across it', async (_name, { base, pass }) => {
    const options = fullOptions({ statResponse: REROLLED, inventory: pass });
    const live = fakeTurnLandingPort(options);
    await landTurn(fullInput(fullCommit()), live.landing, live.scripts);
    const reroll = fakeTurnLandingPort(options);
    await landTurn(rerollLandingInput(fullInput(fullCommit()), { base }), reroll.landing, reroll.scripts);
    // The re-roll lands its asks over the crossed stats, and still thresholds on the pre-turn ones.
    expect(reroll.argsOf('applyStatChanges')?.[2]).toBe(fed);
    for (const fake of [live, reroll]) expect(fake.argsOf('applyStatChanges')?.[4]).toBe(PRE_TURN_STATS);
    // The store's Hunger stands at 60: only the pre-turn 20 starves, once a tick.
    expect(starved(live)).toBe(2);
    expect(valueOf(live, 'stat-health')).toBe(90);
    expect(starved(reroll)).toBe(1);
    expect(valueOf(reroll, 'stat-health')).toBe(95);
  });

  it('starves nobody when the pre-turn Hunger stood above the threshold', async () => {
    const fake = fakeTurnLandingPort(fullOptions());
    await landTurn(landingInput(fullCommit(), { ...fullInput(fullCommit()), thresholdStats: { global: [hunger(21), health(100)], played: [] } }), fake.landing, fake.scripts);
    expect(starved(fake)).toBe(0);
    expect(valueOf(fake, 'stat-health')).toBe(100);
  });

  it('passes the pre-turn stats to stat code over zero asks', async () => {
    const fake = fakeTurnLandingPort();
    await landTurn(landingInput(landingCommit(), { thresholdStats: PRE_TURN_STATS }), fake.landing, fake.scripts);
    expect(fake.argsOf('runStatCode')?.[3]).toBe(PRE_TURN_STATS);
  });
});

describe('landTurn — the stat gates (Q36)', () => {
  /** Hunger held off, so no tick starves under them. */
  const TURNS: TurnStatGates = { player: new Set(['stat-hunger']), sent: { global: new Set(), owners: { 'ent-1': new Set(['stat-cracks']) } } };

  it('lands both modes under the gates the turn landed under, at the stat step and every regen tick', async () => {
    const live = fakeTurnLandingPort(fullOptions({ gates: TURNS }));
    await landLive(fullInput(fullCommit()), live);
    const stored = live.storedTurn()!;
    // The live gates moved with the turn.
    const reroll = fakeTurnLandingPort(fullOptions({ statResponse: REROLLED, gates: OPEN_GATES }));
    await landTurn(statRerollInput(stored, {
      signal: new AbortController().signal, location: PIER, sentAt: 10, calendar: undefined, thresholdStats: PRE_TURN_STATS,
      startLocationId: PIER.id,
      saved: { base: { label: 'replayed' }, owners: [], gates: TURNS, book: EMPTY_BOOK, bookDifference: undefined },
    }), reroll.landing, reroll.scripts);
    for (const fake of [live, reroll]) {
      expect(fake.argsOf('applyStatChanges')?.[5]).toBe(TURNS);
      expect(regenHours(fake)).toEqual([1, 1]);
      expect(starved(fake)).toBe(0);
    }
    // Under open gates the same turn starves.
    const open = fakeTurnLandingPort(fullOptions());
    await landTurn(fullInput(fullCommit()), open.landing, open.scripts);
    expect(starved(open)).toBe(2);
  });

  it('passes them to stat code over zero asks', async () => {
    const fake = fakeTurnLandingPort({ gates: TURNS });
    await landTurn(landingInput(landingCommit()), fake.landing, fake.scripts);
    expect(fake.argsOf('runStatCode')?.[4]).toBe(TURNS);
  });

  it('ticks the extra hours under the gates of the first tick when the rendered gates moved during stat code (Q40)', async () => {
    const fake = fakeTurnLandingPort(fullOptions({ gates: TURNS, gatesAfterStatCode: OPEN_GATES }));
    await landTurn(fullInput(fullCommit()), fake.landing, fake.scripts);
    expect(regenHours(fake)).toEqual([1, 1]);
    expect(starved(fake)).toBe(0);
  });
});

describe('landTurn — scripted choices reach the later scripts (Q16)', () => {
  const landBoth = async (options: FakePortOptions) => {
    const live = fakeTurnLandingPort(fullOptions(options));
    await landTurn(fullInput(fullCommit()), live.landing, live.scripts);
    return { live, reroll: await landReroll(options) };
  };

  it('hands the scripted list on before the settle and item-event steps, in both modes', async () => {
    const { live, reroll } = await landBoth({});
    for (const fake of [live, reroll]) {
      const steps = fake.calls.map((call) => call.name);
      const handed = steps.findIndex((step, i) => step === 'patchTurnRead' && i > steps.indexOf('statCode:wait'));
      expect(handed, 'patched after stat code').toBeGreaterThan(-1);
      expect(fake.calls[handed]?.args[0]).toMatchObject({ choices: ['Run for the hall'] });
      expect(handed).toBeLessThan(steps.indexOf('runSettleRuns'));
      expect(handed).toBeLessThan(steps.indexOf('runItemEvents'));
    }
  });

  it('hands no list on when the scripts left none, as with choices off', async () => {
    const { live, reroll } = await landBoth({ statRun: { gateStats: scoped({}) }, choicesEnabled: false });
    for (const fake of [live, reroll]) {
      const afterCode = fake.calls.slice(indexOf(fake, 'statCode:wait')).filter((call) => call.name === 'patchTurnRead');
      expect(afterCode).toEqual([]);
    }
  });
});

describe('the Each Turn step of a landing', () => {
  const POISON: Effect = {
    id: 'fx-0', name: 'Poison', description: '', duration: { kind: 'permanent' }, modifiers: [], scripts: [{ id: 'tick', timing: 'eachTurn', code: 'stats.Vigor.value -= 1;' }],
  };
  const COPY: ModifierLedger = { player: [{ copyId: 'copy-0', origin: { kind: 'effect', effectId: 'fx-0' }, startedAt: 8, values: {} }] };
  const HELD_POISON: FakePortOptions = { copies: COPY, effects: [POISON], stats: [vigor(50), strength(2)] };
  const inputOf = (mode: 'live' | 'statReroll', signal?: AbortSignal) => {
    const facts = landingInput(landingCommit(), signal && { signal });
    return mode === 'live' ? facts : rerollLandingInput(facts);
  };
  // The overloads take one mode each, so the union narrows first.
  const land = (input: ReturnType<typeof inputOf>, fake: FakePort) => (input.mode === 'live' ? landTurn(input, fake.landing, fake.scripts) : landTurn(input, fake.landing, fake.scripts));

  it.each(['live', 'statReroll'] as const)('ticks over the stat and trait state the earlier steps left: %s', async (mode) => {
    // Stat code takes 9 Vigor and switches Bold off; the tick takes 1 over the whole state it reads.
    const fake = fakeTurnLandingPort({
      ...HELD_POISON,
      whileStatCodeRuns: (store) => store.land((step) => {
        step.set('globalStats', (prev) => prev.map((s) => (s.id === 'stat-vigor' ? { ...s, value: s.value - 9 } : s)));
        step.set('disabledTraitIds', ['bold']);
      }),
    });
    fake.scripts.runEffectTicks = async () => {
      const read = fake.store.snapshot();
      fake.store.replace({ ...read, globalStats: read.globalStats.map((s) => (s.id === 'stat-vigor' ? { ...s, value: s.value - 1 } : s)) });
    };
    await land(inputOf(mode), fake);
    // 50, one hour of regen, the code's 9 and the tick's 1.
    expect(valueOf(fake, 'stat-vigor')).toBe(41);
    expect(fake.state().disabledTraitIds).toEqual(['bold']);
  });

  it.each(['landOutputRun', 'statCode:wait', 'runEffectTicks', 'runSettleRuns', 'runItemEvents', 'runSkillUses'] as const)(
    'ends a live landing when the player leaves during %s', async (step) => {
      const fake: FakePort = fakeTurnLandingPort({
        ...HELD_POISON, traits: [gatedBold], state: { globalTraits: [gatedBold] }, hasLeft: () => fake.calls.some((call) => call.name === step),
      });
      expect(await land(inputOf('live'), fake)).toBeNull();
      expect(fake.steps().at(-1)).toBe(step);
    },
  );
});
