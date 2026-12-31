import { characterOn, refOf, refOn, sameCharacter, type CharacterRef, type TurnParticipants } from '@/lib/turnParticipants';
import json5 from 'json5';
import type { AITurnResult, ChatMessage } from '@/types';
import type { SceneTurn } from './presence';
import type { ReadingNames } from './coref/mentionMemory';
import { sameCharacterName } from './entityMatch';
import { withNameOf } from './characterIds';
import type { TurnTextEdits } from './turnTextEdits';

/**
 * Pure helpers for the per-turn memory digest (the "summary step").
 *
 * A digest is a cheap, persisted condensed retelling stored *inside* the assistant turn it
 * summarizes (`AITurnResult.summary`), addressed by a stable `turnId`. Generation is lazy and async
 * (a turn is digested once it ages past the verbatim window); these functions are the deterministic,
 * unit-testable core — selection of which turns are due, and the apply-guard that patches a digest
 * back onto the right turn (or no-ops if that turn was rolled back / regenerated away).
 *
 * This slice only *generates and stores* digests. Nothing consumes them yet (see Slice 2: banding).
 */

// The history is walked repeatedly, and each walk parses every assistant message again. Cache by the exact
// content string, so only a turn that actually changed is re-parsed. Two generations: a full one ages into
// `previousParses`, and a hit there moves back, so a working set under the limit never misses and stale
// strings (a streaming turn's partials, rolled-back turns) drop after two rotations.
const PARSE_CACHE_LIMIT = 4000;
let parseCache = new Map<string, AITurnResult>();
let previousParses = new Map<string, AITurnResult>();

function cachedParse(content: string): AITurnResult | undefined {
  const hit = parseCache.get(content);
  if (hit !== undefined) return hit;
  const old = previousParses.get(content);
  if (old !== undefined) storeParse(content, old);
  return old;
}

function storeParse(content: string, parsed: AITurnResult) {
  if (parseCache.size >= PARSE_CACHE_LIMIT) {
    previousParses = parseCache;
    parseCache = new Map();
  }
  parseCache.set(content, parsed);
}

/** Parse an assistant turn's JSON content, or `null` if it doesn't parse. Legacy v1.2 / pre-release 2.0
 *  saves stored the narration under `game_text`; normalize that to `narration` on read (non-destructive
 *  — the field just moves), so every consumer can rely on `narration`.
 *
 *  Native `JSON.parse` runs first: everything the app writes is strict JSON, and json5 is ~200x slower on
 *  the same string. json5 stays as the fallback for legacy and model-authored content, which is the only
 *  place its tolerance was ever needed. */
export function parseTurnContent(content: string): AITurnResult | null {
  const hit = cachedParse(content);
  if (hit !== undefined) return hit;

  let parsed: (AITurnResult & { game_text?: string }) | null = null;
  try {
    parsed = JSON.parse(content) as AITurnResult & { game_text?: string };
  } catch {
    try {
      parsed = json5.parse(content) as AITurnResult & { game_text?: string };
    } catch {
      parsed = null;
    }
  }
  if (parsed && parsed.narration === undefined && typeof parsed.game_text === 'string') {
    parsed.narration = parsed.game_text;
    delete parsed.game_text;
  }

  // Only successful parses are cached; a failed parse exits fast, so re-failing on the next walk costs nothing.
  if (parsed) {
    // Every consumer shares this one object, so an in-place write would corrupt the cache and every
    // other reader at once. Frozen (shallowly — the hot path can't afford a deep walk) to make that
    // mistake throw here rather than surface as a wrong turn somewhere else. Callers spread to modify.
    Object.freeze(parsed);
    storeParse(content, parsed);
  }
  return parsed;
}

/** Page one as stored. */
const pageOneTurn = (history: readonly ChatMessage[]): AITurnResult | null => {
  const pageOne = history.find((m) => m.role === 'assistant');
  return pageOne ? parseTurnContent(pageOne.content) : null;
};

/** Where page one took place. */
export const pageOneLocationId = (history: readonly ChatMessage[]): string | undefined => pageOneTurn(history)?.locationId;

/** Page one's narration. */
export const pageOneNarration = (history: readonly ChatMessage[]): string | undefined => pageOneTurn(history)?.narration;

/** Serialize an assistant turn back to the stored JSON shape. */
export function serializeTurnContent(content: AITurnResult): string {
  return JSON.stringify(content);
}

/** The turn ids present in `history` — what a rewind left standing, for prunes keyed by turn id. */
export function survivingTurnIds(history: ChatMessage[]): Set<string> {
  const ids = new Set<string>();
  for (const message of history) {
    if (message.role !== 'assistant') continue;
    const turnId = parseTurnContent(message.content)?.turnId;
    if (turnId) ids.add(turnId);
  }
  return ids;
}

