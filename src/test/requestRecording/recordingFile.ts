/**
 * The recording's file form, and the comparison against it. A line that repeats is stored once, and so is a
 * text and a request.
 */
import type { FlatRequest } from './cases';

export interface RecordingFile {
  /** The preset values a user had stored when the recording was first made. Recording again keeps them. */
  storedValues: Record<string, number>;
  lines: string[];
  /** Each text as indexes into `lines`. */
  texts: number[][];
  /** Each request as field → index into `texts`. */
  requests: Record<string, number>[];
  /** Case name → index into `requests`. */
  cases: Record<string, number>;
}

export interface Recording {
  storedValues: Record<string, string>;
  cases: Record<string, FlatRequest>;
}

function pool<T>(keyOf: (item: T) => string) {
  const items: T[] = [];
  const at = new Map<string, number>();
  const put = (item: T): number => {
    const key = keyOf(item);
    let index = at.get(key);
    if (index === undefined) at.set(key, index = items.push(item) - 1);
    return index;
  };
  return { items, put };
}

const mapValues = <T, U>(record: Record<string, T>, each: (value: T) => U): Record<string, U> =>
  Object.fromEntries(Object.entries(record).map(([key, value]) => [key, each(value)]));

export function encode({ storedValues, cases }: Recording): RecordingFile {
  const lines = pool<string>((line) => line);
  const texts = pool<number[]>((ids) => ids.join(' '));
  const requests = pool<Record<string, number>>((request) => JSON.stringify(request));
  const text = (value: string) => texts.put(value.split('\n').map((line) => lines.put(line)));
  return {
    storedValues: mapValues(storedValues, text),
    cases: mapValues(cases, (request) => requests.put(mapValues(request, text))),
    lines: lines.items,
    texts: texts.items,
    requests: requests.items,
  };
}

export function decode(file: RecordingFile): Recording {
  const text = (id: number) => file.texts[id].map((line) => file.lines[line]).join('\n');
  return {
    storedValues: mapValues(file.storedValues, text),
    cases: mapValues(file.cases, (id) => mapValues(file.requests[id], text)),
  };
}

/** One entry a line, so a new recording gives a readable diff. */
export function serialize(file: RecordingFile): string {
  const list = (items: readonly unknown[]) => `[\n${items.map((item) => JSON.stringify(item)).join(',\n')}\n]`;
  const record = (entries: Record<string, number>) =>
    `{\n${Object.entries(entries).map(([key, value]) => `${JSON.stringify(key)}:${value}`).join(',\n')}\n}`;
  return `{\n"storedValues":${record(file.storedValues)},\n"cases":${record(file.cases)},\n"lines":${list(file.lines)},\n`
    + `"texts":${list(file.texts)},\n"requests":${list(file.requests)}\n}\n`;
}

const AROUND = 40;

/** Where `built` first differs from `recorded`, or null when both are the same whole strings. */
export function firstDifference(recorded: FlatRequest, built: FlatRequest): string | null {
  for (const field of new Set([...Object.keys(built), ...Object.keys(recorded)])) {
    const [was, is] = [recorded[field], built[field]];
    if (was === is) continue;
    if (was === undefined) return `${field} is new: ${JSON.stringify(is.slice(0, AROUND * 2))}`;
    if (is === undefined) return `${field} is gone: ${JSON.stringify(was.slice(0, AROUND * 2))}`;
    let at = 0;
    while (was[at] === is[at]) at++;
    const near = (value: string) => JSON.stringify(value.slice(Math.max(0, at - AROUND), at + AROUND));
    return `${field} differs at character ${at}\n  recorded ${near(was)}\n  built    ${near(is)}`;
  }
  return null;
}
