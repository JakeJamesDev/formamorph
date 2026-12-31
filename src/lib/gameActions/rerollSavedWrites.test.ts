// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseTurnContent } from '@/lib/turnDigest';
import { bodyFixture } from '@/test/bodyFixture';
import { harborWorld } from '@/test/harborWorld';
import { callingTool } from '@/test/moveTurns';
import { drained, playedGame, playedGameSuite, reopened, type PlayedGame, type PlayedGameOptions } from '@/test/playedGame';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import type { Effect, Entity, Item, PlayerStat, Script, Tool, Trait, World } from '@/types';

/** The Effect and Body writes a turn saves, in its re-rolls: they land again as saved, as the turn's did. */

playedGameSuite();

const stat = (id: string, name: string): PlayerStat => ({ id, name, type: 'number', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });
const tool = (code: string): Tool => ({ ...scriptWorldTool('fetch', 'fetch', code, 'call'), offeredTo: ['narration'] });

const brave: Trait = { id: 'brave', name: 'Brave', modifiers: [] };
const ash: Entity = { id: 'ash', name: 'Ash', persona: true, personaOnly: true, traits: [brave], stats: [stat('nerve', 'Nerve')] };
/** A turn with no clock write takes one hour, so a two-hour Effect outlasts it. */
const steady: Effect = {
  id: 'steady', name: 'Steady', description: '', duration: { kind: 'time', hours: 2 },
  modifiers: [{ id: 'n', kind: 'stat', statId: 'nerve', facet: 'value', amount: 5 }, { id: 'b', kind: 'trait', traitId: 'brave' }], scripts: [script('tick', 'eachTurn', 'stats.Luck.value += 1;')],
};
const GEM: Item = { id: 'gem', name: 'Gem', equipRequires: [], modifiers: [] };
const worldOf = (code: string, scripts: Script[] = []): World => ({
  ...harborWorld({ stats: [stat('vigor', 'Vigor'), stat('luck', 'Luck')], entities: [ash] }),
  effects: [steady], items: [GEM], tools: [tool(code)], scripts,
});

let game: PlayedGame;
const gameplay = () => game.state();
const valueOf = (id: string) => gameplay().globalStats.find((s) => s.id === id)?.value;
/** What the Tool's Effect moved, as the game holds it now. A re-roll gives a copy a new id, so ids are left out. */
const landed = () => ({
  nerve: gameplay().entityStats.ash?.[0].value, luck: valueOf('luck'), vigor: valueOf('vigor'),
  brave: !!gameplay().ownedTraits.ash?.granted?.includes('brave'),
  copies: (gameplay().modifiers.ash ?? []).map(({ origin, startedAt, endsAt, values }) => ({ origin, startedAt, endsAt, values })),
  gems: gameplay().itemInstances.length, hours: gameplay().gameTime,
});
const log = () => gameplay().logEntries.map(({ text }) => text);

/** How often the AI calls the Tool in each turn. */
let toolCalls = 1;
/** What each Inventory pass returns. */
let pass: object[] = [];
beforeEach(() => {
  toolCalls = 1;
  pass = [];
});
/** The lines of each stat request that name a stat. */
const asked = () => game.bodies('stats').map((body) => (JSON.parse(body) as { messages: { content: string }[] }).messages
  .flatMap(({ content }) => content.split('\n')).filter((line) => /Nerve|Luck|Vigor/.test(line)));

const options = (): PlayedGameOptions => ({
  offersTools: true,
  replies: {
    inventory: () => JSON.stringify({ operations: pass }), stats: '{"Global Stats": {"Vigor": 0}}', choices: (nth) => `1. Walk ${nth}\n2. Wait`,
    narration: 'The ferry bell rings twice.',
  },
});
async function playTurn(world: World) {
  game = playedGame(world, options());
  game.start({ persona: { ref: { source: 'world', entityId: 'ash' } } });
  callingTool('fetch', undefined, toolCalls);
  const from = log().length;
  await game.send('I wait.');
  return { lines: () => log().slice(from) };
}
/** Plays the turn and re-rolls its stats: the state and log lines that each left. */
async function playAndReroll(world: World) {
  const { lines } = await playTurn(world);
  await drained();
  const turn = { state: landed(), lines: lines() };
  const from = log().length;
  await game.rerollStats();
  await drained();
  return { turn, again: { state: landed(), lines: log().slice(from) } };
}
/** Rewrites the stored turns as a save written before its On Call calls stored `field` holds them. */
const dropSaved = (field: 'effects' | 'bodies') => game.playStore.set('fullMessageHistory', (history) => history.map((message) => {
  const turn = message.role === 'assistant' ? parseTurnContent(message.content) : null;
  if (!turn?.toolCalls) return message;
  const calls = turn.toolCalls.map(({ writes, ...call }) => {
    const { [field]: _gone, ...old } = writes ?? {};
    return { ...call, writes: old };
  });
  return { ...message, content: JSON.stringify({ ...turn, toolCalls: calls }) };
}));
/** Rewrites the stored turns as a save from before an Effect call kept its place among the item calls. */
const dropPlaces = () => game.playStore.set('fullMessageHistory', (history) => history.map((message) => (
  { ...message, content: String(message.content).replace(/,"itemCallsBefore":\d+/g, '') }
)));

