import { describe, expect, it, vi } from 'vitest';
import { inventoryHandlers, itemEditHandler, personaHandler, statEditHandler, type InventoryOpPort } from '@/lib/actionListHandlers';
import { personaKey } from '@/lib/personaPick';
import { applyInventoryOps, type InventoryOp } from '@/lib/inventory';
import { createActionListRunner } from '@/lib/actionListRunner';
import { fakeRunnerPort } from '@/lib/actionListRunnerFakePort';
import type { ListedActionFacts } from '@/lib/actionList';
import type { EntityStatValues, GameState, Item, ItemInstance, PersonaRef, PlayerStat, RuntimeItem } from '@/types';

const stat = (id: string, value: number): PlayerStat => ({ id, name: id, type: 'number', description: '', min: 0, max: 100, value, regen: 0, descriptors: [] });

/** Both handlers on one Runner, over a game that holds its own values. */
/** `stale` reads answer the values from before any commit, as a render closure does until it renders. */
function setup({ stale = false } = {}) {
  let globals = [stat('calm', 50)];
  let entities: EntityStatValues = { ash: [stat('nerve', 40)] };
  let items: RuntimeItem[] = [{ id: 'glove', name: 'Glove', description: 'Old.' }];
  const rendered = { globals, entities };
  const revertPage = vi.fn();
  const undone = vi.fn();
  const commitGlobal = vi.fn((next: PlayerStat[]) => { globals = next; });
  const commitEntity = vi.fn((ownerId: string, statId: string, value: number) => {
    entities = { ...entities, [ownerId]: entities[ownerId].map((s) => (s.id === statId ? { ...s, value } : s)) };
  });
  const fake = fakeRunnerPort();
  fake.handlers.stat = statEditHandler({
    globalStats: () => (stale ? rendered.globals : globals), entityStats: () => (stale ? rendered.entities : entities), commitGlobal, commitEntity, revertPage });
  fake.handlers.edit = itemEditHandler({
    items: () => items,
    replace: (next) => { items = items.map((r) => (r.id === next.id ? next : r)); },
    undone,
  });
  const runner = createActionListRunner(() => fake.port);
  for (const id of ['s1', 's2', 's3']) fake.states[id] = {} as GameState;
  const listed = () => fake.list().map((entry) => entry.facts);
  return {
    runner, fake, listed, revertPage, undone, commitGlobal, commitEntity,
    /** A re-roll moving Calm under the list. */
    setCalm: (value: number) => { globals = [stat('calm', value)]; },
    calm: () => globals[0].value, nerve: () => entities.ash[0].value, items: () => items,
  };
}

const calmTo = (from: number, to: number): ListedActionFacts => ({ kind: 'stat', stat: { id: 'calm', name: 'Calm' }, from, to });
const nerveTo = (from: number, to: number): ListedActionFacts =>
  ({ kind: 'stat', stat: { id: 'nerve', name: 'Nerve' }, owner: { id: 'ash', name: 'Ash' }, from, to });
const describeGlove = (from: string, to: string, key = 'runtime:glove'): ListedActionFacts =>
  ({ kind: 'edit', item: { key, name: 'Glove' }, description: { from, to } });

