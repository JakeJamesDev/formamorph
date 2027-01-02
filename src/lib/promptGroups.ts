import type { AIRequestType, HelperRequestType, RetiredRequestType } from '@/types';
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';

/**
 * How the prompt list is grouped in Settings → Prompts' rail. Grouped by the job each prompt does, the list
 * reads as a map of the pipeline. Order within a group is the order the pipeline runs them.
 *
 * The ids are the same `promptTab` keys the panel already switches on, so grouping is presentation only —
 * `promptTabAvailability` still decides which exist, and a prompt whose feature is off never appears.
 */
export interface PromptGroup {
  label: string;
  /** `promptTab` ids, in pipeline order. */
  tabs: string[];
}

/* eslint-disable no-restricted-syntax -- promptTab ids */
export const PROMPT_GROUPS: PromptGroup[] = [
  { get label() { return i18n.t(($) => $.game.promptGroups.groups.story); }, tabs: ['narration', 'thinking', 'director', 'character', 'discover', 'storyboard', 'choices'] },
  { get label() { return i18n.t(($) => $.game.promptGroups.groups.movement); }, tabs: ['location', 'movecheck', 'narratedmove', 'entitylocation'] },
  { get label() { return i18n.t(($) => $.game.promptGroups.groups.trackers); }, tabs: ['statpick', 'statupdates', 'itempick', 'inventory', 'itemdescription', 'skilluses', 'timepassed', 'timeopening', 'weather'] },
  { get label() { return i18n.t(($) => $.game.promptGroups.groups.memory); }, tabs: ['summary', 'diary'] },
  { get label() { return i18n.t(($) => $.game.promptGroups.groups.images); }, tabs: ['scenetags'] },
];
/* eslint-enable no-restricted-syntax */

/** Every prompt the Settings rail can select — the `promptTab` ids. A jump target names one of these, so
 *  a map keyed by it is total and a lookup needs no fallback. */
export type PromptTab =
  | 'narration' | 'thinking' | 'director' | 'character' | 'discover' | 'storyboard' | 'choices'
  | 'location' | 'movecheck' | 'narratedmove' | 'entitylocation'
  | 'statpick' | 'statupdates' | 'itempick' | 'inventory' | 'itemdescription' | 'skilluses' | 'timepassed' | 'timeopening' | 'weather'
  | 'summary' | 'diary'
  | 'scenetags';

/** Which request each tab tunes: its samplers, endpoint pin and reasoning rows read and write this type. */
/* eslint-disable no-restricted-syntax -- request type ids */
export const PROMPT_TAB_REQUESTS: Record<PromptTab, AIRequestType> = {
  narration: 'narration',
  thinking: 'thinking',
  director: 'director',
  character: 'character',
  discover: 'discoverEntity',
  storyboard: 'storyboard',
  choices: 'choices',
  statpick: 'statPick',
  statupdates: 'statUpdates',
  itempick: 'itemPick',
  inventory: 'inventory',
  itemdescription: 'itemDescription',
  skilluses: 'skillUses',
  location: 'locationChange',
  movecheck: 'moveCheck',
  narratedmove: 'narratedMove',
  entitylocation: 'entityLocation',
  timepassed: 'timePassed',
  timeopening: 'openingTime',
  weather: 'weather',
  summary: 'summary',
  diary: 'diary',
  scenetags: 'sceneTags',
};
/* eslint-enable no-restricted-syntax */

export function isPromptTab(tab: string): tab is PromptTab {
  return Object.hasOwn(PROMPT_TAB_REQUESTS, tab);
}

/** What each prompt is called on screen: the rail's own row, and a jump that says where it goes. */
export const PROMPT_LABELS: Readonly<Record<PromptTab, string>> = {
  get narration() { return i18n.t(($) => $.game.promptGroups.labels.narration); },
  get thinking() { return i18n.t(($) => $.game.promptGroups.labels.thinking); },
  get choices() { return i18n.t(($) => $.game.promptGroups.labels.choices); },
  get statpick() { return i18n.t(($) => $.game.promptGroups.labels.statpick); },
  get statupdates() { return i18n.t(($) => $.game.promptGroups.labels.statupdates); },
  get itempick() { return i18n.t(($) => $.game.promptGroups.labels.itempick); },
  get inventory() { return i18n.t(($) => $.game.promptGroups.labels.inventory); },
  get itemdescription() { return i18n.t(($) => $.game.promptGroups.labels.itemdescription); },
  get skilluses() { return i18n.t(($) => $.game.promptGroups.labels.skilluses); },
  get location() { return i18n.t(($) => $.game.promptGroups.labels.location); },
  get movecheck() { return i18n.t(($) => $.game.promptGroups.labels.movecheck); },
  get narratedmove() { return i18n.t(($) => $.game.promptGroups.labels.narratedmove); },
  get entitylocation() { return i18n.t(($) => $.game.promptGroups.labels.entitylocation); },
  get summary() { return i18n.t(($) => $.game.promptGroups.labels.summary); },
  get timepassed() { return i18n.t(($) => $.game.promptGroups.labels.timepassed); },
  get timeopening() { return i18n.t(($) => $.game.promptGroups.labels.timeopening); },
  get weather() { return i18n.t(($) => $.game.promptGroups.labels.weather); },
  get scenetags() { return i18n.t(($) => $.game.promptGroups.labels.scenetags); },
  get diary() { return i18n.t(($) => $.game.promptGroups.labels.diary); },
  get director() { return i18n.t(($) => $.game.promptGroups.labels.director); },
  get character() { return i18n.t(($) => $.game.promptGroups.labels.character); },
  get discover() { return i18n.t(($) => $.game.promptGroups.labels.discover); },
  get storyboard() { return i18n.t(($) => $.game.promptGroups.labels.storyboard); },
};

