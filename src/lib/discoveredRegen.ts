import { refOf, characterOn, type CharacterRef, type TurnParticipants } from '@/lib/turnParticipants';
import type { ChatMessage } from '@/types';
import { parseTurnContent, turnMemory } from '@/lib/turnDigest';
import { sameCharacterName } from '@/lib/entityMatch';
import { vectorKey, cosineSimilarity } from '@/lib/memoryRelevance';
import { isMemoryDeleted, memoryRewrite, type TurnTextEdits } from '@/lib/turnTextEdits';

/**
 * Rebuilding a runtime-discovered character's description from everything the story has shown of them
 * since, rather than the single passage that introduced them (see runtimeCharacters.ts for how that
 * first description is made). Pure and deterministic: the caller supplies the history, the diary tail
 * and any embeddings, and gets back the material the character-note pass renders.
 */

/** Most supplemental passages one regen carries, on top of the first-appearance passage. */
export const REGEN_MAX_PASSAGES = 8;
/** Character budget for those passages — roughly 3k tokens, so a long playthrough can't blow a small
 *  model's context. Newest passages win the budget; older ones are dropped silently. */
export const REGEN_MAX_CHARS = 12_000;

/** Which supplemental source feeds a regeneration, in the order they are preferred. */
export type RegenSource = 'semantic' | RegenFallback;

/** A source that needs no embedding model. */
export type RegenFallback = 'diary' | 'digests' | 'prose';

/** The memory settings that decide the fallback. Exactly one source is ever used. */
export interface RegenSourceSettings {
  characterDiaries: boolean;
  memoryDigests: boolean;
}

/**
 * The source for the current settings when the character's memories can't be ranked. Only one source rides — stacking a
 * character's diary onto their digests onto their raw prose says the same thing three ways and
 * crowds out the passage that actually introduced them. `prose` is always available, so this never
 * fails; a tier that turns out to be empty falls through inside `buildRegenContext`.
 */
export function selectRegenFallback(settings: RegenSourceSettings): RegenFallback {
  if (settings.characterDiaries) return 'diary';
  if (settings.memoryDigests) return 'digests';
  return 'prose';
}

/** One committed turn this character took part in. */
export interface AppearanceTurn {
  turnId: string;
  narration: string;
  summary?: string;
}

/** The narration of the turn with this id, or '' when it is no longer in the history (rolled back). */
export function findTurnNarration(history: ChatMessage[], turnId: string | undefined): string {
  if (!turnId) return '';
  for (const message of history) {
    if (message.role !== 'assistant') continue;
    const parsed = parseTurnContent(message.content);
    if (parsed?.turnId === turnId) return parsed.narration?.trim() ?? '';
  }
  return '';
}

/**
 * Every committed turn whose participants include this character, chronological. Matching is
 * `sameCharacterName` so a variant of the coined name ("the mouse" vs "Grey Mouse") still counts as
 * an appearance. `excludeTurnId` drops the introducing turn, which rides the message separately.
 * `textEdits` holds the player's changes: a rewritten memory reads as rewritten, and a deleted one is gone.
 * `participants` finds the current name of each participant.
 */
export function collectAppearances(
  history: ChatMessage[],
  who: string | CharacterRef,
  participants: TurnParticipants,
  excludeTurnId?: string,
  textEdits?: TurnTextEdits,
): AppearanceTurn[] {
  const character = refOf(who);
  const tookPart = (ref: CharacterRef) => (
    ref.id !== undefined && character.id !== undefined ? ref.id === character.id : sameCharacterName(ref.name, character.name));
  const out: AppearanceTurn[] = [];
  for (const message of history) {
    if (message.role !== 'assistant') continue;
    const parsed = parseTurnContent(message.content);
    if (!parsed?.turnId || parsed.turnId === excludeTurnId) continue;
    if (!parsed.narration?.trim() || !parsed.entities?.length) continue;
    if (!parsed.entities.some((name) => {
      const character = characterOn(participants, name, parsed.turnId);
      return character && tookPart(character);
    })) continue;
    const memory = isMemoryDeleted(textEdits, parsed.turnId) ? undefined : memoryRewrite(textEdits, parsed.turnId)?.text ?? turnMemory(parsed);
    out.push({ turnId: parsed.turnId, narration: parsed.narration.trim(), summary: memory?.trim() || undefined });
  }
  return out;
}

/**
 * Trim a chronological list to what fits the passage and character budgets, keeping the NEWEST items
 * and returning them chronological again. Recency wins because a description is meant to read as who
 * the character is now; the introducing passage carries the origin and is never part of this budget.
 */
