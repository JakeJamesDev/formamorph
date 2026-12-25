// A frozen copy of the memory selector as it was at ad2b17c65: its prompts, request, reply parser, stored verdicts and
// drop rule. The probes compare against it after the app's own is removed, so nothing here follows the app.
import { stripLinksAndImages } from '@/lib/stripLinksAndImages';
import type { BandTurn } from '@/lib/turnBanding';
import type { TurnPassRequest } from '@/lib/turnPipeline/turnPlan';

export const FROZEN_SYSTEM = `You are the memory keeper of an interactive story. You are given the moments already in memory, then the new moments to judge. Keep a new moment only if someone in the story would bring it up again or act on it: a promise or debt still open, a threat or wound that persists, a thing gained and kept, a favor done or a slight given that changes how one character sees another, a secret learned, a role or pretense being played, or the player's own stated errand - who they say they are and where they are bound. Drop what no one would ever speak of again - passing movement and small talk. When unsure whether a new moment still matters, let it go.<PERSONA|name|pre=" The player is "|post=".">

The already-kept moments are settled: never list them under Keep, and never forget one because it is old, already used, or quiet. A kept moment may be forgotten only when a NEW moment you are keeping carries its outcome - the promise now fulfilled, the debt now repaid - and then you must say which: "Forget: 2 replaced by 4". Most of the time nothing is replaced: reply "Forget: none".

Example of the reasoning, with placeholder entries standing for any story:
Moments already in memory, oldest first:
1. <the player states who they are and what they mean to accomplish>
2. <the player promises a character they will do some task>
New moments to judge:
3. <idle small talk with a passerby>
4. <the player completes the promised task, and the character acknowledges it>
Correct reply:
Keep: 4
Forget: 2 replaced by 4
Entry 4 carries entry 2's outcome - the fulfilled promise replaces the promise itself, so the ending is kept and the setup is forgotten. Entry 3 is a passing moment. Entry 1 still steers the story and nothing replaced it, so it stays untouched.

Second example:
Moments already in memory, oldest first:
1. <the player promises a character they will do some task>
2. <the player takes something valuable and keeps it>
New moments to judge:
3. <the player walks from one place to another>
Correct reply:
Keep: none
Forget: none
The promise is still open and the valuable is still carried - nothing here touches either - and the walk is a passing moment no one would mention again.

Every moment you keep also carries a weight: 3 when the story turns on it, 2 when it shapes what follows, 1 when it simply holds true.

Reply with the Keep line, the Forget line, then the Weight line.`;

export interface FrozenSelection { seen: string[]; selected: string[] | null }
export type Pins = Record<string, 'keep' | 'drop'>;
interface MilestoneSelection { seen: Set<string>; selected: Set<string> | null }

const FROZEN_MAX_TOKENS = 300;
const FROZEN_TEMPERATURE = 0;

const numbered = (items: string[], from: number): string =>
  items.map((text, i) => `${from + i + 1}. ${text}`).join('\n');

function milestoneReplyFormat(hasKept: boolean): string {
  if (!hasKept) {
    return `\n\nReply with one line:\nKeep: the numbers worth remembering, comma-separated, or "none".`;
  }
  return `\n\nReply with three lines:\nKeep: the numbers of the NEW moments worth remembering, comma-separated, or "none".\nForget: the numbers of already-kept moments whose outcome a new moment now carries, or "none".\nWeight: each kept number with its weight, like "<number>=<weight>", comma-separated, or "none".`;
}

/** The one request the selector sends for `fresh` against `kept`. */
export function frozenRequest(kept: string[], fresh: string[], personaName = '') {
  const [old, now] = [kept, fresh].map((list) => list.map(stripLinksAndImages));
  const system = FROZEN_SYSTEM.replace(/<PERSONA[^>]*>/, personaName && ` The player is ${personaName}.`);
  const header = old.length ? 'New moments to judge:' : 'New moments to judge, oldest first:';
  const remembered = old.length ? `Moments already in memory, oldest first:\n${numbered(old, 0)}\n\n` : '';
  const lists = `${remembered}${header}\n${numbered(now, old.length)}`;
  const user = lists.replace(/\n{3,}/g, '\n\n').trim() + milestoneReplyFormat(old.length > 0);
  return { system, user, maxTokens: FROZEN_MAX_TOKENS, temperature: FROZEN_TEMPERATURE };
}

/** The same request as the selector's turn pass sent it, after turn `turnId`. */
export function frozenPassRequest(kept: string[], fresh: string[], turnId: string, personaName = ''): TurnPassRequest {
  const { system, user, maxTokens } = frozenRequest(kept, fresh, personaName);
  return {
    type: 'milestoneSelect', systemPrompt: system, messages: [{ role: 'user', content: user }], maxTokens,
    silent: true, attachTurnId: turnId, quiet: true,
  };
}

interface IncrementalVerdict {
  keepFresh: Set<number>;
  forgetOld: Set<number>;
  weights: Map<number, number>;
}

