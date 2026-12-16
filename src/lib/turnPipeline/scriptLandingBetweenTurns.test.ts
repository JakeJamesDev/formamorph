/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleScriptRun, type HeldItems } from './scriptLanding';
import {
  fireSwitchRuns, runEffectTickRuns, runItemEventRuns, runPanelCommit, type BetweenTurnsPort, type ItemCommit,
} from './scriptLandingBetweenTurns';
import { authoredData, bold, held, instance, items, livePlaythrough, strength } from '@/test/scriptLandingFixture';
import { actionTotals, ITEM_EVENT_DEPTH } from '@/lib/statCodeTurn';
import { discardRunningTurn, endRunningTurn, startRunningTurn } from './runningTurn';
import type { ItemScriptEvent } from '@/lib/inventory';
import type { TraitRuntimeState } from '@/lib/traitRuntime';
import type { Effect, Item, ItemInstance, ItemScriptTiming, ModifierCopy, Trait } from '@/types';

const gemInstance = instance('c-gem', 'gem');
const event = (timing: ItemScriptTiming, instanceId = gemInstance.id): ItemScriptEvent =>
  ({ timing, itemId: 'gem', instanceId, where: { kind: 'you' }, quantity: 1, by: 'story' });
/** The fixture's items with `scripts` on the gem. */
const scriptedItems = (scripts: [ItemScriptTiming, string][]): Item[] =>
  items.map((item) => (item.id === 'gem' ? { ...item, scripts: scripts.map(([timing, code], i) => ({ id: `${timing}${i}`, timing, code })) } : item));

/** The gem's Used script: it gives a gem and raises Strength. */
const gemUse = () => scriptedItems([['used', 'items.Gem.give(persona); stats.Strength.value += 1;']]);
/** An Effect whose Each Turn script raises Strength, and one copy the player holds. */
const poison: Effect = {
  id: 'poison', name: 'Poison', description: '', duration: { kind: 'permanent' }, modifiers: [],
  scripts: [{ id: 'tick', timing: 'eachTurn', code: 'stats.Strength.value += 1;' }],
};
const poisonCopy: ModifierCopy = { copyId: 'a', origin: { kind: 'effect', effectId: 'poison' }, startedAt: 0, values: {} };

const traitsOf = (strengthValue: number, traits: Trait[] = []): TraitRuntimeState => ({
  stats: [strength(strengthValue)], traits, disabledTraitIds: [], appliedValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {},
});

interface FakeOptions {
  items?: Item[];
  effects?: Effect[];
  traits?: Trait[];
  instances?: readonly ItemInstance[];
  /** The automatic unequips each Item Instance commit's settle finds, in commit order. Absent ⇒ none. */
  unequips?: (commit: number) => readonly ItemScriptEvent[];
  modifierCopies?: HeldItems['modifierCopies'];
}

