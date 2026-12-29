// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildSaveRecord, buildStateSnapshot, decodeSave, perSaveOf } from '@/lib/saveCodec';
import { setTurnChromeEnterMsForTests, TURN_CHROME_ENTER_MS } from '@/lib/turnChrome';
import { parseTurnContent } from '@/lib/turnDigest';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { harbor, setupTurnActions as setup, type Sent } from '@/test/turnActionsFixture';
import type { AmountScale, Effect, Entity, PlayerStat, Script, Skill } from '@/types';

/** A Skill the story uses, through a whole turn: from the request to the store, and again on a stat re-roll. */

beforeAll(() => setTurnChromeEnterMsForTests(0));
afterAll(() => setTurnChromeEnterMsForTests(TURN_CHROME_ENTER_MS));
afterEach(() => { vi.unstubAllGlobals(); });

const statOf = (id: string, name: string, value: number): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 10, value, regen: 0, descriptors: [] });
/** Restores 3 Health for 4 Mana, and rests five hours. */
const mend: Skill = {
  id: 'mend', name: 'Mend', description: 'Closes a wound.', target: 'one', cost: { statId: 'mana', amount: 4 }, cooldown: 5,
  rows: [{ id: 'r', kind: 'stat', statId: 'health', facet: 'value', amount: 3 }],
};
// Partial fixtures: a send reads only these fields.
const person = (id: string, name: string, stats: PlayerStat[], over: Partial<Entity> = {}) =>
  ({ id, name, locations: ['harbor'], stats, ...over }) as unknown as Entity;
const USED = '{"uses":[{"skill":"Ines/Mend","targets":["Bram"]}]}';

const game = (reply = USED, scripts: Script[] = [], skill = mend, more: PlayerStat[] = []) => {
  const ines = [statOf('mana', 'Mana', 6), ...more];
  const bram = [statOf('health', 'Health', 4)];
  const t = setup({
    skills: [skill], scripts, entities: [person('ines', 'Ines', ines, { skills: ['mend'] }), person('bram', 'Bram', bram)],
    reply: {
      skillUses: () => sseResponse(sseReply(reply)),
      narration: () => sseResponse(sseReply('Ines lays her hands on Bram, and the wound closes.')),
    },
  });
  t.playStore.set('entityStats', { ines, bram });
  t.playStore.set('gameTime', 10);
  // Page one's snapshot, which a re-roll of the next turn starts from.
  t.playStore.set('gameStates', [buildStateSnapshot(t.playStore.snapshot(), { timestamp: 'played', gameplayText: '', currentPage: 1 })]);
  const valueOf = (id: string, statId: string) => t.playStore.get('entityStats')[id]?.find((s) => s.id === statId)?.value;
  const turn = () => parseTurnContent(t.playStore.get('fullMessageHistory').at(-1)?.content ?? '');
  return { ...t, turn, valueOf, readings: () => [valueOf('ines', 'mana'), valueOf('bram', 'health')] };
};
type Game = ReturnType<typeof game>;
const systemsOf = (sent: Sent[], kind: string) => sent.filter((request) => request.kind === kind)
  .map(({ body }) => (JSON.parse(body) as { messages: { content: string }[] }).messages[0].content);
const settled = (t: Pick<Game, 'playStore' | 'run'>) => vi.waitFor(() => {
  expect(t.playStore.get('isWaitingForAI')).toBe(false);
  expect(t.run.abortController.current).toBeNull();
});

/** A stat pass reply Skill probe 04 saved (run 2026-12-23T01-08-46-241Z), with the target's wound taken again. */
const saved = (bram: [number, number], odette: [number, number]) => JSON.stringify(Object.fromEntries(
  ([['Player Character', [0, 0]], ['Bram', bram], ['Odette', odette]] as const).map(([who, [health, focus]]) =>
    [who, { Health: health, 'Health max': 0, Focus: focus, 'Focus max': 0, Guard: 0, 'Guard max': 0 }]),
));
const ember: Skill = {
  id: 'ember', name: 'Ember Dart', description: 'A dart of fire.', target: 'one', cost: { statId: 'focus', amount: 10 },
  rows: [{ id: 'r', kind: 'stat', statId: 'health', facet: 'value', amount: -20 }],
};
const wide = (id: string, name: string, value: number): PlayerStat => ({ ...statOf(id, name, value), max: 100 });
const own = () => [wide('health', 'Health', 45), wide('focus', 'Focus', 55)];

