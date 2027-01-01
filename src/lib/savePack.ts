/**
 * The Save Codec's file form. A save file holds the current state in full and each older state as its difference
 * from the next newer one, because JSON cannot share the values that the states repeat.
 */
import { lockedFormat, stampContent } from './contentFormat';
import { FORMAT_FIELD, stampedFormat } from './contentStamp';
import { fixedEnglish } from './fixedEnglish';
import { PACKED_HISTORY_FIELD, detectSaveFormat } from './saveFormat';
import { isSaveEnvelope, migrateSave } from './version';

/** A value as its difference from a base value: the whole value, a list's length and changed entries, or a record's
 *  changed and removed keys. `{}` is no difference. */
type Delta =
  | [value: unknown]
  | { n: number; at?: Record<string, Delta> }
  | { at?: Record<string, Delta>; gone?: string[] };

type PlainRecord = Record<string, unknown>;

/** By tag, not prototype: a structured clone can come from another realm, and a Date must never read as a record. */
const isPlainRecord = (value: unknown): value is PlainRecord => Object.prototype.toString.call(value) === '[object Object]';

/** The keys JSON writes. */
const writtenKeys = (record: PlainRecord): string[] => Object.keys(record).filter((key) => record[key] !== undefined);

const sameKeys = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((key, i) => key === b[i]);

/** Whether the keys kept from `base`, then the new ones, come out in the order of `keys`. */
const keepsOrder = (base: readonly string[], keys: readonly string[]): boolean => {
  if (sameKeys(base, keys)) return true;
  const wanted = new Set(keys);
  return sameKeys(Object.keys(Object.fromEntries([...base.filter((key) => wanted.has(key)), ...keys].map((key) => [key, 0]))), keys);
};

/** `value` as its difference from `base`; undefined when they are equal. */
function deltaOf(base: unknown, value: unknown): Delta | undefined {
  if (base === value) return undefined;
  if (Array.isArray(base) && Array.isArray(value)) {
    const at: Record<string, Delta> = {};
    let changed = false;
    for (let i = 0; i < value.length; i++) {
      const delta: Delta | undefined = i < base.length ? deltaOf(base[i], value[i]) : [value[i]];
      if (!delta) continue;
      at[i] = delta;
      changed = true;
    }
    if (changed) return { n: value.length, at };
    return base.length === value.length ? undefined : { n: value.length };
  }
  if (!isPlainRecord(base) || !isPlainRecord(value)) return [value];
  const baseKeys = writtenKeys(base);
  const keys = writtenKeys(value);
  if (!keepsOrder(baseKeys, keys)) return [value];
  const had = new Set(baseKeys);
  const has = new Set(keys);
  const at = keys.flatMap((key): [string, Delta][] => {
    const delta: Delta | undefined = had.has(key) ? deltaOf(base[key], value[key]) : [value[key]];
    return delta ? [[key, delta]] : [];
  });
  const gone = baseKeys.filter((key) => !has.has(key));
  if (!at.length && !gone.length) return undefined;
  // `fromEntries` defines each key, so a player's `__proto__` stays a key.
  return { ...(at.length && { at: Object.fromEntries(at) }), ...(gone.length && { gone }) };
}

/** A packed save whose history cannot be rebuilt. */
export class DamagedSaveError extends Error {
  constructor() {
    super(fixedEnglish('The packed history of this save is damaged.'));
  }
}