/** A recording between-turns port over the fixture's live playthrough, with the real sandbox behind `assemble`. */
function fakeBetweenTurns(options: FakeOptions = {}) {
  const state = { traitState: traitsOf(6, options.traits), instances: options.instances ?? [gemInstance] };
  const steps: string[] = [];
  const log: string[] = [];
  const committedTraits: TraitRuntimeState[] = [];
  let commits = 0;
  const world = authoredData([], { items: options.items ?? items, traits: options.traits ?? [bold], effects: options.effects });
  const itemsNow = (): HeldItems => ({ ...held(state.instances), modifierCopies: options.modifierCopies ?? {} });
  const port: BetweenTurnsPort = {
    readTraitState: () => state.traitState,
    readCode: () => ({ codePins: {}, loreToggles: {}, mediaOverrides: {} }),
    clock: () => ({ elapsedHours: 0 }),
    turnRead: () => ({ action: 'wait', number: 1, narration: '', choices: [] }),
    assemble: (stats, base, timing, clock, traitWorld) => {
      const read = livePlaythrough(stats, state.instances);
      return assembleScriptRun(
        world, { ...read, source: 'liveBase', base, ...(traitWorld && { worldOverride: traitWorld }), liveItems: itemsNow() },
        { before: stats, afterAsks: stats, asks: [], clock, timing },
      );
    },
    commitTraitState: (next) => { steps.push('commitTraitState'); committedTraits.push(next); state.traitState = next; },
    log: (line) => { steps.push('log'); log.push(line); },
    callouts: () => steps.push('callouts'),
    codePins: () => steps.push('codePins'),
    loreToggles: () => steps.push('loreToggles'),
    mediaOverrides: () => steps.push('mediaOverrides'),
    optionValues: () => steps.push('optionValues'),
    barDeltas: () => steps.push('barDeltas'),
    turnRunning: () => false,
    reroll: () => null,
    landOnLatestTurn: () => steps.push('landOnLatestTurn'),
    mounted: () => true,
    playSignal: () => ({ aborted: false }),
    latest: () => port,
    readItems: itemsNow,
    items: options.items ?? items,
    effects: options.effects,
    holderOf: () => ({ kind: 'you' }),
    resolvePH: (text) => text,
    latestGatedWorld: () => livePlaythrough(state.traitState.stats, state.instances).gatedWorld(),
    itemRunGeneration: () => 0,
    runningTurn: () => null,
    awaitLandedWrites: async () => { steps.push('awaitLandedWrites'); },
    applyScriptOps: (instances) => ({ instances: [...instances], events: [], diagnostics: [], itemUses: [], skipped: 0 }),
    commitItemInstances: (instances, _previous, lines, _itemUses, live = state.traitState): ItemCommit => {
      commits += 1;
      steps.push('commitItemInstances');
      log.push(...lines);
      state.instances = instances;
      return { events: options.unequips?.(commits) ?? [], from: live, to: live, world: livePlaythrough(live.stats, instances).gatedWorld() };
    },
    commitGatedTraits: () => [],
    settleLive: () => null,
  };
  return { port, state, steps, log, committedTraits, commits: () => commits };
}

// The sandbox reports a failing script on the console; a test asserts the result instead.
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('item events between turns', () => {
  it('follows an item event through its nested runs to the depth cap: past it the write lands and no run fires', async () => {
    // Each run gives a gem, and each commit's settle unequips the gem again, which fires the next level.
    const fake = fakeBetweenTurns({
      items: scriptedItems([['unequipped', 'items.Gem.give(persona); stats.Strength.value += 1;']]),
      unequips: () => [event('unequipped')],
    });
    await runItemEventRuns(fake.port, [event('unequipped')], actionTotals(() => {}));
    // One run and one landed commit per level up to the cap.
    expect(fake.commits()).toBe(ITEM_EVENT_DEPTH);
    expect(fake.committedTraits.map((traits) => traits.stats[0].value)).toEqual(Array.from({ length: ITEM_EVENT_DEPTH }, (_, level) => 7 + level));
    // The last commit's unequip reaches the next level, where it fires nothing.
    expect(fake.log).toContain(`Item scripts nested past ${ITEM_EVENT_DEPTH} levels; When Unequipped of Gem did not run`);
    expect(fake.state.instances.filter((c) => c.item.kind === 'item' && c.item.itemId === 'gem')).toHaveLength(1 + ITEM_EVENT_DEPTH);
  });
});