const APPLY = 'effects.Steady.apply(persona);';
const hit = script('b', 'before', 'persona.stats.Nerve.value -= 10;');
const readNerve = script('a', 'after', 'stats.Vigor.value = persona.stats.Nerve.value;');
const outLuck = script('o', 'output', 'if (narration.index === 0) stats.Luck.value += 2;');
const gain = [{ op: 'gain', item: 'Gem', quantity: 1, owner: '', to: 'player' }];
const HELD = { origin: { kind: 'effect', effectId: 'steady' }, startedAt: 0, endsAt: 2, values: { nerve: 5 } };

describe('a stat re-roll of a turn whose On Call Tool wrote Effects', () => {
  it('lands the copy, its end, its stat change, its trait and its Each Turn script as the turn did', async () => {
    const { turn, again } = await playAndReroll(worldOf(APPLY));
    expect(turn.state).toMatchObject({ nerve: 55, brave: true, luck: 51, copies: [HELD] });
    expect(again).toEqual(turn);
  });

  it.each<[string, string, Script[], object[], number]>([
    ['over a Before the AI stat change, with an Inventory pass', APPLY, [hit, readNerve], gain, 45],
    ['beside the Tool’s own stat change', `persona.stats.Nerve.value -= 3; ${APPLY}`, [hit, readNerve], [], 42],
    ['with a During AI Output stat change', APPLY, [hit, outLuck, readNerve], [], 45],
    ['as an instant, over a Before the AI stat change', 'effects.Steady.apply(persona, "instant");', [hit, readNerve], [], 45],
  ])('matches the turn when it applies %s', async (_name, code, scripts, ops, nerve) => {
    pass = ops;
    const { turn, again } = await playAndReroll(worldOf(code, scripts));
    expect(turn.state).toMatchObject({ nerve, gems: ops.length });
    expect(again).toEqual(turn);
    // The re-roll asks after the pass, where the turn asked before it (Q42).
    if (!ops.length) expect(asked()[1]).toEqual(asked()[0]);
  });

  it('lands a later call over an earlier call’s Effect', async () => {
    toolCalls = 2;
    const { turn, again } = await playAndReroll(worldOf(`if (persona.effects.length) persona.stats.Nerve.value = 20; else { ${APPLY} }`));
    expect(game.turn().toolCalls).toHaveLength(2);
    expect(turn.state).toMatchObject({ nerve: 20, copies: [HELD] });
    expect(again.state).toEqual(turn.state);
  });

  it('ends a copy shorter than the turn, with the turn’s log lines', async () => {
    const { turn, again } = await playAndReroll(worldOf(APPLY, [script('b', 'before', 'clock.advance(240);')]));
    expect(turn.state).toMatchObject({ nerve: 50, brave: false, copies: [], hours: 4 });
    expect(turn.lines).toEqual(expect.arrayContaining(['Steady started', 'Steady ended', 'Steady: Nerve -5']));
    expect(again).toEqual(turn);
  });

  it('keeps an Effect that the script removed off', async () => {
    const { turn, again } = await playAndReroll(worldOf(
      'effects.Steady.remove(persona);', [script('s', 'start', 'effects.Steady.apply(persona, "permanent");')],
    ));
    expect(turn.lines).toEqual(expect.arrayContaining(['Steady started', 'Steady ended']));
    expect(turn.state).toMatchObject({ nerve: 50, brave: false, copies: [] });
    expect(again).toEqual(turn);
  });

  it('shows its message and its image once', async () => {
    const world = worldOf(`player.show("Harbor"); player.tell("Steady now."); ${APPLY}`);
    await playTurn({
      ...world,
      worldOverview: { ...world.worldOverview, mediaList: { 'm-harbor': { id: 'm-harbor', name: 'Harbor', kind: 'image', data: 'data:image/png;base64,AAAA' } } },
    });
    await drained();
    const shown = Object.values(gameplay().scriptTells).flat();
    expect(shown).toHaveLength(2);
    await game.rerollStats();
    await drained();
    expect(Object.values(gameplay().scriptTells).flat()).toEqual(shown);
    expect(landed().copies).toEqual([HELD]);
  });

  it('changes no Effect for a call saved without Effect writes', async () => {
    await playTurn(worldOf(`stats.Vigor.value += 1; ${APPLY}`));
    await drained();
    expect(landed().copies).toEqual([HELD]);
    dropSaved('effects');
    const errors = vi.spyOn(console, 'error');
    await game.rerollStats();
    await drained();
    expect(landed()).toMatchObject({ nerve: 50, vigor: 51, luck: 50, brave: false, copies: [] });
    expect(errors.mock.calls.filter(([text]) => String(text).includes('stat code'))).toEqual([]);
  });

  it.each([['with', true], ['without', false]])('loads a save %s the writes, and re-rolls it', async (_name, kept) => {
    const world = worldOf(`stats.Vigor.value += 1; if (persona.stats.Nerve.value === 50) { ${APPLY} }`, [
      script('b', 'before', 'if (stats.Vigor.value > 50) effects.Steady.remove(persona);'),
    ]);
    await playTurn(world);
    await drained();
    // A loaded save re-rolls a turn whose page before it was saved.
    await game.send('I wait.');
    await drained();
    const record = await game.save();
    expect(record.messageHistory?.filter(({ content }) => String(content).includes('"effects"'))).toHaveLength(2);
    game.unmount();
    game = await reopened(record, world, options());
    const then = landed();
    expect(then).toMatchObject({ nerve: 55, vigor: 52, copies: [{ startedAt: 1, endsAt: 3 }] });
    if (!kept) dropSaved('effects');
    await game.rerollStats();
    await drained();
    expect(landed()).toEqual(kept ? then : { ...then, nerve: 50, luck: 51, brave: false, copies: [] });
  });
});

