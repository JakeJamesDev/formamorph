/**
 * The Action List: the player's panel actions since the last turn, newest last. Pure: no React, no game state.
 * The caller takes and restores the snapshots; this module only holds them.
 */

import type { ThinkingMode } from '@/contexts/SettingsContext';
import type { GameState, ItemRef, PersonaRef, TurnSkillUse } from '@/types';
import { i18n } from '@/i18n/instance';
import type { SlotOwner } from '@/lib/bodies';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { modeSkipsMessage } from '@/lib/narrationMessages';
import { templateChipKeys } from '@/lib/promptTemplate';
import { LISTED_ACTIONS_CHIP } from '@/lib/promptVariables';
import type { BlockedChange, SkillChanges, StatMove } from '@/lib/skillRepeats';
import { STAT_TERM_DIRECTIONS } from '@/lib/statTerms';
import { booleanValueLabel } from '@/lib/worldOptions';
import { clampClockEdit, daypartAt, formatSpan, sameStoryMinute, type WorldCalendar } from '@/lib/gameClock';

/** The item an action acted on: `key` is the authored or runtime item, `name` its display name when it ran (Q30). */
export interface ActionItem {
  key: string;
  name: string;
}

/** The `ActionItem.key` of an item. */
// eslint-disable-next-line i18next/no-literal-string -- item keys
export const actionItemKey = (ref: ItemRef): string => (ref.kind === 'item' ? `item:${ref.itemId}` : `runtime:${ref.runtimeItemId}`);

type InventoryKind = 'use' | 'equip' | 'unequip' | 'give' | 'drop' | 'pickup';
const inventoryKinds: readonly InventoryKind[] = ['use', 'equip', 'unequip', 'give', 'drop', 'pickup'];
/** The kinds an inventory op lists as. */
export type PanelOpKind = InventoryKind | 'delete';
/** The facts of a panel action that moved or acted on items. */
export type InventoryActionFacts = Extract<ListedActionFacts, { kind: InventoryKind }>;
export type ToldInventoryAction = ToldAction & { facts: InventoryActionFacts };

/** The told entries that moved or acted on items, which the Inventory pass must not repeat (Q7, Q50). */
export const toldInventoryActions = (told: readonly ToldAction[]): ToldInventoryAction[] =>
  told.filter((entry): entry is ToldInventoryAction => (inventoryKinds as readonly string[]).includes(entry.facts.kind));

/** A thing named by id, with its display name when the action ran (Q30). */
export interface ActionRef {
  id: string;
  name: string;
}

/** A field an edit changed, before and after. */
export interface FieldEdit<T> {
  from: T;
  to: T;
}

/** The fields an edit of a runtime item changed. `slotIds` is its Slot Rule's list, empty for no slot. */
export interface ItemEditFields {
  description?: FieldEdit<string>;
  slotIds?: FieldEdit<string[]>;
}

/** What one panel action did, in facts. */
export type ListedActionFacts =
  /** `instanceId` is the Item Instance acted on; `resultId` the row it ended in. */
  | { kind: 'use' | 'equip' | 'unequip'; item: ActionItem; instanceId: string; resultId?: string }
  | { kind: 'give'; item: ActionItem; quantity: number; to: ActionRef }
  /** `place` is the location the instance went to (drop) or came from (pick up). */
  | { kind: 'drop' | 'pickup'; item: ActionItem; quantity: number; place: string }
  /** An Item Instance removed from the ground at `place`. Never told. */
  | { kind: 'delete'; item: ActionItem; quantity: number; place: string }
  /** An edit of a runtime item, which every instance shows. Never told. */
  | ({ kind: 'edit'; item: ActionItem } & ItemEditFields)
  /** A manual stat edit: `owner` is absent for a global stat; `from` and `to` are the values before and after (Q20). */
  | { kind: 'stat'; stat: { id: string; name: string }; owner?: { id: string; name: string }; from: number; to: number }
  /** `owner` is null for a global trait. */
  | { kind: 'trait'; trait: ActionRef; owner: ActionRef | null; enabled: boolean }
  /** `from` is null when the player stood nowhere. */
  | { kind: 'travel'; from: ActionRef | null; to: ActionRef }
  | { kind: 'persona'; from: PersonaFact; to: PersonaFact }
  /** A mid-game World Option change. `from` and `to` name the values by id and display name. */
  | { kind: 'option'; option: ActionRef; from: ActionRef; to: ActionRef }
  /** A story clock edit: `from` and `to` are the clock before and after, in elapsed story hours. */
  | { kind: 'clock'; from: number; to: number }
  /** A Skill the player queued. `targets` is empty unless the Skill has a target pick. No `outcome` ⇒ it waits for Send (R11). */
  | { kind: 'skill'; skill: ActionRef; user: SlotOwner; targets: SkillTarget[]; outcome?: SkillUseOutcome };

/** Whom the player aimed a Skill at, with the name shown then (Q30). */
export interface SkillTarget {
  owner: SlotOwner;
  name: string;
}

