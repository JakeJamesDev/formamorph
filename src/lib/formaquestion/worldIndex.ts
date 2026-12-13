/**
 * The World Index: every authored part of the open world as sections in the Docs Index shape, one page per
 * item, so the help search ranks them as it ranks guide sections. Placeholders read as their authored chips.
 */
import { BUILTIN_PLACEHOLDERS, builtinLabel } from '@/lib/builtinPlaceholders';
import { worthText } from '@/lib/currency';
import { FACET_LABEL } from '@/lib/inventory/effects';
import { createDocsIndex, type DocSection, type DocsIndex } from '@/lib/docs/docsIndex';
import { presenceOf, type PlacesWorld } from '@/lib/entityPlaces';
import { PANEL_TRAVEL_LABELS, travelLabelText } from '@/components/editor/connectionTravel';
import { isGeneric, isUnique, traversableOf, startsOf } from '@/lib/entityKind';
import { ITEM_WHEN_PROMPT_LABEL, WHEN_EMPTY_PROMPT_LABEL, itemStackable, stateWord, whenEmptyOf } from '@/lib/items';
import { rowAmountShown, rowPerText } from '@/lib/regenUnits';
import { durationText } from '@/lib/timedRowMigration';
import { isFar, isTwoWay } from '@/lib/locationGraph';
import { presenceLines, timeText } from '@/lib/locationPresenceReasons';
import { withEffectiveCopies } from '@/lib/blueprints';
import { allPlaceholders } from '@/lib/placeholderHomes';
import { decodePlaceholderToken, encodePlaceholderToken, parsePlaceholderText } from '@/lib/placeholders';
import { chancePercent } from '@/lib/routineTime';
import { randomUUID } from '@/lib/uuid';
import type { BodyPick, Connection, DictionaryEntry, Entity, Item, Placeholder, ScheduleAction, Script, Stat, Tool, Trait, World, WorldOption } from '@/types';
import { PLAYER_START } from '@/lib/playerStart';
import { ownedPlaceholdersBlock, parentWeightedIds } from './ownedPlaceholders';
import { sourceKey, type WorldItemKind, type WorldSource } from './helpWorldSource';
import { traitStatRows } from '@/lib/traitRows';

/** The world slices the index reads and compares. `WorldIndexInput` comes from this list, so a read of any other slice fails typecheck. */
export const WORLD_INDEX_SLICES = [
  'worldOverview', 'stats', 'locations', 'entities', 'entityGroups', 'traits', 'dictionaries', 'scripts', 'tools', 'items', 'effects',
  'bodies', 'currencies', 'placeholders', 'connections', 'options',
] as const satisfies readonly (keyof World)[];

export type WorldIndexSlice = (typeof WORLD_INDEX_SLICES)[number];

/** What the index reads of a world: an editor's live world. */
export type WorldIndexInput = Pick<World, WorldIndexSlice>;

export interface WorldIndex {
  /** The world's sections, searched like the guide's. */
  docs: DocsIndex;
  /** The item a section of `docs` comes from. */
  sourceOf(section: Pick<DocSection, 'page'>): WorldSource | undefined;
  /** One pick-list line per item, with that item's sections. */
  pickList(): { lines: string[]; sections: DocSection[][] };
  /** Every section of the item's page, in page order; empty when the index has no such item. */
  sectionsOf(source: WorldSource): DocSection[];
}

/** The type name each kind reads as in a pick line and a source link. */
export const WORLD_KIND_NAMES: Record<WorldItemKind, string> = {
  entity: 'Entity', location: 'Location', item: 'Item', trait: 'Trait', stat: 'Stat', script: 'Script', tool: 'Tool', dictionary: 'Dictionary Entry', prompt: 'World Prompt', option: 'World Option',
};

/** The world prompts, by source id: the AI-Facing Description, then the overrides. */
/** The help prompt's copy of the editor's name for `PLAYER_START`; a test pins it to the English catalog text. */
export const PLAYER_START_LABEL = "Player's Starting Location";

const PROMPT_NAMES = { systemPrompt: 'AI-Facing Description', narration: 'Narration Prompt', choices: 'Choices Prompt', statUpdates: 'Stat Updates Prompt' } as const;

/** One item's page of a World Index. */
export interface WorldPage {
  source: WorldSource;
  /** The owner names above the item in its pick line. */
  trail: string[];
  markdown: string;
}

