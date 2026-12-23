/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engines loading through their filesystem paths.)
 */
// The prelude diet's coverage test over one of each surface: every case gives the same result, error text and stack
// line numbers included, with the diet as without it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BASE, gold, health, money, rage, rook, stock } from '@/test/parityWorld';
import { executeStatCode, type SandboxEffect, type SandboxMedia, type SandboxMemory, type StatCodeResult, type StatCodeRunOptions } from './statCodeExecutor';
import { dietSettings, PRELUDE_REACH, type DroppableGroup } from './preludeDiet';
import type { ScriptMoneyState } from './scriptMoney';
import type { Currency, Stat, WorldOption } from '@/types';

const poisoned: SandboxEffect = { id: 'fx-poison', name: 'Poisoned', description: 'Venom.', tags: ['poison'] };
const blessed: SandboxEffect = { id: 'fx-bless', name: 'Blessed', description: '', tags: [] };
const media: SandboxMedia = {
  entries: [{ id: 'm-calm', name: 'Calm', kind: 'image' }, { id: 'm-rain', name: 'Rain', kind: 'sound' }],
  overrides: {},
  defaults: () => ({ entities: { rook: { image: 'm-calm' } }, locations: { dock: { ambience: 'm-rain' } } }),
  instances: {},
};
const memory = (id: string, turn: number, fields: Partial<SandboxMemory> = {}): SandboxMemory => ({
  id, turn, timestamp: turn * 6, day: 1, daypart: 'morning', text: `Memory ${id}.`,
  custom: false, kept: true, inContext: false, pinned: false, forgotten: false, ...fields,
});
const lit: WorldOption = { id: 'lit', name: 'Lit', type: 'boolean', shownToPlayer: false, midGame: false, default: false };

/** The parity world with Effects, media, memories, an opening and an option on top. */
const WORLD: StatCodeRunOptions = {
  ...BASE,
  effects: [poisoned, blessed],
  heldEffects: { 'entity:rook': [{ name: 'Poisoned', tags: ['poison'], hoursLeft: 2, copies: 1 }], you: [] },
  skills: [{ id: 'sk-mend', name: 'Mend', description: 'Closes a wound.' }],
  heldSkills: () => ({ 'entity:rook': [{ name: 'Mend', usable: false, hoursLeft: 3 }] }),
  media,
  memories: [memory('t1', 1), memory('t2', 2, { pinned: true })],
  opening: { id: 'o-dock', name: 'Dock', kind: 'narration', self: false, time: null, weather: null, text: 'Wet planks.', owner: { category: 'entity', id: 'rook' } },
  worldOptions: [lit],
  choicesWritable: true,
  discovered: [],
  turn: { action: 'Look', number: 3, narration: 'The tide turns.', choices: ['Wait'] },
};

interface Case {
  name: string;
  code: string;
  /** The run's own stat; a world script's run without it. */
  self?: Stat;
  over?: Partial<StatCodeRunOptions>;
  /** A case that fails on purpose, in both programs. */
  fails?: true;
  /** The money ledger each run starts fresh from, when the case pays. */
  ledger?: () => ScriptMoneyState;
}

const MARKS: Currency = { id: 'marks', name: 'Marks', backing: { kind: 'stat', statId: gold.id } };
/** A ledger whose Marks are the global Gold stat. */
const marks = (): ScriptMoneyState => ({
  currencies: [MARKS], items: [], itemNames: [], slots: [], placements: [], instances: [], runtimeItems: [],
  stats: { globalStats: [{ ...gold, value: 7 }], entityStats: {} }, playedIds: ['mira'],
});

const world = (name: string, code: string, over?: Partial<StatCodeRunOptions>): Case => ({ name, code, over: { args: {}, ...over } });

