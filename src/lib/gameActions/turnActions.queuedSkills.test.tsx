// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { queueSkill, waitingSkillIds, type SkillFacts } from '@/lib/actionList';
import { buildSaveRecord, buildStateSnapshot, decodeSave, perSaveOf } from '@/lib/saveCodec';
import { YOU } from '@/lib/skillUse';
import { setTurnChromeEnterMsForTests, TURN_CHROME_ENTER_MS } from '@/lib/turnChrome';
import { parseTurnContent } from '@/lib/turnDigest';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { harbor, hanging, setupTurnActions as setup, type Sent } from '@/test/turnActionsFixture';
import type { Entity, PlayerStat, Requirement, Script, Skill, SkillRow } from '@/types';

/** A Skill the player queued in the Skills tab, through a whole turn and what comes after it. */

beforeAll(() => setTurnChromeEnterMsForTests(0));
afterAll(() => setTurnChromeEnterMsForTests(TURN_CHROME_ENTER_MS));
afterEach(() => { vi.unstubAllGlobals(); });

const statOf = (id: string, name: string, value: number): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100, value, regen: 0, descriptors: [] });
const health = (amount: number): SkillRow => ({ id: 'r', kind: 'stat', statId: 'health', facet: 'value', amount });
const mend: Skill = {
  id: 'mend', name: 'Mend', description: 'Closes a wound.', target: 'one', cost: { statId: 'mana', amount: 4 }, cooldown: 5, rows: [health(3)],
};
const ember: Skill = { id: 'ember', name: 'Ember Dart', description: 'A dart of fire.', target: 'one', cost: { statId: 'mana', amount: 4 }, rows: [health(-20)] };
const BRAM = { owner: { kind: 'entity' as const, id: 'bram' }, name: 'Bram' };
const use = (skill: Skill): SkillFacts => ({ kind: 'skill', skill: { id: skill.id, name: skill.name }, user: YOU, targets: [BRAM] });

