import { i18n } from '@/i18n/instance';
import { openingFieldKey, setOpeningText } from '@/lib/openings';
import { entityOwnerKey, locationOwnerKey, WORLD_OWNER_KEY } from '@/lib/openingsTab';
import { decodePlaceholderToken, describePlaceholders, directChipTargets, parsePlaceholderText } from '@/lib/placeholders';
import { takesChips, LIST_PATHS, type ChipRecordKind, type ChipRecords } from '@/lib/chipFields';
import { builtinForToken, builtinRowLabel } from '@/lib/builtinPlaceholders';
import { placeholderCycleExclusions, qualifiedPlaceholderName } from '@/lib/placeholderTree';
import { foldSeparators, labelPlaceholders, worldPlacementLetters, type PlacementLetters } from '@/lib/placementLetters';
import { allPlaceholders, placeholderOwners, type PlaceholderOwners } from '@/lib/placeholderHomes';
import { personaTargetLabel, unknownTargetLabel, YOU_TARGET } from '@/lib/entityRelationships';
import { withPinnedValue } from '@/lib/placeholderPins';
import { acceptsBlueprintChips, dropBlueprintChips } from '@/lib/blueprintChips';
import {
  setWorldPromptOverride, storedWorldPrompt, worldPromptFieldKey, WORLD_PROMPT_KINDS, type WorldPromptKind,
} from '@/lib/worldPrompt';
import { hintsLinked, travelHintFieldKey, withHint, withLink } from '@/lib/connectionEditing';
import { connectionLegs } from '@/lib/locationGraph';
import { homeKey, worldScriptEntries, type ScriptEdit } from '@/lib/worldScripts';
import { draftProblems } from '@/lib/tools/toolDraft';
import { hasSyntaxError } from '@/lib/codeTreeNames';
import { CURRENCIES_ID, EQUIPMENT_ID } from '@/views/worldEditor/tabs/items/rules';
import { toolNameProblemText } from '@/lib/tools/toolValidation';
import type {
  Body, Connection, Currency, Dictionary, Effect, EffectGroup, Entity, EntityGroup, GameLocation, Item, ItemGroup, Opening, Placeholder, PlaceholderGroup, Script, Skill, SkillGroup, Slot, Stat,
  StatGroup, Tool, Trait, TraitGroup, WorldOption, WorldOverview,
} from '@/types';

/**
 * World Editor find & replace — the authored-text inventory and the matcher over it.
 *
 * A target is one editable string the editor renders somewhere: a field on an item, or one element of a
 * string-array field. Each carries the coordinates needed to navigate to it (tab + selection id) and a
 * writer that pushes an edited value back through that collection's normal updater, so a replace is
 * indistinguishable from the author typing.
 *
 * Matching runs over the literal runs of `parsePlaceholderText`, never the raw stored string. Chip tokens
 * are opaque `{{ph:…}}` text, so scanning them would let a query hit a UUID and a replace corrupt a chip;
 * splitting first makes both impossible. A chip instead answers a search by what it reads as — its
 * placement label, its placeholder's name and its values — and a hit on one is the whole chip, which no
 * replace touches.
 */

/** The record a target belongs to — an entity, a stat, one dictionary entry. Opaque outside its writer. */
export type SearchRecord = object;

/** One editable string in the editor, addressable and writable. */
export interface SearchTarget {
  /** Identity of the owning record. Several edits to one record must merge into a single write, since
   *  every updater replaces the whole object and the second would otherwise undo the first. */
  itemKey: string;
  /** The record as it currently stands, the starting point for a merged write. */
  record: SearchRecord;
  /** This field set to `next` on a copy of `record`, without committing. */
  applyTo: (record: SearchRecord, next: string) => SearchRecord;
  /** Push a record built by `applyTo` through its collection's updater. */
  commit: (record: SearchRecord) => void;
  /** World Editor tab that owns it — what to switch to when navigating here. */
  tab: string;
  /** The tab's selection id, or null for Overview, which has no item list. */
  itemId: string | null;
  /** The owning item, as the tree shows it. */
  itemLabel: string;
  /** Stable per-target key: field name, plus `[i]` for one element of an array field. */
  fieldKey: string;
  /** The field's caption in the editor. */
  fieldLabel: string;
  /** Whether the field renders placeholder chips, and so can accept a chip replacement. */
  chipCapable: boolean;
  /** Whether the field takes a blueprint chip: a world trait's or trait group's text. */
  blueprintChips?: boolean;
  /** Whether this is one entry of a chip list rather than a text box. Every string-array field in the
   *  editor is edited as chips, and an entry often repeats its item's name verbatim — so which of the two
   *  a hit belongs to cannot be read off the text. */
  inChipList: boolean;
  /** The card of a pinned Items entry that holds this field, which a navigation opens. */
  row?: EditorRow;
  /** Whether the field is script code, so a replace that breaks its syntax is counted apart. */
  script?: boolean;
  /** The notice line when the field's own checks reject `next`, or null; a replace leaves a rejected field as it is.
   *  `written` holds the text this pass already wrote, keyed `itemKey#fieldKey`. */
  refuses?: (next: string, written?: ReadonlyMap<string, string>) => string | null;
  value: string;
  write: (next: string) => void;
}

export type EditorRow = { kind: 'currency' | 'body' | 'equipSlot'; id: string };

export interface SearchOptions {
  matchCase: boolean;
  wholeWord: boolean;
}

/** One hit: a half-open `[start, end)` range of flat offsets into its target's value. */
export interface SearchMatch {
  target: SearchTarget;
  start: number;
  end: number;
  /** The chip this hit is, where the query matched what a chip reads as rather than a run of text. The
   *  range then spans the whole token, and a replace leaves it alone. */
  chip?: string;
}

/** What lets a search read chips: the placeholders behind them and the document's placement letters. */
export interface ChipSearch {
  placeholders: Placeholder[];
  letters: PlacementLetters;
  /** Who owns each scoped placeholder, so a chip answers to `Molly › Eyes` as the lists print it. */
  owners?: PlaceholderOwners;
}

