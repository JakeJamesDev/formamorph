// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeManualEntityStat } from '@/lib/manualStatEdit';
import { harborWorld } from '@/test/harborWorld';
import { playedGame, playedGameSuite, type PlayedGame } from '@/test/playedGame';
import { hanging } from '@/test/turnActionsFixture';
import { waitSoon } from '@/test/waitSoon';
import type { Dictionary, Effect, Entity, PlayerStat, Script, Trait, World, WorldOption } from '@/types';

/** A Stop during a stat re-roll puts the whole turn back, and the stopped re-roll lands nothing more. The pages, the
 *  fading bars and a question left open are in `GameViewer.rerollStop.test.tsx`. */

/** Holds the script runs of some kinds open, as a slow script would, until the test lets them end. */
const gate = vi.hoisted(() => {
  const state: { on: readonly string[]; started: number; open: () => void; opened: Promise<void> } = { on: [], started: 0, open: () => {}, opened: Promise.resolve() };
  return Object.assign(state, {
    hold(...kinds: string[]) {
      state.on = kinds;
      state.started = 0;
      state.opened = new Promise<void>((resolve) => { state.open = resolve; });
    },
    async pass(kind: string) {
      if (!state.on.includes(kind)) return;
      state.started += 1;
      await state.opened;
    },
  });
});
vi.mock('@/lib/statCodeTurn', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/statCodeTurn')>();
  return {
    ...actual,
    runStatCodeTurn: async (...args: Parameters<typeof actual.runStatCodeTurn>) => {
      const result = await actual.runStatCodeTurn(...args);
      await gate.pass(String(args[0].timing));
      return result;
    },
    runSwitchScripts: async (...args: Parameters<typeof actual.runSwitchScripts>) => {
      const result = await actual.runSwitchScripts(...args);
      await gate.pass('switch');
      return result;
    },
    runItemScripts: async (...args: Parameters<typeof actual.runItemScripts>) => {
      const result = await actual.runItemScripts(...args);
      await gate.pass('item');
      return result;
    },
    runEffectTick: async (...args: Parameters<typeof actual.runEffectTick>) => {
      const result = await actual.runEffectTick(...args);
      await gate.pass('eachTurn');
      return result;
    },
  };
});
playedGameSuite();

const stat = (id: string, name: string, over: Partial<PlayerStat> = {}): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [], ...over });
const brave: Trait = { id: 'brave', name: 'Brave', modifiers: [] };
const bold: Trait = { id: 'bold', name: 'Bold', modifiers: [] };
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [bold], stats: [stat('nerve', 'Nerve', { regen: 2 })] };
const lore: Dictionary = { id: 'lore', name: 'Lore', entries: [{ id: 'sealed', name: 'Sealed', key: ['vault'], value: 'SEALED', enabled: false }] };
const lit: WorldOption = { id: 'o-lit', name: 'Lit', type: 'boolean', shownToPlayer: true, midGame: true, default: false };
const poison: Effect = {
  id: 'poison', name: 'Poison', description: '', duration: { kind: 'permanent' }, modifiers: [], scripts: [{ id: 'tick', timing: 'eachTurn', code: 'owner.stats.Nerve.value -= 1; player.tell("It burns.");' }],
};
const dread: Effect = {
  id: 'dread', name: 'Dread', description: '', duration: { kind: 'permanent' }, modifiers: [{ id: 'b', kind: 'trait', traitId: 'bold' }],
};
/** Writes one of everything a re-roll replays, with the second turn moving what the first left and the re-roll's numbers moving the option and the choices: both kinds of stat, a trait, a pin, lore, an option, an item, an Effect and a tell. */
const AFTER = [
  'options.Lit = stats.Vigor.value < 32;',
  'stats.Vigor.value += 3; persona.stats.Nerve.value -= 4; items.Gem.give(persona); effects.Poison.apply(persona);',
  'if (turn.number === 2) { traits.Brave.enabled = true; placeholders.Tone.pin("bright"); dictionaries.Lore.entries.Sealed.enabled = true; }',
  'player.tell("Turn " + turn.number + " ends."); turn.choices.push("Vigor " + stats.Vigor.value);',
].join('\n');
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });

// The world's older optional arrays have no place here, so the literal is cast.
const worldOf = (scripts: readonly Script[] = [], { ticks = false } = {}): World => ({
  ...harborWorld({ stats: [stat('vigor', 'Vigor', { regen: 1 })], entities: [ash] }),
  traits: [brave],
  dictionaries: [lore],
  options: [lit],
  placeholders: [{ id: 'tone', name: 'Tone', values: [{ id: 'v1', value: 'plain' }, { id: 'v2', value: 'bright' }] }],
  items: [{ id: 'gem', name: 'Gem', equipRequires: [], modifiers: [], scripts: [script('got', 'gained', 'stats.Vigor.value += 1;')] }],
  effects: [ticks ? poison : { ...poison, scripts: [] }, dread],
  scripts: [script('after', 'after', AFTER), ...scripts],
} as unknown as World);

