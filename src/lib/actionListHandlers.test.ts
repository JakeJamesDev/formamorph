import { describe, expect, it, vi } from 'vitest';
import { itemEditHandler, statEditHandler } from '@/lib/actionListHandlers';
import { createActionListRunner } from '@/lib/actionListRunner';
import { fakeRunnerPort } from '@/lib/actionListRunnerFakePort';
import type { ListedActionFacts } from '@/lib/actionList';
import type { EntityStatValues, PlayerStat, RuntimeItem } from '@/types';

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
  // `listed` also renders the queued list writes, which the Runner's undo reads.
  const listed = () => fake.render().map((entry) => entry.facts);
  return {
    runner, listed, revertPage, undone, commitGlobal, commitEntity,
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