describe('the settles of a stat re-roll’s other runs', () => {
  it('start After the AI from a Before the AI Effect, as the turn did', async () => {
    const { turn, again } = await playAndReroll(worldOf('1;', [script('b', 'before', `persona.stats.Nerve.value -= 10; ${APPLY}`), readNerve]));
    expect(turn.state).toMatchObject({ nerve: 45, vigor: 45 });
    expect(again).toEqual(turn);
  });

  it('start After the AI from the other writes of a Before the AI script that applied an Effect', async () => {
    const { turn, again } = await playAndReroll({
      ...worldOf('1;', [
        script('b', 'before', `placeholders.Tone.pin("bright"); ${APPLY}`),
        script('a', 'after', 'if (placeholders.Tone.value === "bright") stats.Luck.value += 4;'),
      ]),
      placeholders: [{ id: 'tone', name: 'Tone', values: [{ id: 'v1', value: 'plain' }, { id: 'v2', value: 'bright' }] }],
    } as unknown as World);
    expect(turn.state).toMatchObject({ luck: 55, nerve: 55 });
    expect(again).toEqual(turn);
  });

  it('start After the AI from an At Game Start Effect under a Before the AI stat change', async () => {
    const { turn, again } = await playAndReroll(worldOf('1;', [script('s', 'start', APPLY), script('b', 'before', 'stats.Luck.value += 2;'), readNerve]));
    expect(turn.state).toMatchObject({ nerve: 55, vigor: 55 });
    expect(again.state).toEqual(turn.state);
  });

  it('leave a player stat that After the AI moves at the turn’s value', async () => {
    pass = gain;
    const { turn, again } = await playAndReroll(worldOf('1;', [
      script('o', 'output', `if (narration.index === 0) ${APPLY}`), script('a', 'after', 'stats.Luck.value += 4;'),
    ]));
    expect(turn.state).toMatchObject({ luck: 54, gems: 1 });
    expect(again.state).toEqual(turn.state);
  });
});

