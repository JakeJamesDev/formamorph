import { describe, expect, it } from 'vitest';
import {
  addAction, cancelWaiting, clockOffsetOf, closeList, entryLine, mergingClockFrom, isActionSnapshot, listCounts, mapLiveSnapshots, mapSentSnapshots, queueSkill, recordSent, reopenSent, restoreLive, restoreSent,
  relandEntries, reversalOf, sendsEmptyBox, toggleHidden, toldActions, toldLines, undoNewest, type ActionList, type ItemEditFacts, type ListedActionFacts, type SkillFacts,
} from './actionList';

const potion = { key: 'item:potion', name: 'Healing Potion' };
const sword = { key: 'item:sword', name: 'Iron Sword' };
const arrow = { key: 'item:arrow', name: 'Arrow' };
const use: ListedActionFacts = { kind: 'use', item: potion, instanceId: 'p1' };
const equip: ListedActionFacts = { kind: 'equip', item: sword, instanceId: 's1', resultId: 's2' };
const unequip: ListedActionFacts = { kind: 'unequip', item: sword, instanceId: 's2', resultId: 's1' };
const drop = (quantity = 1, place = 'yard'): ListedActionFacts => ({ kind: 'drop', item: arrow, quantity, place });
const pickup = (quantity = 1, place = 'yard'): ListedActionFacts => ({ kind: 'pickup', item: arrow, quantity, place });
const give = (to = 'mara'): ListedActionFacts => ({ kind: 'give', item: potion, quantity: 1, to: { id: to, name: to === 'mara' ? 'Mara' : 'Bram' } });

/** Runs each action as the caller does: a reversal undoes, anything else adds with snapshot `s<i>`. */
function play(actions: readonly ListedActionFacts[], start: ActionList<string> = []) {
  let list = [...start];
  const restored: string[] = [];
  actions.forEach((facts, i) => {
    const reversal = reversalOf(list, facts);
    if (reversal) {
      list = reversal.list;
      restored.push(reversal.restore);
      return;
    }
    list = addAction(list, facts, `s${i}`, `e${i}`);
  });
  return { list, restored };
}
const lines = (list: ActionList<string>) => list.map(entryLine);

