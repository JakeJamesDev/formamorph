// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { parseTurnContent } from '@/lib/turnDigest';
import { optionRows } from '@/test/traitRows';
import { harborWorld } from '@/test/harborWorld';
import { callingTool } from '@/test/moveTurns';
import { phValues } from '@/test/placeholderValues';
import { drained, playedGame, playedGameSuite, type PlayedGame, type PlayedGameOptions } from '@/test/playedGame';
import { hanging } from '@/test/turnActionsFixture';
import { waitSoon } from '@/test/waitSoon';
import { scriptWorldTool } from '@/test/worldToolFixtures';
import type { BooleanWorldOption, Effect, Entity, Item, PlayerStat, Script, Trait, World, WorldOption } from '@/types';

/** An Option a Script sets reaches the rest of the turn (Q8, Q15), and a re-roll gives the turn's result (Q40, Q44). */

playedGameSuite();

const number = (id: string, name: string, value: number, over: Partial<PlayerStat> = {}): PlayerStat =>
  ({ id, name, type: 'number', description: '', min: 0, max: 100000, value, regen: 0, descriptors: [], ...over });
const script = (id: string, timing: Script['timing'], code: string): Script => ({ id, timing, code });

let game: PlayedGame;
const valueOf = (id: string) => game.state().globalStats.find((s) => s.id === id)?.value;

let holdStats = false;
/** The item the story gives the player. */
let gained: string | undefined;
beforeEach(() => {
  holdStats = false;
  gained = undefined;
});

function open(world: World, over: PlayedGameOptions = {}) {
  game = playedGame(world, {
    offersTools: true, ...over,
    replies: {
      stats: (_nth, signal) => (holdStats ? hanging([], signal) : 'No changes.'), choices: '1. Wait\n2. Go', narration: 'The Golem rings the ferry bell.',
      inventory: () => JSON.stringify({ operations: gained ? [{ op: 'gain', item: gained, quantity: 1, owner: '', to: 'you' }] : [] }),
    },
  });
  game.start();
}
/** Plays one turn, whose narration calls `tool`. */
async function playTurn(world: World, tool?: string, over: PlayedGameOptions = {}) {
  open(world, over);
  if (tool) callingTool(tool);
  await game.send('I wait.');
}

const FLIP = 'options.Lit = !options.Lit;';
const lit = (on: boolean): BooleanWorldOption => ({
  id: 'lit', name: 'Lit', type: 'boolean', shownToPlayer: true, midGame: true, default: on,
  onPins: [{ placeholderId: 'tone', value: 'bright' }], offPins: [{ placeholderId: 'tone', value: 'dark' }],
  onModifiers: optionRows([{ statId: 'mood', type: 'max', value: -950 }, { statId: 'cracks', type: 'max', value: -950, ownerId: 'golem' }]),
});
/** A trait in force only while Lit is on. */
const glow: Trait = { id: 'glow', name: 'Glow', modifiers: [], requires: [{ all: [{ kind: 'option', id: 'lit' }] }] };
const tone = { id: 'tone', name: 'Tone', values: phValues(['dark', 'bright']) };
const mark = { id: 'mark', name: 'Mark', values: phValues(['none']) };
const TONE = encodePlaceholderToken({ id: 'tone', mode: 'world', placementId: 'p1' });
// Only the fields a present stat owner reads.
const golem = {
  id: 'golem', name: 'Golem', aiDescription: `A ${TONE} golem.`, locations: ['harbor'],
  stats: [number('cracks', 'Cracks', 900, { max: 1000, description: `It cracks ${TONE}.` })],
} as unknown as Entity;
const worldOf = (scripts: Script[], on: boolean, over: Partial<World> = {}): World => ({
  ...harborWorld({
    stats: [number('calm', 'Calm', 1000, { description: `It feels ${TONE}.` }), number('mood', 'Mood', 900, { max: 1000 })],
    entities: [golem],
  }),
  traits: [glow], options: [lit(on)], placeholders: [tone, mark], scripts, ...over,
} as World);
// Each read moves Calm by its own decimal place: options, the gated trait, the Option's pin, then that pin in text.
const CALM = 'stats.Calm.value += options.Lit ? 1 : 10; stats.Calm.value += traits.Glow.enabled ? 100 : 0; '
  + 'stats.Calm.value += placeholders.Tone.value === "bright" ? 1000 : 3000; '
  + 'stats.Calm.value += entities.Golem?.description === "A bright golem." ? 10000 : 30000; stats.Mood.max -= 10;';
