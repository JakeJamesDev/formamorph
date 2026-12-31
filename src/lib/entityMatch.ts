import pluralize from 'pluralize-esm';
import commonWordsCore from 'wordlist-english/english-words-10.json';
import commonWordsExtra from 'wordlist-english/english-words-20.json';
import type { Entity } from '@/types';
import { editDistance } from './editDistance';
import { escapeRegExp } from './utils';

/**
 * Detect which of a set of names appear in a block of text — the canonical "who is in this narration"
 * parse. Used to fill the Entities tab, store per-turn participation, and scope the choices request.
 *
 * Matching rules (per name):
 * - **Single-word** name: counts only when it occurs with an **initial capital** (proper-noun use), so a
 *   name that is also a common word (Hope, Will, Rose, Crow) doesn't match ordinary lowercase prose.
 * - **Multi-word** name: the words in order within a short window (so "Emily J. Foster" counts but two
 *   unrelated sentences sharing a word do not), or (partial) a *distinctive* word used as a proper noun —
 *   so "Emily" marks "Emily Foster" present. The capital guard keeps lowercase common-word usage out.
 * - Plurals match via `pluralize` (irregulars included: Wolf↔Wolves, City↔Cities); blank names skipped. A sub-3-char word (e.g. surname "Wu") is
 *   below the significance floor, so a bare "Wu" won't match "Ling Wu" — the in-order pass still does.
 * - Pass `partial: false` for consumers where a false positive has real consequences (the visitor pull,
 *   which relocates an authored NPC); that drops the single-word partial pass, leaving in-order matching.
 */

// The distinct singular + plural surface forms of a word/phrase (deduped, blanks dropped). `pluralize`
// inflects on the final word, so a phrase like "Iron Gate" yields "Iron Gate"/"Iron Gates" and handles
// irregulars ("Wolf"→"Wolves", "City"→"Cities", "Child"→"Children"). Proper nouns it can't inflect
// cleanly (e.g. "Reyes") stay self-consistent — a bad form simply never appears in prose, so it's inert.
const wordForms = (word: string): string[] =>
  [...new Set([word, pluralize.singular(word), pluralize.plural(word)])].filter(Boolean);

/**
 * The key two written forms share when this module would treat them as the same text — case-folded and
 * singularized, so "Wolves", "wolf" and " Wolf " collapse to one. Authoring checks compare names and
 * aliases through this so their idea of "the same text" is the matcher's, not a second one.
 */
export const matchKey = (text: string): string => pluralize.singular(text.trim().toLowerCase());

// A word-boundary match for `word` OR its singular/plural forms. Default case-insensitive; pass 'gi' for
// iteration via exec().
const makeWordRegex = (word: string, flags = 'i'): RegExp =>
  new RegExp(`\\b(?:${wordForms(word).map(escapeRegExp).join('|')})\\b`, flags);

// Words common enough that they carry no identifying signal on their own. SCOWL frequency tiers 10+20
// (~10.7k words) — deep enough to cover the name-shaped ones (hope, will, rose, dawn, blade, mill, wolf,
// guard, captain), shallow enough that real surnames (Foster, Crow, Marsh) stay distinctive.
const COMMON_WORDS = new Set<string>([...commonWordsCore, ...commonWordsExtra]);

// How many unrelated words may sit between two words of a name and still count as the same phrase —
// absorbs middle initials, honorifics, and parentheticals without spanning a sentence break.
const MAX_NAME_GAP_WORDS = 2;

/** A stretch of the searched text a match landed on. `text` is that substring exactly as written, so a
 *  singular name reports the plural it hit. `start`/`end` index the string that was searched. */
export interface TextSpan {
  start: number;
  end: number;
  text: string;
}

/** How a detection was earned: the whole written name, one distinctive word of a multi-word name, an alias,
 *  or the whole Stranger Name. */
export type MatchVia = 'name' | 'partial' | 'alias' | 'stranger';

/** One name's detection with the evidence behind it. */
export interface NameMatch {
  /** The name as supplied — the value `matchNames` returns for this hit. */
  name: string;
  /** The form the matcher searched for: the whole name, or the lone word that carried a partial hit. */
  matched: string;
  via: MatchVia;
  /** Every occurrence of the matched form, in text order. Never empty. */
  spans: TextSpan[];
}

