// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseTurnContent } from '@/lib/turnDigest';
import { harborWorld } from '@/test/harborWorld';
import { playedGame, playedGameSuite, reopened, type PlayedGame, type PlayedGameOptions } from '@/test/playedGame';
import { waitSoon } from '@/test/waitSoon';
import type { Effect, Entity, PlayerStat, Script, Trait, World } from '@/types';

/** A turn's saved During AI Output writes in its re-rolls: the stat re-roll lands them again, the choices re-roll's scripts read them. */

const gate = vi.hoisted(() => ({ hold: false, started: 0, open: () => {} }));
vi.mock('@/lib/outputRun', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/outputRun')>();
  return {
    ...actual,
    replayOutputRun: async (...args: Parameters<typeof actual.replayOutputRun>) => {
      const result = await actual.replayOutputRun(...args);
      gate.started += 1;
      if (gate.hold) await new Promise<void>((resolve) => { gate.open = resolve; });
      return result;
    },
  };
});
playedGameSuite();
beforeEach(() => {
  Object.assign(gate, { hold: false, started: 0 });
  inventoryReply = '{"operations":[]}';
});

const stat = (id: string, name: string): PlayerStat => ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
// The switch script tells, so a doubled run would show a second message.
const brave: Trait = {
  id: 'brave', name: 'Brave', modifiers: [],
  scripts: [script('sw', 'switch', 'stats.Luck.value += 5; player.tell("Brave now.");')],
};
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [], stats: [stat('nerve', 'Nerve')] };
/** Each sentence costs a Vigor; the first one turns Brave on, pins Tone, gives a Gem and costs Nerve. */
const INK = script('ink', 'output', [
  'stats.Vigor.value -= 1;',
  'if (narration.index === 0) { traits.Brave.enabled = true; placeholders.Tone.pin("bright"); items.Gem.give(persona); persona.stats.Nerve.value -= 4; }',
].join('\n'));
const bleed: Effect = {
  id: 'bleed', name: 'Bleed', description: '', duration: { kind: 'time', hours: 6 }, modifiers: [{ id: 'n', kind: 'stat', statId: 'nerve', facet: 'value', amount: -5 }],
};
const worldOf = (...scripts: Script[]): World => ({
  ...harborWorld({ stats: [stat('vigor', 'Vigor'), stat('luck', 'Luck')], entities: [ash] }),
  traits: [brave],
  placeholders: [{ id: 'tone', name: 'Tone', values: [{ id: 'v1', value: 'plain' }, { id: 'v2', value: 'bright' }] }],
  items: [{ id: 'gem', name: 'Gem', equipRequires: [], modifiers: [] }],
  effects: [bleed],
  scripts,
} as unknown as World);

let inventoryReply = '{"operations":[]}';
const OPTIONS: PlayedGameOptions = {
  replies: {
    stats: '{"Global Stats": {"Vigor": 0}}', inventory: () => inventoryReply, choices: (nth) => `1. Wait ${nth}\n2. Go ${nth}`,
    narration: 'The bell rings. Gulls rise. Rain falls.',
  },
};
let game: PlayedGame;
const gameplay = () => game.state();
const valueOf = (id: string) => gameplay().globalStats.find((s) => s.id === id)?.value;
/** What the output writes moved, as the game holds it now. */
const landed = () => ({
  vigor: valueOf('vigor'), luck: valueOf('luck'), nerve: gameplay().entityStats.ash?.[0].value,
  traits: gameplay().globalTraits.map(({ id }) => id), pins: gameplay().codePins, gems: gameplay().itemInstances.reduce((sum, { quantity }) => sum + quantity, 0),
});
const tells = () => Object.values(gameplay().scriptTells).flat().length;
const playTurn = (...scripts: Script[]) => playTurnIn(worldOf(...scripts));
async function playTurnIn(world: World) {
  game = playedGame(world, OPTIONS);
  game.start({ persona: { ref: { source: 'world', entityId: 'ash' } } });
  await game.send('I wait.');
}
/** Rewrites the stored turn as a save written before the field holds it. */
const dropField = () => game.playStore.set('fullMessageHistory', (history) => history.map((message) => {
  if (message.role !== 'assistant') return message;
  const { outputWrites: _gone, ...old } = parseTurnContent(message.content)!;
  return { ...message, content: JSON.stringify(old) };
}));