const CASES: readonly Case[] = [
  // Every global read whole, so each of its getters runs.
  ...['placeholders', 'traits', 'entities', 'persona', 'locations', 'location', 'opening', 'dictionaries', 'items', 'currencies',
    'effects', 'skills', 'world', 'memories', 'clock', 'stats', 'self', 'turn', 'options', 'args', 'notes', 'typeof discover']
    .map((global) => world(`reads ${global}`, `return ${global};`)),
  world('reads owner', 'return owner;', { owner: rook }),
  // Enumerating one entry reaches the groups its getters call, with none of their names in the code.
  world('spreads an entity entry', 'return { ...entities.Rook };'),
  world('lists an entity entry by key', 'const out = {}; for (const key in persona) out[key] = typeof persona[key]; return out;'),
  world('stringifies the location', 'return JSON.stringify(location);'),
  world('reads nothing', 'return 1;'),
  // One write through each writer.
  world('writes a placeholder', "placeholders.Mood.value = 'tense';"),
  world('switches a trait', 'traits.Brave.enabled = false;'),
  world('switches an entity trait and writes its stat', 'entities.Rook.traits.Loyal.enabled = false; entities.Rook.stats.Rage.value = 20;'),
  world('switches a dictionary', 'dictionaries.Lore.enabled = false;'),
  world('moves and advances the clock', "location.move('Old Mill'); clock.advance(30);"),
  world('discovers and writes a memory', "discover('Cave', 'Dark.'); memories.append('A line.');"),
  world('gives an item', "items['Brass Lamp'].give(entities.Rook, 1);"),
  // A target named as text: the verb reaches the entry with no other global in the code.
  world('gives an item to a place by name', "items['Brass Lamp'].give('Old Mill');"),
  world('pays', "return currencies.Coin.pay(persona, 'Rook', 5);", { money: money() }),
  world('pays by name', "return currencies.Coin.pay('Mira', 'Rook', 1);", { money: money() }),
  world('applies an Effect by name', "effects.Blessed.apply('Rook');"),
  world('sets the music', "world.music = 'Rain';"),
  world('tells the player', "player.tell('Hi'); return 1;"),
  world('balances in a Tool', "return currencies.Credits.balance(persona);", { money: money(), readOnly: true }),
  world('applies and removes Effects', "effects.Blessed.apply(entities.Rook); entities.Rook.removeEffects('poison');"),
  world('sets an image', "entities.Rook.image = 'Calm';"),
  world('sets a Body', 'entities.Rook.body = null;'),
  world('meets', 'entities.Rook.meet();'),
  world('writes an option and the choices', "options.Lit = true; turn.choices = ['Go'];"),
  world('writes a stat and the notes', 'stats.Health.value = 5; notes = "x";'),
  // Code that reaches a global by a name the scan cannot read keeps the full program.
  world('evals', "return eval('typeof it' + 'ems');"),
  world('builds a Function', "return Function('return typeof eff' + 'ects')();"),
  world('reads globalThis', 'return Object.keys(globalThis).length;'),
  world('reads this', "return Object.keys(this).join(',');"),
  world('reaches the constructor', "return [].map.constructor('return typeof curr' + 'encies')();"),
  // Errors keep their text and stack lines.
  { ...world('throws from a reach', 'null.x;'), fails: true },
  { ...world('throws after a write', "stats.Health.value = 5; throw new Error('stop');"), fails: true },
  { ...world('throws from a dictionary', 'return dictionaries.Lore.nothing.here;'), fails: true },
  // The other run shapes.
  { name: 'an owner stat', code: 'self.value += 1; return owner.stats.Rage.value + stats.Health.value;', self: rage, over: { owner: rook } },
  { name: 'a stat with no owner', code: 'return self.value + 1;', self: health },
  world('a Tool reads an entity', 'return entities.Rook.name;', { readOnly: true }),
  world('a Tool reads stats only', 'return stats.Health.value;', { readOnly: true }),
  { name: 'During AI Output', code: 'narration.sentence = narration.sentence.toUpperCase();', self: health,
    over: { narration: { sentence: 'The door creaks.', full: 'The door creaks.', index: 0, sent: [], buffered: [] } } },
  world('an item event', 'return [self.name, args.quantity];', {
    args: undefined, itemEvent: { itemId: 'wand', timing: 'used', instanceId: 'c-wand', args: { quantity: 1 } },
  }),
  world('an item lost to a place', 'return args.to.name;', {
    args: undefined, itemEvent: { itemId: 'wand', timing: 'lost', instanceId: 'c-wand', args: { quantity: 1, to: { kind: 'location', id: 'mill' } } },
  }),
  world('an Effect script', 'return self.name;', { selfEffect: 'fx-poison' }),
  world('a Skill script', 'return [self.name, args.targets[0].name, args.hit];', {
    args: undefined, skillUse: { skillId: 'sk-mend', args: { by: 'story', targets: [{ kind: 'entity', id: 'rook' }], hit: true } },
  }),
  world('an opening at a location', 'return opening.owner.name;', { opening: { ...WORLD.opening!, owner: { category: 'location', id: 'mill' } } }),
  // The stat diet: a stat named in the code stays, and a reach the scan cannot read by name keeps them all.
  world('reads a stat by a quoted name', "return stats['Gold'].value;"),
  world('reads a stat through optional chaining', 'return stats?.Health?.value;'),
  world('walks the stats with for…in', 'const out = []; for (const name in stats) out.push(name + stats[name].value); return out.join();'),
  world('walks the stats with Object.keys', 'return Object.keys(stats).join();'),
  world('aliases the stats', 'const all = stats; return all.Gold.value;'),
  world('spreads the stats', 'return { ...stats }.Gold.value;'),
  world('reads a stat by a built name', "return stats['Go' + 'ld'].value;"),
  world('reads a stat through an escape', "return stats['\\u0047old'].value;"),
  world('asks whether a stat is there', "return 'Gold' in stats;"),
  world('writes a stat it never reads', 'stats.Gold.value = 3;'),
  world('pays a stat-backed Currency', "return currencies.Credits.pay('Mira', 'Rook', 5);", { money: money() }),
  {
    ...world('pays a Currency backed by a global stat it never names', "return currencies.Marks.pay(persona, 'Rook', 2);", {
      money: marks(), currencies: [...BASE.currencies ?? [], { id: 'marks', name: 'Marks', kind: 'stat' }],
    }),
    ledger: marks,
  },
  // A `/` the code-only pass misreads blanks real code, so a walk it hides still keeps every stat.
  world('walks the stats after a regular expression in an arrow', "return ['a'].filter((n) => /'/.test(n)).length + Object.keys(stats).length;"),
  world('walks the stats after a member named of', 'const loot = { of: 4 }; return loot.of / Object.keys(stats).length / 2;'),
  { name: 'an owner stat that reads only self', code: 'return self.value + 1;', self: rage, over: { owner: rook } },
  { name: 'an owner stat that writes another it never reads', code: 'owner.stats.Stock.value = 3; return self.value;', self: rage, over: { owner: rook } },
  world('returns the owner from a Tool', 'return owner;', { owner: rook, readOnly: true }),
  world('a trait switch', 'return trait.name + stats.Health.value;', {
    switchedTrait: { id: 't-brave', name: 'Brave', enabled: true, acquired: true, owner: '' },
  }),
];

