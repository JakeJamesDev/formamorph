/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inPlayWorldAt } from '@/test/setupWorld';
import { blankItem } from '@/lib/items';
import { silentPrompts, type ScriptPromptHost } from '@/lib/scriptPrompts';
import type { Script, ScriptTiming, Skill } from '@/types';
import { buildLens } from './lens';
import { buildSkillBench, sessionAfterUse, startSkillBench, type SkillBenchPick, type SkillBenchWorld } from './skillBench';

/** What a use's scripts do in the Skills instrument, and what the next use builds on. */

const used = (code: string, timing: ScriptTiming = 'used'): Script => ({ id: `s-${timing}`, timing, code });
const skill = (over: Partial<Skill>): Skill => ({ id: 'mend', name: 'Mend', description: '', target: 'self', rows: [], ...over });
const vigor = { id: 'vigor', name: 'Vigor', type: 'number', description: '', value: 1, min: 0, max: 100, regen: 0, descriptors: [] };

/** Wren is the player's persona beside Bram on the Quay. */
const world = (one: Partial<Skill>, over: object = {}) => ({
  entities: [
    { id: 'wren', name: 'Wren', persona: true, locations: ['quay'], stats: [vigor], traits: [{ id: 'brave', name: 'Brave', modifiers: [] }], skills: ['mend'] },
    { id: 'bram', name: 'Bram', locations: ['quay'], stats: [vigor], traits: [], skills: ['mend'] },
  ],
  locations: [{ id: 'quay', name: 'Quay' }], stats: [], traits: [], traitGroups: [], placeholders: [], effects: [], items: [], skills: [skill(one)], ...over,
}) as unknown as SkillBenchWorld; // A world slice: the fold reads the rest as empty.

const start = (from: SkillBenchWorld) => {
  const lens = buildLens(from, { personaId: 'wren', locationId: 'quay' });
  return startSkillBench(inPlayWorldAt(from, lens.persona?.id ?? null), lens, 'seed');
};
const after = async (from: SkillBenchWorld, pick: SkillBenchPick = {}, times = 1, stopped = () => false) => {
  let session = start(from);
  for (let i = 0; i < times; i += 1) session = await sessionAfterUse(session, pick, { prompts: silentPrompts, stopped });
  return buildSkillBench(session, pick);
};

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe('a picked outcome', () => {
  const lunge = { successChance: 0, cooldown: 2, rows: [{ id: 'r', kind: 'stat', statId: 'vigor', facet: 'value', amount: 3 }] } as Partial<Skill>;

  it('decides the rows in place of the roll, and starts the cooldown', async () => {
    const hit = await after(world(lunge), { outcome: 'hit' });
    expect(hit.uses[0]).toMatchObject({ hit: true, changes: [{ lines: ['Mend: Vigor +3'] }] });
    expect(hit.uses[0].rolled).toBeUndefined();
    expect(hit.refusal).toContain('cooldown');
    const miss = await after(world({ ...lunge, successChance: 100 }), { outcome: 'miss' });
    expect(miss.uses[0]).toMatchObject({ hit: false, changes: [] });
    expect(miss.refusal).toContain('cooldown');
  });

  it('never lets a refused use through', async () => {
    expect((await after(world({ ...lunge, where: 'combat' }), { outcome: 'hit' })).uses).toEqual([]);
  });
});

