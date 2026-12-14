/**
 * Splits an oversized docs section into parts at block boundaries: top-level list items, paragraphs, code
 * fences and table rows. Each part keeps the heading line. A part that starts inside a table repeats its
 * header row. A list item over the limit splits at its nested items, and each part repeats its lead line.
 * Text that still does not fit splits at a line break or sentence end, else at a space, else at the limit.
 * A code block or table row that does not fit is cut, with a marker.
 */

import { FENCE } from './headingAnchors';

/** The line that ends a block cut to fit the limit. */
// eslint-disable-next-line no-restricted-syntax -- guide text the model reads (Q7, Q15)
export const SECTION_CUT_MARKER = '*[Cut for length. The full text is on the wiki page.]*';
/** The same line for world text, which no wiki page holds. */
// eslint-disable-next-line no-restricted-syntax -- world text the model reads
export const WORLD_CUT_MARKER = '*[Cut for length.]*';

const TOP_LEVEL_ITEM = /^(?:[-*+]|\d+[.)])\s/;
const ANY_ITEM = /^(\s*)(?:[-*+]|\d+[.)])\s/;
const TABLE_ROW = /^\s{0,3}\|/;
const TABLE_SEPARATOR = /^\s{0,3}\|[\s:|-]+\|\s*$/;
/** A fence at any depth, so a fence inside a list item never splits as text. */
const ANY_FENCE = /^\s*(```|~~~)/;
const HEADING_LINE = /^\s{0,3}#{1,6}(?:\s|$)/;
const BARE_MARKER = /^\s*(?:[-*+]|\d+[.)])\s*$/;
const SENTENCE_END = /[.!?…]["'”’»)\]*_]*(?=\s)|[。！？]["'”’」』)\]*_]*/g;

/** A line that a part repeats when it starts inside the block that owns it. Compared by identity. */
interface HeaderLine {
  text: string;
}

interface Block {
  lines: string[];
  /** The table header or list lead lines above this block, outermost first. */
  header: HeaderLine[];
  isListItem: boolean;
  /** A code fence or table rows: cut when too long, never split as text. */
  whole?: boolean;
}

function isBlank(line: string): boolean {
  return line.trim() === '';
}

/** The blocks of a section body, each with the blank lines that follow it. */
function blocksOf(body: string[]): Block[] {
  const blocks: Block[] = [];
  const addBlock = (lines: string[], header: HeaderLine[] = [], isListItem = false) => blocks.push({ lines, header, isListItem });
  let i = 0;
  while (i < body.length) {
    const line = body[i];
    if (isBlank(line)) {
      blocks.at(-1)?.lines.push(line);
      i++;
      continue;
    }
    const fence = FENCE.exec(line);
    let end = i + 1;
    if (fence) {
      while (end < body.length && FENCE.exec(body[end])?.[1] !== fence[1]) end++;
      addBlock(body.slice(i, end + 1));
      i = end + 1;
      continue;
    }
    if (TABLE_ROW.test(line)) {
      end = i;
      while (end < body.length && TABLE_ROW.test(body[end])) end++;
      const rows = body.slice(i, end);
      const hasHeader = rows.length > 1 && TABLE_SEPARATOR.test(rows[1]);
      const header = hasHeader ? rows.slice(0, 2).map((text) => ({ text })) : [];
      if (hasHeader && rows.length === 2) addBlock(rows.slice(0, 2));
      for (const row of hasHeader ? rows.slice(2) : rows) addBlock([row], header);
    } else if (TOP_LEVEL_ITEM.test(line)) {
      // An item runs on through indented lines, lazy continuation lines, and blank lines before indented ones.
      while (end < body.length && !TOP_LEVEL_ITEM.test(body[end])) {
        if (isBlank(body[end]) && !/^\s/.test(body[end + 1] ?? '')) break;
        end++;
      }
      addBlock(body.slice(i, end), [], true);
    } else {
      while (end < body.length && !isBlank(body[end])) end++;
      addBlock(body.slice(i, end));
    }
    i = end;
  }
  return blocks;
}

const render = (lines: string[]) => lines.join('\n').trimEnd();

/** The shortest piece worth cutting off long text. Lines above text that leave less room cannot repeat per part. */
const minPiece = (limit: number) => Math.ceil(limit / 10);

/** A list item over the limit as its nested items, each under the item's lead lines; else the item itself. */
function expandItem(block: Block, limit: number): Block[] {
  if (!block.isListItem || render(block.lines).length <= limit) return [block];
  const indents = block.lines.slice(1).flatMap((line) => {
    const item = ANY_ITEM.exec(line);
    return item ? [item[1].length] : [];
  });
  const parentIndent = ANY_ITEM.exec(block.lines[0])?.[1].length ?? 0;
  const childIndent = Math.min(...indents.filter((indent) => indent > parentIndent));
  if (!Number.isFinite(childIndent)) return [block];
  const starts = block.lines.flatMap((line, k) => (k > 0 && ANY_ITEM.exec(line)?.[1].length === childIndent ? [k] : []));
  const header = [...block.header, ...block.lines.slice(0, starts[0]).filter((line) => !isBlank(line)).map((text) => ({ text }))];
  // Lead lines that fill a part cannot repeat, so the item stays one block and splits as text.
  if (render(header.map(({ text }) => text)).length > limit - minPiece(limit)) return [block];
  return starts.flatMap((start, k) =>
    expandItem({ lines: block.lines.slice(start, starts[k + 1]), header, isListItem: true }, limit),
  );
}

/**
 * A block as its runs of text and its code fences and table rows. A short run above a fence or table, such as a
 * heading or a label, stays with it.
 */
function segmentsOf(block: Block, shortLead: number): Block[] {
  const { lines } = block;
  const segments: Block[] = [];
  const add = (from: number, to: number, whole: boolean) => segments.push({ ...block, lines: lines.slice(from, to), whole });
  let start = 0;
  let i = 0;
  while (i < lines.length) {
    const fence = ANY_FENCE.exec(lines[i])?.[1];
    if (!fence && !TABLE_ROW.test(lines[i])) {
      i++;
      continue;
    }
    let end = i + 1;
    if (fence) {
      while (end < lines.length && ANY_FENCE.exec(lines[end])?.[1] !== fence) end++;
      end++;
    } else {
      while (end < lines.length && TABLE_ROW.test(lines[end])) end++;
    }
    while (end < lines.length && isBlank(lines[end])) end++;
    if (render(lines.slice(start, i)).length <= shortLead) add(start, end, true);
    else {
      add(start, i, false);
      add(i, end, true);
    }
    start = i = end;
  }
  if (start < lines.length) add(start, lines.length, false);
  return segments;
}

/** Whether `text` holds more than headings and list markers, so a part can end after it. */
const holdsText = (text: string) =>
  text.split('\n').some((line) => !isBlank(line) && !HEADING_LINE.test(line) && !BARE_MARKER.test(line));

/** Where to end a part of at most `room` characters: a line break or sentence end, else a space, else `room`. */
function breakIndex(text: string, room: number): number {
  const sentenceEnds = [...text.slice(0, room + 1).matchAll(SENTENCE_END)].map((end) => end.index + end[0].length);
  const atEnd = Math.max(text.lastIndexOf('\n', room), ...sentenceEnds.filter((end) => end <= room));
  for (const at of [atEnd, text.lastIndexOf(' ', room)]) {
    if (at > 0 && holdsText(text.slice(0, at))) return at;
  }
  // Never between the two halves of one character.
  return /[\uD800-\uDBFF]/.test(text.charAt(room - 1)) ? room - 1 : room;
}

/** The first part of `text` and the rest, which keeps its indent when the part ends at a line. */
function takePiece(text: string, room: number): [string, string] {
  const at = breakIndex(text, room);
  const rest = text.slice(at);
  return [text.slice(0, at).trimEnd(), rest.startsWith('\n') ? rest.replace(/^\n+/, '') : rest.trimStart()];
}

/** The marker of the code fence still open at the end of `lines`, or null. */
export function openFence(lines: readonly string[]): string | null {
  let fence: string | null = null;
  for (const line of lines) {
    const marker = FENCE.exec(line)?.[1] ?? null;
    if (marker !== null && fence === null) fence = marker;
    else if (marker !== null && marker === fence) fence = null;
  }
  return fence;
}

/**
 * Cuts `text` to the limit, at a line break when that keeps part of the block, and adds the marker; a cut code
 * fence is closed first.
 *
 * @param lead - The length of the heading and header lines above the block that is cut
 */
function cutToLimit(text: string, limit: number, marker: string, lead: number): string {
  const room = limit - marker.length - '\n```\n\n'.length;
  const breakAt = text.lastIndexOf('\n', room);
  // A break that keeps none of the block would drop it whole, so then the cut goes inside a line.
  const keepsSome = breakAt > lead && text.slice(lead, breakAt).split('\n').some((line) => holdsText(line) && !ANY_FENCE.test(line));
  const kept = text.slice(0, keepsSome ? breakAt : room).trimEnd();
  const fence = openFence(kept.split('\n'));
  return `${kept}${fence ? `\n${fence}` : ''}\n\n${marker}`;
}

