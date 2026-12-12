import { parseDirectorCast, type DirectorCastMember } from '../stagedPlanning';
import type { PlanRecord } from './planRecords';

/** A name on the record line and the records it matches: none when no record has it, two when two share it. */
export interface NamedRecords { name: string; ids: string[] }

/** What a planner's reply holds. */
export interface PlanReply {
  /** The plan narration gets, without its record line and the moment line beside it. Null when the reply holds neither cast nor beats. */
  plan: string | null;
  /** The record line's names. Empty for an explicit "none" and for a line with nothing on it; null when the reply has no record line. */
  named: NamedRecords[] | null;
}

const LABEL_RE = /^[\s*_#>-]*((?:world\s+)?records?(?:\s+used)?|moment|cast|beats?|scene|plan)\s*[*_]*\s*(?::[\s*_]*(.*))?$/i;
const BULLET_RE = /^\s*(?:[-*•]|\d+[.)])\s+/;
const SEPARATOR_RE = /[,;|]/;
const NONE_RE = /^(?:none|nothing|n\/a|no\s+(?:(?:new|other|more|further)\s+)?(?:world\s+)?(?:records?|entry|entries|names?))\b/i;

const labelOf = (line: string) => {
  const match = LABEL_RE.exec(line);
  return match && { name: match[1].toLowerCase(), record: /record/i.test(match[1]), rest: (match[2] ?? '').trim() };
};

const nameKey = (text: string) => text
  .replace(/[’‘]/g, "'").replace(/[*_`"“”[\]]/g, '').replace(/\s+/g, ' ').trim()
  .replace(/[.!]+$/, '').replace(/^(?:the|an?)\s+/i, '').toLowerCase();

/** The forms a written name may take: as it stands, without a gloss after it, or after a group label. */
const readings = (written: string) => [
  written, written.split(/\s*\(|\s+\[|\s+[—–-]\s+|:\s/)[0], written.slice(written.indexOf(':') + 1),
].map(nameKey).filter(Boolean);

/** The ids of the records a written name matches. `whole` reads the name as it stands, with no gloss taken off. */
type Matcher = (written: string, whole?: boolean) => string[];

function matcher(records: readonly PlanRecord[]): Matcher {
  const ids = new Map<string, Set<string>>();
  for (const r of records) {
    for (const key of [r.name, ...r.aliases].map(nameKey).filter(Boolean)) ids.set(key, (ids.get(key) ?? new Set()).add(r.id));
  }
  return (written, whole) => (whole ? [nameKey(written)] : readings(written)).map((key) => [...(ids.get(key) ?? [])]).find((found) => found.length) ?? [];
}

/** The names in one written list. The longest run of parts that matches wins, so a name may hold a separator. */
function namesIn(written: string, match: Matcher): NamedRecords[] {
  const parts = written.split(SEPARATOR_RE);
  const out: NamedRecords[] = [];
  for (let at = 0; at < parts.length;) {
    let end = parts.length;
    while (end > at + 1 && !match(parts.slice(at, end).join(','), true).length) end--;
    const name = parts.slice(at, end).join(',').replace(BULLET_RE, '').replace(/[*_`"“”]/g, '').trim();
    const ids = match(name);
    const pair = ids.length ? [] : name.split(/\s+(?:and|&)\s+/);
    if (pair.length > 1 && pair.some((n) => match(n).length)) out.push(...pair.map((n) => ({ name: n, ids: match(n) })));
    else if (/[\p{L}\p{N}]/u.test(name)) out.push({ name, ids });
    at = end;
  }
  return out;
}

/**
 * Reads a planner's reply. The record line may sit anywhere, and its names may follow it as bullets. Every record
 * line leaves the plan, because each bullet left in a plan reads as a cast member. `cut` marks a reply that stopped
 * at its token cap: its last line is incomplete, so it drops.
 */
export function readPlanReply(raw: string, records: readonly PlanRecord[], cut = false): PlanReply {
  const match = matcher(records);
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  if (cut) lines.pop();
  const kept: string[] = [];
  let written: string[] | null = null;
  for (let i = 0; i < lines.length; i++) {
    const label = labelOf(lines[i]);
    if (!label?.record) {
      kept.push(lines[i]);
      continue;
    }
    written ??= [];
    if (label.rest) written.push(label.rest);
    // Names may follow on their own lines: under a bare label every bullet, or one line that reads as names; after
    // names on the label's own line only a bullet that is a record's name and no more, since a cast bullet says more.
    const listed = (line: string) => !labelOf(line) && (label.rest
      ? BULLET_RE.test(line) && match(line.replace(BULLET_RE, ''), true).length > 0
      : BULLET_RE.test(line) || NONE_RE.test(line.trim()) || namesIn(line, match).some((n) => n.ids.length));
    for (;;) {
      const next = lines.findIndex((line, at) => at > i && line.trim());
      if (next < 0 || !listed(lines[next])) break;
      written.push(lines[next]);
      i = next;
    }
  }
  const named = written?.flatMap((line) => {
    const names = namesIn(line, match);
    return NONE_RE.test(line.replace(/^[^\p{L}]+/u, '')) && !names.some((n) => n.ids.length) ? [] : names;
  }) ?? null;
  // The planner's own note on the moment is no cast and no beat. A reply with no record line keeps every line it has.
  const plan = kept.filter((line) => !written || labelOf(line)?.name !== 'moment');
  const holdsPlan = plan.some((line) => /[\p{L}\p{N}]/u.test(labelOf(line)?.rest ?? line));
  return {
    plan: holdsPlan ? plan.join('\n').replace(/\n{3,}/g, '\n\n').trim() : null,
    named,
  };
}

/** A plan's cast, as bullets, as a numbered list, or on the label's own line. A bullet under another label, such as a bulleted beat, names nobody. */
export function planCast(plan: string): DirectorCastMember[] {
  let inCast = true;
  const lines = plan.split('\n').flatMap((line) => {
    const label = labelOf(line);
    if (label) inCast = label.name === 'cast';
    if (!inCast) return [];
    return label ? label.rest.split(/[,;]\s+(?=\p{Lu})/u).map((name) => `- ${name}`) : [line.replace(BULLET_RE, '- ')];
  });
  return parseDirectorCast(lines.join('\n')).cast.filter((c) => !c.isPlayer);
}

/** The records of a plan's cast, matched by name or alias. Anyone the world does not hold is left out. */
export function planCastIds(plan: string, records: readonly PlanRecord[]): string[] {
  const match = matcher(records.filter((r) => r.kind === 'entity'));
  return [...new Set(planCast(plan).flatMap((c) => match(c.name)))];
}