describe('a stat edit', () => {
  it('lists the held value as `from`, whatever the control showed', () => {
    const game = setup();
    expect(game.runner.act(calmTo(11, 70))).toBe('landed');
    expect(game.calm()).toBe(70);
    expect(game.listed()).toEqual([calmTo(50, 70)]);
    expect(game.runner.act(nerveTo(11, 65))).toBe('landed');
    expect(game.nerve()).toBe(65);
    expect(game.listed().at(-1)).toEqual(nerveTo(40, 65));
  });

  it('merges back-to-back edits into one entry from the first value', () => {
    const game = setup();
    game.runner.act(calmTo(50, 60));
    game.runner.act(calmTo(60, 70));
    expect(game.listed()).toEqual([calmTo(50, 70)]);
  });

  it('lists nothing for the value it already holds', () => {
    const game = setup();
    game.runner.act(calmTo(50, 50));
    game.runner.act(nerveTo(40, 40));
    expect(game.listed()).toEqual([]);
  });

  it('commits every step of a burst, though the held values are a render behind', () => {
    const game = setup({ stale: true });
    game.runner.act(calmTo(50, 70));
    game.runner.act(calmTo(70, 50));
    game.runner.act(nerveTo(40, 65));
    game.runner.act(nerveTo(65, 40));
    expect(game.calm()).toBe(50);
    expect(game.nerve()).toBe(40);
  });

  it('is unlanded for a stat no one holds', () => {
    const game = setup();
    expect(game.runner.act({ kind: 'stat', stat: { id: 'gone', name: 'Gone' }, from: 1, to: 2 })).toBe('unlanded');
    expect(game.runner.act({ kind: 'stat', stat: { id: 'nerve', name: 'Nerve' }, owner: { id: 'gone', name: 'Gone' }, from: 1, to: 2 })).toBe('unlanded');
    expect(game.listed()).toEqual([]);
  });

  it('reverts the page on undo, for a global and an entity stat', () => {
    const game = setup();
    game.runner.act(calmTo(50, 70));
    game.listed();
    game.runner.undo();
    expect(game.revertPage).toHaveBeenLastCalledWith(null, 'calm', 50);
    game.listed();
    game.runner.act(nerveTo(40, 65));
    game.listed();
    game.runner.undo();
    expect(game.revertPage).toHaveBeenLastCalledWith('ash', 'nerve', 40);
  });

  it('re-lands a stat already at its target with no commit, and keeps its entry (Q21)', async () => {
    const game = setup();
    game.runner.act(calmTo(50, 70));
    game.runner.act(nerveTo(40, 65));
    game.listed();
    game.commitGlobal.mockClear();
    game.commitEntity.mockClear();
    await game.runner.reland(new AbortController().signal);
    expect(game.commitGlobal).not.toHaveBeenCalled();
    expect(game.commitEntity).not.toHaveBeenCalled();
    expect(game.listed()).toEqual([calmTo(70, 70), nerveTo(65, 65)]);
  });

  it('re-lands a stat the re-roll moved from the held value', async () => {
    const game = setup();
    game.runner.act(calmTo(50, 70));
    game.listed();
    game.setCalm(55);
    await game.runner.reland(new AbortController().signal);
    expect(game.calm()).toBe(70);
    expect(game.listed()).toEqual([calmTo(55, 70)]);
  });
});

describe('an item edit', () => {
  it('sets the fields and merges back-to-back edits of one item', () => {
    const game = setup();
    expect(game.runner.act(describeGlove('Old.', 'Mid.'))).toBe('landed');
    game.runner.act(describeGlove('Mid.', 'New.'));
    expect(game.items()[0].description).toBe('New.');
    expect(game.listed()).toEqual([describeGlove('Old.', 'New.')]);
  });

  it('is unlanded for an item the game no longer has', () => {
    const game = setup();
    expect(game.runner.act(describeGlove('Old.', 'New.', 'runtime:gone'))).toBe('unlanded');
    expect(game.listed()).toEqual([]);
  });

  it('hands the undone edit to the redo list', () => {
    const game = setup();
    game.runner.act(describeGlove('Old.', 'New.'));
    game.listed();
    game.runner.undo();
    expect(game.undone).toHaveBeenCalledWith(describeGlove('Old.', 'New.'));
  });
});

const goods: Item[] = [
  { id: 'coin', name: 'Coin', modifiers: [], equipRequires: [] },
  // Scripted with no Uses: a use changes no Item Instance.
  { id: 'horn', name: 'Horn', modifiers: [], equipRequires: [], scripts: [{ id: 's', timing: 'used', code: '' }] },
];
const held = (id: string, itemId: string, quantity = 1): ItemInstance =>
  ({ id, item: { kind: 'item', itemId }, where: { kind: 'you' }, quantity, visibility: 'visible' });
