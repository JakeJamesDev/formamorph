// What a turn's scripts wrote to memory under the turn's key: its record on the stored turn, and the reset a stat
// re-roll makes them again from (Q14, Q18, Q35).

import type { AITurnResult } from '@/types';
import type { MemoryNote } from './memoryOverrides';
import { keepingTurns, nameKey, type NamedWrite } from './namedMemories';
import { isScriptPinOf, nextPinIndex, pinId, pinIndexOf, pinsOfTurn } from './scriptPins';
import { fieldsWith, remadeWrites, undoMemory, type MemoryFields, type MemoryRowChange, type RowState } from './memoryUndo';
import type { MemoryWrite, WorldWrites } from './statCodeExecutor';
import { deletedMemoryIds } from './turnTextEdits';

/** The part of a run's world writes a stat re-roll makes again: lines, pins, named writes, meets and the memory rows' verbs. */
export type TurnMemoryWrites = Pick<WorldWrites, 'memory' | 'pins' | 'namedWrites' | 'diary' | 'entities' | 'memoryWrites'>;

/** The stored turn's record of its script memory. */
export interface TurnScriptMemory {
  /** What the On Call and During AI Output runs wrote, which a re-roll lands again with no run. Absent ⇒ none. */
  kept?: TurnMemoryWrites;
  /** The script pins the turn made. Absent ⇒ none. */
  pins?: ScriptPin[];
  /** The ids of the entities the turn's scripts met, which were unmet before. Absent ⇒ none. */
  meets?: string[];
  /** The memory rows the turn's scripts edited, removed or judged, empty when they changed none. Absent ⇒ saved before
   *  the record, so a re-roll changes no row. */
  edits?: MemoryRowChange[];
}

/** One `memories.pin` line and its place in the calls of its runs, from 0. */
interface CalledPin {
  text: string;
  call: number;
}

/** A pin as a script made it. */
interface ScriptPin extends CalledPin {
  /** Its place among the turn's pins, which its note's id names. */
  place: number;
  /** A run after the landing made it: an item event, an Each Turn script, a switch or a player action. */
  later?: true;
}

/** The memory part of `writes`; undefined when they hold none. */
export function memoryPart(writes: WorldWrites | null | undefined): TurnMemoryWrites | undefined {
  if (!writes) return undefined;
  const { memory, pins, namedWrites, diary, memoryWrites } = writes;
  const entities = writes.entities?.filter(({ kind }) => kind === 'meet');
  const part: TurnMemoryWrites = {
    ...(memory?.length ? { memory } : {}), ...(pins?.length ? { pins } : {}), ...(namedWrites?.length ? { namedWrites } : {}),
    ...(diary?.length ? { diary } : {}), ...(entities?.length ? { entities } : {}), ...(memoryWrites?.length ? { memoryWrites } : {}),
  };
  return Object.keys(part).length ? part : undefined;
}

/** `record` with `pins` made at the places from `first`. */
function withPins(record: TurnScriptMemory, pins: readonly CalledPin[], first: number, later: boolean): TurnScriptMemory {
  if (!pins.length) return record;
  const made = pins.map(({ text, call }, index): ScriptPin => ({ place: first + index, text, call, ...(later ? { later: true } : {}) }));
  return { ...record, pins: [...record.pins ?? [], ...made] };
}

const called = (lines: readonly string[] = [], first = 0): CalledPin[] => lines.map((text, index) => ({ text, call: first + index }));

/** The record of a turn that landed `writes` and met `meets`, before its row changes land. `unrepeated` is the part a
 *  re-roll does not run again. Undefined when the turn's scripts did not run (`ran`) and it landed no script memory. */
export function turnScriptMemory(
  writes: WorldWrites | null, unrepeated: WorldWrites | undefined, meets: readonly string[], ran: boolean,
): TurnScriptMemory | undefined {
  const part = memoryPart(writes);
  if (!part && !ran) return undefined;
  const kept = memoryPart(unrepeated);
  return withPins({ ...(kept ? { kept } : {}), ...(meets.length ? { meets: [...meets] } : {}), edits: [] }, called(part?.pins), 0, false);
}

/** Whether `notes` or the turn hold script memory under the turn's key. */
const holdsTurnMemory = (turn: AITurnResult, notes: readonly MemoryNote[], turnId: string): boolean =>
  !!turn.codeMemory?.length || !!turn.codeDiaries
  || notes.some((note) => isScriptPinOf(note.id, turnId) || note.revisions?.some((revision) => revision.turnId === turnId));