describe('the Action List', () => {
  it('adds each action as its own row, newest last, told to the AI', () => {
    const { list } = play([use, equip]);
    expect(lines(list)).toEqual(['Used Healing Potion', 'Equipped Iron Sword']);
    expect(list.every((e) => !e.hidden)).toBe(true);
  });

  it('collapses back-to-back repeats into one row, one snapshot per repeat', () => {
    const { list } = play([use, use, use]);
    expect(lines(list)).toEqual(['Used Healing Potion ×3']);
    expect(list[0].snapshots).toEqual(['s0', 's1', 's2']);
  });

  it('starts a new row when a different action breaks the run', () => {
    const { list } = play([use, use, equip, use]);
    expect(lines(list)).toEqual(['Used Healing Potion ×2', 'Equipped Iron Sword', 'Used Healing Potion']);
  });

  it('does not collapse a give to another target, a drop of another quantity, or an equip', () => {
    expect(lines(play([give('mara'), give('bram')]).list)).toEqual(['Gave Healing Potion to Mara', 'Gave Healing Potion to Bram']);
    expect(lines(play([drop(2), drop(1)]).list)).toEqual(['Dropped 2× Arrow', 'Dropped Arrow']);
    expect(lines(play([drop(1, 'yard'), drop(1, 'hall')]).list)).toEqual(['Dropped Arrow', 'Dropped Arrow']);
    const sword2: ListedActionFacts = { kind: 'equip', item: sword, instanceId: 's3', resultId: 's4' };
    expect(lines(play([equip, sword2]).list)).toEqual(['Equipped Iron Sword', 'Equipped Iron Sword']);
  });

  it('treats unequip of the instance the newest equip left as its undo', () => {
    const { list, restored } = play([use, equip, unequip]);
    expect(lines(list)).toEqual(['Used Healing Potion']);
    expect(restored).toEqual(['s1']);
  });

  it('treats equip of the row the newest unequip left as its undo', () => {
    const { list, restored } = play([unequip, { kind: 'equip', item: sword, instanceId: 's1', resultId: 's5' }]);
    expect(list).toEqual([]);
    expect(restored).toEqual(['s0']);
  });

  it('treats a pick up of the same item, quantity and place as the newest drop’s undo, and the reverse', () => {
    expect(play([drop(2), pickup(2)])).toMatchObject({ list: [], restored: ['s0'] });
    expect(play([pickup(1), drop(1)])).toMatchObject({ list: [], restored: ['s0'] });
  });

  it('adds a near reversal that differs in instance, quantity or place', () => {
    expect(lines(play([equip, { ...unequip, instanceId: 'other' } as ListedActionFacts]).list)).toHaveLength(2);
    expect(lines(play([drop(2), pickup(1)]).list)).toEqual(['Dropped 2× Arrow', 'Picked up Arrow']);
    expect(lines(play([drop(1, 'yard'), pickup(1, 'hall')]).list)).toHaveLength(2);
  });

  it('never undoes a reversal of an entry that is not the newest', () => {
    const { list, restored } = play([equip, use, unequip]);
    expect(lines(list)).toEqual(['Equipped Iron Sword', 'Used Healing Potion', 'Unequipped Iron Sword']);
    expect(restored).toEqual([]);
  });

  it('never treats a reversal of a collapsed row as its undo', () => {
    const { list, restored } = play([drop(), drop(), pickup()]);
    expect(lines(list)).toEqual(['Dropped Arrow ×2', 'Picked up Arrow']);
    expect(restored).toEqual([]);
  });

  it('undoes one repeat at a time, restoring that repeat’s snapshot', () => {
    let list = play([equip, use, use, use]).list;
    const steps: string[] = [];
    for (let undo = undoNewest(list); undo; undo = undoNewest(list)) {
      steps.push(undo.restore);
      list = undo.list;
    }
    expect(steps).toEqual(['s3', 's2', 's1', 's0']);
    expect(undoNewest(list)).toBeNull();
  });

  it('shows the remaining count after one undo of a collapsed row', () => {
    const undo = undoNewest(play([use, use, use]).list);
    expect(undo && lines(undo.list)).toEqual(['Used Healing Potion ×2']);
  });

  it('hides and shows an entry, and counts shown and hidden rows', () => {
    const { list } = play([use, equip, give()]);
    const hidden = toggleHidden(list, list[1].id);
    expect(hidden.map((e) => e.hidden)).toEqual([false, true, false]);
    expect(listCounts(hidden)).toEqual({ shown: 2, hidden: 1 });
    expect(toggleHidden(hidden, list[1].id).map((e) => e.hidden)).toEqual([false, false, false]);
  });

  it('keeps a hidden row hidden when it collapses another repeat', () => {
    const { list } = play([use]);
    const repeated = addAction(toggleHidden(list, list[0].id), use, 'later', 'x');
    expect(repeated).toMatchObject([{ hidden: true, count: 2 }]);
  });

  it('closes into the sent list and an empty live list', () => {
    const { list } = play([use, equip]);
    expect(closeList(list)).toEqual({ sent: list, live: [] });
  });

  describe('trait, travel and persona', () => {
    const trait = (enabled: boolean, owner: { id: string; name: string } | null = null, id = 'bold'): ListedActionFacts =>
      ({ kind: 'trait', trait: { id, name: id === 'bold' ? 'Bold' : 'Keen' }, owner, enabled });
    const mira = { id: 'mira', name: 'Mira' };
    const harbor = { id: 'harbor', name: 'Harbor' };
    const market = { id: 'market', name: 'Market' };
    const hall = { id: 'hall', name: 'Hall' };
    const travel = (from: typeof harbor | null, to: typeof harbor): ListedActionFacts => ({ kind: 'travel', from, to });
    const persona = (from: string, to: string): ListedActionFacts => ({
      kind: 'persona', from: { id: from, name: from }, to: { id: to, name: to === 'none' ? null : to },
    });

    it('treats the opposite switch of the same trait and owner as the newest toggle’s undo', () => {
      expect(play([trait(true), trait(false)])).toMatchObject({ list: [], restored: ['s0'] });
      expect(play([trait(false, mira), trait(true, mira)])).toMatchObject({ list: [], restored: ['s0'] });
    });

    it('adds a toggle of another trait, another owner, or the same switch again', () => {
      expect(play([trait(true), trait(false, null, 'keen')]).list).toHaveLength(2);
      expect(play([trait(true), trait(false, mira)]).list).toHaveLength(2);
      expect(play([trait(true, mira), trait(false)]).list).toHaveLength(2);
      expect(play([trait(true), trait(true)]).list).toHaveLength(2);
    });

    it('treats a trip back to where the newest trip left from as its undo', () => {
      expect(play([travel(harbor, market), travel(market, harbor)])).toMatchObject({ list: [], restored: ['s0'] });
      expect(lines(play([travel(harbor, market), travel(market, hall)]).list)).toEqual(['Traveled to Market', 'Traveled to Hall']);
      expect(play([travel(null, market), travel(market, harbor)]).list).toHaveLength(2);
    });

    it('treats a switch back to the persona the newest switch left as its undo', () => {
      expect(play([persona('ash', 'mira'), persona('mira', 'ash')])).toMatchObject({ list: [], restored: ['s0'] });
      expect(play([persona('ash', 'mira'), persona('mira', 'wren')]).list).toHaveLength(2);
    });

    it('never collapses repeats of these kinds', () => {
      expect(play([travel(harbor, market), travel(market, hall), travel(hall, harbor)]).list).toHaveLength(3);
      expect(play([trait(true), trait(true, null, 'keen'), trait(false, null, 'keen')]).list).toHaveLength(1);
    });

    it('never matches a reversal across kinds', () => {
      expect(play([use, trait(true), travel(harbor, market), persona('ash', 'mira')]).list).toHaveLength(4);
    });

    it('writes their lines', () => {
      expect(lines(play([trait(true), trait(false, mira, 'keen'), travel(harbor, market), persona('ash', 'mira'), persona('mira', 'none')]).list))
        .toEqual(['Turned on Bold', 'Turned off Mira’s Keen', 'Traveled to Market', 'Switched persona to mira', 'Switched persona to None']);
    });
  });

  it('writes every inventory line', () => {
    expect(lines(play([
      use, equip, unequip, give(), drop(3, 'hall'), { kind: 'pickup', item: arrow, quantity: 1, place: 'yard' },
    ]).list)).toEqual(['Used Healing Potion', 'Gave Healing Potion to Mara', 'Dropped 3× Arrow', 'Picked up Arrow']);
    expect(entryLine({ facts: unequip, count: 1 })).toBe('Unequipped Iron Sword');
    expect(entryLine({ facts: equip, count: 1 })).toBe('Equipped Iron Sword');
  });
});

const statEdit = (to: number, from = 40, owner?: { id: string; name: string }): ListedActionFacts => ({
  kind: 'stat', stat: { id: 'hp', name: 'Health' }, ...(owner && { owner }), from, to,
});
const mira = { id: 'mira', name: 'Mira' };

