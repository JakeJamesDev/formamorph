import { distinctiveWords, isEverydayName, matchNames, QUOTED_SPEECH_RE } from '../entityMatch';
import type { StrangerLabels } from '../locationContext';
import { REVEAL_FALLBACK } from '../stagedPlanning';
import { escapeRegExp } from '../utils';
import { planCast, planCastIds } from './planReply';
import type { PlanRecord } from './planRecords';

export interface HiddenNamesInput {
  plan: string;
  records: readonly PlanRecord[];
  /** Entity id → the author's Stranger Name. */
  strangerNames: StrangerLabels;
  /** Past narration, the opening included. */
  narration: string;
  /** Everything the player typed, this turn's action included. */
  playerWords: string;
  playerNames?: readonly string[];
}

export interface HiddenNames {
  plan: string;
  /** Every character the plan shows under a label, by its real name. */
  hidden: string[];
  /** The label of each entity among `ids` that the plan shows under one. */
  labelsFor: (ids: readonly string[]) => StrangerLabels;
  /** Replaces the names the plan shows under a label in a planned record's own text. Other names stay as written. */
  hide: (text: string) => string;
}

/** One character, with every form that stands for it alone: its name, its aliases, and parts of a longer name. */
interface Character { id?: string; forms: string[] }

const ARTICLE_RE = /^(?:the|an?)\s+/i;
const bare = (name: string) => name.trim().replace(ARTICLE_RE, '');
const formKey = (name: string) => bare(name).replace(/’/g, "'").replace(/\s+/g, ' ').toLowerCase();
const wordsOf = (name: string) => name.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean);
/** "Hesk" is a name and "hounds" is a word. */
const writtenAsName = (text: string) => /^\p{Lu}/u.test(bare(text));
/** A name the plan made up, and not a description such as "a hooded rider". */
const isCoinedName = (name: string) => !ARTICLE_RE.test(name.trim()) && writtenAsName(name) && !isEverydayName(name);

/** Every run of words in `name` that holds one of `telling`, which stand for this character alone. */
function partsOf(name: string, telling: readonly string[]): string[] {
  const words = name.split(/\s+/);
  return words.flatMap((_, from) => words.slice(from).map((__, n) => words.slice(from, from + n + 1)))
    .filter((run) => run.length < words.length && run.some((w) => telling.includes(w)))
    .map((run) => run.join(' '));
}

/** Where a form is written. One word, or a form of everyday words, counts only with its capitals. */
function formSource(form: string): string {
  const strict = !/\s/.test(form) || isEverydayName(form);
  return form.split(/\s+/).map((word) => [...word].map((c, i) => {
    if (c === "'" || c === '’') return "['’]";
    const [small, capital] = [c.toLowerCase(), c.toUpperCase()];
    return small === capital || [...capital].length > 1 || (strict && i === 0) ? escapeRegExp(c) : `[${small}${capital}]`;
  }).join('')).join(String.raw`\s+`);
}

