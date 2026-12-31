/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assembleScriptRun, landScriptRun, type ScriptRunInput } from './scriptLanding';
import { fireSwitchRuns, landBetweenTurnsRun, runEffectTickRuns, runItemEventRuns, runPanelCommit, runSkillUseRuns } from './scriptLandingBetweenTurns';
import { fakeScriptLanding, type FakeLanding, type FakeLandingOptions } from '@/test/scriptLandingFake';
import { authoredData, bold, instance, items, livePlaythrough, stat, strength, worn } from '@/test/scriptLandingFixture';
import { waitSoon } from '@/test/waitSoon';
import { liveItemsOf } from '@/lib/playReads';
import { actionTotals, ITEM_EVENT_DEPTH, runStatCodeTurn } from '@/lib/statCodeTurn';
import { discardRunningTurn, endRunningTurn, recordTurnWrites, startRunningTurn } from './runningTurn';
import { createOutsideActions } from '@/lib/gameActions/outsideActions';
import type { ItemScriptEvent } from '@/lib/inventory';
import type { TraitRuntimeState } from '@/lib/traitRuntime';
import type { Effect, Item, ItemScriptTiming, ModifierCopy, Script, Skill, Trait, TurnSkillUse } from '@/types';

const health = (value: number) => stat({ id: 'health', name: 'Health', value });
const gemInstance = instance('c-gem', 'gem');
const event = (timing: ItemScriptTiming, itemId = 'gem', instanceId = gemInstance.id): ItemScriptEvent =>
  ({ timing, itemId, instanceId, where: { kind: 'you' }, quantity: 1, by: 'story' });
/** The fixture's items with `scripts` on `itemId`. */
const scriptedItems = (scripts: [ItemScriptTiming, string][], itemId = 'gem', base: Item[] = items): Item[] =>
  base.map((item) => (item.id === itemId ? { ...item, scripts: scripts.map(([timing, code], i) => ({ id: `${timing}${i}`, timing, code })) } : item));

/** The gem's Used script: it gives a gem and raises Strength. */
const gemUse = () => scriptedItems([['used', 'items.Gem.give(persona); stats.Strength.value += 1;']]);
/** An Effect whose Each Turn script raises Strength, and one copy the player holds. */
const poison: Effect = {
  id: 'poison', name: 'Poison', description: '', duration: { kind: 'permanent' }, modifiers: [],
  scripts: [{ id: 'tick', timing: 'eachTurn', code: 'stats.Strength.value += 1;' }],
};
const poisonCopy: ModifierCopy = { copyId: 'a', origin: { kind: 'effect', effectId: 'poison' }, startedAt: 0, values: {} };
/** Bold held only at Strength 5 or more. */
const needsFive = [{ all: [{ kind: 'stat' as const, id: 'strength', operator: '>=' as const, value: 5, unit: 'raw' as const }] }];

const traitsOf = (strengthValue: number, traits: Trait[] = []): TraitRuntimeState => ({
  stats: [strength(strengthValue)], traits, disabledTraitIds: [], appliedValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {},
});

/** A between-turns landing over its own store from Strength 6 with a gem, with the real sandbox behind `assemble`. */
function betweenTurns(options: FakeLandingOptions = {}): FakeLanding {
  const world = authoredData([], { items: options.items ?? items, traits: options.traits ?? [bold], effects: options.effects, skills: options.skills });
  let fake: FakeLanding | null = null;
  const made = fakeScriptLanding({
    stats: [strength(6)], instances: [gemInstance], ...options,
    context: {
      assemble: (stats, base, timing, clock, traitWorld) => {
        const state = fake!.state();
        const read = livePlaythrough(stats, state.itemInstances);
        return assembleScriptRun(
          world, { ...read, source: 'liveBase', base, ...(traitWorld && { worldOverride: traitWorld }), liveItems: liveItemsOf(state) },
          { before: stats, afterAsks: stats, asks: [], clock, timing },
        );
      },
      ...options.context,
    },
  });
  fake = made;
  return made;
}
const strengthOf = (fake: FakeLanding) => fake.state().globalStats.find((s) => s.id === 'strength')?.value;
const gemsOf = (fake: FakeLanding) => fake.state().itemInstances.filter((c) => c.item.kind === 'item' && c.item.itemId === 'gem');