/** The collections and updaters a scan needs — GameDataContext's shape, narrowed to what search touches. */
export interface SearchSources {
  worldOverview: WorldOverview;
  stats: Stat[];
  statGroups?: StatGroup[];
  entities: Entity[];
  entityGroups: EntityGroup[];
  locations: GameLocation[];
  /** The travel links, when the host edits them. */
  connections?: Connection[];
  traits: Trait[];
  traitGroups: TraitGroup[];
  dictionaries: Dictionary[];
  placeholders: Placeholder[];
  updateWorldOverview: (updates: Partial<WorldOverview>) => void;
  updateStat: (stat: Stat) => void;
  updateStatGroup?: (group: StatGroup) => void;
  updateEntity: (entity: Entity) => void;
  updateEntityGroup: (group: EntityGroup) => void;
  updateLocation: (location: GameLocation) => void;
  updateConnection?: (connection: Connection) => void;
  updateTrait: (trait: Trait) => void;
  updateTraitGroup: (group: TraitGroup) => void;
  updateDictionary: (book: Dictionary) => void;
  updateDictionaryEntry: (entry: DictionaryEntryWithBook) => void;
  updatePlaceholder: (placeholder: Placeholder) => void;
  /** The folders on the Placeholders tab, when the host has them. */
  placeholderGroups?: PlaceholderGroup[];
  updatePlaceholderGroup?: (group: PlaceholderGroup) => void;
  /** The Items tab, when the host edits it. */
  items?: Item[];
  updateItem?: (item: Item) => void;
  itemGroups?: ItemGroup[];
  updateItemGroup?: (group: ItemGroup) => void;
  /** The Effects tab, when the host edits it. */
  effects?: Effect[];
  updateEffect?: (effect: Effect) => void;
  effectGroups?: EffectGroup[];
  updateEffectGroup?: (group: EffectGroup) => void;
  /** The Skills tab, when the host edits it. */
  skills?: Skill[];
  updateSkill?: (skill: Skill) => void;
  skillGroups?: SkillGroup[];
  updateSkillGroup?: (group: SkillGroup) => void;
  /** False in Simple mode, where the item, Effect and Skill panels hide their Scripts tabs and those script hits drop. */
  advanced?: boolean;
  /** The world's own scripts; the Scripts tab also lists every stat's and trait's. */
  scripts?: Script[];
  /** Applies script edits where each home stores its list, as the Scripts tab writes them. */
  writeScripts?: (edits: readonly ScriptEdit[]) => void;
  /** The Tools tab, when the host edits it. */
  tools?: Tool[];
  updateTool?: (tool: Tool) => void;
  /** The Items tab's Currencies and Equipment Settings entries, when the host edits them. */
  currencies?: Currency[];
  updateCurrency?: (currency: Currency) => void;
  bodies?: Body[];
  updateBody?: (body: Body) => void;
  slots?: Slot[];
  updateSlot?: (slot: Slot) => void;
  /** The Options tab, when the host edits it. */
  worldOptions?: WorldOption[];
  updateWorldOption?: (option: WorldOption) => void;
}

/** `updateDictionaryEntry` matches by entry id across books, so the entry alone is the whole argument. */
type DictionaryEntryWithBook = Dictionary['entries'][number];

/** The World Editor tab of each target. */
/* eslint-disable no-restricted-syntax -- World Editor tab ids */
const TAB = {
  overview: 'overview',
  openings: 'openings',
  stats: 'stats',
  entities: 'entities',
  items: 'items',
  effects: 'effects',
  skills: 'skills',
  locations: 'locations',
  traits: 'traits',
  dictionary: 'dictionary',
  placeholders: 'placeholders',
  scripts: 'scripts',
  tools: 'tools',
  options: 'options',
} as const;
/* eslint-enable no-restricted-syntax */

/** The find bar's caption of a kind's Custom Prompt field. */
function customPromptCaption(kind: WorldPromptKind): string {
  switch (kind) {
    case 'narration': return i18n.t(($) => $.editor.worldSearch.customPrompt.narration);
    case 'choices': return i18n.t(($) => $.editor.worldSearch.customPrompt.choices);
    case 'statUpdates': return i18n.t(($) => $.editor.worldSearch.customPrompt.statUpdates);
  }
}

const untitled = (name: string | undefined, fallback: string) => name?.trim() || fallback;

/** The key of one field in `refuses`' `written` map. */
const writtenKey = (itemKey: string, fieldKey: string) => `${itemKey}#${fieldKey}`;

/**
 * Every authored string the editor can navigate to, in tab order — and within an item, in the order its
 * panel lays the fields out, so stepping through hits runs down the panel rather than jumping about.
 *
 * Deliberately absent: ids and id-arrays, image/media payloads (the Media tab holds no text of its own),
 * enum-ish fields, legacy stat `code`, and anything with no editor field to jump to — legacy
 * `GameLocation.description`, `Entity.tags`, `Dictionary.tags`,
 * `GameLocation.connections` (authored nowhere; only the in-game panel reads it), and the Stat Updates
 * tab, which no tab entry renders.
 */