/** Whether a re-roll can tell what the turn's scripts wrote. A turn saved before the record keeps its memory (Q17). */
export const knowsTurnMemory = (turn: AITurnResult, notes: readonly MemoryNote[], turnId: string): boolean =>
  turn.scriptMemory !== undefined || !holdsTurnMemory(turn, notes, turnId);

/** `turn` with what a run after its landing wrote joined to its record, over the `notes` that run found. After a re-roll,
 *  `pins` replaces the writes' own. The same turn when it was saved before the record, or the run wrote no turn memory. */
export function withLaterMemory(
  turn: AITurnResult, writes: WorldWrites, notes: readonly MemoryNote[], turnId: string, pins?: readonly CalledPin[],
): AITurnResult {
  const part = memoryPart(writes);
  if (!part || !knowsTurnMemory(turn, notes, turnId)) return turn;
  const record = turn.scriptMemory ?? {};
  const lastCall = Math.max(-1, ...(record.pins ?? []).flatMap(({ call, later }) => (later ? [call] : [])));
  return { ...turn, scriptMemory: withPins(record, pins ?? called(part.pins, lastCall + 1), nextPinIndex(notes, turnId), true) };
}

/** What the player changed of a turn's script memory, which a re-roll leaves alone (Q35). */
export interface PlayerChanges {
  /** The pins the player edited or deleted, as the script made them. */
  pins: ScriptPin[];
  /** Every other pin the turn made. */
  untouched: ScriptPin[];
  /** The named memories the player edited or deleted, by name key. */
  names: string[];
  /** The entries of the memory rows the player changed. Absent ⇒ the turn was saved before the record of them. */
  rows?: MemoryRowChange[];
}

/** `notes` without the turn's script memory, bar what the player changed. */
export function withoutTurnMemory(
  notes: readonly MemoryNote[], deleted: readonly string[], turnId: string, record: TurnScriptMemory | undefined,
): { notes: MemoryNote[]; changes: PlayerChanges } {
  const held = new Map(pinsOfTurn(notes, turnId).map((note) => [pinIndexOf(note), note]));
  const isChanged = ({ place, text }: ScriptPin) => {
    const note = held.get(place);
    return note !== undefined && (deleted.includes(note.id) || note.text !== text);
  };
  const made = record?.pins ?? [];
  const pins = made.filter(isChanged);
  const places = new Set(pins.map(({ place }) => place));
  const changed = new Set(notes.filter(({ id, revisions }) => revisions?.some((revision) => revision.turnId === turnId)
    && (deleted.includes(id) || revisions.at(-1)?.turnId === undefined)));
  const left = notes.flatMap((note): MemoryNote[] => {
    if (isScriptPinOf(note.id, turnId)) return places.has(pinIndexOf(note)) ? [note] : [];
    return changed.has(note) ? [note] : keepingTurns([note], (id) => id !== turnId);
  });
  return {
    notes: left,
    changes: { pins, untouched: made.filter((pin) => !places.has(pin.place)), names: [...changed].map((note) => nameKey(note.name ?? '')) },
  };
}

/** `fields` without what the turn's scripts wrote, bar what the player changed. Null for a turn saved before the record. */
export function withoutScriptMemory(
  fields: MemoryFields, turnId: string, turn: AITurnResult,
): { fields: MemoryFields; rows: RowState[]; changes: PlayerChanges } | null {
  if (!knowsTurnMemory(turn, fields.notes, turnId)) return null;
  const record = turn.scriptMemory;
  const undo = record?.edits && undoMemory(fields, record.edits);
  // The rows go back first, so a pin a script rewrote or removed reads as the script made it.
  const undone = undo ? fieldsWith(fields, undo.rows) : fields;
  const { notes, changes } = withoutTurnMemory(undone.notes, deletedMemoryIds(undone.textEdits), turnId, record);
  return { fields: { ...undone, notes }, rows: undo?.rows ?? [], changes: { ...changes, ...(undo ? { rows: undo.changed } : {}) } };
}

/** `writes` of a run after a stat re-roll's landing, which may change only the rows `changes` leaves it. */
export function remadeVerbs(writes: WorldWrites | undefined, changes: PlayerChanges | undefined): WorldWrites | undefined {
  if (!writes?.memoryWrites) return writes;
  const { memoryWrites, ...rest } = writes;
  const left = changes?.rows ? remadeWrites(memoryWrites, changes.rows) : [];
  return left.length ? { ...rest, memoryWrites: left } : rest;
}

/** A re-roll's `lines` to pin. Each pin the player changed takes out one line: the one with its text, else the one its
 *  call made, unless another pin of the turn has that text or that call. `later` lines come from runs after the landing. */