// The sandbox reports a failing script on the console; a test asserts the result instead.
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('item events between turns', () => {
  /** The gem's Used script gives a gem and turns the player into a Serpent, which holds no sword; the sword's When
   *  Unequipped adds 10 Strength. */
  const unequipChain = () => scriptedItems(
    [['unequipped', 'stats.Strength.value += 10;']], 'sword',
    scriptedItems([['used', 'items.Gem.give(persona); persona.body = "Serpent";']]),
  );

  it('runs the unequip a run’s own Body write causes in its chain, and lands both in one land step', async () => {
    const fake = betweenTurns({ items: unequipChain(), instances: [gemInstance, worn] });
    await runItemEventRuns(fake.landing, [event('used')], actionTotals(() => {}));
    expect(fake.state().itemInstances.find((c) => c.id === worn.id)?.equipped).toBeUndefined();
    expect(gemsOf(fake)).toHaveLength(2);
    expect(strengthOf(fake)).toBe(16);
    expect(fake.lands()).toBe(1);
  });

  it('fires an unequip only the commit finds one level deeper, and waits for it', async () => {
    const items2 = scriptedItems([['unequipped', 'stats.Strength.value += 10;']], 'sword', scriptedItems([['used', 'items.Gem.give(persona);']]));
    // A turn runs, so the trait settle waits for its commit and only the Item Instance commit settles now.
    const fake = betweenTurns({ items: items2, instances: [gemInstance, worn], context: { turnRunning: () => true } });
    const running = runItemEventRuns(fake.landing, [event('used')], actionTotals(() => {}));
    // Strength drops under the sword's need while the run executes, so its chain kept the sword on.
    fake.store.set('globalStats', [strength(3)]);
    await running;
    expect(fake.state().itemInstances.find((c) => c.id === worn.id)?.equipped).toBeUndefined();
    expect(gemsOf(fake)).toHaveLength(2);
    expect(strengthOf(fake)).toBe(13);
    expect(fake.lands()).toBe(2);
  });

  it('lands the write at the depth cap and fires nothing past it', async () => {
    const fake = betweenTurns({ items: unequipChain(), instances: [gemInstance, worn] });
    await runItemEventRuns(fake.landing, [event('used')], actionTotals(() => {}), ITEM_EVENT_DEPTH);
    expect(gemsOf(fake)).toHaveLength(2);
    expect(fake.state().itemInstances.find((c) => c.id === worn.id)?.equipped).toBeUndefined();
    expect(strengthOf(fake)).toBe(6);
    expect(fake.log).toContain(`Item scripts nested past ${ITEM_EVENT_DEPTH} levels; When Unequipped of Strong Sword did not run`);
  });

  it('logs the line of an event past the cap that writes nothing', async () => {
    const fake = betweenTurns({ items: unequipChain() });
    await runItemEventRuns(fake.landing, [event('used')], actionTotals(() => {}), ITEM_EVENT_DEPTH + 1);
    expect(fake.log).toEqual([`Item scripts nested past ${ITEM_EVENT_DEPTH} levels; When Used of Gem did not run`]);
  });
});