/** Text with each chip as the author sees it: `{Name}`, never a roll. */
function chipText(text: string, placeholders: readonly Placeholder[]): string {
  if (!text.includes('{{')) return text;
  return parsePlaceholderText(text).map((segment) => {
    if (segment.type === 'text') return segment.value;
    const token = decodePlaceholderToken(segment.token);
    const name = token ? token.label || placeholders.find((placeholder) => placeholder.id === token.id)?.name : builtinLabel(segment.token);
    return `{${name ?? '?'}}`;
  }).join('');
}

/** A code fence longer than any backtick run in the code, so the code never closes it. */
function fenced(code: string): string {
  const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}js\n${code}\n${fence}`;
}

/** Builds the markdown of one item from its lines; blank and missing lines drop out. */
export const lines = (...parts: (string | false | undefined | null)[]): string => parts.filter((part): part is string => !!part && part.trim() !== '').join('\n\n');

/** A dictionary entry's display name: its name, else its first keyword. */
export const entryName = (entry: DictionaryEntry): string => entry.name || entry.key[0] || 'Entry';

/** A labeled field, or nothing when the value is blank. */
const field = (label: string, value: string | undefined): string | undefined => (value?.trim() ? `**${label}:** ${value.trim()}` : undefined);

/** The facts line under a heading: the parts that hold a value, joined. */
const facts = (...parts: (string | false | undefined)[]): string => parts.filter(Boolean).join(' · ');

function scriptsBlock(scripts: readonly Script[] | undefined): string | undefined {
  if (!scripts?.length) return undefined;
  return scripts.map((script) => `**Script${script.name?.trim() ? ` ${script.name.trim()}` : ''} (${script.timing}):**\n${fenced(script.code)}`).join('\n\n');
}

// Each field is named, not spread: the fields are optional there, so a spread would hide a slice the list lacks.
// Each Copy reads through its Blueprint, so its line holds the values the game uses.
const placeholdersOf = ({ placeholders, entities, entityGroups, items, dictionaries }: WorldIndexInput) =>
  withEffectiveCopies(allPlaceholders({ placeholders, entities, entityGroups, items, dictionaries }));

/** The world's text reader: placeholders as their chips, as the World Index shows them. */
export function worldTextOf(world: WorldIndexInput): (value: string | undefined) => string {
  const placeholders = placeholdersOf(world);
  return (value) => chipText(value ?? '', placeholders);
}

// A `{Name}` the reader wrote, never part of a `{{token}}`.
const WRITTEN_CHIP = /(?<!\{)\{([^{}\n]+)\}(?!\})/g;

/**
 * Drafted text back as world text: each `{Name}` that names one shared placeholder or one Built-in becomes
 * its chip, as the editor's palette inserts it. Any other braces stay as written.
 */
export function chipsFromText(world: WorldIndexInput): (text: string) => string {
  const byName = new Map<string, (() => string) | null>();
  const add = (name: string, token: () => string) => {
    const key = name.trim().toLowerCase();
    byName.set(key, byName.has(key) ? null : token);
  };
  for (const placeholder of world.placeholders ?? []) {
    add(placeholder.name, () => encodePlaceholderToken({ id: placeholder.id, mode: 'world', placementId: randomUUID() }));
  }
  for (const builtin of BUILTIN_PLACEHOLDERS) add(builtin.label, () => builtin.token);
  return (text) => text.replace(WRITTEN_CHIP, (written, name: string) => byName.get(name.trim().toLowerCase())?.() ?? written);
}

/** The world's entity names, placeholders as their chips, as the World Index shows them. */
export function entityNamesOf(world: WorldIndexInput): string[] {
  const text = worldTextOf(world);
  return world.entities.map((entity) => text(entity.name));
}

export function buildWorldIndex(world: WorldIndexInput): WorldIndex {
  const placeholders = placeholdersOf(world);
  // Live editor state can hold a part with no name yet.
  const text = (value: string | undefined) => chipText(value ?? '', placeholders);
  const parentWeighted = parentWeightedIds(placeholders);
  const placeholdersBlock = (owner: Pick<Entity | Item, 'placeholders'>) => ownedPlaceholdersBlock(owner.placeholders, placeholders, parentWeighted, text);
  const statName = (id: string, own: readonly Stat[] = []) => [...own, ...world.stats].find((stat) => stat.id === id)?.name ?? id;
  const effectName = (id: string) => world.effects?.find((effect) => effect.id === id)?.name ?? id;
  const bodyName = (pick: BodyPick | undefined) => (!pick ? 'not set' : pick.kind === 'none' ? 'None' : world.bodies?.find((body) => body.id === pick.id)?.name ?? pick.id);
  /** A stat row's amount as a page lists it: "+30", "-5 per minute". */
  const signed = (row: Parameters<typeof rowAmountShown>[0]) => `${rowAmountShown(row) > 0 ? '+' : ''}${rowAmountShown(row)}${rowPerText(row)}`;
  /** One item row as the page lists it: "Health (value) +30 for 8 hours", "Trait Warded", "Effect Poison". */
  const rowText = (row: Item['modifiers'][number]): string => {
    const span = row.kind !== 'effect' && row.duration && (row.when === 'used' || row.when === 'firstObtain') ? ` for ${durationText(row.duration.hours)}` : '';
    if (row.kind === 'stat') return `${statName(row.statId)} (${row.facet}) ${signed(row)}${span}`;
    if (row.kind === 'trait') return `Trait ${traitName(row.traitId)}${span}`;
    if (row.kind === 'body') return `Body ${bodyName(row.pick)}${span}`;
    return `Effect ${effectName(row.effectId)}${row.power !== undefined ? ` at power ${row.power}` : ''}`;
  };
  const traitName = (id: string) => world.traits.find((trait) => trait.id === id)?.name ?? world.entities.flatMap((entity) => entity.traits ?? []).find((trait) => trait.id === id)?.name ?? id;
  const locationName = (id: string) => world.locations.find((location) => location.id === id)?.name ?? id;
  const pages: WorldPage[] = [];
  // Chips become names here, so no page, title or source name can hold a token. The Placeholders block converts first, to cut by shown length.
  const add = (worldKind: WorldItemKind, id: string, name: string, trail: string[], markdown: string) =>
    pages.push({ source: { kind: 'world', worldKind, id, name: text(name) }, trail: trail.map(text), markdown: text(markdown) });

  /** A stat's own regen as a Regen row, so both read in their unit alike. */
  const regenRow = (stat: Stat) => ({ facet: 'regen' as const, amount: stat.regen, regenUnit: stat.regenUnit });
  const statPage = (stat: Stat, owner?: string) => add('stat', stat.id, stat.name, owner ? [owner] : [], lines(
    `# ${stat.name}`,
    facts(owner && `Stat of ${owner}`, `Type: ${stat.type}`, `Min: ${stat.min}`, `Max: ${stat.max}`, `Base Value: ${stat.starting ?? stat.value ?? stat.min}`,
      stat.regen ? `Regen: ${rowAmountShown(regenRow(stat))}${rowPerText(regenRow(stat))}` : undefined, stat.hidden && 'Hidden'),
    field('Description', stat.description),
    // Live editor state can hold a stat with no descriptors yet.
    (stat.descriptors?.length ?? 0) > 0 && `**Stat Descriptors:**\n${stat.descriptors.map((band) => `- From ${band.threshold}: ${band.description}`).join('\n')}`,
    scriptsBlock(stat.scripts),
  ));
  // An Option carries no AI text: its page lists the player text and the value names only. Like a hidden trait, a
  // hidden Option stays in the editor's index, flagged.
  const optionPage = (option: WorldOption) => add('option', option.id, option.name, [], lines(
    `# ${option.name}`,
    option.type === 'preset'
      ? facts('World Option (preset)', option.mode === 'snapshot' ? 'Resets unset Options and traits to the defaults' : 'Keeps unset Options and traits')
      : facts(`World Option (${option.type})`, !option.shownToPlayer && 'Hidden', option.midGame && 'Player can change it in play'),
    field('Player Description', option.playerDescription),
    option.type === 'preset' && `**Values:**\n${option.values.map((value) => `- ${value.name}${value.description.trim() ? `: ${value.description}` : ''}`).join('\n')}`,
    option.type === 'choice' && `**Values:**\n${option.values.map((value) => `- ${value.name}${value.id === option.default ? ' (default)' : ''}`).join('\n')}`,
    option.type === 'boolean' && `**Default:** ${option.default ? 'On' : 'Off'}`,
    option.type === 'number' && `**Range:** ${option.min} to ${option.max}, default ${option.default}`,
  ));
  // A stat named in a trait resolves among the owner's own stats first.
  const traitPage = (trait: Trait, owner?: string, own?: readonly Stat[]) => add('trait', trait.id, trait.name, owner ? [owner] : [], lines(
    `# ${trait.name}`,
    facts(owner && `Trait of ${owner}`, trait.isDefault && 'On by default', trait.playerToggle && 'Player can switch it', trait.mode === 'alwaysOn' && 'Always on', trait.mode === 'hidden' && 'Hidden'),
    field('Player Description', trait.playerDescription),
    field('AI Description', trait.aiDescription),
    traitStatRows(trait).length > 0 && `**Modifiers:**\n${traitStatRows(trait).map((row) => `- ${FACET_LABEL[row.facet](statName(row.statId, own))}: ${signed(row)}`).join('\n')}`,
    scriptsBlock(trait.scripts),
  ));

  // The Routine tab's name for the Start place that resolves to where the player begins.
  const placeName = (id: string) => (id === PLAYER_START ? PLAYER_START_LABEL : locationName(id));
  const actionText = (action: ScheduleAction): string =>
    action.kind === 'away' ? 'is away'
      : action.kind === 'stay' ? `stays at ${placeName(action.place)}`
      : action.kind === 'wander' ? `wanders ${action.places.map((p) => placeName(p.place)).join(', ')}`
        : `patrols ${action.stops.map((s) => placeName(s.place)).join(', ')}`;
  const startsBlock = (entity: Entity): string | undefined => {
    const starts = startsOf(entity);
    if (!starts.length) return undefined;
    const unique = isUnique(entity);
    const items = starts.map((start) => {
      const chance = unique && starts.length > 1 ? `, ${chancePercent(start.weight, starts.map((s) => s.weight))}% chance` : '';
      const head = `- ${placeName(start.place)}${chance}${unique && start.beginsFollowing ? ', Follows the Player' : ''}`;
      const rows = start.schedule.map((row) =>
        `  - ${timeText(row, start.schedule)}: ${actionText(row.action)}${unique && row.strict ? ' (Locked)' : ''}`);
      return [head, ...rows].join('\n');
    });
    return `**Starts:**\n${items.join('\n')}`;
  };
  const canAlsoGo = (entity: Entity): string | undefined => {
    if (!isUnique(entity)) return undefined;
    // An absent field reads as an empty list, in the Routine tab and the engine alike.
    const traversable = traversableOf(entity);
    if (traversable === 'anywhere') return field('Can Also Go', 'Anywhere');
    return field('Can Also Go', traversable.length ? `Only ${traversable.map(placeName).join(', ')}` : 'Only Listed Locations, none added');
  };
  const placesWorld: PlacesWorld = { locations: world.locations, connections: world.connections ?? [] };
  // Each place the entity can be by its Presence, with the Presence tab's reasons; Anywhere stays on Can Also Go.
  const placesField = (entity: Entity): string | undefined => {
    const { places } = presenceOf(entity, placesWorld);
    if (!isUnique(entity) && !isGeneric(entity)) return field('Locations', places.map((p) => locationName(p.place)).join(', '));
    const items = places.flatMap(({ place }) => presenceLines(place, [entity], placesWorld)
      .map((line) => `- ${locationName(place)}: ${line.reasons.join('; ')}`));
    return items.length ? `**Can Be At:**\n${items.join('\n')}` : undefined;
  };
  const connectionLine = (connection: Connection, here: string): string => {
    const hereIsA = connection.a === here;
    const [out, back] = hereIsA ? [connection.aToB, connection.bToA] : [connection.bToA, connection.aToB];
    const other = placeName(hereIsA ? connection.b : connection.a);
    const travel = travelLabelText(PANEL_TRAVEL_LABELS[isTwoWay(connection) ? 'two-way' : out ? 'outgoing' : 'incoming']);
    const hints = [[out, other] as const, [back, locationName(here)] as const]
      .flatMap(([leg, to]) => (leg?.hint?.trim() ? [`Travel Hint to ${to}: ${leg.hint.trim()}`] : []));
    return [`- ${other}: Travel ${travel}, Distance ${isFar(connection) ? 'Far' : 'Nearby'}`, ...hints.map((hint) => `  - ${hint}`)].join('\n');
  };

  for (const entity of world.entities) {
    add('entity', entity.id, entity.name, [], lines(
      `# ${entity.name}`,
      facts(isUnique(entity) && 'Unique', isGeneric(entity) && 'Generic', entity.persona && 'Persona', entity.type && `Type: ${entity.type}`, entity.pronouns && `Pronouns: ${entity.pronouns}`, entity.aliases?.length ? `Aliases: ${entity.aliases.join(', ')}` : undefined),
      field('Player Description', entity.playerDescription),
      field('AI Description', entity.aiDescription),
      field('AI Summary', entity.aiSummary),
      placesField(entity),
      Array.isArray(entity.knownIn) ? field('Known In', entity.knownIn.map(locationName).join(', ')) : entity.knownIn === 'nowhere' && '**Known In:** nowhere',
      startsBlock(entity),
      canAlsoGo(entity),
      entity.tags?.length ? field('Tags', entity.tags.join(', ')) : undefined,
      placeholdersBlock(entity),
    ));
    for (const stat of entity.stats ?? []) statPage(stat, entity.name);
    for (const trait of entity.traits ?? []) traitPage(trait, entity.name, entity.stats);
  }
  for (const location of world.locations) {
    const parent = location.parentId ? locationName(location.parentId) : undefined;
    const linked = (world.connections ?? []).filter((connection) => connection.a === location.id || connection.b === location.id)
      .map((connection) => connectionLine(connection, location.id));
    const here = presenceLines(location.id, world.entities, placesWorld);
    add('location', location.id, location.name, [], lines(
      `# ${location.name}`,
      facts(location.isStarting && 'Starting Location', parent && `Inside: ${parent}`),
      field('Player Description', location.playerDescription ?? location.description),
      field('AI Description', location.aiDescription),
      field('AI Summary', location.aiSummary),
      linked.length > 0 && `**Connections:**\n${linked.join('\n')}`,
      here.length > 0 && `**Entities Here:**\n${here.map((line) => `- ${line.entity.name}: ${line.reasons.join('; ')}`).join('\n')}`,
    ));
  }
  // A Becomes target outside this world, such as an unmet item in the player view, goes unnamed.
  const whenEmptyText = (item: Item): string => {
    const empty = whenEmptyOf(item);
    if (empty.kind === 'changesState') return `${WHEN_EMPTY_PROMPT_LABEL.changesState} to ${empty.state.trim() || 'none'}`;
    if (empty.kind !== 'becomes') return WHEN_EMPTY_PROMPT_LABEL[empty.kind];
    const target = world.items?.find((i) => i.id === empty.itemId);
    return `${WHEN_EMPTY_PROMPT_LABEL.becomes} ${target?.name ?? 'another item'}`;
  };
  const stateLine = (item: Item): string | false => { const word = stateWord(item.state); return !!word && `State: ${word}`; };
  for (const item of world.items ?? []) {
    add('item', item.id, item.name, [], lines(
      `# ${item.name}`,
      facts(item.value !== undefined && `Value: ${worthText(item, world.currencies ?? [], world.items ?? []) ?? String(item.value)}`, itemStackable(item) ? 'Stackable' : 'Not stackable', item.uses !== undefined && `Uses: ${item.uses}`, item.uses !== undefined && `When Empty: ${whenEmptyText(item)}`, stateLine(item), item.bound && 'Bound'),
      field('Player Description', item.playerDescription),
      field('Unidentified Name', item.unidentifiedName),
      field('Unidentified Description', item.unidentifiedDescription),
      field('AI Description', item.aiDescription),
      field('AI Summary', item.aiSummary),
      item.modifiers.length > 0 && `**Effects:**\n${item.modifiers.map((row) => `- ${ITEM_WHEN_PROMPT_LABEL[row.when]}: ${rowText(row)}`).join('\n')}`,
      scriptsBlock(item.scripts),
      placeholdersBlock(item),
    ));
  }
  for (const trait of world.traits) traitPage(trait);
  for (const option of world.options ?? []) optionPage(option);
  for (const stat of world.stats) statPage(stat);
  for (const script of world.scripts ?? []) {
    const name = script.name?.trim() || `World Script (${script.timing})`;
    add('script', script.id, name, [], lines(`# ${name}`, facts('World Script', `Timing: ${script.timing}`), fenced(script.code)));
  }
  for (const tool of world.tools ?? []) toolPage(tool);
  for (const book of world.dictionaries) {
    for (const entry of book.entries) {
      add('dictionary', entry.id, entryName(entry), [book.name], lines(
        `# ${entryName(entry)}`,
        facts(`Entry in ${book.name}`, entry.enabled === false && 'Off', book.enabled === false && 'Book off', entry.constant && 'Always Inject'),
        entry.key.length > 0 && field('Trigger Keywords', entry.key.join(', ')),
        entry.secondaryKeys?.length ? field('Secondary Keywords', entry.secondaryKeys.join(', ')) : undefined,
        field('Value', entry.value),
      ));
    }
  }
  const overview = world.worldOverview;
  const overrides = overview.promptOverrides ?? {};
  const prompts: [keyof typeof PROMPT_NAMES, string | undefined, boolean | undefined][] = [
    ['systemPrompt', overview.systemPrompt, undefined],
    ['narration', overrides.systemPrompt, overrides.systemPromptEnabled],
    ['choices', overrides.choicesPrompt, overrides.choicesPromptEnabled],
    ['statUpdates', overrides.statUpdatesPrompt, overrides.statUpdatesPromptEnabled],
  ];
  for (const [id, value, enabled] of prompts) {
    if (!value?.trim()) continue;
    add('prompt', id, PROMPT_NAMES[id], [], lines(`# ${PROMPT_NAMES[id]}`, facts('World Prompt', enabled === false && 'Not applied'), value));
  }

  function toolPage(tool: Tool) {
    const { handler } = tool;
    const run = handler.kind === 'lookup'
      ? `**Looks Up:** ${handler.source} by ${handler.param}, ${handler.returns === 'full' ? 'full text' : 'summary'}`
      : handler.kind === 'template'
        ? `**Template:**\n${fenced(handler.body)}`
        : `**Script (${handler.timing ?? 'call'}):**\n${fenced(handler.code)}`;
    add('tool', tool.id, tool.name, [], lines(
      `# ${tool.name}`,
      facts('World Tool', tool.offeredTo.length > 0 && `Offered To: ${tool.offeredTo.join(', ')}`, tool.callLimit !== undefined && `Call Limit: ${tool.callLimit}`),
      field('Description', tool.description),
      tool.params.length > 0 && `**Parameters:**\n${tool.params.map((param) => `- ${param.name} (${param.type}${param.required ? ', required' : ''}): ${param.description}`).join('\n')}`,
      run,
      field('Empty Result', tool.emptyResult),
    ));
  }

  return worldIndexOfPages(pages);
}

