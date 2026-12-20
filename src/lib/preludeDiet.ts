/** The prelude diet: a run's program holds only the prelude groups its code names, by a static scan. */

import { registerDevHook } from './devRouter';
import { awaitsPlayer, namesPlayer } from './scriptPrompts';

/** DEV only: a before-and-after measurement turns a diet off; a test names groups in `drop`, or stats in `dropStats`,
 *  to prove it sees the loss. */
export const dietSettings = {
  diet: true, statDiet: true, ownerOnly: true, engineByNeed: true, drop: [] as readonly string[], dropStats: [] as readonly string[],
};

const isOn = (setting: 'diet' | 'statDiet' | 'ownerOnly' | 'engineByNeed'): boolean => !import.meta.env.DEV || dietSettings[setting];

/** Whether `code`'s run takes the async engine: only a Script that may wait on the player's answer (Q18). */
export const runsOnAsyncEngine = (code: string): boolean =>
  (isOn('engineByNeed') ? awaitsPlayer(code) : namesPlayer(code));

/** One prelude group of a run's program, in program order. */
export interface PreludeSegment {
  name: string;
  source: string;
}

/** The groups a run may drop, and the names in code that reach each one. */
export const PRELUDE_REACH = {
  placeholders: /\bplaceholders\b/,
  traits: /\btraits\b/,
  entities: /\b(?:entities|persona|owner)\b/,
  locations: /\blocations?\b/,
  opening: /\bopening\b/,
  dictionaries: /\bdictionaries\b/,
  items: /\b(?:items|instance)\b/,
  currencies: /\bcurrencies\b/,
  effects: /\beffects\b/,
  media: /\bworld\b/,
  world: /\b(?:discover|memories|clock)\b/,
} as const satisfies Readonly<Record<string, RegExp>>;

export type DroppableGroup = keyof typeof PRELUDE_REACH;

/** The group that defines the global `name`; undefined for one that always runs. */
export const groupOfGlobal = (name: string): DroppableGroup | undefined =>
  (Object.keys(PRELUDE_REACH) as DroppableGroup[]).find((group) => PRELUDE_REACH[group].test(name));

/** Every group a group calls, while it builds or later from a getter or verb; a kept group keeps them all. */
/* eslint-disable no-restricted-syntax -- prelude group ids */
export const PRELUDE_NEEDS: Readonly<Record<string, readonly DroppableGroup[]>> = {
  entities: ['placeholders', 'world', 'media', 'items', 'effects'],
  locations: ['entities', 'world', 'media', 'items'],
  opening: ['entities', 'locations'],
  dictionaries: ['placeholders'],
  items: ['placeholders', 'world', 'media', 'entities', 'locations'],
  currencies: ['entities', 'world'],
  effects: ['entities', 'world'],
  media: ['world'],
  player: ['media'],
  narration: ['media'],
  selfEffect: ['effects'],
};
/* eslint-enable no-restricted-syntax */

/** A reach the scan cannot follow, read off the whole text: a string can name a member. */
const DYNAMIC_REACH = /\b(?:eval|Function|constructor|globalThis)\b|__formamorph/;

/** `this` as code: comments and string text never count, as authors write the word in both. */
const THIS_KEYWORD = /\bthis\b/;

/** `code` with comments, string text and regular expressions blanked; a template's `${}` stays code. A `/` after a
 *  value divides. */