const horn = { key: 'item:horn', name: 'Horn' };
const coin = { key: 'item:coin', name: 'Coin' };
const useHorn = { kind: 'use', item: horn, instanceId: 'h', op: { kind: 'use', instanceId: 'h' } } as const;

/** The inventory handler on a Runner, over the real validator and a game that holds its own Item Instances. */
function inventory(start: ItemInstance[]) {
  let instances = start;
  let ids = 0;
  const applied: InventoryOp[] = [];
  const port: InventoryOpPort = {
    instances: () => instances,
    apply: (from, ops) => {
      applied.push(...ops);
      return applyInventoryOps(from, ops, { world: { items: goods }, source: 'panel', newId: () => `n${(ids += 1)}`, runtimeItems: [] });
    },
    commit: vi.fn(async (result) => { instances = result.instances; }),
    log: vi.fn(),
  };
  const fake = fakeRunnerPort();
  Object.assign(fake.handlers, inventoryHandlers(port));
  const runner = createActionListRunner(() => fake.port);
  return { runner, fake, port, applied, entries: () => fake.list(), instances: () => instances };
}
/** Lets the Runner's run callbacks fire. */
const settled = () => new Promise((resolve) => { setTimeout(resolve, 0); });

describe('an inventory op', () => {
  it('runs the panel’s exact op, and lists its facts without it', () => {
    const game = inventory([held('a', 'coin', 2), held('b', 'coin', 3)]);
    const op = { kind: 'lose', instanceId: 'b', quantity: 1 } as const;
    expect(game.runner.act({ kind: 'delete', item: coin, quantity: 1, place: 'yard', op })).toBe('landed');
    expect(game.applied).toEqual([op]);
    expect(game.entries().map((e) => e.facts)).toStrictEqual([{ kind: 'delete', item: coin, quantity: 1, place: 'yard' }]);
  });

  it('finds the op from the facts when none rides in, as a re-land does', () => {
    const game = inventory([held('a', 'coin', 2)]);
    game.runner.act({ kind: 'drop', item: coin, quantity: 2, place: 'yard' });
    expect(game.applied).toEqual([{ kind: 'transfer', instanceId: 'a', to: { kind: 'location', id: 'yard' }, quantity: 2 }]);
  });

  it('lists a use that changes no Item Instance, and collapses its repeats', async () => {
    const game = inventory([held('h', 'horn')]);
    expect(game.runner.act(useHorn)).toBe('landed');
    await settled();
    game.entries();
    expect(game.runner.act(useHorn)).toBe('landed');
    expect(game.instances()).toEqual([held('h', 'horn')]);
    expect(game.entries().map((e) => e.count)).toEqual([2]);
  });

  it('commits under the busy count', () => {
    const game = inventory([held('h', 'horn')]);
    game.runner.act(useHorn);
    expect(game.port.commit).toHaveBeenCalled();
    expect(game.runner.busy()).toBe(true);
  });

  it('is unlanded for a skipped op, which logs its line and commits nothing', () => {
    const game = inventory([held('c', 'coin')]);
    const facts = { kind: 'equip', item: coin, instanceId: 'c' } as const;
    expect(game.runner.act({ ...facts, op: { kind: 'equip', instanceId: 'c' } })).toBe('unlanded');
    expect(game.port.log).toHaveBeenCalledWith([expect.any(String)]);
    expect(game.port.commit).not.toHaveBeenCalled();
    expect(game.entries()).toEqual([]);
  });

  it('logs no skip line for a re-land, whose drop the re-land logs', () => {
    const game = inventory([held('c', 'coin')]);
    expect(game.runner.act({ kind: 'equip', item: coin, instanceId: 'c' })).toBe('unlanded');
    expect(game.port.log).not.toHaveBeenCalled();
  });

  it('runs nothing when it reverses the newest entry', async () => {
    const game = inventory([held('c', 'coin')]);
    const yard = { kind: 'location', id: 'yard' } as const;
    game.runner.act({ kind: 'drop', item: coin, quantity: 1, place: 'yard', op: { kind: 'transfer', instanceId: 'c', to: yard, quantity: 1 } });
    await settled();
    game.entries();
    const op = { kind: 'transfer', instanceId: 'c', to: { kind: 'you' }, quantity: 1 } as const;
    expect(game.runner.act({ kind: 'pickup', item: coin, quantity: 1, place: 'yard', op })).toBe('reversed');
    expect(game.applied).toHaveLength(1);
    expect(game.fake.calls).toContain('restore:s1');
    expect(game.entries()).toEqual([]);
  });
});