/** A map keyed by turn id without the turns no longer in `history`. Unchanged when nothing drops. */
export function pruneTurnMap<T>(map: Record<string, T>, history: ChatMessage[]): Record<string, T> {
  const live = survivingTurnIds(history);
  const kept = Object.keys(map).filter((id) => live.has(id));
  if (kept.length === Object.keys(map).length) return map;
  return Object.fromEntries(kept.map((id) => [id, map[id]]));
}

/**
 * Patch `summary` onto the assistant turn whose `turnId` matches, returning the new history.
 * Returns `null` if no turn matches — the turn was rolled back or regenerated while the digest was
 * in flight, so its result is discarded (the apply-guard). Other turns are returned untouched.
 */
export function applyDigest(history: ChatMessage[], turnId: string, summary: string): ChatMessage[] | null {
  let found = false;
  const next = history.map((message) => {
    if (message.role !== 'assistant') return message;
    const parsed = parseTurnContent(message.content);
    if (!parsed || parsed.turnId !== turnId) return message;
    found = true;
    return { ...message, content: serializeTurnContent({ ...parsed, summary }) };
  });
  return found ? next : null;
}

/** The current names of who took part in `turn`. A deleted character is left out. */
export const participantsNow = (turn: Pick<AITurnResult, 'entities' | 'turnId'>, participants: TurnParticipants): string[] =>
  (turn.entities ?? []).flatMap((name) => characterOn(participants, name, turn.turnId)?.name ?? []);

/**
 * Who took part across the last `turns` participation-carrying turns, deduped, most-recent turn first.
 * The dedup is load-bearing for the recap's now-line, which renders this list verbatim — a character
 * present for three turns running otherwise reads as "Sarah, Sarah, Sarah present". Turns with no
 * recorded participants are skipped without consuming the window.
 */
export function recentParticipants(history: ChatMessage[], turns: number, participants: TurnParticipants): string[] {
  const names = new Set<string>();
  let seen = 0;
  for (let i = history.length - 1; i >= 0 && seen < turns; i--) {
    if (history[i].role !== 'assistant') continue;
    const parsed = parseTurnContent(history[i].content);
    if (!parsed || parsed.entities === undefined) continue;
    for (const name of participantsNow(parsed, participants)) names.add(name);
    seen += 1;
  }
  return [...names];
}

/** The last `turns` assistant turns, oldest first, as presence reads them. A turn that recorded no
 *  participants still counts toward the window, joined by those its Mention Reading adds. */
export function recentSceneTurns(history: ChatMessage[], turns: number, participants: TurnParticipants, readingNames?: ReadingNames): SceneTurn[] {
  const out: SceneTurn[] = [];
  for (let i = history.length - 1; i >= 0 && out.length < turns; i--) {
    if (history[i].role !== 'assistant') continue;
    const parsed = parseTurnContent(history[i].content);
    if (!parsed) continue;
    const stored = (parsed.entities ?? []).flatMap((name) => characterOn(participants, name, parsed.turnId) ?? []);
    const added = readingNames && parsed.turnId
      ? readingNames(parsed.turnId, parsed.narration ?? '', undefined, parsed.hiddenEntityIds)
        .flatMap((name) => characterOn(participants, name, parsed.turnId, 'mentions') ?? [])
        .filter((ref) => !stored.some((s) => sameCharacter(s, ref) || sameCharacterName(s.name, ref.name)))
      : [];
    const present = [...stored, ...added];
    out.push({
      participants: present.map(({ name }) => name),
      ...(present.some(({ id }) => id !== undefined) ? { ids: present.map(({ id }) => id) } : {}),
      ...(parsed.locationId ? { locationId: parsed.locationId } : {}),
    });
  }
  return out.reverse();
}

/** Whether a trimmed diary entry carries a memory: a `nothing notable` entry does not. */
export const diaryHoldsMemory = (text: string) => text.toLowerCase() !== 'nothing notable';

/** The parsed assistant turn whose id is `turnId`, or undefined when the history holds none. */
export function parsedTurnById(history: readonly ChatMessage[], turnId: string): AITurnResult | undefined {
  for (const message of history) {
    if (message.role !== 'assistant') continue;
    const parsed = parseTurnContent(message.content);
    if (parsed?.turnId === turnId) return parsed;
  }
  return undefined;
}

/** The turn's memory as recall reads it: the digest, then the `memories.append` lines. Undefined when it has neither. */
export function turnMemory({ summary, codeMemory }: Pick<AITurnResult, 'summary' | 'codeMemory'>): string | undefined {
  if (!codeMemory?.length) return summary;
  return [summary?.trim(), ...codeMemory].filter(Boolean).join(' ');
}

/** The pass's entries with the player's changes from `layer`: a rewrite replaces the text, a delete drops the entry. */
function playerDiaries({ turnId, diaries }: Pick<AITurnResult, 'turnId' | 'diaries'>, layer: TurnTextEdits | undefined) {
  const edits = turnId ? layer?.[turnId]?.diaries : undefined;
  if (!edits || !diaries) return diaries;
  const out: Record<string, string> = {};
  for (const [name, text] of Object.entries(diaries)) {
    const edit = edits[name];
    if (!edit?.deleted) out[name] = edit?.text ?? text;
  }
  return out;
}