/** The same names where Formaquestion's prompt words read them (Q7); a test pins them equal to the English labels. */
export const FIXED_PROMPT_LABELS: Readonly<Record<PromptTab, string>> = {
  narration: fixedEnglish('Narration'),
  thinking: fixedEnglish('Planning'),
  choices: fixedEnglish('Choices'),
  statpick: fixedEnglish('Stat Pick'),
  statupdates: fixedEnglish('Stat Updates'),
  itempick: fixedEnglish('Item Pick'),
  inventory: fixedEnglish('Inventory Updates'),
  itemdescription: fixedEnglish('Item Descriptions'),
  skilluses: fixedEnglish('Skill Updates'),
  location: fixedEnglish('Player Move: Action'),
  movecheck: fixedEnglish('Player Move: Check'),
  narratedmove: fixedEnglish('Player Move: Narration'),
  entitylocation: fixedEnglish('Entity Move'),
  summary: fixedEnglish('Summaries'),
  timepassed: fixedEnglish('Clock'),
  timeopening: fixedEnglish('Opening'),
  weather: fixedEnglish('Weather'),
  scenetags: fixedEnglish('Scene Tags'),
  diary: fixedEnglish('Diary'),
  director: fixedEnglish('Director'),
  character: fixedEnglish('Character'),
  discover: fixedEnglish('Discover Entity'),
  storyboard: fixedEnglish('Storyboard'),
};

/** The World Editor prompts' names in English: the field each one fills. */
export const FIXED_HELPER_LABELS: Readonly<Record<HelperRequestType, string>> = {
  descriptionSummary: fixedEnglish('AI-Facing Summary'),
  playerDescription: fixedEnglish('Player-Facing Description'),
  aiDescription: fixedEnglish('AI-Facing Description'),
};

/** Each request under the name of the prompt that sends it, where staff read an Error Details field line. */
export const FIXED_REQUEST_LABELS = {
  ...Object.fromEntries(
    (Object.entries(PROMPT_TAB_REQUESTS) as [PromptTab, AIRequestType][]).map(([tab, kind]) => [kind, FIXED_PROMPT_LABELS[tab]]),
  ),
  ...FIXED_HELPER_LABELS,
} as Readonly<Record<AIRequestType, string>>;

/** Each request under the name of the prompt that sends it, on screen. A retired request keeps the name it was
 *  sent under, for past usage. */
export const REQUEST_LABELS = Object.defineProperties(
  {},
  {
    ...Object.fromEntries((Object.entries(PROMPT_TAB_REQUESTS) as [PromptTab, AIRequestType][])
      .map(([tab, kind]) => [kind, { get: () => PROMPT_LABELS[tab], enumerable: true }])),
    descriptionSummary: { get: () => i18n.t(($) => $.game.promptGroups.labels.descriptionSummary), enumerable: true },
    playerDescription: { get: () => i18n.t(($) => $.game.promptGroups.labels.playerDescription), enumerable: true },
    aiDescription: { get: () => i18n.t(($) => $.game.promptGroups.labels.aiDescription), enumerable: true },
    milestoneSelect: { get: () => i18n.t(($) => $.game.promptGroups.labels.milestone), enumerable: true },
    descriptionBridge: { get: () => i18n.t(($) => $.game.promptGroups.labels.descriptionBridge), enumerable: true },
  } satisfies Record<HelperRequestType | RetiredRequestType, PropertyDescriptor> & PropertyDescriptorMap,
) as Readonly<Record<AIRequestType, string>>;

/**
 * One line per prompt, saying what job it does in the turn — shown above the editor, where it is read
 * before the prompt rather than after it. Written to the Writing Guide's help-line test: verb-first,
 * "you" for the player, no period on one sentence.
 *
 * Deliberately no "only used when X is on" clauses: a prompt whose feature is off never reaches the list
 * (see `visibleGroups`), so the caveat only ever appeared on prompts it wasn't true of.
 */