describe('switch runs between turns', () => {
  it('lands only what the run changed onto state that moved while it ran', async () => {
    const scripted: Trait = { ...bold, scripts: [{ id: 'sw', timing: 'switch', code: 'stats.Strength.value = 9;' }] };
    const fake = betweenTurns({ traits: [scripted], state: { globalTraits: [scripted] } });
    const to = traitsOf(6, [scripted]);
    const world = livePlaythrough(to.stats, fake.state().itemInstances).gatedWorld();
    const running = fireSwitchRuns(fake.landing, traitsOf(6), to, { ...world, traits: [scripted] }, actionTotals(() => {}));
    // Play moves on while the run executes: another write lands a second stat.
    fake.store.set('globalStats', [strength(6), health(2)]);
    await running;
    expect(fake.state().globalStats.map((s) => [s.id, s.value])).toEqual([['strength', 9], ['health', 2]]);
    expect(fake.lands()).toBe(1);
  });

  it('lands a switch run’s inventory write in its one land step', async () => {
    const scripted: Trait = { ...bold, scripts: [{ id: 'sw', timing: 'switch', code: 'items.Gem.give(persona);' }] };
    const fake = betweenTurns({ traits: [scripted], state: { globalTraits: [scripted] } });
    const to = traitsOf(6, [scripted]);
    const world = livePlaythrough(to.stats, fake.state().itemInstances).gatedWorld();
    await fireSwitchRuns(fake.landing, traitsOf(6), to, { ...world, traits: [scripted] }, actionTotals(() => {}));
    expect(fake.lands()).toBe(1);
    expect(gemsOf(fake)).toHaveLength(2);
  });
});

describe('a switch run’s world writes', () => {
  // Bold pins a line naming the Strength its run reads.
  const pinning: Trait = { ...bold, scripts: [{ id: 'sw', timing: 'switch', code: 'memories.pin("at " + stats.Strength.value);' }] };
  /** Switches Bold on at Strength 6, then, with `twice`, off at Strength 7. */
  const fire = async (turnRunning: boolean, twice: boolean) => {
    const fake = betweenTurns({
      traits: [pinning],
      state: { globalTraits: [pinning], fullMessageHistory: [{ role: 'user', content: 'I wait.' }, { role: 'assistant', content: JSON.stringify({ turnId: 't1', narration: '', choices: [] }) }] },
      context: { turnRunning: () => turnRunning },
    });
    const landed = () => fake.state().memoryNotes.map(({ text }) => text);
    const world = { ...livePlaythrough([strength(6)], fake.state().itemInstances).gatedWorld(), traits: [pinning] };
    await fireSwitchRuns(fake.landing, traitsOf(6), traitsOf(6, [pinning]), world, actionTotals(() => {}));
    if (twice) await fireSwitchRuns(fake.landing, traitsOf(7, [pinning]), traitsOf(7), world, actionTotals(() => {}));
    return { fake, landed };
  };

  it('holds them for the running turn, merging a second run’s into the first’s', async () => {
    const { fake, landed } = await fire(true, true);
    expect(fake.state().heldWrites?.pins).toEqual(['at 6', 'at 7']);
    expect(landed()).toEqual([]);
  });

  it('lands them on the latest turn when no turn runs, holding nothing', async () => {
    const { fake, landed } = await fire(false, false);
    expect(landed()).toEqual(['at 6']);
    expect(fake.state().heldWrites).toBeUndefined();
  });
});

describe('two runs between turns', () => {
  const script = (code: string): Script => ({ id: code, timing: 'after', code });
  const input: ScriptRunInput = {
    before: [strength(6), health(10)], afterAsks: [strength(6), health(10)], asks: [], clock: { deltaHours: 0, elapsedHours: 0 }, timing: 'after',
  };
  /** Each run read the same state; one raises Strength, the other sets Health. */
  const ranBoth = async () => Promise.all(['stats.Strength.value += 1;', 'stats.Health.value = 1;'].map(async (code) => {
    const world = authoredData([script(code)], { stats: [strength(0), health(0)] });
    const run = assembleScriptRun(world, { ...livePlaythrough([strength(6), health(10)], []), source: 'liveBase' }, input);
    return { run, result: (await runStatCodeTurn(run.turn))! };
  }));

  it.each([['first', [0, 1]], ['second', [1, 0]]])('land both writes when the %s finishes first', async (_, order) => {
    const runs = await ranBoth();
    const fake = betweenTurns({ stats: [strength(6), health(10)], instances: [] });
    for (const i of order) {
      const { run, result } = runs[i];
      fake.landing.target.land((step) => { landBetweenTurnsRun(fake.landing, step, run, result, actionTotals(() => {})); });
    }
    expect(fake.state().globalStats.map((s) => [s.id, s.value])).toEqual([['strength', 7], ['health', 1]]);
    expect(fake.lands()).toBe(2);
  });
});