export function collectSearchTargets(src: SearchSources): SearchTarget[] {
  const targets: SearchTarget[] = [];
  // An item is named in the results line the way its tree row names it: a chip by its placement label.
  const letters = worldPlacementLetters(src);
  const owners = placeholderOwners(src);
  const labeled = (name: string | undefined, fallback: string) =>
    untitled(labelPlaceholders(name ?? '', src.placeholders ?? [], { letters, owners }), fallback);

  type Where = Pick<SearchTarget, 'tab' | 'itemId' | 'itemLabel' | 'chipCapable' | 'blueprintChips' | 'row'>;

  /** `where` for a field of a Chip Field record; the table says whether the box takes a chip. */
  const chipField = <K extends ChipRecordKind>(
    where: Omit<Where, 'chipCapable'>, kind: K, path: string, record?: ChipRecords[K],
  ): Where => ({ ...where, chipCapable: takesChips(kind, path, record) });

  /**
   * Bind one record's fields. `set` describes an edit as a pure update of the record, so the same
   * description serves a lone write and a merged one.
   */
  function bind<T extends SearchRecord>(itemKey: string, record: T, commit: (record: T) => void) {
    const add = (
      where: Where,
      fieldKey: string,
      fieldLabel: string,
      value: string | undefined,
      set: (record: T, next: string) => T,
      { inChipList = false, refuses, script }: Pick<SearchTarget, 'refuses' | 'script'> & { inChipList?: boolean } = {},
    ) => {
      if (!value) return;
      targets.push({
        ...where, fieldKey, fieldLabel, value, itemKey, record, inChipList, ...(refuses && { refuses }), ...(script && { script }),
        applyTo: (draft, next) => set(draft as T, next),
        commit: (draft) => commit(draft as T),
        write: (next) => commit(set(record, next)),
      });
    };
    /** One target per element of a string-array field; an edit rebuilds the whole array. */
    const addEach = (
      where: Where,
      fieldKey: string,
      fieldLabel: string,
      values: string[] | undefined,
      set: (record: T, next: string[]) => T,
      read: (record: T) => string[],
      refuses?: (i: number) => SearchTarget['refuses'],
    ) => {
      values?.forEach((entry, i) => {
        if (!entry) return;
        add(where, `${fieldKey}[${i}]`, fieldLabel, entry, (draft, next) =>
          set(draft, read(draft).map((v, j) => (j === i ? next : v))), { inChipList: true, refuses: refuses?.(i) });
      });
    };
    return { add, addEach };
  }

  /** A replace leaves code it would stop the grammar reading; code that was broken already can still change. */
  const scriptRefusal = (code: string, item: string) => ({
    script: true,
    refuses: (next: string) => (hasSyntaxError(next) && !hasSyntaxError(code)
      ? i18n.t(($) => $.editor.editorFindBar.skippedScript, { item })
      : null),
  });

  /** A stored script's name and code, as fields of the record that holds its list. `at` prefixes the field
   *  key, and `nested` captions it as a Script field, where the record has fields of its own. */
  function addScript<T extends { scripts?: Script[] }>(
    add: ReturnType<typeof bind<T>>['add'], where: Where, script: Script, at = { key: '', nested: false },
  ) {
    const set = (r: T, change: Partial<Script>): T =>
      ({ ...r, scripts: (r.scripts ?? []).map((s) => (s.id === script.id ? { ...s, ...change } : s)) });
    const nameCaption = at.nested ? i18n.t(($) => $.editor.worldSearch.scriptName) : i18n.t(($) => $.editor.scriptsSection.name);
    const codeCaption = at.nested ? i18n.t(($) => $.editor.worldSearch.scriptCode) : i18n.t(($) => $.editor.worldSearch.code);
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(where, `${at.key}name`, nameCaption, script.name, (r, v) => set(r, { name: v }));
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(where, `${at.key}code`, codeCaption, script.code, (r, v) => set(r, { code: v }), scriptRefusal(script.code, where.itemLabel));
  }

  // ── Overview ──────────────────────────────────────────────────────────────
  const ov = src.worldOverview;
  const ovWhere = { tab: TAB.overview, itemId: null, itemLabel: i18n.t(($) => $.editor.worldSearch.world) };
  // Collections read as `?? []`, the overview entered only when present: hand-edited world JSON can omit
  // any of them, and a missing slice is nothing to search, not a blank editor.
  if (ov) {
    // `updateWorldOverview` merges a patch, so handing it a whole record works and keeps one code path.
    // eslint-disable-next-line i18next/no-literal-string -- record identity key
    const { add, addEach } = bind('overview', ov, src.updateWorldOverview);
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(chipField(ovWhere, 'overview', 'name'), 'name', i18n.t(($) => $.editor.worldOverviewManager.worldName), ov.name, (r, v) => ({ ...r, name: v }));
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(chipField(ovWhere, 'overview', 'author'), 'author', i18n.t(($) => $.editor.worldOverviewManager.author), ov.author, (r, v) => ({ ...r, author: v }));
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    addEach(chipField(ovWhere, 'overview', 'tags.*'), 'tags', i18n.t(($) => $.editor.worldOverviewManager.tags), ov.tags, (r, v) => ({ ...r, tags: v }), (r) => r.tags ?? []);
    // Uses the plain prompt vocabulary rather than the placeholder one, so a chip here stays inert text.
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(chipField(ovWhere, 'overview', 'description'), 'description', i18n.t(($) => $.editor.worldDetailsManager.playerDescription), ov.description, (r, v) => ({ ...r, description: v }));
    add(chipField(ovWhere, 'overview', 'systemPrompt'), 'systemPrompt', i18n.t(($) => $.editor.worldDetailsManager.aiDescription), ov.systemPrompt, (r, v) => ({ ...r, systemPrompt: v }));
    // The two readmes share one caption ("Readme") and are told apart by their tab, so their labels carry
    // which one — the breadcrumb is all the author has to go on once both hold the same phrase.
    add(chipField(ovWhere, 'overview', 'introReadme'), 'introReadme', i18n.t(($) => $.editor.worldDetailsManager.introductionReadme), ov.introReadme, (r, v) => ({ ...r, introReadme: v }));
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(chipField(ovWhere, 'overview', 'readme'), 'readme', i18n.t(($) => $.editor.worldDetailsManager.gameplayReadme), ov.readme, (r, v) => ({ ...r, readme: v }));
    // One target per custom prompt the author has actually stored — a tab still tracking the preset holds
    // no world text to find, and replacing into it would silently freeze a prompt nobody wrote.
    WORLD_PROMPT_KINDS.forEach((kind) => {
      add(chipField(ovWhere, 'overview', worldPromptFieldKey(kind)), worldPromptFieldKey(kind),
        customPromptCaption(kind), storedWorldPrompt(ov, kind),
        (r, v) => ({ ...r, promptOverrides: setWorldPromptOverride(r.promptOverrides, kind, { text: v }) }));
    });
  }

  // ── Openings ──────────────────────────────────────────────────────────────
  // Each owner's openings sit on the Openings tab under its row: the world, then locations, then entities.
  // The default opening is not world text and is never a target.
  function addOpenings<T extends SearchRecord & { openings?: Opening[] }>(
    kind: 'overview' | 'location' | 'entity', itemKey: string, record: T, commit: (record: T) => void, itemId: string, itemLabel: string,
  ) {
    const { add } = bind(itemKey, record, commit);
    (record.openings ?? []).forEach((opening, i) => {
      add(chipField({ tab: TAB.openings, itemId, itemLabel }, kind, LIST_PATHS.openings), openingFieldKey(opening.id), i18n.t(($) => $.editor.openingsPanel.openingNumber, { number: i + 1 }), opening.text,
        (r, v) => ({ ...r, ...setOpeningText(r, opening.id, v) }));
    });
  }
  // eslint-disable-next-line i18next/no-literal-string -- record identity key
  if (ov) addOpenings('overview', 'overview', ov, src.updateWorldOverview, WORLD_OWNER_KEY, i18n.t(($) => $.editor.worldSearch.thisWorld));
  (src.locations ?? []).forEach((location) => addOpenings(
    'location',
    // eslint-disable-next-line i18next/no-literal-string -- record identity key
    `location:${location.id}`, location, src.updateLocation, locationOwnerKey(location.id), labeled(location.name, i18n.t(($) => $.editor.worldSearch.untitled.location))));
  (src.entities ?? []).forEach((entity) => addOpenings(
    'entity',
    // eslint-disable-next-line i18next/no-literal-string -- record identity key
    `entity:${entity.id}`, entity, src.updateEntity, entityOwnerKey(entity.id), labeled(entity.name, i18n.t(($) => $.editor.worldSearch.untitled.entity))));

  // ── Stats ─────────────────────────────────────────────────────────────────
  (src.stats ?? []).forEach((stat) => {
    const where = { tab: TAB.stats, itemId: stat.id, itemLabel: labeled(stat.name, i18n.t(($) => $.editor.worldSearch.untitled.stat)) };
    // eslint-disable-next-line i18next/no-literal-string -- record identity key
    const { add } = bind(`stat:${stat.id}`, stat, src.updateStat);
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(chipField(where, 'stat', 'name'), 'name', i18n.t(($) => $.editor.statManager.name), stat.name, (r, v) => ({ ...r, name: v }));
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(chipField(where, 'stat', 'description'), 'description', i18n.t(($) => $.editor.statManager.description), stat.description, (r, v) => ({ ...r, description: v }));
    stat.descriptors?.forEach((d, i) => {
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add(chipField(where, 'stat', 'descriptors.*bands.description'), `descriptors[${i}].description`, i18n.t(($) => $.editor.worldSearch.descriptor), d.description,
        (r, v) => ({ ...r, descriptors: (r.descriptors ?? []).map((x, j) => (j === i ? { ...x, description: v } : x)) }));
    });
  });

  (src.statGroups ?? []).forEach((group) => {
    const where = { tab: TAB.stats, itemId: group.id, itemLabel: labeled(group.name, i18n.t(($) => $.editor.worldSearch.untitled.group)) };
    // eslint-disable-next-line i18next/no-literal-string -- record identity key
    const { add } = bind(`statGroup:${group.id}`, group, (next) => src.updateStatGroup?.(next));
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(chipField(where, 'statGroup', 'name'), 'name', i18n.t(($) => $.editor.statGroupManager.groupName), group.name, (r, v) => ({ ...r, name: v }));
    add(chipField(where, 'statGroup', 'aiDescription'), 'aiDescription', i18n.t(($) => $.editor.statGroupManager.aiFacingDescription), group.aiDescription, (r, v) => ({ ...r, aiDescription: v }));
  });

  // ── Entities ──────────────────────────────────────────────────────────────
  // A relationship row is named by its target, a chip-bearing name in braces.
  const everyPlaceholder = allPlaceholders(src);
  const relationshipTargetName = (targetId: string) => {
    if (targetId === YOU_TARGET) return personaTargetLabel();
    const target = src.entities?.find((e) => e.id === targetId);
    return target ? describePlaceholders(target.name, everyPlaceholder) : unknownTargetLabel();
  };
  (src.entities ?? []).forEach((entity) => {
    const where = { tab: TAB.entities, itemId: entity.id, itemLabel: labeled(entity.name, i18n.t(($) => $.editor.worldSearch.untitled.entity)) };
    // eslint-disable-next-line i18next/no-literal-string -- record identity key
    const { add, addEach } = bind(`entity:${entity.id}`, entity, src.updateEntity);
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(chipField(where, 'entity', 'name'), 'name', i18n.t(($) => $.editor.entityFields.name), entity.name, (r, v) => ({ ...r, name: v }));
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    addEach(chipField(where, 'entity', 'aliases.*'), 'aliases', i18n.t(($) => $.editor.entityFields.aliases), entity.aliases, (r, v) => ({ ...r, aliases: v }), (r) => r.aliases ?? []);
    add(chipField(where, 'entity', 'playerDescription'), 'playerDescription', i18n.t(($) => $.editor.entityFields.playerFacingDescription), entity.playerDescription, (r, v) => ({ ...r, playerDescription: v }));
    add(chipField(where, 'entity', 'aiDescription'), 'aiDescription', i18n.t(($) => $.editor.entityFields.aiFacingDescription), entity.aiDescription, (r, v) => ({ ...r, aiDescription: v }));
    add(chipField(where, 'entity', 'aiSummary'), 'aiSummary', i18n.t(($) => $.editor.entityFields.aiFacingSummary), entity.aiSummary, (r, v) => ({ ...r, aiSummary: v }));
    if (src.advanced !== false) {
      add(chipField(where, 'entity', 'strangerName'), 'strangerName', i18n.t(($) => $.editor.entityFields.strangerName), entity.strangerName, (r, v) => ({ ...r, strangerName: v.trim() ? v : undefined }));
      add(chipField(where, 'entity', 'strangerDescription'), 'strangerDescription', i18n.t(($) => $.editor.entityFields.strangerDescription), entity.strangerDescription,
        (r, v) => ({ ...r, strangerDescription: v.trim() ? v : undefined }));
    }
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(chipField(where, 'entity', 'pronouns'), 'pronouns', i18n.t(($) => $.editor.entityFields.pronouns), entity.pronouns, (r, v) => ({ ...r, pronouns: v }));
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(chipField(where, 'entity', 'type'), 'type', i18n.t(($) => $.editor.entityFields.type), entity.type, (r, v) => ({ ...r, type: v }));
    add(chipField(where, 'entity', 'imageTags'), 'imageTags', i18n.t(($) => $.editor.imageTagsField.imageTags), entity.imageTags, (r, v) => ({ ...r, imageTags: v }));
    (entity.relationships ?? []).forEach(({ targetId, label }, i) => {
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add(chipField(where, 'entity', 'relationships.*.label'), `relationships[${i}].label`, i18n.t(($) => $.editor.worldSearch.relationshipTo, { name: relationshipTargetName(targetId) }), label,
        (r, v) => ({ ...r, relationships: (r.relationships ?? []).map((row, j) => (j === i ? { ...row, label: v } : row)) }));
    });
  });
  (src.entityGroups ?? []).forEach((group) => {
    const where = { tab: TAB.entities, itemId: group.id, itemLabel: labeled(group.name, i18n.t(($) => $.editor.worldSearch.untitled.group)) };
    // eslint-disable-next-line i18next/no-literal-string -- record identity key
    const { add } = bind(`entityGroup:${group.id}`, group, src.updateEntityGroup);
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add({ ...where, chipCapable: false }, 'name', i18n.t(($) => $.editor.entityGroupManager.groupName), group.name, (r, v) => ({ ...r, name: v }));
  });

  // ── Equipment Settings and Currencies ──────────────────────────────────────
  // Pinned entries of the Items tab, in the order their panels list them.
  function addNamedRows<T extends SearchRecord & { id: string; name: string }>(
    records: T[] | undefined, update: ((record: T) => void) | undefined,
    { prefix, itemId, rowKind, fallback, caption }: { prefix: string; itemId: string; rowKind: EditorRow['kind']; fallback: string; caption: string },
  ) {
    if (!update) return;
    (records ?? []).forEach((record) => {
      const where = {
        tab: TAB.items, itemId, itemLabel: labeled(record.name, fallback), chipCapable: false, row: { kind: rowKind, id: record.id },
      };
      const { add } = bind(`${prefix}:${record.id}`, record, update);
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add(where, 'name', caption, record.name, (r, v) => ({ ...r, name: v }));
    });
  }
  /* eslint-disable i18next/no-literal-string -- record key prefixes and row kinds */
  addNamedRows(src.slots, src.updateSlot, {
    prefix: 'slot', itemId: EQUIPMENT_ID, rowKind: 'equipSlot',
    fallback: i18n.t(($) => $.editor.worldSearch.untitled.slot), caption: i18n.t(($) => $.editor.slotsSection.slotName),
  });
  addNamedRows(src.bodies, src.updateBody, {
    prefix: 'body', itemId: EQUIPMENT_ID, rowKind: 'body',
    fallback: i18n.t(($) => $.editor.worldSearch.untitled.body), caption: i18n.t(($) => $.editor.bodiesSection.name),
  });
  addNamedRows(src.currencies, src.updateCurrency, {
    prefix: 'currency', itemId: CURRENCIES_ID, rowKind: 'currency',
    fallback: i18n.t(($) => $.editor.worldSearch.untitled.currency), caption: i18n.t(($) => $.editor.currenciesEditor.currencyName),
  });
  /* eslint-enable i18next/no-literal-string */

  // ── Items ─────────────────────────────────────────────────────────────────
  const updateItem = src.updateItem;
  if (updateItem) {
    (src.items ?? []).forEach((item) => {
      const where = { tab: TAB.items, itemId: item.id, itemLabel: labeled(item.name, i18n.t(($) => $.editor.worldSearch.untitled.item)) };
      const plain = { ...where, chipCapable: false };
      // eslint-disable-next-line i18next/no-literal-string -- record identity key
      const { add } = bind(`item:${item.id}`, item, updateItem);
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add(chipField(where, 'item', 'name'), 'name', i18n.t(($) => $.editor.itemManager.name), item.name, (r, v) => ({ ...r, name: v }));
      add(chipField(where, 'item', 'imageTags'), 'imageTags', i18n.t(($) => $.editor.imageTagsField.imageTags), item.imageTags, (r, v) => ({ ...r, imageTags: v }));
      add(chipField(where, 'item', 'playerDescription'), 'playerDescription', i18n.t(($) => $.editor.entityFields.playerFacingDescription), item.playerDescription, (r, v) => ({ ...r, playerDescription: v }));
      add(chipField(where, 'item', 'aiDescription'), 'aiDescription', i18n.t(($) => $.editor.entityFields.aiFacingDescription), item.aiDescription, (r, v) => ({ ...r, aiDescription: v }));
      add(chipField(where, 'item', 'aiSummary'), 'aiSummary', i18n.t(($) => $.editor.entityFields.aiFacingSummary), item.aiSummary, (r, v) => ({ ...r, aiSummary: v }));
      add(chipField(where, 'item', 'unidentifiedName'), 'unidentifiedName', i18n.t(($) => $.editor.itemManager.unidentifiedName), item.unidentifiedName, (r, v) => ({ ...r, unidentifiedName: v }));
      add(chipField(where, 'item', 'unidentifiedDescription'), 'unidentifiedDescription', i18n.t(($) => $.editor.itemManager.unidentifiedDescription), item.unidentifiedDescription,
        (r, v) => ({ ...r, unidentifiedDescription: v }));
      // The item's own scripts, which the Scripts tab doesn't list; they open on the item panel's Scripts tab.
      if (src.advanced !== false) (item.scripts ?? []).forEach((script, i) => addScript(add, plain, script, { key: `scripts[${i}].`, nested: true }));
    });
  }
  const updateItemGroup = src.updateItemGroup;
  if (updateItemGroup) {
    (src.itemGroups ?? []).forEach((group) => {
      const where = { tab: TAB.items, itemId: group.id, itemLabel: labeled(group.name, i18n.t(($) => $.editor.worldSearch.untitled.group)) };
      // eslint-disable-next-line i18next/no-literal-string -- record identity key
      const { add } = bind(`itemGroup:${group.id}`, group, updateItemGroup);
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add({ ...where, chipCapable: false }, 'name', i18n.t(($) => $.editor.itemGroupManager.groupName), group.name, (r, v) => ({ ...r, name: v }));
    });
  }

  // ── Effects ───────────────────────────────────────────────────────────────
  const updateEffect = src.updateEffect;
  if (updateEffect) {
    (src.effects ?? []).forEach((effect) => {
      const plain = { tab: TAB.effects, itemId: effect.id, itemLabel: labeled(effect.name, i18n.t(($) => $.editor.worldSearch.untitled.effect)), chipCapable: false };
      // eslint-disable-next-line i18next/no-literal-string -- record identity key
      const { add, addEach } = bind(`effect:${effect.id}`, effect, updateEffect);
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add(plain, 'name', i18n.t(($) => $.editor.effectManager.name), effect.name, (r, v) => ({ ...r, name: v }));
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add(plain, 'description', i18n.t(($) => $.editor.effectManager.description), effect.description, (r, v) => ({ ...r, description: v }));
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      addEach(plain, 'tags', i18n.t(($) => $.editor.effectManager.tags), effect.tags, (r, v) => ({ ...r, tags: v }), (r) => r.tags ?? []);
      if (src.advanced !== false) (effect.scripts ?? []).forEach((script, i) => addScript(add, plain, script, { key: `scripts[${i}].`, nested: true }));
    });
  }

  const updateEffectGroup = src.updateEffectGroup;
  if (updateEffectGroup) {
    (src.effectGroups ?? []).forEach((group) => {
      const where = { tab: TAB.effects, itemId: group.id, itemLabel: labeled(group.name, i18n.t(($) => $.editor.worldSearch.untitled.group)) };
      // eslint-disable-next-line i18next/no-literal-string -- record identity key
      const { add } = bind(`effectGroup:${group.id}`, group, updateEffectGroup);
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add({ ...where, chipCapable: false }, 'name', i18n.t(($) => $.editor.effectGroupManager.groupName), group.name, (r, v) => ({ ...r, name: v }));
    });
  }

  // ── Skills ────────────────────────────────────────────────────────────────
  const updateSkill = src.updateSkill;
  if (updateSkill) {
    (src.skills ?? []).forEach((skill) => {
      const plain = { tab: TAB.skills, itemId: skill.id, itemLabel: labeled(skill.name, i18n.t(($) => $.editor.worldSearch.untitled.skill)), chipCapable: false };
      // eslint-disable-next-line i18next/no-literal-string -- record identity key
      const { add } = bind(`skill:${skill.id}`, skill, updateSkill);
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add(plain, 'name', i18n.t(($) => $.editor.skillManager.name), skill.name, (r, v) => ({ ...r, name: v }));
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add(plain, 'description', i18n.t(($) => $.editor.skillManager.description), skill.description, (r, v) => ({ ...r, description: v }));
      add(plain, 'aiDescription', i18n.t(($) => $.editor.skillManager.aiDescription), skill.aiDescription, (r, v) => ({ ...r, aiDescription: v }));
      if (src.advanced !== false) (skill.scripts ?? []).forEach((script, i) => addScript(add, plain, script, { key: `scripts[${i}].`, nested: true }));
    });
  }

  const updateSkillGroup = src.updateSkillGroup;
  if (updateSkillGroup) {
    (src.skillGroups ?? []).forEach((group) => {
      const where = { tab: TAB.skills, itemId: group.id, itemLabel: labeled(group.name, i18n.t(($) => $.editor.worldSearch.untitled.group)) };
      // eslint-disable-next-line i18next/no-literal-string -- record identity key
      const { add } = bind(`skillGroup:${group.id}`, group, updateSkillGroup);
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add({ ...where, chipCapable: false }, 'name', i18n.t(($) => $.editor.skillGroupManager.groupName), group.name, (r, v) => ({ ...r, name: v }));
    });
  }

  // ── Locations ─────────────────────────────────────────────────────────────
  (src.locations ?? []).forEach((location) => {
    const where = { tab: TAB.locations, itemId: location.id, itemLabel: labeled(location.name, i18n.t(($) => $.editor.worldSearch.untitled.location)) };
    // eslint-disable-next-line i18next/no-literal-string -- record identity key
    const { add } = bind(`location:${location.id}`, location, src.updateLocation);
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(chipField(where, 'location', 'name'), 'name', i18n.t(($) => $.editor.locationManager.name), location.name, (r, v) => ({ ...r, name: v }));
    add(chipField(where, 'location', 'playerDescription'), 'playerDescription', i18n.t(($) => $.editor.locationManager.playerDescription), location.playerDescription, (r, v) => ({ ...r, playerDescription: v }));
    add(chipField(where, 'location', 'aiDescription'), 'aiDescription', i18n.t(($) => $.editor.locationManager.aiDescription), location.aiDescription, (r, v) => ({ ...r, aiDescription: v }));
    add(chipField(where, 'location', 'aiSummary'), 'aiSummary', i18n.t(($) => $.editor.locationManager.aiSummary), location.aiSummary, (r, v) => ({ ...r, aiSummary: v }));
    add(chipField(where, 'location', 'imageTags'), 'imageTags', i18n.t(($) => $.editor.imageTagsField.imageTags), location.imageTags, (r, v) => ({ ...r, imageTags: v }));
  });

  // A leg is found on the panel of the location it leaves. A linked pair is one target on its first leg,
  // whose write carries through the link as typing in the first box does.
  const locationName = (id: string) => labeled(src.locations?.find((l) => l.id === id)?.name, i18n.t(($) => $.editor.worldSearch.untitled.location));
  if (src.updateConnection) {
    const update = src.updateConnection;
    (src.connections ?? []).forEach((connection) => {
      const linked = hintsLinked(connection);
      // eslint-disable-next-line i18next/no-literal-string -- record identity key
      const { add } = bind(`connection:${connection.id}`, connection, update);
      connectionLegs(connection).forEach(({ key, from, to, leg }) => {
        if (linked && key === 'bToA') return;
        add(
          chipField({ tab: TAB.locations, itemId: from, itemLabel: locationName(from) }, 'connection', `${key}.hint`),
          travelHintFieldKey(connection.id, key), i18n.t(($) => $.editor.locationConnections.travelHintTo, { name: locationName(to) }), leg.hint,
          (r, v) => (linked ? withLink(withHint(r, key, v), key) : withHint(r, key, v)),
        );
      });
    });
  }

  // ── Traits ────────────────────────────────────────────────────────────────
  (src.traits ?? []).forEach((trait) => {
    const where = { tab: TAB.traits, itemId: trait.id, itemLabel: labeled(trait.name, i18n.t(($) => $.editor.worldSearch.untitled.trait)) };
    const text = { ...where, blueprintChips: acceptsBlueprintChips({ kind: 'trait', owned: false }, src) };
    // eslint-disable-next-line i18next/no-literal-string -- record identity key
    const { add } = bind(`trait:${trait.id}`, trait, src.updateTrait);
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(chipField(text, 'trait', 'name'), 'name', i18n.t(($) => $.editor.traitManager.name), trait.name, (r, v) => ({ ...r, name: v }));
    add(chipField(text, 'trait', 'playerDescription'), 'playerDescription', i18n.t(($) => $.editor.traitManager.playerFacingDescription), trait.playerDescription, (r, v) => ({ ...r, playerDescription: v }));
    add(chipField(text, 'trait', 'aiDescription'), 'aiDescription', i18n.t(($) => $.editor.traitManager.aiFacingDescription), trait.aiDescription, (r, v) => ({ ...r, aiDescription: v }));
    trait.placeholderPins?.forEach((pin, i) => {
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add({ ...where, chipCapable: false }, `placeholderPins[${i}].value`, i18n.t(($) => $.editor.pinValueField.pinnedValueLabel), pin.value,
        (r, v) => ({
          ...r,
          placeholderPins: r.placeholderPins?.map((x, j) =>
            (j === i ? withPinnedValue(x, v, src.placeholders ?? []) : x)),
        }));
    });
  });
  (src.traitGroups ?? []).forEach((group) => {
    const where = { tab: TAB.traits, itemId: group.id, itemLabel: labeled(group.name, i18n.t(($) => $.editor.worldSearch.untitled.group)) };
    const text = { ...where, blueprintChips: acceptsBlueprintChips({ kind: 'trait', owned: false }, src) };
    // eslint-disable-next-line i18next/no-literal-string -- record identity key
    const { add } = bind(`traitGroup:${group.id}`, group, src.updateTraitGroup);
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    add(chipField(text, 'traitGroup', 'name'), 'name', i18n.t(($) => $.editor.groupManager.groupName), group.name, (r, v) => ({ ...r, name: v }));
    add(chipField(text, 'traitGroup', 'playerDescription'), 'playerDescription', i18n.t(($) => $.editor.groupManager.playerDescription), group.playerDescription, (r, v) => ({ ...r, playerDescription: v }));
    add(chipField(text, 'traitGroup', 'aiDescription'), 'aiDescription', i18n.t(($) => $.editor.groupManager.aiDescription), group.aiDescription, (r, v) => ({ ...r, aiDescription: v }));
  });

  // ── Dictionaries ──────────────────────────────────────────────────────────
  (src.dictionaries ?? []).forEach((book) => {
    const bookWhere = { tab: TAB.dictionary, itemId: book.id, itemLabel: labeled(book.name, i18n.t(($) => $.editor.worldSearch.untitled.dictionary)) };
    // eslint-disable-next-line i18next/no-literal-string -- record identity key
    const { add: addBook } = bind(`book:${book.id}`, book, src.updateDictionary);
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    addBook({ ...bookWhere, chipCapable: false }, 'name', i18n.t(($) => $.editor.dictionaryBookFields.name), book.name, (r, v) => ({ ...r, name: v }));
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    addBook({ ...bookWhere, chipCapable: false }, 'description', i18n.t(($) => $.editor.dictionaryBookFields.description), book.description, (r, v) => ({ ...r, description: v }));
    (book.entries ?? []).forEach((entry) => {
      const where = { tab: TAB.dictionary, itemId: entry.id, itemLabel: labeled(entry.name, i18n.t(($) => $.editor.worldSearch.untitled.entry)) };
      // eslint-disable-next-line i18next/no-literal-string -- record identity key
      const { add, addEach } = bind(`entry:${entry.id}`, entry, src.updateDictionaryEntry);
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add(chipField(where, 'entry', 'name', entry), 'name', i18n.t(($) => $.editor.dictionaryManager.name), entry.name, (r, v) => ({ ...r, name: v }));
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      addEach(chipField(where, 'entry', 'key.*', entry), 'key', i18n.t(($) => $.editor.dictionaryManager.triggerKeywords), entry.key, (r, v) => ({ ...r, key: v }), (r) => r.key ?? []);
      addEach(chipField(where, 'entry', LIST_PATHS.secondaryKeys, entry), 'secondaryKeys', i18n.t(($) => $.editor.dictionaryManager.secondaryKeywords), entry.secondaryKeys,
        (r, v) => ({ ...r, secondaryKeys: v }), (r) => r.secondaryKeys ?? []);
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add(chipField(where, 'entry', 'value', entry), 'value', i18n.t(($) => $.editor.dictionaryManager.value), entry.value, (r, v) => ({ ...r, value: v }));
    });
  });

  // ── Placeholders ──────────────────────────────────────────────────────────
  // A chip that would make a placeholder contain itself is refused, read over the values this pass already wrote.
  const containsItself = (ph: Placeholder, label: string, i: number) => (next: string, written?: ReadonlyMap<string, string>) => {
    const had = directChipTargets([ph.values[i].text]);
    const added = [...directChipTargets([next])].filter((id) => !had.has(id));
    if (!added.length) return null;
    const list = everyPlaceholder.map((p) => ({
      ...p, values: (p.values ?? []).map((v, j) => ({ ...v, text: written?.get(writtenKey(`placeholder:${p.id}`, `values[${j}]`)) ?? v.text })),
    }));
    const excluded = placeholderCycleExclusions(list, ph.id);
    if (!added.some((id) => excluded.has(id))) return null;
    return i18n.t(($) => $.editor.editorFindBar.skippedContainsItself, {
      item: label,
    });
  };
  (src.placeholders ?? []).forEach((ph) => {
    const where = { tab: TAB.placeholders, itemId: ph.id, itemLabel: labeled(ph.name, i18n.t(($) => $.editor.worldSearch.untitled.placeholder)) };
    // eslint-disable-next-line i18next/no-literal-string -- record identity key
    const { add, addEach } = bind(`placeholder:${ph.id}`, ph, src.updatePlaceholder);
    // A Copy is named by its Blueprint.
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    if (!ph.blueprintId) add(chipField(where, 'placeholder', 'name'), 'name', i18n.t(($) => $.editor.placeholderManager.name), ph.name, (r, v) => ({ ...r, name: v }));
    // Each value edits its own text; the record's id stays, so its weight and its trait pins follow it and
    // there is nothing to carry across.
    // `?? []` throughout: hand-edited world JSON can omit the field the type calls required, and the scan
    // runs in the editor's render, so a missing list has to be nothing to search rather than a blank editor.
    const valuesWhere = { ...chipField(where, 'placeholder', LIST_PATHS.values), blueprintChips: acceptsBlueprintChips({ kind: 'values', placeholderId: ph.id }, src) };
    // eslint-disable-next-line i18next/no-literal-string -- record field key
    addEach(valuesWhere, 'values', i18n.t(($) => $.editor.placeholderManager.values), (ph.values ?? []).map((v) => v.text),
      (r, next) => ({ ...r, values: (r.values ?? []).map((v, i) => ({ ...v, text: next[i] ?? v.text })) }),
      (r) => (r.values ?? []).map((v) => v.text), (i) => containsItself(ph, where.itemLabel, i));
  });
  const updatePlaceholderGroup = src.updatePlaceholderGroup;
  if (updatePlaceholderGroup) {
    (src.placeholderGroups ?? []).forEach((group) => {
      const where = { tab: TAB.placeholders, itemId: group.id, itemLabel: labeled(group.name, i18n.t(($) => $.editor.worldSearch.untitled.group)) };
      // eslint-disable-next-line i18next/no-literal-string -- record identity key
      const { add } = bind(`placeholderGroup:${group.id}`, group, updatePlaceholderGroup);
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add({ ...where, chipCapable: false }, 'name', i18n.t(($) => $.editor.placeholderGroupManager.groupName), group.name, (r, v) => ({ ...r, name: v }));
    });
  }

  // ── Scripts ───────────────────────────────────────────────────────────────
  // Every write replaces its whole record from the state it was handed, so all edits to one record in a pass
  // must merge: a world stat's or trait's scripts join that stat's or trait's own record, and the rest of a
  // home's scripts share one record by script id.
  const writeScripts = src.writeScripts;
  if (writeScripts) {
    type HomeDraft = Record<string, Script>;
    const drafts = new Map<string, HomeDraft>();
    worldScriptEntries({
      scripts: src.scripts ?? [], stats: src.stats ?? [], statGroups: src.statGroups ?? [], traits: src.traits ?? [],
      traitGroups: src.traitGroups ?? [], entities: src.entities ?? [], placeholders: src.placeholders ?? [],
    }).forEach(({ key, home, script, label }) => {
      const where = { tab: TAB.scripts, itemId: key, itemLabel: labeled(label, i18n.t(($) => $.editor.worldSearch.untitled.script)), chipCapable: false };
      const stat = home.kind === 'stat' ? src.stats?.find((s) => s.id === home.statId) : undefined;
      // eslint-disable-next-line i18next/no-literal-string -- record identity key
      if (stat) return addScript(bind(`stat:${stat.id}`, stat, src.updateStat).add, where, script);
      const trait = home.kind === 'trait' ? src.traits?.find((t) => t.id === home.traitId) : undefined;
      // eslint-disable-next-line i18next/no-literal-string -- record identity key
      if (trait) return addScript(bind(`trait:${trait.id}`, trait, src.updateTrait).add, where, script);
      // eslint-disable-next-line i18next/no-literal-string -- record identity key
      const itemKey = `scripts:${homeKey(home)}`;
      const record = drafts.get(itemKey) ?? {};
      drafts.set(itemKey, record);
      const { add } = bind<HomeDraft>(itemKey, record, (draft) =>
        writeScripts([{ home, edit: (scripts) => scripts.map((s) => draft[s.id] ?? s) }]));
      const set = (field: 'name' | 'code') => (draft: HomeDraft, v: string): HomeDraft =>
        ({ ...draft, [script.id]: { ...(draft[script.id] ?? script), [field]: v } });
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add(where, 'name', i18n.t(($) => $.editor.scriptsSection.name), script.name, set('name'));
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add(where, 'code', i18n.t(($) => $.editor.worldSearch.code), script.code, set('code'), scriptRefusal(script.code, where.itemLabel));
    });
  }

  // ── Tools ─────────────────────────────────────────────────────────────────
  const updateTool = src.updateTool;
  if (updateTool) {
    (src.tools ?? []).forEach((tool) => {
      const where = { tab: TAB.tools, itemId: tool.id, itemLabel: untitled(tool.name, i18n.t(($) => $.editor.worldSearch.untitled.tool)), chipCapable: false };
      // eslint-disable-next-line i18next/no-literal-string -- record identity key
      const { add } = bind(`tool:${tool.id}`, tool, updateTool);
      // The Save Tool draft's own check: a name the AI can't call, or another Tool's, stays as it is.
      // Counts the names this pass already wrote, so two Tools can't end up with one name.
      const refuses = (name: string, written?: ReadonlyMap<string, string>) => {
        const others = (src.tools ?? []).map((t) => ({ ...t, name: written?.get(writtenKey(`tool:${t.id}`, 'name')) ?? t.name }));
        const problem = draftProblems({ ...tool, name }, others, [], { world: true }).name;
        return problem && i18n.t(($) => $.editor.editorFindBar.skippedRefused, {
          item: where.itemLabel, field: i18n.t(($) => $.game.toolEditor.name).toLowerCase(), reason: toolNameProblemText(problem, true),
        });
      };
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add(where, 'name', i18n.t(($) => $.game.toolEditor.name), tool.name, (r, v) => ({ ...r, name: v }), { refuses });
      // eslint-disable-next-line i18next/no-literal-string -- record field key
      add(where, 'description', i18n.t(($) => $.game.toolEditor.description), tool.description, (r, v) => ({ ...r, description: v }));
      (tool.params ?? []).forEach((param, i) => {
        // eslint-disable-next-line i18next/no-literal-string -- record field key
        add(where, `params[${i}].description`, i18n.t(($) => $.editor.worldSearch.parameter, { name: param.name }), param.description,
          (r, v) => ({ ...r, params: (r.params ?? []).map((p, j) => (j === i ? { ...p, description: v } : p)) }));
      });
    });
  }

  // ── World Options ─────────────────────────────────────────────────────────
  /* eslint-disable i18next/no-literal-string -- record identity and field keys */
  const updateWorldOption = src.updateWorldOption;
  if (updateWorldOption) {
    (src.worldOptions ?? []).forEach((option) => {
      const where = {
        tab: TAB.options, itemId: option.id, itemLabel: labeled(option.name, i18n.t(($) => $.editor.worldSearch.untitled.option)), chipCapable: false,
      };
      const { add } = bind(`option:${option.id}`, option, updateWorldOption);
      add(where, 'name', i18n.t(($) => $.editor.useWorldOptionsAdapter.name), option.name, (r, v) => ({ ...r, name: v }));
      add(where, 'playerDescription', i18n.t(($) => $.editor.useWorldOptionsAdapter.playerDescription), option.playerDescription,
        (r, v) => ({ ...r, playerDescription: v || undefined }));
      if (option.type !== 'choice' && option.type !== 'preset') return;
      const withValue = (r: WorldOption, i: number, change: { name?: string; description?: string }): WorldOption =>
        (r.type === 'choice' || r.type === 'preset'
          ? { ...r, values: r.values.map((value, j) => (j === i ? { ...value, ...change } : value)) } as WorldOption
          : r);
      (option.values ?? []).forEach((value, i) => {
        add(where, `values[${i}].name`, i18n.t(($) => $.editor.useWorldOptionsAdapter.valueNameNumbered, { number: i + 1 }), value.name,
          (r, v) => withValue(r, i, { name: v }));
        if (!('description' in value)) return;
        const label = value.name || i18n.t(($) => $.editor.useWorldOptionsAdapter.valueNumbered, { number: i + 1 });
        add(where, `values[${i}].description`, i18n.t(($) => $.editor.useWorldOptionsAdapter.descriptionNamed, { label }), value.description,
          (r, v) => withValue(r, i, { description: v }));
      });
    });
  }
  /* eslint-enable i18next/no-literal-string */

  return targets;
}