/** One character's diary entry on a turn. */
export interface TurnDiary extends CharacterRef {
  text: string;
}

/** The turn's diary entries as readers see them, one for each character under its current name from `participants`: the
 *  pass's entry with the player's changes, then that character's `diary` lines, which the layer never changes. A code line
 *  replaces a `nothing notable` entry. */
export function turnDiaries(
  turn: Pick<AITurnResult, 'turnId' | 'diaries' | 'codeDiaries'>, layer: TurnTextEdits | undefined, participants: TurnParticipants,
): TurnDiary[] {
  const out: TurnDiary[] = [];
  const add = (name: string, lines: readonly string[], raw?: string) => {
    const who = refOn(participants, name, turn.turnId);
    const at = out.find((known) => sameCharacter(known, who));
    if (!at && raw !== undefined) {
      out.push({ ...who, text: raw });
      return;
    }
    const entry = at?.text.trim();
    const text = [entry && diaryHoldsMemory(entry) ? entry : '', ...lines].filter(Boolean).join(' ');
    if (at) at.text = text;
    else out.push({ ...who, text });
  };
  for (const [name, text] of Object.entries(playerDiaries(turn, layer) ?? {})) add(name, [text], text);
  for (const [name, lines] of Object.entries(turn.codeDiaries ?? {})) add(name, lines);
  return out;
}

/**
 * A character's own diary entries across the history with the player's changes from `layer`, chronological (oldest first),
 * capped to the last `max`. `participants` finds each entry's character from the name its turn kept. Names match without
 * case (a director cast name may differ in case from the entity name). `nothing notable` and deleted entries carry no memory and are skipped.
 */
export function collectCharacterDiary(
  history: ChatMessage[], who: string | CharacterRef, max: number, layer: TurnTextEdits | undefined, participants: TurnParticipants,
): string[] {
  const entries: string[] = [];
  for (const message of history) {
    if (message.role !== 'assistant') continue;
    const parsed = parseTurnContent(message.content);
    if (!parsed?.diaries && !parsed?.codeDiaries) continue;
    const text = turnDiaries(parsed, layer, participants).find((entry) => sameCharacter(entry, refOf(who)))?.text?.trim();
    if (text && diaryHoldsMemory(text)) entries.push(text);
  }
  // `slice(-0)` is `slice(0)` — it would return the whole array — so guard max === 0 explicitly.
  return max > 0 ? entries.slice(-max) : max < 0 ? entries : [];
}

/**
 * Patch one character's diary `text` onto the matching turn (merging into its `diaries` map), returning
 * the new history. Returns `null` if no turn matches (rolled back / regenerated while in flight — the
 * apply-guard). Other turns and other characters' entries are left untouched. With `characterId`, the entry goes under
 * the name the turn has for that character, whose current name is `name`.
 */
export function applyDiary(
  history: ChatMessage[],
  turnId: string,
  name: string,
  text: string,
  characterId?: string,
): ChatMessage[] | null {
  let found = false;
  const next = history.map((message) => {
    if (message.role !== 'assistant') return message;
    const parsed = parseTurnContent(message.content);
    if (!parsed || parsed.turnId !== turnId) return message;
    found = true;
    const ids = parsed.characterIds;
    const under = ids && characterId !== undefined ? withNameOf(ids, characterId, name) : undefined;
    const diaries = { ...(parsed.diaries ?? {}), [under?.name ?? name]: text };
    return { ...message, content: serializeTurnContent({ ...parsed, diaries, ...(under && { characterIds: under.ids }) }) };
  });
  return found ? next : null;
}

/**
 * Drop a turn's derived-from-narration data so the background passes regenerate it. Editing a turn's narration
 * makes its stored digest (`summary`) — and, when `diaries` is set, its character diary entries — disagree
 * with the visible text; nulling those fields makes the digest and diary passes re-select the
 * turn and the background passes rebuild lazily. Returns `null` if no turn matches the id (rolled back / regenerated
 * away), mirroring the apply-guards. Other turns are untouched.
 */
export function clearTurnDerived(
  history: ChatMessage[],
  turnId: string,
  opts?: { diaries?: boolean },
): ChatMessage[] | null {
  let found = false;
  const next = history.map((message) => {
    if (message.role !== 'assistant') return message;
    const parsed = parseTurnContent(message.content);
    if (!parsed || parsed.turnId !== turnId) return message;
    found = true;
    const { summary: _summary, diaries: _diaries, ...rest } = parsed;
    const cleared: AITurnResult = opts?.diaries ? rest : { ...rest, diaries: _diaries };
    return { ...message, content: serializeTurnContent(cleared) };
  });
  return found ? next : null;
}