interface Options {
  skills?: Skill[];
  scripts?: Script[];
  mana?: number;
  /** Mana is switched on only at this much or more. */
  manaFrom?: number;
  /** The stat pass's reply. */
  stats?: string;
  /** The Skill pass's reply. */
  uses?: string;
  narration?: (signal: AbortSignal | null | undefined) => Response;
  /** No turn yet: the send is page one. */
  opening?: boolean;
  /** Another character the player can play, who holds `skills` too. */
  dara?: boolean;
}
/** The player plays Wren, who holds `skills`; Bram stands beside. */
const game = ({ skills = [mend], scripts = [], mana = 10, manaFrom, stats = '{}', uses = '{"uses":[]}', narration, opening = false, dara = false }: Options = {}) => {
  const enabledWhen: Requirement[] | undefined = manaFrom === undefined ? undefined
    : [{ all: [{ kind: 'stat', id: 'mana', operator: '>=', value: manaFrom, unit: 'raw' }] }];
  const wren = [{ ...statOf('mana', 'Mana', mana), ...(enabledWhen && { enabledWhen }) }, statOf('health', 'Health', 50)];
  const bram = [statOf('health', 'Health', 50)];
  // Partial fixtures: a send reads only these fields.
  const cast = [
    { id: 'wren', name: 'Wren', persona: true, locations: ['harbor'], stats: wren, skills: skills.map(({ id }) => id) },
    { id: 'bram', name: 'Bram', locations: ['harbor'], stats: bram },
    ...(dara ? [{ id: 'dara', name: 'Dara', persona: true, locations: ['harbor'], stats: wren, skills: skills.map(({ id }) => id) }] : []),
  ] as unknown as Entity[];
  const t = setup({
    skills, scripts, entities: cast, ...(opening && { history: [] }),
    reply: {
      stats: () => sseResponse(sseReply(stats)), skillUses: () => sseResponse(sseReply(uses)),
      narration: narration ?? (() => sseResponse(sseReply('Wren lays a hand on Bram.'))),
    },
  });
  t.playStore.set('personaRef', { source: 'world', entityId: 'wren' });
  t.playStore.set('entityStats', { wren, bram, ...(dara && { dara: wren }) });
  t.playStore.set('gameTime', 10);
  t.playStore.set('playthroughSeed', 'seed');
  // Page one's snapshot, which a re-roll of the next turn starts from.
  if (!opening) t.playStore.set('gameStates', [buildStateSnapshot(t.playStore.snapshot(), { timestamp: 'played', gameplayText: '', currentPage: 1 })]);
  const valueOf = (id: string, statId: string) => t.playStore.get('entityStats')[id]?.find((s) => s.id === statId)?.value;
  let ids = 0;
  return {
    ...t,
    queue: (skill: Skill, hidden = false) => t.playStore.set('actionList', (list) =>
      queueSkill(list, use(skill), `q${++ids}`).map((entry) => (entry.id === `q${ids}` ? { ...entry, hidden } : entry))),
    /** The player's Mana, then Bram's Health. */
    readings: () => [valueOf('wren', 'mana'), valueOf('bram', 'health')],
    turn: () => parseTurnContent(t.playStore.get('fullMessageHistory').at(-1)?.content ?? ''),
    waiting: () => waitingSkillIds(t.playStore.get('actionList')),
    sentOutcomes: () => Object.values(t.playStore.get('sentActions')).at(-1)?.entries.map(({ facts }) => (facts.kind === 'skill' ? facts.outcome : facts.kind)),
    log: () => JSON.stringify(t.playStore.get('logEntries')),
    /** What the narration request said. The fixture files kinds it doesn't know under it too, and it goes out first. */
    narrationRequest: () => textOf(t.sent.find(({ kind }) => kind === 'narration')),
    statRequests: () => t.sent.filter(({ kind }) => kind === 'stats').map(textOf),
  };
};
/** Every message of a request, as one text. */
const textOf = (request: Sent | undefined) =>
  (JSON.parse(request?.body ?? '{"messages":[]}') as { messages: { content: string }[] }).messages.map(({ content }) => content).join('\n');
type Game = ReturnType<typeof game>;
const settled = (t: Pick<Game, 'playStore' | 'run'>) => vi.waitFor(() => {
  expect(t.playStore.get('isWaitingForAI')).toBe(false);
  expect(t.run.abortController.current).toBeNull();
});