export function remadePins(lines: readonly string[], changes: PlayerChanges, later = false): CalledPin[] {
  const ofRun = (pin: ScriptPin) => !!pin.later === later;
  const untouched = changes.untouched.filter(ofRun);
  const texts = new Set(untouched.map(({ text }) => text));
  const calls = new Set(untouched.map(({ call }) => call));
  const taken = new Set<number>();
  const take = (at: number) => { if (at >= 0 && at < lines.length) taken.add(at); };
  const pins = changes.pins.filter(ofRun);
  const reworded = pins.filter(({ text, call }) => {
    const at = lines[call] === text && !taken.has(call) ? call : lines.findIndex((line, index) => line === text && !taken.has(index));
    take(at);
    return at < 0;
  });
  for (const { call } of reworded) if (!calls.has(call) && !texts.has(lines[call])) take(call);
  return called(lines).filter(({ call }) => !taken.has(call));
}

/** A re-roll's named writes that write over nothing the player changed. */
export const remadeNames = (writes: readonly NamedWrite[], changes: PlayerChanges): NamedWrite[] =>
  writes.filter((write) => !changes.names.includes(nameKey(write.name)));

/** A re-roll's `writes` with the pins they name moved to the places from `first` that `pins` land at. A verb on a pin that
 *  does not land is the player's pin's, and goes. */
function movedVerbs(
  { memoryWrites = [], pins: lines = [] }: Pick<WorldWrites, 'memoryWrites' | 'pins'>, turnId: string, pins: readonly CalledPin[], first: number,
): MemoryWrite[] {
  const landed = new Map(lines.map((_line, call) => {
    const at = pins.findIndex((pin) => pin.call === call);
    return [pinId(turnId, call), at < 0 ? null : pinId(turnId, first + at)];
  }));
  return memoryWrites.flatMap((write) => {
    const id = landed.get(write.id);
    return id === null ? [] : [id === undefined ? write : { ...write, id }];
  });
}

/** What a re-roll's landing makes of `writes`: the pins, named writes and row verbs that land, and the turn's new record. */
export function remadeMemory(
  record: TurnScriptMemory | undefined, writes: WorldWrites | null, meets: readonly string[], changes: PlayerChanges, turnId: string | undefined,
): { pins: string[]; namedWrites: NamedWrite[]; memoryWrites: MemoryWrite[]; record: TurnScriptMemory | undefined } {
  const pins = remadePins(writes?.pins ?? [], changes);
  const namedWrites = remadeNames(writes?.namedWrites ?? [], changes);
  const lines = pins.map(({ text }) => text);
  const first = Math.max(-1, ...changes.pins.map(({ place }) => place)) + 1;
  const moved = turnId === undefined || !writes ? writes?.memoryWrites : movedVerbs(writes, turnId, pins, first);
  const memoryWrites = changes.rows ? remadeWrites(moved, changes.rows) : [];
  if (!record && !memoryPart(writes)) return { pins: lines, namedWrites, memoryWrites, record: undefined };
  const base: TurnScriptMemory = {
    ...(record?.kept ? { kept: record.kept } : {}), ...(changes.pins.length ? { pins: changes.pins } : {}),
    ...(meets.length ? { meets: [...meets] } : {}), ...(changes.rows ? { edits: changes.rows } : {}),
  };
  return { pins: lines, namedWrites, memoryWrites, record: withPins(base, pins, first, false) };
}

/** `now` with the turn's script memory put back as `then` held it, after a stopped re-roll left `reset`. A note the
 *  player changed during the re-roll keeps that change. */
export function withTurnMemoryBack(
  now: readonly MemoryNote[], then: readonly MemoryNote[], reset: readonly MemoryNote[], turnId: string,
): MemoryNote[] {
  const settled = (note: MemoryNote | undefined) => JSON.stringify(note ? keepingTurns([note], (id) => id !== turnId)[0] ?? null : null);
  const nowById = new Map(now.map((note) => [note.id, note]));
  const resetById = new Map(reset.map((note) => [note.id, note]));
  const thenIds = new Set(then.map((note) => note.id));
  const back = then.flatMap((note): MemoryNote[] => {
    const left = resetById.get(note.id);
    // The reset took it, so any note with its id is the re-roll's.
    if (!left) return [note];
    const held = nowById.get(note.id);
    if (!held) return [];
    return [settled(held) === settled(left) ? note : held];
  });
  const added = now.filter((note) => !thenIds.has(note.id) && !isScriptPinOf(note.id, turnId)
    && !note.revisions?.every((revision) => revision.turnId === turnId));
  return [...back, ...added];
}