describe('a persona change', () => {
  const ASH: PersonaRef = { source: 'world', entityId: 'ash' };
  const MIRA: PersonaRef = { source: 'world', entityId: 'mira' };
  const WREN: PersonaRef = { source: 'library', entityId: 'wren' };
  const NAMES: Record<string, string> = { ash: 'Ash', mira: 'Mira', wren: 'Wren' };
  const nameOf = (ref: PersonaRef) => (ref.source === 'none' ? null : NAMES[ref.entityId]);
  const change = (from: PersonaRef, to: PersonaRef) => ({
    kind: 'persona' as const, from: { id: personaKey(from), name: nameOf(from) }, to: { id: personaKey(to), name: nameOf(to) }, ref: to,
  });
  const settle = () => new Promise((resolve) => { setTimeout(resolve, 0); });

  /** A game whose snapshot is the persona it holds; the settle's runs end when `finish` is called. */
  function setup() {
    let persona = ASH;
    let finish = () => {};
    const settles = vi.fn((_ref: PersonaRef, _name: string | null, _from: string, _seeded?: readonly string[] | null, _asBefore?: boolean) =>
      new Promise<void>((resolve) => { finish = resolve; }));
    const clearRedos = vi.fn();
    const fake = fakeRunnerPort();
    const set = vi.fn((ref: PersonaRef) => { persona = ref; });
    const refOf = (snapshot: string) => [ASH, MIRA, WREN].find((ref) => personaKey(ref) === snapshot) ?? null;
    fake.port.takeSnapshot = (held) => personaKey(held === undefined ? persona : held ?? { source: 'none' });
    fake.port.personaOf = refOf;
    fake.port.livePersona = () => persona;
    for (const ref of [ASH, MIRA, WREN]) fake.states[personaKey(ref)] = {} as GameState;
    fake.port.restoreSnapshot = (snapshot) => { persona = [ASH, MIRA, WREN].find((ref) => personaKey(ref) === snapshot) ?? persona; };
    fake.handlers.persona = personaHandler({
      world: () => `world under ${personaKey(persona)}`, set, settle: settles, clearRedos,
      worldBefore: (snapshot) => ({ from: `world under ${snapshot}`, seeded: [`seeded at ${snapshot}`] }),
    });
    const runner = createActionListRunner(() => fake.port);
    return { runner, fake, settles, clearRedos, set, persona: () => persona, finish: () => finish() };
  }

  it('snapshots the old persona, then sets the new one and settles it from the old world', async () => {
    const game = setup();
    expect(game.runner.act(change(ASH, MIRA))).toBe('landed');
    expect(game.fake.list()[0].snapshots).toEqual([personaKey(ASH)]);
    expect(game.persona()).toEqual(MIRA);
    // A world persona settles in the same tick, reading as it stood before the move.
    expect(game.settles).toHaveBeenCalledWith(MIRA, 'Mira', `world under ${personaKey(ASH)}`, undefined, true);
    expect(game.runner.busy()).toBe(true);
    game.finish();
    await settle();
    expect(game.runner.busy()).toBe(false);
  });

  it('lists the facts without the reference', () => {
    const game = setup();
    game.runner.act(change(ASH, MIRA));
    expect(game.fake.list()[0].facts).not.toHaveProperty('ref');
  });

  it('clears the item redos on a new persona, and keeps them on a reverse', async () => {
    const game = setup();
    game.runner.act(change(ASH, MIRA));
    expect(game.clearRedos).toHaveBeenCalledTimes(1);
    game.finish();
    await settle();
    game.fake.list();
    expect(game.runner.act(change(MIRA, ASH))).toBe('reversed');
    expect(game.clearRedos).toHaveBeenCalledTimes(1);
    expect(game.persona()).toEqual(ASH);
  });

  it('waits for a library persona: busy until it loads, then settles from the old world', async () => {
    const game = setup();
    let notes = 0;
    game.runner.subscribe(() => { notes += 1; });
    expect(game.runner.act(change(ASH, WREN))).toBe('landed');
    expect(game.persona()).toEqual(WREN);
    expect(game.fake.list()).toHaveLength(1);
    expect(game.settles).not.toHaveBeenCalled();
    expect(game.runner.busy()).toBe(true);
    expect(game.runner.act(change(WREN, MIRA))).toBe('refused');
    expect(game.runner.undo()).toBeNull();

    game.runner.personaLoaded(personaKey(MIRA));
    expect(game.settles).not.toHaveBeenCalled();
    game.runner.personaLoaded(personaKey(WREN));
    expect(game.settles).toHaveBeenCalledWith(WREN, 'Wren', `world under ${personaKey(ASH)}`);
    expect(game.runner.busy()).toBe(true);
    game.finish();
    await settle();
    expect(game.runner.busy()).toBe(false);
    expect(notes).toBe(2);
  });

  it('settles once for a library persona that loads again', () => {
    const game = setup();
    game.runner.act(change(ASH, WREN));
    game.runner.personaLoaded(personaKey(WREN));
    game.runner.personaLoaded(personaKey(WREN));
    expect(game.settles).toHaveBeenCalledTimes(1);
  });

  it('settles nothing when the view leaves during the wait', () => {
    const game = setup();
    game.runner.act(change(ASH, WREN));
    game.runner.dispose();
    game.runner.personaLoaded(personaKey(WREN));
    expect(game.settles).not.toHaveBeenCalled();
  });

  it('re-lands from the state before the entry onto the persona after it, with no set, no wait and no redo clear', async () => {
    const game = setup();
    game.runner.act(change(ASH, MIRA));
    game.finish();
    await settle();
    game.fake.list();
    game.set.mockClear();
    game.settles.mockClear();
    const done = game.runner.reland(new AbortController().signal);
    await settle();
    expect(game.settles).toHaveBeenCalledWith(MIRA, 'Mira', `world under ${personaKey(ASH)}`, [`seeded at ${personaKey(ASH)}`]);
    game.finish();
    await done;
    expect(game.set).not.toHaveBeenCalled();
    expect(game.clearRedos).toHaveBeenCalledTimes(1);
    const { ref: _ref, ...facts } = change(ASH, MIRA);
    expect(game.fake.list().map((entry) => entry.facts)).toEqual([facts]);
  });

  it('finishes re-landing a library persona that is no longer live, with no load to wait for', async () => {
    const game = setup();
    game.runner.act(change(ASH, WREN));
    game.runner.personaLoaded(personaKey(WREN));
    game.finish();
    await settle();
    game.fake.list();
    game.runner.act(change(WREN, MIRA));
    game.finish();
    await settle();
    game.fake.list();
    game.settles.mockImplementation(() => Promise.resolve());
    await game.runner.reland(new AbortController().signal);
    expect(game.runner.busy()).toBe(false);
    expect(game.settles).toHaveBeenCalledWith(WREN, 'Wren', `world under ${personaKey(ASH)}`, [`seeded at ${personaKey(ASH)}`]);
    expect(game.fake.list()).toHaveLength(2);
  });
});