export function codeOnly(code: string): string {
  let out = '';
  const templates: number[] = [];
  let braces = 0;
  let last = '';
  let at = 0;
  const skipQuoted = (quote: string) => {
    for (at += 1; at < code.length && code[at] !== quote && code[at] !== '\n'; at += 1) if (code[at] === '\\') at += 1;
    at += 1;
  };
  const skipTemplateText = () => {
    for (; at < code.length; at += 1) {
      if (code[at] === '\\') { at += 1; continue; }
      if (code[at] === '`') { at += 1; return; }
      if (code[at] === '$' && code[at + 1] === '{') { at += 2; templates.push(braces); return; }
    }
  };
  while (at < code.length) {
    const char = code[at];
    const next = code[at + 1];
    if (char === '/' && next === '/') {
      while (at < code.length && code[at] !== '\n') at += 1;
    } else if (char === '/' && next === '*') {
      const end = code.indexOf('*/', at + 2);
      at = end < 0 ? code.length : end + 2;
    } else if (char === '"' || char === "'") {
      skipQuoted(char);
      out += ' "" ';
      last = '"';
    } else if (char === '`') {
      at += 1;
      skipTemplateText();
      out += ' "" ';
      last = '"';
    } else if (char === '/' && (/^$|[(,=:[!&|?{};~]/.test(last) || /\b(?:return|typeof|case|in|of|void|delete|new|instanceof|throw|yield|await)\s*$/.test(out.slice(-32)))) {
      // A regular expression: its text is no code.
      let inClass = false;
      for (at += 1; at < code.length && code[at] !== '\n'; at += 1) {
        if (code[at] === '\\') { at += 1; continue; }
        if (code[at] === '[') inClass = true;
        else if (code[at] === ']') inClass = false;
        else if (code[at] === '/' && !inClass) break;
      }
      at += 1;
      out += ' "" ';
      last = '"';
    } else {
      if (char === '{') braces += 1;
      if (char === '}') {
        if (templates.length && templates[templates.length - 1] === braces) {
          templates.pop();
          at += 1;
          skipTemplateText();
          out += ' "" ';
          last = '"';
          continue;
        }
        braces -= 1;
      }
      out += char;
      if (!/\s/.test(char)) last = char;
      at += 1;
    }
  }
  return out;
}

/** `read` over a code, read once per code: a world's Scripts run every turn with the same code. */
const oncePerCode = <T>(read: (code: string) => T): ((code: string) => T) => {
  const byCode = new Map<string, T>();
  return (code) => {
    let known = byCode.get(code);
    if (known === undefined) {
      if (byCode.size >= 1000) byCode.clear();
      known = read(code);
      byCode.set(code, known);
    }
    return known;
  };
};

const usesThis = oncePerCode((code) => THIS_KEYWORD.test(codeOnly(code)));

/** Whether `code` can read a Layer's rule-picked Variant, which only the `layers` member reaches. */
export const readsLayers = (code: string): boolean =>
  !isOn('diet') || DYNAMIC_REACH.test(code) || usesThis(code) || /\blayers\b/.test(code);

const isDroppable = (name: string): name is DroppableGroup => Object.hasOwn(PRELUDE_REACH, name);

/** The droppable groups `code` reaches, with what they need; null when the run keeps the full program. `present`
 *  names the run's other groups, whose needs stay too; `forced` names groups the run keeps whatever the code. */
export function keptGroups(code: string, present: readonly string[], forced: readonly DroppableGroup[] = []): Set<DroppableGroup> | null {
  if (!isOn('diet') || DYNAMIC_REACH.test(code) || usesThis(code)) return null;
  return withoutDevDrops(groupsReached(code, present, forced));
}

/** The droppable groups `code`'s words reach, with what they, `present` and `forced` need. */
function groupsReached(code: string, present: readonly string[], forced: readonly DroppableGroup[]): Set<DroppableGroup> {
  const kept = new Set<DroppableGroup>();
  const keep = (name: string) => {
    if (isDroppable(name)) {
      if (kept.has(name)) return;
      kept.add(name);
    }
    for (const needed of PRELUDE_NEEDS[name] ?? []) keep(needed);
  };
  for (const name of present) if (!isDroppable(name)) keep(name);
  for (const name of forced) keep(name);
  for (const [name, pattern] of Object.entries(PRELUDE_REACH)) if (pattern.test(code)) keep(name);
  return kept;
}

const withoutDevDrops = (kept: Set<DroppableGroup>): Set<DroppableGroup> => {
  if (import.meta.env.DEV) for (const name of dietSettings.drop) kept.delete(name as DroppableGroup);
  return kept;
};

/** The `owner` members owner-only reach allows, each with the groups it calls past the owner's own entry. The entity
 *  verbs write through the world group. */
/* eslint-disable no-restricted-syntax -- entity member and prelude group ids */
export const OWNER_ONLY_MEMBERS: Readonly<Record<string, readonly DroppableGroup[]>> = {
  id: [], category: [], type: [], name: [], aliases: [], pronouns: [], kind: [], action: [], inScene: [], met: [], location: [],
  following: [], waiting: [], held: [], knownIn: [], knownInPlaces: [], description: [], summary: [], stats: [], traits: [],
  placeholders: ['placeholders'], move: ['world'], follow: ['world'], unfollow: ['world'], meet: ['world'], diary: ['world'],
};
/* eslint-enable no-restricted-syntax */

const OWNER_WORD = /\bowner\b/g;
/** A dot access right after an `owner` word: `.member` or `?.member`. */
const OWNER_MEMBER = /\s*\??\.\s*([A-Za-z_$][\w$]*)/y;
/** Whether the `owner` word at `at` of code-only text is some other name: a member of another value, a private name,
 *  or `$owner`. */
const notTheGlobal = (only: string, at: number): boolean => {
  let before = at - 1;
  while (before >= 0 && /\s/.test(only[before])) before -= 1;
  return before >= 0 && '.#$'.includes(only[before]);
};

/** The `owner` members `code` reads and its text with each `owner.member` blanked; null when any `owner` word is not
 *  a dot access to an allowed member, or sits in a comment or string. */
const ownerUses = oncePerCode((code): { members: ReadonlySet<string>; rest: string } | null => {
  const words = [...code.matchAll(OWNER_WORD)];
  const only = codeOnly(code);
  const codeWords = [...only.matchAll(OWNER_WORD)];
  if (!words.length || words.length !== codeWords.length) return null;
  const members = new Set<string>();
  let rest = '';
  let from = 0;
  for (const [at, word] of words.entries()) {
    if (notTheGlobal(only, codeWords[at].index)) return null;
    OWNER_MEMBER.lastIndex = word.index + word[0].length;
    const member = OWNER_MEMBER.exec(code)?.[1];
    if (member === undefined || !Object.hasOwn(OWNER_ONLY_MEMBERS, member)) return null;
    members.add(member);
    rest += `${code.slice(from, word.index)} `;
    from = OWNER_MEMBER.lastIndex;
  }
  return { members, rest: rest + code.slice(from) };
});

/** A run's owner-only reach: the entities group ships the owner's entry alone. */
export interface OwnerOnlyReach {
  /** The kept groups, `entities` and `placeholders` among them. */
  kept: Set<DroppableGroup>;
  /** Whether the code reads `owner.placeholders`, so the map carries the owner's root. */
  ownerPlaceholders: boolean;
  /** Whether the code also names the bare `placeholders` map, so the map carries its top level. */
  topPlaceholders: boolean;
}

/** `code`'s owner-only reach; null when the run keeps today's reach. The code must reach the entities group only
 *  through dot reads of allowed `owner` members, and nothing else the run keeps may call that group. */
export function ownerOnlyReach(code: string, present: readonly string[], forced: readonly DroppableGroup[] = []): OwnerOnlyReach | null {
  if (!isOn('diet') || !isOn('ownerOnly') || DYNAMIC_REACH.test(code) || code.includes('\\') || usesThis(code)) return null;
  const uses = ownerUses(code);
  if (!uses) return null;
  const kept = groupsReached(uses.rest, present, [...forced, ...[...uses.members].flatMap((member) => OWNER_ONLY_MEMBERS[member])]);
  if (kept.has('entities')) return null;
  // The entities prelude builds its entries' placeholder views through the placeholders group.
  kept.add('entities').add('placeholders');
  return {
    kept: withoutDevDrops(kept), ownerPlaceholders: uses.members.has('placeholders'), topPlaceholders: PRELUDE_REACH.placeholders.test(uses.rest),
  };
}

/** What follows a `stats` word that reads one entry by a literal name: `.name`, `?.name` or `[""]`, strings blanked. */
const ONE_STAT = /\s*(?:\??\.\s*[A-Za-z_$]|(?:\?\.\s*)?\[\s*""\s*\])/y;

/** Whether code reaches `stats` other than one entry by a literal name. A `stats` word the code-only pass blanked
 *  counts as a reach: that pass can misread a `/` and blank real code. */
const walksStats = oncePerCode((code) => {
  const only = codeOnly(code);
  const words = [...only.matchAll(/\bstats\b/g)];
  if (words.length !== (code.match(/\bstats\b/g)?.length ?? 0)) return true;
  return words.some((match) => {
    ONE_STAT.lastIndex = match.index + match[0].length;
    return !ONE_STAT.test(only);
  });
});

/** Whether `code` can reach the stat of a code name; null when it can reach every stat. A name counts wherever the
 *  raw code holds it; an escape could spell one the raw text does not, so it keeps every stat. */
export function statReach(code: string): ((name: string) => boolean) | null {
  if (!isOn('statDiet') || DYNAMIC_REACH.test(code) || code.includes('\\') || usesThis(code) || walksStats(code)) return null;
  if (import.meta.env.DEV && dietSettings.dropStats.length) return (name) => code.includes(name) && !dietSettings.dropStats.includes(name);
  return (name) => code.includes(name);
}

/** Whether a run keeps every `owner.stats` entry: past `self`, only an entity entry reaches that map, and every
 *  route to one walks it. */
export const keepsOwnerStats = (kept: ReadonlySet<DroppableGroup> | null): boolean =>
  !isOn('statDiet') || !kept || kept.has('entities');

const lineBreaks = (text: string): number => {
  let count = 0;
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) count += 1;
  return count;
};

/** The program: a kept segment as it is; a dropped one as its one-line stub, padded to the lines it held. */
export function dietProgram(
  segments: readonly PreludeSegment[], kept: ReadonlySet<string> | null, stubs: Readonly<Partial<Record<DroppableGroup, string>>>,
): string {
  return segments.map(({ name, source }) => {
    if (!kept || !isDroppable(name) || kept.has(name)) return source;
    return (stubs[name] ?? '') + '\n'.repeat(lineBreaks(source));
  }).join('\n');
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  registerDevHook('setScriptDiet', (next: Partial<typeof dietSettings>) => Object.assign(dietSettings, next));
}