describe('a detached run', () => {
  it('lands onto the latest state when it finishes after the run that started it landed', async () => {
    // The parent's write drops Strength under Bold's need; the settle switches Bold off, which starts Bold's switch run.
    const gated: Trait = { ...bold, requires: needsFive, scripts: [{ id: 'sw', timing: 'switch', code: 'stats.Health.value = 1;' }] };
    const fake = betweenTurns({ traits: [gated], stats: [strength(6), health(10)], instances: [worn], state: { globalTraits: [gated] } });
    const parentWorld = { ...authoredData([{ id: 'p', timing: 'after', code: 'stats.Strength.value = 2; items.Gem.give(persona);' }], { stats: [strength(0), health(0)] }), traits: [gated] };
    const parent = assembleScriptRun(parentWorld, livePlaythrough([strength(6), health(10)], [worn]), {
      before: [strength(6), health(10)], afterAsks: [strength(6), health(10)], asks: [], clock: { deltaHours: 0, elapsedHours: 0 }, timing: 'after',
    });
    landScriptRun(fake.landing, parent, (await runStatCodeTurn(parent.turn))!, { mode: 'live' });
    expect(fake.state().disabledTraitIds).toEqual(['bold']);
    expect(fake.lands()).toBe(1);
    // Play moves on after the parent landed, while the switch run executes.
    fake.store.set('globalStats', (prev) => prev.map((s) => (s.id === 'strength' ? strength(4) : s)));
    await waitSoon(() => expect(fake.lands()).toBe(2));
    expect(fake.state().globalStats.map((s) => [s.id, s.value])).toEqual([['strength', 4], ['health', 1]]);
    expect(gemsOf(fake)).toHaveLength(1);
  });
});

describe('a stop between turns', () => {
  it('lands nothing from an item run that ends after play stopped', async () => {
    const play = { aborted: false };
    const fake = betweenTurns({ items: gemUse(), play });
    const before = fake.state();
    const running = runItemEventRuns(fake.landing, [event('used')], actionTotals(() => {}));
    play.aborted = true;
    await running;
    expect(fake.lands()).toBe(0);
    expect(fake.state()).toBe(before);
  });
});

describe('panel actions while an item run lands (Q6)', () => {
  it('wait for the run to land, then apply over what it wrote', async () => {
    const outside = createOutsideActions();
    const fake = betweenTurns({ items: gemUse(), context: { holdActions: () => outside.hold() } });
    const running = runItemEventRuns(fake.landing, [event('used')], actionTotals(() => {}));
    expect(outside.held()).toBe(true);
    const seen: (number | undefined)[] = [];
    outside.run(() => { seen.push(strengthOf(fake)); });
    expect(seen).toEqual([]);
    await running;
    expect(outside.held()).toBe(false);
    expect(fake.lands()).toBe(1);
    expect(seen).toEqual([7]);
  });
});

describe('a run started under a Running Turn', () => {
  it('lands nothing once the turn it started under is discarded, though a newer turn runs by then', async () => {
    let turn = startRunningTurn('live');
    const fake = betweenTurns({ items: gemUse(), context: { runningTurn: () => turn } });
    const running = runItemEventRuns(fake.landing, [event('used')], actionTotals(() => {}));
    discardRunningTurn(turn);
    turn = startRunningTurn('live');
    await running;
    expect(fake.lands()).toBe(0);
  });

  it('lands its writes when the turn it started under landed meanwhile', async () => {
    const turn = startRunningTurn('live');
    const fake = betweenTurns({ items: gemUse(), context: { runningTurn: () => turn } });
    const running = runItemEventRuns(fake.landing, [event('used')], actionTotals(() => {}));
    endRunningTurn(turn, 'landed');
    await running;
    expect(fake.lands()).toBe(1);
    expect(strengthOf(fake)).toBe(7);
  });

  it('ticks no Each Turn script once the turn it started under is discarded', async () => {
    const turn = startRunningTurn('live');
    const fake = betweenTurns({ effects: [poison], state: { modifiers: { you: [poisonCopy] } }, context: { runningTurn: () => turn } });
    const running = runEffectTickRuns(fake.landing, [{ holderId: 'you', copyId: 'a', effectId: 'poison' }], 1, 1, actionTotals(() => {}));
    discardRunningTurn(turn);
    await running;
    expect(fake.lands()).toBe(0);
  });
});