export const PROMPT_DESCRIPTIONS: Readonly<Record<string, string>> = {
  get narration() { return i18n.t(($) => $.game.promptGroups.descriptions.narration); },
  get thinking() { return i18n.t(($) => $.game.promptGroups.descriptions.thinking); },
  get choices() { return i18n.t(($) => $.game.promptGroups.descriptions.choices); },
  get statpick() { return i18n.t(($) => $.game.promptGroups.descriptions.statpick); },
  get statupdates() { return i18n.t(($) => $.game.promptGroups.descriptions.statupdates); },
  get itempick() { return i18n.t(($) => $.game.promptGroups.descriptions.itempick); },
  get inventory() { return i18n.t(($) => $.game.promptGroups.descriptions.inventory); },
  get itemdescription() { return i18n.t(($) => $.game.promptGroups.descriptions.itemdescription); },
  get skilluses() { return i18n.t(($) => $.game.promptGroups.descriptions.skilluses); },
  get location() { return i18n.t(($) => $.game.promptGroups.descriptions.location); },
  get movecheck() { return i18n.t(($) => $.game.promptGroups.descriptions.movecheck); },
  get narratedmove() { return i18n.t(($) => $.game.promptGroups.descriptions.narratedmove); },
  get entitylocation() { return i18n.t(($) => $.game.promptGroups.descriptions.entitylocation); },
  get summary() { return i18n.t(($) => $.game.promptGroups.descriptions.summary); },
  get diary() { return i18n.t(($) => $.game.promptGroups.descriptions.diary); },
  get timepassed() { return i18n.t(($) => $.game.promptGroups.descriptions.timepassed); },
  get timeopening() { return i18n.t(($) => $.game.promptGroups.descriptions.timeopening); },
  get weather() { return i18n.t(($) => $.game.promptGroups.descriptions.weather); },
  get scenetags() { return i18n.t(($) => $.game.promptGroups.descriptions.scenetags); },
  get director() { return i18n.t(($) => $.game.promptGroups.descriptions.director); },
  get character() { return i18n.t(($) => $.game.promptGroups.descriptions.character); },
  get discover() { return i18n.t(($) => $.game.promptGroups.descriptions.discover); },
  get storyboard() { return i18n.t(($) => $.game.promptGroups.descriptions.storyboard); },
};

/** Which editor of the selected prompt is on show. Null is the Anatomy hub: the prompt selected with no
 *  editor open, which is where selecting a prompt lands. */
export type PromptSurface = 'system' | 'user' | 'messages' | 'options';

/** Each editor's name on screen. */
export const SURFACE_LABELS: Readonly<Record<PromptSurface, string>> = {
  get system() { return i18n.t(($) => $.game.promptGroups.surfaces.system); },
  get user() { return i18n.t(($) => $.game.promptGroups.surfaces.user); },
  get messages() { return i18n.t(($) => $.game.promptGroups.surfaces.messages); },
  get options() { return i18n.t(($) => $.game.promptGroups.surfaces.options); },
};

/** The same names where Formaquestion's prompt words read them (Q7). */
export const FIXED_SURFACE_LABELS: Readonly<Record<PromptSurface, string>> = {
  system: fixedEnglish('System Prompt'),
  user: fixedEnglish('User Message'),
  messages: fixedEnglish('Messages'),
  options: fixedEnglish('Options'),
};

/** What the hub is called wherever it needs a name of its own: the rail's own row for it. */
export const hubLabel = (): string => i18n.t(($) => $.game.promptGroups.hub);
/** The hub's name where Formaquestion's prompt words read it (Q7). */
export const FIXED_HUB_LABEL = fixedEnglish('Anatomy');
/** The dev-router's `surface=…` value for the hub. */
// eslint-disable-next-line no-restricted-syntax -- a dev-router value
export const HUB_ROUTE = 'anatomy';

/** Every `surface=…` value the dev-router accepts: the editors, plus the hub. */
export const PROMPT_SURFACE_ROUTES: string[] = [...Object.keys(SURFACE_LABELS), HUB_ROUTE];

/** The preset-level rail entry above the prompt groups, shown for user presets only. Its route is a
 *  `subtab=…` value, since it stands in place of a prompt. */
export const overviewLabel = (): string => i18n.t(($) => $.game.promptGroups.overview);
/** The entry's name where Formaquestion's prompt words read it (Q7). */
export const FIXED_OVERVIEW_LABEL = fixedEnglish('Overview');
// eslint-disable-next-line no-restricted-syntax -- a dev-router value
export const OVERVIEW_ROUTE = 'overview';

/** Every preset-level `subtab=…` value the dev-router accepts. */
export const PRESET_ROUTES: string[] = [OVERVIEW_ROUTE];

/**
 * The groups with their unavailable prompts removed, and empty groups dropped — so a player with images
 * off doesn't see an "Images" heading over nothing.
 */
export function visibleGroups(available: Record<string, boolean>): PromptGroup[] {
  return PROMPT_GROUPS
    .map((g) => ({ ...g, tabs: g.tabs.filter((t) => available[t]) }))
    .filter((g) => g.tabs.length > 0);
}

/** Every grouped id, for the guard that keeps this list in step with the panel's own tabs. */
export function allGroupedTabs(): string[] {
  return PROMPT_GROUPS.flatMap((g) => g.tabs);
}