/** `caster` throws an Ember Dart at `target`, and the stat pass answers `reply`. Wren is the player's persona when
 *  `played`, so those stats are the player's own. */
const attack = (target: string, reply: string, { caster = 'Wren', played = false, skill = ember, effects = [] as Effect[] } = {}) => {
  const cast = ['Wren', 'Bram', 'Odette'].map((name) =>
    person(name.toLowerCase(), name, own(), { ...(name === caster && { skills: ['ember'] }), ...(name === 'Wren' && { persona: played }) }));
  const t = setup({
    skills: [skill], effects, entities: cast,
    reply: {
      skillUses: () => sseResponse(sseReply(`{"uses":[{"skill":"${caster}/Ember Dart","targets":["${target}"]}]}`)),
      narration: () => sseResponse(sseReply(`A dart of fire leaves ${caster} and catches ${target}, as Bram and Odette watch.`)),
      stats: () => sseResponse(sseReply(reply)),
    },
  });
  if (played) t.playStore.set('personaRef', { source: 'world', entityId: 'wren' });
  t.playStore.set('entityStats', Object.fromEntries(cast.map(({ id }) => [id, own()])));
  t.playStore.set('gameStates', [buildStateSnapshot(t.playStore.snapshot(), { timestamp: 'played', gameplayText: '', currentPage: 1 })]);
  const read = (id: string) => t.playStore.get('entityStats')[id]?.map((s) => s.value);
  const turn = () => parseTurnContent(t.playStore.get('fullMessageHistory').at(-1)?.content ?? '');
  return { ...t, turn, read };
};

describe('a stat pass that repeats a Skill\'s change', () => {
  it.each<[string, string, string]>([
    ['bram', 'Bram', saved([-12, -5], [0, 0])],
    ['odette', 'Odette', saved([0, 0], [-12, -5])],
  ])('lands each of the Skill\'s changes once on %s, live and on a re-roll', async (id, name, reply) => {
    const t = attack(name, reply);
    // Health and Focus: the dart's wound alone, and the Focus loss no use made.
    const once = () => {
      expect([t.read('wren'), t.read(id)]).toEqual([[45, 45], [25, 50]]);
      expect(t.turn()?.statAsks).toEqual([{ ownerId: id, id: 'focus', value: -5, max: 0 }]);
    };
    await t.actions.send('I wait.');
    once();
    t.actions.handleRegenerateStats();
    await settled(t);
    once();
  });

  it('drops the repeat on the player, whose other change lands', async () => {
    const t = attack('Wren', '{"Player Character": {"Health": -12, "Focus": -5}}', { caster: 'Bram', played: true });
    await t.actions.send('I wait.');
    expect(t.read('wren')).toEqual([25, 50]);
    expect(t.turn()?.statAsks).toEqual([{ ownerId: 'wren', id: 'focus', value: -5, max: 0 }]);
  });
});