describe('switch runs between turns', () => {
  it('lands only what the run changed onto state that moved while it ran', async () => {
    const scripted: Trait = { ...bold, scripts: [{ id: 'sw', timing: 'switch', code: 'stats.Strength.value = 9;' }] };
    const fake = fakeBetweenTurns({ traits: [scripted] });
    const from = traitsOf(6);
    const to = traitsOf(6, [scripted]);
    fake.state.traitState = to;
    const world = livePlaythrough(to.stats, fake.state.instances).gatedWorld();
    const running = fireSwitchRuns(fake.port, from, to, { ...world, traits: [scripted] }, actionTotals(() => {}));
    // Play moves on while the run executes: another write lands a second stat.
    const moved = { ...to, stats: [strength(6), { ...strength(2), id: 'health', name: 'Health' }] };
    fake.state.traitState = moved;
    await running;
    const landed = fake.committedTraits.at(-1);
    expect(landed?.stats.map((s) => [s.id, s.value])).toEqual([['strength', 9], ['health', 2]]);
    expect(fake.steps).toContain('landOnLatestTurn');
  });

  it('lands a switch run’s inventory write through one Item Instance commit', async () => {
    const scripted: Trait = { ...bold, scripts: [{ id: 'sw', timing: 'switch', code: 'items.Gem.give(persona);' }] };
    const fake = fakeBetweenTurns({ traits: [scripted] });
    const to = traitsOf(6, [scripted]);
    fake.state.traitState = to;
    const world = livePlaythrough(to.stats, fake.state.instances).gatedWorld();
    await fireSwitchRuns(fake.port, traitsOf(6), to, { ...world, traits: [scripted] }, actionTotals(() => {}));
    expect(fake.commits()).toBe(1);
    expect(fake.state.instances).toHaveLength(2);
  });
});

describe('a stop between turns', () => {
  it('lands nothing from an item run that ends after play stopped', async () => {
    const fake = fakeBetweenTurns({ items: scriptedItems([['used', 'items.Gem.give(persona); stats.Strength.value += 1;']]) });
    const play = { aborted: false };
    fake.port.playSignal = () => play;
    const running = runItemEventRuns(fake.port, [event('used')], actionTotals(() => {}));
    play.aborted = true;
    await running;
    expect(fake.commits()).toBe(0);
    expect(fake.committedTraits).toEqual([]);
  });
});

describe('a run started under a Running Turn', () => {

  it('lands nothing once the turn it started under is discarded, though a newer turn runs by then', async () => {
    const fake = fakeBetweenTurns({ items: gemUse() });
    const turn = startRunningTurn('live');
    fake.port.runningTurn = () => turn;
    const running = runItemEventRuns(fake.port, [event('used')], actionTotals(() => {}));
    discardRunningTurn(turn);
    fake.port.runningTurn = () => startRunningTurn('live');
    await running;
    expect(fake.commits()).toBe(0);
    expect(fake.committedTraits).toEqual([]);
  });

  it('lands its writes when the turn it started under landed meanwhile', async () => {
    const fake = fakeBetweenTurns({ items: gemUse() });
    const turn = startRunningTurn('live');
    fake.port.runningTurn = () => turn;
    const running = runItemEventRuns(fake.port, [event('used')], actionTotals(() => {}));
    endRunningTurn(turn, 'landed');
    await running;
    expect(fake.commits()).toBe(1);
    expect(fake.committedTraits.at(-1)?.stats[0].value).toBe(7);
  });

  it('ticks no Each Turn script once the turn it started under is discarded', async () => {
    const fake = fakeBetweenTurns({ effects: [poison], modifierCopies: { you: [poisonCopy] } });
    const turn = startRunningTurn('live');
    fake.port.runningTurn = () => turn;
    const running = runEffectTickRuns(fake.port, [{ holderId: 'you', copyId: 'a', effectId: 'poison' }], 1, 1, actionTotals(() => {}));
    discardRunningTurn(turn);
    await running;
    expect(fake.committedTraits).toEqual([]);
  });
});

