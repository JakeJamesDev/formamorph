/**
 * @vitest-environment node
 * (No DOM needed; node keeps the QuickJS WASM engine loading through its filesystem path.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeStatCode, type SandboxEffect, type SandboxEntity, type SandboxItem, type StatCodeRunOptions } from './statCodeExecutor';
import type { Stat } from '@/types';

const health: Stat = {
  id: 'h', name: 'Health', type: 'number', description: '', min: 0, max: 100, value: 10, regen: 0, descriptors: [],
};

const keeper: SandboxEntity = { id: 'e-keeper', name: 'Keeper', traits: [] };
const hero: SandboxEntity = { id: 'e-hero', name: 'Hero', traits: [] };

const poisoned: SandboxEffect = { id: 'fx-poison', name: 'Poisoned', description: 'Venom in the blood.', tags: ['poison'] };
const venom: SandboxEffect = { id: 'fx-venom', name: 'Spider Venom', description: '', tags: ['Poison', 'spider'] };
const blessed: SandboxEffect = { id: 'fx-bless', name: 'Blessed', description: '', tags: [] };

const vial: SandboxItem = {
  id: 'i-vial', name: 'Vial', instances: [
    { id: 'c-vial', where: { kind: 'you' }, quantity: 1, equipped: false, slot: '', occupies: [], allowed: [], hidden: false, uses: 1 },
  ],
};

const run = (code: string, over: Partial<StatCodeRunOptions> = {}) => executeStatCode(code, [health], null, {
  entities: [keeper, hero], persona: hero, effects: [poisoned, venom, blessed],
  heldEffects: {
    'entity:e-keeper': [{ name: 'Poisoned', tags: ['poison'], hoursLeft: 2, copies: 1 }, { name: 'Blessed', tags: [], hoursLeft: null, copies: 1 }],
    you: [{ name: 'Spider Venom', tags: ['Poison', 'spider'], hoursLeft: 0.5, copies: 3 }],
  },
  ...over,
});

describe('executeStatCode effects', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  it('reads an Effect entry by name', async () => {
    const res = await run(`
      const e = effects.Poisoned;
      if (e.id !== 'fx-poison' || e.category !== 'effect' || e.name !== 'Poisoned' || e.description !== 'Venom in the blood.') throw new Error('fields');
      if (e.tags.join() !== 'poison' || !Object.isFrozen(e.tags)) throw new Error('tags');
      if (effects["Spider Venom"].tags.length !== 2) throw new Error('spaced');
    `);
    expect(res.error).toBeNull();
  });

  it('reads the Effects a holder holds, on the persona and on an entity', async () => {
    const res = await run(`
      const k = entities.Keeper.effects;
      if (k.map((e) => e.name + ':' + e.hoursLeft + ':' + e.copies).join() !== 'Poisoned:2:1,Blessed:null:1') throw new Error('keeper ' + JSON.stringify(k));
      const p = persona.effects;
      if (p.length !== 1 || p[0].name !== 'Spider Venom' || p[0].copies !== 3 || p[0].tags.join() !== 'Poison,spider') throw new Error('persona');
      if (entities.Hero.effects !== persona.effects) throw new Error('played entity');
      if (entities.Nobody.effects.length !== 0) throw new Error('unknown');
    `);
    expect(res.error).toBeNull();
  });

  it('records apply, remove and removeEffects in call order, on the persona and on an entity', async () => {
    const res = await run(`
      effects.Poisoned.apply(entities.Keeper);
      effects.Poisoned.apply(persona, 1.5);
      effects.Blessed.apply("Keeper", 'permanent');
      effects.Blessed.remove(entities.Keeper);
      effects["Spider Venom"].remove(persona);
      entities.Keeper.removeEffects('poison');
      persona.removeEffects('Spider');
    `);
    expect(res.error).toBeNull();
    expect(res.worldWrites?.effects).toEqual([
      { kind: 'apply', effectId: 'fx-poison', holder: { kind: 'entity', id: 'e-keeper' }, itemCallsBefore: 0 },
      { kind: 'apply', effectId: 'fx-poison', holder: { kind: 'you' }, duration: { kind: 'time', hours: 1.5 }, itemCallsBefore: 0 },
      { kind: 'apply', effectId: 'fx-bless', holder: { kind: 'entity', id: 'e-keeper' }, duration: { kind: 'permanent' }, itemCallsBefore: 0 },
      { kind: 'remove', effectId: 'fx-bless', holder: { kind: 'entity', id: 'e-keeper' }, itemCallsBefore: 0 },
      { kind: 'remove', effectId: 'fx-venom', holder: { kind: 'you' }, itemCallsBefore: 0 },
      { kind: 'removeTag', tag: 'poison', holder: { kind: 'entity', id: 'e-keeper' }, itemCallsBefore: 0 },
      { kind: 'removeTag', tag: 'Spider', holder: { kind: 'you' }, itemCallsBefore: 0 },
    ]);
  });

  it('counts the item calls made before each Effect call, with every verb and a call that will not land', async () => {
    const res = await run(`
      effects.Blessed.remove(persona);
      const [one] = items.Vial.instances;
      one.use();
      effects.Poisoned.apply(persona);
      one.lose(9);
      items.Vial.give(persona);
      persona.removeEffects('poison');
      one.setUses(2);
    `, { items: [vial] });
    expect(res.error).toBeNull();
    expect(res.worldWrites?.inventory).toHaveLength(4);
    expect(res.worldWrites?.effects?.map((write) => [write.kind, write.itemCallsBefore])).toEqual([['remove', 0], ['apply', 1], ['removeTag', 3]]);
  });

  it('records apply with options: hours, power and a source, and Instant', async () => {
    const res = await run(`
      effects.Poisoned.apply(persona, { hours: 2, power: 1.5, from: entities.Keeper });
      effects.Poisoned.apply(persona, { power: 3, from: "Keeper" });
      effects.Blessed.apply(entities.Keeper, { hours: 'instant' });
      effects.Blessed.apply(entities.Keeper, 'instant');
      effects.Blessed.apply(entities.Keeper, {});
    `);
    expect(res.error).toBeNull();
    expect(res.worldWrites?.effects).toEqual([
      { kind: 'apply', effectId: 'fx-poison', holder: { kind: 'you' }, duration: { kind: 'time', hours: 2 }, power: 1.5, from: { kind: 'entity', id: 'e-keeper' }, itemCallsBefore: 0 },
      { kind: 'apply', effectId: 'fx-poison', holder: { kind: 'you' }, power: 3, from: { kind: 'entity', id: 'e-keeper' }, itemCallsBefore: 0 },
      { kind: 'apply', effectId: 'fx-bless', holder: { kind: 'entity', id: 'e-keeper' }, duration: { kind: 'instant' }, itemCallsBefore: 0 },
      { kind: 'apply', effectId: 'fx-bless', holder: { kind: 'entity', id: 'e-keeper' }, duration: { kind: 'instant' }, itemCallsBefore: 0 },
      { kind: 'apply', effectId: 'fx-bless', holder: { kind: 'entity', id: 'e-keeper' }, itemCallsBefore: 0 },
    ]);
  });

  it('never reads a write back within the run', async () => {
    const res = await run('effects.Blessed.apply(persona); entities.Keeper.removeEffects("poison");'
      + 'if (persona.effects.length !== 1 || entities.Keeper.effects.length !== 2) throw new Error("read back");');
    expect(res.error).toBeNull();
  });

  it.each([
    ['an unknown Effect', 'effects.Nope.apply(persona);', 'The world has no Effect named "Nope"'],
    ['an unknown holder', 'effects.Poisoned.apply("Ghost");', 'effects.Poisoned.apply needs an entity or the persona the game has, not "Ghost"'],
    ['an unknown entity', 'entities.Ghost.removeEffects("poison");', 'The game has no entity named "Ghost"'],
  ])('stops the script on %s', async (_case, code, error) => {
    const res = await run(code);
    expect(res.error).toContain(error);
    expect(res.worldWrites).toBeUndefined();
  });

  it.each([
    ['a duration of 0', 'effects.Poisoned.apply(persona, 0);', 'needs a number of hours above 0'],
    ['a power of 0', 'effects.Poisoned.apply(persona, { power: 0 });', 'effects.Poisoned.apply needs a power above 0'],
    ['a negative power', 'effects.Poisoned.apply(persona, { power: -2 });', 'needs a power above 0'],
    ['an unknown option', 'effects.Poisoned.apply(persona, { strength: 2 });', 'effects.Poisoned.apply takes hours, power and from, not strength'],
    ['an unknown source', 'effects.Poisoned.apply(persona, { from: "Ghost" });', 'effects.Poisoned.apply needs an entity or the persona the game has, not "Ghost"'],
    ['a blank tag', 'persona.removeEffects("  ");', 'persona.removeEffects needs a tag'],
  ])('throws on %s', async (_case, code, error) => {
    const res = await run(code);
    expect(res.error).toContain(error);
  });

  it('leaves the verbs out of a read-only run', async () => {
    const res = await run('const seen = [typeof effects.Poisoned.apply, typeof persona.removeEffects, effects.Poisoned.tags[0]].join();'
      + 'if (seen !== "undefined,undefined,poison") throw new Error(seen);', { readOnly: true });
    expect(res.error).toBeNull();
  });
});
