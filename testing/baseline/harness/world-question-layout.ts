/**
 * The request layouts of the open-item layout probe. Each takes one answer request apart, gives the open item's
 * page the facts its case keys, and puts the parts back in the layout's own order. The facts stand as a page will
 * print them, so a layout is judged on whether the model answers from a page that holds the answer.
 */
import { DEFAULT_WORLD_EDITOR_RULES } from '@/lib/formaquestion/helpWorldRules';
import { worldTextOf } from '@/lib/formaquestion/worldIndex';
import { scoreWorldAnswer } from './world-question-score';
import type { World } from '@/types';
import { openCaseWorld, type OpenCase } from './world-question-open-cases';

/** A field that holds the author's own text: the first fact's proof, as the world stores it. */
const authored = (label: string) => (world: World, c: OpenCase): string => `**${label}:** ${c.facts[0].truth(world)}`;

/** The lines a page gains for its case's facts, by case. A case whose page holds its facts already has none. */
export const FACT_LINES: Readonly<Record<string, string | ((world: World, c: OpenCase) => string)>> = {
  'ph-partner': '**Placeholders:**\n- Partner: rolls one of Corporal Lund, Corporal Haddad, Corporal Pell, Corporal Moreau',
  'ph-sentry': 'Placeholder · Rolls one value\n\n**Values:**\n- Tam Harrow\n- Edric Moss\n- Dunstan Reed\n- Willem Carr',
  'ph-glass': '**Placeholders:**\n- Glass Reading: rolls one of steady (weight 2), falling fast (weight 7), rising (weight 1)',
  'cond-rope': '**Equip Requirements:** has the trait Sea Legs, or has the trait Galley Cook',
  'cond-light': '**Requirements:** has the trait Cleric, or has the trait Paladin',
  'cond-locked': '**Unlocked When:** the player owns the item Brass Key',
  'match-tombstone': '**Matching:** Match Whole Words on · Case Sensitive off',
  'match-depth': '**Matching:** Scan Depth: 3 messages',
  'mod-watcher': '**Modifiers:**\n- Stamina max +10\n- Gives the trait Sea Legs\n- Gives the effect Keen Eyes\n- Gives the body Oilskin Frame',
  'mod-flask': '**Modifiers:**\n- When used: gives the effect Warm Broth for 6 hours',
  'effect-tea': 'Effect · Lasts 8 hours\n\n**Modifiers:**\n- Faith regen +3 per hour',
  'effect-ward': 'Effect · Lasts 8 hours\n\n**Modifiers:**\n- Gives the trait Arcane Ward',
  'effect-chill': 'Effect · Lasts 4 hours · When gained again: Stacks, up to 3 copies\n\n**Description:** Cold water soaks through every layer.\n\n**Modifiers:**\n- Stamina regen -2',
  'opening-wastes': authored('Openings'),
  'opening-marlo': '**Openings:**\n- Time: evening · Weather: storm. I step off the gangway with the letter inside my coat and look for the harbor master.',
  'opening-rarest': (world) => `**Openings, by chance:**\n${(world.worldOverview.openings ?? []).map((opening, at, all) => `- ${at === all.length - 1 ? 10 : 30}% chance: ${opening.text.replace(/\n+/g, ' ')}`).join('\n')}`,
  'world-tags': '**Tags:** example, fantasy, rpg, adventure',
  'world-intro': authored('Intro Readme'),
  'world-weather': '**Starting Time:** dawn\n\n**Allowed Weather:** fog, rain, storm',
  'option-length': '**Values:**\n- Short: tells the AI "Keep each reply brief: two or three sentences at most."',
  'option-cabin': '**Values:**\n- Steerage (default): no changes\n- Cabin: Warmth max +20; the player starts with 2 Flask of Broth',
  'option-preset': '**Values:**\n- Old Hand: sets Ferry Class to Cabin; picks the trait Sea Legs; starts at Ferry Landing',
  'used-heritage': 'Placeholder\n\n**Pinned By:**\n- Trait Human pins Human\n- Trait Elf pins Elf\n- Trait Dwarf pins Dwarf\n- Trait Halfling pins Halfling',
  'used-paladin': '**Used By:**\n- Item Cold Iron Sword: equip requirement\n- Item Ember Holy Symbol: equip requirement\n- Item Oath-Keeper\'s Shield: equip requirement',
  'used-broth': 'Effect · Lasts 2 hours\n\n**Modifiers:**\n- Warmth regen +5\n\n**Used By:**\n- Item Flask of Broth: gives it when used\n- Trait Galley Cook: gives it',
  'fixed-regen': 'Regen: 6 per day',
  'fixed-stack': 'Stackable: yes',
  'fixed-name': '**Name:** {Designation}, a placeholder chip',
  'list-effects': '**Effects in this list:**\n- Ember Ash Tea\n- Grave Chill Salve\n- Maelis\'s Ward Scroll',
  'list-stats': '**Stats in this list:**\n- Destruction\n- Alert Level\n- Pursuit',
  'list-items': '**Items in this list:**\n- Brass Key\n- Flask of Broth\n- Weather Glass\n- Tarred Rope',
  'library-father': authored('AI Description'),
  'library-vice': '**Placeholders:**\n- Vice President: rolls one of Chiyo Ando, Daichi Kimura, Emi Nakano, Kaito Shimizu',
  'library-entry': authored('Value'),
};