/** One case's run with the diet on or off, each over a fresh money ledger. */
const runCase = async ({ code, self, over, ledger = money }: Case, diet: boolean): Promise<StatCodeResult> => {
  Object.assign(dietSettings, { diet, statDiet: diet });
  const options = { ...WORLD, ...over, ...(over?.money ? { money: ledger() } : {}) };
  return executeStatCode(code, [health, gold], self ?? null, options);
};

describe('the prelude diet', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    Object.assign(dietSettings, { diet: true, statDiet: true, drop: [], dropStats: [] });
    vi.restoreAllMocks();
  });

  it.each(CASES.map((testCase) => [testCase.name, testCase] as const))('gives the full program’s result: %s', async (_name, testCase) => {
    const full = await runCase(testCase, false);
    // A case that fails by accident would compare two failures and prove nothing.
    expect(full.error === null, `${full.error}`).toBe(!testCase.fails);
    expect(await runCase(testCase, true)).toEqual(full);
  });

  it('lands the writes of a stat the run never read', async () => {
    const byName = (name: string) => CASES.find((each) => each.name === name)!;
    expect((await runCase(byName('writes a stat it never reads'), true)).statWrites).toEqual([expect.objectContaining({ id: gold.id, value: 3 })]);
    expect((await runCase(byName('pays a Currency backed by a global stat it never names'), true)).statWrites)
      .toEqual([expect.objectContaining({ id: gold.id, value: 5 })]);
  });

  it('builds only the stats the run keeps, in both maps', async () => {
    // Each stat the host builds looks up its enabled flag, so the lookups name the stats built.
    const lookups = (seen: Set<string>): Readonly<Record<string, boolean>> =>
      new Proxy({}, { get: (_target, key) => { if (typeof key === 'string') seen.add(key); return undefined; } });
    const world = new Set<string>();
    const own = new Set<string>();
    const result = await executeStatCode('self.value += 1; return stats.Health.value;', [health, gold], rage,
      { ...WORLD, enabled: lookups(world), owner: { ...rook, stats: { stats: [rage, stock], enabled: lookups(own) } } });
    expect(result).toMatchObject({ error: null, value: 40 });
    expect([...world]).toEqual([health.id]);
    expect([...own]).toEqual([rage.id]);
  });

  it.each(Object.keys(PRELUDE_REACH) as DroppableGroup[])('fails the coverage when %s is dropped from a run that uses it', async (group) => {
    const changed: string[] = [];
    for (const testCase of CASES.filter((each) => PRELUDE_REACH[group].test(each.code))) {
      const full = await runCase(testCase, false);
      dietSettings.drop = [group];
      if (JSON.stringify(await runCase(testCase, true)) !== JSON.stringify(full)) changed.push(testCase.name);
      dietSettings.drop = [];
    }
    expect(changed.length).toBeGreaterThan(0);
  });

  it.each(['Health', 'Gold'])('fails the coverage when the stat %s is dropped from a run that reads it', async (name) => {
    const changed: string[] = [];
    for (const testCase of CASES.filter((each) => each.code.includes(name))) {
      const full = await runCase(testCase, false);
      dietSettings.dropStats = [name];
      if (JSON.stringify(await runCase(testCase, true)) !== JSON.stringify(full)) changed.push(testCase.name);
      dietSettings.dropStats = [];
    }
    expect(changed.length).toBeGreaterThan(0);
  });
});