export function capChronological<T>(items: T[], text: (item: T) => string, maxCount = REGEN_MAX_PASSAGES, maxChars = REGEN_MAX_CHARS): T[] {
  const kept: T[] = [];
  let chars = 0;
  for (let i = items.length - 1; i >= 0 && kept.length < maxCount; i--) {
    const length = text(items[i]).length;
    if (kept.length > 0 && chars + length > maxChars) break;
    kept.push(items[i]);
    chars += length;
  }
  return kept.reverse();
}

/**
 * Rank a character's digested appearances by similarity to the query and keep the closest, newest
 * first order restored. Appearances without a digest or without a cached vector simply can't be
 * ranked (per-entry fail-open). Returns `null` when nothing was rankable, so the caller falls to the
 * next source rather than sending an empty section.
 */
export function selectSemanticAppearances(
  appearances: AppearanceTurn[],
  queryVec: Float32Array,
  vectorsByKey: Map<string, Float32Array>,
  max = REGEN_MAX_PASSAGES,
): AppearanceTurn[] | null {
  const scored = appearances
    .map((turn, index) => ({ turn, index, vec: turn.summary ? vectorsByKey.get(vectorKey(turn.summary)) : undefined }))
    .filter((c): c is { turn: AppearanceTurn; index: number; vec: Float32Array } => !!c.vec)
    .map((c) => ({ ...c, sim: cosineSimilarity(queryVec, c.vec) }));
  if (scored.length === 0) return null;
  return scored
    .sort((a, b) => b.sim - a.sim)
    .slice(0, max)
    .sort((a, b) => a.index - b.index)
    .map((c) => c.turn);
}

/** Everything `buildRegenContext` needs. `diaryEntries` is only read by its own tier. */
export interface RegenContextInput {
  history: ChatMessage[];
  /** The character's later turns, as `collectAppearances` returns them. */
  appearances: AppearanceTurn[];
  /** The turn that introduced the character (`DiscoveredEntity.sourceTurnId`). */
  sourceTurnId?: string;
  fallback: RegenFallback;
  /** The character's diary entries, chronological, as `collectCharacterDiary` returns them. */
  diaryEntries?: string[];
  /** What ranks the character's memories. With it they come first, whatever the settings; null goes to the fallback. */
  semantic?: { queryVec: Float32Array; vectorsByKey: Map<string, Float32Array> } | null;
}

/** The assembled context for one regeneration. */
export interface RegenContext {
  /** The source that actually produced `supplemental` — may be lower than the one asked for. */
  source: RegenSource;
  /** The introducing passage, or '' when that turn is gone from the history. */
  firstPassage: string;
  /** The supplemental texts, chronological. Empty when the character has never appeared since. */
  supplemental: string[];
}

/**
 * Assemble the regeneration context: the introducing passage plus supplemental texts from a single
 * source. A source that yields nothing falls through to the next one down, so an enabled-but-empty
 * feature (a diary with no entries yet) degrades to raw prose instead of sending a character with no history.
 */
export function buildRegenContext(input: RegenContextInput): RegenContext {
  const { history, sourceTurnId, fallback, semantic } = input;
  const firstPassage = findTurnNarration(history, sourceTurnId);

  const order: RegenSource[] = ['semantic', 'diary', 'digests', 'prose'];
  const tiers = order.filter((tier, i) => (tier === 'semantic' ? semantic : i >= order.indexOf(fallback)));
  for (const tier of tiers) {
    const supplemental = supplementalFor(tier, input);
    if (supplemental.length > 0) return { source: tier, firstPassage, supplemental };
  }
  return { source: 'prose', firstPassage, supplemental: [] };
}

function supplementalFor(tier: RegenSource, input: RegenContextInput): string[] {
  const { appearances } = input;
  switch (tier) {
    case 'semantic': {
      if (!input.semantic) return [];
      const picked = selectSemanticAppearances(appearances, input.semantic.queryVec, input.semantic.vectorsByKey);
      return picked ? picked.map((t) => t.summary!).filter(Boolean) : [];
    }
    case 'diary':
      return capChronological(input.diaryEntries ?? [], (e) => e);
    case 'digests':
      return capChronological(appearances.filter((t) => t.summary), (t) => t.summary!).map((t) => t.summary!);
    case 'prose':
      return capChronological(appearances, (t) => t.narration).map((t) => t.narration);
  }
}