const WORD = /[\p{L}\p{N}_]/u;

/** Every offset in `text` where the folded `needle` starts, honoring the whole-word option. */
function hitsIn(text: string, needle: string, opts: SearchOptions): number[] {
  const haystack = opts.matchCase ? text : text.toLowerCase();
  const hits: number[] = [];
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + 1)) {
    if (opts.wholeWord) {
      const before = at > 0 ? haystack[at - 1] : '';
      const after = haystack[at + needle.length] ?? '';
      if (WORD.test(before) || WORD.test(after)) continue;
    }
    hits.push(at);
  }
  return hits;
}

/** What a chip answers a search with: what it reads as, its placeholder's name, and its values. A chip
 *  whose placeholder is gone still answers to its label — the one thing left that says what it was for. */
function chipReadings(token: string, chips: ChipSearch, byId: Map<string, Placeholder>): string[] {
  const decoded = decodePlaceholderToken(token);
  if (!decoded) {
    const builtin = builtinForToken(token);
    return builtin ? [builtinRowLabel(builtin.id)] : [];
  }
  const ph = byId.get(decoded.id);
  if (!ph) return decoded.label ? [decoded.label] : [];
  return [
    labelPlaceholders(token, chips.placeholders, { letters: chips.letters, owners: chips.owners }),
    qualifiedPlaceholderName(chips.placeholders, decoded.id) ?? ph.name,
    ...(ph.values ?? []).map((v) => describePlaceholders(v.text, chips.placeholders)),
  ];
}