/** What a queued Skill came to at Send. `unused`: it was no longer possible. */
export type SkillUseOutcome = 'hit' | 'miss' | 'unused';

/** What a queued Skill came to; null is a use that could not land. */
export const outcomeOf = (use: { hit: boolean } | null): SkillUseOutcome => {
  if (!use) return 'unused';
  return use.hit ? 'hit' : 'miss';
};

/** A persona: `id` matches exactly when the persona does; `name` is null for None without a name. */
export interface PersonaFact {
  id: string;
  name: string | null;
}

export type ListedActionKind = ListedActionFacts['kind'];

/** Kinds the AI is never told, shown or not: an Option change (Q13), a delete and an item edit. */
export const neverTold = (kind: ListedActionKind): boolean => kind === 'option' || kind === 'delete' || kind === 'edit';

/** The state an entry restores: the runtime state and the persona reference, which lives in the save envelope (Q40). */
export interface ActionSnapshot {
  state: GameState;
  persona: PersonaRef | null;
}

/** One row of the list. `snapshots` holds one state per repeat, oldest first (Q16). */
export interface ListedAction<S> {
  id: string;
  facts: ListedActionFacts;
  count: number;
  hidden: boolean;
  snapshots: S[];
}

export type ActionList<S> = readonly ListedAction<S>[];

export type SkillFacts = Extract<ListedActionFacts, { kind: 'skill' }>;
export type WaitingUse<S> = ListedAction<S> & { facts: SkillFacts };

/** A queued Skill that has landed nothing yet. It holds no snapshot, and any order of undo leaves it alone. */
export const isWaiting = <E extends { facts: ListedActionFacts }>(entry: E): entry is E & { facts: SkillFacts } =>
  entry.facts.kind === 'skill' && entry.facts.outcome === undefined;

/** The newest entry that landed, and its index; undefined when none did. */
export function newestLanded<S>(list: ActionList<S>): { entry: ListedAction<S>; index: number } | undefined {
  const index = list.findLastIndex((entry) => !isWaiting(entry));
  return index < 0 ? undefined : { entry: list[index], index };
}

/** `list` with the entry at `index` replaced by `entry`, or taken out. */
const withEntryAt = <S>(list: ActionList<S>, index: number, entry?: ListedAction<S>): ListedAction<S>[] =>
  [...list.slice(0, index), ...(entry ? [entry] : []), ...list.slice(index + 1)];

/** `list` with a Skill queued. One Skill waits once, so a second use of it changes nothing. */
export const queueSkill = <S>(list: ActionList<S>, facts: SkillFacts, id: string): ListedAction<S>[] =>
  (list.some((entry) => isWaiting(entry) && entry.facts.skill.id === facts.skill.id)
    ? [...list] : [...list, { id, facts, count: 1, hidden: false, snapshots: [] }]);

/** `list` without the waiting entry `id`. An entry that landed stays. */
export const cancelWaiting = <S>(list: ActionList<S>, id: string): ListedAction<S>[] =>
  list.filter((entry) => entry.id !== id || !isWaiting(entry));

/** The ids of the Skills that wait for Send. */
export const waitingSkillIds = <S>(list: ActionList<S>): string[] => list.flatMap((entry) => (isWaiting(entry) ? [entry.facts.skill.id] : []));

/** The Skills a sent list used, a miss included. */
export const usedSkillsOf = (entries: readonly { facts: ListedActionFacts }[]): Pick<TurnSkillUse, 'user' | 'skillId'>[] =>
  entries.flatMap(({ facts }) => (facts.kind === 'skill' && (facts.outcome === 'hit' || facts.outcome === 'miss') ? [{ user: facts.user, skillId: facts.skill.id }] : []));

const reverseKind: Partial<Record<ListedActionKind, ListedActionKind>> = { equip: 'unequip', unequip: 'equip', drop: 'pickup', pickup: 'drop' };
const collapses: readonly ListedActionKind[] = ['use', 'give', 'drop', 'pickup', 'delete'];

const quantityOf = (facts: ListedActionFacts): number => ('quantity' in facts ? facts.quantity : 1);
const itemKeyOf = (facts: ListedActionFacts): string => ('item' in facts ? facts.item.key : '');
const targetOf = (facts: ListedActionFacts): string => {
  switch (facts.kind) {
    case 'give': return facts.to.id;
    case 'drop':
    case 'pickup':
    case 'delete': return facts.place;
    default: return '';
  }
};

export type StatFacts = Extract<ListedActionFacts, { kind: 'stat' }>;
const sameStat = (a: ListedActionFacts, b: StatFacts): a is StatFacts =>
  a.kind === 'stat' && a.stat.id === b.stat.id && a.owner?.id === b.owner?.id;

export type ItemEditFacts = Extract<ListedActionFacts, { kind: 'edit' }>;

/** Whether two Slot Rule lists match. */
export const sameSlots = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, i) => id === b[i]);