describe('stat edits in the Action List', () => {
  it('arrives hidden, with the old and new value in its line', () => {
    const { list } = play([statEdit(60)]);
    expect(lines(list)).toEqual(['Health 40 → 60']);
    expect(list[0].hidden).toBe(true);
    expect(lines(play([statEdit(60, 40, mira)]).list)).toEqual(['Mira’s Health 40 → 60']);
  });

  it('merges a run of edits to one stat into one entry from the first old value, first snapshot', () => {
    const { list } = play([statEdit(45), statEdit(50, 45), statEdit(60, 50)]);
    expect(lines(list)).toEqual(['Health 40 → 60']);
    expect(list[0].count).toBe(1);
    expect(list[0].snapshots).toEqual(['s0']);
  });

  it('keeps the shown flag through a merge', () => {
    const shown = toggleHidden(play([statEdit(45)]).list, 'e0');
    const { list } = play([statEdit(50, 45)], shown);
    expect(list[0].hidden).toBe(false);
    expect(lines(list)).toEqual(['Health 40 → 50']);
  });

  it('removes the entry when the stat is edited back to the old value', () => {
    expect(play([statEdit(60), statEdit(40, 60)]).list).toEqual([]);
  });

  it('adds nothing for an edit that leaves the value where it was', () => {
    expect(play([statEdit(40)]).list).toEqual([]);
  });

  it('starts a new entry for another stat, another owner, or after another action', () => {
    const other: ListedActionFacts = { kind: 'stat', stat: { id: 'mp', name: 'Mana' }, from: 5, to: 9 };
    expect(lines(play([statEdit(60), other]).list)).toEqual(['Health 40 → 60', 'Mana 5 → 9']);
    expect(lines(play([statEdit(60), statEdit(70, 60, mira)]).list)).toEqual(['Health 40 → 60', 'Mira’s Health 60 → 70']);
    expect(lines(play([statEdit(60), use, statEdit(70, 60)]).list)).toEqual(['Health 40 → 60', 'Used Healing Potion', 'Health 60 → 70']);
  });

  it('undoes to the snapshot before the first edit', () => {
    const { list } = play([statEdit(45), statEdit(50, 45)]);
    expect(undoNewest(list)).toEqual({ list: [], restore: 's0', undone: statEdit(50) });
  });
});

describe('World Option changes in the Action List', () => {
  const pick = (from: string, to: string, option = 'o-style'): ListedActionFacts => ({
    kind: 'option', option: { id: option, name: option === 'o-style' ? 'Style' : 'Length' }, from: { id: from, name: from }, to: { id: to, name: to },
  });

  it('arrives hidden, so the AI is never told, with both values in its line', () => {
    const { list } = play([pick('plain', 'lush')]);
    expect(list[0].hidden).toBe(true);
    expect(toldActions(list)).toEqual([]);
    expect(entryLine(list[0])).toBe('Style plain → lush');
  });

  it('is never told to the AI, even after the player unhides it, and never counts as shown', () => {
    const { list } = play([pick('plain', 'lush')]);
    const unhidden = toggleHidden(list, list[0].id);
    expect(unhidden[0].hidden).toBe(false);
    expect(toldActions(unhidden)).toEqual([]);
    expect(listCounts(unhidden)).toEqual({ shown: 0, hidden: 1 });
  });

  it('merges a run of changes to one Option from the first old value, first snapshot', () => {
    const { list } = play([pick('plain', 'lush'), pick('lush', 'terse')]);
    expect(list).toHaveLength(1);
    expect(entryLine(list[0])).toBe('Style plain → terse');
    expect(list[0].snapshots).toEqual(['s0']);
  });

  it('removes the entry when the Option is set back to its old value', () => {
    expect(play([pick('plain', 'lush'), pick('lush', 'plain')]).list).toEqual([]);
  });

  it('starts a new entry for another Option', () => {
    expect(play([pick('plain', 'lush'), pick('1', '2', 'o-length')]).list).toHaveLength(2);
  });

  it('undoes to the snapshot before the first change', () => {
    const { list } = play([pick('plain', 'lush'), pick('lush', 'terse')]);
    expect(undoNewest(list)?.restore).toBe('s0');
  });

  it('restores from a save, and drops an entry whose facts are malformed', () => {
    const sent = restoreSent({ t1: { told: true, entries: [
      { id: 'a', count: 1, hidden: true, facts: pick('plain', 'lush') },
      { id: 'b', count: 1, hidden: true, facts: { kind: 'option', option: { id: 'o', name: 'X' } } },
    ] } });
    expect(sent.t1.entries.map((e) => e.id)).toEqual(['a']);
  });
});

describe('deletes in the Action List', () => {
  const del = (quantity = 1, place = 'yard'): ListedActionFacts => ({ kind: 'delete', item: arrow, quantity, place });

  it('shows with its count, is never told and never counts as shown', () => {
    const { list } = play([drop(), del(2)]);
    expect(lines(list)).toEqual(['Dropped Arrow', 'Deleted 2× Arrow']);
    expect(list[1].hidden).toBe(false);
    expect(toldActions(list)).toEqual([{ facts: drop(), count: 1 }]);
    expect(listCounts(list)).toEqual({ shown: 1, hidden: 1 });
  });

  it('is no reversal of a drop or a pick up', () => {
    expect(play([drop(), del()]).list).toHaveLength(2);
    expect(play([del(), pickup()]).list).toHaveLength(2);
  });

  it('collapses repeats at one place and undoes them one at a time', () => {
    const { list } = play([del(), del(), del(1, 'hall')]);
    expect(lines(list)).toEqual(['Deleted Arrow ×2', 'Deleted Arrow']);
    const once = undoNewest(list.slice(0, 1));
    expect(once?.restore).toBe('s1');
    expect(once && lines(once.list)).toEqual(['Deleted Arrow']);
  });

  it('restores from a save', () => {
    const sent = restoreSent({ t1: { told: true, entries: [{ id: 'a', count: 1, hidden: false, facts: del() }] } });
    expect(sent.t1.entries.map((e) => e.facts)).toEqual([del()]);
  });
});

