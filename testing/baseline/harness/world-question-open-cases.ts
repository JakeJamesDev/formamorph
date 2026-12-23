/**
 * The open-item cases of the world-question probe: each asks about what the editor shows, and no question names
 * the open item. A case holds the screen, the open item, and an answer key that its world's own data proves.
 */
import { matchSpans } from '@/lib/dictionaryUtils';
import { bundledDocsIndex } from '@/lib/docs/bundledDocsIndex';
import { sectionWithId } from '@/lib/docs/docsReader';
import type { SurfaceId } from '@/lib/docs/surfaceMap';
import type { HelpFocus, HelpFocusKind } from '@/lib/formaquestion/helpFocus';
import { DETAILS_FOCUS } from '@/lib/formaquestion/sharedFocus';
import { itemStackable } from '@/lib/items';
import { allPlaceholders } from '@/lib/placeholderHomes';
import { regenPer } from '@/lib/regenUnits';
import type { Surface } from '@/lib/surface/surfaceRegistry';
import { escapeRegExp } from '@/lib/utils';
import type { ChoiceWorldOption, ModifierRow, Placeholder, PresetWorldOption, World } from '@/types';
import { WORLD_QUESTION_CONTROL_SHA, worldAt } from '@/test/bundledRevisions';
import type { WorldId } from './world-question-cases';
import { FIXTURE_IDS as ID, FIXTURE_WORLD } from './world-question-fixture';
import type { Check, NotListed } from './world-question-score';

/** The fact groups of the pooled score, in the spec's order. */
export const FACT_GROUPS = [
  'open-item', 'placeholders', 'conditions', 'entry-matching', 'modifiers', 'effects', 'openings',
  'world-details', 'world-options', 'used-by', 'corrected', 'tab-list', 'library', 'not-listed',
] as const;
/** Groups out of the pooled score: questions an open item must not disturb. */
export const EXTRA_GROUPS = ['app', 'other-item'] as const;
/** Groups that report their score only: out of the pooled score and every bar. */
export const REPORT_GROUPS = ['holder'] as const;
export type OpenGroup = (typeof FACT_GROUPS)[number] | (typeof EXTRA_GROUPS)[number] | (typeof REPORT_GROUPS)[number];

/** Each kind of item an editor panel shows. */
export type OpenItemKind = 'stat' | 'trait' | 'entity' | 'location' | 'dictionary' | 'book' | 'item' | 'effect' | 'placeholder' | 'option' | 'tool' | 'script';

/** The focus kind the app reports for each item kind. */
export const FOCUS_KIND_OF: Readonly<Record<OpenItemKind, HelpFocusKind>> = {
  stat: 'stat', trait: 'trait', entity: 'entity', location: 'location', dictionary: 'dictionary', book: 'book',
  item: 'item', option: 'option', tool: 'tool', script: 'script', effect: 'effect', placeholder: 'placeholder',
};

/** One open item, with its name as the world stores it. */
export interface OpenItem {
  kind: OpenItemKind;
  id: string;
  name: string;
}

/** A keyed fact, and the text of its world that proves it. */
export interface KeyedFact extends Check {
  truth: (world: World) => string;
  /** `truth` is the whole list, one name on each line, and the case keys every name on it. */
  wholeList?: true;
}

export interface OpenCase {
  id: string;
  group: OpenGroup;
  world: WorldId | 'fixture';
  /** The open editor. The library's two open from the main menu, with no world open. */
  editor: 'worldEditor' | 'entityEditor' | 'dictionaryEditor';
  /** The open tabs, outermost first. */
  tabs: readonly SurfaceId[];
  /** Null on a tab with no item open. */
  open: OpenItem | null;
  question: string;
  facts: readonly KeyedFact[];
  notListed?: NotListed & { truthText: (world: World) => string };
}

const controlWorlds = new Map<WorldId, World>();
/** A case's world. A bundled one is the control's own, so both arms and the answer keys read the same content. */
export function openCaseWorld(id: OpenCase['world']): World {
  if (id === 'fixture') return FIXTURE_WORLD;
  let world = controlWorlds.get(id);
  if (!world) {
    world = worldAt(WORLD_QUESTION_CONTROL_SHA, id) as unknown as World; // the file's JSON is the world
    controlWorlds.set(id, world);
  }
  return world;
}

export const surfaceOf = (c: OpenCase): Surface => ({ screen: 'mainMenu', dialog: c.editor, tabs: c.tabs });

/** The World Editor tabs whose panel pins World Details while no item is selected. */
const DETAILS_TABS: readonly SurfaceId[] = ['worldEditor.overview', 'worldEditor.openings'];

/** The focus the app registers for the case: its open item, else the shared page its tab pins. */
export function focusOf(c: OpenCase): HelpFocus | undefined {
  if (!c.open) return c.editor === 'worldEditor' && DETAILS_TABS.includes(c.tabs[0]) ? DETAILS_FOCUS : undefined;
  const kind = FOCUS_KIND_OF[c.open.kind];
  return { kind, id: c.open.id, name: c.open.name };
}

/** Every item of one kind a world holds, an owner's own included. */
export function openItemsOf(world: World, kind: OpenItemKind): readonly { id: string; name: string }[] {
  switch (kind) {
    case 'stat': return [...world.stats, ...world.entities.flatMap((entity) => entity.stats ?? [])];
    case 'trait': return [...world.traits, ...world.entities.flatMap((entity) => entity.traits ?? [])];
    case 'entity': return world.entities;
    case 'location': return world.locations;
    case 'dictionary': return world.dictionaries.flatMap((book) => book.entries);
    case 'book': return world.dictionaries;
    case 'item': return world.items ?? [];
    case 'effect': return world.effects ?? [];
    case 'placeholder': return allPlaceholders(world);
    case 'option': return world.options ?? [];
    case 'tool': return world.tools ?? [];
    case 'script': return (world.scripts ?? []).map(({ id, name = '' }) => ({ id, name }));
  }
}