/** `next` after `newest` as one field edit: the first `from` and the newest `to`. Undefined once the two match. */
function mergeField<T>(newest: FieldEdit<T> | undefined, next: FieldEdit<T> | undefined, same: (a: T, b: T) => boolean): FieldEdit<T> | undefined {
  const last = next ?? newest;
  if (!last) return undefined;
  const from = (newest ?? last).from;
  return same(from, last.to) ? undefined : { from, to: last.to };
}

/** `next` folded into `newest`, one item's edit over another. Null when no field differs from where it began. */
function mergeEdits(newest: ItemEditFields | null, next: ItemEditFacts): ItemEditFacts | null {
  const description = mergeField(newest?.description, next.description, (a, b) => a === b);
  const slotIds = mergeField(newest?.slotIds, next.slotIds, sameSlots);
  if (!description && !slotIds) return null;
  return { kind: 'edit', item: next.item, ...(description && { description }), ...(slotIds && { slotIds }) };
}

/** Whether `next` exactly reverses `newest` (Q17, Q28). Equip and unequip match on the instance `newest` left. */
function reverses(newest: ListedActionFacts, next: ListedActionFacts): boolean {
  if (newest.kind === 'trait' && next.kind === 'trait') {
    return newest.trait.id === next.trait.id && newest.owner?.id === next.owner?.id && newest.enabled !== next.enabled;
  }
  if (newest.kind === 'travel' && next.kind === 'travel') return newest.from !== null && newest.from.id === next.to.id;
  if (newest.kind === 'persona' && next.kind === 'persona') return newest.from.id === next.to.id;
  // A clock edit back to the merged entry's starting minute is a round trip (Q13). Start hours are whole, so any calendar compares alike.
  if (newest.kind === 'clock' && next.kind === 'clock') return sameStoryMinute(newest.from, next.to);
  if (reverseKind[newest.kind] !== next.kind) return false;
  if ((newest.kind === 'equip' || newest.kind === 'unequip') && (next.kind === 'equip' || next.kind === 'unequip')) {
    return newest.resultId !== undefined && newest.resultId === next.instanceId;
  }
  return itemKeyOf(newest) === itemKeyOf(next) && quantityOf(newest) === quantityOf(next) && targetOf(newest) === targetOf(next);
}

/** Whether `next` repeats `newest`: same kind, item, target and quantity, of a kind that collapses (Q18, Q28). */
const repeats = (newest: ListedActionFacts, next: ListedActionFacts): boolean =>
  collapses.includes(next.kind) && newest.kind === next.kind && itemKeyOf(newest) === itemKeyOf(next)
  && targetOf(newest) === targetOf(next) && quantityOf(newest) === quantityOf(next);

/** An undo: the list it leaves, the snapshot to restore and the facts it undid. */
interface ListUndo<S> { list: ListedAction<S>[]; restore: S; undone: ListedActionFacts }

/** The list without its newest landed repeat. Null when nothing landed (Q2, Q16). */
export function undoNewest<S>(list: ActionList<S>): ListUndo<S> | null {
  const newest = newestLanded(list);
  if (!newest) return null;
  const { entry, index } = newest;
  const rest = entry.count === 1 ? undefined : { ...entry, count: entry.count - 1, snapshots: entry.snapshots.slice(0, -1) };
  return { list: withEntryAt(list, index, rest), restore: entry.snapshots[entry.snapshots.length - 1], undone: entry.facts };
}

/**
 * The undo `facts` triggers when it exactly reverses the newest landed single entry (Q17), or null. Call it before the
 * action runs: on a hit the caller restores the snapshot and does not run the action.
 */
export function reversalOf<S>(list: ActionList<S>, facts: ListedActionFacts): ListUndo<S> | null {
  const newest = newestLanded(list)?.entry;
  if (!newest || newest.count !== 1 || !reverses(newest.facts, facts)) return null;
  return undoNewest(list);
}

/**
 * `list` with the action `facts` added after it ran, `snapshot` being the state just before it.
 * A stat edit of the newest entry's stat merges into it (Q37): the entry keeps its first old value, first snapshot and
 * hidden flag, and goes when the stat is back at the old value. A new stat entry arrives hidden (Q1). An edit of the
 * newest entry's item merges field by field the same way. The newest entry is the newest that landed.
 */