/** The value `delta` describes, its equal parts shared with `base`. Throws {@link DamagedSaveError} on any mismatch. */
function applyDelta(base: unknown, delta: unknown): unknown {
  if (Array.isArray(delta)) {
    if (delta.length !== 1) throw new DamagedSaveError();
    return delta[0];
  }
  if (!isPlainRecord(delta) || (delta.at !== undefined && !isPlainRecord(delta.at))) throw new DamagedSaveError();
  const isList = 'n' in delta;
  if (!Object.keys(delta).every((key) => key === 'at' || (isList ? key === 'n' : key === 'gone'))) throw new DamagedSaveError();
  const changes = Object.entries(delta.at ?? {});
  /** A changed part; one that `base` lacks must be whole. */
  const changedPart = (held: boolean, part: unknown, change: unknown): unknown => {
    if (!held && !Array.isArray(change)) throw new DamagedSaveError();
    return applyDelta(part, change);
  };

  if (isList) {
    const length = delta.n;
    if (!Array.isArray(base) || typeof length !== 'number' || !Number.isInteger(length) || length < 0) throw new DamagedSaveError();
    const list: unknown[] = base.slice(0, length);
    let added = 0;
    for (const [key, change] of changes) {
      const index = Number(key);
      if (String(index) !== key || !Number.isInteger(index) || index < 0 || index >= length) throw new DamagedSaveError();
      if (index >= base.length) added++;
      list[index] = changedPart(index < base.length, base[index], change);
    }
    if (added !== Math.max(0, length - base.length)) throw new DamagedSaveError();
    return list;
  }

  const gone = delta.gone ?? [];
  if (!isPlainRecord(base) || !Array.isArray(gone) || !gone.every((key) => typeof key === 'string' && Object.hasOwn(base, key))) throw new DamagedSaveError();
  if (!changes.length && !gone.length) return base;
  const removed = new Set<string>(gone);
  return Object.fromEntries([
    ...Object.entries(base).filter(([key]) => !removed.has(key)),
    ...changes.map(([key, change]): [string, unknown] => {
      const held = Object.hasOwn(base, key);
      return [key, changedPart(held, held ? base[key] : undefined, change)];
    }),
  ]);
}

const isPacked = (record: object): boolean => Object.hasOwn(record, PACKED_HISTORY_FIELD);

const isLocked = (record: object): boolean => lockedFormat('save', record) !== undefined;

/**
 * `record` in the packed form, with the format that form needs. A locked record, a packed one and one that is no
 * flat envelope are returned unchanged.
 */
export function packSave(record: object): object {
  const { currentState, stateHistory } = record as PlainRecord;
  if (isLocked(record) || isPacked(record)) return record;
  if (!isPlainRecord(currentState) || !Array.isArray(stateHistory) || !stateHistory.every(isPlainRecord)) return record;
  return {
    ...record,
    // Formamorph 2.2 to 3.9 check no format, but refuse a save whose history is not a list.
    stateHistory: null,
    [FORMAT_FIELD]: Math.max(detectSaveFormat(record), detectSaveFormat({ [PACKED_HISTORY_FIELD]: [] })),
    [PACKED_HISTORY_FIELD]: stateHistory.map((state, i) => deltaOf(stateHistory[i + 1] ?? currentState, state) ?? {}),
  };
}

/**
 * The save that {@link packSave} packed, with the format its own content needs. Equal values are one object across
 * the states. A locked record and one that is not packed are returned unchanged. Throws {@link DamagedSaveError}.
 */
export function unpackSave<T extends object>(record: T): T {
  if (!isPacked(record) || isLocked(record)) return record;
  const { [PACKED_HISTORY_FIELD]: packed, ...rest } = record as PlainRecord;
  if (!isPlainRecord(rest.currentState) || !Array.isArray(packed)) throw new DamagedSaveError();
  const stateHistory: unknown[] = new Array(packed.length);
  let base: unknown = rest.currentState;
  for (let i = packed.length - 1; i >= 0; i--) {
    base = applyDelta(base, packed[i]);
    if (!isPlainRecord(base)) throw new DamagedSaveError();
    stateHistory[i] = base;
  }
  const save = { ...rest, stateHistory };
  return { ...save, [FORMAT_FIELD]: detectSaveFormat(save) } as object as T;
}

/** {@link unpackSave} for a store or a backup, where one damaged record must not stop the others: it is returned
 *  unchanged, and only its own load fails. */
export function unpackSaveOrKeep<T extends object>(record: T): T {
  try {
    return unpackSave(record);
  } catch {
    return record;
  }
}

/** `record` in the current shape when it is a v1.2 envelope: the file's stamp replaces the numeric `version` that marks one. */
const withoutNumericVersion = (record: object): object =>
  (isSaveEnvelope(record) && typeof record.version === 'number' && !isLocked(record) ? migrateSave(record) : record);

/** The content of a save file: packed and stamped. A locked save keeps the format it needs, which this app's
 *  detector cannot see. */
export function saveFileContent(record: object): Record<string, unknown> {
  const packed = packSave(withoutNumericVersion(record));
  const stamped = stampContent('save', packed);
  return isPacked(packed) || isLocked(packed) ? { ...stamped, [FORMAT_FIELD]: stampedFormat(packed) ?? stamped[FORMAT_FIELD] } : stamped;
}