describe('a run started with no Running Turn', () => {
  /** A later turn whose discard puts its start items back, as a Stop before narration does. */
  const laterTurn = () => {
    const turn = startRunningTurn('live');
    turn.undo.startItems = { ...held([gemInstance]), instances: [gemInstance] };
    return turn;
  };

  it('lands nothing from an item run once a later turn is discarded', async () => {
    const fake = fakeBetweenTurns({ items: gemUse() });
    const running = runItemEventRuns(fake.port, [event('used')], actionTotals(() => {}));
    discardRunningTurn(laterTurn());
    await running;
    expect(fake.commits()).toBe(0);
    expect(fake.committedTraits).toEqual([]);
  });

  it('ticks no Each Turn script once a later turn is discarded', async () => {
    const fake = fakeBetweenTurns({ effects: [poison], modifierCopies: { you: [poisonCopy] } });
    const running = runEffectTickRuns(fake.port, [{ holderId: 'you', copyId: 'a', effectId: 'poison' }], 1, 1, actionTotals(() => {}));
    discardRunningTurn(laterTurn());
    await running;
    expect(fake.committedTraits).toEqual([]);
  });
});

describe('an undone listed action', () => {
  it('lands nothing from an item run it started', async () => {
    const fake = fakeBetweenTurns({ items: gemUse() });
    let generation = 0;
    fake.port.itemRunGeneration = () => generation;
    const running = runItemEventRuns(fake.port, [event('used')], actionTotals(() => {}));
    generation += 1;
    await running;
    expect(fake.commits()).toBe(0);
    expect(fake.committedTraits).toEqual([]);
  });
});

describe('Effect ticks between turns', () => {
  it('waits for the landed writes between two ticks, not before the first', async () => {
    const copy = (copyId: string): ModifierCopy => ({ ...poisonCopy, copyId });
    const fake = fakeBetweenTurns({ effects: [poison], modifierCopies: { you: [copy('a'), copy('b')] } });
    const tick = (copyId: string) => ({ holderId: 'you', copyId, effectId: 'poison' });
    await runEffectTickRuns(fake.port, [tick('a'), tick('b')], 1, 1, actionTotals(() => {}));
    const lands = fake.steps.flatMap((step, i) => (step === 'commitTraitState' ? [i] : []));
    expect(lands).toHaveLength(2);
    const wait = fake.steps.indexOf('awaitLandedWrites');
    expect(fake.steps.filter((step) => step === 'awaitLandedWrites')).toHaveLength(1);
    expect(wait).toBeGreaterThan(lands[0]);
    expect(wait).toBeLessThan(lands[1]);
  });

  it('hands a tick the hours it covers as minutes', async () => {
    const rest: Effect = {
      id: 'rest', name: 'Rest', description: '', duration: { kind: 'permanent' }, modifiers: [],
      scripts: [{ id: 'tick', timing: 'eachTurn', code: 'stats.Strength.value += args.minutes === 180 ? 7 : 1;' }],
    };
    const copy: ModifierCopy = { copyId: 'a', origin: { kind: 'effect', effectId: 'rest' }, startedAt: 0, values: {} };
    const fake = fakeBetweenTurns({ effects: [rest], modifierCopies: { you: [copy] } });
    await runEffectTickRuns(fake.port, [{ holderId: 'you', copyId: 'a', effectId: 'rest' }], 3, 3, actionTotals(() => {}));
    expect(fake.committedTraits.at(-1)?.stats[0].value).toBe(13);
  });
});

describe('the inventory panel commit', () => {
  it('runs the panel’s own events', async () => {
    const fake = fakeBetweenTurns({ items: scriptedItems([['used', 'stats.Strength.value += 1;']]) });
    await runPanelCommit(fake.port, actionTotals(() => {}), [event('used')], [gemInstance], [gemInstance], [], []);
    expect(fake.commits()).toBe(1);
    expect(fake.committedTraits.at(-1)?.stats[0].value).toBe(7);
  });

  it('runs the automatic unequips its settle found, as nested events', async () => {
    const fake = fakeBetweenTurns({
      items: scriptedItems([['unequipped', 'stats.Strength.value += 1;']]),
      unequips: (commit) => (commit === 1 ? [event('unequipped')] : []),
    });
    await runPanelCommit(fake.port, actionTotals(() => {}), [], [gemInstance], [gemInstance], [], []);
    expect(fake.committedTraits.at(-1)?.stats[0].value).toBe(7);
  });
});