export function addAction<S>(list: ActionList<S>, facts: ListedActionFacts, snapshot: S, id: string): ListedAction<S>[] {
  const { entry: newest, index = -1 } = newestLanded(list) ?? {};
  const onto = (entry?: ListedAction<S>) => withEntryAt(list, index, entry);
  // A new Option entry arrives hidden (Q42), and a change of the newest entry's Option merges into it as a stat edit does.
  if (facts.kind === 'option') {
    if (newest?.facts.kind === 'option' && newest.facts.option.id === facts.option.id) {
      return onto(facts.to.id === newest.facts.from.id ? undefined : { ...newest, facts: { ...newest.facts, to: facts.to } });
    }
    return facts.from.id === facts.to.id ? [...list] : [...list, { id, facts, count: 1, hidden: true, snapshots: [snapshot] }];
  }
  // A clock edit merges into the newest clock entry, which keeps its first `from`, snapshot and hidden flag.
  if (facts.kind === 'clock') {
    if (newest?.facts.kind === 'clock') return onto({ ...newest, facts: { ...newest.facts, to: facts.to } });
    return [...list, { id, facts, count: 1, hidden: false, snapshots: [snapshot] }];
  }
  if (facts.kind === 'stat') {
    if (newest && sameStat(newest.facts, facts)) {
      return onto(facts.to === newest.facts.from ? undefined : { ...newest, facts: { ...newest.facts, to: facts.to } });
    }
    return facts.from === facts.to ? [...list] : [...list, { id, facts, count: 1, hidden: true, snapshots: [snapshot] }];
  }
  if (facts.kind === 'edit') {
    const held = newest?.facts.kind === 'edit' && newest.facts.item.key === facts.item.key ? newest.facts : null;
    const merged = mergeEdits(held, facts);
    if (newest && held) return onto(merged ? { ...newest, facts: merged } : undefined);
    return merged ? [...list, { id, facts: merged, count: 1, hidden: false, snapshots: [snapshot] }] : [...list];
  }
  if (newest && repeats(newest.facts, facts)) {
    return onto({ ...newest, count: newest.count + 1, snapshots: [...newest.snapshots, snapshot] });
  }
  return [...list, { id, facts, count: 1, hidden: false, snapshots: [snapshot] }];
}

export function toggleHidden<S>(list: ActionList<S>, id: string): ListedAction<S>[] {
  return list.map((entry) => (entry.id === id ? { ...entry, hidden: !entry.hidden } : entry));
}

/** The list a send closes: `sent` goes with the turn and the live list starts empty (Q3). */
export function closeList<S>(list: ActionList<S>): { sent: ListedAction<S>[]; live: ListedAction<S>[] } {
  return { sent: [...list], live: [] };
}

/** A shown entry as a turn carries it to the AI: its facts and its repeat count, oldest first. */
export interface ToldAction {
  facts: ListedActionFacts;
  count: number;
  /** A clock entry's last-scene time in elapsed hours: the first clock entry's `from`, hidden ones included (Q17). */
  scene?: number;
}

/** The entries a send tells the AI: the shown ones of a told kind, in list order. */
export function toldActions<S>(list: ActionList<S>): ToldAction[] {
  const first = list.find((entry) => entry.facts.kind === 'clock')?.facts;
  const scene = first?.kind === 'clock' ? first.from : undefined;
  return list.filter((entry) => !entry.hidden && !neverTold(entry.facts.kind))
    .map(({ facts, count }) => (facts.kind === 'clock' && scene !== undefined ? { facts, count, scene } : { facts, count }));
}

/** The told entries' lines, one per entry, as the narration request carries them under the wrapper (Q19). */
export const toldLines = (told: readonly ToldAction[], calendar?: WorldCalendar): string =>
  told.map((entry) => `- ${toldLine(entry, calendar)}`).join('\n');

/** A sent entry. Only the newest turn's record keeps its snapshots (Q34). */
export type SentAction<S> = Omit<ListedAction<S>, 'snapshots'> & { snapshots?: S[] };

/** The list a turn was sent with. `told` is false when the send told the AI nothing: thinking not set to Native, or a scripted turn. */
export interface SentActionList<S> {
  told: boolean;
  entries: SentAction<S>[];
  /** The state at send, after the newest entry, which a regenerate restores (Q52). Newest turn only. */
  after?: S;
  /** The state before the queued Skills landed, which a regenerate restores in place of `after`. Newest turn only. */
  before?: S;
  /** What the queued Skills' own rows moved, which a stat re-roll does not count again (R51). Newest turn only. */
  moves?: StatMove[];
  /** The queued Skills' results of 0, which a stat re-roll does not move either. Newest turn only. Absent = none. */
  blocked?: BlockedChange[];
}

/** Sent lists by turn id. */
export type SentActionMap<S> = Record<string, SentActionList<S>>;

/**
 * `map` with `turnId`'s sent list recorded, `after` being the state at send, and every other turn's snapshots
 * dropped (Q34). `uses` is what the queued Skills' landing leaves. An empty list records nothing.
 */
export function recordSent<S>(
  map: SentActionMap<S>, turnId: string, list: readonly SentAction<S>[], told: boolean, after?: S, uses?: { before: S; changes: SkillChanges },
): SentActionMap<S> {
  const next: SentActionMap<S> = {};
  for (const [id, sent] of Object.entries(map)) {
    next[id] = sent.after !== undefined || sent.entries.some((entry) => entry.snapshots)
      ? { told: sent.told, entries: sent.entries.map(({ snapshots: _dropped, ...entry }) => entry) }
      : sent;
  }
  if (list.length > 0) {
    next[turnId] = {
      told, entries: [...list], ...(after !== undefined ? { after } : {}),
      ...(uses && { before: uses.before, moves: [...uses.changes.moves] }),
      ...(uses?.changes.blocked.length && { blocked: [...uses.changes.blocked] }),
    };
  }
  return next;
}