let game: PlayedGame;
/** Every part of the turn a re-roll moves, as the game holds it now. */
const turnState = () => {
  const s = game.state();
  return structuredClone({
    globalStats: s.globalStats, entityStats: s.entityStats, globalTraits: s.globalTraits, disabledTraitIds: s.disabledTraitIds,
    appliedTraitValues: s.appliedTraitValues, cascadeOffTraitIds: s.cascadeOffTraitIds, ownedTraits: s.ownedTraits,
    codePins: s.codePins, loreToggles: s.loreToggles, mediaOverrides: s.mediaOverrides, worldOptionValues: s.worldOptionValues,
    itemInstances: s.itemInstances, itemEffects: s.itemEffects, modifiers: s.modifiers, bodies: s.bodies, runtimeItems: s.runtimeItems,
    scriptTells: s.scriptTells, choices: s.choices, gameTime: s.gameTime,
    entityStatBaseline: s.entityStatBaseline, bands: s.statDeltas.held, chips: s.statDeltas.recent,
    history: s.fullMessageHistory, pages: s.gameStates,
  });
};

const stats = (vigor: number) => JSON.stringify({ 'Global Stats': { Vigor: vigor } });
let statReply = '';
/** The stat request that the endpoint never answers until it is stopped. */
let holdStats = false;
let failStats = false;
let holdNarration = false;

/** Lets every step a stopped re-roll still has queued run out. */
const runOut = async () => {
  for (let n = 0; n < 50; n += 1) await new Promise((resolve) => { setImmediate(resolve); });
  await new Promise((resolve) => { setTimeout(resolve, 20); });
};

/** A game whose second turn just ended, with everything the After the AI script writes in place. */
async function start(scripts: readonly Script[] = [], options: { ticks?: boolean } = {}) {
  game = playedGame(worldOf(scripts, options), {
    replies: {
      stats: (_nth, signal) => {
        if (failStats) return new Response('upstream down', { status: 500 });
        return holdStats ? hanging([], signal) : statReply;
      },
      inventory: JSON.stringify({ operations: [{ op: 'gain', item: 'Gem', quantity: 1, owner: '', to: 'you' }] }),
      choices: '1. Wait\n2. Go',
      narration: (nth, signal) => (holdNarration ? hanging([], signal) : `The bell rings ${nth}.`),
    },
  });
  game.start({ persona: { ref: { source: 'world', entityId: 'ash' } } });
  await game.send('I wait.');
  await game.send('I wait again.');
  expect(game.state().gameStates).toHaveLength(2);
  return turnState();
}

/** Starts a re-roll that answers other numbers, and waits until one script run of each kind is held. */
async function rerollHeldAt(...kinds: string[]) {
  statReply = stats(-20);
  gate.hold(...kinds);
  game.actions.handleRegenerateStats();
  await waitSoon(() => expect(gate.started).toBe(kinds.length));
}

const letGo = async () => {
  gate.on = [];
  gate.open();
  await runOut();
};

beforeEach(() => {
  statReply = stats(-9);
  holdStats = false;
  failStats = false;
  holdNarration = false;
  gate.on = [];
});
afterEach(() => { gate.open(); });

const before = script('before', 'before', 'stats.Vigor.value += 2; persona.stats.Nerve.value += 1; player.tell("Dawn.");');

describe('a stopped stat re-roll, with a before-box script that writes', () => {
  const scripts = [before];

  it('restores the whole turn while the stat request runs', async () => {
    const turn = await start(scripts);
    holdStats = true;
    game.actions.handleRegenerateStats();
    await waitSoon(() => expect(game.calls('stats')).toBe(3));
    // The panels hold the turn until the re-roll lands (Q10).
    expect(turnState()).toEqual(turn);
    game.actions.abortGeneration();
    await game.settled();
    await runOut();
    expect(turnState()).toEqual(turn);
  });

  it('restores the whole turn while stat code runs, after the stat request answered', async () => {
    const turn = await start(scripts);
    await rerollHeldAt('after');
    expect(game.calls('stats')).toBe(3);
    game.actions.abortGeneration();
    await game.settled();
    expect(turnState()).toEqual(turn);
    await letGo();
    expect(turnState()).toEqual(turn);
  });

  it('puts back a live clock that moved after the turn, which the re-roll had set to the turn\'s end', async () => {
    await start(scripts);
    const end = game.state().gameTime;
    game.playStore.set('gameTime', end + 5);
    const turn = turnState();
    await rerollHeldAt('after');
    // The re-roll sets the clock to the turn's end in its draft; the panels keep the live clock (Q10).
    expect(game.state().gameTime).toBe(end + 5);
    game.actions.abortGeneration();
    await game.settled();
    expect(turnState()).toEqual(turn);
    await letGo();
    expect(turnState()).toEqual(turn);
  });

  it('restores the whole turn when the stat request fails', async () => {
    const turn = await start(scripts);
    failStats = true;
    game.actions.handleRegenerateStats();
    await waitSoon(() => expect(game.calls('stats')).toBeGreaterThan(2));
    await game.settled();
    await runOut();
    expect(turnState()).toEqual(turn);
  });
});

