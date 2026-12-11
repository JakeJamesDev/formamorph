import { describe, expect, it } from 'vitest';
import type { RuntimeItem, Slot } from '@/types';
import { dueItemDescriptions, withItemDescription } from './describe';
import { editedSlotOf, editRuntimeItem, NO_ITEM_REDOS, setRuntimeItem, withUndoneEdit } from './edit';

const slots: Slot[] = [{ id: 'hand', name: 'Hand' }, { id: 'head', name: 'Head' }];
const glove = (over: Partial<RuntimeItem> = {}): RuntimeItem => ({ id: 'glove', name: 'Leather Glove', ...over });
const rule = (...slotIds: string[]) => ({ slotRule: { mode: 'either' as const, slotIds } });

describe('withUndoneEdit', () => {
  const item = { key: 'runtime:glove', name: 'Leather Glove' };
  it('keeps the target of each changed field, a cleared slot included, newest undo last', () => {
    const once = withUndoneEdit(NO_ITEM_REDOS, { kind: 'edit', item, slotIds: { from: ['hand'], to: [] } });
    expect(withUndoneEdit(once, { kind: 'edit', item, description: { from: 'Old.', to: '' }, slotIds: { from: [], to: ['head'] } }))
      .toEqual({ 'runtime:glove': [{ slotIds: [] }, { description: '', slotIds: ['head'] }] });
  });
});

describe('setRuntimeItem', () => {
  it('sets the target slots over a rule the form shows as the same slot', () => {
    // The form shows None for the first rule and Hand for the second.
    expect(setRuntimeItem(glove(rule('gone')), { slotIds: [] })).toEqual({ item: glove(), fields: { slotIds: { from: ['gone'], to: [] } } });
    expect(setRuntimeItem(glove(rule('hand', 'head')), { slotIds: ['hand'] })?.item).toEqual(glove(rule('hand')));
  });

  it('is null for an item already at the target', () => {
    expect(setRuntimeItem(glove({ description: 'Soft hide.', ...rule('hand') }), { description: 'Soft hide.', slotIds: ['hand'] })).toBeNull();
  });
});

describe('editRuntimeItem', () => {
  it('sets a trimmed description and one Either of slot, and says what changed', () => {
    expect(editRuntimeItem(glove(), { description: '  Soft hide. ', slotId: 'hand' }, slots)).toEqual({
      item: glove({ description: 'Soft hide.', ...rule('hand') }),
      fields: { description: { from: '', to: 'Soft hide.' }, slotIds: { from: [], to: ['hand'] } },
    });
  });

  it('clears both to an item with neither', () => {
    const edited = editRuntimeItem(glove({ description: 'Soft hide.', ...rule('hand') }), { description: ' ', slotId: null }, slots);
    expect(edited?.item).toEqual(glove());
    expect(edited?.item).not.toHaveProperty('description');
    expect(edited?.item).not.toHaveProperty('slotRule');
  });

  it('is null when nothing changes', () => {
    const item = glove({ description: 'Soft hide.', ...rule('hand') });
    expect(editRuntimeItem(item, {}, slots)).toBeNull();
    expect(editRuntimeItem(item, { description: 'Soft hide. ', slotId: 'hand' }, slots)).toBeNull();
    expect(editRuntimeItem(glove(), { slotId: null }, slots)).toBeNull();
  });

  it('shows the first slot the world has, and keeps a longer rule until another slot is picked', () => {
    const item = glove(rule('gone', 'head', 'hand'));
    expect(editedSlotOf(item, slots)).toBe('head');
    expect(editRuntimeItem(item, { description: 'New.', slotId: 'head' }, slots)?.item.slotRule).toEqual(item.slotRule);
    expect(editRuntimeItem(item, { slotId: 'hand' }, slots)).toEqual({
      item: glove(rule('hand')), fields: { slotIds: { from: ['gone', 'head', 'hand'], to: ['hand'] } },
    });
  });

  it('shows no slot for a rule whose slots are all gone, and keeps that rule', () => {
    const item = glove(rule('gone'));
    expect(editedSlotOf(item, slots)).toBeNull();
    expect(editRuntimeItem(item, { description: 'New.', slotId: null }, slots)?.item.slotRule).toEqual(item.slotRule);
  });

  it('keeps its description from the describer, and lets the describer fill one the player cleared', () => {
    const history = [{ role: 'assistant' as const, content: JSON.stringify({ narration: 'A glove lies here.', turnId: 't1', inventoryOps: [{ op: 'gain', item: 'Leather Glove' }] }) }];
    const written = [editRuntimeItem(glove(), { description: 'Mine.' }, slots)!.item];
    expect(dueItemDescriptions(history, written)).toEqual([]);
    expect(withItemDescription(written, 'glove', 'A glove.')).toBe(written);
    const cleared = [editRuntimeItem(written[0], { description: '' }, slots)!.item];
    expect(dueItemDescriptions(history, cleared).map((due) => due.runtimeItemId)).toEqual(['glove']);
    expect(withItemDescription(cleared, 'glove', 'A glove.')[0].description).toBe('A glove.');
  });
});