describe('item and Effect calls in one script', () => {
  const venom: Effect = { id: 'venom', name: 'Venom', description: '', duration: { kind: 'permanent' }, modifiers: [] };
  /** Each landing adds a copy, so a call that lands twice shows. */
  const heap: Effect = { ...venom, id: 'heap', name: 'Heap', stackMode: 'stack' };
  const vial: Item = { id: 'vial', name: 'Vial', uses: 5, equipRequires: [], modifiers: [{ id: 'v', kind: 'effect', when: 'used', effectId: 'venom' }] };
  const END_THEN_DRINK = 'effects.Venom.remove(persona); for (const held of persona.items) held.use(); effects.Heap.apply(persona);';
  const started = script('s', 'start', 'effects.Venom.apply(persona);');
  const orderWorld = (code: string, scripts: Script[] = []): World => ({
    ...worldOf(code, [started, ...scripts]), effects: [venom, heap], items: [vial],
    placements: [{ id: 'p-vial', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'vial' } }],
  });
  const output = script('o', 'output', `if (narration.index === 0) { ${END_THEN_DRINK} }`);
  /** How many copies of each Effect the persona has. */
  const held = () => {
    const ids = (gameplay().modifiers.ash ?? []).map(({ origin }) => (origin.kind === 'effect' ? origin.effectId : ''));
    return { venom: ids.filter((id) => id === 'venom').length, heap: ids.filter((id) => id === 'heap').length };
  };

  it.each<[string, World]>([
    ['an On Call Tool', orderWorld(END_THEN_DRINK)], ['a During AI Output script', orderWorld('1;', [output])],
    ['an After the AI script', orderWorld('1;', [script('a', 'after', END_THEN_DRINK)])],
  ])('land once and in order from %s, in the turn and in its re-roll', async (_name, world) => {
    await playTurn(world);
    await drained();
    expect(held()).toEqual({ venom: 1, heap: 1 });
    await game.rerollStats();
    await drained();
    expect(held()).toEqual({ venom: 1, heap: 1 });
  });

  it.each<[string, boolean, World, number]>([
    ['an On Call Tool', true, orderWorld(END_THEN_DRINK), 1], ['an On Call Tool', false, orderWorld(END_THEN_DRINK), 0],
    ['a During AI Output script', true, orderWorld('1;', [output]), 1], ['a During AI Output script', false, orderWorld('1;', [output]), 0],
  ])('from %s re-roll in a loaded save, their places saved: %s', async (_name, placed, world, venoms) => {
    await playTurn(world);
    await drained();
    // A loaded save re-rolls a turn whose page before it was saved.
    await game.send('I wait.');
    await drained();
    const record = await game.save();
    expect(record.messageHistory?.filter(({ content }) => String(content).includes('"itemCallsBefore"'))).toHaveLength(2);
    game.unmount();
    game = await reopened(record, world, options());
    expect(held()).toEqual({ venom: 1, heap: 2 });
    if (!placed) dropPlaces();
    await game.rerollStats();
    await drained();
    expect(held()).toEqual({ venom: venoms, heap: 2 });
  });

  it('leave the turn\u2019s state in a choices re-roll', async () => {
    await playTurn(orderWorld('1;', [script('a', 'after', END_THEN_DRINK)]));
    await drained();
    const uses = () => gameplay().itemInstances.map((one) => one.state?.uses);
    const before = { held: held(), uses: uses() };
    expect(before.held).toEqual({ venom: 1, heap: 1 });
    await game.rerollChoices();
    expect(gameplay().choices).toEqual(['Walk 2', 'Wait']);
    await drained();
    expect({ held: held(), uses: uses() }).toEqual(before);
  });
});

describe('a choices re-roll of a turn whose On Call Tool applied an Effect', () => {
  it('lets the After the AI scripts read it as the turn did, and applies none', async () => {
    const push = script('a', 'after', 'turn.choices.push(`Nerve ${persona.stats.Nerve.value}, left ${persona.effects.map((held) => held.hoursLeft)}`);');
    await playTurn(worldOf(APPLY, [hit, push]));
    expect(gameplay().choices).toHaveLength(3);
    const line = gameplay().choices[2];
    expect(line).toBe('Nerve 45, left 1');
    await drained();
    const before = landed();
    await game.rerollChoices();
    expect(gameplay().choices).toEqual(['Walk 2', 'Wait', line]);
    expect(landed()).toEqual(before);
  });
});