/**
 * The live list a regenerate of the turn `sent` went with reopens, and the state to restore (Q14, Q51). Null when
 * the record lacks a snapshot the list needs: an older turn's record, or one a save dropped. A queued Skill waits again.
 */
export function reopenSent<S>(sent: SentActionList<S> | undefined): { list: ListedAction<S>[]; restore: S } | null {
  if (!sent || sent.after === undefined) return null;
  const list: ListedAction<S>[] = [];
  for (const { snapshots, ...entry } of sent.entries) {
    if (entry.facts.kind === 'skill') {
      if (sent.before === undefined && entry.facts.outcome !== undefined) return null;
      const { outcome: _landed, ...facts } = entry.facts;
      list.push({ ...entry, facts, snapshots: [] });
      continue;
    }
    if (!snapshots || snapshots.length !== entry.count) return null;
    list.push({ ...entry, snapshots });
  }
  return { list, restore: sent.before ?? sent.after };
}

/** Every kind a saved entry may carry; a new kind fails to compile until it is added here. */
const KINDS: Record<ListedActionKind, true> = {
  use: true, equip: true, unequip: true, give: true, drop: true, pickup: true, delete: true, edit: true, stat: true, trait: true, travel: true, persona: true, option: true, clock: true, skill: true,
};

const isText = (value: unknown): value is string => typeof value === 'string';
const isTextList = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);
const isFieldEdit = <T>(value: FieldEdit<T> | undefined, is: (v: unknown) => v is T): boolean =>
  value === undefined || (!!value && typeof value === 'object' && is(value.from) && is(value.to));

const isOwner = (value: SlotOwner | undefined): boolean => value?.kind === 'you' || (value?.kind === 'entity' && isText(value.id));
// eslint-disable-next-line no-restricted-syntax -- outcome ids, not text
const OUTCOMES: readonly unknown[] = [undefined, 'hit', 'miss', 'unused'] satisfies (SkillUseOutcome | undefined)[];

/** The facts name the subject their line reads. */
const namesSubject = (facts: ListedActionFacts): boolean => {
  switch (facts.kind) {
    case 'stat': return typeof facts.stat?.name === 'string';
    case 'trait': return typeof facts.trait?.name === 'string';
    case 'travel': return typeof facts.to?.name === 'string';
    case 'persona': return typeof facts.to?.id === 'string';
    case 'option': return typeof facts.option?.name === 'string' && typeof facts.to?.id === 'string' && typeof facts.from?.id === 'string';
    // A later edit merges into the fields.
    case 'edit': return typeof facts.item?.name === 'string' && isFieldEdit(facts.description, isText) && isFieldEdit(facts.slotIds, isTextList);
    case 'clock': return Number.isFinite(facts.from) && Number.isFinite(facts.to);
    case 'skill': return isText(facts.skill?.id) && isText(facts.skill.name) && isOwner(facts.user) && OUTCOMES.includes(facts.outcome)
      && Array.isArray(facts.targets) && facts.targets.every((target) => isText(target?.name) && isOwner(target.owner));
    default: return typeof facts.item?.name === 'string';
  }
};

const isListedEntry = (value: unknown): value is SentAction<unknown> => {
  const v = value as Partial<SentAction<unknown>> | null;
  return !!v && typeof v.id === 'string' && typeof v.count === 'number' && v.count >= 1 && typeof v.hidden === 'boolean'
    && !!v.facts && typeof v.facts === 'object' && Object.hasOwn(KINDS, v.facts.kind) && namesSubject(v.facts)
    && (v.snapshots === undefined || Array.isArray(v.snapshots));
};

const isStatMove = (value: unknown): value is StatMove => {
  const v = value as Partial<StatMove> | null;
  return !!v && (v.ownerId === null || isText(v.ownerId)) && isText(v.id) && Number.isFinite(v.value) && Number.isFinite(v.max);
};

const isBlockedChange = (value: unknown): value is BlockedChange => {
  const v = value as Partial<BlockedChange> | null;
  return !!v && (v.ownerId === null || isText(v.ownerId)) && isText(v.id) && (v.facet === 'value' || v.facet === 'max')
    && (STAT_TERM_DIRECTIONS as readonly unknown[]).includes(v.direction);
};

/** The sent lists a save holds, read back. A save is a file the player can edit, so malformed entries are
 *  left out. Absent ⇒ none. With `isSnapshot`, an entry with a malformed snapshot keeps none. */
export function restoreSent<S>(raw: unknown, isSnapshot?: (value: unknown) => value is S): SentActionMap<S> {
  const restored: SentActionMap<S> = {};
  if (!raw || typeof raw !== 'object') return restored;
  for (const [turnId, sent] of Object.entries(raw)) {
    const v = sent as Partial<SentActionList<S>> | null;
    if (!v || typeof v.told !== 'boolean' || !Array.isArray(v.entries)) continue;
    const entries = (v.entries as unknown[]).filter(isListedEntry).map(({ snapshots, ...entry }) => (
      snapshots && (!isSnapshot || snapshots.every(isSnapshot)) ? { ...entry, snapshots } : entry
    )) as SentAction<S>[];
    const kept = (state: S | undefined) => state !== undefined && (!isSnapshot || isSnapshot(state));
    if (!entries.length) continue;
    restored[turnId] = {
      told: v.told, entries, ...(kept(v.after) && { after: v.after }), ...(kept(v.before) && { before: v.before }),
      ...(Array.isArray(v.moves) && { moves: v.moves.filter(isStatMove) }),
      ...(Array.isArray(v.blocked) && { blocked: v.blocked.filter(isBlockedChange) }),
    };
  }
  return restored;
}