const read = script('read', 'after', `${CALM} turn.choices.push((options.Lit ? "On " : "Off ") + placeholders.Tone.value + (traits.Glow.enabled ? " glow " : " dim ") + stats.Calm.value);`);
/** Everything an Option can move in a turn. */
const landed = () => ({
  calm: valueOf('calm'), mood: valueOf('mood'), cracks: game.state().entityStats.golem?.[0]?.value, lit: game.state().worldOptionValues.lit,
  choices: game.state().choices, traits: game.state().globalTraits.map((t) => t.id), off: game.state().disabledTraitIds, owned: game.state().ownedTraits, pins: game.state().codePins, gems: game.state().itemInstances.length,
});

const gem: Item = { id: 'gem', name: 'Gem', modifiers: [], equipRequires: [], scripts: [script('got', 'gained', `${CALM} ${FLIP}`)] };
const charm: Item = {
  id: 'charm', name: 'Charm', equipRequires: [],
  modifiers: [{ id: 'm', kind: 'trait', traitId: 'glow', when: 'owned' }],
};
// Its switch script records its reads in a Code Pin: the run ends beside the landing, so its stat writes can interleave.
const glowingGolem: Entity = { ...golem, traits: [{ ...glow, scripts: [script('sw', 'switch', 'placeholders.Mark.pin(placeholders.Tone.value + options.Lit);')] }] };
const gleam: Effect = {
  id: 'gleam', name: 'Gleam', description: '', duration: { kind: 'permanent' }, modifiers: [], scripts: [script('tick', 'eachTurn', CALM)],
};
interface Row { name: string; on: boolean; scripts: Script[]; over?: Partial<World>; tool?: string; pass?: string }
/** Each row reaches a read of the turn's Options that no other row reaches. */
const both: Row[] = [
  { name: 'a start script flips ahead of the before box', on: true, scripts: [script('w', 'start', FLIP), script('r', 'before', CALM), read] },
  {
    name: 'an On Call Tool flips', on: true, scripts: [read], tool: 'dim',
    over: { tools: [{ ...scriptWorldTool('dim', 'dim', FLIP, 'call'), offeredTo: ['narration'] }] },
  },
  {
    name: 'an On Call Tool flips, an output script takes the gated trait', on: false, scripts: [script('g', 'output', 'traits.Glow.enabled = true;'), read], tool: 'dim',
    over: { tools: [{ ...scriptWorldTool('dim', 'dim', FLIP, 'call'), offeredTo: ['narration'] }] },
  },
];
const statRows: Row[] = [
  ...both,
  { name: 'the before box and an After script flip', on: true, scripts: [script('w', 'before', FLIP), script('w2', 'after', FLIP), read] },
  { name: 'the before box flips, an output script takes the gated trait', on: true, scripts: [script('w', 'before', FLIP), script('g', 'output', 'traits.Glow.enabled = true;'), read] },
  { name: 'the before box flips ahead of an item script', on: false, scripts: [script('w', 'before', FLIP)], over: { items: [gem] }, pass: 'Gem' },
  {
    name: 'an After script flips ahead of an item script that gives the granting item', on: false, pass: 'Gem', scripts: [script('w', 'after', FLIP)],
    over: { items: [{ ...gem, scripts: [script('got', 'gained', 'items.Charm.give(entities.Golem);')] }, charm], entities: [glowingGolem] },
  },
  {
    name: 'an After script flips ahead of an Each Turn script', on: true, over: { effects: [gleam] },
    scripts: [script('e', 'before', 'effects.Gleam.apply(entities.Golem);'), script('w', 'after', FLIP)],
  },
];
const choiceRows: Row[] = [...both, { name: 'an output script flips', on: true, scripts: [script('w', 'output', FLIP), read] }];