describe('a queued Skill at Send', () => {
  it('lands its cost, change and cooldown before the narration, which reads its result', async () => {
    const t = game();
    t.queue(mend);
    expect(t.readings()).toEqual([10, 50]);
    let atNarration: unknown;
    t.on((kind) => { if (kind === 'narration') atNarration = t.readings(); });
    await t.actions.send('I step back.');
    expect(atNarration).toEqual([6, 53]);
    expect(t.readings()).toEqual([6, 53]);
    expect(t.playStore.get('skillCooldowns')).toEqual({ wren: { mend: 15 } });
    expect(t.narrationRequest()).toContain('Used Mend on Bram, and it hit');
    expect(t.sentOutcomes()).toEqual(['hit']);
    expect(t.playStore.get('actionList')).toEqual([]);
    expect(t.log()).toContain('You used Mend on Bram');
  });

  it('reads the stats and the switches the last use left', async () => {
    const terms = [{ id: 't', of: 'user' as const, statId: 'mana', part: 'value' as const, multiplier: 1 }];
    // Mana is off below 3: the first use reads 10, the second 6, and the third finds it off at 2.
    const pour = ['a', 'b', 'c'].map((id): Skill => ({
      id, name: `Pour ${id}`, description: '', target: 'one',
      rows: [
        { id: 'h', kind: 'stat', statId: 'health', facet: 'value', amount: 0, scale: { direction: 'raise', terms } },
        { id: 'd', kind: 'stat', on: 'user', statId: 'mana', facet: 'value', amount: -4 },
      ],
    }));
    const t = game({ skills: pour, manaFrom: 3 });
    for (const one of pour) t.queue(one);
    await t.actions.send('I step back.');
    expect(t.sentOutcomes()).toEqual(['hit', 'hit', 'hit']);
    expect(t.readings()[1]).toBe(50 + 10 + 6);
  });

  it('tells the narrator of a miss, which costs and changes nothing else', async () => {
    const t = game({ skills: [{ ...mend, successChance: 0 }] });
    t.queue(mend);
    await t.actions.send('I step back.');
    expect(t.readings()).toEqual([6, 50]);
    expect(t.narrationRequest()).toContain('Used Mend on Bram, and it missed');
    expect(t.sentOutcomes()).toEqual(['miss']);
  });

  it('lands uses in list order, and one the stat can no longer pay charges nothing and logs why', async () => {
    const t = game({ skills: [mend, ember], mana: 7 });
    t.queue(ember);
    t.queue(mend);
    await t.actions.send('I step back.');
    expect(t.readings()).toEqual([3, 30]);
    expect(t.playStore.get('skillCooldowns')).toEqual({});
    expect(t.sentOutcomes()).toEqual(['hit', 'unused']);
    expect(t.log()).toMatch(/You couldn.t use Mend/);
    expect(t.narrationRequest()).toContain('Tried to use Mend on Bram, but it did not work');
  });

  it('does not land a Skill the player no longer holds', async () => {
    const t = game({ skills: [mend] });
    t.queue(ember);
    await t.actions.send('I step back.');
    expect(t.readings()).toEqual([10, 50]);
    expect(t.sentOutcomes()).toEqual(['unused']);
    expect(t.log()).toContain("You couldn't use Ember Dart: You no longer have it");
  });

  it('is used and paid for by whoever the player plays at Send', async () => {
    const t = game({ skills: [ember], dara: true });
    t.queue(ember);
    t.playStore.set('personaRef', { source: 'world', entityId: 'dara' });
    await t.actions.send('I step back.');
    expect(t.readings()).toEqual([10, 30]);
    expect(t.playStore.get('entityStats').dara.find(({ id }) => id === 'mana')?.value).toBe(6);
    expect(t.sentOutcomes()).toEqual(['hit']);
  });

  it('lands a hidden use, which no request of the narration names', async () => {
    const t = game();
    t.queue(mend, true);
    await t.actions.send('I step back.');
    expect(t.readings()).toEqual([6, 53]);
    expect(t.narrationRequest()).not.toContain('Mend');
  });

  it('names a hidden Skill that could not land in no request of the narration', async () => {
    const t = game({ mana: 1 });
    t.queue(mend, true);
    await t.actions.send('I step back.');
    expect(t.sentOutcomes()).toEqual(['unused']);
    expect(t.narrationRequest()).not.toContain('Mend');
  });

  it('runs before the Before the AI scripts, its own script with the player as the cause', async () => {
    const scripted: Skill = { ...mend, scripts: [{ id: 'own', timing: 'used', code: 'entities.Bram.stats.Health.value += (args.by === "player" ? 10 : 1);' }] };
    const t = game({ skills: [scripted], scripts: [{ id: 'b', timing: 'before', code: 'entities.Bram.stats.Health.value *= 1.5;' }] });
    t.queue(mend);
    await t.actions.send('I step back.');
    expect(t.readings()).toEqual([6, 94.5]);
  });

  it.each([['shown', false], ['hidden', true]])('does not charge a %s use again when the story names it', async (_, hidden) => {
    const t = game({ uses: '{"uses":[{"skill":"Wren/Mend","targets":["Bram"]}]}' });
    t.queue(mend, hidden);
    await t.actions.send('I use Mend on Bram.');
    expect(t.readings()).toEqual([6, 53]);
  });

  it('drops a stat change that repeats the use, live and on a stat re-roll, where the use does not land again', async () => {
    const t = game({ skills: [ember], stats: '{"Player Character": {"Mana": 0, "Health": 0}, "Bram": {"Health": -15}}' });
    t.queue(ember, true);
    await t.actions.send('I step back.');
    expect(t.readings()).toEqual([6, 30]);
    t.queue(mend);
    t.actions.handleRegenerateStats();
    await settled(t);
    expect(t.readings()).toEqual([6, 30]);
    expect(t.statRequests()).toHaveLength(2);
    for (const request of t.statRequests()) expect(request).toMatch(/- Player Character\/Ember Dart: .*Health/);
    expect(t.waiting()).toEqual(['mend']);
  });
});