/** Whether a saved value has the ActionSnapshot shape. */
export const isActionSnapshot = (value: unknown): value is ActionSnapshot => {
  const v = value as Partial<ActionSnapshot> | null;
  return !!v && !!v.state && typeof v.state === 'object' && (v.persona === null || (!!v.persona && typeof v.persona === 'object'));
};

/**
 * The live list a save holds, read back. Any malformed entry drops the whole list, since each snapshot assumes
 * the entries after it (Q49). A queued Skill holds none. Absent ⇒ empty.
 */
export function restoreLive<S>(raw: unknown, isSnapshot: (value: unknown) => value is S): ListedAction<S>[] {
  if (!Array.isArray(raw)) return [];
  const whole = raw.every((entry: unknown) => isListedEntry(entry) && Array.isArray(entry.snapshots)
    && (entry.facts.kind === 'skill' ? isWaiting(entry) && entry.count === 1 && !entry.snapshots.length
      : entry.snapshots.length === entry.count && entry.snapshots.every(isSnapshot)));
  return whole ? (raw as ListedAction<S>[]) : [];
}

/** `list` with each snapshot passed through `map`. */
export const mapLiveSnapshots = <S, T>(list: ActionList<S>, map: (snapshot: S) => T): ListedAction<T>[] =>
  list.map((entry) => ({ ...entry, snapshots: entry.snapshots.map(map) }));

/** `sent` with each kept snapshot passed through `map`. */
export function mapSentSnapshots<S, T>(sent: SentActionMap<S>, map: (snapshot: S) => T): SentActionMap<T> {
  const next: SentActionMap<T> = {};
  for (const [turnId, list] of Object.entries(sent)) {
    next[turnId] = {
      told: list.told,
      ...(list.after !== undefined ? { after: map(list.after) } : {}),
      ...(list.before !== undefined ? { before: map(list.before) } : {}),
      ...(list.moves && { moves: list.moves }),
      ...(list.blocked && { blocked: list.blocked }),
      entries: list.entries.map(({ snapshots, ...entry }) => (snapshots ? { ...entry, snapshots: snapshots.map(map) } : entry)),
    };
  }
  return next;
}

/** How many rows the AI is told and how many are hidden. */
export function listCounts<S>(list: ActionList<S>): { shown: number; hidden: number } {
  const hidden = list.filter((entry) => entry.hidden || neverTold(entry.facts.kind)).length;
  return { shown: list.length - hidden, hidden };
}

/** Whether a send tells the shown entries (Q10). `message` is the Since Last Turn Message; without its chip it tells none. */
export const tellsList = (thinkingMode: ThinkingMode, message: string): boolean =>
  !modeSkipsMessage(thinkingMode, 'action-list', message) && templateChipKeys(message).has(LISTED_ACTIONS_CHIP);

/** Whether an empty action box can send: a shown entry, and a send that tells it (Q11, Q32). */
export const sendsEmptyBox = <S>(list: ActionList<S>, thinkingMode: ThinkingMode, message: string): boolean =>
  tellsList(thinkingMode, message) && listCounts(list).shown > 0;

const counted = (quantity: number, name: string) => (quantity > 1 ? fixedEnglish(`${quantity}× ${name}`) : name);

/** The entry's line as the narration request tells it (Q7). A repeat adds ×N. */
function toldLine(entry: ToldAction, calendar?: WorldCalendar): string {
  const { facts } = entry;
  const ownerPrefix = facts.kind === 'stat' || facts.kind === 'trait' ? (facts.owner ? fixedEnglish(`${facts.owner.name}’s `) : '') : '';
  const text = (() => {
    switch (facts.kind) {
      case 'use': return fixedEnglish(`Used ${facts.item.name}`);
      case 'equip': return fixedEnglish(`Equipped ${facts.item.name}`);
      case 'unequip': return fixedEnglish(`Unequipped ${facts.item.name}`);
      case 'give': return fixedEnglish(`Gave ${counted(facts.quantity, facts.item.name)} to ${facts.to.name}`);
      case 'drop': return fixedEnglish(`Dropped ${counted(facts.quantity, facts.item.name)}`);
      case 'pickup': return fixedEnglish(`Picked up ${counted(facts.quantity, facts.item.name)}`);
      case 'delete': return fixedEnglish(`Deleted ${counted(facts.quantity, facts.item.name)}`);
      case 'edit': return fixedEnglish(`Edited ${facts.item.name}`);
      case 'stat': return `${ownerPrefix}${facts.stat.name} ${Math.round(facts.from)} → ${Math.round(facts.to)}`;
      case 'trait': return fixedEnglish(`Turned ${facts.enabled ? fixedEnglish('on') : fixedEnglish('off')} ${ownerPrefix}${facts.trait.name}`);
      case 'travel': return fixedEnglish(`Traveled to ${facts.to.name}`);
      case 'persona': return fixedEnglish(`Switched persona to ${facts.to.name ?? fixedEnglish('None')}`);
      case 'option': return `${facts.option.name} ${facts.from.name} → ${facts.to.name}`;
      case 'clock': return facts.to >= facts.from
        ? fixedEnglish(`${spanWords(facts.to - facts.from)} passed`)
        : correctionLine(facts.to, facts.to - (entry.scene ?? facts.from), calendar);
      case 'skill': return toldUse(facts);
    }
  })();
  return entry.count > 1 ? `${text} ×${entry.count}` : text;
}