const LANDED = { vigor: 47, luck: 55, nerve: 46, traits: ['brave'], pins: { tone: 'bright' }, gems: 1 };

describe('a stat re-roll of a turn with During AI Output writes', () => {
  it('lands them again, once, with no message doubled', async () => {
    await playTurn(INK);
    expect(landed()).toEqual(LANDED);
    const messages = tells();
    expect(messages).toBe(1);
    for (let again = 0; again < 2; again += 1) {
      await game.rerollStats();
      expect(landed()).toEqual(LANDED);
      expect(tells()).toBe(messages);
    }
    expect(gate.started).toBe(2);
  });

  it('starts the After the AI batch from them', async () => {
    await playTurn(INK, script('read', 'after', 'stats.Luck.value = stats.Vigor.value;'));
    expect(valueOf('luck')).toBe(47);
    await game.rerollStats();
    expect(valueOf('luck')).toBe(47);
  });

  it('asks for the stats as the turn did, without them', async () => {
    await playTurn(INK);
    expect(landed()).toEqual(LANDED);
    await game.rerollStats();
    const bodies = game.bodies('stats');
    const asked = (body: string) => {
      const { messages, response_format: format } = JSON.parse(body) as { messages: unknown; response_format?: unknown };
      return JSON.stringify({ messages, format }).replace(/\\n/g, '\n').split('\n').filter((line) => /Vigor|Nerve|Luck/.test(line));
    };
    expect(asked(bodies[0]).join()).toMatch(/Vigor.*50[\s\S]*Nerve.*50/);
    expect(asked(bodies[1])).toEqual(asked(bodies[0]));
  });

  it('puts the turn back when a Stop comes while they land', async () => {
    await playTurn(INK);
    expect(landed()).toEqual(LANDED);
    const stored = game.turn();
    gate.hold = true;
    game.actions.handleRegenerateStats();
    await waitSoon(() => expect(gate.started).toBe(1));
    game.actions.abortGeneration();
    expect(landed()).toEqual(LANDED);
    const lines = gameplay().logEntries.length;
    gate.open();
    await game.settled();
    await new Promise((resolve) => { setTimeout(resolve, 50); });
    expect(gameplay().logEntries).toHaveLength(lines);
    expect(landed()).toEqual(LANDED);
    expect(game.turn()).toEqual(stored);
    expect(game.calls('stats')).toBe(1);
  });

  it('settles an Effect over what the replayed Before the AI script wrote, as the turn did', async () => {
    await playTurn(
      script('b', 'before', 'persona.stats.Nerve.value -= 10;'), script('o', 'output', 'if (narration.index === 0) effects.Bleed.apply(persona);'),
      script('a', 'after', 'stats.Luck.value = persona.stats.Nerve.value;'),
    );
    const state = () => ({ nerve: landed().nerve, luck: valueOf('luck'), held: gameplay().modifiers.ash?.length });
    expect(state().nerve).toBe(35);
    const live = state();
    await game.rerollStats();
    expect(state()).toEqual(live);
  });

  it('keeps an Effect-only write after a Before the AI write through an Inventory pass, as the turn did', async () => {
    inventoryReply = JSON.stringify({ operations: [{ op: 'gain', item: 'Gem', quantity: 1, owner: '', to: 'player' }] });
    await playTurn(
      script('b', 'before', 'persona.stats.Nerve.value -= 10;'),
      script('o', 'output', 'if (narration.index === 0) effects.Bleed.apply(persona);'), script('a', 'after', 'stats.Luck.value = persona.stats.Nerve.value;'),
    );
    const state = () => ({ nerve: landed().nerve, luck: valueOf('luck'), gems: landed().gems, held: gameplay().modifiers.ash?.length });
    expect(state()).toMatchObject({ gems: 1, held: 1 });
    const live = state();
    await game.rerollStats();
    expect(state()).toEqual(live);
  });

  it('hands After the AI the state the turn handed it when an Effect was the output run\'s only write', async () => {
    await playTurn(
      script('o', 'output', 'if (narration.index === 0) effects.Bleed.apply(persona);'), script('a', 'after', 'stats.Luck.value = persona.stats.Nerve.value;'),
    );
    const state = () => ({ nerve: landed().nerve, luck: valueOf('luck') });
    expect(state().nerve).toBe(45);
    const live = state();
    await game.rerollStats();
    expect(state()).toEqual(live);
  });

  it('runs the switch scripts on the clock the turn ran them on', async () => {
    const late = { ...brave, scripts: [script('sw', 'switch', 'stats.Luck.value = clock.elapsedHours * 10;')] };
    await playTurnIn({ ...worldOf(script('b', 'before', 'clock.advance(30);'), INK, script('a', 'after', 'clock.advance(60);')), traits: [late] });
    expect(landed().traits).toEqual(['brave']);
    const live = valueOf('luck');
    expect(live).toBe(5);
    expect(gameplay().gameTime).toBeGreaterThan(0.5);
    await game.rerollStats();
    expect(valueOf('luck')).toBe(live);
  });

  it('lands the writes of a loaded save', async () => {
    await playTurn(INK);
    expect(landed()).toEqual(LANDED);
    // A loaded save re-rolls a turn whose page before it was saved.
    await game.send('I wait.');
    const second = { ...LANDED, vigor: 44, nerve: 42, gems: 2 };
    expect(landed()).toEqual(second);
    const save = await game.save();
    game.unmount();
    game = await reopened(save, worldOf(INK), OPTIONS);
    expect(game.turn().outputWrites).toHaveLength(3);
    await game.rerollStats();
    expect(landed()).toEqual(second);
    expect(gate.started).toBe(1);
  });
});