/**
 * Every hit of `query` across `targets`, in target order and then in field order — the ordered list
 * Next/Previous steps through. With `chips`, a chip is a hit when any of its readings holds the query; its
 * hit spans the whole token so it interleaves with text hits by position.
 */
export function findMatches(targets: SearchTarget[], query: string, opts: SearchOptions, chips?: ChipSearch): SearchMatch[] {
  if (!query) return [];
  const needle = opts.matchCase ? query : query.toLowerCase();
  const byId = new Map((chips?.placeholders ?? []).map((p) => [p.id, p]));
  const matches: SearchMatch[] = [];
  for (const target of targets) {
    let offset = 0;
    for (const segment of parsePlaceholderText(target.value)) {
      if (segment.type === 'text') {
        for (const at of hitsIn(segment.value, needle, opts)) {
          matches.push({ target, start: offset + at, end: offset + at + needle.length });
        }
        offset += segment.value.length;
        continue;
      }
      // A chip is matched on its reading, not on its text, so the query may spell the separator any way
      // a keyboard allows. Folding both sides changes their length, which is why only the boolean is
      // taken from it — the hit spans the whole token either way.
      if (chips && chipReadings(segment.token, chips, byId)
        .some((reading) => hitsIn(foldSeparators(reading), foldSeparators(needle), opts).length > 0)) {
        matches.push({ target, start: offset, end: offset + segment.token.length, chip: segment.token });
      }
      offset += segment.token.length;
    }
  }
  return matches;
}