/** A queued Skill's line, with what it came to. */
function toldUse({ skill, targets: [target], outcome }: SkillFacts): string {
  const onto = target ? fixedEnglish(` on ${target.owner.kind === 'you' ? fixedEnglish('themselves') : target.name}`) : '';
  switch (outcome) {
    case 'miss': return fixedEnglish(`Used ${skill.name}${onto}, and it missed`);
    case 'unused': return fixedEnglish(`Tried to use ${skill.name}${onto}, but it did not work`);
    case 'hit': return fixedEnglish(`Used ${skill.name}${onto}, and it hit`);
    // A send tells no waiting use.
    case undefined: return '';
  }
}

/**
 * A backward edit's line (Q6): the new daypart, and `net`, the signed distance from the last scene (Q17). The daypart word
 * names the new time without a clock numeral.
 */
function correctionLine(to: number, net: number, calendar?: WorldCalendar): string {
  const now = daypartAt(to, calendar);
  const minutes = Math.round(net * 60);
  if (minutes === 0) return fixedEnglish(`Time correction: it is ${now}, the same time as the last scene`);
  return fixedEnglish(`Time correction: it is ${now}, ${spanWords(net)} ${minutes < 0 ? fixedEnglish('earlier') : fixedEnglish('later')} than the last scene`);
}

/** A span of story hours in words, to the minute: `1 day and 4 hours`, `15 minutes`. */
function spanWords(hours: number): string {
  const total = Math.round(Math.abs(hours) * 60);
  const parts: [number, string][] = [
    [Math.floor(total / 1440), fixedEnglish('day')], [Math.floor((total % 1440) / 60), fixedEnglish('hour')], [total % 60, fixedEnglish('minute')],
  ];
  const named = parts.filter(([n]) => n > 0).map(([n, unit]) => fixedEnglish(`${n} ${unit}${n === 1 ? '' : 's'}`));
  return named.length > 1 ? fixedEnglish(`${named.slice(0, -1).join(', ')} and ${named.at(-1)}`) : named[0] ?? fixedEnglish('0 minutes');
}

/** The `from` of the newest landed entry when it is a clock edit, which the next clock edit merges into. */
export function mergingClockFrom<S>(list: ActionList<S>): number | undefined {
  const facts = newestLanded(list)?.entry.facts;
  return facts?.kind === 'clock' ? facts.from : undefined;
}

/** The net clock change a turn's sent list carries: every clock entry's span, hidden ones included. */
export const clockOffsetOf = <S>(list: readonly Pick<ListedAction<S>, 'facts'>[]): number =>
  list.reduce((sum, { facts }) => (facts.kind === 'clock' ? sum + facts.to - facts.from : sum), 0);

/** How a stat re-roll lands the list's entries again. */
export interface ListRelanding<S> {
  /** The state before `entry`'s next landing. */
  snapshot(entry: ListedAction<S>): S;
  /** Lands one clock edit for `entry`. False when the player left. */
  landClock(from: number, to: number, entry: ListedAction<S>): Promise<boolean>;
  /** Lands one repeat of any other entry: its facts as it landed now. */
  land(entry: ListedAction<S>): Promise<ListedActionFacts | 'unlanded' | 'left'>;
  /** An entry with one or more repeats that could not land again. */
  dropped(entry: ListedAction<S>): void;
}

/**
 * `list` after every entry lands again in order on top of the re-rolled turn (Q16). Each keeps its place and hidden
 * flag, and its snapshots become the states before its new landings. Clock entries chain their spans from `end`, the
 * re-rolled turn's end, clamped at the opening (Q14); one that comes out at the same minute lands nothing. A repeat
 * that cannot land leaves the count, and an entry with none left leaves the list. A queued Skill goes on waiting. Null
 * when the player left.
 */