describe('a choices re-roll of a turn with During AI Output writes', () => {
  const PUSH = script('push', 'after', 'turn.choices.push(`Vigor ${stats.Vigor.value}, ${items.Gem.instances.length} Gem, ${traits.Brave.enabled}, Luck ${stats.Luck.value}`);');

  it('lets the After the AI scripts read them, and writes none to the game', async () => {
    await playTurn(INK, PUSH);
    const line = 'Vigor 47, 1 Gem, true, Luck 55';
    expect(gameplay().choices).toEqual(['Wait 1', 'Go 1', line]);
    const before = landed();
    await game.rerollChoices();
    expect(gameplay().choices).toEqual(['Wait 2', 'Go 2', line]);
    expect(landed()).toEqual(before);
    expect(tells()).toBe(1);
  });

  it('lets them read an Effect at the time it was applied', async () => {
    await playTurn(
      script('b', 'before', 'clock.advance(120);'), script('o', 'output', 'if (narration.index === 0) effects.Bleed.apply(persona);'),
      script('a', 'after', 'turn.choices.push(`Left ${persona.effects.map((held) => held.hoursLeft)}`);'),
    );
    expect(gameplay().choices).toEqual(['Wait 1', 'Go 1', 'Left 6']);
    await game.rerollChoices();
    expect(gameplay().choices).toEqual(['Wait 2', 'Go 2', 'Left 6']);
  });

  it('runs the switch scripts on the clock the turn ran them on', async () => {
    const late = { ...brave, scripts: [script('sw', 'switch', 'stats.Luck.value = clock.elapsedHours * 10;')] };
    await playTurnIn({
      ...worldOf(script('b', 'before', 'clock.advance(30);'), INK, script('a', 'after', 'turn.choices.push(`Luck ${stats.Luck.value}`); clock.advance(60);')),
      traits: [late],
    });
    expect(gameplay().choices).toEqual(['Wait 1', 'Go 1', 'Luck 5']);
    await game.rerollChoices();
    expect(gameplay().choices).toEqual(['Wait 2', 'Go 2', 'Luck 5']);
  });

  it('reads none for a turn saved before the field', async () => {
    await playTurn(INK, PUSH);
    expect(gameplay().choices).toHaveLength(3);
    dropField();
    await game.rerollChoices();
    expect(gameplay().choices).toEqual(['Wait 2', 'Go 2', 'Vigor 50, 0 Gem, false, Luck 50']);
  });
});