/**
 * One entity's detection, resolved to the entity behind whichever written form matched. `name` is the
 * entity's canonical name — what the presence surfaces show however it was written on the page.
 */
export interface EntityMatch extends NameMatch {
  entityId: string;
}

// Every match of `re` in `text`, optionally keeping only the ones starting with a capital.
function regexSpans(text: string, re: RegExp, capitalizedOnly = false): TextSpan[] {
  const all = re.global ? re : new RegExp(re.source, `${re.flags}g`); // a non-global exec never advances
  const spans: TextSpan[] = [];
  let m: RegExpExecArray | null;
  while ((m = all.exec(text)) !== null) {
    if (capitalizedOnly && !/[A-Z]/.test(m[0].charAt(0))) continue;
    spans.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  }
  return spans;
}

/** Where `word` (or its singular/plural forms) occurs in `text`, word-bounded. `capitalizedOnly` keeps the
 *  proper-noun guard; `caseSensitive` is the stricter rule aliases match under. */
function wordSpans(
  text: string,
  word: string,
  opts: { capitalizedOnly?: boolean; caseSensitive?: boolean } = {},
): TextSpan[] {
  return regexSpans(text, makeWordRegex(word, opts.caseSensitive ? 'g' : 'gi'), opts.capitalizedOnly);
}

/**
 * Every name of `names` that `text` contains, each with the form that matched and where it hit. `matchNames`
 * is this reduced to names; the surfaces that must explain a detection read the spans. Deduped by name,
 * in first-seen order.
 */
export function findNameMatches(
  text: string,
  names: string[],
  opts: { requireCapital?: boolean; partial?: boolean } = {},
): NameMatch[] {
  const { requireCapital = true, partial: allowPartial = true } = opts;
  if (!text) return [];
  const matches: NameMatch[] = [];
  const found = new Set<string>();
  for (const name of names) {
    const trimmed = name?.trim();
    if (!trimmed || found.has(name)) continue;
    const words = trimmed.toLowerCase().split(/\s+/);
    if (words.length === 1) {
      const spans = wordSpans(text, trimmed, { capitalizedOnly: requireCapital });
      if (spans.length) {
        matches.push({ name, matched: trimmed, via: 'name', spans });
        found.add(name);
      }
      continue;
    }
    // Whole-phrase first: when both passes would hit, the full name is the better answer to "why?".
    const phrase = inOrderSpans(text, words);
    if (phrase.length) {
      matches.push({ name, matched: trimmed, via: 'name', spans: phrase });
      found.add(name);
      continue;
    }
    if (!allowPartial) continue;
    // Partial reference: a distinctive word used as a proper noun (e.g. "Emily" for "Emily Foster").
    for (const word of distinctiveWords(trimmed)) {
      const spans = wordSpans(text, word, { capitalizedOnly: requireCapital }).filter(
        (s) => !isSplitByPossessive(text.slice(Math.max(0, s.start - 40), s.start), text.slice(s.end, s.end + 40), trimmed, word),
      );
      if (!spans.length) continue;
      matches.push({ name, matched: word, via: 'partial', spans });
      found.add(name);
      break;
    }
  }
  return matches;
}

/**
 * The subset of `names` that `text` contains, deduped and returned in first-seen order. The capital guard
 * on single-word names suits proper-cased narration; pass `requireCapital: false` for lowercase sources
 * (e.g. player actions) so a single-word name matches case-insensitively.
 */
export function matchNames(
  text: string,
  names: string[],
  opts: { requireCapital?: boolean; partial?: boolean } = {},
): string[] {
  return findNameMatches(text, names, opts).map((m) => m.name);
}

/** Which of an entity's aliases `text` bears out, and everywhere it occurs. Aliases match differently from
 *  names: exact **case-sensitive** and `\b`-word-bounded (so short nicknames like "Em" don't hit "System"),
 *  with the same `pluralize`-based plural matching names get. When several hit, the one covering the most
 *  text wins — "Matron of Teldoril" is better evidence than the "Matron" nested inside it. */