/** The page titles of the cases with no open item. */
const TAB_TITLES: Readonly<Record<string, string>> = {
  'opening-rarest': 'Openings tab',
  'list-effects': 'Effects tab', 'list-stats': 'Stats tab', 'list-items': 'Items tab',
};

/** One answer request's user message, in its parts. */
export interface RequestParts {
  /** The guide sections, best first, wrapped. */
  guide: string[];
  /** The world sections other than the open item's, wrapped. */
  world: string[];
  /** The open item's page, or none on a question that pins nothing. */
  open: { kind: string; markdown: string; real: boolean } | null;
  /** The line that names the screen. */
  screen: string;
  question: string;
  /** The grounding line and every rider after it. */
  rest: string;
}

const blockOf = (message: string, tag: string): string | null => new RegExp(`<${tag}>\\n([\\s\\S]*?)\\n</${tag}>`).exec(message)?.[1] ?? null;
const sectionsIn = (block: string | null): string[] => block?.match(/<section [^>]*>\n[\s\S]*?\n<\/section>/g) ?? [];

/** Takes a captured user message apart. `pinned` is the open item's page, which the app sends last in the world block. */
export function partsOf(c: OpenCase, message: string, pinned: string | null): RequestParts {
  const worldSections = sectionsIn(blockOf(message, 'world'));
  const tail = /(The player asks from this screen: [^\n]*)\n\n(Question: [\s\S]*?)\n\n(Answer the question from [\s\S]*)$/.exec(message);
  if (!tail) throw new Error(`${c.id}: the message has no screen, question and grounding lines`);
  if (pinned !== null && !worldSections.at(-1)?.includes(pinned)) throw new Error(`${c.id}: the open item does not end the world block`);
  const written = FACT_LINES[c.id];
  const lines = typeof written === 'function' ? written(openCaseWorld(c.world), c) : written;
  const title = c.open ? c.open.name : TAB_TITLES[c.id];
  const kind = pinned !== null ? /kind="([^"]+)"/.exec(worldSections.at(-1)!)![1] : c.open?.kind === 'entry' ? 'dictionary' : c.open?.kind ?? 'tab';
  const markdown = pinned !== null ? [pinned, ...(lines ? [lines] : [])].join('\n\n') : lines ? `# ${title}\n\n${lines}` : null;
  // A library editor sends no world block today, so its stand-in brings the world grounding along.
  const noWorld = blockOf(message, 'world') === null;
  return {
    guide: sectionsIn(blockOf(message, 'guide')),
    world: pinned !== null ? worldSections.slice(0, -1) : worldSections,
    open: markdown === null ? null : { kind, markdown: worldTextOf(openCaseWorld(c.world))(markdown), real: pinned !== null },
    screen: tail[1], question: tail[2],
    rest: noWorld && markdown !== null ? `${tail[3].replace('the guide sections above', 'the guide and world sections above')}\n\n${DEFAULT_WORLD_EDITOR_RULES}` : tail[3],
  };
}

/** The keyed facts a case's page leaves out, so a gap in the stand-in lines fails before any request. */
export const factsMissing = (c: OpenCase, page: string): string[] =>
  scoreWorldAnswer(page.replace(/\*\*/g, ''), { facts: c.facts }).missing.filter((label) => !FACTS_BY_RULE.has(label));

/** Facts a reader works out from the page's settings, which no page states in the key's words. */
const FACTS_BY_RULE = new Set(['does not fire', 'it stacks']);

const block = (tag: string, sections: readonly string[]): string => `<${tag}>\n${sections.join('\n\n')}\n</${tag}>`;
const sectionOf = ({ kind, markdown }: { kind: string; markdown: string }): string => `<section kind="${kind}">\n${markdown}\n</section>`;
const join = (...parts: (string | false)[]): string => parts.filter(Boolean).join('\n\n');

type Layout = (parts: RequestParts & { open: NonNullable<RequestParts['open']> }) => string;

const OPEN_SCREEN_TAIL = 'The words "here" and "this" in the question mean it. The first guide section explains it.';
const openWords = (screen: string): string => screen.replace(OPEN_SCREEN_TAIL, 'The words "here" and "this" in the question mean the open item. The <open> block holds its page.');

const ownBlock = (guide: number): Layout => (p) => join(guide > 0 && block('guide', p.guide.slice(0, guide)), block('world', p.world), p.screen, block('open', [sectionOf(p.open)]), p.question, p.rest);

/** Every layout by arm id; the app sends `current`. A request that pins nothing goes out as the app sends it, in every arm. */
export const LAYOUTS = {
  current: (p) => join(block('guide', p.guide), block('world', [...p.world, sectionOf(p.open)]), p.screen, p.question, p.rest),
  worldFirst: (p) => join(block('world', [sectionOf(p.open), ...p.world]), block('guide', p.guide), p.screen, p.question, p.rest),
  firstInWorld: (p) => join(block('guide', p.guide), block('world', [sectionOf(p.open), ...p.world]), p.screen, p.question, p.rest),
  openBlock: ownBlock(Infinity),
  openBlockGuide1: ownBlock(1),
  openBlockGuide0: ownBlock(0),
  openBlockWords: (p) => join(block('guide', p.guide), block('world', p.world), openWords(p.screen), block('open', [sectionOf(p.open)]), p.question, p.rest),
} as const satisfies Record<string, Layout>;

export type LayoutId = keyof typeof LAYOUTS;

export const layoutMessage = (parts: RequestParts, id: LayoutId): string | null =>
  (parts.open ? LAYOUTS[id]({ ...parts, open: parts.open }) : null);