describe('a run started with no Running Turn', () => {
  /** A later turn whose Before the AI run wrote the Item Instances, so its discard puts them back, as a Stop before narration does. */
  const laterTurn = () => {
    const turn = startRunningTurn('live');
    recordTurnWrites(turn, { itemInstances: [gemInstance] });
    return turn;
  };

  it('lands nothing from an item run once a later turn is discarded', async () => {
    const fake = betweenTurns({ items: gemUse() });
    const running = runItemEventRuns(fake.landing, [event('used')], actionTotals(() => {}));
    discardRunningTurn(laterTurn());
    await running;
    expect(fake.lands()).toBe(0);
  });

  it('ticks no Each Turn script once a later turn is discarded', async () => {
    const fake = betweenTurns({ effects: [poison], state: { modifiers: { you: [poisonCopy] } } });
    const running = runEffectTickRuns(fake.landing, [{ holderId: 'you', copyId: 'a', effectId: 'poison' }], 1, 1, actionTotals(() => {}));
    discardRunningTurn(laterTurn());
    await running;
    expect(fake.lands()).toBe(0);
  });
});

describe('an undone listed action', () => {
  it('lands nothing from an item run it started', async () => {
    let generation = 0;
    const fake = betweenTurns({ items: gemUse(), context: { itemRunGeneration: () => generation } });
    const running = runItemEventRuns(fake.landing, [event('used')], actionTotals(() => {}));
    generation += 1;
    await running;
    expect(fake.lands()).toBe(0);
  });
});

describe('Effect ticks between turns', () => {
  it('runs the second tick over the first tick’s writes, with no render between them', async () => {
    const copy = (copyId: string): ModifierCopy => ({ ...poisonCopy, copyId });
    const fake = betweenTurns({ effects: [poison], state: { modifiers: { you: [copy('a'), copy('b')] } } });
    const tick = (copyId: string) => ({ holderId: 'you', copyId, effectId: 'poison' });
    await runEffectTickRuns(fake.landing, [tick('a'), tick('b')], 1, 1, actionTotals(() => {}));
    expect(fake.lands()).toBe(2);
    expect(strengthOf(fake)).toBe(8);
  });

  it('hands a tick the hours it covers as minutes', async () => {
    const rest: Effect = {
      id: 'rest', name: 'Rest', description: '', duration: { kind: 'permanent' }, modifiers: [],
      scripts: [{ id: 'tick', timing: 'eachTurn', code: 'stats.Strength.value += args.minutes === 180 ? 7 : 1;' }],
    };
    const copy: ModifierCopy = { copyId: 'a', origin: { kind: 'effect', effectId: 'rest' }, startedAt: 0, values: {} };
    const fake = betweenTurns({ effects: [rest], state: { modifiers: { you: [copy] } } });
    await runEffectTickRuns(fake.landing, [{ holderId: 'you', copyId: 'a', effectId: 'rest' }], 3, 3, actionTotals(() => {}));
    expect(strengthOf(fake)).toBe(13);
  });
});

