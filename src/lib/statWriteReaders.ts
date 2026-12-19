// The readers of a run's stat writes. Plain functions over plain rows, so the sandbox side can run them too.

import type { CodeBounds } from '@/types';
import type { OwnerStatWrites, StatCodeFailure, StatNumbers, StatWrite } from './statCodeExecutor';

/** The bounds a stat's code may set on itself, in the order the host reads them back. */
export const CODE_BOUND_FIELDS = ['min', 'max', 'regen'] as const satisfies readonly (keyof CodeBounds)[];
export type CodeBoundField = (typeof CODE_BOUND_FIELDS)[number];

/** The fields a write reaches on every stat, whatever route reaches it. Every other stat field is read-only. */
export const SELF_WRITABLE_FIELDS: readonly string[] = ['value', ...CODE_BOUND_FIELDS, 'hidden'];

/** How code names an entry of `root`: dot syntax for an identifier, brackets otherwise. */
export const memberPath = (root: string, name: string) =>
  /^[A-Za-z_$][\w$]*$/.test(name) ? `${root}.${name}` : `${root}[${JSON.stringify(name)}]`;

/** How code names an entity: through `entities`, or through `persona` for the empty persona. */
export const entityPath = (entity: string) => (entity ? memberPath('entities', entity) : 'persona');

/** The names in a reader's list of written read-only fields, each as the path code spelled it. */
export const readOnlyPaths = (path: string, fields: unknown): string[] =>
  (Array.isArray(fields) ? fields : []).filter((field): field is string => typeof field === 'string').map((field) => `${path}.${field}`);

const isWritableField = (field: unknown): field is 'value' | CodeBoundField | 'hidden' =>
  typeof field === 'string' && SELF_WRITABLE_FIELDS.includes(field);

/** Why a stat write fails its run. */
export type StatWriteError = { error: string; kind: StatCodeFailure };

/** The fields of a stat map entry a reader needs. */
export interface StatWriteEntry {
  id: string;
  name: string;
  value: number;
  enabled: boolean;
}

/** The stat map behind one entity entry. An entry no entity stands behind has no `id`. */
export interface StatOwnerEntry {
  id?: string;
  entries: readonly StatWriteEntry[];
}

/** What a run wrote through one stat map. */
export interface StatMapWrites {
  writes: StatWrite[];
  unknown: string[];
  disabled: string[];
  readOnly: string[];
}

/** What the run wrote through one stat map, from its reader's rows. A value is a write when it changed; a
 *  bound or `hidden` is a write whenever it was assigned. A write is kept on a live stat, and ignored and
 *  reported on an unknown name or a switched-off stat. A number field written anything but a finite number,
 *  or `hidden` anything but a boolean, fails the run. `readOnly` lists the read-only fields on the map's
 *  entries; a `self` that is an entry reports under its path in the map. */
export function readStatWrites(
  rows: unknown,
  entries: readonly StatWriteEntry[],
  /** How code names the map. */
  root: string,
): StatMapWrites | StatWriteError {
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  const writes: StatWrite[] = [];
  const unknown: string[] = [];
  const disabled: string[] = [];
  const readOnly: string[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!Array.isArray(row) || typeof row[0] !== 'string') continue;
    const [name, readOnlyFields, assigned] = row as [string, unknown, unknown];
    const path = memberPath(root, name);
    if (readOnlyFields === null) { readOnly.push(path); continue; }
    readOnly.push(...readOnlyPaths(path, readOnlyFields));
    const entry = byName.get(name);
    const fields: Partial<StatNumbers> & { hidden?: boolean } = {};
    for (const pair of Array.isArray(assigned) ? assigned : []) {
      if (!Array.isArray(pair) || !isWritableField(pair[0])) continue;
      const [field, written] = pair as [keyof StatNumbers | 'hidden', unknown];
      if (field === 'hidden') {
        if (typeof written !== 'boolean') return { error: `${path}.hidden must be true or false`, kind: 'bad-write' };
        fields.hidden = written;
        continue;
      }
      // An unknown name has no value to keep, so any assignment through it is a write.
      if (field === 'value' && entry && Object.is(written, entry.value)) continue;
      if (typeof written !== 'number' || !Number.isFinite(written)) {
        return { error: `${path}.${field} must be a finite number`, kind: 'non-number' };
      }
      fields[field] = written;
    }
    const written = Object.keys(fields);
    if (!written.length) continue;
    if (!entry || !entry.enabled) {
      (entry ? disabled : unknown).push(...written.map((field) => `${path}.${field}`));
      continue;
    }
    writes.push({ id: entry.id, name, ...fields });
  }
  return { writes, unknown, disabled, readOnly };
}

/** What the run wrote through each entity entry's stat map but `owner.stats`, keyed by entity id. `ownerOf` finds
 *  the entry behind a code name, '' for the persona. A write through an entry no entity stands behind, an unknown
 *  name or the empty persona, is an unknown stat. */
export function readEntityStatWrites(
  dump: string,
  ownerOf: (key: string) => StatOwnerEntry | undefined,
): (Omit<StatMapWrites, 'writes'> & { owners: OwnerStatWrites[] }) | StatWriteError {
  const parsed: unknown = JSON.parse(dump);
  const out = { owners: [] as OwnerStatWrites[], unknown: [] as string[], disabled: [] as string[], readOnly: [] as string[] };
  for (const row of Array.isArray(parsed) ? parsed : []) {
    if (!Array.isArray(row) || typeof row[0] !== 'string') continue;
    const [key, isUnknown, rows] = row as [string, unknown, unknown];
    const entity = isUnknown === true ? undefined : ownerOf(key);
    const root = `${entity ? entityPath(key) : memberPath('entities', key)}.stats`;
    const read = readStatWrites(rows, entity ? entity.entries : [], root);
    if ('error' in read) return read;
    out.unknown.push(...read.unknown);
    out.disabled.push(...read.disabled);
    out.readOnly.push(...read.readOnly);
    if (!read.writes.length) continue;
    if (entity?.id) out.owners.push({ ownerId: entity.id, writes: read.writes });
    else {
      out.unknown.push(...read.writes.flatMap(({ id: _id, name, ...fields }) =>
        Object.keys(fields).map((field) => `${memberPath(root, name)}.${field}`)));
    }
  }
  return out;
}