/** The World Index of `pages`, one page per item. */
export function worldIndexOfPages(pages: readonly WorldPage[]): WorldIndex {
  // The page name keys each item, so every part of a split item maps back to it.
  const byPage = new Map<string, WorldPage>();
  for (const page of pages) {
    const base = `world-${page.source.worldKind}-${encodeURIComponent(page.source.id)}`;
    let key = base;
    for (let n = 2; byPage.has(key); n++) key = `${base}-${n}`;
    byPage.set(key, page);
  }
  const pageNames = [...byPage.keys()];
  const docs = createDocsIndex({
    pages: Object.fromEntries([...byPage].map(([key, page]) => [key, page.markdown])),
    sidebar: pageNames.map((key) => `[${key}](${key})`).join('\n'),
    hubDemotion: false,
  });
  let picks: ReturnType<WorldIndex['pickList']> | undefined;
  // A split item's later parts stay out; the docs index joins them back to their first part.
  const wholeSections = (sections: readonly { id: string }[]) => docs.get(sections.filter((section) => !section.id.includes('-part-')).map((section) => section.id));
  return {
    docs,
    sourceOf: (section) => byPage.get(section.page)?.source,
    pickList: () => (picks ??= {
      lines: pageNames.map((key) => {
        const { source, trail } = byPage.get(key)!;
        return [WORLD_KIND_NAMES[source.worldKind], ...trail, source.name].join(' › ');
      }),
      sections: docs.contents().map(({ sections }) => wholeSections(sections)),
    }),
    sectionsOf: (source) => {
      const key = pageNames.find((name) => sourceKey(byPage.get(name)!.source) === sourceKey(source));
      const page = docs.contents().find((contents) => contents.page === key);
      return page ? wholeSections(page.sections) : [];
    },
  };
}

/** The slices one index was built from, so an unchanged world reuses it. */
let last: { input: WorldIndexInput; index: WorldIndex } | undefined;

/** The index of `world`, rebuilt only when one of its slices changed identity. */
export function worldIndexOf(world: WorldIndexInput): WorldIndex {
  if (last && WORLD_INDEX_SLICES.every((slice) => last!.input[slice] === world[slice])) return last.index;
  const index = buildWorldIndex(world);
  last = { input: world, index };
  return index;
}