describe('a stat pass that adds to a blocked hit', () => {
  const burnt: Effect = {
    id: 'burnt', name: 'Burnt', description: '', duration: { kind: 'instant' }, modifiers: [{ id: 'm', kind: 'stat', statId: 'health', facet: 'value', amount: -20 }],
  };
  // The target's Health of 45 stands in for armor: at 0.5 a point it stops all of the 20.
  const scale: AmountScale = { direction: 'lower', terms: [{ id: 't', of: 'target', statId: 'health', part: 'value', multiplier: -0.5 }] };
  const row: Skill['rows'][number] = { id: 'r', kind: 'stat', statId: 'health', facet: 'value', amount: 20, scale };
  const blocked: Skill = { ...ember, rows: [row] };
  const weak: Skill = { ...ember, rows: [{ id: 'r', kind: 'effect', effectId: 'burnt', power: 1, scale: { terms: scale.terms } }] };

  it.each([['a stat change', blocked], ['an Effect', weak]])('lands no wound on the target of %s that came out at 0, live and on a re-roll', async (_what, skill) => {
    const t = attack('Bram', saved([-15, -5], [-12, 0]), { skill, effects: [burnt] });
    // Bram's Focus and Odette's Health are no result of the dart, so both changes land.
    const once = () => expect([t.read('bram'), t.read('odette')]).toEqual([[45, 50], [33, 55]]);
    await t.actions.send('I wait.');
    once();
    t.actions.handleRegenerateStats();
    await settled(t);
    once();
  });

  it('lands no wound on the player, live and on a re-roll', async () => {
    const t = attack('Wren', '{"Player Character": {"Health": -15, "Focus": 0}}', { caster: 'Bram', played: true, skill: blocked });
    await t.actions.send('I wait.');
    expect(t.read('wren')).toEqual([45, 55]);
    t.actions.handleRegenerateStats();
    await settled(t);
    expect(t.read('wren')).toEqual([45, 55]);
  });
});

describe('a Skill the story uses', () => {
  it('lands its cost, its change and its cooldown, and the turn keeps it', async () => {
    const t = game();
    await t.actions.send('I wait.');
    expect(t.readings()).toEqual([2, 7]);
    const { gameTime } = t.playStore.snapshot();
    expect(t.playStore.get('skillCooldowns')).toEqual({ ines: { mend: gameTime + 5 } });
    expect(t.turn()?.skillUses).toEqual([{ user: { kind: 'entity', id: 'ines' }, skillId: 'mend', targets: [{ kind: 'entity', id: 'bram' }], hit: true }]);
    expect(JSON.stringify(t.playStore.get('logEntries'))).toContain('Ines used Mend on Bram');
  });

  it('gives a script at the turn\'s end the readings the use left', async () => {
    const t = game(USED, [{ id: 's', timing: 'after', code: 'entities.Bram.stats.Health.value += 1;' }]);
    await t.actions.send('I wait.');
    expect(t.readings()).toEqual([2, 8]);
  });

  it('leaves the turn as it was when the story uses none', async () => {
    const t = game('{"uses":[]}');
    await t.actions.send('I wait.');
    expect(t.readings()).toEqual([6, 4]);
    expect(t.turn()).not.toHaveProperty('skillUses');
  });

  it('lands again on a stat re-roll from its record, with no second Skill request', async () => {
    const t = game();
    await t.actions.send('I wait.');
    const cooldowns = t.playStore.get('skillCooldowns');
    const kept = t.turn()?.skillUses;
    t.actions.handleRegenerateStats();
    await settled(t);

    expect(t.sent.filter(({ kind }) => kind === 'skillUses')).toHaveLength(1);
    expect(systemsOf(t.sent, 'stats')).toHaveLength(2);
    expect(t.readings()).toEqual([2, 7]);
    expect(t.playStore.get('skillCooldowns')).toEqual(cooldowns);
    expect(t.turn()?.skillUses).toEqual(kept);
  });

  it('keeps its record through a save and a load, and a re-roll of the loaded turn lands it again', async () => {
    const t = game();
    await t.actions.send('I wait.');
    const kept = t.turn()?.skillUses;
    const states = t.playStore.get('gameStates');
    const write = { id: 's', name: 'Save', worldName: 'World', worldId: 'w', isAutosave: false, includeSceneImages: false };
    const record = buildSaveRecord(states.at(-1)!, states, perSaveOf(t.playStore.snapshot(), { world: {} }), write);
    const { playthrough } = await decodeSave(JSON.parse(JSON.stringify(record)), {
      locations: [harbor], worldStats: [], connections: [], entityOn: () => true, effects: [], statGroups: [],
    }, () => Promise.reject(new Error('A saved envelope never flattens')));
    if (!playthrough) throw new Error('The save did not load');
    t.playStore.set('fullMessageHistory', playthrough.state.fullMessageHistory ?? []);
    t.playStore.set('gameStates', playthrough.rollbackStates);
    expect(t.turn()?.skillUses).toEqual(kept);

    t.actions.handleRegenerateStats();
    await settled(t);
    expect(t.readings()).toEqual([2, 7]);
    expect(t.turn()?.skillUses).toEqual(kept);
  });

  it('tells the stat request which stats the Skill changes, live and on a re-roll', async () => {
    const t = game();
    await t.actions.send('I wait.');
    t.actions.handleRegenerateStats();
    await settled(t);
    const systems = systemsOf(t.sent, 'stats');
    expect(systems).toHaveLength(2);
    for (const system of systems) expect(system).toMatch(/- Ines\/Mend: .*Health/);
  });

  it('promises the stat request no Skill changes when a blank prompt sends no Skill pass', async () => {
    const t = game();
    t.live.values.reads.settings.skillUsesPrompt = '';
    await t.actions.send('I wait.');
    expect(t.sent.some(({ kind }) => kind === 'skillUses')).toBe(false);
    expect(systemsOf(t.sent, 'stats')[0]).not.toContain('Ines/Mend');
  });
});