function strongestAliasMatch(
  text: string,
  aliases: string[] | undefined,
): { alias: string; spans: TextSpan[] } | undefined {
  let best: { alias: string; spans: TextSpan[]; width: number } | undefined;
  for (const alias of aliases ?? []) {
    const trimmed = alias?.trim();
    if (!trimmed) continue;
    const spans = wordSpans(text, trimmed, { caseSensitive: true });
    if (!spans.length) continue;
    const width = Math.max(...spans.map((s) => s.end - s.start));
    if (!best || width > best.width) best = { alias: trimmed, spans, width };
  }
  return best && { alias: best.alias, spans: best.spans };
}

/**
 * Straight or curly double-quoted spans. Single quotes are left alone, since apostrophes make them
 * unreliable. A trailing unterminated opener runs to the end of the text.
 */
export const QUOTED_SPEECH_RE = /["“][^"”]*["”]?/g;

/** Text after a quote that opens with "you" as its subject: `," you say`. */
export const PLAYER_AFTER_QUOTE_RE = /^\s*(?:,\s*)?you\b(?!['’])/i;

// A quoted run replaced by blank space of the same width, newlines kept — so the result is the same
// length as its input and a span found in it indexes the original text unchanged. Whitespace is inert to
// every consumer of the prose, so this is a positional change only.
const blankOut = (run: string): string => run.replace(/[^\n]/g, ' ');

// The words a speaker names themself with: "I'm", "My name is", "Call me".
const SELF_INTRO_LEAD = String.raw`\b(?:I['’]m|I am|[Mm]y name(?:['’]s| is)|[Nn]ame['’]s|[Cc]all me)\s+`;
// A self-introduction with up to three capitalized words of name: "I'm Freya", "My name is Ada Vance".
const SELF_INTRO_RE = new RegExp(String.raw`${SELF_INTRO_LEAD}[A-Z][\w-]*(?:\s+[A-Z][\w-]*){0,2}`, 'g');

/** Text that ends in a self-introduction's lead, so the name after it is the speaker's own. */
export const SELF_INTRO_BEFORE = new RegExp(`${SELF_INTRO_LEAD}$`);

// A quoted run blanked except its self-introductions. A possessive ("I'm Freya's cousin") names someone else.
// A period replaces the character after a kept name, so the name cannot run into the prose after the quote.
function keepSelfIntroductions(run: string): string {
  let out = '';
  let at = 0;
  for (const m of run.matchAll(SELF_INTRO_RE)) {
    const end = m.index + m[0].length;
    if (/^['’]s\b/.test(run.slice(end))) continue;
    const stop = end < run.length && run[end] !== '\n' ? '.' : '';
    out += blankOut(run.slice(at, m.index)) + m[0] + stop;
    at = end + stop.length;
  }
  return out + blankOut(run.slice(at));
}

// The quote at [start, end) of `paragraph` is the player's: "you" is the subject right after it
// (`"…," you say`), or of the lead-in that ends at it (`You say, "…"`).
function spokenByPlayer(paragraph: string, start: number, end: number): boolean {
  return PLAYER_AFTER_QUOTE_RE.test(paragraph.slice(end))
    || /(?:^|[.!?]["”]?\s+)you\b[^.!?"“”]*[,:]\s*$/i.test(paragraph.slice(0, start));
}

// One paragraph's speech blanked. One speaker holds a paragraph, so once the player speaks, the rest is theirs.
function stripParagraphSpeech(paragraph: string): string {
  let playerSpeaking = false;
  return paragraph.replace(QUOTED_SPEECH_RE, (run: string, offset: number) => {
    playerSpeaking ||= spokenByPlayer(paragraph, offset, offset + run.length);
    return playerSpeaking ? blankOut(run) : keepSelfIntroductions(run);
  });
}

/**
 * The narrative prose of `text` with quoted speech blanked out — what a character is *doing* on the page,
 * rather than what other characters say about them. Presence parses read this: a name that only ever
 * appears inside quotation marks was talked about, not present. Mid-stream, an unterminated opening
 * quote swallows the rest, so a partial narration errs toward "this is dialogue" and resolves on the
 * next tick.
 *
 * A self-introduction survives ("I'm Freya"): whoever names themself is speaking, so is present. The
 * player's own speech is blanked whole, since the player is never a scene character.
 *
 * Offsets are preserved: speech becomes spaces rather than disappearing, so a match's `start`/`end` still
 * point into the text as the author wrote it — what lets a surface highlight the hit in the original.
 */
export function stripQuotedSpeech(text: string): string {
  if (!text || !/["“]/.test(text)) return text;
  // Per paragraph: continuing speech re-opens each paragraph and closes only the last, so a span never
  // crosses a paragraph break — matching across one reads the next opener as a closer and leaks the
  // second paragraph's speech into prose.
  return text.split(/(\n\s*\n)/).map((part, i) => (i % 2 ? part : stripParagraphSpeech(part))).join('');
}

/** Whether every word of `name` is an everyday English word ("Hope", "Rose Wolf"), so it cannot identify
 *  anyone on its own. */
export const isEverydayName = (name: string): boolean =>
  name.trim().split(/\s+/).every((w) => COMMON_WORDS.has(w.toLowerCase()));

/** Whether `name` is one of `names`, ignoring case, or a looser match of one. A name of everyday words matches as a
 *  whole only. */
export const isNameAmong = (name: string, names: readonly string[]): boolean => {
  const whole = name.trim().toLowerCase();
  return names.some((other) => other.trim().toLowerCase() === whole || (!isEverydayName(other) && sameCharacterName(other, name)));
};

const LEADING_ARTICLE_RE = /^(?:a|an|the)(?:\s+|$)/i;

/** Where the whole Stranger Name occurs in `text`, never a word of it alone. The leading article is dropped
 *  on the name's side, so "a hooded woman" is also written "the hooded woman". */
function strangerSpans(text: string, strangerName: string | undefined, requireCapital: boolean): TextSpan[] {
  const bare = strangerName?.trim().replace(LEADING_ARTICLE_RE, '').trim();
  if (!bare) return [];
  const words = bare.toLowerCase().split(/\s+/);
  return words.length === 1
    ? wordSpans(text, bare, { capitalizedOnly: requireCapital })
    : inOrderSpans(text, words);
}

/**
 * The defined entities that appear in `text`, each with the written form that matched and where it hit.
 * An entity counts when its **name** matches (via `findNameMatches`), its whole **Stranger Name** matches,
 * OR any of its **aliases** matches (case-sensitive, word-bounded). Name hits come first in name order,
 * Stranger Name and alias-only hits follow in entity order; one entry per canonical name. Two entities
 * laying claim to the same words are both reported, spans and all — that overlap is the evidence a
 * collision leaves.
 */
export function findEntityMatches(
  text: string,
  entities: Entity[],
  opts?: { requireCapital?: boolean; partial?: boolean },
): EntityMatch[] {
  const nameHits = new Map<string, NameMatch>();
  for (const hit of findNameMatches(text, entities.map((e) => e.name), opts)) nameHits.set(hit.name, hit);
  const byName: EntityMatch[] = [];
  const byOtherForm: EntityMatch[] = [];
  for (const entity of entities) {
    const hit = nameHits.get(entity.name);
    if (hit) {
      byName.push({ ...hit, entityId: entity.id, name: entity.name });
      continue;
    }
    const strangerName = entity.strangerName?.trim();
    const stranger = strangerSpans(text, strangerName, opts?.requireCapital ?? true);
    if (strangerName && stranger.length) {
      byOtherForm.push({ entityId: entity.id, name: entity.name, matched: strangerName, via: 'stranger', spans: stranger });
      continue;
    }
    const alias = strongestAliasMatch(text, entity.aliases);
    if (alias) {
      byOtherForm.push({ entityId: entity.id, name: entity.name, matched: alias.alias, via: 'alias', spans: alias.spans });
    }
  }
  return [...byName, ...byOtherForm];
}

/**
 * The names of the defined entities that appear in `text` — `findEntityMatches` with the evidence dropped
 * and same-named entities collapsed, so the presence surfaces and the authoring tester can never disagree
 * about who is present.
 */
export function findEntityNames(
  text: string,
  entities: Entity[],
  opts?: { requireCapital?: boolean; partial?: boolean },
): string[] {
  return [...new Set(findEntityMatches(text, entities, opts).map((m) => m.name))];
}

/**
 * The defined entity a scene participant's name refers to. An exact (case-insensitive) name match wins;
 * failing that, a **whole-word** containment either way, so a partial reference still resolves ("Emily" →
 * "Emily Foster") while two names merely sharing a fragment stay distinct ("Wolf" is not "Direwolf").
 * Plural forms match as elsewhere here. Returns undefined for an ad-hoc participant with no entity behind it.
 */
export function resolveEntityByName<T extends { name: string }>(name: string, entities: readonly T[]): T | undefined {
  const trimmed = name?.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  const exact = entities.find((e) => e.name?.trim().toLowerCase() === lower);
  if (exact) return exact;
  const nameRe = makeWordRegex(trimmed);
  return entities.find((e) => {
    const other = e.name?.trim();
    if (!other) return false;
    return nameRe.test(other) || makeWordRegex(other).test(trimmed);
  });
}

// Short/function words dropped before loose matching so a name like "The Wolf" can't match on "the".
const LOOSE_STOPWORDS = new Set(['the', 'a', 'an', 'of', 'and', 'or', 'with']);

// As written, so reported evidence quotes the author rather than a lowercased copy. Matching is
// case-insensitive either way.
const significantWordsAsWritten = (name: string): string[] =>
  name.trim().split(/\s+/).filter((w) => w.length >= 3 && !LOOSE_STOPWORDS.has(w.toLowerCase()));

const significantWords = (name: string): string[] =>
  significantWordsAsWritten(name).map((w) => w.toLowerCase());

/**
 * The words of `name` that could identify it on their own: its significant words minus the everyday ones.
 * A name whose words are *all* everyday ("Rose Wolf", "Iron Gate") keeps them — dropping every word would
 * guarantee a miss, and a false positive is the cheaper error for the surfaces this feeds.
 */
export const distinctiveWords = (name: string): string[] => {
  const sig = significantWordsAsWritten(name);
  const distinct = sig.filter((w) => !COMMON_WORDS.has(w.toLowerCase()));
  return distinct.length > 0 ? distinct : sig;
};

/**
 * Where every word of a multi-word name occurs in `text` in order, with at most `MAX_NAME_GAP_WORDS`
 * unrelated words between neighbors — the phrase test that replaces a bare "all words appear somewhere"
 * check, which let two unrelated clauses ("the old woman … a young man") satisfy "Old Man". A span covers
 * the phrase as written, gap words included ("Emily J. Foster").
 */
function inOrderSpans(text: string, words: string[]): TextSpan[] {
  const gap = String.raw`(?:\W+\w+){0,${MAX_NAME_GAP_WORDS}}\W+`;
  const parts = words.map((w) => `(?:${wordForms(w).map(escapeRegExp).join('|')})`);
  const spans = regexSpans(text, new RegExp(`\\b${parts.join(gap)}\\b`, 'gi'));
  // A name that is itself possessive ("Mary's Tavern") keeps its own apostrophe.
  return words.some((w) => /['’]/.test(w)) ? spans : spans.filter((span) => !INNER_POSSESSIVE_RE.test(span.text));
}

// A possessive closing a word inside a phrase ("the Captain's Hall"): it names a different thing than
// the name. Only the last word of a name may take one.
const INNER_POSSESSIVE_RE = /(?:\w['’]s|s['’])\s/i;

const POSSESSIVE_THEN_WORD_RE = /^(?:['’]s|['’])\s+([A-Z][\w-]*)/;

const isWordChar = (c: string) => /[\w-]/.test(c);

/**
 * The word before a possessive that closes `before` ("…the Captain's "), from its first capital on.
 * It scans back from the end, so the cost stays linear in the length of `before`.
 */
export function wordBeforePossessive(before: string): string | undefined {
  const body = before.trimEnd();
  if (body.length === before.length) return undefined;
  const cut = /['’]s$/.test(body) ? 2 : /['’]$/.test(body) ? 1 : 0;
  if (!cut) return undefined;
  const end = body.length - cut;
  let start = end;
  while (start > 0 && isWordChar(body[start - 1])) start--;
  for (let at = start; at < end; at++) {
    if (/[A-Z]/.test(body[at])) return body.slice(at, end);
  }
  return undefined;
}

// Whether a partial hit on `word` is half of "Captain's Hall": a possessive joins it to another word of
// the same `name`. That pair reads as one other thing, so neither word refers to the name. `before` and
// `after` are the text around the hit.
function isSplitByPossessive(before: string, after: string, name: string, word: string): boolean {
  const others = name.split(/\s+/).filter((w) => w.toLowerCase() !== word.toLowerCase());
  const isOther = (neighbor: string | undefined) =>
    !!neighbor && others.some((w) => new RegExp(`^(?:${wordForms(w).map(escapeRegExp).join('|')})$`, 'i').test(neighbor));
  return isOther(POSSESSIVE_THEN_WORD_RE.exec(after)?.[1]) || isOther(wordBeforePossessive(before));
}

/**
 * Whether two names likely refer to the same character — conservative, for de-duping discovered
 * runtime characters. True when the names are equal, or one's significant-word set is a non-empty
 * SUBSET of the other's (so "Aldric" ⊆ "Sergeant Aldric" merge, but "Woman with Knife" and "Merchant
 * with Rusty Blade" do not, nor "Man with Knife" vs "Woman with Knife"). Subset (not any-overlap) keeps
 * it from over-merging on a shared generic noun. Cannot link pure renames with no shared token
 * ("Woman with Knife" → "Mira"); that needs semantic tracking, out of scope here.
 */
export function sameCharacterName(a: string, b: string): boolean {
  const an = a?.trim().toLowerCase();
  const bn = b?.trim().toLowerCase();
  if (!an || !bn) return false;
  if (an === bn) return true;
  const aw = new Set(significantWords(a));
  const bw = new Set(significantWords(b));
  if (aw.size === 0 || bw.size === 0) return false;
  const [small, large] = aw.size <= bw.size ? [aw, bw] : [bw, aw];
  for (const w of small) if (!large.has(w)) return false;
  return true;
}

/** The fewest letters a word needs to stay one spelling two edits away instead of one (Q76). */
const LONG_SPELLING_LENGTH = 5;
const spellingSlack = (a: string, b: string): number => (Math.min(a.length, b.length) < LONG_SPELLING_LENGTH ? 1 : 2);

/**
 * Whether two names are spellings of one name (Q76): `sameCharacterName`, or every significant word of the
 * name with fewer words within a few edits of a word of the other ("Miensao" of "Anthro Mienshao").
 */
export function sameNameSpelling(a: string, b: string): boolean {
  if (sameCharacterName(a, b)) return true;
  const aw = [...new Set(significantWords(a))];
  const bw = [...new Set(significantWords(b))];
  if (aw.length === 0 || bw.length === 0) return false;
  const [small, large] = aw.length <= bw.length ? [aw, bw] : [bw, aw];
  return small.every((w) => large.some((v) => {
    const slack = spellingSlack(w, v);
    return editDistance(w, v, slack) <= slack;
  }));
}

/**
 * Looser counterpart to `matchNames`: a name counts when **any** of its significant words appears
 * (case-insensitive, plural-tolerant, no capital guard). Intended only for names already vouched for by
 * another source — e.g. defined entities the staged director cast — so "the tank rolls" still confirms a
 * "Battle Tank" the director named, without the strict parse's full-name/capitalization requirement.
 */
export function matchNamesLoose(text: string, names: string[]): string[] {
  if (!text) return [];
  const found = new Set<string>();
  for (const name of names) {
    const trimmed = name?.trim();
    if (!trimmed || found.has(name)) continue;
    const words = significantWords(trimmed);
    if (words.some((w) => makeWordRegex(w).test(text))) found.add(name);
  }
  return [...found];
}