/**
 * The parts of one section's markdown, each at most `limit` characters; one part when it fits.
 *
 * @param hasHeading - Whether the first line is the section's heading, which every part repeats
 * @param marker - The line that ends a cut block
 */
export function sectionParts(markdown: string, hasHeading: boolean, limit: number, marker = SECTION_CUT_MARKER): string[] {
  if (markdown.length <= limit) return [markdown];
  const lines = markdown.split('\n');
  const opening = hasHeading ? [lines[0], ''] : [];
  const parts: { lines: string[]; lead: number }[] = [];
  let current: string[] = [...opening];
  let lead = 0;
  let openHeader: HeaderLine[] = [];
  /** The part with the block added, writing only the header lines the part has not already opened. */
  const withBlock = (part: string[], block: Block, open: HeaderLine[]) => {
    let shared = 0;
    while (shared < open.length && open[shared] === block.header[shared]) shared++;
    return [...part, ...block.header.slice(shared).map((line) => line.text), ...block.lines];
  };
  /** The characters `part` holds before the block's own text; by default a part that holds only the block. */
  const leadOf = (block: Block, part = opening, open: HeaderLine[] = []) =>
    render(withBlock(part, { ...block, lines: ['x'] }, open)).length - 1;
  const isTooLong = (block: Block) => leadOf(block) + render(block.lines).length > limit;
  const close = () => {
    parts.push({ lines: current, lead });
    current = [...opening];
    openHeader = [];
  };
  const add = (block: Block) => {
    if (render(withBlock(current, block, openHeader)).length > limit && current.length > opening.length) close();
    if (current.length === opening.length) lead = leadOf(block);
    current = withBlock(current, block, openHeader);
    openHeader = block.header;
  };
  const blocks = blocksOf(hasHeading ? lines.slice(1) : lines)
    .flatMap((block) => expandItem(block, limit))
    .flatMap((block) => (isTooLong(block) ? segmentsOf(block, minPiece(limit)) : [block]));
  for (const block of blocks) {
    // With no room under its header lines, the block is cut too.
    if (block.whole || !isTooLong(block) || leadOf(block) > limit - minPiece(limit)) {
      add(block);
      continue;
    }
    // Long text starts in the room left under the blocks before it, so its start stays with them.
    let text = render(block.lines);
    const blanksAfter = block.lines.slice(text.split('\n').length);
    while (leadOf(block) + text.length > limit) {
      const room = limit - leadOf(block, current, openHeader);
      if (room < minPiece(limit) && current.length > opening.length) {
        close();
        continue;
      }
      const [piece, rest] = takePiece(text, Math.max(room, minPiece(limit)));
      add({ ...block, lines: piece.split('\n') });
      close();
      text = rest;
    }
    add({ ...block, lines: [...text.split('\n'), ...blanksAfter] });
  }
  close();
  return parts.map((part) => {
    const text = render(part.lines);
    return text.length > limit ? cutToLimit(text, limit, marker, part.lead) : text;
  });
}
