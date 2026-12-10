/**
 * The field reader for card blocks: the fenced blocks a Formaquestion reply drafts world items in. Each kind of
 * card passes its own schema.
 */

/** A field of a card block and the labels that start it. */
export interface BlockField<K extends string> {
  key: K;
  /** Labels in lowercase, single-spaced. */
  labels: readonly string[];
  /**
   * A multiline field runs to the next known label. A single-line field takes its first non-empty value, with one
   * markdown wrapper stripped; its further lines go to the schema's body field.
   */
  multiline: boolean;
}

/** One kind of card block: its fields and the field that takes the lines outside a field. */
export interface BlockSchema<K extends string> {
  fields: readonly BlockField<K>[];
  /** The multiline field that also takes every line outside a field: lines before the first label and the lines after a single-line value. */
  body: K;
}

/** The fields a block holds, and each single-line field that has more than one label line. */
export interface BlockFields<K extends string> {
  values: Partial<Record<K, string>>;
  repeated: K[];
}

const MARKERS = /^\s*(?:(?:[-*+>]|\d+[.)]|#{1,6})[ \t]+)*/;
/** A label line, after any list, heading or quote markers and one markdown wrapper around the label. */
const LABEL_LINE = /^\s*(?:(?:[-*+>]|\d+[.)]|#{1,6})[ \t]+)*(\*\*|__|\*|_|`)?([A-Za-z]+(?:[ \t]+[A-Za-z]+){0,2})(?:\1[ \t]*:|[ \t]*:\1)(.*)$/;
const WRAPPERS = ['**', '__', '*', '_', '`'];

const labelKey = (label: string) => label.toLowerCase().replace(/\s+/g, ' ');
/** Strips one wrapper that pairs around the whole text; `**Ash** and **Birch**` stays as written. */
const unwrap = (value: string) => {
  const trimmed = value.trim();
  for (const mark of WRAPPERS) {
    if (!trimmed.startsWith(mark) || !trimmed.endsWith(mark) || trimmed.length <= mark.length * 2) continue;
    const inner = trimmed.slice(mark.length, -mark.length);
    return inner.includes(mark) ? trimmed : inner.trim();
  }
  return trimmed;
};
const joinLines = (lines: readonly string[]) => lines.join('\n').trim();

/** A known field's label line and its value; a wrapper around the whole line (`**Name: Ash**`) also counts. */
function labelOf<K extends string>(line: string, byLabel: ReadonlyMap<string, BlockField<K>>): { field: BlockField<K>; value: string } | null {
  for (const candidate of [line, unwrap(line.replace(MARKERS, ''))]) {
    const label = LABEL_LINE.exec(candidate);
    const field = label && byLabel.get(labelKey(label[2]));
    if (label && field) return { field, value: label[3].trimStart() };
  }
  return null;
}

/**
 * Reads a block's fields. Only the schema's labels start a field, in any order and in any case; every other line
 * is text. Lines outside a field go to the body field in the order they appear. A second label of a multiline
 * field stays text in that field.
 */
export function readBlockFields<K extends string>(block: string, schema: BlockSchema<K>): BlockFields<K> {
  const byLabel = new Map(schema.fields.flatMap((field) => field.labels.map((label) => [label, field] as const)));
  const multilineText = new Map<K, string[]>([[schema.body, []]]);
  const singleValues = new Map<K, string>();
  const repeated: K[] = [];
  const opened = new Set<K>();
  let current: BlockField<K> | null = null;
  const bodyLines = () => multilineText.get(schema.body) ?? [];

  const addText = (line: string) => {
    if (current?.multiline) multilineText.get(current.key)?.push(line);
    else if (current && !singleValues.get(current.key) && line.trim()) singleValues.set(current.key, unwrap(line));
    else bodyLines().push(line);
  };

  for (const line of block.split(/\r?\n/)) {
    const label = labelOf(line, byLabel);
    if (!label) {
      addText(line);
      continue;
    }
    const { field, value } = label;
    if (field.multiline) {
      const lines = multilineText.get(field.key) ?? [];
      lines.push(opened.has(field.key) ? line : value);
      multilineText.set(field.key, lines);
      opened.add(field.key);
      current = field;
      continue;
    }
    if (singleValues.get(field.key)) {
      if (!repeated.includes(field.key)) repeated.push(field.key);
      continue;
    }
    singleValues.set(field.key, unwrap(value));
    current = field;
  }

  const values: Partial<Record<K, string>> = {};
  for (const [key, value] of singleValues) if (value) values[key] = value;
  for (const [key, lines] of multilineText) {
    const joined = joinLines(lines);
    if (joined) values[key] = joined;
  }
  return { values, repeated };
}