describe('a stat re-roll of a turn that wrote a World Option', () => {
  it.each(statRows)('lands what the turn landed, twice: $name', async ({ scripts, over, tool, pass, on }) => {
    gained = pass;
    await playTurn(worldOf(scripts, on, over), tool);
    // A switch script's own run ends beside the landing.
    await drained();
    const turn = landed();
    expect(turn.lit).toBeTypeOf('boolean');
    if (pass) expect(turn.gems).toBeGreaterThan(0);
    if (scripts.includes(read) || over?.effects?.includes(gleam) || (pass === 'Gem' && over?.items?.includes(gem))) expect(turn.calm).toBeGreaterThan(1000);
    if (over?.entities?.includes(glowingGolem)) expect(turn.owned.golem?.granted).toEqual(['glow']);
    for (let again = 0; again < 2; again += 1) {
      await game.rerollStats();
      await drained();
      expect(landed()).toEqual(turn);
    }
  });

  it('gives Each Turn and an item script the latest Options, after the before box flips', async () => {
    gained = 'Gem';
    const scripts = [script('w', 'before', `effects.Gleam.apply(entities.Golem); ${FLIP}`)];
    await playTurn(worldOf(scripts, true, { effects: [gleam], items: [gem] }));
    // Calm 1000, then Each Turn and the Gem's script, both over Lit off with Glow gone in the settle (33010 each).
    const turn = landed();
    expect(turn.calm).toBe(67020);
    await game.rerollStats();
    expect(landed()).toEqual(turn);
  });

  it('asks with the placeholder pins of the Options the turn had', async () => {
    await playTurn(worldOf([script('w', 'after', FLIP)], true));
    await game.rerollStats();
    for (const body of game.bodies('stats')) {
      expect(body).toContain('It feels bright.');
      expect(body).toContain('It cracks bright.');
      expect(body).not.toContain('dark');
    }
    expect(game.calls('stats')).toBe(2);
  });

  it('puts back an Option the player changed after the turn', async () => {
    await playTurn(worldOf([read], false));
    const turn = landed();
    game.playStore.set('worldOptionValues', { lit: true });
    expect(game.state().worldOptionValues.lit).toBe(true);
    await game.rerollStats();
    expect(landed()).toEqual(turn);
  });

  it('flips an Option once on a turn stopped after its narration, whatever the count of re-rolls', async () => {
    holdStats = true;
    open(worldOf([script('w', 'after', FLIP)], false));
    game.viewStore.set('playerInput', 'I wait.');
    game.actions.handleSendAction();
    await waitSoon(() => expect(game.calls('stats')).toBe(1));
    game.actions.abortGeneration();
    await game.settled();
    // Unset reads the Option's default, off.
    expect(game.state().worldOptionValues.lit ?? false).toBe(false);
    holdStats = false;
    for (let again = 0; again < 3; again += 1) {
      await game.rerollStats();
      expect(game.state().worldOptionValues.lit).toBe(true);
    }
  });

  it('leaves the Options of a turn saved before its record as they are', async () => {
    await playTurn(worldOf([script('w', 'output', 'options.Lit = true;'), read], false));
    game.playStore.set('fullMessageHistory', (history) => history.map((message) => {
      const turn = message.role === 'assistant' ? parseTurnContent(message.content) : null;
      if (!turn) return message;
      const older: Record<string, unknown> = { ...turn };
      delete older.scriptMemory;
      delete older.outputWrites;
      return { ...message, content: JSON.stringify(older) };
    }));
    await game.rerollStats();
    expect(game.state().worldOptionValues.lit).toBe(true);
  });
});

describe('a stat re-roll of a turn that renamed Hunger through an Option', () => {
  it('starves as the turn did', async () => {
    const need = { id: 'tone', name: 'Tone', values: phValues(['dark', 'bright', 'Hunger']) };
    const option: WorldOption = { ...lit(true), onPins: [{ placeholderId: 'tone', value: 'Hunger' }], onModifiers: undefined };
    await playTurn({
      ...worldOf([script('w', 'after', FLIP)], true, { placeholders: [need], options: [option] }),
      stats: [number('health', 'Health', 500), number('hunger', TONE, 10)],
    });
    expect(valueOf('health')).toBe(495);
    await game.rerollStats();
    expect(valueOf('health')).toBe(495);
  });
});

describe('a choices re-roll of a turn that wrote a World Option', () => {
  it.each(choiceRows)('offers what the turn offered: $name', async ({ scripts, over, tool, on }) => {
    await playTurn(worldOf(scripts, on, over), tool);
    const turn = landed();
    expect(turn.choices).toHaveLength(3);
    for (let again = 0; again < 2; again += 1) {
      await game.rerollChoices();
      expect(landed()).toEqual(turn);
    }
  });
});

// The casts below build partial fixtures: a turn reads only these fields.
const onCall = (code: string) => ({ tools: [{ ...scriptWorldTool('dim', 'dim', code, 'call'), offeredTo: ['narration'] as const }] } as unknown as Partial<World>);
const SET = 'options.Lit = true;';
const runs = number('runs', 'Runs', 0);
const withRuns = (over: Partial<World> = {}): Partial<World> => ({ stats: [...worldOf([], false).stats, runs], ...over });