describe('a Skill whose change reads a stat', () => {
  /** Restores half the user's Nerve in Health, over a base of 1. Nerve is on only while Calm is 5 or more. */
  const inspire: Skill = {
    ...mend,
    rows: [{
      id: 'r', kind: 'stat', statId: 'health', facet: 'value', amount: 1,
      scale: { direction: 'raise', terms: [{ id: 't', of: 'user', statId: 'nerve', part: 'value', multiplier: 0.5 }] },
    }],
  };
  const READS: Script = { id: 'read', timing: 'after', code: 'turn.choices.push(`Health ${entities.Bram.stats.Health.value}`);' };
  const calmGame = (calm: number, scripts: Script[], skill = inspire) => {
    const nerve: PlayerStat = { ...statOf('nerve', 'Nerve', 4), enabledWhen: [{ all: [{ kind: 'stat', id: 'calm', operator: '>=', value: 5, unit: 'raw' }] }] };
    return game(USED, scripts, skill, [nerve, statOf('calm', 'Calm', calm)]);
  };

  it.each([
    ['off', 9, 0, 7],
    ['on', 0, 9, 5],
  ])('changes as much on a stat re-roll and a choices rerun, by the switches the turn was sent with, when the narration turns the stat %s', async (_way, calm, then, healed) => {
    const t = calmGame(calm, [{ id: 's', timing: 'output', code: `entities.Ines.stats.Calm.value = ${then};` }, READS]);
    await t.actions.send('I wait.');
    // The script did move the gate before the use landed.
    expect(t.valueOf('ines', 'calm')).toBe(then);
    expect(t.valueOf('bram', 'health')).toBe(healed);
    t.actions.handleRegenerateStats();
    await settled(t);
    expect(t.sent.filter(({ kind }) => kind === 'stats')).toHaveLength(2);
    expect(t.valueOf('bram', 'health')).toBe(healed);
    // A choices rerun works the use out again over the saved turn, for the scripts that read it.
    t.actions.handleRegenerateChoices();
    await vi.waitFor(() => expect(t.playStore.get('choices')).toContain(`Health ${healed}`));
  });

  it('sends the stat request a plain Skill sends, live and on a re-roll', async () => {
    const statBodies = async (skill: Skill) => {
      const t = calmGame(9, [], skill);
      await t.actions.send('I wait.');
      t.actions.handleRegenerateStats();
      await settled(t);
      return t.sent.filter(({ kind }) => kind === 'stats').map(({ body }) => body);
    };
    const [scaled, plain] = [await statBodies(inspire), await statBodies(mend)];
    expect(scaled).toHaveLength(2);
    expect(scaled).toEqual(plain);
  });
});