describe('runtime item edits in the Action List', () => {
  const glove = { key: 'runtime:glove', name: 'Leather Glove' };
  type Fields = Omit<ItemEditFacts, 'kind' | 'item'>;
  const edit = (fields: Fields, item = glove): ItemEditFacts => ({ kind: 'edit', item, ...fields });
  const text = (from: string, to: string): Fields => ({ description: { from, to } });
  const slot = (from: string[], to: string[]): Fields => ({ slotIds: { from, to } });

  it('names the item, is never told and counts as hidden', () => {
    const { list } = play([drop(), edit(text('', 'Worn.'))]);
    expect(lines(list)).toEqual(['Dropped Arrow', 'Edited Leather Glove']);
    expect(toldActions(list)).toEqual([{ facts: drop(), count: 1 }]);
    expect(listCounts(list)).toEqual({ shown: 1, hidden: 1 });
  });

  it('merges a run of edits to one item, field by field, over the first snapshot', () => {
    const { list } = play([edit(text('Old.', 'Mid.')), edit(slot([], ['hand'])), edit({ ...text('Mid.', 'New.'), ...slot(['hand'], ['head']) })]);
    expect(list.map((e) => e.facts)).toEqual([edit({ ...text('Old.', 'New.'), ...slot([], ['head']) })]);
    expect(list[0]).toMatchObject({ count: 1, snapshots: ['s0'] });
  });

  it('keeps the first edit when Undo takes back a second one made after another action', () => {
    const { list } = play([edit(text('Old.', 'Mid.')), equip, edit(text('Mid.', 'New.'))]);
    expect(lines(list)).toEqual(['Edited Leather Glove', 'Equipped Iron Sword', 'Edited Leather Glove']);
    const undo = undoNewest(list);
    expect(undo?.restore).toBe('s2');
    expect(undo?.list.map((e) => e.facts)).toEqual([edit(text('Old.', 'Mid.')), equip]);
  });

  it('starts a new entry for another item', () => {
    expect(play([edit(text('', 'A.')), edit(text('', 'B.'), { key: 'runtime:hat', name: 'Hat' })]).list).toHaveLength(2);
  });

  it('drops a field that is back where it began, and the entry once no field is left', () => {
    const both = edit({ ...text('Old.', 'New.'), ...slot(['hand'], []) });
    expect(play([both, edit(slot([], ['hand']))]).list.map((e) => e.facts)).toEqual([edit(text('Old.', 'New.'))]);
    expect(play([both, edit(slot([], ['hand'])), edit(text('New.', 'Old.'))]).list).toEqual([]);
  });

  it('adds nothing for an edit that changes nothing', () => {
    expect(play([edit({})]).list).toEqual([]);
    expect(play([edit(text('Same.', 'Same.'))]).list).toEqual([]);
  });

  it('restores from a save, and drops an entry whose fields are malformed', () => {
    const good = edit({ ...text('', 'Worn.'), ...slot([], ['hand']) });
    const entry = (id: string, facts: unknown) => ({ id, count: 1, hidden: false, facts });
    const sent = restoreSent({ t1: { told: true, entries: [
      entry('a', good), entry('b', { ...good, description: 'Worn.' }), entry('c', { ...good, slotIds: { from: [], to: 'hand' } }), entry('d', { ...good, item: null }),
    ] } });
    expect(sent.t1.entries.map((e) => [e.id, e.facts])).toEqual([['a', good]]);
  });
});