describe('a script’s base Body write in a turn’s re-rolls', () => {
  const ring: Item = { id: 'ring', name: 'Ring', slotRule: { mode: 'either', slotIds: ['finger'] }, equipRequires: [], modifiers: [] };
  const collar: Item = { id: 'collar', name: 'Collar', slotRule: { mode: 'either', slotIds: ['neck'] }, equipRequires: [], modifiers: [] };
  const bodyWorld = (code: string, scripts: Script[] = []): World => ({
    ...worldOf(code, scripts), items: [ring, collar], slots: [{ id: 'finger', name: 'Finger' }, { id: 'neck', name: 'Neck' }],
    bodies: [
      bodyFixture({ id: 'human', name: 'Humanoid', entries: [{ slotId: 'finger' }] }), bodyFixture({ id: 'wolf', name: 'Wolf', entries: [{ slotId: 'neck' }] }),
    ],
    placements: [
      { id: 'p-ring', where: { kind: 'you' }, quantity: 1, equipped: true, source: { kind: 'item', itemId: 'ring' } },
      { id: 'p-collar', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'collar' } },
    ],
  });
  const WOLF = 'persona.body = "Wolf"; items.Collar.instances[0].equip();';
  /** The base Bodies and what is worn. */
  const body = () => ({
    base: gameplay().bodies.base,
    worn: gameplay().itemInstances.flatMap(({ equipped, item }) => (equipped && item.kind === 'item' ? [item.itemId] : [])),
  });
  const LEFT = { base: { '': { kind: 'body', id: 'wolf' } }, worn: ['collar'] };
  const onCall = bodyWorld(WOLF);
  const output = bodyWorld('1;', [script('o', 'output', `if (narration.index === 0) { ${WOLF} }`)]);

  it.each([['an On Call Tool', onCall], ['a During AI Output script', output]])('keeps the Body and what is worn that %s set', async (_name, world) => {
    await playTurn(world);
    await drained();
    expect(body()).toEqual(LEFT);
    // The log joins equal lines in a row and counts them.
    const bodyLines = () => gameplay().logEntries.filter(({ text }) => text.startsWith('Body:')).map(({ text, repeat }) => [text, 1 + (repeat ?? 0)]);
    expect(bodyLines()).toEqual([['Body: Wolf. Unequipped Ring', 1]]);
    for (let again = 0; again < 2; again += 1) {
      await game.rerollStats();
      await drained();
      expect(body()).toEqual(LEFT);
    }
    expect(bodyLines()).toEqual([['Body: Wolf. Unequipped Ring', 3]]);
  });

  it.each([['an On Call Tool', onCall], ['a During AI Output script', output]])('is read by After the AI in a choices re-roll, from %s', async (_name, world) => {
    const push = script('a', 'after', 'turn.choices.push(`${persona.body.name}, ${persona.items.filter((held) => held.equipped).map((held) => held.item)}`);');
    await playTurn({ ...world, scripts: [...world.scripts ?? [], push] });
    expect(gameplay().choices).toEqual(['Walk 1', 'Wait', 'Wolf, Collar']);
    await game.rerollChoices();
    expect(gameplay().choices).toEqual(['Walk 2', 'Wait', 'Wolf, Collar']);
    expect(body()).toEqual(LEFT);
  });

  it('keeps a During AI Output script’s Body over an On Call Tool’s item, in a loaded save’s re-roll', async () => {
    const pelt: Item = { id: 'pelt', name: 'Pelt', equipRequires: [], modifiers: [{ id: 'f', kind: 'body', when: 'used', pick: { kind: 'body', id: 'wolf' } }] };
    const base = bodyWorld('for (const held of persona.items) if (held.item === "Pelt") held.use();', [
      script('o', 'output', 'if (narration.index === 0) persona.body = "Humanoid";'),
    ]);
    const world: World = {
      ...base, items: [ring, collar, pelt],
      placements: [...base.placements ?? [], { id: 'p-pelt', where: { kind: 'you' }, quantity: 1, source: { kind: 'item', itemId: 'pelt' } }],
    };
    // The Tool's Wolf takes the ring off as it lands, and it stays off.
    const HUMAN = { base: { '': { kind: 'body', id: 'human' } }, worn: [] };
    await playTurn(world);
    await drained();
    // A loaded save re-rolls a turn whose page before it was saved.
    await game.send('I wait.');
    await drained();
    const record = await game.save();
    expect(record.messageHistory?.filter(({ content }) => String(content).includes('"bodies"'))).toHaveLength(2);
    game.unmount();
    game = await reopened(record, world, options());
    expect(body()).toEqual(HUMAN);
    await game.rerollStats();
    await drained();
    expect(body()).toEqual(HUMAN);
  });

  it('replays a call saved without it with no Body change', async () => {
    await playTurn(bodyWorld('persona.body = "Wolf"; stats.Vigor.value += 1;'));
    await drained();
    expect(body()).toEqual({ ...LEFT, worn: [] });
    dropSaved('bodies');
    await game.rerollStats();
    await drained();
    expect(body()).toMatchObject({ worn: ['ring'] });
    expect(body().base?.['']).not.toEqual(LEFT.base['']);
    expect(valueOf('vigor')).toBe(51);
  });
});