describe('Skill Uses between turns', () => {
  const skillOf = (id: string, code: string): Skill =>
    ({ id, name: id, description: '', target: 'one', rows: [], scripts: [{ id: `${id}-used`, timing: 'used', code }] });
  const use = (skillId: string, over: Partial<TurnSkillUse> = {}): TurnSkillUse => ({ user: { kind: 'you' }, skillId, targets: [{ kind: 'you' }], hit: true, ...over });
  const land = (fake: FakeLanding, uses: TurnSkillUse[]) => runSkillUseRuns(fake.landing, uses, 'story', actionTotals(() => {}));

  it('runs each use in landing order over the writes the one before landed', async () => {
    const fake = betweenTurns({ skills: [skillOf('mend', 'stats.Strength.value += 1;'), skillOf('double', 'stats.Strength.value *= 2;')] });
    await land(fake, [use('mend'), use('double')]);
    expect(strengthOf(fake)).toBe(14);
    expect(fake.lands()).toBe(2);
  });

  it.each([[true, 16], [false, 5]])('runs the script with hit %s, which the script reads', async (hit, left) => {
    const fake = betweenTurns({ skills: [skillOf('mend', 'stats.Strength.value += args.hit ? 10 : -1;')] });
    await land(fake, [use('mend', { hit })]);
    expect(strengthOf(fake)).toBe(left);
  });

  it('gives the script its Skill, its user, its targets and the story as the cause', async () => {
    const code = "if (self.name === 'mend' && owner === entities.Rook && args.targets[0] === persona && args.by === 'story') stats.Strength.value = 1;";
    const fake = betweenTurns({ skills: [skillOf('mend', code)] });
    await land(fake, [use('mend', { user: { kind: 'entity', id: 'rook' } })]);
    expect(strengthOf(fake)).toBe(1);
  });

  it('runs the item scripts its own writes cause', async () => {
    const fake = betweenTurns({
      items: scriptedItems([['gained', 'stats.Strength.value += 1;']]), skills: [skillOf('find', 'items.Gem.give(persona);')],
    });
    await land(fake, [use('find')]);
    expect(gemsOf(fake)).toHaveLength(2);
    expect(strengthOf(fake)).toBe(7);
  });

  it('keeps the other uses when one fails, and runs nothing for a Skill the world lost', async () => {
    const fake = betweenTurns({ skills: [skillOf('mend', 'stats.Strength.value += 1;'), skillOf('bad', 'null.x;')] });
    await land(fake, [use('mend'), use('gone'), use('bad'), use('mend')]);
    expect(strengthOf(fake)).toBe(8);
  });

  it('lands nothing once the turn it started under is discarded', async () => {
    const turn = startRunningTurn('live');
    const fake = betweenTurns({ skills: [skillOf('mend', 'stats.Strength.value += 1;')], context: { runningTurn: () => turn } });
    const running = land(fake, [use('mend')]);
    discardRunningTurn(turn);
    await running;
    expect(fake.lands()).toBe(0);
  });
});

describe('the inventory panel commit', () => {
  it('runs the panel’s own events', async () => {
    const fake = betweenTurns({ items: scriptedItems([['used', 'stats.Strength.value += 1;']]) });
    await runPanelCommit(fake.landing, actionTotals(() => {}), [event('used')], [gemInstance], [gemInstance], [], []);
    expect(fake.lands()).toBe(2);
    expect(strengthOf(fake)).toBe(7);
  });

  it('runs the automatic unequips its settle found, as nested events', async () => {
    // At Strength 3 the worn sword's need of 5 fails, so the commit's settle takes it off.
    const fake = betweenTurns({ stats: [strength(3)], instances: [worn], items: scriptedItems([['unequipped', 'stats.Strength.value += 1;']], 'sword') });
    await runPanelCommit(fake.landing, actionTotals(() => {}), [], [worn], [worn], [], []);
    expect(fake.state().itemInstances[0].equipped).toBeUndefined();
    expect(strengthOf(fake)).toBe(4);
  });

  it('runs those unequips once its land step, queued behind an open draft, landed', async () => {
    const fake = betweenTurns({ stats: [strength(3)], instances: [worn], items: scriptedItems([['unequipped', 'stats.Strength.value += 1;']], 'sword') });
    const draft = fake.store.draft();
    const running = runPanelCommit(fake.landing, actionTotals(() => {}), [], [worn], [worn], [], []);
    expect(fake.state().itemInstances[0].equipped).toBeDefined();
    draft.commit();
    await running;
    expect(fake.state().itemInstances[0].equipped).toBeUndefined();
    expect(strengthOf(fake)).toBe(4);
  });
});