describe('sending the list', () => {
  it('tells the shown entries with their counts, in list order, and writes one line each', () => {
    const { list } = play([use, use, equip, give()]);
    const told = toldActions(toggleHidden(list, list[1].id));
    expect(told).toEqual([{ facts: use, count: 2 }, { facts: give(), count: 1 }]);
    expect(toldLines(told)).toBe('- Used Healing Potion ×2\n- Gave Healing Potion to Mara');
    expect(toldActions(list.map((e) => ({ ...e, hidden: true })))).toEqual([]);
  });

  it('records the sent list and drops every older turn’s snapshots (Q34)', () => {
    const first = recordSent({}, 't1', play([use, use]).list, true);
    expect(first.t1.entries[0].snapshots).toEqual(['s0', 's1']);
    const second = recordSent(first, 't2', play([equip]).list, false);
    expect(second.t1).toEqual({ told: true, entries: [{ id: 'e0', facts: use, count: 2, hidden: false }] });
    expect(second.t2).toEqual({ told: false, entries: [{ id: 'e0', facts: equip, count: 1, hidden: false, snapshots: ['s0'] }] });
  });

  it('keeps the state at send on the newest record only (Q52)', () => {
    const first = recordSent({}, 't1', play([use]).list, true, 'at-send-1');
    expect(first.t1.after).toBe('at-send-1');
    const second = recordSent(first, 't2', play([equip]).list, true, 'at-send-2');
    expect(second.t1).toEqual({ told: true, entries: [{ id: 'e0', facts: use, count: 1, hidden: false }] });
    expect(second.t2.after).toBe('at-send-2');
    expect(recordSent(second, 't3', [], true, 'unused').t2).not.toHaveProperty('after');
  });

  it('reopens the newest record as a live list with its state at send (Q14)', () => {
    const { list } = play([use, use, equip]);
    const sent = recordSent({}, 't1', toggleHidden(list, list[1].id), true, 'at-send');
    expect(reopenSent(sent.t1)).toEqual({ list: toggleHidden(list, list[1].id), restore: 'at-send' });
    const older = recordSent(sent, 't2', play([use]).list, true, 'later');
    expect(reopenSent(older.t1)).toBeNull();
    expect(reopenSent({ ...sent.t1, after: undefined })).toBeNull();
    expect(reopenSent({ ...sent.t1, entries: [{ ...sent.t1.entries[0], snapshots: ['s0'] }] })).toBeNull();
    expect(reopenSent(undefined)).toBeNull();
  });

  it('reads the state at send back, and drops one that fails the snapshot check', () => {
    const isWord = (v: unknown): v is string => typeof v === 'string';
    const saved = recordSent({}, 't1', play([use]).list, true, 'at-send');
    expect(restoreSent(JSON.parse(JSON.stringify(saved)), isWord)).toEqual(saved);
    expect(restoreSent({ t1: { ...saved.t1, after: 3 } }, isWord).t1).not.toHaveProperty('after');
    expect(mapSentSnapshots(saved, (s) => s.toUpperCase()).t1.after).toBe('AT-SEND');
  });

  it('records nothing for an empty list, and still drops the older snapshots', () => {
    const sent = recordSent(recordSent({}, 't1', play([use]).list, true), 't2', [], true);
    expect(Object.keys(sent)).toEqual(['t1']);
    expect(sent.t1.entries[0].snapshots).toBeUndefined();
  });

  it('reads a saved map back, leaving out what is malformed', () => {
    const saved = recordSent(recordSent({}, 't1', play([use]).list, true), 't2', play([equip, statEdit(60)]).list, true);
    expect(restoreSent<string>(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(restoreSent({
      t1: { told: true, entries: [{ id: 'x', facts: { kind: 'eat', item: potion }, count: 1, hidden: false }] },
      t2: { told: 'yes', entries: [] },
      t3: { told: true, entries: [{ id: 'e', facts: use, count: 1, hidden: false }, 'junk'] },
    })).toEqual({ t3: { told: true, entries: [{ id: 'e', facts: use, count: 1, hidden: false }] } });
    expect(restoreSent(undefined)).toEqual({});
  });

  it('drops an entry’s snapshots when one fails the snapshot check', () => {
    const isWord = (v: unknown): v is string => typeof v === 'string';
    const saved = { t1: { told: true, entries: [{ id: 'e', facts: use, count: 1, hidden: false, snapshots: [3] }] } };
    expect(restoreSent(saved, isWord)).toEqual({ t1: { told: true, entries: [{ id: 'e', facts: use, count: 1, hidden: false }] } });
  });

  it('reads back trait, travel and persona entries, and leaves out one without its subject', () => {
    const facts: ListedActionFacts[] = [
      { kind: 'trait', trait: { id: 'bold', name: 'Bold' }, owner: null, enabled: true },
      { kind: 'travel', from: null, to: { id: 'market', name: 'Market' } },
      { kind: 'persona', from: { id: 'ash', name: 'Ash' }, to: { id: 'none', name: null } },
    ];
    const saved = recordSent({}, 't1', facts.map((f, i) => ({ id: `e${i}`, facts: f, count: 1, hidden: false, snapshots: ['s'] })), true);
    expect(restoreSent<string>(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(restoreSent({ t1: { told: true, entries: [{ id: 'x', facts: { kind: 'travel', from: null }, count: 1, hidden: false }] } })).toEqual({});
  });
});

describe('the live list in a save', () => {
  const isWord = (v: unknown): v is string => typeof v === 'string';
  const saved = () => play([equip, use, use, statEdit(60)]).list;

  it('reads a saved list back whole', () => {
    expect(restoreLive(JSON.parse(JSON.stringify(saved())), isWord)).toEqual(saved());
    expect(restoreLive(undefined, isWord)).toEqual([]);
  });

  it('drops the whole list when any entry is malformed (Q49)', () => {
    const list = saved();
    const variants: unknown[] = [
      [...list.slice(0, 1), { ...list[1], snapshots: ['s1'] }, ...list.slice(2)],
      [...list.slice(0, 1), { ...list[1], snapshots: ['s1', 2] }, ...list.slice(2)],
      [...list.slice(0, 1), { ...list[1], snapshots: undefined }, ...list.slice(2)],
      [...list.slice(0, 1), { ...list[1], facts: { kind: 'eat', item: potion } }, ...list.slice(2)],
      [...list, 'junk'],
      { e0: list[0] },
    ];
    for (const raw of variants) expect(restoreLive(raw, isWord)).toEqual([]);
  });

  it('maps every snapshot, live and sent, and leaves a sent entry without snapshots as it is', () => {
    const list = saved();
    expect(mapLiveSnapshots(list, (s) => s.toUpperCase()).flatMap((e) => e.snapshots)).toEqual(['S0', 'S1', 'S2', 'S3']);
    const sent = recordSent(recordSent({}, 't1', play([use]).list, true), 't2', list, true);
    const mapped = mapSentSnapshots(sent, (s) => s.toUpperCase());
    expect(mapped.t1).toEqual(sent.t1);
    expect(mapped.t2.entries.flatMap((e) => e.snapshots)).toEqual(['S0', 'S1', 'S2', 'S3']);
  });

  it('checks the snapshot shape', () => {
    expect(isActionSnapshot({ state: {}, persona: null })).toBe(true);
    expect(isActionSnapshot({ state: {}, persona: { source: 'world', entityId: 'ash' } })).toBe(true);
    expect(isActionSnapshot({ state: {} })).toBe(false);
    expect(isActionSnapshot({ state: null, persona: null })).toBe(false);
    expect(isActionSnapshot('s0')).toBe(false);
  });
});

describe('the line on screen and the line the AI is told', () => {
  // The narration request keeps fixed English (Q7); the panel reads the catalog. In English they say the same.
  const owner = { id: 'mara', name: 'Mara' };
  const brave = { id: 'brave', name: 'Brave' };
  const facts: ListedActionFacts[] = [
    use, equip, unequip, give(), drop(), pickup(), drop(3), pickup(2),
    { kind: 'give', item: potion, quantity: 5, to: owner },
    { kind: 'stat', stat: { id: 'hp', name: 'Health' }, from: 4.4, to: 9 },
    { kind: 'stat', stat: { id: 'hp', name: 'Health' }, owner, from: 9, to: -2 },
    { kind: 'trait', trait: brave, owner: null, enabled: true },
    { kind: 'trait', trait: brave, owner: null, enabled: false },
    { kind: 'trait', trait: brave, owner, enabled: true },
    { kind: 'trait', trait: brave, owner, enabled: false },
    { kind: 'travel', from: null, to: { id: 'yard', name: 'The Yard' } },
    { kind: 'persona', from: { id: 'ash', name: 'Ash' }, to: { id: 'bo', name: 'Bo' } },
    { kind: 'persona', from: { id: 'ash', name: 'Ash' }, to: { id: 'none', name: null } },
  ];
  it.each(facts.flatMap((f, i) => [1, 3].map((count) => [`${i}: ${f.kind} ×${count}`, { facts: f, count }] as const)))('%s', (_name, entry) => {
    expect(toldLines([entry])).toBe(`- ${entryLine(entry)}`);
  });
});

describe('clock edits in the Action List', () => {
  const wait = (from: number, to: number): ListedActionFacts => ({ kind: 'clock', from, to });

  it('arrives shown, with the waited span in both lines', () => {
    const { list } = play([wait(10, 18)]);
    expect(list[0].hidden).toBe(false);
    expect(lines(list)).toEqual(['Waited 8 h']);
    expect(toldLines(toldActions(list))).toBe('- 8 hours passed');
    expect(toldLines(toldActions(play([wait(10, 35.25)]).list))).toBe('- 1 day, 1 hour and 15 minutes passed');
    expect(toldLines(toldActions(play([wait(10, 11)]).list))).toBe('- 1 hour passed');
  });

  it('merges back-to-back edits into the newest clock entry, from its first clock and first snapshot', () => {
    const { list } = play([wait(10, 11), wait(11, 13)]);
    expect(list).toEqual([{ id: 'e0', facts: wait(10, 13), count: 1, hidden: false, snapshots: ['s0'] }]);
    expect(undoNewest(list)).toEqual({ list: [], restore: 's0', undone: wait(10, 13) });
  });

  it('keeps a hidden entry hidden through a merge, and tells the AI nothing of it', () => {
    const hidden = toggleHidden(play([wait(10, 11)]).list, 'e0');
    const { list } = play([wait(11, 13)], hidden);
    expect(list[0].hidden).toBe(true);
    expect(toldActions(list)).toEqual([]);
  });

  it('starts a new entry after another action', () => {
    expect(lines(play([wait(10, 11), use, wait(11, 12)]).list)).toEqual(['Waited 1 h', 'Used Healing Potion', 'Waited 1 h']);
  });

  it('restores the first snapshot and leaves the list when a merged edit returns to its starting minute (Q13)', () => {
    expect(play([wait(10, 14), wait(14, 10)])).toEqual({ list: [], restored: ['s0'] });
    expect(play([wait(10, 11), wait(11, 13), wait(13, 10 + 1 / 200)])).toEqual({ list: [], restored: ['s0'] });
    // A minute short of the start is still a change.
    expect(play([wait(10, 14), wait(14, 10 + 1 / 60)]).list).toHaveLength(1);
  });

  it('lists a backward net change as setting the clock back, and keeps the sign through a merge', () => {
    expect(lines(play([wait(10, 7)]).list)).toEqual(['Set the clock back 3 h']);
    const { list } = play([wait(10, 14), wait(14, 8)]);
    expect(list[0].facts).toEqual(wait(10, 8));
    expect(lines(list)).toEqual(['Set the clock back 2 h']);
    expect(clockOffsetOf(list)).toBe(-2);
  });

  it('tells a backward net change as a correction naming the new daypart, read on the world calendar', () => {
    // 10 elapsed hours from an 08:00 opening is 18:00; 3 hours back is 15:00.
    expect(toldLines(toldActions(play([wait(10, 7)]).list))).toBe('- Time correction: it is afternoon, 3 hours earlier than the last scene');
    // Opening at 20:00, 18 elapsed hours is 14:00; back to 2 elapsed hours is 22:00.
    expect(toldLines(toldActions(play([wait(18, 2)]).list), { startHour: 20 })).toBe('- Time correction: it is night, 16 hours earlier than the last scene');
    // A forward net change still tells time passing.
    expect(toldLines(toldActions(play([wait(10, 7), wait(7, 12)]).list))).toBe('- 2 hours passed');
  });

  describe('a correction measures from the last scene, not the previous clock entry (Q17)', () => {
    // An 08:00 opening: 12 elapsed hours is 20:00.
    const told = (list: ActionList<string>) => toldLines(toldActions(list)).split('\n');

    it('tells the second of two stacked corrections its full distance from the last scene', () => {
      expect(told(play([wait(12, 10), use, wait(10, 7)]).list)).toEqual([
        '- Time correction: it is evening, 2 hours earlier than the last scene',
        '- Used Healing Potion',
        '- Time correction: it is afternoon, 5 hours earlier than the last scene',
      ]);
    });

    it('tells a correction whose net change is forward as later, and keeps per-entry wait spans', () => {
      expect(told(play([wait(7, 9), use, wait(9, 10), use, wait(10, 8)]).list)).toEqual([
        '- 2 hours passed', '- Used Healing Potion', '- 1 hour passed', '- Used Healing Potion',
        '- Time correction: it is afternoon, 1 hour later than the last scene',
      ]);
      expect(told(play([wait(7, 9), use, wait(9, 7)]).list).at(-1)).toBe('- Time correction: it is afternoon, the same time as the last scene');
    });

    it('measures from a hidden clock entry too, since it moved the clock', () => {
      const list = toggleHidden(play([wait(12, 14), use, wait(14, 10)]).list, 'e0');
      expect(told(list)).toEqual(['- Used Healing Potion', '- Time correction: it is evening, 2 hours earlier than the last scene']);
    });
  });

  it('names the clock the next edit merges into, only when the newest entry is a clock edit', () => {
    expect(mergingClockFrom(play([wait(10, 11)]).list)).toBe(10);
    expect(mergingClockFrom(play([wait(10, 11), use]).list)).toBeUndefined();
    expect(mergingClockFrom([])).toBeUndefined();
  });

  it('sums the clock change a sent list carries, hidden entries included', () => {
    const list = toggleHidden(play([wait(10, 11), use, wait(11, 14.5)]).list, 'e0');
    expect(clockOffsetOf(list)).toBe(4.5);
    expect(clockOffsetOf(play([use]).list)).toBe(0);
  });

  it('reads a saved clock entry back, and rejects one whose clock is not a finite number', () => {
    const isWord = (v: unknown): v is string => typeof v === 'string';
    const list = play([use, wait(10, 18)]).list;
    expect(restoreLive(JSON.parse(JSON.stringify(list)), isWord)).toEqual(list);
    const broken = [{ ...list[1], facts: { kind: 'clock', from: 10, to: 'later' } }, { ...list[1], facts: { kind: 'clock', from: null, to: 18 } }];
    for (const entry of broken) {
      const sent = restoreSent({ t1: { told: true, entries: [list[0], entry] } });
      expect(sent.t1.entries.map((e) => e.facts.kind)).toEqual(['use']);
    }
  });
});

describe('live entries landing again after a stat re-roll (Q14, Q16)', () => {
  const clock = (from: number, to: number): ListedActionFacts => ({ kind: 'clock', from, to });
  const grit = (from: number, to: number): ListedActionFacts => ({ kind: 'stat', stat: { id: 'grit', name: 'Grit' }, from, to });
  type Outcome = ListedActionFacts | 'unlanded';
  /**
   * Re-lands `list` from `end`, recording each landing in order; snapshot `r<i>` is the state before the i-th. `outcome`
   * answers each non-clock landing, landing the facts as they were by default.
   */
  async function reland(list: ActionList<string>, end: number, leaveAt = Infinity, outcome: (facts: ListedActionFacts, n: number) => Outcome = (f) => f) {
    const landed: (string | [number, number])[] = [];
    const dropped: string[] = [];
    let taken = 0;
    const leave = () => landed.length >= leaveAt;
    const next = await relandEntries(list, end, {
      snapshot: () => `r${taken++}`,
      landClock: async (from, to) => {
        landed.push([from, to]);
        return !leave();
      },
      land: async (entry) => {
        landed.push(entry.facts.kind);
        return leave() ? 'left' : outcome(entry.facts, landed.length);
      },
      dropped: (entry) => dropped.push(entry.id),
    });
    return { next, landed, dropped };
  }

  it('lands every entry again in list order, clock spans chained from the end, each with its new facts and snapshot', async () => {
    const list = toggleHidden(play([clock(10, 18), grit(53, 60), clock(18, 20), use]).list, 'e2');
    const { next, landed } = await reland(list, 12, Infinity, (facts) => (facts.kind === 'stat' ? grit(57, 60) : facts));
    expect(landed).toEqual([[12, 20], 'stat', [20, 22], 'use']);
    expect(next).toEqual([
      { ...list[0], facts: clock(12, 20), snapshots: ['r0'] },
      { ...list[1], facts: grit(57, 60), snapshots: ['r1'] },
      { ...list[2], facts: clock(20, 22), snapshots: ['r2'], hidden: true },
      { ...list[3], snapshots: ['r3'] },
    ]);
  });

  it('drops an entry that cannot land again, and the repeats of a collapsed entry that cannot, naming each entry once', async () => {
    const list = play([equip, drop(), drop(), drop(), use]).list;
    expect(list[1].count).toBe(3);
    // Only the first drop finds an arrow, and the potion is gone.
    const { next, dropped } = await reland(list, 0, Infinity, (facts, n) => (facts.kind === 'use' || n === 3 || n === 4 ? 'unlanded' : facts));
    expect(next).toEqual([
      { ...list[0], snapshots: ['r0'] },
      { ...list[1], count: 1, snapshots: ['r1'] },
    ]);
    expect(dropped).toEqual([list[1].id, list[2].id]);
  });

  it('clamps a backward entry at the opening and lands it as a correction', async () => {
    const { next, landed } = await reland(play([clock(10, 4)]).list, 3);
    expect(landed).toEqual([[3, 0]]);
    expect(next?.[0].facts).toEqual(clock(3, 0));
  });

  it('keeps an entry that comes out at the same minute, landing nothing', async () => {
    const { next, landed } = await reland(play([clock(10, 6), use]).list, 0);
    expect(landed).toEqual(['use']);
    expect(next?.map((entry) => entry.facts)).toEqual([clock(0, 0), use]);
    expect(next?.[0].snapshots).toEqual(['r0']);
  });

  it('stops when the player leaves', async () => {
    expect((await reland(play([clock(10, 12), use, clock(12, 13)]).list, 10, 1)).next).toBeNull();
  });
});

describe('a queued Skill in the Action List', () => {
  const heal = (over: Partial<SkillFacts> = {}): SkillFacts => ({
    kind: 'skill', skill: { id: 'heal', name: 'Heal' }, user: { kind: 'you' }, targets: [{ owner: { kind: 'entity', id: 'mara' }, name: 'Mara' }], ...over,
  });
  const burn = heal({ skill: { id: 'burn', name: 'Burn' }, targets: [] });
  const sentSkill = (outcome: SkillFacts['outcome'], over: object = {}) => ({ id: 'w', facts: heal({ outcome }), count: 1, hidden: false, ...over });

  it('waits once, with no snapshot', () => {
    const list = queueSkill(queueSkill<string>([], heal(), 'w1'), heal(), 'w2');
    expect(list).toEqual([{ id: 'w1', facts: heal(), count: 1, hidden: false, snapshots: [] }]);
    expect(queueSkill(list, burn, 'w3').map(({ id }) => id)).toEqual(['w1', 'w3']);
  });

  it('leaves by its id from any place, and no landed entry leaves that way', () => {
    const list = queueSkill(queueSkill(play([drop()]).list, heal(), 'w1'), burn, 'w2');
    expect(cancelWaiting(list, 'w1').map(({ id }) => id)).toEqual(['e0', 'w2']);
    expect(cancelWaiting(list, 'e0')).toEqual(list);
  });

  it('is passed over by undo, a reversal and a collapse, which act on the newest landed entry', () => {
    const list = queueSkill(play([drop()]).list, heal(), 'w1');
    expect(undoNewest(list)).toMatchObject({ list: [{ id: 'w1' }], restore: 's0' });
    expect(reversalOf(list, pickup())).toMatchObject({ list: [{ id: 'w1' }], restore: 's0' });
    expect(addAction(list, drop(), 's9', 'e9')).toMatchObject([{ id: 'e0', count: 2, snapshots: ['s0', 's9'] }, { id: 'w1' }]);
    expect(undoNewest(queueSkill<string>([], heal(), 'w1'))).toBeNull();
  });

  it('shows its result on screen once sent, and names the target', () => {
    const line = (facts: SkillFacts) => entryLine({ facts, count: 1 });
    expect([undefined, 'hit' as const, 'miss' as const, 'unused' as const].map((outcome) => line(heal({ outcome })))).toEqual([
      'Use Heal on Mara', 'Used Heal on Mara: hit', 'Used Heal on Mara: missed', 'Heal on Mara: not used',
    ]);
    expect(line(burn)).toBe('Use Burn');
  });

  it('sends an empty box when shown in a mode that tells the list, and not when hidden or with no Listed Actions chip in its message', () => {
    const list = queueSkill<string>([], heal(), 'w1');
    const told = 'Since then:\n<LISTED ACTIONS>';
    expect(sendsEmptyBox(list, 'off', told)).toBe(true);
    expect(sendsEmptyBox(list, 'inline', told)).toBe(false);
    expect(sendsEmptyBox(toggleHidden(list, 'w1'), 'off', told)).toBe(false);
    for (const untold of [' ', 'Since then:']) expect(sendsEmptyBox(list, 'off', untold)).toBe(false);
  });

  it('keeps waiting in its place while the landed entries land again after a stat re-roll', async () => {
    const list = queueSkill(queueSkill<string>([], heal(), 'w1').concat(play([drop()]).list), burn, 'w2');
    const relanded = await relandEntries(list, 0, {
      snapshot: () => 'again', landClock: () => Promise.resolve(true), land: ({ facts }) => Promise.resolve(facts), dropped: () => {},
    });
    expect(relanded?.map(({ id, snapshots }) => [id, snapshots])).toEqual([['w1', []], ['e0', ['again']], ['w2', []]]);
  });

  it('waits again when its turn reopens, from the state before it landed', () => {
    const sent = { told: true, entries: [{ ...play([drop()]).list[0] }, sentSkill('miss', { hidden: true })], after: 'after', before: 'before', moves: [] };
    const reopened = reopenSent(sent);
    expect(reopened?.restore).toBe('before');
    expect(reopened?.list[1]).toEqual({ id: 'w', facts: heal(), count: 1, hidden: true, snapshots: [] });
    // Landed uses with no state from before them cannot go back.
    expect(reopenSent({ ...sent, before: undefined })).toBeNull();
  });

  it('reads back from a save while it waits, and drops the list when its facts are malformed', () => {
    const isText = (value: unknown): value is string => typeof value === 'string';
    const list = queueSkill(play([drop()]).list, heal(), 'w1');
    expect(restoreLive(JSON.parse(JSON.stringify(list)), isText)).toEqual(list);
    const broken: object[] = [
      heal({ outcome: 'hit' }), { ...heal(), targets: [{ name: 'Mara' }] }, { ...heal(), skill: { name: 'Heal' } }, { ...heal(), user: { kind: 'entity' } }, { ...heal(), targets: undefined },
    ];
    for (const facts of broken) expect(restoreLive([{ ...list[1], facts }], isText)).toEqual([]);
  });

  it('reads a sent use back with its result, its state from before and its moves', () => {
    const isText = (value: unknown): value is string => typeof value === 'string';
    const move = { ownerId: 'mara', id: 'health', value: 5, max: 0 };
    const block = { ownerId: 'mara', id: 'health', facet: 'value', direction: 'lower' };
    const sent = { t1: { told: true, entries: [sentSkill('hit')], after: 'after', before: 'before', moves: [move], blocked: [block] } };
    expect(restoreSent(JSON.parse(JSON.stringify(sent)), isText)).toEqual(sent);
    const damaged = restoreSent({ t1: { ...sent.t1, before: 7, moves: [move, { id: 'health' }], blocked: [block, { ...block, direction: 'down' }, { ...block, facet: 'min' }, null] }, t2: { told: true, entries: [sentSkill('won' as never)] } }, isText);
    expect(damaged).toEqual({ t1: { told: true, entries: sent.t1.entries, after: 'after', moves: [move], blocked: [block] } });
  });

  it('leaves an older turn no state from before its uses', () => {
    const first = recordSent<string>({}, 't1', [sentSkill('hit')], true, 'after', { before: 'before', changes: { moves: [], blocked: [] } });
    expect(first.t1).not.toHaveProperty('blocked');
    expect(recordSent(first, 't2', [], true).t1).toEqual({ told: true, entries: [sentSkill('hit')] });
  });
});