/** A short window of the target's text around a match, for the results readout. */
export function matchSnippet(match: SearchMatch, radius = 28): string {
  const { value } = match.target;
  const from = Math.max(0, match.start - radius);
  const to = Math.min(value.length, match.end + radius);
  return `${from > 0 ? '…' : ''}${value.slice(from, to).replace(/\s+/g, ' ')}${to < value.length ? '…' : ''}`;
}

/** Splice `insert` over `[start, end)`. */
export function spliceText(text: string, start: number, end: number, insert: string): string {
  return text.slice(0, start) + insert + text.slice(end);
}

/** What a Replace All pass did, for the completion summary. */
export interface ReplaceSummary {
  replaced: number;
  fields: number;
  skipped: number;
  skippedFields: string[];
  /** Hits that were chips. A chip is changed in Chip Options, never by a text replace. */
  chips: number;
  /** Hits left alone because their field's own checks reject the replaced text. */
  refused: number;
  /** Hits left alone because the replaced text would break a script's syntax. */
  brokeScript: number;
}

/** True where `insert` would put a blueprint chip into a field that refuses one. */
export const refusesBlueprintInsert = (target: SearchTarget, insert: string, blueprints: ReadonlySet<string>): boolean =>
  !target.blueprintChips && dropBlueprintChips(insert, blueprints).dropped > 0;