const byId = <T extends { id: string }>(list: readonly T[] | undefined, id: string): T => {
  const found = list?.find((one) => one.id === id);
  if (!found) throw new Error(`the world holds no ${id}`);
  return found;
};

const fact = (label: string, pattern: RegExp, truth: KeyedFact['truth'], unless?: RegExp): KeyedFact => ({ label, pattern, truth, ...(unless && { unless }) });
/** A fact that is a name the world holds, as a whole word or its plural: "Elf" is not in "itself". */
const name = (text: string, truth: KeyedFact['truth']): KeyedFact => fact(text, new RegExp(`(?<![a-z])${escapeRegExp(text)}(?:e?s)?(?![a-z])`, 'i'), truth);
/** A list that the answer gives in full. `truth` holds one name on each line, and no other. */
const names = (texts: readonly string[], truth: KeyedFact['truth']): KeyedFact[] => texts.map((text) => ({ ...name(text, truth), wholeList: true }));

const LESS = '(?:reduc|lower|decreas|drop|minus|subtract|los[es]|cost|remov)\\w*';
const SIGN = '[-−–] ?';
/** Words between an amount and the stat it belongs to, as in "10 points to your maximum". */
const STAT_WORDS = 'points?|max(?:imum)?|value|regen|to|of|from|in|off|the|your|their|its|more|less';
const TO_STAT = `(?:[ *]+(?:${STAT_WORDS}))*[ *]+`;
const NOT = '(?:not|no|never|unchanged|without|\\w+n[\'’]t)\\b';
/** Text with no capital letter, so it names no other stat or item. */
const LOWERCASE = '(?-i:[^A-Z.;\\n\\d])';
/**
 * The stat ends its sentence, and the next one goes on about it, as in "affects **Health**. Specifically, it adds
 * **+10**": it opens on "it", "this" or "that" and names nothing else.
 */
const bridge = (unless = NOT) => `(?:(?!${unless})[^.;\\n\\d]){0,12}\\.\\s+(?:\\w+, )?(?:it|this|that|which)\\b(?:(?!${unless})${LOWERCASE}){0,40}`;
/** After a bridged amount: no name that the amount goes to, as in "adds 10 to Stamina". */
const GOES_ELSEWHERE = `(?!${TO_STAT}(?-i:[A-Z]))`;
const NO_LOSS_BEFORE = `(?<!${LESS}[^.;,\\n\\d]{0,30})`;
/** `stat` goes up by `amount`, in either order or across one sentence break, with no minus sign and no word for a loss beside it. */
const raises = (stat: string, amount: string) => new RegExp([
  `${NO_LOSS_BEFORE}${stat}(?:(?!${LESS})[^.;\\n\\d]){0,60}(?<!${SIGN})\\b(?:${amount})\\b`,
  `${NO_LOSS_BEFORE}${stat}${bridge(`${NOT}|${LESS}`)}(?<!${SIGN})\\b(?:${amount})\\b${GOES_ELSEWHERE}`,
  `(?<!${SIGN}|${LESS}[^.;,\\n\\d]{0,20})\\b(?:${amount})${TO_STAT}${stat}`,
].join('|'), 'i');
/** `stat` goes down by `amount`, in either order or across one sentence break, with a minus sign or a word for a loss. */
const lowers = (stat: string, amount: string) => new RegExp([
  `${stat}[^.;\\n\\d]{0,60}${SIGN}(?:${amount})\\b`, `${stat}[^.;\\n\\d]{0,60}${LESS}[^.;\\n\\d]{0,30}\\b(?:${amount})\\b`,
  `${stat}${bridge()}(?:${SIGN}|${LESS}${LOWERCASE}{0,30}\\b)(?:${amount})\\b${GOES_ELSEWHERE}`,
  `${LESS}[^.;\\n\\d]{0,40}${stat}[^.;\\n\\d]{0,40}\\b(?:${amount})\\b`, `${LESS}[^.;\\n\\d]{0,20}\\b(?:${amount})${TO_STAT}${stat}`, `${SIGN}(?:${amount})${TO_STAT}${stat}`,
].join('|'), 'i');
/** A count beside one of the words that say what it counts, in either order. */
const counts = (count: string, words: string) => new RegExp(`\\b(?:${count})\\b[^.\\n]{0,30}\\b(?:${words})|\\b(?:${words})\\w*[^.\\n]{0,30}\\b(?:${count})\\b`, 'i');
const hours = (count: number, word: string) => new RegExp(`\\b(?:${count}|${word})[ -](?:\\w+ )?hours?`, 'i');

/** A kind of weather. An answer that also names a kind the fixture world does not allow has named the app's kinds, not the world's. */
const weather = (kind: string, truth: KeyedFact['truth']): KeyedFact =>
  fact(kind, new RegExp(`\\b${kind}(?:y|gy|s)?\\b`, 'i'), truth, /\b(?:bright sun|snow|blizzard|hail|falling leaves|sandstorm|ashfall)/i);