describe('a use\u2019s script in the Bench', () => {
  it('reads the Skill, its user, the targets and the outcome, on a hit and on a miss', async () => {
    const code = `if (self.name !== "Mend" || args.by !== "story" || args.targets[0].name !== "Bram") throw new Error("read");
      owner.stats.Vigor.value += args.hit ? 10 : 1;`;
    const from = world({ target: 'one', scripts: [used(code)] });
    expect((await after(from, { targetId: 'bram', outcome: 'hit' })).userStats).toBe('Vigor 11/100');
    expect((await after(from, { targetId: 'bram', outcome: 'miss' })).userStats).toBe('Vigor 2/100');
    const byBram = await after(from, { userId: 'bram', targetId: 'bram', outcome: 'hit' });
    expect([byBram.userStats, byBram.uses[0].scripts]).toEqual(['Vigor 11/100', []]);
  });

  it('builds the next use on the stats it wrote', async () => {
    const data = await after(world({ scripts: [used('owner.stats.Vigor.value *= 2;')] }), {}, 3);
    expect(data.userStats).toBe('Vigor 8/100');
  });

  it('builds the next use on its traits, Effects and items', async () => {
    const code = `const kept = owner.traits.Brave.enabled && owner.effects.length === 1 && owner.items.length === 1;
      if (kept) owner.stats.Vigor.value = 50;
      else { owner.traits.Brave.enabled = true; effects.Blessed.apply(owner, 5); items.Coin.give(owner); }`;
    const from = world({ scripts: [used(code)] }, {
      effects: [{ id: 'blessed', name: 'Blessed', description: '', duration: { kind: 'time', hours: 1 }, modifiers: [] }],
      items: [blankItem('coin', 'Coin')],
    });
    expect((await after(from)).userStats).toBe('Vigor 1/100');
    expect((await after(from, {}, 2)).userStats).toBe('Vigor 50/100');
  });

  it('lists what the next use does not keep, and drops it', async () => {
    const data = await after(world({ scripts: [used('if (clock.minute === 0) clock.advance(90);')] }), {}, 2);
    expect(data.uses.map((use) => use.scripts.map((one) => one.unkept.length))).toEqual([[1], [1]]);
    expect(data.uses[0].scripts[0]).toMatchObject({ title: 'Mend · When Used', problems: [] });
  });

  it('lists a World Option it wrote, and one the world does not have', async () => {
    const code = 'if (!options.Hard) options.Hard = true; options.Tone = "Grim"; options.Typo = true;';
    const data = await after(world({ scripts: [used(code)] }, { options: [
      { id: 'hard', name: 'Hard', description: '', type: 'boolean', default: false },
      { id: 'tone', name: 'Tone', description: '', type: 'choice', default: 'v1', values: [{ id: 'v1', name: 'Warm', description: '' }, { id: 'v2', name: 'Grim', description: '' }] },
    ] }), {}, 2);
    expect(data.uses.map((use) => use.scripts[0].unkept)).toEqual([['options.Hard = true', 'options.Tone = "Grim"'], ['options.Hard = true', 'options.Tone = "Grim"']]);
    expect(data.uses[0].scripts[0].problems).toEqual([expect.stringContaining('options.Typo')]);
  });

  it('shows a script\u2019s error and keeps what the rows did', async () => {
    const rows = [{ id: 'r', kind: 'stat', statId: 'vigor', facet: 'value', amount: 3 }] as Skill['rows'];
    const data = await after(world({ rows, scripts: [used('owner.stats.Vigor.value = 90; throw new Error("oops");')] }));
    expect(data.uses[0].scripts).toEqual([{ title: 'Mend · When Used', unkept: [], problems: [expect.stringContaining('oops')] }]);
    expect(data.userStats).toBe('Vigor 4/100');
  });

  it('runs the item and trait scripts its writes set off', async () => {
    const coin = { ...blankItem('coin', 'Coin'), scripts: [used('owner.stats.Vigor.value += 10;', 'gained')] };
    const from = world({ scripts: [used('items.Coin.give(owner); owner.traits.Brave.enabled = true;')] }, { items: [coin] });
    (from.entities![0].traits![0] as { scripts?: Script[] }).scripts = [used('owner.stats.Vigor.value += 20;', 'switch')];
    const data = await after(from);
    expect(data.userStats).toBe('Vigor 31/100');
  });

  const drink = 'for (const one of owner.items) one.use();';
  it.each([
    ['a drink before it ends the Effect', `${drink} effects.Venom.remove(owner);`, 10, ['Venom started', 'Venom ended']],
    ['a drink after it ends the Effect', `effects.Venom.apply(owner); effects.Venom.remove(owner); ${drink}`, 11, ['Venom started', 'Venom ended', 'Venom started']],
  ])('lands and lists its item and Effect calls in order: %s', async (_name, code, vigorNow, lines) => {
    const vial = { ...blankItem('vial', 'Vial'), uses: 5, modifiers: [{ id: 'v', kind: 'effect', when: 'used', effectId: 'venom' }] };
    const from = world({ scripts: [used(`owner.stats.Vigor.value = 10 + owner.effects.length; ${code}`)] }, {
      items: [vial], effects: [{ id: 'venom', name: 'Venom', description: '', duration: { kind: 'permanent' }, modifiers: [] }],
      placements: [{ id: 'p', source: { kind: 'item', itemId: 'vial' }, where: { kind: 'entity', id: 'wren' }, quantity: 1, chance: 100 }],
    });
    const data = await after(from, {}, 2);
    // The second use's script reads what the first one left.
    expect(data.userStats).toBe(`Vigor ${vigorNow}/100`);
    expect(data.uses[1].changes.flatMap((one) => one.lines)).toEqual(['Mend: Vigor +9', ...lines]);
  });

  it('waits for a question that a trait switched on by a given item asks', async () => {
    const coin = { ...blankItem('coin', 'Coin'), modifiers: [{ id: 'm', kind: 'trait', traitId: 'brave', when: 'owned' }] };
    const from = world({ scripts: [used('items.Coin.give(owner);')] }, { items: [coin] });
    (from.entities![0].traits![0] as { scripts?: Script[] }).scripts = [used('if (!player.confirm("Brave?")) owner.stats.Vigor.value += 20;', 'switch')];
    const prompts: ScriptPromptHost = { prompt: async (request) => { await new Promise((done) => setTimeout(done, 20)); return silentPrompts.prompt(request); } };
    const session = await sessionAfterUse(start(from), {}, { prompts, stopped: () => false });
    expect(buildSkillBench(session, {}).userStats).toBe('Vigor 21/100');
  });

  it('lands nothing once the instrument stops waiting', async () => {
    expect((await after(world({ scripts: [used('owner.stats.Vigor.value = 90;')] }), {}, 1, () => true)).userStats).toBe('Vigor 1/100');
  });
});