describe('a queued Skill and a turn that goes back', () => {
  const even: Skill = { ...ember, successChance: 50 };

  it('waits again on a regenerate, from the state before it landed, and rolls the same', async () => {
    const t = game({ skills: [even] });
    t.queue(even);
    await t.actions.send('I step back.');
    const [after, outcome, cooldowns] = [t.readings(), t.sentOutcomes(), t.playStore.get('skillCooldowns')];
    t.actions.handleRegenerate();
    await vi.waitFor(() => expect(t.waiting()).toEqual(['ember']));
    expect(t.readings()).toEqual([10, 50]);
    await t.actions.send('I step back.');
    expect(t.readings()).toEqual(after);
    expect(t.sentOutcomes()).toEqual(outcome);
    expect(t.playStore.get('skillCooldowns')).toEqual(cooldowns);
  });

  it('is cleared with the rest of the list by a regenerate of page one, which puts back what it spent', async () => {
    const t = game({ opening: true });
    t.queue(mend);
    await t.actions.send('I step back.');
    expect(t.readings()).toEqual([6, 53]);
    t.actions.handleRegenerate();
    await settled(t);
    expect(t.readings()).toEqual([10, 50]);
    expect(t.playStore.get('actionList')).toEqual([]);
    expect(t.playStore.get('skillCooldowns')).toEqual({});
  });

  it('waits again when the player stops the turn, with nothing spent', async () => {
    const t = game({ narration: (signal) => hanging([], signal) });
    t.queue(mend);
    const narrating = new Promise<void>((resolve) => { t.on((kind) => { if (kind === 'narration') resolve(); }); });
    const send = t.actions.send('I step back.');
    await narrating;
    expect(t.readings()).toEqual([6, 53]);
    t.actions.abortGeneration();
    await send;
    await settled(t);
    expect(t.readings()).toEqual([10, 50]);
    expect(t.playStore.get('skillCooldowns')).toEqual({});
    expect(t.waiting()).toEqual(['mend']);
    expect(t.viewStore.get('playerInput')).toBe('I step back.');
  });

  it('waits again when the player stops the turn before the Skill’s script ends, and the script then writes nothing', async () => {
    const scripted: Skill = { ...mend, scripts: [{ id: 'own', timing: 'used', code: 'entities.Bram.stats.Health.value += 10;' }] };
    const t = game({ skills: [scripted] });
    t.queue(mend);
    const send = t.actions.send('I step back.');
    // The use landed at once, and its script has yet to run.
    expect(t.readings()).toEqual([6, 53]);
    t.actions.abortGeneration();
    await send;
    await settled(t);
    expect(t.readings()).toEqual([10, 50]);
    expect(t.waiting()).toEqual(['mend']);
    expect(t.viewStore.get('playerInput')).toBe('I step back.');
    expect(t.sent).toEqual([]);
  });

  it('keeps what the use did when the narration breaks after part of it came through', async () => {
    const part = (text: string) => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`;
    let breakOff = () => {};
    const t = game({
      narration: () => new Response(new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(part('Wren lays a hand on Bram.')));
          breakOff = () => controller.error(new Error('the connection dropped'));
        },
      }), { headers: { 'Content-Type': 'text/event-stream' } }),
    });
    t.queue(mend);
    const send = t.actions.send('I step back.');
    await vi.waitFor(() => { expect(t.turn()?.narration).toContain('Wren lays a hand'); });
    breakOff();
    await send;
    await settled(t);
    expect(t.turn()?.narration).toContain('Wren lays a hand');
    expect(t.sentOutcomes()).toEqual(['hit']);
    expect(t.readings()).toEqual([6, 53]);
    expect(t.playStore.get('skillCooldowns')).toEqual({ wren: { mend: 15 } });
    expect(t.waiting()).toEqual([]);
  });

  it('waits again when the narration fails, with nothing spent', async () => {
    const t = game({ narration: () => new Response('no', { status: 500 }) });
    t.queue(mend);
    await t.actions.send('I step back.');
    expect(t.readings()).toEqual([10, 50]);
    expect(t.waiting()).toEqual(['mend']);
    expect(t.playStore.get('isWaitingForAI')).toBe(false);
  });
});

describe('a queued Skill in a save', () => {
  const reload = async (t: Game) => {
    const states = t.playStore.get('gameStates');
    const write = { id: 's', name: 'Save', worldName: 'World', worldId: 'w', isAutosave: false, includeSceneImages: false };
    const live = buildStateSnapshot(t.playStore.snapshot(), { timestamp: 'saved', gameplayText: '', currentPage: states.length });
    const record = buildSaveRecord(live, states, perSaveOf(t.playStore.snapshot(), { world: {} }), write);
    const { playthrough } = await decodeSave(JSON.parse(JSON.stringify(record)), {
      locations: [harbor], worldStats: [], connections: [], entityOn: () => true, effects: [], statGroups: [],
    }, () => Promise.reject(new Error('A saved envelope never flattens')));
    if (!playthrough) throw new Error('The save did not load');
    return playthrough;
  };

  it('keeps a blocked hit through a save, so a stat re-roll of the loaded turn adds no wound; one from before still lets it land', async () => {
    const blocked: Skill = {
      ...ember, rows: [{ ...health(20), scale: { direction: 'lower', terms: [{ id: 't', of: 'target', statId: 'health', part: 'value', multiplier: -0.5 }] } } as SkillRow],
    };
    const t = game({ skills: [blocked], stats: '{"Player Character": {"Mana": 0, "Health": 0}, "Bram": {"Health": -15}}' });
    t.queue(blocked);
    await t.actions.send('I step back.');
    expect(t.sentOutcomes()).toEqual(['hit']);
    expect(t.readings()).toEqual([6, 50]);

    const { perSave, state, rollbackStates } = await reload(t);
    t.playStore.set('fullMessageHistory', state.fullMessageHistory ?? []);
    t.playStore.set('gameStates', rollbackStates);
    const sent = perSave.sentActions;
    const rerollOver = async (sentActions: typeof sent) => {
      t.playStore.set('sentActions', sentActions);
      t.actions.handleRegenerateStats();
      await settled(t);
      return t.readings();
    };
    expect(await rerollOver(sent)).toEqual([6, 50]);
    const older = Object.fromEntries(Object.entries(sent).map(([id, { blocked: _none, ...list }]) => [id, list]));
    expect(await rerollOver(older)).toEqual([6, 35]);
    expect(t.statRequests()).toHaveLength(3);
  });

  it('loads still waiting, and a sent one keeps what it came to and what a regenerate restores', async () => {
    const t = game({ skills: [mend, ember] });
    t.queue(mend);
    await t.actions.send('I step back.');
    t.queue(ember);
    const sent = t.playStore.get('sentActions');
    const { perSave } = await reload(t) as unknown as { perSave: { actionList: unknown; sentActions: unknown } };
    expect(perSave).toMatchObject({ actionList: t.playStore.get('actionList') });
    expect(Object.values(perSave.sentActions as typeof sent)[0]).toMatchObject({ moves: Object.values(sent)[0].moves, entries: Object.values(sent)[0].entries });
    expect(Object.values(perSave.sentActions as typeof sent)[0].before).toBeDefined();
  });
});