export function parseIncrementalMilestoneReply(
  reply: string,
  oldCount: number,
  freshCount: number,
): IncrementalVerdict | null {
  const total = oldCount + freshCount;
  const nums = (line: string) =>
    (line.match(/\d+/g) || []).map(Number).filter((n) => n >= 1 && n <= total);
  const keepLine = reply.match(/keep\s*:((?:(?!forget)[^\n])*)/i);
  const forgetLine = reply.match(/forget\s*:([^\n]*)/i);
  let keepNums: number[];
  if (keepLine) {
    keepNums = nums(keepLine[1]);
  } else if (forgetLine) {
    keepNums = [];
  } else {
    if (reply.replace(/none|[\d,.\s\-:and]+/gi, '').length > 40) return null;
    keepNums = nums(reply);
    if (!keepNums.length && !/none/i.test(reply)) return null;
  }
  const keepFresh = new Set(keepNums.filter((n) => n > oldCount).map((n) => n - oldCount - 1));
  const forgetOld = new Set<number>();
  for (const m of (forgetLine?.[1] ?? '').matchAll(/(\d+)\s*(?:replaced by|->|→)\s*(\d+)/gi)) {
    const oldN = Number(m[1]);
    if (oldN >= 1 && oldN <= oldCount && keepFresh.has(Number(m[2]) - oldCount - 1)) forgetOld.add(oldN - 1);
  }
  const weights = new Map<number, number>();
  const weightLine = reply.match(/weight\s*:([^\n]*)/i);
  for (const m of (weightLine?.[1] ?? '').matchAll(/(\d+)\s*=\s*([123])\b/g)) {
    const idx = Number(m[1]) - oldCount - 1;
    if (keepFresh.has(idx)) weights.set(idx, Number(m[2]));
  }
  return { keepFresh, forgetOld, weights };
}

export function applyIncrementalVerdict(
  prev: { seen: string[]; selected: string[] | null } | null,
  shownOldIds: string[],
  freshIds: string[],
  verdict: IncrementalVerdict | null,
): { seen: string[]; selected: string[] } {
  const prevSeen = prev?.seen ?? [];
  const prevSelected = new Set(prev ? (prev.selected ?? prev.seen) : []);
  if (verdict) {
    verdict.forgetOld.forEach((i) => {
      const id = shownOldIds[i];
      if (id) prevSelected.delete(id);
    });
    freshIds.forEach((id, i) => {
      if (verdict.keepFresh.has(i)) prevSelected.add(id);
    });
  } else {
    freshIds.forEach((id) => prevSelected.add(id));
  }
  const seen = [...prevSeen, ...freshIds.filter((id) => !prevSeen.includes(id))];
  return { seen, selected: seen.filter((id) => prevSelected.has(id)) };
}

function resolveMilestoneKeep(
  candidates: BandTurn[],
  selection: MilestoneSelection | null,
  pins: Pins = {},
): Set<string> {
  const keep = new Set<string>();
  candidates.forEach((t, i) => {
    if (!t.turnId) return;
    const pin = pins[t.turnId];
    const kept =
      pin === 'keep' ? true :
      pin === 'drop' ? false :
      i === 0 ? true :
      selection === null || !selection.seen.has(t.turnId) || selection.selected === null || selection.selected.has(t.turnId);
    if (kept) keep.add(t.turnId);
  });
  return keep;
}

/** The turn ids the verdicts take out, among the turns older than the verbatim floor. */
export function frozenDrop(turns: BandTurn[], selection: FrozenSelection | null, verbatimFloor: number, pins: Pins = {}): { aged: BandTurn[]; drop: Set<string> } {
  const aged = turns.slice(0, Math.max(0, turns.length - verbatimFloor)).filter((t) => t.summary?.trim());
  const view = selection && { seen: new Set(selection.seen), selected: selection.selected && new Set(selection.selected) };
  const keep = resolveMilestoneKeep(aged, view, pins);
  return { aged, drop: new Set(aged.flatMap((t) => (t.turnId && !keep.has(t.turnId) ? [t.turnId] : []))) };
}

/** The next run: the selection pruned to live turns, the kept memories it shows, and the fresh ones it judges. */
export function frozenPlan(
  turns: BandTurn[],
  selection: FrozenSelection | null,
  pins: Pins = {},
): { selection: FrozenSelection | null; kept: BandTurn[]; fresh: BandTurn[] } {
  const candidates = turns.filter((t) => t.summary?.trim());
  if (candidates.length === 0) return { selection, kept: [], fresh: [] };
  const live = new Set(candidates.map((t) => t.turnId ?? ''));
  const pruned = selection && selection.seen.some((id) => !live.has(id))
    ? {
      seen: selection.seen.filter((id) => live.has(id)),
      selected: selection.selected === null ? null : selection.selected.filter((id) => live.has(id)),
    }
    : selection;
  const seen = new Set(pruned?.seen ?? []);
  const fresh = candidates.filter((t) => t.turnId && !seen.has(t.turnId));
  const old = candidates.filter((t) => t.turnId && seen.has(t.turnId));
  const keptIds = resolveMilestoneKeep(
    old,
    pruned ? { seen, selected: pruned.selected === null ? null : new Set(pruned.selected) } : null,
    pins,
  );
  return { selection: pruned, kept: old.filter((t) => keptIds.has(t.turnId!)), fresh };
}