/**
 * Replace every match in one pass.
 *
 * Within a field, matches splice back to front so earlier offsets stay valid. Across fields, edits are
 * folded onto one copy of their record and committed once — every updater replaces the whole object, so
 * two fields of one entity written separately would each undo the other.
 *
 * In placeholder mode `insertFor` returns null for a field that can't render a chip; those are left
 * untouched and counted, rather than filled with a token that would only ever show as literal text.
 */
export function replaceAll(
  matches: SearchMatch[],
  insertFor: (target: SearchTarget) => string | null,
  /** Each field this pass rewrote, with its new text. A rename offer reads which names moved from here. */
  onWrite?: (target: SearchTarget, next: string) => void,
): ReplaceSummary {
  const byTarget = new Map<SearchTarget, SearchMatch[]>();
  const summary: ReplaceSummary = { replaced: 0, fields: 0, skipped: 0, skippedFields: [], chips: 0, refused: 0, brokeScript: 0 };
  for (const match of matches) {
    if (match.chip) {
      summary.chips += 1;
      continue;
    }
    const list = byTarget.get(match.target);
    if (list) list.push(match);
    else byTarget.set(match.target, [match]);
  }

  const drafts = new Map<string, { record: SearchRecord; commit: (record: SearchRecord) => void }>();
  const written = new Map<string, string>();
  for (const [target, hits] of byTarget) {
    if (insertFor(target) === null) {
      summary.skipped += hits.length;
      summary.skippedFields.push(`${target.itemLabel} · ${target.fieldLabel}`);
      continue;
    }
    let next = target.value;
    for (const hit of [...hits].sort((a, b) => b.start - a.start)) {
      // Asked per occurrence, not once: a chip's placement id keys its Unique roll and can never be shared.
      next = spliceText(next, hit.start, hit.end, insertFor(target) ?? '');
    }
    if (target.refuses?.(next, written)) {
      if (target.script) summary.brokeScript += hits.length;
      else summary.refused += hits.length;
      continue;
    }
    written.set(writtenKey(target.itemKey, target.fieldKey), next);
    const draft = drafts.get(target.itemKey) ?? { record: target.record, commit: target.commit };
    drafts.set(target.itemKey, { ...draft, record: target.applyTo(draft.record, next) });
    summary.replaced += hits.length;
    summary.fields += 1;
    onWrite?.(target, next);
  }
  for (const { record, commit } of drafts.values()) commit(record);
  return summary;
}