describe('an Option a Script sets', () => {
  it.each<{ name: string; scripts: Script[]; over?: Partial<World>; tool?: string }>([
    { name: 'At Game Start', scripts: [script('w', 'start', SET)] },
    { name: 'Before the AI', scripts: [script('w', 'before', SET)] },
    { name: 'On Call', scripts: [], over: onCall(SET), tool: 'dim' },
    { name: 'During AI Output', scripts: [script('w', 'output', SET)] },
  ])('reads as set in After the AI, from $name', async ({ scripts, over, tool }) => {
    await playTurn(worldOf([...scripts, read], false, over), tool);
    expect(game.state().choices.at(-1)).toMatch(/^On bright /);
  });

  it('reads as set in During AI Output, after an On Call Tool set it', async () => {
    const seen = script('o', 'output', 'stats.Runs.value = options.Lit ? 1 : 2;');
    await playTurn(worldOf([seen], false, withRuns(onCall(SET))), 'dim');
    expect(valueOf('runs')).toBe(1);
  });

  it('reaches a narration prompt built before a Planning Tool wrote it and nothing else', async () => {
    // No trait or stat row follows the Option, so the Tool's one write is the Option itself.
    const plain = { traits: [], options: [{ ...lit(false), onModifiers: undefined }] };
    const tools = [{ ...scriptWorldTool('dim', 'dim', SET, 'call'), offeredTo: ['thinking' as const] }];
    await playTurn(worldOf([], false, { ...plain, tools }), 'dim', { thinkingMode: 'precall' });
    expect(game.bodies('narration').find((body) => body.includes('narrator stage'))).toContain('A bright golem.');
  });

  it('keeps on the trait Before the AI turned on with it, with one switch run', async () => {
    const counted: Trait = { ...glow, scripts: [script('sw', 'switch', 'stats.Runs.value += 1;')] };
    const scripts = [script('w', 'before', `${SET} traits.Glow.enabled = true;`)];
    await playTurn(worldOf(scripts, false, withRuns({ traits: [counted] })));
    expect(game.state().globalTraits.map((t) => t.id)).toEqual(['glow']);
    expect(game.state().disabledTraitIds).toEqual([]);
    expect(valueOf('runs')).toBe(1);
  });

  const skilled = {
    skills: [{ id: 'mend', name: 'Mend', description: '', target: 'one', rows: [], requires: [{ all: [{ kind: 'option', id: 'lit' }] }] }],
    entities: [{ ...golem, skills: ['mend'] }],
  } as unknown as Partial<World>;

  it.each([
    { name: 'set Before the AI', scripts: [script('w', 'before', SET)], description: 'A bright golem.', skill: true },
    { name: 'left unset', scripts: [], description: 'A dark golem.', skill: false },
  ])('reaches the narration prompt, its pin and a Skill result: $name', async ({ scripts, description, skill }) => {
    await playTurn(worldOf(scripts, false, skilled));
    const [body] = game.bodies('narration');
    expect(body).toContain(description);
    expect(body.includes('- Mend: would hit.')).toBe(skill);
  });
});

/** Regenerate Choices lays the turn's saved writes on again, so an item or Option write still opens its gate. */
describe('a gate a Script write opened', () => {
  const gemItem: Item = { id: 'gem', name: 'Gem', modifiers: [], equipRequires: [] };
  const rows = [
    { kind: 'Option', condition: { kind: 'option', id: 'lit' }, write: SET },
    { kind: 'item', condition: { kind: 'item', id: 'gem', owner: { kind: 'entity', id: 'golem' }, status: 'owned' }, write: 'items.Gem.give(entities.Golem);' },
  ] as const;
  const writers = ['Before the AI', 'On Call', 'During AI Output'] as const;
  it.each(rows.flatMap((row) => writers.map((writer) => ({ ...row, writer }))))(
    'stays open for Regenerate Choices: an $kind write from $writer', async ({ condition, write, writer }) => {
      const requires = [{ all: [condition] }];
      const target = { id: 'target', name: 'Target', modifiers: [], requires } as unknown as Trait;
      const scripts = [
        ...(writer === 'On Call' ? [] : [script('w', writer === 'Before the AI' ? 'before' : 'output', write)]),
        script('r', 'after', 'turn.choices.push(traits.Target.available ? "open" : "shut");'),
      ];
      const over: Partial<World> = { traits: [target], items: [gemItem], ...(writer === 'On Call' && onCall(write)) };
      await playTurn(worldOf(scripts, false, over), writer === 'On Call' ? 'dim' : undefined);
      expect(game.state().choices.at(-1)).toBe('open');
      for (let again = 0; again < 2; again += 1) {
        await game.rerollChoices();
        expect(game.state().choices.at(-1)).toBe('open');
      }
    },
  );
});

describe('a stopped stat re-roll', () => {
  it('leaves the Options as the turn left them', async () => {
    await playTurn(worldOf([script('w', 'after', FLIP)], false));
    expect(game.state().worldOptionValues.lit).toBe(true);
    holdStats = true;
    game.actions.handleRegenerateStats();
    await waitSoon(() => expect(game.calls('stats')).toBe(2));
    game.actions.abortGeneration();
    await game.settled();
    expect(game.state().worldOptionValues.lit).toBe(true);
  });
});