export async function relandEntries<S>(
  list: ActionList<S>, end: number, steps: ListRelanding<S>, calendar?: WorldCalendar,
): Promise<ListedAction<S>[] | null> {
  const next: ListedAction<S>[] = [];
  let now = end;
  for (const entry of list) {
    if (isWaiting(entry)) {
      next.push(entry);
      continue;
    }
    if (entry.facts.kind === 'clock') {
      const from = now;
      const to = clampClockEdit(from + entry.facts.to - entry.facts.from, from);
      const snapshot = steps.snapshot(entry);
      if (!sameStoryMinute(from, to, calendar) && !await steps.landClock(from, to, entry)) return null;
      next.push({ ...entry, facts: { kind: 'clock', from, to }, snapshots: [snapshot] });
      now = to;
      continue;
    }
    let facts: ListedActionFacts | null = null;
    const snapshots: S[] = [];
    for (let repeat = 0; repeat < entry.count; repeat++) {
      const snapshot = steps.snapshot(entry);
      const landed = await steps.land(entry);
      if (landed === 'left') return null;
      if (landed === 'unlanded') continue;
      facts = landed;
      snapshots.push(snapshot);
    }
    if (snapshots.length < entry.count) steps.dropped(entry);
    if (facts) next.push({ ...entry, facts, count: snapshots.length, snapshots });
  }
  return next;
}

/** An item with its quantity, as a line shows it. */
const countedLabel = (quantity: number, name: string): string =>
  (quantity > 1 ? i18n.t(($) => $.game.actionList.counted, { quantity, name }) : name);

/** A queued Skill's line on screen, with what it came to once sent. */
function useLine({ skill, targets: [target], outcome }: SkillFacts): string {
  const name = !target ? skill.name
    : i18n.t(($) => $.game.actionList.skill.onTarget, { skill: skill.name, target: target.owner.kind === 'you' ? i18n.t(($) => $.game.actionList.skill.yourself) : target.name });
  switch (outcome) {
    case undefined: return i18n.t(($) => $.game.actionList.skill.waiting, { skill: name });
    case 'hit': return i18n.t(($) => $.game.actionList.skill.hit, { skill: name });
    case 'miss': return i18n.t(($) => $.game.actionList.skill.missed, { skill: name });
    case 'unused': return i18n.t(($) => $.game.actionList.skill.unused, { skill: name });
  }
}

/** The entry's line on screen, written from its facts. A repeat adds ×N. */
export function entryLine(entry: Pick<ListedAction<unknown>, 'facts' | 'count'>): string {
  const { facts } = entry;
  const text = (() => {
    switch (facts.kind) {
      case 'use': return i18n.t(($) => $.game.actionList.used, { item: facts.item.name });
      case 'equip': return i18n.t(($) => $.game.actionList.equipped, { item: facts.item.name });
      case 'unequip': return i18n.t(($) => $.game.actionList.unequipped, { item: facts.item.name });
      case 'give': return i18n.t(($) => $.game.actionList.gave, { item: countedLabel(facts.quantity, facts.item.name), to: facts.to.name });
      case 'drop': return i18n.t(($) => $.game.actionList.dropped, { item: countedLabel(facts.quantity, facts.item.name) });
      case 'pickup': return i18n.t(($) => $.game.actionList.pickedUp, { item: countedLabel(facts.quantity, facts.item.name) });
      case 'delete': return i18n.t(($) => $.game.actionList.deleted, { item: countedLabel(facts.quantity, facts.item.name) });
      case 'edit': return i18n.t(($) => $.game.actionList.edited, { item: facts.item.name });
      case 'stat': {
        const values = { stat: facts.stat.name, from: Math.round(facts.from), to: Math.round(facts.to) };
        return facts.owner
          ? i18n.t(($) => $.game.actionList.statOwned, { ...values, owner: facts.owner.name })
          : i18n.t(($) => $.game.actionList.stat, values);
      }
      case 'trait': {
        const trait = facts.trait.name;
        if (facts.owner) {
          const owner = facts.owner.name;
          return facts.enabled
            ? i18n.t(($) => $.game.actionList.traitOnOwned, { owner, trait })
            : i18n.t(($) => $.game.actionList.traitOffOwned, { owner, trait });
        }
        return facts.enabled ? i18n.t(($) => $.game.actionList.traitOn, { trait }) : i18n.t(($) => $.game.actionList.traitOff, { trait });
      }
      case 'travel': return i18n.t(($) => $.game.actionList.traveled, { place: facts.to.name });
      case 'persona': return facts.to.name == null
        ? i18n.t(($) => $.game.actionList.personaNone)
        : i18n.t(($) => $.game.actionList.persona, { persona: facts.to.name });
      case 'option': return i18n.t(($) => $.game.actionList.option, {
        option: facts.option.name,
        from: booleanValueLabel(facts.from.id) ?? facts.from.name,
        to: booleanValueLabel(facts.to.id) ?? facts.to.name,
      });
      case 'clock': {
        const span = formatSpan(facts.to - facts.from);
        return facts.to >= facts.from ? i18n.t(($) => $.game.actionList.waited, { span }) : i18n.t(($) => $.game.actionList.setBack, { span });
      }
      case 'skill': return useLine(facts);
    }
  })();
  return entry.count > 1 ? i18n.t(($) => $.game.actionList.repeated, { line: text, times: entry.count }) : text;
}