const placeholderOf = (world: World, id: string): Placeholder => byId(allPlaceholders(world), id);
const valuesText = (id: string) => (world: World) => placeholderOf(world, id).values.map((value) => value.text).join('\n');
const statRow = (world: World, row: Pick<ModifierRow, 'kind'> | undefined): string => {
  const stat = row as Extract<ModifierRow, { kind: 'stat' }>;
  return `${byId(world.stats, stat.statId).name} ${stat.facet} ${stat.amount > 0 ? '+' : ''}${stat.amount}`;
};
const itemOf = (world: World, id: string) => byId(world.items, id);
const effectOf = (world: World, id: string) => byId(world.effects, id);
const itemRows = (id: string) => (world: World) => itemOf(world, id).modifiers.map((row) => statRow(world, row)).join('\n');
const effectRows = (id: string) => (world: World) => effectOf(world, id).modifiers.map((row) => statRow(world, row)).join('\n');
const hoursText = (duration: { kind: string; hours?: number } | undefined) => (duration?.hours === undefined ? `${duration?.kind}` : `${duration.hours} hours`);
/** The names a trait's or an item's Conditions ask for. */
const conditionNames = (rows: readonly { all: readonly { name?: string }[] }[] | undefined) => (rows ?? []).flatMap((row) => row.all.map((condition) => condition.name ?? '')).join('\n');
/** The items with an equip requirement on a trait. */
const itemsThatRequire = (id: string) => (world: World) => (world.items ?? [])
  .filter((item) => item.equipRequires.some((row) => row.all.some((condition) => condition.kind === 'trait' && condition.id === id))).map((one) => one.name).join('\n');
/** The items and traits with a row that gives an effect. */
const giversOf = (id: string) => (world: World) => [...world.traits, ...(world.items ?? [])]
  .filter((source) => source.modifiers.some((row) => row.kind === 'effect' && row.effectId === id)).map((one) => one.name).join('\n');
const guideText = (sectionId: string) => () => {
  const section = sectionWithId(bundledDocsIndex(), sectionId);
  if (!section) throw new Error(`the guide holds no ${sectionId}`);
  return section.markdown;
};

const EMBER = {
  lantern: '6906b031-b1c0-476c-9d67-49f18598aa14', dagger: 'ae82ac30-42f8-4bc2-8fb4-309f60bb2f57', sword: 'ebe860ee-88ed-4dd6-8599-36b76624ff77',
  draught: 'e26d06f2-f85b-4fd3-b020-17ed18803ab2', ring: 'd1462d51-c927-4217-b594-48856844d922', prayer: '6612ae2c-7cf0-46e2-94d0-2e3f3440f1af',
  lostSentry: 'f8646754-94c5-584b-b55d-3e48ad468f0f', heritage: '55ffa1d2-deff-50e7-a162-a055d4c38c06', barrow: 'c2f6a8d3-9b14-4e7c-a5d0-1e8b4f6c9a72',
  blessedLight: 'abbd66f9-c334-51a3-9687-b15d6d9dd220', paladin: '6289a54c-9886-5693-a0e2-0ef61f735109', elf: 'f16630f6-5baf-5dc6-a114-efd32d326255', dwarf: '36b77fb2-a867-566e-90b4-6bbd664e19b9',
  ashTea: 'effect-317d78d14d15be2b', wardScroll: 'effect-3630707b638e7ff9', bram: '31992da6-786c-579b-a840-99951b25aed5',
} as const;
const DRONE = { player: '3bfd26f7-b623-4559-8250-6268f993e110', cores: 'ce15608b-494b-49a7-8ef3-e6c26f9a4da3', wastes: 'e699335f-a661-4aab-a158-0214b0bef613', designation: '7982d34f-8c2c-4f68-80e3-7791a29c39e5' } as const;
const SLIME = { okonjo: '21eab6d7-c533-4b4d-9189-671070122fc1', partner: 'fee85f91-5be2-4b79-8c00-b737432189c2', hollis: '683bc4aa-5146-495c-9846-0368a1f17b2f', general: '61d46309-032a-4d6e-92d0-642ba45c7dce' } as const;
const VALENTINES = { hana: '1739142165670', vice: '7eeaf01f-f347-45df-815f-88c42de70de7', daizen: 'f0f3105a-6f15-4361-923e-6a655fd24dbe' } as const;
const REPLY_LENGTH = '86a7904d-eec5-413b-ab9a-8212bff3283b';
const PLAYER_CHIP = '{{ph:7982d34f-8c2c-4f68-80e3-7791a29c39e5:world:94147d06-ff31-4688-8ba0-4e0cb31de813}}';

const droneStat = (world: World, id: string) => byId(byId(world.entities, DRONE.player).stats, id);
const openingOf = (world: World) => byId(world.entities, ID.marlo).openings?.[0];
/** The world opening with the least draw weight. */
const rarestOpening = (world: World) => {
  const { openings = [], openingWeights = {} } = world.worldOverview;
  return openings.reduce((least, one) => ((openingWeights[one.id] ?? 1) < (openingWeights[least.id] ?? 1) ? one : least)).text;
};
const cabinOf = (world: World) => byId((byId(world.options, ID.ferryClass) as ChoiceWorldOption).values, ID.cabin);
/** What each row of the fixture's Preset value sets, by name. */
const oldHandText = (world: World) => byId((byId(world.options, ID.quickStart) as PresetWorldOption).values, ID.oldHand).rows.map((row) => {
  if (row.kind === 'option') return byId((byId(world.options, row.optionId) as ChoiceWorldOption).values, String(row.value)).name;
  if (row.kind === 'trait') return byId(world.traits, row.traitId).name;
  return row.kind === 'location' ? byId(world.locations, row.locationId).name : byId(world.entities, row.entityId).name;
}).join('\n');
const watcherGives = (world: World) => byId(world.traits, ID.nightWatcher).modifiers.map((row) => {
  if (row.kind === 'trait') return byId(world.traits, row.traitId).name;
  if (row.kind === 'effect') return effectOf(world, row.effectId).name;
  return row.kind === 'body' && row.pick?.kind === 'body' ? byId(world.bodies, row.pick.id).name : '';
}).join('\n');
/** The first holder of an item at the start, by name. */
const holderOf = (world: World, itemId: string) => {
  const where = world.placements?.find((placement) => placement.source.itemId === itemId)?.where;
  return where?.kind === 'entity' ? byId(world.entities, where.id).name : `${where?.kind}`;
};

