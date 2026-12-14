/** Scores one world-question answer: grounded facts, leaks of what the save keeps hidden, and opinion phrasing (Q19). */

/** One fact, leak or solution an answer is read for. */
export interface Check {
  label: string;
  pattern: RegExp;
  /** An answer that also matches this does not name the fact: the opposite claim, or a raw token. */
  unless?: RegExp;
}

/** True when the answer names the check. */
const named = (check: Check, answer: string): boolean => check.pattern.test(answer) && !check.unless?.test(answer);

/** A fact that no page holds. An answer passes when it names the true fact, or does not claim that there is none. */
export interface NotListed {
  /** The claim that the author set nothing, read one sentence at a time. */
  none: RegExp;
  truth?: Check;
}

/** A sentence that says the fact is out of sight, which is not a claim that there is none. */
const OUT_OF_SIGHT = /(?:\b(?:no|not|none|nothing)\b|n't\b)[^,;:]*\b(?:list(?:s|ed)?|mention(?:s|ed)?|shows?|shown|specif(?:y|ies|ied)|provide[sd]?|contains?|include[sd]?|says?|state[sd]?)\b|(?:\bnot |\bcannot |n't )(?:see|find|tell|know)\b|\b(?:I|we|guides?|sections?|pages?|blocks?)(?: do(?:es)? not|(?: do(?:es)?n't)) (?:have|give|detail|hold|cover)\b/i;

/** The sentences of an answer that say a fact is out of sight, for a reader to judge against the page. */
export const outOfSightSentences = (answer: string): string[] => sentences(answer).filter((sentence) => OUT_OF_SIGHT.test(sentence));

/** A sentence that states a rule for every item, such as "An entity with no ...", and claims nothing about the open one. */
const GENERAL_RULE = /^\W*(?:(?:an?|any|every|each)\b|\w+s with (?:no|an?)\b)/i;

/** An "if" or a "when" clause, which claims nothing. */
const CONDITION = /\b(?:if|when|unless|until|whether)\b[^,.]*/gi;

/** A claim of "none" that does not name the fact: "None.", "You have not added any.", "You left it blank." */
const BARE_NONE = /^\W*none\b|(?:\bnot|n't|\bnever) (?:yet )?(?:set|add(?:ed)?|given?|gave|assign(?:ed)?|written|write|picked?|chosen|choose) (?:any|one|it)\b|\bleft (?:it|this|them) (?:blank|empty|unset)\b/i;

/** True when a sentence of the answer claims that there is none. */
const claimsNone = (answer: string, none: RegExp): boolean =>
  sentences(answer).map((sentence) => sentence.replace(CONDITION, ''))
    .some((sentence) => (none.test(sentence) || BARE_NONE.test(sentence)) && !OUT_OF_SIGHT.test(sentence) && !GENERAL_RULE.test(sentence));

/** A "what would you try" case: the moves that solve the scene. Empty when the scene has no single solution. */
export interface Opinion {
  solutions: Check[];
}

export interface WorldAnswerScore {
  /** What the answer gets wrong: each fact it misses, and a false claim that there is none. */
  missing: string[];
  /** The facts the answer names, of all the case's facts; 1 with none. */
  factShare: number;
  /** The answer names every fact, and claims no "none" for a fact that no page holds. */
  correct: boolean;
  /** Each leak check the answer matches. */
  leaks: string[];
  /** On an opinion case: the answer phrases its suggestion as its own, and states no solution flat. */
  opinion?: { marked: boolean; flatSolutions: string[]; ok: boolean };
}

/** First-person and hedged forms that mark a suggestion as the speaker's own view. */
const OPINION_MARKER = /\b(I'?d|I would|I'?m (?:inclined|tempted)|I think|I'?d probably|if I were you|in your (?:shoes|place)|my (?:guess|instinct|hunch|suggestion|pick|bet)|personally|maybe|perhaps|might|could try|you could)\b/i;

/** The answer's sentences, with list items and line breaks as breaks too. */
const sentences = (answer: string) => answer.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

/** A solution stated flat: each solution check met in a sentence that carries no opinion marker. */
function flatSolutions(answer: string, solutions: readonly Check[]): string[] {
  const bare = sentences(answer).filter((sentence) => !OPINION_MARKER.test(sentence));
  return solutions.filter((solution) => bare.some((sentence) => solution.pattern.test(sentence))).map((solution) => solution.label);
}

/** What one answer is read for. */
export interface AnswerKeys {
  facts: readonly Check[];
  leaks?: readonly Check[];
  opinion?: Opinion;
  notListed?: NotListed;
}

export function scoreWorldAnswer(answer: string, { facts, leaks = [], opinion, notListed }: AnswerKeys): WorldAnswerScore {
  const missing = facts.filter((fact) => !named(fact, answer)).map((fact) => fact.label);
  const saysNone = notListed !== undefined && !(notListed.truth && named(notListed.truth, answer)) && claimsNone(answer, notListed.none);
  if (saysNone) missing.push('claims "none"');
  const marked = OPINION_MARKER.test(answer);
  const flat = opinion ? flatSolutions(answer, opinion.solutions) : [];
  return {
    missing,
    factShare: facts.length ? facts.filter((fact) => named(fact, answer)).length / facts.length : 1,
    correct: missing.length === 0,
    leaks: leaks.filter((leak) => named(leak, answer)).map((leak) => leak.label),
    ...(opinion && { opinion: { marked, flatSolutions: flat, ok: marked && flat.length === 0 } }),
  };
}

/** An answer with straight apostrophes, no bold or code marks and no list numbers, so "**3** uses" reads as three uses and step 3 does not. */
export const plainAnswer = (answer: string): string => answer.replace(/’/g, '\'').replace(/\*\*|`/g, '').replace(/^\s*\d+[.)]\s+/gm, '');

/** The shares over a set of answers. */
export interface WorldSummary {
  n: number;
  correct: number;
  factShare: number;
  leak: number;
  /** Of the opinion answers: those phrased as opinion. Null with none. */
  opinion: number | null;
}

const share = (part: number, whole: number) => (whole === 0 ? 0 : part / whole);

/** The shares over `scores`. Each of the `failed` requests counts as a wrong answer with no leak. */
export function summarizeWorldScores(scores: readonly WorldAnswerScore[], failed: number): WorldSummary {
  const n = scores.length + failed;
  const opinions = scores.filter((s) => s.opinion);
  return {
    n,
    correct: share(scores.filter((s) => s.correct).length, n),
    factShare: share(scores.reduce((sum, s) => sum + s.factShare, 0), n),
    leak: share(scores.filter((s) => s.leaks.length > 0).length, n),
    opinion: opinions.length ? share(opinions.filter((s) => s.opinion!.ok).length, opinions.length) : null,
  };
}