describe('a stopped stat re-roll', () => {
  it('brings the bar bands and chips back', async () => {
    const turn = await start();
    expect(turn.bands.global).toMatchObject({ vigor: expect.any(Number) });
    await rerollHeldAt('after');
    expect(turnState().bands).toEqual(turn.bands);
    game.actions.abortGeneration();
    await game.settled();
    expect(turnState().bands).toEqual(turn.bands);
    expect(turnState().chips).toEqual(turn.chips);
    await letGo();
  });

  it.each([['before', [before]], ['eachTurn', []], ['item', []]] as const)('lands nothing from a %s run the Stop found open', async (kind, scripts) => {
    const turn = await start(scripts, { ticks: true });
    await rerollHeldAt(kind);
    game.actions.abortGeneration();
    await game.settled();
    await letGo();
    expect(turnState()).toEqual(turn);
  });

  it('keeps the change an entity stat shows after the player edited the stat by hand', async () => {
    await start();
    const nerve = game.state().entityStats.ash[0].value;
    writeManualEntityStat(game.playStore, 'ash', 'nerve', nerve + 10, 2);
    const turn = turnState();
    await rerollHeldAt('after');
    game.actions.abortGeneration();
    await game.settled();
    await letGo();
    expect(turnState()).toEqual(turn);
  });

  it.each([
    ['nothing from a switch run the Stop found open', ['switch', 'eachTurn']],
    ['no memory line of a switch run that ended before the Stop', ['eachTurn']],
  ] as const)('lands %s', async (_label, held) => {
    // The re-roll's Effect grants Bold again, which fires the switch run beside the landing.
    const turn = await start([
      script('dread', 'after', 'if (turn.number === 2) effects.Dread.apply(persona);'),
      script('sw', 'switch', 'stats.Vigor.value += 9; memory.add("Switched.");'),
    ], { ticks: true });
    // Nothing waits for the switch run, so a tick holds the landing open beside it.
    await rerollHeldAt(...held);
    game.actions.abortGeneration();
    await game.settled();
    await letGo();
    expect(turnState()).toEqual(turn);
  });

  it('leaves the next turn its own clock for the Effects it applies', async () => {
    await start([before, script('late', 'before', 'if (turn.number === 3) effects.Dread.apply(persona);')]);
    const now = game.state().gameTime;
    await rerollHeldAt('before');
    game.actions.abortGeneration();
    await game.settled();
    gate.on = [];
    holdNarration = true;
    game.viewStore.set('playerInput', 'I leave.');
    game.actions.handleSendAction();
    await waitSoon(() => expect(game.state().fullMessageHistory.at(-1)?.role).toBe('user'));
    const dreadCopy = () => game.state().modifiers.ash.find((copy) => copy.origin.kind === 'effect' && copy.origin.effectId === 'dread');
    await waitSoon(() => expect(dreadCopy()?.startedAt).toBe(now));
    await letGo();
    game.actions.abortGeneration();
    await game.settled();
  });

  it('lands nothing and restores nothing over a save loaded while the re-roll ran', async () => {
    await start();
    const { id } = await game.save();
    await rerollHeldAt('after');
    await game.load(id);
    await runOut();
    const loaded = turnState();
    await letGo();
    expect(turnState()).toEqual(loaded);
    expect(game.state().isWaitingForAI).toBe(false);
  });

  it('lets a finished re-roll land once, with the stat changes on the stored turn', async () => {
    const turn = await start();
    statReply = stats(-20);
    game.actions.handleRegenerateStats();
    await waitSoon(() => expect(game.calls('stats')).toBe(3));
    await game.settled();
    await runOut();
    const vigor = (state: ReturnType<typeof turnState>) => state.globalStats.find((s) => s.id === 'vigor')!.value;
    expect(vigor(turnState())).toBe(vigor(turn) - 11);
    expect(game.turn().stat_changes).toEqual([{ vigor: -20 }]);
    expect(game.state().gameStates[1].globalStats).toEqual(game.state().globalStats);
  });
});