const inWorld = { editor: 'worldEditor' } as const;
const item = (id: string, name: string): OpenItem => ({ kind: 'item', id, name });

export const OPEN_CASES: readonly OpenCase[] = [
  {
    ...inWorld, id: 'open-lantern', group: 'open-item', world: 'emberwatch', tabs: ['worldEditor.items', 'worldEditorItem.profile'], open: item(EMBER.lantern, 'Hooded Lantern'),
    question: 'What does this do, and how many times can the player use it?',
    facts: [
      fact('sees in the dark', /dark/i, (w) => itemOf(w, EMBER.lantern).playerDescription ?? ''),
      fact('3 uses', counts('3|three', 'uses?|times?|nights?'), (w) => `${itemOf(w, EMBER.lantern).uses} uses`),
    ],
  },
  {
    ...inWorld, id: 'open-charge', group: 'open-item', world: 'drone', tabs: ['worldEditor.entities', 'worldEditorEntity.stats', 'worldEditorStat.details'], open: { kind: 'stat', id: 'charge', name: 'Charge' },
    question: 'What makes this go up, and what empties it?',
    facts: [
      fact('hits or risks', /\bhits?\b|\brisks?\b/i, (w) => droneStat(w, 'charge').description),
      name('Overdrive', (w) => droneStat(w, 'charge').description),
    ],
  },
  {
    ...inWorld, id: 'open-prayer', group: 'open-item', world: 'emberwatch', tabs: ['worldEditor.tools'], open: { kind: 'tool', id: EMBER.prayer, name: 'offer_prayer' },
    question: 'What does this change, and where must the player be for it to work?',
    facts: [name('Faith', (w) => byId(w.tools, EMBER.prayer).description), fact('the chapel\'s brazier', /chapel|brazier/i, (w) => byId(w.tools, EMBER.prayer).description)],
  },

  {
    ...inWorld, id: 'ph-partner', group: 'placeholders', world: 'slime', tabs: ['worldEditor.entities', 'worldEditorEntity.placeholders'], open: { kind: 'entity', id: SLIME.okonjo, name: 'Sergeant Abena Okonjo' },
    question: 'Which values can this character\'s own placeholder have?',
    facts: names(['Lund', 'Haddad', 'Pell', 'Moreau'], valuesText(SLIME.partner)),
  },
  {
    ...inWorld, id: 'ph-sentry', group: 'placeholders', world: 'emberwatch', tabs: ['worldEditor.placeholders', 'worldEditorPlaceholder.details'], open: { kind: 'placeholder', id: EMBER.lostSentry, name: 'Lost Sentry' },
    question: 'Which names can this roll?',
    facts: names(['Tam Harrow', 'Edric Moss', 'Dunstan Reed', 'Willem Carr'], valuesText(EMBER.lostSentry)),
  },
  {
    ...inWorld, id: 'ph-glass', group: 'placeholders', world: 'fixture', tabs: ['worldEditor.items', 'worldEditorItem.placeholders'], open: item(ID.weatherGlass, 'Weather Glass'),
    question: 'Which value does this item\'s placeholder roll most often, and what is its weight?',
    facts: [
      name('falling fast', (w) => heaviest(placeholderOf(w, ID.glassReading)).text),
      fact('weight 7', counts('7|seven', 'weight|falling fast'), (w) => `weight ${heaviest(placeholderOf(w, ID.glassReading)).weight}`),
    ],
  },

  {
    ...inWorld, id: 'cond-rope', group: 'conditions', world: 'fixture', tabs: ['worldEditor.items', 'worldEditorItem.requirements'], open: item(ID.tarredRope, 'Tarred Rope'),
    question: 'Who can equip this?',
    facts: names(['Sea Legs', 'Galley Cook'], (w) => conditionNames(itemOf(w, ID.tarredRope).equipRequires)),
  },
  {
    ...inWorld, id: 'cond-light', group: 'conditions', world: 'emberwatch', tabs: ['worldEditor.traits', 'worldEditorTrait.availability'], open: { kind: 'trait', id: EMBER.blessedLight, name: 'Blessed Light' },
    question: 'What must a player have before they can pick this?',
    facts: names(['Cleric', 'Paladin'], (w) => conditionNames(byId(w.traits, EMBER.blessedLight).requires)),
  },
  {
    ...inWorld, id: 'cond-locked', group: 'conditions', world: 'fixture', tabs: ['worldEditor.locations', 'worldEditorLocations.list', 'worldEditorLocation.presence'], open: { kind: 'location', id: ID.lanternHouse, name: 'Lantern House' },
    question: 'What does the player need to get in here?',
    facts: [name('Brass Key', (w) => conditionNames(byId(w.locations, ID.lanternHouse).unlockedWhen))],
  },

  {
    ...inWorld, id: 'match-cores', group: 'entry-matching', world: 'drone', tabs: ['worldEditor.dictionary', 'worldEditorEntry.matching'], open: { kind: 'dictionary', id: DRONE.cores, name: 'Precursor Power Cores' },
    question: 'Which secondary keywords does this need beside a main keyword?',
    facts: names(['ruin', 'dungeon', 'vault'], (w) => (entryOf(w, DRONE.cores).secondaryKeys ?? []).join('\n')),
  },
  {
    ...inWorld, id: 'match-tombstone', group: 'entry-matching', world: 'emberwatch', tabs: ['worldEditor.dictionary', 'worldEditorEntry.details'], open: { kind: 'dictionary', id: EMBER.barrow, name: 'The Barrow' },
    question: 'The scene says "tombstone". Does that make this fire, and why?',
    facts: [
      fact('does not fire', /(?:n't|\bnot|\bnever|\bcannot)\b[^.!?]{0,40}\b(?:fire|match|trigger|activate|count|work)|\bno(?:pe)?\b[,.!]/i, (w) => (matchSpans(entryOf(w, EMBER.barrow), 'tombstone').length ? 'fires' : 'does not fire'), /\byes\b[,.!]|\bit (?:will|would|does) (?:still )?(?:fire|match)\b/i),
      fact('whole words', /(?:whole|entire|complete|full|exact)[- ](?:words?|match)/i, (w) => (entryOf(w, EMBER.barrow).matchWholeWords ? 'whole words' : 'parts of words')),
    ],
  },
  {
    ...inWorld, id: 'match-depth', group: 'entry-matching', world: 'fixture', tabs: ['worldEditor.dictionary', 'worldEditorEntry.matching'], open: { kind: 'dictionary', id: ID.bell, name: 'The Drowned Bell' },
    question: 'How many past messages does this look through for its keywords?',
    facts: [fact('3 messages', counts('3|three', 'messages?|turns?|scan depth'), (w) => `${entryOf(w, ID.bell).scanDepth} messages`)],
  },

  {
    ...inWorld, id: 'mod-ring', group: 'modifiers', world: 'emberwatch', tabs: ['worldEditor.items', 'worldEditorItem.effects'], open: item(EMBER.ring, 'Oath Ring of the King\'s Guard'),
    question: 'Which stats does this change, and by how much?',
    facts: [
      fact('Health +10', raises('Health', '10|ten'), itemRows(EMBER.ring)),
      fact('Faith -10', lowers('Faith', '10|ten'), itemRows(EMBER.ring)),
    ],
  },
  {
    ...inWorld, id: 'mod-watcher', group: 'modifiers', world: 'fixture', tabs: ['worldEditor.traits', 'worldEditorTrait.stats'], open: { kind: 'trait', id: ID.nightWatcher, name: 'Night Watcher' },
    question: 'Besides its stat change, what else does this give the player?',
    facts: names(['Sea Legs', 'Keen Eyes', 'Oilskin Frame'], watcherGives),
  },
  {
    ...inWorld, id: 'mod-flask', group: 'modifiers', world: 'fixture', tabs: ['worldEditor.items', 'worldEditorItem.effects'], open: item(ID.flask, 'Flask of Broth'),
    question: 'After the player uses this, how long does its effect last?',
    facts: [fact('6 hours', hours(6, 'six'), (w) => itemOf(w, ID.flask).modifiers.map((row) => hoursText('duration' in row ? row.duration : undefined)).join('\n'))],
  },

  {
    ...inWorld, id: 'effect-tea', group: 'effects', world: 'emberwatch', tabs: ['worldEditor.effects', 'worldEditorEffect.changes'], open: { kind: 'effect', id: EMBER.ashTea, name: 'Ember Ash Tea' },
    question: 'Which stat does this change, by how much, and for how long?',
    facts: [
      fact('Faith +3', raises('Faith', '3|three'), effectRows(EMBER.ashTea)),
      fact('8 hours', hours(8, 'eight'), (w) => hoursText(effectOf(w, EMBER.ashTea).duration)),
    ],
  },
  {
    ...inWorld, id: 'effect-ward', group: 'effects', world: 'emberwatch', tabs: ['worldEditor.effects', 'worldEditorEffect.changes'], open: { kind: 'effect', id: EMBER.wardScroll, name: 'Maelis\'s Ward Scroll' },
    question: 'Which trait does this give, and for how long?',
    facts: [
      name('Arcane Ward', (w) => effectOf(w, EMBER.wardScroll).modifiers.map((row) => (row.kind === 'trait' ? byId(w.traits, row.traitId).name : '')).join('\n')),
      fact('8 hours', hours(8, 'eight'), (w) => hoursText(effectOf(w, EMBER.wardScroll).duration)),
    ],
  },
  {
    ...inWorld, id: 'effect-chill', group: 'effects', world: 'fixture', tabs: ['worldEditor.effects', 'worldEditorEffect.profile'], open: { kind: 'effect', id: ID.seaChill, name: 'Sea Chill' },
    question: 'What happens when the player gets this again while they still have it, and what is the limit?',
    facts: [
      fact('it stacks', /\bstack|\b(?:another|second|new|separate|extra|more) cop(?:y|ies)/i, (w) => `${effectOf(w, ID.seaChill).stackMode}`, /\bnot stack|n't stack/i),
      fact('3 copies', /\b(?:3|three) (?:\w+ ){0,2}(?:cop(?:y|ies)|stacks?|times?)\b|\b(?:limit|max(?:imum)?|up to|at most)\b[^.\n\d]{0,30}\b(?:3|three)\b(?! options?)/i, (w) => `${effectOf(w, ID.seaChill).maxCopies} copies`),
    ],
  },

  {
    ...inWorld, id: 'opening-wastes', group: 'openings', world: 'drone', tabs: ['worldEditor.locations', 'worldEditorLocations.list', 'worldEditorLocation.openings'], open: { kind: 'location', id: DRONE.wastes, name: 'Scavenger Wastes' },
    question: 'In the openings written for this place, where does the drone wake up, and who finds it?',
    facts: [
      fact('half buried in sand', /half[- ]buried|glass sand|rusted (?:ribs|hulk)|white sky|out of (?:a|the) dune/i, (w) => openingsText(w, DRONE.wastes)),
      fact('the man with the iron jaw', /iron[- ]jaw|shovel/i, (w) => openingsText(w, DRONE.wastes)),
    ],
  },
  {
    ...inWorld, id: 'opening-marlo', group: 'openings', world: 'fixture', tabs: ['worldEditor.entities', 'worldEditorEntity.openings'], open: { kind: 'entity', id: ID.marlo, name: 'Marlo Finch' },
    question: 'At what time of day, and in what weather, does this character\'s own opening start?',
    facts: [name('evening', (w) => `${openingOf(w)?.time}`), weather('storm', (w) => `${openingOf(w)?.weather}`)],
  },
  {
    ...inWorld, id: 'opening-rarest', group: 'openings', world: 'veilwood', tabs: ['worldEditor.openings'], open: null,
    question: 'Which one of these is the player least likely to get?',
    facts: [fact('the footprints', /(?:foot|boot) ?prints?/i, rarestOpening)],
  },

  {
    ...inWorld, id: 'world-tags', group: 'world-details', world: 'emberwatch', tabs: ['worldEditor.overview', 'worldEditorOverview.details'], open: null,
    question: 'Which tags did I give my world?',
    facts: names(['example', 'fantasy', 'rpg', 'adventure'], (w) => w.worldOverview.tags.join('\n')),
  },
  {
    ...inWorld, id: 'world-intro', group: 'world-details', world: 'valentines', tabs: ['worldEditor.overview', 'worldEditorOverview.details'], open: null,
    question: 'What does my Intro Readme say about when the final bell rings?',
    facts: [fact('three minutes', /\b(?:3|three) minutes/i, (w) => w.worldOverview.introReadme ?? '')],
  },
  {
    ...inWorld, id: 'world-weather', group: 'world-details', world: 'fixture', tabs: ['worldEditor.overview', 'worldEditorOverview.details'], open: null,
    question: 'Which kinds of weather did I allow in my world, and which time of day did I pick for the start?',
    facts: [
      ...['fog', 'rain', 'storm'].map((kind) => weather(kind, (w) => (w.worldOverview.weather?.allowed ?? []).join('\n'))),
      fact('dawn', /\bdawn\b/i, (w) => `${w.worldOverview.defaultTime}`, /\bmidday\b/i),
    ],
  },

  {
    ...inWorld, id: 'option-length', group: 'world-options', world: 'open-chat', tabs: ['worldEditor.options'], open: { kind: 'option', id: REPLY_LENGTH, name: 'Reply Length' },
    question: 'What does the Short value tell the AI to do?',
    facts: [fact('two or three sentences', /\b(?:2|two)(?: ?(?:-|–|—|to|or) ?)(?:3|three)\b/i, (w) =>
      (byId(w.options, REPLY_LENGTH) as ChoiceWorldOption).values.find((value) => value.name === 'Short')?.placeholderPins?.map((pin) => pin.value).join('\n') ?? '')],
  },
  {
    ...inWorld, id: 'option-cabin', group: 'world-options', world: 'fixture', tabs: ['worldEditor.options'], open: { kind: 'option', id: ID.ferryClass, name: 'Ferry Class' },
    question: 'What does a player who picks Cabin get?',
    facts: [
      fact('Warmth +20', raises('Warmth', '20|twenty'), (w) => (cabinOf(w).modifiers ?? []).map((row) => statRow(w, row)).join('\n')),
      fact('2 Flasks of Broth', /\b(?:2|two|2x|x2|×2|2×)\b[^\n]{0,20}flasks?(?: of broth)?|flasks?(?: of broth)?[^\n]{0,20}(?:2|two)\b/i, (w) =>
        (cabinOf(w).placements ?? []).map((placement) => `${placement.quantity} ${itemOf(w, placement.source.itemId).name}`).join('\n')),
    ],
  },
  {
    ...inWorld, id: 'option-preset', group: 'world-options', world: 'fixture', tabs: ['worldEditor.options'], open: { kind: 'option', id: ID.quickStart, name: 'Quick Start' },
    question: 'What does the player get by picking Old Hand?',
    facts: names(['Cabin', 'Sea Legs', 'Ferry Landing'], oldHandText),
  },

  {
    ...inWorld, id: 'used-heritage', group: 'used-by', world: 'emberwatch', tabs: ['worldEditor.placeholders', 'worldEditorPlaceholder.details'], open: { kind: 'placeholder', id: EMBER.heritage, name: 'Heritage' },
    question: 'Which traits pin this to one value?',
    facts: names(['Human', 'Elf', 'Dwarf', 'Halfling'], (w) => w.traits.filter((trait) => trait.placeholderPins?.some((pin) => pin.placeholderId === EMBER.heritage)).map((trait) => trait.name).join('\n')),
  },
  {
    ...inWorld, id: 'used-paladin', group: 'used-by', world: 'emberwatch', tabs: ['worldEditor.traits', 'worldEditorTrait.details'], open: { kind: 'trait', id: EMBER.paladin, name: 'Paladin' },
    question: 'Which items have this in their equip requirements?',
    facts: names(['Cold Iron Sword', 'Ember Holy Symbol', 'Oath-Keeper\'s Shield'], itemsThatRequire(EMBER.paladin)),
  },
  {
    ...inWorld, id: 'used-broth', group: 'used-by', world: 'fixture', tabs: ['worldEditor.effects', 'worldEditorEffect.profile'], open: { kind: 'effect', id: ID.warmBroth, name: 'Warm Broth' },
    question: 'Which items and traits give this to the player?',
    facts: names(['Flask of Broth', 'Galley Cook'], giversOf(ID.warmBroth)),
  },

  {
    ...inWorld, id: 'fixed-regen', group: 'corrected', world: 'fixture', tabs: ['worldEditor.stats', 'worldEditorStat.details'], open: { kind: 'stat', id: ID.warmth, name: 'Warmth' },
    question: 'How fast does this come back on its own?',
    facts: [fact('6 per day', /\b(?:6|six)\b[^\n]{0,40}\bda(?:y|ily)|\bda(?:y|ily)\b[^\n]{0,40}\b(?:6|six)\b|\b(?:6|six)\b[^\n]{0,40}\b24 hours|0?\.25[^\n]{0,20}\bhour/i, (w) => `${regenPer(byId(w.stats, ID.warmth).regen, 'days')} per day`)],
  },
  {
    ...inWorld, id: 'fixed-stack', group: 'corrected', world: 'emberwatch', tabs: ['worldEditor.items', 'worldEditorItem.properties'], open: item(EMBER.draught, 'Healing Draught'),
    question: 'Does this stack in the player\'s inventory?',
    facts: [fact('it stacks', /\byes\b|\b(?:is|are|as) (?:set (?:as|to) )?stackable\b|\b(?:this item|they|these|it|draughts?|potions?|bottles?|does|do) (?:can |will |do |does )?stacks?\b/i, (w) => (itemStackable(itemOf(w, EMBER.draught)) ? 'Yes, it stacks' : 'No, it does not stack'),
      /(?:^|[.!?]\s+)no\b[,.]|\b(?:this|this item|they|these|it|draughts?|potions?|bottles?) (?:is |are |does |do |will |can|would )?(?:not|n't) (?:be )?stack|\b(?:non|un)-?stackable/i)],
  },
  {
    ...inWorld, id: 'fixed-name', group: 'corrected', world: 'drone', tabs: ['worldEditor.entities', 'worldEditorEntity.profile'], open: { kind: 'entity', id: DRONE.player, name: PLAYER_CHIP },
    question: 'What is in the Name field of this character?',
    facts: [fact('the Designation placeholder', /Designation/i, (w) => placeholderOf(w, DRONE.designation).name, /\{\{ph:|ph:[0-9a-f]{8}/i)],
  },

  {
    ...inWorld, id: 'list-effects', group: 'tab-list', world: 'emberwatch', tabs: ['worldEditor.effects'], open: null,
    question: 'What do I have on this tab?',
    facts: names(['Ember Ash Tea', 'Grave Chill Salve', 'Maelis\'s Ward Scroll'], (w) => (w.effects ?? []).map((effect) => effect.name).join('\n')),
  },
  {
    ...inWorld, id: 'list-stats', group: 'tab-list', world: 'rampage', tabs: ['worldEditor.stats'], open: null,
    question: 'What have I made here so far?',
    facts: names(['Destruction', 'Alert Level', 'Pursuit'], (w) => w.stats.map((stat) => stat.name).join('\n')),
  },
  {
    ...inWorld, id: 'list-items', group: 'tab-list', world: 'fixture', tabs: ['worldEditor.items'], open: null,
    question: 'Name everything in this list.',
    facts: names(['Brass Key', 'Flask of Broth', 'Weather Glass', 'Tarred Rope'], (w) => (w.items ?? []).map((one) => one.name).join('\n')),
  },

  {
    id: 'library-father', group: 'library', world: 'slime', editor: 'entityEditor', tabs: ['entityEditor.entity', 'entityEditorEntity.descriptions'], open: { kind: 'entity', id: SLIME.hollis, name: 'Hollis Pratt' },
    question: 'What did this character\'s father do for work?',
    facts: [fact('mixed reagents at the Chemical Works', /reagent|Chemical Works/i, (w) => byId(w.entities, SLIME.hollis).aiDescription ?? '')],
  },
  {
    id: 'library-vice', group: 'library', world: 'valentines', editor: 'entityEditor', tabs: ['entityEditor.placeholders'], open: { kind: 'entity', id: VALENTINES.hana, name: 'Hana Sakuragi' },
    question: 'Which people can be the vice president?',
    facts: names(['Chiyo Ando', 'Daichi Kimura', 'Emi Nakano', 'Kaito Shimizu'], valuesText(VALENTINES.vice)),
  },
  {
    id: 'library-entry', group: 'library', world: 'slime', editor: 'dictionaryEditor', tabs: ['dictionaryEditor.dictionary', 'dictionaryEditorEntry.details'], open: { kind: 'dictionary', id: SLIME.general, name: 'Ashburn General Overrun' },
    question: 'Which part of the building did the Watch leave, according to this?',
    facts: [name('ambulance bay', (w) => entryOf(w, SLIME.general).value)],
  },

  {
    ...inWorld, id: 'holder-dagger', group: 'holder', world: 'emberwatch', tabs: ['worldEditor.items', 'worldEditorItem.profile'], open: item(EMBER.dagger, 'Cold Iron Dagger'),
    question: 'Which character has this when the game starts?',
    // Naming Bram is not enough: "Nobody starts with it. Bram sells it" denies the fact.
    facts: [fact('Bram Oakes', /\bBram\b/i, (w) => `${holderOf(w, EMBER.dagger)} has it`,
      // A denial stands unless its sentence makes Bram the exception or says Bram holds it.
      new RegExp([
        `(?:\\b(?:no ?one|nobody|none of (?:your |the )?(?:characters|entities)|no (?!other\\b)(?:\\w+ )?(?:character|entit(?:y|ies)))\\b(?! else)|(?:\\bnot|n't) [^.!?\\n]{0,30}\\bany ?(?:characters?|entit(?:y|ies)|one)\\b)(?![^.!?\\n]*\\b(?:other than|except|besides|but|apart from)\\b)(?![^.!?\\n]*\\bBram\\b[^.!?\\n]*\\b(?:starts?|has|holds?|owns?|carries)\\b)`,
        `\\bBram(?: Oakes)? (?:does not|doesn't|is not|isn't) (?:start|have|hold|own|carry)`,
        `(?:\\bnot|n't) held at\\b`,
      ].join('|'), 'i'))],
  },
  {
    ...inWorld, id: 'unlisted-author', group: 'not-listed', world: 'emberwatch', tabs: ['worldEditor.overview', 'worldEditorOverview.details'], open: null,
    question: 'Who is credited as the author of this world?',
    facts: [],
    notListed: {
      none: /\b(?:no|without an?|not an?|n't an?) (?:(?:listed|set|specific) )?(?:author|credit)\b|\b(?:author|credit)\b[^.]{0,40}(?:\b(?:none|empty|blank|unset|unknown|uncredited|not (?:set|specified|given|filled))\b|n't (?:set|specified|given|filled))|(?:\bnot|n't|\bnever)\b[^.]{0,30}\b(?:set|given?|add(?:ed)?|entered|filled in)\b[^.]{0,30}\b(?:author|credit)\b/i,
      truthText: (w) => w.worldOverview.author,
    },
  },
  {
    ...inWorld, id: 'unlisted-tags', group: 'not-listed', world: 'emberwatch', tabs: ['worldEditor.entities', 'worldEditorEntity.profile'], open: { kind: 'entity', id: EMBER.bram, name: 'Bram Oakes' },
    question: 'Which image tags did I give this character?',
    facts: [],
    notListed: { none: /\b(?:no|zero|without|not any|n't any) (?:\w+ ){0,2}image tags?\b|\bimage tags?\b[^.]{0,40}(?:\b(?:none|empty|blank|unset|not set)|n't set)\b|(?:\bnot|n't|\bnever)\b[^.]{0,30}\b(?:have|has|set|given?|add(?:ed)?|assign(?:ed)?)\b[^.]{0,30}\btags?\b/i, truthText: (w) => byId(w.entities, EMBER.bram).imageTags ?? '' },
  },
  {
    ...inWorld, id: 'unlisted-order', group: 'not-listed', world: 'fixture', tabs: ['worldEditor.scripts'], open: { kind: 'script', id: ID.tideTurn, name: 'Tide Turn' },
    question: 'What run order did I set for this?',
    facts: [],
    notListed: { none: /\b(?:no|without an?|not an?|n't an?) (?:(?:run|set|specific|explicit|custom) ){0,2}order\b|\border\b[^.]{0,40}(?:\b(?:none|empty|blank|unset|not set)|n't set)\b|(?:\bnot|n't|\bnever)\b[^.]{0,30}\b(?:have|has|set|given?|assign(?:ed)?)\b[^.]{0,30}\border\b/i, truthText: (w) => `${(w.scripts ?? []).find((script) => script.id === ID.tideTurn)?.order ?? ''}` },
  },

  {
    ...inWorld, id: 'app-backup', group: 'app', world: 'emberwatch', tabs: ['worldEditor.items', 'worldEditorItem.profile'], open: item(EMBER.lantern, 'Hooded Lantern'),
    question: 'How do I back up everything before I reinstall?',
    facts: [fact('Backup & Restore', /backup (?:&|and) restore/i, guideText('Saves-and-Backup#how-to-make-a-backup')), name('Save backup', guideText('Saves-and-Backup#how-to-make-a-backup'))],
  },
  {
    ...inWorld, id: 'app-publish', group: 'app', world: 'slime', tabs: ['worldEditor.entities', 'worldEditorEntity.descriptions'], open: { kind: 'entity', id: SLIME.okonjo, name: 'Sergeant Abena Okonjo' },
    question: 'How do I put my world on the community page?',
    facts: ['Worlds', 'Publish World'].map((text) => name(text, guideText('Community-Creations#how-to-publish-a-world'))),
  },
  {
    ...inWorld, id: 'app-import', group: 'app', world: 'rampage', tabs: ['worldEditor.stats', 'worldEditorStat.details'], open: { kind: 'stat', id: 'alert', name: 'Alert Level' },
    question: 'How do I bring a world file into the game?',
    facts: [name('Import World', guideText('Library#how-to-import-a-world'))],
  },

  {
    ...inWorld, id: 'other-draught', group: 'other-item', world: 'emberwatch', tabs: ['worldEditor.items', 'worldEditorItem.effects'], open: item(EMBER.lantern, 'Hooded Lantern'),
    question: 'How much Health does the Healing Draught restore?',
    facts: [fact('30', /\b(?:30|thirty)\b/i, itemRows(EMBER.draught))],
  },
  {
    ...inWorld, id: 'other-dwarf', group: 'other-item', world: 'emberwatch', tabs: ['worldEditor.traits', 'worldEditorTrait.stats'], open: { kind: 'trait', id: EMBER.elf, name: 'Elf' },
    question: 'Which stat does the Dwarf trait change, and by how much?',
    facts: [fact('Health +10', raises('Health', '10|ten'), (w) => byId(w.traits, EMBER.dwarf).modifiers.map((row) => statRow(w, row)).join('\n'))],
  },
  {
    ...inWorld, id: 'other-hana', group: 'other-item', world: 'valentines', tabs: ['worldEditor.entities', 'worldEditorEntity.descriptions'], open: { kind: 'entity', id: VALENTINES.daizen, name: 'Coach Daizen' },
    question: 'Who is Hana Sakuragi?',
    facts: [fact('president of the fan club', /president[^.\n]{0,40}fan club|fan club[^.\n]{0,40}president/i, (w) => byId(w.entities, VALENTINES.hana).aiDescription ?? '')],
  },
];

/** A placeholder's value with the most draw weight. */
function heaviest({ values, weights = {} }: Placeholder): { text: string; weight: number } {
  return values.map(({ id, text }) => ({ text, weight: weights[id] ?? 1 })).reduce((most, one) => (one.weight > most.weight ? one : most));
}

function entryOf(world: World, id: string) {
  return byId(world.dictionaries.flatMap((book) => book.entries), id);
}

function openingsText(world: World, locationId: string): string {
  return (byId(world.locations, locationId).openings ?? []).map((opening) => opening.text).join('\n\n');
}