/** A gloss that describes someone, such as "the groom" or "Wren's brother", and not what they do. */
const DESCRIBES_RE = /^(?:the|an?|his|her|their|your|one of|\p{L}+['’]s?)\s/iu;
/** What stands before the first word of a sentence, a quote, a bullet or the text after a label. */
const SENTENCE_START_RE = /(?:^|[.!?…:"“]["”'’)]*\s*|\n\s*(?:[-*•]\s+)?)[*_"“]*$/;

/**
 * Keeps the names the player has not heard out of the plan and its records. It covers every character the plan
 * names, in the cast or not. A name counts as heard when past narration or the player's own words hold it, or when
 * the plan's quoted speech names someone outside its cast: the player hears it there. Each unheard character gets
 * one label: the gloss the planner wrote after the name, else the author's Stranger Name, else a neutral phrase,
 * never one that holds an unheard name. Two characters never share a label. A place or lore name that holds a
 * person's name stays as written, and so does a common word that only starts a sentence.
 */
export function hideUnheardNames(input: HiddenNamesInput): HiddenNames {
  const { plan, records, strangerNames, narration, playerWords, playerNames = [] } = input;
  const cast = records.filter((r) => r.kind === 'entity');
  const things = records.filter((r) => r.kind !== 'entity').map((r) => bare(r.name));
  const known = new Set([...cast.flatMap((r) => [r.name, ...r.aliases]), ...playerNames].map(formKey));
  // A word the world or the story also writes in lower case, such as "miners", is a common noun.
  const prose = [narration, plan, ...records.map((r) => r.text)].join('\n');
  const isNoun = (name: string) => wordsOf(name).every((word) => isEverydayName(word) || new RegExp(String.raw`(?<![\p{L}\p{N}])${escapeRegExp(word)}(?![\p{L}\p{N}])`, 'u').test(prose));
  const thingNames = records.filter((r) => r.kind !== 'entity').flatMap((r) => [r.name, ...r.aliases].map(bare));
  const coined = planCast(plan)
    .filter((c) => !known.has(formKey(c.name)) && isCoinedName(c.name) && !matchNames(c.name, thingNames, { partial: false }).length && !isNoun(c.name))
    .map((c) => ({ id: undefined, name: c.name, aliases: [] }));

  const people: { id?: string; name: string; aliases: readonly string[] }[] = [...cast, ...coined];
  const thingKeys = new Set(things.map(formKey));
  const characters = people.map((person): Character => {
    const others = new Set([...people.filter((p) => p !== person).map((p) => p.name), ...playerNames].flatMap(wordsOf));
    // An everyday word ("Cold" of "Cold Lights"), one another person's name holds, and a place or lore entry by itself point at no one for sure.
    const telling = distinctiveWords(bare(person.name)).filter((w) => !isEverydayName(w) && !thingKeys.has(formKey(w)) && !wordsOf(w).some((part) => others.has(part)));
    return { id: person.id, forms: [...[person.name, ...person.aliases.filter(writtenAsName)].map(bare), ...partsOf(bare(person.name), telling)].filter(Boolean) };
  });
  const unheard = characters.filter(({ forms }) => !forms.some((form) => matchNames(narration, [form], { partial: false }).length > 0
    || matchNames(playerWords, [form], { partial: false, requireCapital: isEverydayName(form) }).length > 0));
  if (!unheard.length) return { plan, hidden: [], labelsFor: () => ({}), hide: (text) => text };

  const characterOf = new Map(unheard.flatMap((c) => c.forms.map((form) => [formKey(form), c] as const)));
  const staying = [...things, ...playerNames.map(bare), ...characters.filter((c) => !unheard.includes(c)).flatMap((c) => c.forms)].filter((name) => name && !characterOf.has(formKey(name)));
  // The longest name at a spot wins, so a name that stays as written shields the shorter one inside it.
  const written = [...new Set([...staying, ...unheard.flatMap((c) => c.forms)])].sort((a, b) => b.length - a.length).map(formSource).join('|');
  const name = String.raw`(?<![\p{L}\p{N}_])(?:(?:[Tt]he|[Aa]n?)\s+)?(?<name>${written})(?![\p{L}\p{N}_])`;
  const NAMES = new RegExp(name, 'gu');
  const GLOSSED = new RegExp(String.raw`${name}(?:(?<mark>\*{0,2})\s*\((?<gloss>[^()]+)\))?`, 'gu');
  const charactersIn = (text: string) => [...text.matchAll(NAMES)].flatMap((m) => characterOf.get(formKey(m.groups!.name)) ?? []);

  const castIds = new Set(planCastIds(plan, records));
  const inCast = (character: Character) => character.id === undefined || castIds.has(character.id);
  // A common word that opens a sentence may be no name at all, unless the plan puts that character on stage.
  const isUnsure = (character: Character, match: string, before: string) => isEverydayName(match) && !/\s/.test(match) && !inCast(character) && SENTENCE_START_RE.test(before);
  const namedIn = (quote: string) => [...quote.matchAll(NAMES)].flatMap((m) => {
    const character = characterOf.get(formKey(m.groups!.name));
    return character && !inCast(character) && !isUnsure(character, m[0], quote.slice(0, m.index)) ? [character] : [];
  });
  const saidAloud = new Set(plan.split('\n').flatMap((line) => line.match(QUOTED_SPEECH_RE) ?? []).flatMap(namedIn));
  for (const [form, character] of characterOf) if (saidAloud.has(character)) characterOf.delete(form);
  const holdsUnheard = (text: string) => charactersIn(text).length > 0;

  // In the cast any gloss is a label. Parentheses elsewhere may say what someone does.
  const castGlosses = new Set(planCast(plan).map((c) => c.alias));
  const isLabel = (gloss: string) => castGlosses.has(gloss) || DESCRIBES_RE.test(gloss);
  const glosses = new Map<Character, string>();
  for (const { groups } of plan.matchAll(GLOSSED)) {
    const character = characterOf.get(formKey(groups!.name));
    const gloss = groups!.gloss?.trim();
    if (character && gloss && isLabel(gloss) && !glosses.has(character) && !holdsUnheard(gloss)) glosses.set(character, gloss);
  }
  const labels = new Map<Character, string>();
  const taken = new Map<string, number>();
  // Labels are given at first use, so a count tells apart only the characters this turn shows.
  const labelOf = (character: Character) => {
    if (!labels.has(character)) {
      const stranger = character.id === undefined ? undefined : strangerNames[character.id]?.trim();
      const label = glosses.get(character) ?? (stranger && !holdsUnheard(stranger) ? stranger : REVEAL_FALLBACK);
      const count = (taken.get(label.toLowerCase()) ?? 0) + 1;
      taken.set(label.toLowerCase(), count);
      labels.set(character, count > 1 ? `${label} (${count})` : label);
    }
    return labels.get(character)!;
  };
  const replace = (text: string, pattern: RegExp, shows: (character: Character) => boolean) => text.replace(pattern, (...args) => {
    const [match, offset, groups] = [args[0] as string, args.at(-3) as number, args.at(-1) as { name: string; mark?: string; gloss?: string }];
    const character = characterOf.get(formKey(groups.name));
    if (!character || !shows(character)) return match;
    const note = groups.gloss && !isLabel(groups.gloss.trim()) && !holdsUnheard(groups.gloss) ? ` (${groups.gloss})` : '';
    return isUnsure(character, match, text.slice(0, offset)) ? match : labelOf(character) + (groups.mark ?? '') + note;
  });
  const shownPlan = replace(plan, GLOSSED, () => true);
  return {
    plan: shownPlan,
    hidden: [...labels.keys()].map((c) => c.forms[0]),
    labelsFor: (ids) => Object.fromEntries([...labels].flatMap(([c, label]) => (c.id !== undefined && ids.includes(c.id) ? [[c.id, label]] : []))),
    hide: (text) => replace(text, NAMES, (character) => labels.has(character)),
  };
}
