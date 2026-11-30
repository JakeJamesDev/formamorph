/**
 * The Test Bench's rule engine: one pure pass over an authored world producing the findings the Issues
 * instrument lists. A rule is data — id, severity, owning editor section, and a `check` — so the same set
 * can be run whole (Issues) or filtered to a subset (Triggers) without a second implementation.
 *
 * Everything here is pure: no React, no storage, no world mutation. A rule diagnoses; where the repair is
 * unambiguous it also carries a `fix`, which returns a new world rather than editing the one it was given.
 */
import type { OpeningKey } from '@/lib/drawnOpening';
import {
  collectPlaceholderPlacements, decodePlaceholderToken, describePlaceholders, encodePlaceholderToken,
  hasPlaceholders, lonePlaceholderToken, parsePlaceholderText, placeholderChildren, placeholderIsChoice,
  placeholderKindNoun, placeholderWeight, pinText, relinkedPin,
  resolvePlaceholders, SHARED_PATH_SEP,
  type PlaceholderFinding, type PlaceholderPick, type PlaceholderToken,
} from '@/lib/placeholders';
import { labelPlaceholders, worldPlacementLetters, type PlacementLetters } from '@/lib/placementLetters';
import { connectionLegs, travelEnds } from '@/lib/locationGraph';
import {
  allPinRows, entityPinTies, collectPins, hasDeadValueId, indexPlaceholders, isBlueprintSideSource, pinConflict, pinSourceOwnerId, pinsTargeting,
  valuePinners, type PinEditorWorld, type PinFinding, type PinRow, type PinSourceKind,
} from '@/lib/placeholderPins';
import { copyOf, effectiveCopy } from '@/lib/blueprints';
import { copyNeeds, isUntouchedCopy, type CopyNeed } from '@/lib/blueprintCopies';
import { acceptsBlueprintChips, type ChipField } from '@/lib/blueprintChips';
import { blueprintIds, copyName } from '@/lib/placeholderBlueprints';
import { holdsAsChip, qualifiedPlaceholderName } from '@/lib/placeholderTree';
import {
  allPlaceholders, mapAllPlaceholders, placeholderOwners, withoutPlaceholders, type PlaceholderSlices,
} from '@/lib/placeholderHomes';
import { matchKey } from '@/lib/entityMatch';
import { mediaNameKeys } from '@/lib/codeRenameChains';
import { activeDescriptor } from '@/lib/statContext';
import {
  describeInThresholdUnits, describeThreshold, descriptorSpans, isThresholdOutOfRange, sortedDescriptors,
  statAuthoredStart, statStartValue, thresholdValue, uncoveredSpan, valueThreshold,
} from '@/lib/statDescriptorGeometry';
import { statCodeName } from '@/lib/statCodeNames';
import { filledCodeBoxes, noBoxes, TIMING_LABEL } from '@/lib/statCodeTiming';
import { filledScripts, scriptLabel } from '@/lib/scripts';
import { scanStatLookups, scanStatWrites } from '@/lib/statCodeWriteScan';
import {
  isStatOn, routeTargets, statCodeOwners, traitCodeBoxes, type CodeOwner, type CodeOwners, type TraitRun,
} from '@/lib/statCodeTargets';
import { rowKeyOf, runRowPlace, scriptEntryKey, worldScriptList, type ListedScript, type ScriptTreeWorld } from '@/lib/worldScripts';
import { estimateTokens } from '@/lib/memoryUtils';
import { entityImages, galleryLinks } from '@/lib/entityImages';
import { locationLinks, mapEmbeddedGallery, mapMediaImages } from '@/lib/mediaGallery';
import {
  dataUrlBytes, dataUrlMime, dataUrlRealMime, imageFormatLabel, isConvertibleImage,
  relabelDataUrl, sniffDataUrlMime,
} from '@/lib/imageBytes';
import { formatBytes, type ImageCap } from '@/lib/imageOptim';
import { worldImageItems, type MediaItem } from '@/lib/mediaIndex';
import { clamp } from '@/lib/utils';
import { withoutRoutinePlace } from '@/lib/entityKind';
import { namedPlacesOf, presenceIn, unreachedRowPlaces, withMembership, type PlacesWorld } from '@/lib/entityPlaces';
import { entityTexts } from '@/lib/entityTexts';
import { itemTexts } from '@/lib/itemTexts';
import { overviewTexts } from '@/lib/overviewTexts';
import {
  broughtIds, canBePlayer, editorGateInput, linksInTreeOrder, originalOf, resolveOwners, type GlobalTree, type Owner,
  type OwnerWorld,
} from '@/lib/owners';
import { partOf, playedEntityIds, scopedEntries, scopeKey, type OwnerId } from '@/lib/scope';
import {
  NO_ACTIVE, activeOf, alwaysOnOverMax, gateTrees, gateTreeOf, complementary, deadRows, gateOf, gateStates, globalItems, groupPickState, neverUnlockable, sameRequirement, settleDefaults,
  unstableCycles, ruleStates, type RowState, type GateScopeTree, type GateInput, type GateOwner, type GateState, type GateStat, type GateStatSet, type GateStates, type GateStats, type GateTraitRef,
} from '@/lib/traitGates';
import { startingGateStats } from '@/lib/gateStats';
import { locationRuleStates } from '@/lib/imageVisibility';
import { mediaEntry } from '@/lib/mediaList';
import { allowedWeatherKinds, weatherChanges, WEATHER_LABELS } from '@/lib/weather';
import { setupStatsOf } from '@/lib/setupGateStats';
import { ruleText, rowText } from '@/lib/traitGateLine';
import { conditionsOf } from '@/lib/requirementRows';
import { isAlwaysOn } from '@/lib/traitEffects';
import { blueprintItemIds, offeredWorldTraits, statRows, statRowSide, type StatRow } from '@/lib/traitTree';
import { globalStatsOf, resolvedEntityStats } from '@/lib/statLinks';
import { traitStatRows } from '@/lib/traitRows';
import type {
  DictionaryEntry, Entity, GalleryImage, GalleryLink, GameLocation, PersonaRef, Placeholder, PlaceholderPin, PlaceholderValue, Script, Stat, StatDescriptor,
  StatRequirement, Trait, TraitGroup, TraitLink, TraitRequirement, TraitRequirementRow, World, Opening, WeatherKind, WeatherRequirement,
  LayeredMediaEntry, LayerVariant, MediaLayer,
} from '@/types';

/**
 * The world a rule reads — the editor's live payload, which carries no record id or version.
 *
 * Every collection on it is read through `?? []`, and every field of one that the types call required.
 * World JSON is hand-editable and arrives from third-party tools, so a "required" array can simply be
 * absent; the pass runs inside the editor's render, where one throw is a blank screen rather than a
 * finding. A rule diagnoses a malformed world — it never trips over one.
 */
export type RuleWorld = Omit<World, 'id' | 'version'>;

/** Error: cannot work. Warning: works, but very likely not what was meant. Info: consistency only. */
export type Severity = 'error' | 'warning' | 'info';

/** Severity order for display: the broken things first, wherever in the world they live. */
export const SEVERITIES: readonly Severity[] = ['error', 'warning', 'info'] as const;

/** The editor tab that owns a finding's items — where Open navigates to. */
export type FindingSection =
  | 'overview' | 'stats' | 'entities' | 'items' | 'effects' | 'locations' | 'traits' | 'dictionary' | 'placeholders' | 'scripts' | 'tools' | 'media' | 'options';

/** One item a finding names, labeled as the editor's own lists label it. */
export interface FindingItem {
  id: string;
  name: string;
  /** Overrides the rule's section for this item — for a rule whose items live on different editor tabs. */
  section?: FindingSection;
}

/** One instance of a rule firing, naming the items it is about. */
export interface Finding {
  ruleId: string;
  severity: Severity;
  section: FindingSection;
  /** The problem in one line, naming this instance's items. */
  message: string;
  items: FindingItem[];
}

/** What a finding's row needs from whatever raised it, with no way of raising it. Split out because not
 *  everything the Issues list shows can run in the live pass — the script execution check spins a VM. */
export interface RuleHead {
  id: string;
  severity: Severity;
  section: FindingSection;
  /** Part of the matching-related subset Triggers surfaces inline beside the rows it is about. Marks a rule
   *  about what text detects what — never a rule about structure, which has no place in the tracer. */
  matching?: boolean;
  /** Acting on this rule needs a field or tab Simple mode hides, so Simple folds it into a count rather than
   *  listing a problem about something the author cannot see, let alone offering to fix it. */
  advanced?: boolean;
  /** Headline for the collapsed row when this rule fired `count` times. */
  summary(count: number): string;
  /**
   * The world with every unambiguous instance of this rule repaired — present only where the repair
   * needs no authorial judgment. It re-derives what to repair from the world it is handed, so applying
   * it twice equals applying it once, and it returns the world untouched when there is nothing to do.
   */
  fix?(world: RuleWorld): RuleWorld;
  /** The repair exists but can't be a `fix`: it decodes and re-encodes images, so it is async and lives in
   *  the Bench hook. The row still carries a Fix button; only what fulfills it differs. */
  asyncFix?: boolean;
}

export interface Rule extends RuleHead {
  check(world: RuleWorld): Finding[];
}

const quote = (text: string) => `“${text}”`;

/** The owner a world script's fallback name reads (Q6). */
export const WORLD_SCRIPT_OWNER = 'World';

/** A script as a finding names it: by its name, its timing and its home; unnamed, by its home and timing (Q6, Q49).
 *  A null home is the world. `of` names the entity that holds the home, as ` of “Mira”`. */
export const scriptRef = (script: Pick<Script, 'name' | 'timing'>, home: string | null, of = ''): string => {
  const name = script.name?.trim();
  const timing = TIMING_LABEL[script.timing];
  if (!name) return `${quote(`${home ?? WORLD_SCRIPT_OWNER} · ${timing}`)}${of}`;
  return `${quote(name)} (${timing}) on ${home === null ? 'the world' : quote(home)}${of}`;
};

/** A finding for `rule` — the boilerplate trio copied from the rule itself. */
export const finding = (rule: RuleHead, message: string, items: FindingItem[]): Finding => ({
  ruleId: rule.id, severity: rule.severity, section: rule.section, message, items,
});

/** A finding about one script, filed under the section that holds it. */
export const scriptFinding = (rule: RuleHead, message: string, item: FindingItem): Finding => ({
  ...finding(rule, message, [item]), section: item.section ?? rule.section,
});

/** `list` with `fn` applied, or `list` itself when nothing changed — an untouched slice keeping its identity
 *  is what lets a fix be written back as only the parts it actually rebuilt. */
const mapChanged = <T>(list: T[], fn: (item: T) => T): T[] => {
  let changed = false;
  const next = list.map((item) => {
    const mapped = fn(item);
    if (mapped !== item) changed = true;
    return mapped;
  });
  return changed ? next : list;
};

/** `world` carrying `value` for `key`, or `world` itself when that slice is the one it already had. An
 *  empty result for an absent slice is also "nothing rebuilt" — writing `[]` back would backfill the
 *  author's world with an array they never wrote. */
const withSlice = <K extends keyof RuleWorld>(world: RuleWorld, key: K, value: RuleWorld[K]): RuleWorld =>
  value === world[key] || (world[key] === undefined && Array.isArray(value) && value.length === 0)
    ? world : { ...world, [key]: value };

/** `world` carrying the three placeholder-bearing slices, each through `withSlice`. */
const withPlaceholderSlices = (world: RuleWorld, next: PlaceholderSlices): RuleWorld =>
  withSlice(withSlice(withSlice(world, 'placeholders', next.placeholders), 'entities', next.entities), 'dictionaries', next.dictionaries);

/** The world with `fn` applied to every placeholder, whichever list holds it — the world's own, an
 *  entity's or a book's — so a fix repairs exactly what its check reported. */
const withMappedPlaceholders = (world: RuleWorld, fn: (ph: Placeholder) => Placeholder): RuleWorld =>
  withPlaceholderSlices(world, mapAllPlaceholders(world, fn));

/** The world with the given placeholders removed from whichever list holds them. */
const withoutDeadPlaceholders = (world: RuleWorld, ids: ReadonlySet<string>): RuleWorld =>
  withPlaceholderSlices(world, withoutPlaceholders(world, ids));

/** "a, b and c" — how a finding names the handful of items it covers. */
const listNames = (names: string[]): string =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** The world's placement letters, walked once per world object: a pass names dozens of items, and every
 *  one reads its chips through this. */
const lettersByWorld = new WeakMap<RuleWorld, PlacementLetters>();
const lettersOf = (world: RuleWorld): PlacementLetters => {
  let letters = lettersByWorld.get(world);
  if (!letters) {
    letters = worldPlacementLetters(world);
    lettersByWorld.set(world, letters);
  }
  return letters;
};

/** An entity as a finding names it: chips by their placement labels, so the row reads like the editor's
 *  own list. */
const asItem = (entity: Entity, world: RuleWorld): FindingItem => ({
  id: entity.id,
  name: labelPlaceholders(entity.name ?? '', allPlaceholders(world), { letters: lettersOf(world) }) || 'Untitled',
});

/** An entity's written forms — its name and aliases, chips resolved, blanks dropped. */
const writtenForms = (entity: Entity, world: RuleWorld): string[] =>
  [entity.name, ...(entity.aliases ?? [])]
    .map((text) => describePlaceholders(text ?? '', allPlaceholders(world)).trim())
    .filter(Boolean);

const aliasesOf = (entity: Entity, world: RuleWorld): string[] =>
  (entity.aliases ?? []).map((a) => describePlaceholders(a ?? '', allPlaceholders(world)).trim()).filter(Boolean);

// An alias phrase led by an article. Alias matching is case-sensitive, so "the visitor" misses every
// sentence-initial "The visitor" and vice versa — the article is the whole defect.
const LEADING_ARTICLE = /^(?:the|an|a)\s+\S/i;
const ARTICLE_PREFIX = /^(?:the|an|a)\s+/i;

/** `aliases` with each leading article dropped. A strip can produce a form the entity already carries —
 *  "the visitor" beside "visitor" — so one of that pair goes; an alias the strip never touched is left
 *  exactly as written, duplicates included, since it is no part of this finding. */
const withoutArticles = (aliases: string[]): string[] => {
  const next: string[] = [];
  const stripped = new Set<string>();
  for (const alias of aliases) {
    // The article has to be in the raw text to be removable: one arriving from a chip's value has nothing
    // here to strip, so it stays for the author to resolve.
    const trimmed = alias.trim();
    if (!LEADING_ARTICLE.test(trimmed)) {
      if (!stripped.has(alias)) next.push(alias);
      continue;
    }
    const bare = trimmed.replace(ARTICLE_PREFIX, '');
    if (stripped.has(bare) || next.includes(bare)) continue;
    stripped.add(bare);
    next.push(bare);
  }
  return next;
};

const sameAliases = (a: string[], b: string[]): boolean =>
  a.length === b.length && a.every((text, i) => text === b[i]);

const aliasLeadingArticle: Rule = {
  id: 'alias-leading-article',
  severity: 'warning',
  section: 'entities',
  matching: true,
  advanced: true,
  summary: (count) =>
    `${count} aliases begin with an article. Alias matching is case-sensitive, so they miss wherever a sentence capitalizes them differently.`,
  check: (world) => (world.entities ?? []).flatMap((entity) =>
    aliasesOf(entity, world)
      .filter((alias) => LEADING_ARTICLE.test(alias))
      .map((alias) => finding(
        aliasLeadingArticle,
        `Alias ${quote(alias)} begins with an article. Alias matching is case-sensitive, so it misses wherever a sentence capitalizes it differently.`,
        [asItem(entity, world)],
      )),
  ),
  fix: (world) => withSlice(world, 'entities', mapChanged(world.entities ?? [], (entity) => {
    const aliases = entity.aliases;
    if (!aliases?.length) return entity;
    const next = withoutArticles(aliases);
    return sameAliases(next, aliases) ? entity : { ...entity, aliases: next };
  })),
};

const entityMatchCollision: Rule = {
  id: 'entity-match-collision',
  severity: 'warning',
  section: 'entities',
  matching: true,
  summary: (count) =>
    `${count} written forms match more than one entity, so one mention detects all of them`,
  check: (world) => {
    // One bucket per piece of text the matcher can see, holding every entity that lays claim to it.
    const claims = new Map<string, { text: string; entities: Entity[] }>();
    for (const entity of world.entities ?? []) {
      const seen = new Set<string>();
      for (const form of writtenForms(entity, world)) {
        const key = matchKey(form);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const bucket = claims.get(key) ?? { text: form, entities: [] };
        bucket.entities.push(entity);
        claims.set(key, bucket);
      }
    }
    return [...claims.values()]
      .filter((bucket) => bucket.entities.length > 1)
      .map((bucket) => {
        const items = bucket.entities.map((e) => asItem(e, world));
        return finding(
          entityMatchCollision,
          `${quote(bucket.text)} matches ${listNames(items.map((i) => i.name))}, so a mention of ${items.length > 2 ? 'any one detects them all' : 'either detects both'}`,
          items,
        );
      });
  },
};

/**
 * Whether an entity's own name already matches everywhere `alias` does, so the alias buys nothing. Same
 * text to `matchKey` is not enough: a single-word name only matches capitalized, while aliases match
 * case-sensitively, so a lowercase alias of a one-word name is the author's cover for lowercase prose.
 * A multi-word name matches case-insensitively and so covers every casing of itself.
 */
const nameCoversAlias = (name: string, alias: string): boolean => {
  const trimmed = name.trim();
  if (!trimmed || matchKey(alias) !== matchKey(trimmed)) return false;
  return /\s/.test(trimmed) || /[A-Z]/.test(alias.trim().charAt(0));
};

const aliasSelfDuplicate: Rule = {
  id: 'alias-self-duplicate',
  severity: 'info',
  section: 'entities',
  matching: true,
  advanced: true,
  summary: (count) => `${count} aliases repeat their own entity’s name, which already matches on its own`,
  check: (world) => (world.entities ?? []).flatMap((entity) => {
    const name = describePlaceholders(entity.name ?? '', allPlaceholders(world));
    return aliasesOf(entity, world)
      // An articled alias of an articled name is the article rule's: its fix strips to a bare form the
      // name can't match on its own, where deleting the alias would drop that coverage.
      .filter((alias) => !LEADING_ARTICLE.test(alias))
      .filter((alias) => nameCoversAlias(name, alias))
      .map((alias) => finding(
        aliasSelfDuplicate,
        `Alias ${quote(alias)} repeats its own entity’s name, which already matches on its own`,
        [asItem(entity, world)],
      ));
  }),
  fix: (world) => withSlice(world, 'entities', mapChanged(world.entities ?? [], (entity) => {
    const name = describePlaceholders(entity.name ?? '', allPlaceholders(world));
    const aliases = entity.aliases;
    if (!aliases?.length) return entity;
    const next = aliases.filter((alias) => {
      const text = describePlaceholders(alias ?? '', allPlaceholders(world)).trim();
      return LEADING_ARTICLE.test(text) || !nameCoversAlias(name, text);
    });
    return next.length === aliases.length ? entity : { ...entity, aliases: next };
  })),
};

/** Authored text as a finding names it: chips by their placement labels, blank as Untitled. */
const labelOf = (text: string | undefined, world: RuleWorld): string =>
  labelPlaceholders(text ?? '', allPlaceholders(world), { letters: lettersOf(world) }).trim() || 'Untitled';

/** The world's traits, then every trait an entity owns. */
const everyTrait = (world: RuleWorld): Trait[] => [
  ...(world.traits ?? []), ...(world.entities ?? []).flatMap((e) => e.traits ?? []),
];

/** The world's trait groups, then every group an entity owns. */
const everyTraitGroup = (world: RuleWorld): TraitGroup[] => [
  ...(world.traitGroups ?? []), ...(world.entities ?? []).flatMap((e) => e.traitGroups ?? []),
];

/** The traits whose stat effects can reach the player: the world's, and the ones persona entities own. */
const statTraits = (world: RuleWorld): Trait[] => [
  ...(world.traits ?? []), ...(world.entities ?? []).filter(canBePlayer).flatMap((e) => e.traits ?? []),
];

/** A non-entity item, chips labeled like the editor's own lists label them. */
const namedItem = (id: string, name: string | undefined, world: RuleWorld, section?: FindingSection): FindingItem => ({
  id,
  name: labelOf(name, world),
  ...(section ? { section } : {}),
});

/**
 * A placeholder as a finding names it: bare at the top level, a copy as `Owner.Blueprint`, and qualified
 * with `›` under an owner, so a
 * world carrying three rows called `Hair` says which Hair. The item keeps the placeholder's own id, so Open
 * still goes on the row rather than on whatever owns it.
 */
const placeholderItem = (id: string, world: RuleWorld, section?: FindingSection): FindingItem => {
  const copy = copiesOf(world).get(id);
  if (copy) return { ...copyItem(copy, world), ...(section ? { section } : {}) };
  return namedItem(id, qualifiedPlaceholderName(allPlaceholders(world), id) ?? undefined, world, section);
};

/** An entry as its list labels it: the free name, else the first keyword. */
const entryItem = (entry: DictionaryEntry, world: RuleWorld): FindingItem =>
  namedItem(entry.id, entry.name || entry.key?.[0], world);

/** Every entry in every book — definition checks apply whether or not a book is currently enabled. */
const allEntries = (world: RuleWorld): DictionaryEntry[] =>
  (world.dictionaries ?? []).flatMap((book) => book.entries ?? []);

const primaryKeys = (entry: DictionaryEntry): string[] => (entry.key ?? []).filter(Boolean);
const secondaryKeys = (entry: DictionaryEntry): string[] => (entry.secondaryKeys ?? []).filter(Boolean);

// ── Reference integrity: everything that points at nothing ────────────────────────────────────────────────

/**
 * A linked copy whose stored connection names something this world has since deleted. The copy still plays;
 * what breaks is the next update from its source, which would resolve that reference to a new placeholder
 * of its own instead of the one the author meant. Save Connections, in the selected copy's menu, is the
 * repair — it needs the author to say what the reference means now, so no `fix` can replace it.
 */
const linkConnectionBroken: Rule = {
  id: 'link-connection-broken',
  severity: 'warning',
  section: 'entities',
  summary: (count) => `${count} linked copies are connected to things this world no longer has`,
  check: (world) => {
    const known = new Set([
      ...allPlaceholders(world).map((p) => p.id),
      ...(world.locations ?? []).map((l) => l.id),
    ]);
    const copies = [
      ...(world.entities ?? []).map((e) => ({ link: e.link, item: asItem(e, world) })),
      ...(world.dictionaries ?? []).map((b) => ({
        link: b.link, item: namedItem(b.id, b.name, world, 'dictionary' as const),
      })),
    ];
    return copies
      .filter(({ link }) => Object.values(link?.connections ?? {}).some((id) => !known.has(id)))
      .map(({ item }) => finding(
        linkConnectionBroken,
        `${quote(item.name)} is connected to something this world no longer has. Use ${quote('Save Connections')} to connect it to an item this world has.`,
        [item],
      ));
  },
};

/** The places an entity names that this world lacks: Starts, rows and Can Also Go, or its membership. */
const routineMissing = (entity: Entity, known: ReadonlySet<string>): string[] =>
  namedPlacesOf(entity).filter((id) => !known.has(id));

const entityLocationOrphan: Rule = {
  id: 'entity-location-orphan',
  severity: 'error',
  section: 'entities',
  summary: (count) => `${count} entities are placed at locations that don’t exist`,
  check: (world) => {
    const known = new Set((world.locations ?? []).map((l) => l.id));
    return (world.entities ?? [])
      .filter((entity) => routineMissing(entity, known).length > 0)
      .map((entity) => {
        const item = asItem(entity, world);
        return finding(entityLocationOrphan, `${quote(item.name)} is placed at a location that doesn’t exist`, [item]);
      });
  },
  fix: (world) => {
    const known = new Set((world.locations ?? []).map((l) => l.id));
    return withSlice(world, 'entities', mapChanged(world.entities ?? [], (entity) => {
      // The editor's location delete runs the same operation; the routine is the only source, so no list is written.
      if (entity.kind) return routineMissing(entity, known).reduce((acc, id) => withoutRoutinePlace(acc, id), entity);
      const placements = namedPlacesOf(entity);
      const live = placements.filter((id) => known.has(id));
      // Dropping the last placement would leave the entity nowhere, and where it belongs instead is the
      // author's call — so an entity with nothing live left keeps its reference, and its finding.
      if (live.length === placements.length || live.length === 0) return entity;
      return withMembership(entity, live);
    }));
  },
};

const traitToggleMissingStat: Rule = {
  id: 'trait-toggle-missing-stat',
  severity: 'error',
  section: 'traits',
  advanced: true,
  summary: (count) => `${count} trait stat toggles name stats that don’t exist`,
  // An entity's own traits name its own stats, which trait-stat-no-target checks.
  check: (world) => {
    const known = new Set((world.stats ?? []).map((s) => s.id));
    return (world.traits ?? [])
      .filter((trait) => (trait.statToggles ?? []).some((toggle) => !known.has(toggle.statId)))
      .map((trait) => {
        const item = namedItem(trait.id, trait.name, world);
        return finding(traitToggleMissingStat, `${quote(item.name)} toggles a stat that doesn’t exist`, [item]);
      });
  },
};

const itemBecomesMissingItem: Rule = {
  id: 'item-becomes-missing-item',
  severity: 'error',
  section: 'items',
  summary: (count) => `${count} items become an item that doesn’t exist when used up`,
  // An item with no Uses never reads its When Empty.
  check: (world) => {
    const known = new Set((world.items ?? []).map((i) => i.id));
    return (world.items ?? [])
      .filter((i) => i.uses !== undefined && i.whenEmpty?.kind === 'becomes' && !known.has(i.whenEmpty.itemId))
      .map((i) => {
        const item = namedItem(i.id, i.name, world, 'items');
        return finding(itemBecomesMissingItem, `${quote(item.name)} becomes an item that doesn’t exist when used up`, [item]);
      });
  },
};

// ── Placeholder pins, from every source ────────────────────────────────────────────────────────────────────

/** The world as the pin editors read it, so a finding labels a source exactly as its editor does. One per
 *  world object, so every rule shares the pin index cached on it. */
const pinEditorByWorld = new WeakMap<RuleWorld, PinEditorWorld>();
const pinEditorWorld = (world: RuleWorld): PinEditorWorld => {
  let editor = pinEditorByWorld.get(world);
  if (!editor) {
    editor = {
      traits: world.traits ?? [], traitGroups: world.traitGroups ?? [], entities: world.entities ?? [],
      locations: world.locations ?? [], stats: world.stats ?? [], statGroups: world.statGroups ?? [], placeholders: allPlaceholders(world),
      placeholderGroups: world.placeholderGroups ?? [], placeholderOwners: placeholderOwners(world), placementLetters: lettersOf(world),
      options: world.options ?? [],
    };
    pinEditorByWorld.set(world, editor);
  }
  return editor;
};

/** Every pin in the world, walked once per world object — four rules read the same list. A fresh Add
 *  Placeholder Pin row names no placeholder yet, so it is an edit in progress rather than a pin to check. */
const pinRowsByWorld = new WeakMap<RuleWorld, PinRow[]>();
const pinRowsOf = (world: RuleWorld): PinRow[] => {
  let rows = pinRowsByWorld.get(world);
  if (!rows) {
    rows = allPinRows(pinEditorWorld(world)).filter((row) => row.pin.placeholderId);
    pinRowsByWorld.set(world, rows);
  }
  return rows;
};

/** Which tab a pin source's finding item opens on, and whether the item reads by the source's own name or
 *  by the label every pin surface gives the row. One row per kind, beside the source table's own. */
const PIN_SOURCE_TABS: Record<PinSourceKind, { section: FindingSection; byLabel?: boolean }> = {
  trait: { section: 'traits' },
  location: { section: 'locations' },
  descriptor: { section: 'stats', byLabel: true },
  value: { section: 'placeholders', byLabel: true },
  option: { section: 'options', byLabel: true },
};

/** A pin's source as a finding item: the trait or location by its name, a band or a value by the label
 *  every pin surface gives it, each opening on the tab that holds the source. */
const pinSourceItem = (row: PinRow, world: RuleWorld): FindingItem => {
  // An entity's own band opens on that entity.
  if (row.source.kind === 'descriptor' && row.source.ownerId) return { id: row.source.ownerId, name: row.label, section: 'entities' };
  const { section, byLabel } = PIN_SOURCE_TABS[row.source.kind];
  const id = pinSourceOwnerId(row.source);
  return byLabel ? { id, name: row.label, section } : namedItem(id, row.name, world, section);
};

const placeholderPinBroken: Rule = {
  id: 'placeholder-pin-broken',
  severity: 'error',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} placeholder pins name a placeholder that doesn’t exist`,
  // Only the placeholder has to exist. Pinning a value its list doesn't carry is the feature — a source
  // forcing a shade nobody else rolls — and play applies it verbatim.
  check: (world) => {
    const known = new Set(allPlaceholders(world).map((p) => p.id));
    return pinRowsOf(world)
      .filter((row) => !known.has(row.pin.placeholderId))
      .map((row) => finding(
        placeholderPinBroken, `${quote(row.label)} pins a placeholder that doesn’t exist`, [pinSourceItem(row, world)],
      ));
  },
};

/** A record's pin list under `field` rewritten by `fn`; the record itself when no pin changed. */
const withMappedPinList = <T extends { [P in K]?: PlaceholderPin[] }, K extends 'placeholderPins' | 'pins'>(
  record: T, field: K, fn: (pin: PlaceholderPin) => PlaceholderPin,
): T => {
  const pins = record[field];
  if (!pins?.length) return record;
  const next = mapChanged(pins, fn);
  return next === pins ? record : { ...record, [field]: next };
};

/** The world with `fn` applied to every pin on every source, only the records holding a changed pin
 *  rebuilt — so a fix over pins repairs exactly the rows its check reported. */
const withMappedPins = (world: RuleWorld, fn: (pin: PlaceholderPin) => PlaceholderPin): RuleWorld => {
  const traits = mapChanged(world.traits ?? [], (t) => withMappedPinList(t, 'placeholderPins', fn));
  const locations = mapChanged(world.locations ?? [], (l) => withMappedPinList(l, 'placeholderPins', fn));
  const bandsOf = (list: Stat[]) => mapChanged(list, (s) => {
    if (!s.descriptors?.length) return s;
    const descriptors = mapChanged(s.descriptors, (d) => withMappedPinList(d, 'placeholderPins', fn));
    return descriptors === s.descriptors ? s : { ...s, descriptors };
  });
  const stats = bandsOf(world.stats ?? []);
  const withValues = withMappedPlaceholders(world, (ph) => {
    if (!ph.values?.length) return ph;
    const values = mapChanged(ph.values, (v) => withMappedPinList(v, 'pins', fn));
    return values === ph.values ? ph : { ...ph, values };
  });
  const entities = mapChanged(withValues.entities ?? [], (e) => {
    const own = e.stats?.length ? bandsOf(e.stats) : e.stats;
    return own === e.stats ? e : { ...e, stats: own };
  });
  return withSlice(withSlice(withSlice(withSlice(withValues, 'traits', traits), 'locations', locations), 'stats', stats), 'entities', entities);
};

const placeholderPinUnknownValue: Rule = {
  id: 'placeholder-pin-unknown-value',
  severity: 'warning',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} placeholder pins name a value their placeholder no longer has`,
  check: (world) => {
    const placeholders = allPlaceholders(world);
    const byId = indexPlaceholders(placeholders);
    return pinRowsOf(world)
      .filter((row) => deadPinTarget(row.pin, byId))
      .map((row) => {
        const target = placeholderItem(row.pin.placeholderId, world);
        const applies = row.pin.value
          ? `${quote(describePlaceholders(row.pin.value, placeholders))} applies as written`
          : 'the pin is ignored';
        return finding(
          placeholderPinUnknownValue,
          `${quote(row.label)} pins ${quote(target.name)} to a value it no longer has, so ${applies}`,
          [pinSourceItem(row, world), target],
        );
      });
  },
  fix: (world) => {
    const byId = indexPlaceholders(allPlaceholders(world));
    return withMappedPins(world, (pin) => {
      const ph = deadPinTarget(pin, byId);
      return ph ? relinkedPin(pin, ph) : pin;
    });
  },
};

/** The placeholder a pin reads, a copy read over its blueprint, when the pin names a value it lacks. A value
 *  the copy removed is the copy rule's. */
const deadPinTarget = (pin: PlaceholderPin, byId: ReadonlyMap<string, Placeholder>): Placeholder | undefined => {
  const stored = byId.get(pin.placeholderId);
  if (!stored) return undefined;
  const blueprint = stored.blueprintId ? byId.get(stored.blueprintId) : undefined;
  const target = blueprint ? effectiveCopy(stored, blueprint) : stored;
  return hasDeadValueId(pin, target) && !stored.valueOverrides?.[pin.valueId!]?.removed ? target : undefined;
};

const placeholderPinConflict: Rule = {
  id: 'placeholder-pin-conflict',
  severity: 'info',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} placeholders are pinned by more than one source that can apply at once`,
  // The editors' own conflict note decides who competes: pins that can never apply together (two
  // locations, two bands of one stat, two values of one Wildcard, exclusive trait siblings) are no contest,
  // and pins forcing the same text disagree about nothing.
  check: (world) => {
    const editor = pinEditorWorld(world);
    const byId = indexPlaceholders(editor.placeholders);
    const targets = [...new Set(pinRowsOf(world).map((row) => row.pin.placeholderId))].filter((id) => byId.has(id));
    return targets.flatMap((id) => {
      const contested = pinsTargeting(editor, id)
        .map((row) => ({ row, conflict: pinConflict(editor, id, row.source) }))
        .filter((entry) => entry.conflict !== null);
      const texts = new Set(contested.map((entry) => pinText(entry.row.pin, byId)));
      if (contested.length < 2 || texts.size < 2) return [];
      // A row no rival beats is a winner; two exclusive siblings can both be one, each over the same rival.
      const winners = contested.filter((entry) => entry.conflict?.winner === null).map((entry) => quote(entry.row.label));
      const verdict = winners.length === 1
        ? `${winners[0]} wins whenever it applies`
        : `${winners.slice(0, -1).join(', ')} or ${winners[winners.length - 1]} wins, whichever applies`;
      const target = placeholderItem(id, world);
      return [finding(
        placeholderPinConflict,
        `${quote(target.name)} is pinned by ${listNames(contested.map((entry) => quote(entry.row.label)))}, and ${verdict}`,
        [target, ...contested.map((entry) => pinSourceItem(entry.row, world))],
      )];
    });
  },
};

const placeholderPinEntityTie: Rule = {
  id: 'placeholder-pin-entity-tie',
  severity: 'warning',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} placeholders are pinned to different values by more than one entity`,
  check: (world) => {
    const editor = pinEditorWorld(world);
    const byId = indexPlaceholders(editor.placeholders);
    const targets = [...new Set(pinRowsOf(world).map((row) => row.pin.placeholderId))].filter((id) => byId.has(id));
    return targets.flatMap((id) => entityPinTies(editor, id).map((tie) => {
      const target = placeholderItem(id, world);
      return finding(
        placeholderPinEntityTie,
        `${quote(target.name)} is pinned to different values by ${listNames(tie.rows.map((row) => quote(row.label)))}. ${quote(tie.winner.label)} wins when they apply at once${
          tie.unlessPlayed.length ? `, unless the player plays ${tie.unlessPlayed.map((e) => quote(labelOf(e.name, world))).join(' or ')}` : ''}`,
        [target, ...tie.rows.map((row) => pinSourceItem(row, world))],
      );
    }));
  },
};

/** The strongly connected parts of a directed graph that hold a cycle: two or more nodes reaching each
 *  other, or one node reaching itself. Tarjan's walk, nodes in the order `edges` lists them. */
const cyclicComponents = (edges: ReadonlyMap<string, readonly string[]>): string[][] => {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const out: string[][] = [];
  let next = 0;
  const visit = (node: string): void => {
    index.set(node, next);
    low.set(node, next);
    next += 1;
    stack.push(node);
    onStack.add(node);
    for (const to of edges.get(node) ?? []) {
      if (!index.has(to)) {
        visit(to);
        low.set(node, Math.min(low.get(node) ?? 0, low.get(to) ?? 0));
      } else if (onStack.has(to)) {
        low.set(node, Math.min(low.get(node) ?? 0, index.get(to) ?? 0));
      }
    }
    if (low.get(node) !== index.get(node)) return;
    const members: string[] = [];
    for (;;) {
      const popped = stack.pop() as string;
      onStack.delete(popped);
      members.push(popped);
      if (popped === node) break;
    }
    if (members.length > 1 || (edges.get(node) ?? []).includes(node)) out.push(members.reverse());
  };
  for (const node of edges.keys()) if (!index.has(node)) visit(node);
  return out;
};

/** Every way `choices` can roll, in value order, at most `cap` of them: the placeholders read as their
 *  texts, one combination per record. One empty record when there is nothing to roll. */
const rollCombos = (choices: readonly Placeholder[], cap: number): Array<Record<string, string>> => {
  const out: Array<Record<string, string>> = [];
  const pick = new Array<number>(choices.length).fill(0);
  for (;;) {
    out.push(Object.fromEntries(choices.map((ph, i) => [ph.id, ph.values[pick[i]].text])));
    if (out.length >= cap) return out;
    let i = choices.length - 1;
    while (i >= 0 && pick[i] === choices[i].values.length - 1) {
      pick[i] = 0;
      i -= 1;
    }
    if (i < 0) return out;
    pick[i] += 1;
  }
};

/** How many roll combinations one loop of value-pinning placeholders is probed under, at most. Four
 *  eight-value Wildcards pinning each other is the ceiling; a bigger loop is probed in value order up to it. */
const CYCLE_PROBE_CAP = 4096;

const placeholderPinCycle: Rule = {
  id: 'placeholder-pin-cycle',
  severity: 'error',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} sets of value pins overwrite each other in a loop`,
  // The game's own collector decides: each loop of placeholders whose values pin each other is settled
  // under every roll it can start from, and the first roll that never settles is the finding. Pins from
  // traits, locations and bands only fix a value in place, so they are left out — they can end a loop,
  // never start one.
  check: (world) => {
    const placeholders = allPlaceholders(world);
    const byId = indexPlaceholders(placeholders);
    const pinnerIds = new Set(valuePinners(placeholders).map((p) => p.id));
    const edges = new Map([...pinnerIds].map((id) => [id, [...new Set(
      (byId.get(id)?.values ?? []).flatMap((v) => (v.pins ?? []).map((pin) => pin.placeholderId).filter((to) => pinnerIds.has(to))),
    )]]));
    const name = (id: string) => placeholderItem(id, world).name;
    const readAs = (state: Record<string, string>, ids: string[]) =>
      ids.map((id) => `${name(id)} = ${describePlaceholders(state[id] ?? '', placeholders) || '(nothing)'}`).join(', ');
    const reported = new Set<string>();
    return cyclicComponents(edges).flatMap((members) => {
      const choices = members.map((id) => byId.get(id) as Placeholder).filter((p) => placeholderIsChoice(p) && p.values.length >= 2);
      for (const rolled of rollCombos(choices, CYCLE_PROBE_CAP)) {
        let hit: PinFinding | undefined;
        collectPins({ traits: [], placeholders, rolls: { world: rolled, unique: {} }, onFinding: (f) => { hit ??= f; } });
        if (!hit) continue;
        const ids = hit.placeholderIds;
        if (reported.has(ids.join('|'))) return [];
        reported.add(ids.join('|'));
        const start = readAs(rolled, ids.filter((id) => id in rolled));
        return [finding(
          placeholderPinCycle,
          `${listNames(ids.map((id) => quote(name(id))))} pin each other in a loop: ${start ? `rolled ${start}, they` : 'they'} resolve to ${hit.loop.map((s) => readAs(s, ids)).join(', then ')}, and repeat`,
          ids.map((id) => placeholderItem(id, world)),
        )];
      }
      return [];
    });
  },
};

/** True when `pin` holds the placeholder whose value carries it. */
const isSelfPin = (pin: PlaceholderPin, ph: Placeholder): boolean => pin.placeholderId === ph.id;

const placeholderPinSelf: Rule = {
  id: 'placeholder-pin-self',
  severity: 'error',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} placeholder values pin the placeholder they belong to`,
  // Direct self-pin only. A value pinning a placeholder that pins back is a loop, which the cycle rule
  // reports in the terms that loop needs.
  check: (world) => {
    return pinRowsOf(world)
      .filter((row) => row.source.kind === 'value' && row.source.placeholderId === row.pin.placeholderId)
      .map((row) => {
        const target = placeholderItem(row.pin.placeholderId, world);
        return finding(
          placeholderPinSelf,
          `${quote(row.label)} pins ${quote(target.name)}, the placeholder that value belongs to. A value can’t pin its own placeholder, so the pin is ignored.`,
          [target],
        );
      });
  },
  fix: (world) => withMappedPlaceholders(world, (ph) => {
    if (!ph.values?.length) return ph;
    const values = mapChanged(ph.values, (v) => {
      if (!v.pins?.some((pin) => isSelfPin(pin, ph))) return v;
      const pins = v.pins.filter((pin) => !isSelfPin(pin, ph));
      const { pins: _drop, ...rest } = v;
      return pins.length ? { ...rest, pins } : rest;
    });
    return values === ph.values ? ph : { ...ph, values };
  }),
};

/** One owner of chip-bearing text: the finding item it maps to, and every field of it chips resolve in.
 *  The field list mirrors the gameplay priming pass (PlaceholderSessionContext) — the ground truth for
 *  where a chip actually works. */
interface ChipOwner {
  item: FindingItem;
  texts: Array<string | undefined>;
}

/** A location by id, as its tree row names it. */
const locationLabel = (id: string, world: RuleWorld): string =>
  labelOf(world.locations?.find((l) => l.id === id)?.name, world);

const chipOwners = (world: RuleWorld): ChipOwner[] => [
  {
    item: { id: 'overview', name: world.worldOverview?.name || 'Overview', section: 'overview' },
    texts: overviewTexts(world.worldOverview),
  },
  ...(world.entities ?? []).map((e) => ({
    item: { ...asItem(e, world), section: 'entities' as const },
    texts: entityTexts(e),
  })),
  ...(world.items ?? []).map((i) => ({
    item: namedItem(i.id, i.name, world, 'items'),
    texts: itemTexts(i),
  })),
  ...(world.locations ?? []).map((l) => ({
    item: namedItem(l.id, l.name, world, 'locations'),
    texts: [l.name, l.playerDescription, l.aiDescription, l.aiSummary, l.description, l.imageTags],
  })),
  // Each leg is filed under the location it leaves, whose panel shows that box first.
  ...(world.connections ?? []).flatMap((c) => connectionLegs(c).map(({ from, to, leg }) => ({
    item: {
      id: from,
      name: `${locationLabel(from, world)} → ${locationLabel(to, world)} Travel Hint`,
      section: 'locations' as const,
    },
    texts: [leg.hint],
  }))),
  ...allEntries(world).map((entry) => ({
    item: { ...entryItem(entry, world), section: 'dictionary' as const },
    texts: [entry.name, ...(entry.key ?? []), ...(entry.secondaryKeys ?? []), entry.value],
  })),
  ...(world.stats ?? []).map((s) => ({
    item: namedItem(s.id, s.name, world, 'stats'),
    texts: [s.name, s.description, ...(s.descriptors ?? []).map((d) => d.description)],
  })),
  // Play primes an entity's own traits and groups too. A linked trait's text lives on its world original.
  ...everyTrait(world).map((t) => ({
    item: namedItem(t.id, t.name, world, 'traits'),
    texts: [t.name, t.playerDescription, t.aiDescription],
  })),
  ...everyTraitGroup(world).map((g) => ({
    item: namedItem(g.id, g.name, world, 'traits'),
    texts: [g.name, g.playerDescription, g.aiDescription],
  })),
];

/** Every chip-bearing authored field, flat — the same field list the gameplay priming pass rolls across,
 *  exported so the Bench's opening rolls prime exactly the placements a fresh game would. */
export const chipBearingTexts = (world: RuleWorld): string[] =>
  chipOwners(world).flatMap((owner) => owner.texts).filter((text): text is string => !!text);

/** Every placeholder id the chips in `texts` reference, whatever their mode. */
const chipIds = (texts: Array<string | undefined>): Set<string> => {
  const { worldIds, unique } = collectPlaceholderPlacements(texts.filter((t): t is string => !!t));
  const ids = new Set(worldIds);
  for (const placement of unique) ids.add(placement.id);
  return ids;
};

const chipUnknownPlaceholder: Rule = {
  id: 'chip-unknown-placeholder',
  severity: 'error',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} items hold chips of placeholders that don’t exist`,
  check: (world) => {
    const known = new Set(allPlaceholders(world).map((p) => p.id));
    return chipOwners(world)
      .filter((owner) => [...chipIds(owner.texts)].some((id) => !known.has(id)))
      .map((owner) => finding(
        chipUnknownPlaceholder,
        `${quote(owner.item.name)} holds a chip of a placeholder that doesn’t exist`,
        [owner.item],
      ));
  },
};

/** Every text in the world a chip token can sit in — deliberately wider than `chipOwners`, which lists only
 *  the fields the resolver scans. "Never used" has to mean unmentioned *anywhere*, or a chip parked somewhere
 *  that doesn't resolve would read as no mention at all and the placeholder under it would look disposable. */
const allChipTexts = (world: RuleWorld): Array<string | undefined> => [
  ...chipOwners(world).flatMap((owner) => owner.texts),
  // Values are chip-capable, so a structural child is placed by the parent that names it and by nothing
  // else. Reading it as unused would put a delete-it Fix on the parts a whole character is built from.
  ...allPlaceholders(world).flatMap((ph) => (ph.values ?? []).map((v) => v.text)),
  world.worldOverview?.description,
  ...(world.statUpdates ?? []).map((u) => u.prompt),
];

/** The placeholders no chip anywhere references, each with the traits still pinning it. A pin is authored
 *  intent, not a placement — any pin entry counts, empty value included — so the two rules over this list
 *  exactly partition "unplaced", and the delete-fix can never orphan a pin. A blueprint is placed wherever
 *  a copy of it is, and a copy is never listed: it exists because a trait needs it (see lib/blueprintCopies). */
const unplacedPlaceholders = (world: RuleWorld): Array<{ placeholder: Placeholder; pinnedBy: Trait[] }> => {
  const placed = chipIds(allChipTexts(world));
  const all = allPlaceholders(world);
  for (const p of all) if (p.blueprintId && placed.has(p.id)) placed.add(p.blueprintId);
  return all
    .filter((p) => !p.blueprintId && !placed.has(p.id))
    .map((placeholder) => ({
      placeholder,
      pinnedBy: everyTrait(world).filter((t) =>
        (t.placeholderPins ?? []).some((pin) => pin.placeholderId === placeholder.id)),
    }));
};

const placeholderUnused: Rule = {
  id: 'placeholder-unused',
  severity: 'info',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} placeholders are defined but never used`,
  check: (world) => unplacedPlaceholders(world)
    .filter(({ pinnedBy }) => pinnedBy.length === 0)
    .map(({ placeholder }) => {
      const item = placeholderItem(placeholder.id, world);
      return finding(placeholderUnused, `${quote(item.name)} is defined but never used`, [item]);
    }),
  fix: (world) => {
    const dead = new Set(unplacedPlaceholders(world)
      .filter(({ pinnedBy }) => pinnedBy.length === 0)
      .map(({ placeholder }) => placeholder.id));
    if (dead.size === 0) return world;
    return withoutDeadPlaceholders(world, dead);
  },
};

/** The forgot-to-place case: a trait wires a value in, but no text carries the chip, so the pinned value
 *  is never seen. No fix — only the author knows where the chip belongs. */
const placeholderPinnedUnused: Rule = {
  id: 'placeholder-pinned-unused',
  severity: 'warning',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} placeholders are pinned by traits but placed in no text`,
  check: (world) => {
    const flagged = unplacedPlaceholders(world).filter(({ pinnedBy }) => pinnedBy.length > 0);
    // A trait's chip carries every flagged placeholder it pins. The grouped row dedups items by id, so a
    // trait pinning two of them goes beside only the first — the label, not adjacency, says which is whose.
    const flaggedNames = new Map(flagged.map(({ placeholder }) =>
      [placeholder.id, placeholderItem(placeholder.id, world).name]));
    const traitItem = (t: Trait): FindingItem => {
      const pinned = (t.placeholderPins ?? [])
        .map((pin) => flaggedNames.get(pin.placeholderId))
        .filter((name): name is string => name !== undefined);
      const base = namedItem(t.id, t.name, world, 'traits');
      return { ...base, name: `${base.name} (pins ${listNames(pinned.map(quote))})` };
    };
    return flagged.map(({ placeholder, pinnedBy }) => {
      const item = placeholderItem(placeholder.id, world);
      return finding(
        placeholderPinnedUnused,
        `${quote(item.name)} is pinned by ${listNames(pinnedBy.map((t) => namedItem(t.id, t.name, world).name))} but placed in no text, so the pinned value never shows`,
        [item, ...pinnedBy.map(traitItem)],
      );
    });
  },
};

// A stat-name lookup in a script, in either direction: `s.name === "X"` or `"X" === s.name`. Also matches
// `==`/`!=` forms — any comparison against `.name` names a stat.
const NAME_THEN_LITERAL = /\.name\s*[!=]==?\s*(["'`])((?:\\.|(?!\1).)*)\1/g;
const LITERAL_THEN_NAME = /(["'`])((?:\\.|(?!\1).)*)\1\s*[!=]==?\s*[\w$]+(?:\??\.[\w$]+)*\??\.name\b/g;
/** Every stat name a `.name` comparison in code names, unescaped. Template literals with `${}` are dynamic and
 *  skipped — there is no literal name to check. */
const comparedStatNames = (code: string): string[] => [NAME_THEN_LITERAL, LITERAL_THEN_NAME]
  .flatMap((re) => [...code.matchAll(re)].map((m) => m[2]))
  .filter((literal) => literal && !literal.includes('${'))
  .map((literal) => literal.replace(/\\(.)/g, '$1'));

/** Every world stat name a piece of code names, by `.name` comparison or by a lookup in `stats`. */
const statNamesInCode = (code: string): string[] => [
  ...comparedStatNames(code),
  ...scanStatLookups(code).flatMap((lookup) => (lookup.root === 'stats' ? [lookup.stat] : [])),
];

/** The owners a script reaches in this world. */
const codeOwnersOf = (world: RuleWorld): CodeOwners => statCodeOwners({
  stats: world.stats, statGroups: world.statGroups, entities: world.entities, placeholders: allPlaceholders(world),
});

/** `world` as the Scripts tab lists it. */
export const scriptTreeWorldOf = (world: RuleWorld): ScriptTreeWorld => ({
  scripts: world.scripts, stats: world.stats ?? [], statGroups: world.statGroups ?? [], traits: world.traits ?? [],
  traitGroups: world.traitGroups ?? [], entities: world.entities ?? [], placeholders: allPlaceholders(world),
});

/** One script of the world as a finding names it. */
export interface RuleScript {
  listed: ListedScript;
  /** The script by its name or its owner-and-timing fallback, then the entity that holds it (Q22, Q49). */
  ref: string;
  /** The script's display name: its own name, or its home and timing (Q9). */
  label: string;
  /** The row that opens the script's home, on its home's tab. */
  item: FindingItem;
}

/** Every filled script of the world once, from the list every script reader walks. */
export const ruleScripts = (world: RuleWorld, owners: CodeOwners = codeOwnersOf(world)): RuleScript[] => {
  return worldScriptList(scriptTreeWorldOf(world), filledScripts, owners).map((listed): RuleScript => {
    const { box, section } = listed;
    const label = (home: string) => scriptLabel(box, home);
    if (listed.kind === 'world') {
      const worldLabel = label(WORLD_SCRIPT_OWNER);
      return { listed, ref: scriptRef(box, null), label: worldLabel, item: { id: listed.key, name: worldLabel, section } };
    }
    const { box: { entity } } = listed;
    const [id, name] = listed.kind === 'stat' ? [listed.box.stat.id, listed.box.stat.name] : [listed.box.trait.id, listed.box.trait.name];
    const home = labelOf(name, world);
    if (!entity) return { listed, ref: scriptRef(box, home), label: label(home), item: namedItem(id, name, world, section) };
    return {
      listed, ref: scriptRef(box, home, ` of ${quote(labelOf(entity.name, world))}`), label: label(home),
      item: { ...asItem(entity, world), section },
    };
  });
};

/** What a script's `owner` holds where the rules judge it. */
type OwnerReach =
  /** No owner: the sentence says which kind of script has none. */
  | { none: string }
  /** One owner's stats; `blueprint` marks a Blueprint stat's group, which an owner can outgrow. */
  | { stats: ReadonlyMap<string, Stat>; blueprint: boolean }
  /** A Blueprint trait's owners: each entity whose link runs its scripts (Q12). */
  | { linkers: readonly CodeOwner[] };

const ownerReachOf = ({ kind, box }: ListedScript): OwnerReach => {
  if (kind === 'world') return { none: 'a world script has no owner' };
  if (!box.owner) return { none: kind === 'stat' ? 'a global stat has no owner' : 'a global trait has no owner' };
  const blueprint = !box.entity;
  if (kind === 'trait' && blueprint) return { linkers: box.runs.flatMap(({ owner }) => (owner ? [owner] : [])) };
  return { stats: box.owner.byCodeName, blueprint };
};

/** Every unknown stat name in a script, each once per box. `blueprintOwner` marks an `owner.stats` miss in a
 *  Blueprint stat's box, where an owner can hold more than the group. */
const unknownStatMisses = (world: RuleWorld): { label: string; item: FindingItem; miss: string; blueprintOwner: boolean }[] => {
  const owners = codeOwnersOf(world);
  const inWorld = owners.world.byCodeName;
  return ruleScripts(world, owners).flatMap(({ listed, ref: label, item }) => {
    const { code } = listed.box;
    const reach = ownerReachOf(listed);
    const ownerKnows = (name: string) => ('stats' in reach ? reach.stats.has(name)
      : 'linkers' in reach && reach.linkers.some((owner) => owner.byCodeName.has(name)));
    const misses = new Map<string, boolean>();
    const miss = (text: string, blueprintOwner = false) => misses.set(text, blueprintOwner);
    for (const name of comparedStatNames(code)) {
      if (!inWorld.has(name) && !ownerKnows(name)) miss(`looks up the unknown stat name ${quote(name)}`);
    }
    for (const { root, entity = '', stat } of scanStatLookups(code)) {
      const named = quote(stat);
      if (root === 'stats') {
        if (!inWorld.has(stat)) miss(`looks up the unknown stat name ${named}`);
      } else if (root === 'owner') {
        if ('none' in reach) miss(`looks up ${named} on its owner, but ${reach.none}`);
        else if ('linkers' in reach) {
          for (const { entity: linker } of reach.linkers.filter((owner) => !owner.byCodeName.has(stat))) {
            miss(`looks up the stat ${named} on its owner, which ${quote(labelOf(linker?.name, world))} doesn’t have`);
          }
        } else if (reach.stats.has(stat)) continue;
        else if (reach.blueprint) miss(`looks up the stat ${named} on its owner, which its Blueprint group doesn’t have`, true);
        else miss(`looks up the unknown stat name ${named} on its owner`);
      } else if (root === 'persona') {
        if (!owners.playable.some((o) => o.byCodeName.has(stat))) {
          miss(`looks up the stat ${named} on the persona, but no playable entity has it`);
        }
      } else {
        const target = owners.byName.get(entity);
        if (!target) miss(`looks up a stat on the unknown entity name ${quote(entity)}`);
        else if (!target.byCodeName.has(stat)) miss(`looks up the unknown stat name ${named} on ${quote(entity)}`);
      }
    }
    return [...misses].map(([text, blueprintOwner]) => ({ label, item, miss: text, blueprintOwner }));
  });
};

const scriptUnknownStat: Rule = {
  id: 'script-unknown-stat',
  severity: 'error',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} scripts look up unknown stat names`,
  // Code reaches a stat by its code name, which is the same in every playthrough.
  check: (world) => unknownStatMisses(world)
    .filter(({ blueprintOwner }) => !blueprintOwner)
    .map(({ label, item, miss }) => finding(scriptUnknownStat, `${label} ${miss}`, [item])),
};

const scriptUnknownBlueprintOwnerStat: Rule = {
  id: 'script-unknown-blueprint-owner-stat',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} Blueprint stat scripts look up owner stats their Blueprint group doesn’t have`,
  check: (world) => unknownStatMisses(world)
    .filter(({ blueprintOwner }) => blueprintOwner)
    .map(({ label, item, miss }) => finding(scriptUnknownBlueprintOwnerStat, `${label} ${miss}`, [item])),
};

// A literal Body name assigned to the `body` of the persona, the owner or an entity. A computed name is skipped.
const BODY_WRITE = /(?:\b(?:persona|owner)|\bentities(?:\.[\w$]+|\[\s*(?:"[^"]*"|'[^']*')\s*\]))\??\.body\s*=(?!=)\s*(["'`])((?:\\.|(?!\1).)*)\1/g;

/** Every Body name a script assigns to a `body`, unescaped. */
const assignedBodyNames = (code: string): string[] => [...code.matchAll(BODY_WRITE)]
  .map((m) => m[2])
  .filter((literal) => !literal.includes('${'))
  .map((literal) => literal.replace(/\\(.)/g, '$1'));

const scriptUnknownBody: Rule = {
  id: 'script-unknown-body',
  severity: 'error',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} scripts write Body names the world doesn’t have`,
  check: (world) => {
    const known = new Set((world.bodies ?? []).map((body) => body.name));
    return ruleScripts(world).flatMap(({ listed, label, item }) => [...new Set(assignedBodyNames(listed.box.code))]
      .filter((name) => !known.has(name))
      .map((name) => scriptFinding(scriptUnknownBody, `${label} assigns the unknown Body name ${quote(name)}`, item)));
  },
};

const scriptUnknownMedia: Rule = {
  id: 'script-unknown-media',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} scripts name media the world doesn’t have`,
  // Judged on the literals, so a branch no run reaches is read too.
  check: (world) => {
    const known = new Set(Object.values(world.worldOverview?.mediaList ?? {}).map((entry) => entry.name));
    return ruleScripts(world).flatMap(({ listed, label, item }) => [...new Set(mediaNameKeys(listed.box.code).map((key) => key.name))]
      .filter((name) => !known.has(name))
      .map((name) => scriptFinding(scriptUnknownMedia, `${label} names the unknown media entry ${quote(name)}`, item)));
  },
};

// A read of a stat's `delta`, in either lookup form. A bare `delta` is nothing the sandbox injects, so only
// a member read counts — which also leaves an author's own variable of that name alone.
const DELTA_READ = /\??\.\s*delta\b|\[\s*(["'`])delta\1\s*\]/;

const scriptBeforeReadsDelta: Rule = {
  id: 'script-before-reads-delta',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} scripts read delta in their ${TIMING_LABEL.before} timing, where every delta is zero`,
  check: (world) => ruleScripts(world)
    .filter(({ listed: { box } }) => box.timing === 'before' && DELTA_READ.test(box.code))
    .map(({ ref, item }) => finding(
      scriptBeforeReadsDelta,
      `${ref} reads delta, but it runs before the AI and before Regen, so every delta is zero`,
      [item],
    )),
};

/** One owner's stat field that scripts of one timing write, with each script that writes it once. */
interface WrittenField {
  owner: CodeOwner;
  target: Stat;
  field: string;
  timing: Script['timing'];
  /** Keyed by the writer's owner, home and script. The label names the script without its owner; the row key is
   *  the writer's row in the Scripts tab. */
  writers: Map<string, { owner: CodeOwner; label: string; rowKey: string | null }>;
}

const scriptTwoWriters: Rule = {
  id: 'script-two-writers',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} stat fields have more than one script of one timing writing them`,
  // Judged per timing, owner and field across every world, stat and trait script. A Blueprint stat or trait runs
  // once per owner, so each owner's script is its own writer and each owner's copy its own target.
  check: (world) => {
    const owners = codeOwnersOf(world);
    const fields = new Map<string, WrittenField>();
    const authored = new Map((world.entities ?? []).map((entity) => [entity.id, entity]));
    const write = (writerKey: string, from: CodeOwner, label: string, rowKey: string | null, script: Script, run: TraitRun & { self?: Stat }) => {
      for (const route of scanStatWrites(script.code)) {
        for (const { owner: targetOwner, stat: target } of routeTargets(owners, run, route)) {
          if (!isStatOn(target)) continue;
          const key = JSON.stringify([script.timing, targetOwner.entity?.id ?? null, target.id, route.field]);
          const held = fields.get(key) ?? { owner: targetOwner, target, field: route.field, timing: script.timing, writers: new Map() };
          held.writers.set(writerKey, { owner: from, label, rowKey });
          fields.set(key, held);
        }
      }
    };
    for (const script of filledScripts(world)) {
      write(JSON.stringify(['world', script.id]), owners.world, scriptRef(script, null), scriptEntryKey({ kind: 'world' }, script.id), script, { owner: null });
    }
    for (const owner of owners.all) {
      for (const writer of owner.stats.filter(isStatOn)) {
        const { entity } = owner;
        const home = entity ? { kind: 'entityStat' as const, entityId: entity.id, stat: writer } : { kind: 'globalStat' as const, stat: writer };
        for (const script of filledCodeBoxes(writer)) {
          write(JSON.stringify([entity?.id ?? null, 'stat', writer.id, script.id]), owner,
            scriptRef(script, labelOf(writer.name, world)), rowKeyOf(home, script.id, authored), script, { self: writer, owner: entity ? owner : null });
        }
      }
    }
    for (const box of traitCodeBoxes(owners, { traits: world.traits ?? [], traitGroups: world.traitGroups ?? [] })) {
      for (const run of box.runs) {
        write(JSON.stringify([run.owner?.entity?.id ?? null, 'trait', box.trait.id, box.id]), run.owner ?? owners.world,
          scriptRef(box, labelOf(box.trait.name, world)), scriptEntryKey(box.home, box.id), box, run);
      }
    }
    const treeWorld = scriptTreeWorldOf(world);
    return [...fields.values()].filter(({ writers }) => writers.size > 1).map(({ owner, target, field, timing, writers }) => {
      const howMany = writers.size === 2 ? 'Two' : String(writers.size);
      const { entity } = owner;
      const at = entity ? ` on ${quote(labelOf(entity.name, world))}` : '';
      const item = entity ? { ...asItem(entity, world), section: 'entities' as const } : namedItem(target.id, target.name, world);
      const placeOf = runRowPlace(treeWorld, timing);
      // A writer from another entity names it; a world script and a same-owner script need no owner.
      const labels = [...writers.values()].sort((a, b) => placeOf(a.rowKey) - placeOf(b.rowKey)).map(({ owner: from, label }) =>
        (from.entity && from !== owner ? `${label} of ${quote(labelOf(from.entity.name, world))}` : label));
      return finding(
        scriptTwoWriters,
        `${howMany} scripts write the ${field} of ${quote(labelOf(target.name, world))}${at}, in this order: ${labels.join(', then ')}. Each reads what the one before it wrote.`,
        [item],
      );
    });
  },
};

// ── Dictionary: entries that can never fire ───────────────────────────────────────────────────────────────

const entrySecondaryWithoutPrimary: Rule = {
  id: 'dictionary-secondary-without-primary',
  severity: 'error',
  section: 'dictionary',
  matching: true,
  advanced: true,
  summary: (count) => `${count} dictionary entries have secondary keywords but no primary ones, so they never activate`,
  check: (world) => allEntries(world)
    // A constant entry fires regardless of keys, so "can never fire" would be false of it.
    .filter((entry) => !entry.constant && primaryKeys(entry).length === 0 && secondaryKeys(entry).length > 0)
    .map((entry) => {
      const item = entryItem(entry, world);
      return finding(
        entrySecondaryWithoutPrimary,
        `${quote(item.name)} has secondary keywords but no primary ones. Secondary keywords only filter a primary match, so it never activates.`,
        [item],
      );
    }),
};

const entryInert: Rule = {
  id: 'dictionary-entry-inert',
  severity: 'error',
  section: 'dictionary',
  matching: true,
  summary: (count) => `${count} dictionary entries have no keywords and ${quote('Always Inject')} off, so they never activate`,
  check: (world) => allEntries(world)
    // Secondary-without-primary is the sharper diagnosis; this rule covers the entries with nothing at all.
    .filter((entry) => !entry.constant && primaryKeys(entry).length === 0 && secondaryKeys(entry).length === 0)
    .map((entry) => {
      const item = entryItem(entry, world);
      return finding(entryInert, `${quote(item.name)} has no keywords and ${quote('Always Inject')} off, so it never activates`, [item]);
    }),
};

const entryRegexInvalid: Rule = {
  id: 'dictionary-regex-invalid',
  severity: 'error',
  section: 'dictionary',
  advanced: true,
  summary: (count) => `${count} dictionary entries have regex keywords that don’t compile, so those keywords never match`,
  check: (world) => allEntries(world).flatMap((entry) => {
    if (!entry.useRegex) return [];
    // Mirrors the matcher's own compilation (dictionaryUtils.keyMatcher), which silently never matches on failure.
    const compiles = (pattern: string) => {
      try { new RegExp(pattern, entry.caseSensitive ? '' : 'i'); return true; }
      catch { return false; }
    };
    const broken = [...primaryKeys(entry), ...secondaryKeys(entry)].filter((k) => !compiles(k));
    if (broken.length === 0) return [];
    const item = entryItem(entry, world);
    return [finding(
      entryRegexInvalid,
      `${quote(item.name)} has a regex keyword that doesn’t compile (${quote(broken[0])}), so it never matches`,
      [item],
    )];
  }),
};

// ── Reachability: what can never happen ───────────────────────────────────────────────────────────────────

const noStartingLocation: Rule = {
  id: 'no-starting-location',
  severity: 'error',
  section: 'locations',
  summary: () => 'No location is a starting location',
  check: (world) => (world.locations ?? []).some((l) => l.isStarting) ? [] : [finding(
    noStartingLocation,
    'No location is a starting location, so a new game picks any location at random',
    [{ id: 'locations', name: world.worldOverview?.name || 'This World' }],
  )],
};

/** The pre-rebuild start flag. It renders nowhere, so the only sign it's carrying the world's real start
 *  intent is this rule. */
const hasLegacyStart = (location: GameLocation): boolean => 'isStartLocation' in location;

const legacyStartValue = (location: GameLocation): unknown =>
  (location as GameLocation & { isStartLocation?: unknown }).isStartLocation;

const legacyStartLocation: Rule = {
  id: 'legacy-start-location',
  severity: 'warning',
  section: 'locations',
  summary: (count) => `${count} locations have the legacy isStartLocation field, which the game ignores`,
  check: (world) => {
    // Mirrors the fix: only a truthy value signals start intent, and only while no live flag carries it —
    // once one does, the leftover has nothing left to say and just needs deleting.
    const hasLiveStart = (world.locations ?? []).some((l) => l.isStarting);
    return (world.locations ?? []).filter(hasLegacyStart).map((location) => {
      const item = namedItem(location.id, location.name, world);
      const advice = legacyStartValue(location) && !hasLiveStart
        ? 'Mark it as a starting location instead.'
        : 'Delete the field.';
      return finding(
        legacyStartLocation,
        `${quote(item.name)} has the legacy isStartLocation field, which the game ignores. ${advice}`,
        [item],
      );
    });
  },
  fix: (world) => {
    // A truthy leftover is the world's only surviving record of its start intent, so deleting it outright
    // would trade this finding for a world with no starting location. The first one carries that intent
    // over to the live flag — but only when nothing already claims it, since a real flag supersedes it.
    const locations = world.locations ?? [];
    const promoteId = locations.some((l) => l.isStarting)
      ? undefined
      : locations.find((l) => hasLegacyStart(l) && legacyStartValue(l))?.id;
    return withSlice(world, 'locations', mapChanged(locations, (location) => {
      if (!hasLegacyStart(location)) return location;
      const { isStartLocation: _legacy, ...rest } = location as GameLocation & { isStartLocation?: unknown };
      return location.id === promoteId ? { ...rest, isStarting: true } : rest;
    }));
  },
};

/** The locations and links the Entity Places module reads. */
const placesWorld = (world: RuleWorld): PlacesWorld => ({ locations: world.locations ?? [], connections: world.connections ?? [] });

const entityNowhere: Rule = {
  id: 'entity-nowhere',
  severity: 'warning',
  section: 'entities',
  summary: (count) => `${count} entities are placed in no location, so they can never appear`,
  // The Custom Persona entity is the player, never a scene's entity, so it stands nowhere.
  // A place the world lacks is the orphan rule's finding, so an entity that names one is not also "nowhere".
  check: (world) => {
    const places = presenceIn(placesWorld(world));
    return (world.entities ?? [])
      .filter((entity) => !entity.customPersona && places(entity).length === 0 && namedPlacesOf(entity).length === 0)
      .map((entity) => {
        const item = asItem(entity, world);
        return finding(entityNowhere, `${quote(item.name)} is placed in no location, so it can never appear`, [item]);
      });
  },
};

const entityRowUnreachable: Rule = {
  id: 'entity-row-unreachable',
  severity: 'warning',
  section: 'entities',
  summary: (count) => `${count} entities have a Routine row at a location their Start can’t reach`,
  // Presence leaves such a place out (Q8), so this finding is the author's only sign of the broken row.
  check: (world) => {
    const graph = placesWorld(world);
    return (world.entities ?? []).flatMap((entity) => {
      const lost = unreachedRowPlaces(entity, graph);
      if (!lost.length) return [];
      const item = asItem(entity, world);
      const names = listNames(lost.map((id) => quote(locationLabel(id, world))));
      return [finding(entityRowUnreachable, `${quote(item.name)} has a Routine row at ${names}, which its Start can’t reach`, [item])];
    });
  },
};

const entityNoCodeName: Rule = {
  id: 'entity-no-code-name',
  severity: 'warning',
  section: 'entities',
  advanced: true,
  summary: (count) => `${count} entities have no code name, so scripts can’t look them up`,
  check: (world) => {
    if (!(world.stats ?? []).some((stat) => filledCodeBoxes(stat).length)) return [];
    return (world.entities ?? [])
      .filter((entity) => !statCodeName(entity.name, allPlaceholders(world)))
      .map((entity) => {
        const item = asItem(entity, world);
        const who = (entity.name ?? '').trim() ? `${quote(item.name)} has no code name` : 'An entity has no name';
        return finding(entityNoCodeName, `${who}, so scripts can’t look it up`, [item]);
      });
  },
};

/** The stats that can be live at some point in a playthrough — everything except a stat that starts disabled
 *  with no trait to switch it on. A stat that is never live never runs its code and never reaches the AI. */
const everActiveStats = (world: RuleWorld): Stat[] => {
  const enabledBy = new Set(statTraits(world).flatMap((trait) =>
    (trait.statToggles ?? []).filter((toggle) => toggle.enabled).map((toggle) => toggle.statId),
  ));
  return (world.stats ?? []).filter((stat) => stat.enabled !== false || enabledBy.has(stat.id));
};

const statDisabledForever: Rule = {
  id: 'stat-disabled-forever',
  severity: 'warning',
  section: 'stats',
  summary: (count) => `${count} stats start disabled and no trait ever enables them`,
  check: (world) => {
    const live = new Set(everActiveStats(world).map((stat) => stat.id));
    return (world.stats ?? [])
      .filter((stat) => !live.has(stat.id))
      .map((stat) => {
        const item = namedItem(stat.id, stat.name, world);
        return finding(statDisabledForever, `${quote(item.name)} starts disabled and no trait ever enables it`, [item]);
      });
  },
};

// ── Stat sanity: numbers that can't mean what the author wrote ────────────────────────────────────────────

// The sanity rules judge the number the author typed, not the clamped value play opens at.
const startsInRange = (stat: Stat): boolean => {
  const value = statAuthoredStart(stat);
  return value >= stat.min && value <= stat.max;
};

// Banding goes through statContext.activeDescriptor — the prompt's own lookup — so a rule can never band
// a value differently from play.

const statStartingOutOfRange: Rule = {
  id: 'stat-starting-out-of-range',
  severity: 'error',
  section: 'stats',
  summary: (count) => `${count} stats start at a value outside their own min and max`,
  check: (world) => (world.stats ?? []).filter((stat) => !startsInRange(stat)).map((stat) => {
    const item = namedItem(stat.id, stat.name, world);
    return finding(
      statStartingOutOfRange,
      `${quote(item.name)} starts at ${statAuthoredStart(stat)}, outside its range of ${stat.min} to ${stat.max}`,
      [item],
    );
  }),
};

const statStartNoDescriptor: Rule = {
  id: 'stat-start-no-descriptor',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} stats start above every descriptor band, so the AI is told no status for them`,
  check: (world) => (world.stats ?? [])
    // A start outside the range is the sharper diagnosis and already fires; its band is nobody's question.
    .filter((stat) => (stat.descriptors ?? []).length > 0 && startsInRange(stat)
      && !activeDescriptor(stat, statAuthoredStart(stat)))
    .map((stat) => {
      const item = namedItem(stat.id, stat.name, world);
      const spans = descriptorSpans(stat);
      const top = spans[spans.length - 1];
      // Both numbers in the stat's own threshold unit: comparing a raw value against a percent threshold
      // is exactly the reading that made this message unreadable.
      return finding(
        statStartNoDescriptor,
        `${quote(item.name)} starts at ${describeInThresholdUnits(stat, statAuthoredStart(stat))}, above its top band, `
        + `which stops at ${describeInThresholdUnits(stat, top.to)}. The AI is told no status for it until the value drops.`,
        [item],
      );
    }),
};

const statDescriptorOutOfRange: Rule = {
  id: 'stat-descriptor-out-of-range',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} stats have a descriptor threshold outside the values the stat can hold`,
  check: (world) => (world.stats ?? []).flatMap((stat) => {
    const stray = (stat.descriptors ?? []).find((d) => isThresholdOutOfRange(stat, d.threshold));
    if (!stray) return [];
    const item = namedItem(stat.id, stat.name, world);
    const above = thresholdValue(stat, stray.threshold) > stat.max;
    return [finding(
      statDescriptorOutOfRange,
      `${quote(item.name)} has the band ${quote(stray.description)} at ${describeThreshold(stat, stray.threshold)}, `
      + `outside its range of ${stat.min} to ${stat.max}. `
      + (above
        ? 'The value never reaches it, so the band below it covers the rest of the range up to Max.'
        : 'The value never falls that low, so the band never applies.'),
      [item],
    )];
  }),
};

const statDescriptorCoverageGap: Rule = {
  id: 'stat-descriptor-coverage-gap',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} stats’ descriptor bands stop short of Max, so the top of the range has no status`,
  // Every gap found in real worlds was the same misreading — thresholds taken as a band's floor, so the
  // top band silently covers nothing above it. Deliberate silence at the full end is legitimate but rare;
  // that author dismisses the row once.
  check: (world) => (world.stats ?? []).flatMap((stat) => {
    const gap = uncoveredSpan(stat);
    if (!gap) return [];
    const item = namedItem(stat.id, stat.name, world);
    return [finding(
      statDescriptorCoverageGap,
      `${quote(item.name)}’s bands stop at ${describeInThresholdUnits(stat, gap.from)}, short of Max, so the AI `
      + 'is told no status for the rest of the range',
      [item],
    )];
  }),
  // The obvious repair: the top band's threshold becomes Max, so its wording covers the gap — exactly the
  // floor-misreading author's intent ("from 70, Steady" keeps saying Steady at 100).
  fix: (world) => withSlice(world, 'stats', mapChanged(world.stats ?? [], (stat) => {
    if (!uncoveredSpan(stat)) return stat;
    const sorted = sortedDescriptors(stat);
    const top = sorted[sorted.length - 1];
    return {
      ...stat,
      descriptors: (stat.descriptors ?? []).map((d) => (d === top ? { ...d, threshold: valueThreshold(stat, stat.max) } : d)),
    };
  })),
};

const statDescriptorDuplicateThreshold: Rule = {
  id: 'stat-descriptor-duplicate-threshold',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} stats have two descriptors on one threshold, so the second can never apply`,
  check: (world) => (world.stats ?? []).flatMap((stat) => {
    // The band sort is stable, so among equal thresholds the one written first is the one that wins.
    const claimed = new Set<number>();
    const dead: StatDescriptor[] = [];
    for (const descriptor of stat.descriptors ?? []) {
      if (claimed.has(descriptor.threshold)) dead.push(descriptor);
      else claimed.add(descriptor.threshold);
    }
    if (dead.length === 0) return [];
    const item = namedItem(stat.id, stat.name, world);
    return [finding(
      statDescriptorDuplicateThreshold,
      `${quote(item.name)} has two descriptors at ${describeThreshold(stat, dead[0].threshold)}. Only the first applies, so ${quote(dead[0].description)} never shows.`,
      [item],
    )];
  }),
};

const isOffRangePercentage = (stat: Stat): boolean =>
  stat.type?.toLowerCase() === 'percentage' && (stat.min !== 0 || stat.max !== 100);

/** A percentage stat on the range the editor itself forces the moment the type is chosen (StatManager's
 *  `handleTypeChange`), with the start and live value carried into it. */
const pinnedToPercent = (stat: Stat): Stat => ({
  ...stat,
  min: 0,
  max: 100,
  ...(typeof stat.starting === 'number' ? { starting: clamp(stat.starting, 0, 100) } : {}),
  ...(typeof stat.value === 'number' ? { value: clamp(stat.value, 0, 100) } : {}),
});

const statPercentageBounds: Rule = {
  id: 'stat-percentage-bounds',
  severity: 'warning',
  section: 'stats',
  summary: (count) => `${count} percentage stats don’t run from 0 to 100, so the “%” the player sees is a raw number`,
  check: (world) => (world.stats ?? []).filter(isOffRangePercentage).map((stat) => {
    const item = namedItem(stat.id, stat.name, world);
    return finding(
      statPercentageBounds,
      `${quote(item.name)} is a percentage stat but runs from ${stat.min} to ${stat.max}, so the player sees the raw number with a “%”`,
      [item],
    );
  }),
  fix: (world) => withSlice(world, 'stats', mapChanged(world.stats ?? [], (stat) =>
    isOffRangePercentage(stat) ? pinnedToPercent(stat) : stat)),
};

/** A trait's summed contribution to one stat on one axis. Traits are chosen one at a time, so a rule about a
 *  single trait reads only that trait's own numbers. */
const traitContribution = (stat: Stat, trait: Trait, facet: 'value' | 'min'): number => {
  let total = 0;
  for (const row of traitStatRows({ modifiers: trait.modifiers ?? [] })) {
    if (row.statId === stat.id && row.facet === facet) total += row.amount;
  }
  return total;
};

/** The floor a stat rests on while `trait` is active — bounds derive before the value settles, and a trait's
 *  min contribution only counts upward (traitRuntime's `deriveEffectiveStats`). */
const traitFloor = (stat: Stat, trait: Trait): number =>
  stat.min + Math.max(0, traitContribution(stat, trait, 'min'));

/** Every trait that moves a stat's starting value, with the delta it asks for. */
const traitValueChanges = (world: RuleWorld): Array<{ stat: Stat; trait: Trait; delta: number }> =>
  (world.stats ?? []).flatMap((stat) => statTraits(world).flatMap((trait) => {
    const delta = traitContribution(stat, trait, 'value');
    return delta === 0 ? [] : [{ stat, trait, delta }];
  }));

/** The two ways in a stat/trait finding offers: the stat it is about, and the trait that caused it. */
const statAndTrait = (stat: Stat, trait: Trait, world: RuleWorld): FindingItem[] => [
  namedItem(stat.id, stat.name, world),
  namedItem(trait.id, trait.name, world, 'traits'),
];

const statTraitDeltaClamped: Rule = {
  id: 'stat-trait-delta-clamped',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} trait stat penalties apply to a stat already at its floor, so the clamp cancels them`,
  check: (world) => traitValueChanges(world)
    .filter(({ stat, trait, delta }) => delta < 0 && statStartValue(stat) <= traitFloor(stat, trait))
    .map(({ stat, trait, delta }) => {
      const items = statAndTrait(stat, trait, world);
      return finding(
        statTraitDeltaClamped,
        `${quote(items[1].name)} lowers ${quote(items[0].name)} by ${Math.abs(delta)}, but ${quote(items[0].name)} starts at its floor of ${traitFloor(stat, trait)}, so the clamp cancels the whole change`,
        items,
      );
    }),
};

/** Whether a stat's code builds on the stat's own current value, which is the one thing that lets a trait's
 *  starting change survive the first recompute. Two ways code can find itself count: the `self` map entry,
 *  and its own id or name written as a literal or a map lookup. */
const codeReadsSelf = (code: string, stat: Stat, world: RuleWorld): boolean => {
  // The id has to be quoted to be a lookup: bare containment would read a stat whose id is "1" out of
  // `return 100;` and silently quiet the rule. An idless stat has no lookup to find, rather than an empty one.
  const quotedId = stat.id
    ? new RegExp(`["'\`]${stat.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'\`]`)
    : undefined;
  if (/\bself\b/.test(code) || quotedId?.test(code)) return true;
  const own = statCodeName(stat.name, allPlaceholders(world));
  return statNamesInCode(code).some((name) => name === own);
};

const scriptOverridesTrait: Rule = {
  id: 'script-overrides-trait',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} trait stat changes target stats whose scripts recompute them, which overwrites the change`,
  // Judged per box, because a stat can read itself in one box and recompute from scratch in the other, and
  // only a box that recomputes erases the change. Reported per trait change, so the count stays a count of
  // changes: the message names every box at fault rather than raising the same change twice.
  check: (world) => traitValueChanges(world).flatMap(({ stat, trait, delta }) => {
    const guilty = filledCodeBoxes(stat).filter((box) => !codeReadsSelf(box.code, stat, world));
    if (!guilty.length) return [];
    const items = statAndTrait(stat, trait, world);
    const boxes = listNames(guilty.map((box) => TIMING_LABEL[box.timing]));
    return [finding(
      scriptOverridesTrait,
      `${quote(items[1].name)} ${delta < 0 ? 'lowers' : 'raises'} ${quote(items[0].name)} by ${Math.abs(delta)}, `
      + `but that stat’s ${boxes} ${guilty.length > 1 ? 'scripts recompute' : 'script recomputes'} its value `
      + 'without reading it, so the next run overwrites the change',
      items,
    )];
  }),
};

const statAiLockFrozen: Rule = {
  id: 'stat-ai-lock-frozen',
  severity: 'info',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} stats block AI changes, and nothing else changes them`,
  check: (world) => {
    const movedByTrait = new Set((world.traits ?? []).flatMap((trait) =>
      traitStatRows({ modifiers: trait.modifiers ?? [] }).filter((row) => row.facet === 'value').map((row) => row.statId),
    ));
    return (world.stats ?? [])
      .filter((stat) => stat.noIncrease && stat.noDecrease && noBoxes(stat) && !stat.regen
        && !movedByTrait.has(stat.id))
      .map((stat) => {
        const item = namedItem(stat.id, stat.name, world);
        return finding(
          statAiLockFrozen,
          `${quote(item.name)} blocks AI changes in both directions and has no script, Regen or trait change, so its value never changes during the game`,
          [item],
        );
      });
  },
};

// ── Reference integrity, continued: cross-slice references that point at nothing ──────────────────────────

const locationParentOrphan: Rule = {
  id: 'location-parent-orphan',
  severity: 'error',
  section: 'locations',
  summary: (count) => `${count} locations have a parent location that doesn’t exist`,
  check: (world) => {
    const known = new Set((world.locations ?? []).map((l) => l.id));
    return (world.locations ?? [])
      .filter((location) => location.parentId != null && !known.has(location.parentId))
      .map((location) => {
        const item = namedItem(location.id, location.name, world);
        return finding(
          locationParentOrphan,
          `${quote(item.name)} has a parent location that doesn’t exist`,
          [item],
        );
      });
  },
  // A dead parent already contributes nothing in play, so making the location top-level states what is
  // already true; which real parent it belongs under instead is the author's call, made from a working tree.
  fix: (world) => {
    const known = new Set((world.locations ?? []).map((l) => l.id));
    return withSlice(world, 'locations', mapChanged(world.locations ?? [], (location) =>
      location.parentId != null && !known.has(location.parentId) ? { ...location, parentId: null } : location));
  },
};

const connectionEndpointOrphan: Rule = {
  id: 'connection-endpoint-orphan',
  severity: 'warning',
  section: 'locations',
  summary: (count) => `${count} travel links name locations that don’t exist`,
  check: (world) => {
    const byId = new Map((world.locations ?? []).map((l) => [l.id, l]));
    return (world.connections ?? []).flatMap((connection) => {
      const [fromId, toId] = travelEnds(connection);
      const from = byId.get(fromId);
      const to = byId.get(toId);
      if (from && to) return [];
      const survivor = from ?? to;
      // The way in is the endpoint that still exists — the link itself has no row of its own to open.
      const item = survivor ? namedItem(survivor.id, survivor.name, world) : worldItem(world);
      const message = survivor
        ? `A travel link ${from ? 'from' : 'to'} ${quote(item.name)} names a location that doesn’t exist, so the player can never travel it`
        : 'A travel link connects two locations that don’t exist';
      return [finding(connectionEndpointOrphan, message, [item])];
    });
  },
};

const statUpdateUnknownStat: Rule = {
  id: 'stat-update-unknown-stat',
  severity: 'warning',
  section: 'stats',
  summary: (count) => `${count} stat updates target stats that don’t exist`,
  check: (world) => {
    // Updates target runtime names, where chips have resolved — so both spellings are valid targets.
    const known = new Set((world.stats ?? []).flatMap(
      (s) => [s.name, describePlaceholders(s.name ?? '', allPlaceholders(world))],
    ));
    return (world.statUpdates ?? []).flatMap((update) => {
      const item = namedItem(update.id, update.name, world);
      return (update.stats ?? [])
        .filter((name) => name && !known.has(name))
        .map((name) => finding(
          statUpdateUnknownStat,
          `${quote(item.name)} targets a stat named ${quote(name)}, which doesn’t exist`,
          [item],
        ));
    });
  },
};

// ── Entity hygiene, continued ─────────────────────────────────────────────────────────────────────────────

const aliasLowercaseNoTwin: Rule = {
  id: 'alias-lowercase-no-twin',
  severity: 'info',
  section: 'entities',
  matching: true,
  advanced: true,
  summary: (count) =>
    `${count} lowercase multi-word aliases have no capitalized copy. Alias matching is case-sensitive, so they miss wherever the text capitalizes them.`,
  check: (world) => (world.entities ?? []).flatMap((entity) => {
    const aliases = aliasesOf(entity, world);
    const name = describePlaceholders(entity.name ?? '', allPlaceholders(world));
    return aliases
      // The leading article is the sharper diagnosis; once its fix strips it, this rule picks the alias up.
      .filter((alias) => !LEADING_ARTICLE.test(alias))
      // The name is the twin: a multi-word name matches any casing, so telling the author to add a
      // capitalized copy of an alias the self-duplicate rule is about to delete is two contrary answers.
      .filter((alias) => !nameCoversAlias(name, alias))
      .filter((alias) => /\s/.test(alias) && /[a-z]/.test(alias) && alias === alias.toLowerCase())
      .filter((alias) => !aliases.some((twin) => twin !== alias && twin.toLowerCase() === alias.toLowerCase()))
      .map((alias) => finding(
        aliasLowercaseNoTwin,
        `Alias ${quote(alias)} is all lowercase with no capitalized copy. Alias matching is case-sensitive, so ${quote(alias.charAt(0).toUpperCase() + alias.slice(1))} at a sentence start is never detected.`,
        [asItem(entity, world)],
      ));
  }),
};

const entityNameInWildcardPool: Rule = {
  id: 'entity-name-in-wildcard-pool',
  severity: 'warning',
  section: 'entities',
  matching: true,
  advanced: true,
  summary: (count) => `${count} entity names are also Wildcard values, so a roll can read as a mention of the entity`,
  check: (world) => (world.entities ?? []).flatMap((entity) => {
    const nameKey = matchKey(describePlaceholders(entity.name ?? '', allPlaceholders(world)));
    if (!nameKey) return [];
    return allPlaceholders(world)
      .filter((ph) => (ph.values ?? []).length >= 2 && (ph.values ?? []).some((v) => matchKey(v.text) === nameKey))
      .map((ph) => {
        const item = asItem(entity, world);
        return finding(
          entityNameInWildcardPool,
          `${quote(item.name)} is also a value of the Wildcard ${quote(ph.name)}, so a roll of that value reads as a mention of the entity`,
          [item, placeholderItem(ph.id, world, 'placeholders')],
        );
      });
  }),
};

// An authored summary is served wherever a prompt prefers one, so only the narrator's roster of who is
// here is left with a bare name. Saying "only its name" for that entity would simply be untrue.
const aiBlindTail = (entity: Entity): string => entity.aiSummary?.trim()
  ? '. The Narration Prompt’s list of entities here gets only its name, and every other prompt gets its AI summary.'
  : ', so the AI gets only its name';

/** The description-coverage rules, one per gap — split so each grouped row counts one kind of gap. They are
 *  mutually exclusive: an entity missing both descriptions is only the both-rule's finding. */
const descriptionRule = (
  id: string,
  summary: (count: number) => string,
  fires: (noPlayer: boolean, noAi: boolean) => boolean,
  message: (entity: Entity, name: string) => string,
): Rule => {
  const rule: Rule = {
    id,
    severity: 'info',
    section: 'entities',
    summary,
    check: (world) => (world.entities ?? []).flatMap((entity) => {
      if (!fires(!entity.playerDescription?.trim(), !entity.aiDescription?.trim())) return [];
      const item = asItem(entity, world);
      return [finding(rule, message(entity, quote(item.name)), [item])];
    }),
  };
  return rule;
};

const entityMissingPlayerDescription = descriptionRule(
  'entity-missing-player-description',
  (count) => `${count} entities have no player description`,
  (noPlayer, noAi) => noPlayer && !noAi,
  (_entity, name) => `${name} has no player description`,
);

const entityMissingAiDescription = descriptionRule(
  'entity-missing-ai-description',
  (count) => `${count} entities have no AI description`,
  (noPlayer, noAi) => noAi && !noPlayer,
  (entity, name) => `${name} has no AI description${aiBlindTail(entity)}`,
);

const entityMissingBothDescriptions = descriptionRule(
  'entity-missing-both-descriptions',
  (count) => `${count} entities have neither a player nor an AI description`,
  (noPlayer, noAi) => noPlayer && noAi,
  (entity, name) => `${name} has neither a player nor an AI description${aiBlindTail(entity)}`,
);

/** What the two summary rules read: the AI description/summary pair, and the item as its own tab's list
 *  labels it. Entities and locations share the field pair and the per-turn cost, so they share the rules. */
interface SummaryOwner {
  item: FindingItem;
  text: { aiDescription?: string; aiSummary?: string };
}

const summaryOwners = (world: RuleWorld): SummaryOwner[] => [
  ...(world.entities ?? []).map((e) => ({
    item: { ...asItem(e, world), section: 'entities' as const }, text: e,
  })),
  ...(world.locations ?? []).map((l) => ({
    item: namedItem(l.id, l.name, world, 'locations'), text: l,
  })),
];

/** A field's cost as the prompt will actually pay it — chips resolved first, the same way AI Context
 *  estimates, so chip syntax can neither push a short description over a bound nor hide a bloated summary. */
const resolvedTokens = (text: string | undefined, world: RuleWorld): number =>
  estimateTokens(describePlaceholders(text ?? '', allPlaceholders(world)).length);

// Long enough that serving the full text on every turn is a real cost to a small model's budget — the
// summary field exists exactly to shorten these.
const LONG_AI_DESCRIPTION_TOKENS = 150;

// A summary that doesn't cut the description at least in half isn't buying the delivery cost it adds.
const SUMMARY_COMPRESSION_RATIO = 0.5;

// A summary clearing this many tokens a turn has earned its keep whatever the ratio says. Doubles as the
// description floor: an item smaller than this isn't worth a row over a handful of tokens either way.
const SUMMARY_SAVINGS_FLOOR_TOKENS = 40;

const entityLongDescriptionNoSummary: Rule = {
  id: 'entity-long-description-no-summary',
  severity: 'info',
  section: 'entities',
  advanced: true,
  summary: (count) =>
    `${count} items have a long AI description and no AI summary, so every prompt gets the whole description`,
  check: (world) => summaryOwners(world).flatMap((owner) => {
    const tokens = resolvedTokens(owner.text.aiDescription, world);
    if (owner.text.aiSummary?.trim() || tokens <= LONG_AI_DESCRIPTION_TOKENS) return [];
    return [finding(
      entityLongDescriptionNoSummary,
      `${quote(owner.item.name)}’s AI description is ~${tokens} tokens with no AI summary, so every prompt gets the whole description`,
      [owner.item],
    )];
  }),
};

const aiSummaryHidesDescription: Rule = {
  id: 'ai-summary-hides-description',
  severity: 'info',
  section: 'entities',
  advanced: true,
  summary: (count) => `${count} items’ AI summaries save almost nothing over their AI descriptions`,
  // The summary against the description it replaces, not the description alone: a summary earns hiding the
  // full text by what it saves, so real savings clear a marginal ratio and tiny savings don't.
  check: (world) => summaryOwners(world).flatMap((owner) => {
    if (!owner.text.aiSummary?.trim() || !owner.text.aiDescription?.trim()) return [];
    const description = resolvedTokens(owner.text.aiDescription, world);
    if (description < SUMMARY_SAVINGS_FLOOR_TOKENS) return [];
    const summary = resolvedTokens(owner.text.aiSummary, world);
    if (summary <= description * SUMMARY_COMPRESSION_RATIO) return [];
    const savings = description - summary;
    if (savings >= SUMMARY_SAVINGS_FLOOR_TOKENS) return [];
    const trade = savings > 0
      ? `it only saves ~${savings} tokens a turn`
      : savings === 0
        ? 'it saves nothing'
        : `it costs ~${-savings} tokens more a turn`;
    return [finding(
      aiSummaryHidesDescription,
      `${quote(owner.item.name)} has a ~${description}-token AI description and a ~${summary}-token AI summary, so ${trade}`,
      [owner.item],
    )];
  }),
};

const locationNoEntities: Rule = {
  id: 'location-no-entities',
  severity: 'info',
  section: 'locations',
  summary: (count) => `${count} locations contain no entities`,
  check: (world) => {
    // The Custom Persona entity is the player, so it occupies nothing.
    const places = presenceIn(placesWorld(world));
    const occupied = new Set((world.entities ?? []).filter((e) => !e.customPersona).flatMap(places));
    return (world.locations ?? [])
      .filter((location) => !occupied.has(location.id))
      .map((location) => {
        const item = namedItem(location.id, location.name, world);
        return finding(locationNoEntities, `${quote(item.name)} contains no entities`, [item]);
      });
  },
};

// ── Trait groups ──────────────────────────────────────────────────────────────────────────────────────────

/** A group as a pick-count finding names it: the group, then "on" its owner when an entity holds it. */
const groupSubject = (group: TraitGroup, owner: Owner | undefined, world: RuleWorld): string => {
  const on = entityNameOf(owner);
  return on === null ? quote(labelOf(group.name, world)) : `${quote(labelOf(group.name, world))} on ${quote(labelOf(on, world))}`;
};

const picksOf = (count: number) => `${count} pick${count === 1 ? '' : 's'}`;

const traitGroupDefaultsOverMax: Rule = {
  id: 'trait-group-defaults-over-max',
  severity: 'warning',
  section: 'traits',
  summary: (count) => `${count} trait groups mark more traits as default than they allow`,
  check: (world) => treesOf(world).flatMap(({ owner, tree }) => tree.groups.flatMap((group) => {
    const max = group.maxPicks;
    if (max === undefined) return [];
    const defaults = tree.traits.filter((t) => (t.groupId ?? null) === group.id && t.isDefault && !isAlwaysOn(t));
    if (defaults.length <= max) return [];
    const groupItem = ownerTraitItem(group, owner, world);
    const defaultItems = defaults.map((t) => ownerTraitItem(t, owner, world));
    const allowed = max === 1 ? 'one active trait' : `${max} active traits`;
    return [finding(
      traitGroupDefaultsOverMax,
      `${groupSubject(group, owner, world)} allows ${allowed} but marks ${listNames(defaultItems.map((i) => i.name))} as defaults, so only ${max === 1 ? 'one' : max} can apply`,
      [groupItem, ...defaultItems],
    )];
  })),
};

const traitGroupAlwaysOnOverMax: Rule = {
  id: 'trait-group-always-on-over-max',
  severity: 'warning',
  section: 'traits',
  summary: (count) => `${count} trait groups can have more Automatic traits active than they allow`,
  // Under every persona choice; a group reports the largest set any one of them opens together.
  check: (world) => {
    const found = new Map<string, { owner: Owner | undefined; group: TraitGroup; traits: Trait[] }>();
    for (const persona of personaChoices(world)) {
      const { owners, gate } = resolveOwners(ownerWorldOf(world), persona);
      for (const over of alwaysOnOverMax(gate)) {
        const k = pairKey(over.ownerId, over.groupId);
        if ((found.get(k)?.traits.length ?? 0) >= over.traitIds.length) continue;
        const owner = gateTreeOf(gate, over.ownerId)!;
        found.set(k, {
          owner: owners.find((b) => b.id === over.ownerId),
          group: owner.groups.find((g) => g.id === over.groupId)!,
          traits: over.traitIds.map((id) => owner.traits.find((t) => t.id === id)!),
        });
      }
    }
    return [...found.values()].map(({ owner, group, traits }) => {
      const items = traits.map((t) => ownerTraitItem(t, owner, world));
      return finding(
        traitGroupAlwaysOnOverMax,
        `${groupSubject(group, owner, world)} allows at most ${picksOf(group.maxPicks ?? 0)} but ${listNames(items.map((i) => i.name))} are Automatic and can be active together`,
        [ownerTraitItem(group, owner, world), ...items],
      );
    });
  },
};

const traitGroupMinAboveMax: Rule = {
  id: 'trait-group-min-above-max',
  severity: 'error',
  section: 'traits',
  summary: (count) => `${count} trait groups need more picks than they allow`,
  check: (world) => treesOf(world).flatMap(({ owner, tree }) => tree.groups.flatMap((group) => {
    const min = group.minPicks ?? 0;
    if (group.maxPicks === undefined || min <= group.maxPicks) return [];
    return [finding(
      traitGroupMinAboveMax,
      `${groupSubject(group, owner, world)} needs at least ${picksOf(min)} but allows at most ${group.maxPicks}`,
      [ownerTraitItem(group, owner, world)],
    )];
  })),
};

/** A shortfall's rows: the group, then its traits. */
const shortfallItems = (p: PickShortfall, world: RuleWorld): FindingItem[] =>
  [ownerTraitItem(p.group, p.owner, world), ...p.traits.map((t) => ownerTraitItem(t, p.owner, world))];

const traitGroupMinUnreachable: Rule = {
  id: 'trait-group-min-unreachable',
  severity: 'error',
  section: 'traits',
  summary: (count) => `${count} trait groups need more picks than their traits can unlock`,
  check: (world) => gateReportOf(world).picks.filter((p) => p.kind === 'unreachable').map((p) => finding(
    traitGroupMinUnreachable,
    `${groupSubject(p.group, p.owner, world)} needs at least ${picksOf(p.min)} but ${p.count === 0 ? 'none' : `only ${p.count}`} of its traits can ever unlock`,
    shortfallItems(p, world),
  )),
};

const traitGroupDefaultsBelowMin: Rule = {
  id: 'trait-group-defaults-below-min',
  severity: 'error',
  section: 'traits',
  summary: (count) => `${count} trait groups start with fewer picks than they need`,
  check: (world) => gateReportOf(world).picks.filter((p) => p.kind === 'defaults').map((p) => finding(
    traitGroupDefaultsBelowMin,
    `${groupSubject(p.group, p.owner, world)} needs at least ${picksOf(p.min)} but a new game starts with ${p.count}, so the defaults don’t meet the minimum`,
    shortfallItems(p, world),
  )),
};

const traitGroupTooSmall: Rule = {
  id: 'trait-group-too-small',
  severity: 'info',
  section: 'traits',
  summary: (count) => `${count} exclusive trait groups hold fewer than two traits`,
  check: (world) => {
    const traits = world.traits ?? [];
    return (world.traitGroups ?? [])
      .filter((group) => group.maxPicks === 1)
      .map((group) => ({ group, size: traits.filter((t) => t.groupId === group.id).length }))
      .filter(({ size }) => size < 2)
      .map(({ group, size }) => {
        const item = namedItem(group.id, group.name, world);
        return finding(
          traitGroupTooSmall,
          `${quote(item.name)} is an exclusive group with ${size === 0 ? 'no traits' : 'only one trait'}, so the player has nothing to choose`,
          [item],
        );
      });
  },
};

// ── Trait gates ───────────────────────────────────────────────────────────────────────────────────────────

/** The slices the owner resolver reads. */
export type OwnerSource = Partial<Pick<RuleWorld, 'traits' | 'traitGroups' | 'entities' | 'items' | 'options' | 'worldOverview'>> & {
  /** The Test Bench's Opening pick, which an Opening Condition reads. Absent ⇒ none. */
  benchOpening?: OpeningKey | null;
};

const pairKey = (a: OwnerId, b: string) => `${scopeKey(a)}\u0000${b}`;

/** The gates a report opens: world and owned traits by id, and link requirement overrides by
 *  `pairKey(link id, trait id)`. */
interface OpenGates {
  traits: ReadonlySet<string>;
  links: ReadonlySet<string>;
}

const NONE_OPEN: OpenGates = { traits: new Set(), links: new Set() };

/** The world as the owner resolver reads it, with every gate in `open` emptied. */
export function ownerWorldOf(world: OwnerSource, open: OpenGates = NONE_OPEN): OwnerWorld {
  const opened = (t: Trait): Trait => (open.traits.has(t.id) ? { ...t, requires: [] } : t);
  const openLink = (link: TraitLink): TraitLink => (link.overrides ? {
    ...link,
    overrides: Object.fromEntries(Object.entries(link.overrides).map(([id, o]) =>
      [id, o.requires && open.links.has(pairKey(link.id, id)) ? { ...o, requires: { ...o.requires, value: [] } } : o])),
  } : link);
  return {
    traits: (world.traits ?? []).map(opened),
    traitGroups: world.traitGroups ?? [],
    ...(world.items ? { items: world.items } : {}),
    ...(world.options ? { options: world.options } : {}),
    ...(world.worldOverview?.weather ? { weather: world.worldOverview.weather } : {}),
    ...(world.benchOpening ? { opening: world.benchOpening } : {}),
    entities: (world.entities ?? []).map((e) => ({
      ...e, name: e.name ?? '',
      ...(e.traits ? { traits: e.traits.map(opened) } : {}),
      ...(e.traitLinks && open.links.size ? { traitLinks: e.traitLinks.map(openLink) } : {}),
    })),
  };
}

/** None, then playing as each world persona, persona-only ones included. */
const personaChoices = (world: RuleWorld): PersonaRef[] => [
  { source: 'none' },
  ...(world.entities ?? []).filter((e) => e.persona).map((e): PersonaRef => ({ source: 'world', entityId: e.id })),
];

/** The owners a stat Condition on `ownerId`'s trait or image reads: those it names (every entity that can be
 *  played for `you`) when one holds the stat, else the global stats for a global stat (Q10, Q29). */
const statReadOwners = (world: RuleWorld, stats: GateStats, ownerId: OwnerId, req: StatRequirement): OwnerId[] => {
  const named: OwnerId[] = req.owner?.kind === 'entity' ? [req.owner.id]
    : req.owner?.kind === 'you' ? (world.entities ?? []).filter(canBePlayer).map((e) => e.id) : [ownerId];
  return named.some((id) => statSetOf(stats, id)?.[req.id]) || !stats.global[req.id] ? named : [null];
};

/** The stats `ownerId` holds; none for an owner the set lacks. */
const statSetOf = (stats: GateStats, ownerId: OwnerId): GateStatSet | undefined => partOf(stats, ownerId);

/** The stats a stat Condition on `ownerId` reads, one per owner that holds it. */
const statsReadBy = (world: RuleWorld, stats: GateStats, ownerId: OwnerId, req: StatRequirement): GateStat[] =>
  statReadOwners(world, stats, ownerId, req).flatMap((id) => statSetOf(stats, id)?.[req.id] ?? []);

/** An owner as a finding names it: the entity, or null for global scope. */
const entityNameOf = (owner: Owner | undefined): string | null => (owner?.entity ? owner.name : null);

/** "“Smite”", or "“Smite” on “Albus”" for a trait an entity owns. Both names arrive quoted. */
const onOwner = (trait: string, owner: string | null): string => (owner === null ? trait : `${trait} on ${owner}`);

/** A trait on one owner, as a gate finding names it and opens it. */
interface GateTrait {
  ownerId: OwnerId;
  traitId: string;
  traitName: string;
  /** See {@link entityNameOf}. */
  ownerName: string | null;
  link?: TraitLink;
  /** The gate as its rows read, each Condition quoted: "“A” and “B”, or “C”". */
  requirements: string;
}

/** One trait's gate as one owner holds it in the editor. */
interface HeldGate {
  owner: GateScopeTree;
  trait: Trait;
  /** The link that brought the trait; absent for a world or owned trait. */
  link?: TraitLink;
  /** Each row's Conditions as their editor chips read, unquoted. */
  rows: string[][];
}

/** A Condition whose target this world no longer has. */
interface DeadCondition {
  gate: HeldGate;
  not: boolean;
  /** Quoted. */
  condition: string;
  /** The row it sits in, quoted, when the row holds other Conditions too. */
  row: string | null;
  /** A stat Condition: the stat is missing from its owner, not deleted from the world. */
  stat: boolean;
}

/** A trait whose gate reads a stat whose regen the trait changes. */
interface OwnStatRead {
  gate: HeldGate;
  /** The stat's name, unquoted. */
  stat: string;
}

/** A percent Condition on a stat with no span. */
interface ZeroSpanCondition {
  gate: HeldGate;
  /** Quoted. */
  condition: string;
  /** The stat's name, unquoted. */
  stat: string;
}

/** A default that starts unselected on every owner that holds its gate. */
interface OffDefault {
  traitId: string;
  /** A link override's gate with its owner; absent for the original's gate. */
  gate?: HeldGate;
  /** The gate as its rows read, each Condition quoted. */
  requirements: string;
}

interface GateReport {
  /** Every Condition whose target this world no longer has, one per Condition. */
  unresolved: DeadCondition[];
  /** Rows that can never hold, with the row quoted. */
  deadRows: Array<{ gate: HeldGate; row: string }>;
  /** Never-unlockable sets across every owner, with a trait behind a deleted target counted as openable. */
  stuck: GateTrait[][];
  /** Sets whose requirements loop through an odd number of Not Conditions, under any persona choice. */
  unstable: GateTrait[][];
  /** Defaults that start unselected under every persona choice, outside the never-unlockable sets. */
  offDefaults: OffDefault[];
  /** Groups whose minimum an owner can't meet, under every persona choice that holds the owner. */
  picks: PickShortfall[];
  /** One per trait and stat: the gate reads a stat whose regen the trait changes. */
  ownStatReads: OwnStatRead[];
  /** Percent Conditions on a stat whose minimum equals its maximum. */
  zeroSpans: ZeroSpanCondition[];
  /** Same Owner Conditions on a global trait whose target only entities hold (Q6, Q14). */
  crossings: Array<{ gate: HeldGate; condition: string }>;
}

/** One group on one owner that can't meet its minimum. */
interface PickShortfall {
  /** `unreachable`: too few traits can unlock. `defaults`: the settled defaults fall short. */
  kind: 'unreachable' | 'defaults';
  owner: Owner | undefined;
  group: TraitGroup;
  min: number;
  /** The unlockable traits (`unreachable`) or the settled defaults (`defaults`) placed directly in the group. */
  count: number;
  /** The traits behind the finding: the stuck ones (`unreachable`) or the settled defaults (`defaults`). */
  traits: Trait[];
}

/**
 * The gate findings, worked out once per world object. A trait with a deleted target counts as openable for
 * the other two rules, so each root cause raises one finding: its dependents show once the author re-points it.
 * Each owner is checked as if picked: a trait is stuck only when it is stuck under every persona choice
 * that holds it.
 */
const gateReportsByWorld = new WeakMap<RuleWorld, GateReport>();
const gateReportOf = (world: RuleWorld): GateReport => {
  let report = gateReportsByWorld.get(world);
  if (report) return report;
  const traits = world.traits ?? [];
  const rowsOf = (gate: GateState | undefined): string[][] =>
    (gate?.rows ?? []).map((row) => row.conditions.map((c) => labelOf(c.clause, world)));
  const quotedRules = (rows: string[][]) => ruleText(rows.map((row) => row.map(quote)));

  // Stat Conditions read each stat's authored start, as the editor's authoring readers do (Q31).
  const stats = startingGateStats({ stats: world.stats, statGroups: world.statGroups, entities: world.entities ?? [] });
  const readOwners = (gate: HeldGate, req: StatRequirement): OwnerId[] => statReadOwners(world, stats, gate.owner.id, req);
  const statsRead = (gate: HeldGate, req: StatRequirement): GateStat[] => statsReadBy(world, stats, gate.owner.id, req);

  const plain = ownerWorldOf(world);
  const editor = { ...editorGateInput(plain), stats };
  const editorStates = gateStates(editor);
  const linksOf = new Map<OwnerId, ReadonlyMap<string, TraitLink>>(resolveOwners(plain, undefined).owners.map((b) => [b.id, b.linkOf]));
  const held: HeldGate[] = gateTrees(editor).flatMap((owner) => owner.traits.map((trait) => {
    const link = linksOf.get(owner.id)?.get(trait.id);
    return { owner, trait, ...(link ? { link } : {}), rows: rowsOf(gateOf(editorStates, owner.id, trait.id)) };
  }));
  // A linked copy reports only what its original does not: a Condition or a row its link override adds.
  const originals = new Map(editor.global.traits.map((t) => [t.id, t]));
  const inOriginal = (gate: HeldGate, req: TraitRequirement) =>
    conditionsOf(originals.get(gate.trait.id)?.requires).some((o) => sameRequirement(o, req));
  // A Blueprint original is never in play, so its same-owner stat Conditions are judged on each linked copy.
  const blueprinted = blueprintItemIds({ traits: world.traits ?? [], traitGroups: world.traitGroups ?? [] });
  const linkedIds = new Set(held.flatMap((g) => (g.link ? [g.trait.id] : [])));
  const perLink = (traitId: string, req: TraitRequirement) => req.kind === 'stat' && !req.owner && blueprinted.has(traitId);

  const requirementTexts = new Map<string, string>();
  const unresolved: DeadCondition[] = [];
  const openTraits = new Set<string>();
  const openLinks = new Set<string>();
  for (const gate of held) {
    if (gate.owner.id === null) requirementTexts.set(gate.trait.id, quotedRules(gate.rows));
    const rows = gate.trait.requires ?? [];
    gateOf(editorStates, gate.owner.id, gate.trait.id)?.rows.forEach((row, i) => row.conditions.forEach((c, j) => {
      if (!c.unresolved) return;
      const req = rows[i].all[j];
      // A switched-off stat is not missing: a trait can toggle it on, and the stats rules judge it.
      if (req.kind === 'stat' && statsRead(gate, req).some((s) => s.inert)) return;
      if (gate.link) {
        if (gate.link.overrides?.[gate.trait.id]?.requires) openLinks.add(pairKey(gate.link.id, gate.trait.id));
        if (perLink(gate.trait.id, req)) openTraits.add(gate.trait.id);
        else if (inOriginal(gate, req)) return;
      } else if (perLink(gate.trait.id, req) && linkedIds.has(gate.trait.id)) {
        return;
      } else {
        openTraits.add(gate.trait.id);
      }
      unresolved.push({
        gate, not: !!req.not, condition: quote(gate.rows[i][j]), row: row.conditions.length > 1 ? quote(rowText(gate.rows[i])) : null,
        stat: req.kind === 'stat',
      });
    }));
  }

  // A link reports only a Condition its own override adds; the original's gate reports the rest.
  const ownStatReads: OwnStatRead[] = [];
  const zeroSpans: ZeroSpanCondition[] = [];
  for (const gate of held) {
    const overridden = !!gate.link?.overrides?.[gate.trait.id]?.requires;
    // A gate leaves its trait's own rows out (Q32), but regen keeps moving the value turn by turn (Q34).
    const effects = traitStatRows({ modifiers: gate.trait.modifiers ?? [] }).filter((row) => row.facet === 'regen');
    const reported = new Set<string>();
    (gate.trait.requires ?? []).forEach((row, i) => row.all.forEach((req, j) => {
      if (req.kind !== 'stat' || (gate.link && (!overridden || inOriginal(gate, req)))) return;
      const read = statsRead(gate, req);
      const stat = labelOf(read[0]?.name ?? req.name ?? '', world);
      // An effect applies to the trait's owner, or to the global stat for a `target: 'global'` row.
      const readers = readOwners(gate, req);
      const changes = effects.some((row) => row.statId === req.id && readers.includes(row.target === 'global' ? null : gate.owner.id));
      if (changes && !reported.has(req.id)) {
        reported.add(req.id);
        ownStatReads.push({ gate, stat });
      }
      if (req.unit === 'percent' && read.length > 0 && read.every((s) => s.min === s.max)) {
        zeroSpans.push({ gate, condition: quote(gate.rows[i][j]), stat });
      }
    }));
  }
  const heldAt = new Map(held.map((g) => [pairKey(g.owner.id, g.trait.id), g]));
  const neverHolding = deadRows(editor);
  const deadInWorld = new Set(neverHolding.filter((r) => r.ownerId === null).map((r) => pairKey(r.traitId, String(r.row))));
  const sameRow = (a: TraitRequirementRow, b: TraitRequirementRow) =>
    a.all.length === b.all.length && a.all.every((x) => b.all.some((y) => sameRequirement(x, y)));
  const dead = neverHolding.flatMap((r) => {
    const gate = heldAt.get(pairKey(r.ownerId, r.traitId))!;
    const row = (gate.trait.requires ?? [])[r.row];
    const original = originals.get(r.traitId)?.requires ?? [];
    if (gate.link && original.some((o, i) => deadInWorld.has(pairKey(r.traitId, String(i))) && sameRow(o, row))) return [];
    return [{ gate, row: quote(rowText(gate.rows[r.row])) }];
  });

  // A pass over each persona choice: the owners it holds and how a gate finding names their traits.
  const passOver = (source: OwnerWorld, persona: PersonaRef) => {
    const resolved = resolveOwners(source, persona);
    const { owners } = resolved;
    const gate = { ...resolved.gate, stats };
    const byId = new Map(owners.map((b) => [b.id, b]));
    let states: GateStates | undefined;
    const named = (r: GateTraitRef): GateTrait => {
      const owner = r.ownerId === null ? undefined : byId.get(r.ownerId);
      const link = owner?.linkOf.get(r.traitId);
      states ??= gateStates({ ...gate, active: NO_ACTIVE });
      return {
        ownerId: r.ownerId,
        traitId: r.traitId,
        traitName: gateTreeOf(gate, r.ownerId)?.traits.find((t) => t.id === r.traitId)?.name ?? '',
        ownerName: entityNameOf(owner),
        ...(link ? { link } : {}),
        requirements: quotedRules(rowsOf(gateOf(states, r.ownerId, r.traitId))),
      };
    };
    return { owners: byId, gate, named, persona };
  };

  const openable = ownerWorldOf(world, { traits: openTraits, links: openLinks });
  const passes = personaChoices(world).map((persona) => {
    const pass = passOver(openable, persona);
    const holds = new Map(gateTrees(pass.gate).map((o) => [o.id, new Set(o.traits.map((t) => t.id))]));
    const sets = neverUnlockable(pass.gate);
    return { ...pass, holds, sets, stuck: new Set(sets.flat().map((r) => pairKey(r.ownerId, r.traitId))) };
  });
  const stuckEverywhere = (ownerId: OwnerId, traitId: string) =>
    passes.every((p) => !p.holds.get(ownerId)?.has(traitId) || p.stuck.has(pairKey(ownerId, traitId)));

  const reported = new Set<string>();
  const stuck = passes.flatMap((pass) => pass.sets.map((set) => set
    .filter((r) => !reported.has(pairKey(r.ownerId, r.traitId)) && stuckEverywhere(r.ownerId, r.traitId))
    .map((r) => {
      reported.add(pairKey(r.ownerId, r.traitId));
      return pass.named(r);
    }))
    .filter((set) => set.length > 0));

  // A loop that can't settle under one persona choice is a trap under that choice, so any pass reports it. It
  // reads every row, a row behind a deleted target included. A loop inside a larger one, or an earlier equal
  // one, stays quiet.
  const loops = personaChoices(world).flatMap((persona) => {
    const pass = passOver(plain, persona);
    return unstableCycles(pass.gate).map((set) => ({ keys: set.map((r) => pairKey(r.ownerId, r.traitId)), traits: set.map(pass.named) }));
  });
  const unstable = loops.filter((loop, i) => !loops.some((other, j) => j !== i
    && (other.keys.length > loop.keys.length || (other.keys.length === loop.keys.length && j < i))
    && loop.keys.every((k) => other.keys.includes(k)))).map((loop) => loop.traits);

  const input = { ...editorGateInput(openable), stats };
  // A link that overrides a trait's rows holds a gate of its own, judged apart from the original's.
  const overrideKey = (link: TraitLink | undefined, traitId: string): string | null =>
    (link?.overrides?.[traitId]?.requires ? pairKey(link.id, traitId) : null);
  const stuckIds = new Set([
    ...neverUnlockable(input).flat().filter((r) => r.ownerId === null).map((r) => r.traitId),
    ...stuck.flat().filter((t) => t.ownerId === null && !t.link).map((t) => t.traitId),
    ...stuck.flat().flatMap((t) => overrideKey(t.link, t.traitId) ?? []),
  ]);
  // Each owner settles its own defaults, so a default is off only when no owner keeps it under any persona.
  const everOff = new Set<string>();
  const everOn = new Set<string>();
  const overridden = new Map<string, GateTraitRef>();
  // Defaults settle on the stats a new game starts with: the picks' rows count, each Option at its default.
  const setupGate = (gate: Omit<GateInput, 'active'>, persona: PersonaRef): Omit<GateInput, 'active'> => {
    const statsOf = setupStatsOf({ ...world, entities: world.entities ?? [] }, persona);
    return { ...gate, statsOf, stats: statsOf(NO_ACTIVE) };
  };
  const settleInto = (gate: Omit<GateInput, 'active'>, linkOf: (ownerId: OwnerId, traitId: string) => TraitLink | undefined) => {
    const settled = settleDefaults(gate);
    const keyOf = (ownerId: OwnerId, traitId: string) => {
      const key = overrideKey(linkOf(ownerId, traitId), traitId);
      if (key !== null) overridden.set(key, { ownerId, traitId });
      return key ?? traitId;
    };
    for (const r of settled.turnedOff) everOff.add(keyOf(r.ownerId, r.traitId));
    for (const [ownerId, ids] of scopedEntries(settled.active)) {
      // An owner that keeps an overridden trait on also keeps the original quiet.
      for (const id of ids) everOn.add(id).add(keyOf(ownerId, id));
    }
    return settled;
  };
  const settledByPass = passes.map((pass) => settleInto(setupGate(pass.gate, pass.persona), (ownerId, traitId) =>
    (ownerId === null ? undefined : pass.owners.get(ownerId)?.linkOf.get(traitId))).active);
  for (const persona of personaChoices(world)) settleInto(setupGate({ ...input, persona }, persona), (ownerId, traitId) => linksOf.get(ownerId)?.get(traitId));
  const isOff = (key: string) => !stuckIds.has(key) && everOff.has(key) && !everOn.has(key);
  const offDefaults: OffDefault[] = [
    ...traits.filter((t) => isOff(t.id)).map((t) => ({ traitId: t.id, requirements: requirementTexts.get(t.id) ?? '' })),
    ...[...overridden].filter(([key]) => isOff(key)).flatMap(([, r]) => {
      const gate = heldAt.get(pairKey(r.ownerId, r.traitId));
      return gate ? [{ traitId: r.traitId, gate, requirements: quotedRules(gate.rows) }] : [];
    }),
  ];

  // A group is short only when it is short under every persona choice that holds its owner. A group with an
  // unreachable minimum leaves its defaults to that finding, as does a minimum above the maximum.
  const shortfallsByGroup = new Map<string, { runs: number; unreachable: PickShortfall[]; defaults: PickShortfall[] }>();
  passes.forEach((pass, i) => {
    for (const owner of gateTrees(pass.gate)) {
      const started = activeOf(settledByPass[i], owner.id);
      for (const group of owner.groups) {
        const min = group.minPicks ?? 0;
        const resolvedOwner = owner.id === null ? undefined : pass.owners.get(owner.id);
        const direct = owner.traits.filter((t) => (t.groupId ?? null) === group.id);
        const entry = shortfallsByGroup.get(pairKey(owner.id, group.id)) ?? { runs: 0, unreachable: [], defaults: [] };
        shortfallsByGroup.set(pairKey(owner.id, group.id), entry);
        entry.runs++;
        const stuckHere = direct.filter((t) => pass.stuck.has(pairKey(owner.id, t.id)));
        if (min > direct.length - stuckHere.length) {
          entry.unreachable.push({ kind: 'unreachable', owner: resolvedOwner, group, min, count: direct.length - stuckHere.length, traits: stuckHere });
        }
        const state = groupPickState(group, owner.traits, started);
        if (state.short) {
          const on = new Set(started);
          entry.defaults.push({ kind: 'defaults', owner: resolvedOwner, group, min, count: state.count, traits: direct.filter((t) => on.has(t.id)) });
        }
      }
    }
  });
  const picks: PickShortfall[] = [];
  for (const { runs, unreachable, defaults } of shortfallsByGroup.values()) {
    if (unreachable.length === runs) picks.push(unreachable[0]);
    else if (defaults.length === runs && defaults[0].min <= (defaults[0].group.maxPicks ?? Infinity)) picks.push(defaults[0]);
  }

  // A global trait's Same Owner reads global scope only, so it never pairs with an entity's item (Q6).
  const global = offeredWorldTraits(traits, world.traitGroups ?? []);
  const globalIds = new Set([...global.traits, ...global.groups].map((item) => item.id));
  const entityHolds = (req: TraitRequirement): boolean => (req.kind === 'stat'
    ? Object.values(stats.owners).some((set) => !!set[req.id])
    : req.kind !== 'playingAs' && req.kind !== 'item' && editor.owners.some((o) => (req.kind === 'trait' ? o.traits : o.groups).some((x) => x.id === req.id)));
  const crossings = held.filter((gate) => gate.owner.id === null && global.traits.some((t) => t.id === gate.trait.id))
    .flatMap((gate) => (gate.trait.requires ?? []).flatMap((row, i) => row.all.flatMap((req, j) => {
      if (req.kind === 'playingAs' || req.kind === 'time' || req.kind === 'weather' || req.kind === 'opening' || req.kind === 'item' || req.kind === 'option' || req.owner) return [];
      const isGlobal = req.kind === 'stat' ? !!stats.global[req.id] : globalIds.has(req.id);
      return !isGlobal && entityHolds(req) ? [{ gate, condition: quote(gate.rows[i][j]) }] : [];
    })));

  report = { unresolved, deadRows: dead, stuck, unstable, offDefaults, picks, ownStatReads, zeroSpans, crossings };
  gateReportsByWorld.set(world, report);
  return report;
};

/** A world or owned trait by its id, opening its own row. */
const traitItem = (id: string, world: RuleWorld): FindingItem => namedItem(id, everyTrait(world).find((t) => t.id === id)?.name, world);

/** A link as a finding opens it: its own row in the Traits tree, named by what it brings. */
const linkItem = (link: TraitLink, name: string | undefined, world: RuleWorld): FindingItem =>
  namedItem(link.id, name ?? link.originalName, world, 'traits');

/** The rows a finding opens, once each: a trait a link brings opens the link. */
const uniqueItems = (items: FindingItem[]): FindingItem[] =>
  items.filter((item, i) => items.findIndex((other) => other.id === item.id) === i);

/** A never-unlockable set as one line: the owner's own words when one owner holds the whole set. */
function stuckMessage(set: GateTrait[], world: RuleWorld): string {
  const name = (text: string) => quote(labelOf(text, world));
  const traits = listNames(set.map((t) => name(t.traitName)));
  const ownerIds = new Set(set.map((t) => (t.ownerName === null ? null : t.ownerId)));
  const ownerLabel = ownerIds.size === 1 ? set[0].ownerName : null;
  if (ownerLabel === null) {
    return `${onOwners(set, world)} can never unlock, because no pick or persona meets ${set.length === 1 ? 'its' : 'their'} requirements`;
  }
  const verb = set.every((t) => t.link) ? 'links' : 'has';
  if (set.length === 1) {
    return `${name(ownerLabel)} ${verb} ${traits} but can never meet ${set[0].requirements}, so it never unlocks`;
  }
  return `${name(ownerLabel)} ${verb} ${traits}, which can never unlock, because nothing ${name(ownerLabel)} can have meets their requirements`;
}

/** Each trait of a gate finding by name, with its owner when an entity owns it. */
const onOwners = (set: GateTrait[], world: RuleWorld): string => {
  const name = (text: string) => quote(labelOf(text, world));
  return listNames(set.map((t) => onOwner(name(t.traitName), t.ownerName === null ? null : name(t.ownerName))));
};

/** The rows a gate finding opens: a trait a link brings opens the link. */
const gateItems = (set: GateTrait[], world: RuleWorld): FindingItem[] =>
  uniqueItems(set.map((t) => (t.link ? linkItem(t.link, t.traitName, world) : namedItem(t.traitId, t.traitName, world))));

const traitRequirementNeverUnlockable: Rule = {
  id: 'trait-requirement-never-unlockable',
  severity: 'error',
  section: 'traits',
  summary: (count) => `${count} sets of traits can never unlock`,
  check: (world) => gateReportOf(world).stuck.map((set) => finding(traitRequirementNeverUnlockable, stuckMessage(set, world), gateItems(set, world))),
};

const traitRequirementUnstable: Rule = {
  id: 'trait-requirement-unstable',
  severity: 'error',
  section: 'traits',
  summary: (count) => `${count} sets of traits can never settle`,
  check: (world) => gateReportOf(world).unstable.map((set) => {
    return finding(
      traitRequirementUnstable,
      `${onOwners(set, world)} can never settle, because their requirements loop through a Not`,
      gateItems(set, world),
    );
  }),
};

/** The trait a held gate belongs to, as a finding names it, and the row it opens. */
const heldItem = (gate: HeldGate, world: RuleWorld): FindingItem =>
  (gate.link ? linkItem(gate.link, gate.trait.name, world) : namedItem(gate.trait.id, gate.trait.name, world));

/** The trait a held gate belongs to, as a finding names it, with the entity that links it. */
const subjectOf = (gate: HeldGate, item: FindingItem, world: RuleWorld): string =>
  onOwner(quote(item.name), gate.link ? quote(labelOf(gate.owner.name, world)) : null);

const traitRequirementUnresolved: Rule = {
  id: 'trait-requirement-unresolved',
  severity: 'error',
  section: 'traits',
  summary: (count) => `${count} requirements name something this world no longer has`,
  check: (world) => gateReportOf(world).unresolved.map(({ gate, not, condition, row, stat }) => {
    const item = heldItem(gate, world);
    const subject = subjectOf(gate, item, world);
    // The world lost a Not Condition's target, not the "not" the chip reads.
    const gone = stat ? 'which names a stat its owner doesn’t have'
      : not ? 'which names something this world no longer has' : 'which this world no longer has';
    return finding(
      traitRequirementUnresolved,
      `${subject} requires ${condition}, ${gone}${row ? `, so ${row} never holds` : ''}`,
      [item],
    );
  }),
};

const traitRequirementRowNeverHolds: Rule = {
  id: 'trait-requirement-row-never-holds',
  severity: 'warning',
  section: 'traits',
  summary: (count) => `${count} requirement rows can never hold`,
  check: (world) => gateReportOf(world).deadRows.map(({ gate, row }) => {
    const item = heldItem(gate, world);
    const subject = gate.link ? `${quote(labelOf(gate.owner.name, world))} links ${quote(item.name)} with` : `${quote(item.name)} has`;
    return finding(traitRequirementRowNeverHolds, `${subject} a row that can never hold: ${row}`, [item]);
  }),
};

const traitRequirementGlobalSameOwner: Rule = {
  id: 'trait-requirement-global-same-owner',
  severity: 'warning',
  section: 'traits',
  summary: (count) => `${count} global traits require an entity's item from the same owner`,
  check: (world) => gateReportOf(world).crossings.map(({ gate, condition }) => {
    const item = heldItem(gate, world);
    return finding(
      traitRequirementGlobalSameOwner,
      `${quote(item.name)} is a global trait and requires ${condition} from the same owner. Only entities have it, so the requirement never holds. Pick ${quote('You')} or an entity as the owner.`,
      [item],
    );
  }),
};

const traitGateReadsOwnStat: Rule = {
  id: 'trait-gate-reads-own-stat',
  severity: 'warning',
  section: 'traits',
  summary: (count) => `${count} traits require a stat whose regen they change`,
  check: (world) => gateReportOf(world).ownStatReads.map(({ gate, stat }) => {
    const item = heldItem(gate, world);
    const subject = subjectOf(gate, item, world);
    return finding(
      traitGateReadsOwnStat,
      `${subject} requires ${quote(stat)} and changes the Regen of ${quote(stat)}. Its own Regen can switch it off. Base the requirement on another stat.`,
      [item],
    );
  }),
};

const requirementPercentZeroSpan: Rule = {
  id: 'requirement-percent-zero-span',
  severity: 'warning',
  section: 'traits',
  summary: (count) => `${count} percent requirements read a stat with no range`,
  check: (world) => gateReportOf(world).zeroSpans.map(({ gate, condition, stat }) => {
    const item = heldItem(gate, world);
    const subject = subjectOf(gate, item, world);
    return finding(
      requirementPercentZeroSpan,
      `${subject} requires ${condition}, but ${quote(stat)} has the same min and max, so it always reads 0%. Use a raw number or widen its range.`,
      [item],
    );
  }),
};

const traitDefaultGated: Rule = {
  id: 'trait-default-gated',
  severity: 'warning',
  section: 'traits',
  summary: (count) => `${count} default traits start unselected because their requirements aren’t met`,
  check: (world) => {
    return gateReportOf(world).offDefaults.map(({ traitId, gate, requirements }) => {
      const item = gate ? heldItem(gate, world) : traitItem(traitId, world);
      const subject = onOwner(quote(item.name), gate?.link ? quote(labelOf(gate.owner.name, world)) : null);
      return finding(
        traitDefaultGated,
        `${subject} is a default but starts unselected, because no starting default or persona choice meets ${requirements}`,
        [item],
      );
    });
  },
};

// ── Image Visibility rules ────────────────────────────────────────────────────────────────────────────────

/** A Condition on one gallery image that names something its owner no longer has. */
interface DeadImageCondition {
  entity: Entity;
  /** 1-based, in the entity's gallery order. */
  position: number;
  /** Quoted. */
  condition: string;
  /** The row it sits in, quoted, when the row holds other Conditions too. */
  row: string | null;
  /** A stat Condition: the stat is missing from its owner, not deleted from the world. */
  stat: boolean;
}

/** A percent Condition in an image rule on a stat whose min equals its max. */
interface ZeroSpanImageCondition {
  entity: Entity;
  /** 1-based slot in the gallery. */
  position: number;
  /** Quoted. */
  condition: string;
  /** The stat's name, unquoted. */
  stat: string;
}

interface ImageRuleReport {
  missing: DeadImageCondition[];
  /** Entities whose every image carries a rule, with no complementary pair and no full set of required picks. */
  hideable: Entity[];
  zeroSpans: ZeroSpanImageCondition[];
}

/** The image-rule findings, once per world object. A ruled image reads as a stand-in trait on its entity's owner,
 *  so a Condition resolves as it does in a trait gate. */
/** The most pick combinations the all-hideable check walks before it gives up and reports. */
const MAX_PICK_COMBINATIONS = 4096;

/** Whether every way to fill the required groups the rows name leaves a row holding. A row counts when each
 *  Condition is a plain same-owner trait placed directly in a group with a minimum and maximum of one. */
export const picksCoveredBy = (
  input: GateInput, owners: readonly GateOwner[], ownerId: OwnerId, images: readonly { requires?: TraitRequirementRow[] }[],
): boolean => {
  const globals = globalItems(input).traits;
  const own = owners.find((o) => o.id === ownerId);
  const picks = new Map<string, string[]>();
  const rows: string[][] = [];
  for (const row of images.flatMap((img) => img.requires ?? [])) {
    const found = row.all.map((req) => {
      if (req.kind !== 'trait' || req.not || req.owner) return null;
      // Same Owner reads the entity's own trait, else a global one (Q10).
      const tree = own?.traits.some((t) => t.id === req.id) ? own : globals.has(req.id) ? gateTreeOf(input, null) : undefined;
      const groupId = tree?.traits.find((t) => t.id === req.id)?.groupId;
      const group = tree?.groups.find((g) => g.id === groupId);
      return tree && group?.minPicks === 1 && group.maxPicks === 1 ? { tree, group, id: req.id } : null;
    });
    // Any other row only adds showings, so the cover must come without it.
    if (found.some((f) => !f)) continue;
    for (const f of found) picks.set(`${scopeKey(f!.tree.id)} ${f!.group.id}`, f!.tree.traits.filter((t) => t.groupId === f!.group.id).map((t) => t.id));
    rows.push(found.map((f) => f!.id));
  }
  const groups = [...picks.values()];
  if (!rows.length || groups.reduce((n, g) => n * g.length, 1) > MAX_PICK_COMBINATIONS) return false;
  const holds = (chosen: string[], rest: string[][]): boolean => (rest.length === 0
    ? rows.some((ids) => ids.every((id) => chosen.includes(id)))
    : rest[0].every((pick) => holds([...chosen, pick], rest.slice(1))));
  return holds([], groups);
};

const imageReportsByWorld = new WeakMap<RuleWorld, ImageRuleReport>();
const imageReportOf = (world: RuleWorld): ImageRuleReport => {
  let report = imageReportsByWorld.get(world);
  if (report) return report;
  const ruled = (world.entities ?? []).map((entity) => ({ entity, images: entityImages(entity, world.worldOverview?.mediaList) }))
    .filter(({ images }) => images.some((img) => img.requires?.length));
  const stats = startingGateStats({ stats: world.stats, statGroups: world.statGroups, entities: world.entities ?? [] });
  const imageId = (entity: Entity, i: number) => `image\u0000${entity.id}\u0000${i}`;
  const asTrait = (entity: Entity, i: number, requires: TraitRequirementRow[]): Trait =>
    ({ id: imageId(entity, i), name: '', modifiers: [], requires });
  const input = editorGateInput(ownerWorldOf(world));
  const ownerOf = (entity: Entity, images: readonly GalleryImage[]): GateOwner => {
    const existing = input.owners.find((o) => o.id === entity.id);
    const imageTraits = images.flatMap((img, i) => (img.requires?.length ? [asTrait(entity, i, img.requires)] : []));
    return { id: entity.id, name: entity.name ?? '', groups: [], ...existing, traits: [...(existing?.traits ?? []), ...imageTraits] };
  };
  const swapped = new Map(ruled.map(({ entity, images }) => [entity.id, ownerOf(entity, images)]));
  const owners = [...input.owners.map((o) => swapped.get(o.id) ?? o), ...[...swapped.values()].filter((o) => !input.owners.some((x) => x.id === o.id))];
  const states = gateStates({ ...input, owners, stats });
  const readFrom = (entity: Entity, req: StatRequirement): OwnerId[] => statReadOwners(world, stats, entity.id, req);
  const picksCovered = (ownerId: string, images: readonly GalleryImage[]): boolean => picksCoveredBy(input, owners, ownerId, images);

  const missing: DeadImageCondition[] = [];
  const hideable: Entity[] = [];
  const zeroSpans: ZeroSpanImageCondition[] = [];
  for (const { entity, images } of ruled) {
    const stateOf = (i: number) => gateOf(states, entity.id, imageId(entity, i));
    images.forEach((img, i) => (img.requires ?? []).forEach((row, r) => row.all.forEach((req, c) => {
      const state = stateOf(i)?.rows[r]?.conditions[c];
      if (req.kind === 'stat' && req.unit === 'percent' && !state?.unresolved) {
        const read = readFrom(entity, req).flatMap((id) => statSetOf(stats, id)?.[req.id] ?? []);
        if (read.length > 0 && read.every((s) => s.min === s.max)) {
          zeroSpans.push({ entity, position: i + 1, condition: quote(labelOf(state!.clause, world)), stat: labelOf(read[0].name, world) });
        }
      }
      if (!state?.unresolved) return;
      // A switched-off stat is not missing: the stats rules judge it.
      if (req.kind === 'stat' && readFrom(entity, req).some((id) => statSetOf(stats, id)?.[req.id]?.inert)) return;
      const texts = stateOf(i)!.rows[r].conditions.map((cond) => labelOf(cond.clause, world));
      missing.push({
        entity, position: i + 1, condition: quote(texts[c]), row: row.all.length > 1 ? quote(rowText(texts)) : null, stat: req.kind === 'stat',
      });
    })));
    // An empty row always holds, so its image never hides.
    if (!images.every((img) => img.requires?.length && img.requires.every((row) => row.all.length))) continue;
    // Two complementary Conditions (X and not X, or `> n` and `<= n` on one reading), each alone in the only
    // row of its image, always leave one image showing.
    const single = images.flatMap((img, i) => {
      const req = img.requires?.length === 1 && img.requires[0].all.length === 1 ? img.requires[0].all[0] : null;
      return req && !stateOf(i)?.rows[0]?.conditions[0]?.unresolved ? [req] : [];
    });
    const covered = single.some((a, i) => single.some((b, j) => j > i && complementary(a, b))) || picksCovered(entity.id, images);
    if (!covered) hideable.push(entity);
  }
  report = { missing, hideable, zeroSpans };
  imageReportsByWorld.set(world, report);
  return report;
};

const imageRuleMissingTarget: Rule = {
  id: 'image-rule-missing-target',
  severity: 'error',
  section: 'entities',
  summary: (count) => `${count} image rules name something their owner doesn’t have`,
  check: (world) => imageReportOf(world).missing.map(({ entity, position, condition, row, stat }) => {
    const item = asItem(entity, world);
    const gone = stat ? 'which names a stat its owner doesn’t have' : 'which this world no longer has';
    return finding(
      imageRuleMissingTarget,
      `${quote(item.name)}, image ${position} requires ${condition}, ${gone}${row ? `, so ${row} never holds` : ''}`,
      [item],
    );
  }),
};

const entityImagesAllHideable: Rule = {
  id: 'entity-images-all-hideable',
  severity: 'warning',
  section: 'entities',
  summary: (count) => `${count} entities can end up with no image`,
  check: (world) => imageReportOf(world).hideable.map((entity) => {
    const item = asItem(entity, world);
    return finding(
      entityImagesAllHideable,
      `${quote(item.name)} can end up with no image. Every image has a Visibility Rule, and the rules cover neither a Condition and its opposite nor every pick of a required one-pick group.`,
      [item],
    );
  }),
};

const imageRulePercentZeroSpan: Rule = {
  id: 'image-rule-percent-zero-span',
  severity: 'warning',
  section: 'entities',
  summary: (count) => `${count} image rules read a percent of a stat with no range`,
  check: (world) => imageReportOf(world).zeroSpans.map(({ entity, position, condition, stat }) => {
    const item = asItem(entity, world);
    return finding(
      imageRulePercentZeroSpan,
      `${quote(item.name)}, image ${position} requires ${condition}, but ${quote(stat)} has the same min and max, so it always reads 0%. Use a raw number or widen its range.`,
      [item],
    );
  }),
};

// ── Layered Image rules ───────────────────────────────────────────────────────────────────────────────────

/** What a rig's Variant rules read: an entity, a location (the persona), or any subject (an item, or a rig no slot links). */
interface RigSubject { owner: OwnerId; kind: 'entity' | 'location' | 'anywhere'; name?: string }

/** `whose` is who lacks the target: an entity's name, else the world. */
interface RigMissing { rig: LayeredMediaEntry; layer: MediaLayer; variant: LayerVariant; condition: string; row: string | null; whose: string; stat: boolean }
interface RigReport {
  missing: RigMissing[];
  /** Rigs whose bottom Layer can resolve empty, with the reason after "the bottom Layer". */
  emptyBottom: Array<{ rig: LayeredMediaEntry; layer: MediaLayer; why: string }>;
  noLayers: LayeredMediaEntry[];
}

const rigReportsByWorld = new WeakMap<RuleWorld, RigReport>();
const rigReportOf = (world: RuleWorld): RigReport => {
  let report = rigReportsByWorld.get(world);
  if (report) return report;
  report = { missing: [], emptyBottom: [], noLayers: [] };
  const media = world.worldOverview?.mediaList;
  const rigs = Object.values(media ?? {}).filter((e): e is LayeredMediaEntry => e.kind === 'layered');
  if (rigs.length === 0) { rigReportsByWorld.set(world, report); return report; }
  const stats = startingGateStats({ stats: world.stats, statGroups: world.statGroups, entities: world.entities ?? [] });
  const input = editorGateInput(ownerWorldOf(world), stats);
  const entityIds = (world.entities ?? []).map((e) => e.id);
  const subjectsOf = (rig: LayeredMediaEntry): RigSubject[] => {
    const links = (list: GalleryLink[]) => list.some((l) => 'mediaId' in l && l.mediaId === rig.id);
    const found: RigSubject[] = [
      ...(world.entities ?? []).filter((e) => links(galleryLinks(e))).map((e): RigSubject => ({ owner: e.id, kind: 'entity', name: e.name })),
      ...((world.locations ?? []).some((l) => links(locationLinks(l))) ? [{ owner: null, kind: 'location' } as RigSubject] : []),
      ...((world.items ?? []).some((i) => links(galleryLinks(i))) ? [{ owner: null, kind: 'anywhere' } as RigSubject] : []),
    ];
    return found.length ? found : [{ owner: null, kind: 'anywhere' }];
  };
  /** Each Condition's state for the subject. A subject with no one owner holds a Condition unresolved only when no owner resolves it. */
  const statesFor = (subject: RigSubject, rows: TraitRequirementRow[]): RowState[] => {
    if (subject.kind === 'entity') return ruleStates(input, subject.owner, rows);
    // A location reads the persona, and any persona the world can play may read it (Q7). An item reads its
    // instance's owner, so any owner may; a rig no slot links reads any subject.
    const tries = subject.kind === 'location'
      ? personaChoices(world).map((persona) => locationRuleStates({ ...input, persona }, rows))
      : [null, ...entityIds].map((id) => ruleStates(input, id, rows));
    return tries[0].map((row, r) => ({
      ...row, conditions: row.conditions.map((c, k) => ({ ...c, unresolved: tries.every((t) => t[r].conditions[k].unresolved) })),
    }));
  };
  /** The owners whose tree a Condition with no owner reads: the played entity for each persona of a location, else the subject. */
  const readers = (subject: RigSubject): OwnerId[] => (subject.kind === 'location'
    ? personaChoices(world).map((persona) => playedEntityIds(persona, world.entities)[0] ?? null)
    : [subject.owner]);
  const inertFor = (subject: RigSubject, req: StatRequirement): boolean =>
    (subject.kind === 'entity' ? statReadOwners(world, stats, subject.owner, req) : [null, ...entityIds])
      .some((id) => statSetOf(stats, id)?.[req.id]?.inert);

  for (const rig of rigs) {
    const subjects = subjectsOf(rig);
    if (rig.layers.length === 0) { report.noLayers.push(rig); continue; }
    const seen = new Set<string>();
    rig.layers.forEach((layer) => layer.variants.forEach((variant, v) => {
      // A Variant whose image is gone shows nothing; deleting an image removes it from every Layer (Q28).
      if (!mediaEntry(media, variant.mediaId, 'image') || !variant.requires?.length) return;
      for (const subject of subjects) {
        const states = statesFor(subject, variant.requires!);
        variant.requires!.forEach((row, r) => row.all.forEach((req, c) => {
          const state = states[r]?.conditions[c];
          const key = `${layer.id}\n${v}\n${r}\n${c}\n${subject.kind === 'entity' ? subject.owner : ''}`;
          if (!state?.unresolved || seen.has(key)) return;
          if (req.kind === 'stat' && inertFor(subject, req)) return;
          seen.add(key);
          const texts = states[r].conditions.map((cond) => labelOf(cond.clause, world));
          report!.missing.push({
            rig, layer, variant, condition: quote(texts[c]), row: row.all.length > 1 ? quote(rowText(texts)) : null,
            whose: subject.name ? quote(subject.name) : 'this world', stat: req.kind === 'stat',
          });
        }));
      }
    }));
    const bottom = rig.layers[0];
    const shows = bottom.variants.filter((variant) => mediaEntry(media, variant.mediaId, 'image'));
    if (shows.length === 0) {
      report.emptyBottom.push({ rig, layer: bottom, why: 'has no Variant with an image, so it shows nothing' });
      continue;
    }
    // An empty rule or an empty row always holds, so that Variant never hides.
    if (!shows.every((variant) => variant.requires?.length && variant.requires.every((row) => row.all.length))) continue;
    const uncovered = subjects.some((subject) => {
      const single = shows.flatMap((variant) => {
        const req = variant.requires!.length === 1 && variant.requires![0].all.length === 1 ? variant.requires![0].all[0] : null;
        return req && !statesFor(subject, variant.requires!)[0]?.conditions[0]?.unresolved ? [req] : [];
      });
      return !(single.some((a, i) => single.some((b, j) => j > i && complementary(a, b)))
        || readers(subject).some((owner) => picksCoveredBy(input, input.owners, owner, shows)));
    });
    if (uncovered) {
      report.emptyBottom.push({
        rig, layer: bottom,
        why: 'can show nothing. Every Variant has a Visibility Rule, and the rules cover neither a Condition and its opposite nor every pick of a required one-pick group',
      });
    }
  }
  rigReportsByWorld.set(world, report);
  return report;
};

/** A Layered Image's Media card as a finding opens it. */
export const rigItem = (rig: Pick<LayeredMediaEntry, 'id' | 'name'>): FindingItem => ({ id: rig.id, name: rig.name, section: 'media' });

/** "“Rig · Layer”", the way a finding names one Layer of a rig. */
export const layerRef = (rig: Pick<LayeredMediaEntry, 'name'>, layer: Pick<MediaLayer, 'name'>): string => quote(`${rig.name} · ${layer.name}`);

const layeredRuleMissingTarget: Rule = {
  id: 'layered-rule-missing-target',
  severity: 'error',
  section: 'media',
  summary: (count) => `${count} Layered Image rules name something their subject doesn’t have`,
  check: (world) => rigReportOf(world).missing.map(({ rig, layer, variant, condition, row, whose, stat }) => finding(
    layeredRuleMissingTarget,
    `${layerRef(rig, layer)}, ${quote(world.worldOverview?.mediaList?.[variant.mediaId]?.name || 'Unnamed')} requires ${condition}, `
    + `${stat ? 'a stat' : 'something'} that ${whose} doesn’t have${row ? `, so ${row} never holds` : ''}`,
    [rigItem(rig)],
  )),
};

const layeredBottomEmpty: Rule = {
  id: 'layered-bottom-empty',
  severity: 'warning',
  section: 'media',
  summary: (count) => `${count} Layered Images can lose the bottom Layer`,
  check: (world) => rigReportOf(world).emptyBottom.map(({ rig, layer, why }) => finding(
    layeredBottomEmpty, `${layerRef(rig, layer)} is the bottom Layer and ${why}`, [rigItem(rig)],
  )),
};

const layeredNoLayers: Rule = {
  id: 'layered-no-layers',
  severity: 'warning',
  section: 'media',
  summary: (count) => `${count} Layered Images have no Layers`,
  check: (world) => rigReportOf(world).noLayers.map((rig) => finding(
    layeredNoLayers, `${quote(rig.name)} has no Layers, so it draws nothing`, [rigItem(rig)],
  )),
};

/**
 * The size-mismatch row. A head without a `check` because pixel sizes come from decoding the images, which
 * the synchronous pass can't do; `lib/testBench/layeredSizes` raises its findings from the decoded sizes.
 */
export const LAYERED_SIZE_MISMATCH: RuleHead = {
  id: 'layered-size-mismatch',
  severity: 'warning',
  section: 'media',
  summary: (count) => `${count} Layered Image Variants differ in size from their canvas`,
};

/**
 * The Weather Mask aspect row. A head without a `check` for the same reason as the size row; the findings come
 * from `lib/testBench/maskAspects`.
 */
export const MASK_ASPECT_MISMATCH: RuleHead = {
  id: 'mask-aspect-mismatch',
  severity: 'warning',
  section: 'locations',
  advanced: true,
  summary: (count) => `${count} Weather Masks differ in shape from their picture`,
};

// ── Trait links ───────────────────────────────────────────────────────────────────────────────────────────

/** Why a link adds nothing to its owner's tree. */
type Redundancy =
  | { reason: 'reached'; by: TraitLink }
  | { reason: 'duplicate' };

/** Why the link at `i` of `links`, in tree order, adds nothing, or null when it adds something. */
function redundancyOf(
  lists: Pick<OwnerWorld, 'traits' | 'traitGroups'>, links: readonly TraitLink[], i: number,
): Redundancy | null {
  const link = links[i];
  const by = links.find((other) => other.kind === 'group' && other.originalId !== link.originalId
    && broughtIds(lists, other.originalId).includes(link.originalId));
  if (by) return { reason: 'reached', by };
  return links.slice(0, i).some((other) => other.originalId === link.originalId) ? { reason: 'duplicate' } : null;
}

/** What follows "“Albus” links “Smite”" in a redundant-link finding. */
function redundancyTail(why: Redundancy, originalName: (link: TraitLink) => string): string {
  return why.reason === 'reached' ? `, which its link to ${quote(originalName(why.by))} already brings` : ' twice';
}

const traitLinkRedundant: Rule = {
  id: 'trait-link-redundant',
  severity: 'warning',
  section: 'traits',
  summary: (count) => `${count} links bring a trait or group their owner already has`,
  // Any owner can hold one original twice through a linked group.
  check: (world) => {
    const lists = { traits: world.traits ?? [], traitGroups: world.traitGroups ?? [] };
    const originalName = (link: TraitLink) => labelOf(originalOf(lists, link.originalId)?.item.name ?? link.originalName, world);
    return (world.entities ?? []).flatMap((entity) => {
      const links = linksInTreeOrder(entity);
      const owner = quote(labelOf(entity.name ?? '', world));
      return links.flatMap((link, i) => {
        if (!originalOf(lists, link.originalId)) return [];
        const why = redundancyOf(lists, links, i);
        if (!why) return [];
        const item = linkItem(link, originalName(link), world);
        return [finding(traitLinkRedundant, `${owner} links ${quote(item.name)}${redundancyTail(why, originalName)}`, [item])];
      });
    });
  },
};

// ── Blueprints and copies ─────────────────────────────────────────────────────────────────────────────────

/** Every owner's tree with no persona picked, walked once per world object. */
const resolvedByWorld = new WeakMap<RuleWorld, { global: GlobalTree; owners: Map<string, Owner> }>();
const resolvedOf = (world: RuleWorld): { global: GlobalTree; owners: Map<string, Owner> } => {
  let resolved = resolvedByWorld.get(world);
  if (!resolved) {
    const { global, owners } = resolveOwners(ownerWorldOf(world), undefined);
    resolved = { global, owners: new Map(owners.map((b) => [b.id, b])) };
    resolvedByWorld.set(world, resolved);
  }
  return resolved;
};

/** Each entity owner with no persona picked, by id. */
const ownersOf = (world: RuleWorld): Map<string, Owner> => resolvedOf(world).owners;

/** Every tree a group rule reads: global scope's, with no owner, then each entity owner's. */
const treesOf = (world: RuleWorld): { owner: Owner | undefined; tree: Pick<Owner, 'traits' | 'groups'> }[] => {
  const { global, owners } = resolvedOf(world);
  return [{ owner: undefined, tree: global }, ...[...owners.values()].map((owner) => ({ owner, tree: owner }))];
};

/** The copies each entity needs, with why, reconciled once per world object; two rules read it. */
const needsByWorld = new WeakMap<RuleWorld, Map<string, Map<string, CopyNeed>>>();
const needsOf = (world: RuleWorld): Map<string, Map<string, CopyNeed>> => {
  let needs = needsByWorld.get(world);
  if (!needs) {
    needs = copyNeeds({ ...ownerWorldOf(world), placeholders: world.placeholders ?? [], placeholderGroups: world.placeholderGroups ?? [] });
    needsByWorld.set(world, needs);
  }
  return needs;
};

/** A copy with the entity that owns it. */
interface OwnedCopy {
  owner: Entity;
  copy: Placeholder & { blueprintId: string };
}

/** Copy id → the copy and its owner, walked once per world object. */
const copiesByWorld = new WeakMap<RuleWorld, Map<string, OwnedCopy>>();
const copiesOf = (world: RuleWorld): Map<string, OwnedCopy> => {
  let copies = copiesByWorld.get(world);
  if (!copies) {
    copies = new Map();
    for (const owner of world.entities ?? []) {
      for (const p of owner.placeholders ?? []) if (p.blueprintId) copies.set(p.id, { owner, copy: { ...p, blueprintId: p.blueprintId } });
    }
    copiesByWorld.set(world, copies);
  }
  return copies;
};

/** A copy as the tree names it, `Owner.Blueprint`, opening the copy's row. */
const copyItem = ({ owner, copy }: OwnedCopy, world: RuleWorld): FindingItem => {
  const blueprint = (world.placeholders ?? []).find((p) => p.id === copy.blueprintId);
  return { id: copy.id, name: copyName(asItem(owner, world).name, labelOf(blueprint?.name ?? copy.name, world)), section: 'placeholders' };
};

/** A trait on an owner as a finding opens it: the link that brought it, else the trait. */
const ownerTraitItem = (item: Trait | TraitGroup, owner: Owner | undefined, world: RuleWorld): FindingItem => {
  const link = owner?.linkOf.get(item.id);
  return link ? linkItem(link, item.name, world) : namedItem(item.id, item.name, world, 'traits');
};

const traitStatNoTarget: Rule = {
  id: 'trait-stat-no-target',
  severity: 'warning',
  section: 'traits',
  summary: (count) => `${count} entity traits change stats that their entity doesn’t own`,
  // A blank row is an edit in progress. A trait on any entity may also name a global stat.
  check: (world) => {
    const statWorld = { stats: world.stats ?? [], statGroups: world.statGroups ?? [] };
    const globalStats = new Set(globalStatsOf(statWorld.stats, statWorld.statGroups).map((s) => s.id));
    const owners = ownersOf(world);
    return (world.entities ?? []).flatMap((entity) => {
      const owner = owners.get(entity.id);
      if (!owner) return [];
      const own = new Set(resolvedEntityStats(statWorld, entity).map((s) => s.id));
      const namesOwnedStat = (row: StatRow) => !row.statId || statRowSide(row, own, globalStats) !== null;
      const name = quote(labelOf(entity.name, world));
      return owner.traits
        .filter((trait) => statRows(trait).some((row) => !namesOwnedStat(row)))
        .map((trait) => {
          const item = ownerTraitItem(trait, owner, world);
          return finding(traitStatNoTarget, `${quote(item.name)} on ${name} changes a stat that ${name} doesn’t own`, [item]);
        });
    });
  },
};

/** The value ids a copy removed. */
const removedValues = (copy: Placeholder): Set<string> =>
  new Set(Object.entries(copy.valueOverrides ?? {}).filter(([, o]) => o.removed).map(([id]) => id));

const copyPinRemovedValue: Rule = {
  id: 'copy-pin-removed-value',
  severity: 'warning',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} pins name a value their copy removed`,
  // A blueprint pin reads the copy of each entity that owns the trait, or plays the root trait; a pin a
  // Detach rewrote names the copy itself.
  check: (world) => {
    const removing = [...copiesOf(world).values()]
      .map((owned) => ({ ...owned, removed: removedValues(owned.copy) }))
      .filter(({ removed }) => removed.size);
    if (!removing.length) return [];
    const owners = ownersOf(world);
    const globalTraits = resolvedOf(world).global.traits;
    const byId = indexPlaceholders(world.placeholders ?? []);
    return removing.flatMap(({ owner, copy, removed }) => {
      const resolvedOwner = owners.get(owner.id);
      const traits = [...(resolvedOwner?.traits ?? []), ...(canBePlayer(owner) ? globalTraits : [])];
      const hits = new Map<string, { valueId: string; label: string; item: FindingItem }>();
      const add = (pin: PlaceholderPin, label: string, item: () => FindingItem) => {
        if (!pin.valueId || !removed.has(pin.valueId)) return;
        const at = item();
        const key = pairKey(at.id, pin.valueId);
        if (!hits.has(key)) hits.set(key, { valueId: pin.valueId, label, item: at });
      };
      for (const t of traits) {
        for (const pin of t.placeholderPins ?? []) {
          if (pin.placeholderId === copy.blueprintId) add(pin, `Trait: ${labelOf(t.name, world)}`, () => ownerTraitItem(t, resolvedOwner, world));
        }
      }
      for (const row of pinRowsOf(world)) if (row.pin.placeholderId === copy.id) add(row.pin, row.label, () => pinSourceItem(row, world));
      const target = copyItem({ owner, copy }, world);
      const valueText = (id: string) => labelOf(byId.get(copy.blueprintId)?.values.find((v) => v.id === id)?.text, world);
      return [...hits.values()].map(({ valueId, label, item }) => finding(
        copyPinRemovedValue,
        `${quote(target.name)} removes ${quote(valueText(valueId))}, the value ${quote(label)} pins, so the pin is ignored`,
        [target, item],
      ));
    });
  },
};

/** Texts of one kind of field, as {@link acceptsBlueprintChips} reads it, with the row a finding opens, built on a hit. */
interface FieldTexts {
  item: () => FindingItem;
  texts: Array<string | undefined>;
  field: ChipField;
}

/** Every chip-bearing field outside the world's own traits, which always take a blueprint chip. */
const blueprintChipFields = (world: RuleWorld): FieldTexts[] => {
  const text = { kind: 'text' } as const;
  return [
    ...chipOwners(world).filter((o) => o.item.section !== 'traits').map((o) => ({ item: () => o.item, texts: o.texts, field: text })),
    { item: () => worldItem(world), texts: [world.worldOverview?.description], field: text },
    ...(world.statUpdates ?? []).map((u) => ({ item: () => namedItem(u.id, u.name, world, 'stats'), texts: [u.prompt], field: text })),
    ...(world.entities ?? []).flatMap((e) => [...(e.traits ?? []), ...(e.traitGroups ?? [])].map((t) => ({
      item: (): FindingItem => ({ id: t.id, name: `${asItem(e, world).name}'s ${labelOf(t.name, world)}`, section: 'traits' }),
      texts: [t.name, t.playerDescription, t.aiDescription],
      field: { kind: 'trait', owned: true } as const,
    }))),
    ...allPlaceholders(world).map((p) => ({
      item: () => placeholderItem(p.id, world),
      texts: [...(p.values ?? []).map((v) => v.text), ...Object.values(p.valueOverrides ?? {}).map((o) => o.text?.value)],
      field: { kind: 'values', placeholderId: p.id } as const,
    })),
  ];
};

const BLUEPRINT_CHIP_PLACES = 'world traits, blueprint values and copy values';

const blueprintRefusedField: Rule = {
  id: 'blueprint-refused-field',
  severity: 'warning',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} items hold a blueprint chip or pin in a field that doesn’t accept it`,
  // Every insert path refuses these, so a hit is one that got through, such as in a hand-edited file.
  check: (world) => {
    const blueprints = blueprintIds(world);
    if (!blueprints.size) return [];
    const name = (id: string) => quote(placeholderItem(id, world).name);
    const chips = blueprintChipFields(world).flatMap(({ item, texts, field }) => {
      const hit = [...chipIds(texts)].find((id) => blueprints.has(id));
      if (!hit || acceptsBlueprintChips(field, world)) return [];
      const at = item();
      return [finding(
        blueprintRefusedField,
        `${quote(at.name)} holds a chip of the blueprint ${name(hit)}, but only ${BLUEPRINT_CHIP_PLACES} take blueprint chips`,
        [at],
      )];
    });
    const editor = pinEditorWorld(world);
    const pins = pinRowsOf(world)
      .filter((row) => blueprints.has(row.pin.placeholderId) && !isBlueprintSideSource(editor, row.source))
      .map((row) => finding(
        blueprintRefusedField,
        `${quote(row.label)} pins the blueprint ${name(row.pin.placeholderId)}, but only ${BLUEPRINT_CHIP_PLACES} pin blueprints`,
        [pinSourceItem(row, world)],
      ));
    return [...chips, ...pins];
  },
};

const copyEditedUnused: Rule = {
  id: 'copy-edited-unused',
  severity: 'info',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} edited copies have no trait or chip that uses them`,
  // An untouched copy goes with its last use; an edited one stays for the author to keep or delete.
  check: (world) => {
    const edited = [...copiesOf(world).values()].filter(({ copy }) => !isUntouchedCopy(copy));
    if (!edited.length) return [];
    const needs = needsOf(world);
    return edited
      .filter(({ owner, copy }) => !needs.get(owner.id)?.has(copy.blueprintId))
      .map((owned) => {
        const item = copyItem(owned, world);
        return finding(copyEditedUnused, `${quote(item.name)} is edited, but no trait or chip uses it`, [item]);
      });
  },
};

const copyMissing: Rule = {
  id: 'copy-missing',
  severity: 'warning',
  section: 'entities',
  advanced: true,
  summary: (count) => `${count} owners need a copy they don’t have`,
  // The reconcile adds every needed copy after each edit, so a hit is a world that skipped it.
  check: (world) => {
    const byId = new Map((world.entities ?? []).map((e) => [e.id, e]));
    return [...needsOf(world)].flatMap(([entityId, needs]) => {
      const entity = byId.get(entityId);
      if (!entity) return [];
      return [...needs].filter(([blueprintId]) => !copyOf(entity, blueprintId)).flatMap(([blueprintId, why]) => {
        // An own-text need names a copy the entity holds, so it never reaches this branch.
        if (why.kind === 'own') return [];
        const source = why.kind === 'trait'
          ? ownerTraitItem(why.item, ownersOf(world).get(entityId), world)
          : placeholderItem(why.placeholderId, world);
        const ownerItem = { ...asItem(entity, world), section: 'entities' as const };
        return [finding(
          copyMissing,
          `${quote(ownerItem.name)} needs a copy of ${quote(placeholderItem(blueprintId, world).name)} for ${quote(source.name)} but has none, so it reads the blueprint`,
          [ownerItem, source],
        )];
      });
    });
  },
};

// ── Placeholder pools ─────────────────────────────────────────────────────────────────────────────────────

/** The values a roll can draw. A map that zeroes every value falls back to a uniform draw
 *  (`weightedPick`), so an all-zero weight map excludes nothing. */
const drawableValues = (ph: Placeholder): PlaceholderValue[] => {
  const values = ph.values ?? [];
  const positive = values.filter((value) => placeholderWeight(ph, value) > 0);
  return positive.length > 0 ? positive : values;
};

/** The weight-map keys naming no value in the pool — each one a weight applying to nothing. Keys are
 *  value ids, so this is what a value the author deleted leaves behind. */
const deadWeightKeys = (ph: Placeholder): string[] => {
  const ids = new Set((ph.values ?? []).map((v) => v.id));
  return Object.keys(ph.weights ?? {}).filter((key) => !ids.has(key));
};

const placeholderWeightUnknownValue: Rule = {
  id: 'placeholder-weight-unknown-value',
  severity: 'warning',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} placeholders weight values their pool doesn’t contain`,
  check: (world) => allPlaceholders(world).flatMap((ph) => {
    const dead = deadWeightKeys(ph);
    if (dead.length === 0) return [];
    const item = placeholderItem(ph.id, world);
    // A dead key names a value id, which says nothing to an author, so the count carries the finding.
    return [finding(
      placeholderWeightUnknownValue,
      dead.length === 1
        ? `${quote(item.name)} weights a value it doesn’t have, so that weight is ignored`
        : `${quote(item.name)} weights ${dead.length} values it doesn’t have, so those weights are ignored`,
      [item],
    )];
  }),
  fix: (world) => withMappedPlaceholders(world, (ph) => {
    const dead = new Set(deadWeightKeys(ph));
    if (dead.size === 0) return ph;
    const weights = Object.fromEntries(Object.entries(ph.weights ?? {}).filter(([key]) => !dead.has(key)));
    // A weight map the repair empties goes entirely — absent already means a uniform draw.
    if (Object.keys(weights).length === 0) {
      const { weights: _dead, ...rest } = ph;
      return rest;
    }
    return { ...ph, weights };
  }),
};

const wildcardSingleValue: Rule = {
  id: 'wildcard-single-value',
  severity: 'info',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} Wildcards can only ever draw one value, so they never vary`,
  check: (world) => allPlaceholders(world)
    // One authored value is a Variable, which is supposed to be fixed — only weights can strand a Wildcard.
    .filter((ph) => (ph.values ?? []).length >= 2 && drawableValues(ph).length === 1)
    .map((ph) => {
      const item = placeholderItem(ph.id, world);
      return finding(
        wildcardSingleValue,
        `${quote(item.name)} weights every value but ${quote(drawableValues(ph)[0].text)} to zero, so every roll draws that value`,
        [item],
      );
    }),
};

// ── Structured placeholders ───────────────────────────────────────────────────────────────────────────────

/** Every chip in one text, decoded; a token too malformed to read is dropped, since nothing below can say
 *  anything true about where it points. */
const chipTokens = (text: string | undefined): PlaceholderToken[] =>
  (text && hasPlaceholders(text) ? parsePlaceholderText(text) : [])
    .flatMap((segment) => (segment.type === 'variable' ? [decodePlaceholderToken(segment.token)] : []))
    .filter((token): token is PlaceholderToken => token !== null);

/** How many branch rounds a probe walks at most. */
const PROBE_ROUNDS = 8;

/**
 * Round *i* of a probe sends every choice to its *i*-th value. One playthrough only ever sees one variant,
 * so a sweep is what turns "this roll works" into "every roll works" — and one round is enough for a world
 * whose values carry no chips, where there is no branch to route through in the first place.
 */
const probeRounds = (world: RuleWorld): number => {
  const placeholders = allPlaceholders(world);
  if (!placeholders.some((ph) => (ph.values ?? []).some((v) => hasPlaceholders(v.text ?? '')))) return 1;
  return Math.min(PROBE_ROUNDS, Math.max(1, ...placeholders.map((ph) => (ph.values ?? []).length)));
};

const branchPick = (round: number): PlaceholderPick =>
  (values) => values[Math.min(round, values.length - 1)].text;

/**
 * `text` resolved once per branch round, with everything each walk reported. The real resolver runs it, so a
 * diagnostic can never drift from what play does. Rolls are absent and nothing persists: every round draws
 * fresh, and the union describes what the world *can* do rather than what one playthrough did.
 */
const probeText = (
  text: string, world: RuleWorld, rounds: number,
): { findings: PlaceholderFinding[]; results: string[] } => {
  const findings: PlaceholderFinding[] = [];
  const results: string[] = [];
  for (let round = 0; round < rounds; round++) {
    results.push(resolvePlaceholders(text, {
      placeholders: allPlaceholders(world),
      rolls: {},
      pick: branchPick(round),
      onFinding: (raised) => findings.push(raised),
    }));
  }
  return { findings, results };
};

const placeholderSlotMiss: Rule = {
  id: 'placeholder-slot-miss',
  severity: 'warning',
  section: 'placeholders',
  advanced: true,
  summary: (count) =>
    `${count} placed paths name a slot some variant doesn’t have, so they resolve to nothing whenever that variant rolls`,
  // Reported against the variant that came up short, not the chip that asked: one missing slot strands every
  // sentence pointing at it, and the repair is always in the placeholder, never in the text.
  check: (world) => {
    const rounds = probeRounds(world);
    const misses = new Map<string, { placeholderId: string; asked: string }>();
    for (const text of chipBearingTexts(world)) {
      for (const raised of probeText(text, world, rounds).findings) {
        if (raised.kind !== 'slot-miss' || raised.segment !== 'slot') continue;
        const { placeholderId, asked } = raised;
        if (!placeholderId || !asked) continue;
        misses.set(`${placeholderId} ${asked}`, { placeholderId, asked });
      }
    }
    return [...misses.values()].map(({ placeholderId, asked }) => {
      const item = placeholderItem(placeholderId, world);
      return finding(
        placeholderSlotMiss,
        `${quote(item.name)} has no ${quote(asked)}, so a placed ${quote(asked)} path through it resolves to nothing`,
        [item],
      );
    });
  },
};

/** The two references `chip-unknown-placeholder` cannot see: it reads the root id of a chip in world text,
 *  which leaves out every chip living inside a value and every explicit pick a drill path names. */
const placeholderDanglingReference: Rule = {
  id: 'placeholder-dangling-reference',
  severity: 'error',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} placeholder chips name a placeholder that doesn’t exist`,
  check: (world) => {
    const known = new Set(allPlaceholders(world).map((p) => p.id));
    const gone = (id: string) => !known.has(id);
    const drilledIntoNothing = (token: PlaceholderToken) =>
      (token.path ?? []).some((segment) => segment.kind === 'val' && gone(segment.ref));
    const inValues = allPlaceholders(world).flatMap((ph) => {
      const item = placeholderItem(ph.id, world);
      return (ph.values ?? [])
        .flatMap((v) => chipTokens(v.text))
        .filter((token) => gone(token.id) || drilledIntoNothing(token))
        .map(() => finding(
          placeholderDanglingReference,
          `A value of ${quote(item.name)} names a placeholder that doesn’t exist`,
          [item],
        ));
    });
    const inText = chipOwners(world).flatMap((owner) => owner.texts
      .flatMap(chipTokens)
      .filter(drilledIntoNothing)
      .map(() => finding(
        placeholderDanglingReference,
        `${quote(owner.item.name)} has a path through a placeholder that doesn’t exist`,
        [owner.item],
      )));
    return [...inValues, ...inText];
  },
};

/** Every placeholder id one placeholder's values reach: a chip anywhere in a value, plus every explicit pick
 *  its path names. These are the edges a cycle can run along. */
const valueReferences = (ph: Placeholder): string[] =>
  (ph.values ?? []).flatMap((v) => chipTokens(v.text)).flatMap((token) =>
    [token.id, ...(token.path ?? []).flatMap((segment) => (segment.kind === 'val' ? [segment.ref] : []))]);

/** Each reference cycle among `placeholders`, as the ids standing on it. A tangle is reported once, by the
 *  first ring found in it — the author untangles a knot, not one edge of it at a time. */
const referenceCycles = (placeholders: Placeholder[]): string[][] => {
  const edges = new Map(placeholders.map((ph) => [ph.id, valueReferences(ph)]));
  const cycles = new Map<string, string[]>();
  const settled = new Set<string>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const walk = (id: string) => {
    if (onStack.has(id)) {
      const ring = stack.slice(stack.indexOf(id));
      cycles.set([...ring].sort().join(' '), ring);
      return;
    }
    if (settled.has(id) || !edges.has(id)) return;
    stack.push(id);
    onStack.add(id);
    for (const next of edges.get(id) ?? []) walk(next);
    stack.pop();
    onStack.delete(id);
    settled.add(id);
  };
  for (const ph of placeholders) walk(ph.id);
  return [...cycles.values()];
};

const placeholderReferenceCycle: Rule = {
  id: 'placeholder-reference-cycle',
  severity: 'error',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} placeholders reference themselves in a loop, so every chip of one shows nothing`,
  check: (world) => {
    const placeholders = allPlaceholders(world);
    return referenceCycles(placeholders).map((ring) => {
      const items = ring.map((id) => placeholderItem(id, world));
      const loop = items.length === 1
        ? `${quote(items[0].name)} references itself`
        : `${listNames(items.map((i) => quote(i.name)))} reference each other in a loop`;
      return finding(placeholderReferenceCycle, `${loop}, so every chip of them shows nothing`, items);
    });
  },
};

const placeholderEmptyRecord: Rule = {
  id: 'placeholder-empty-record',
  severity: 'warning',
  section: 'placeholders',
  advanced: true,
  // Both nouns can reach this branch, so the count line names neither: an Object joins every value, and a Variable
  // has the one. Each finding says which it is.
  summary: (count) => `${count} placeholders join their values into nothing, so a chip of one shows no text`,
  // Never a Wildcard: one of those showing nothing is one empty value in a pool, which is the author's business.
  check: (world) => {
    const rounds = probeRounds(world);
    return allPlaceholders(world)
      .filter((ph) => (ph.values ?? []).length > 0 && !placeholderIsChoice(ph))
      .flatMap((ph) => {
        const token = encodePlaceholderToken({ id: ph.id, mode: 'world', placementId: 'bench' });
        const { findings: raised, results } = probeText(token, world, rounds);
        // A cycle, a dead reference and an over-deep walk all empty the join as well, and each already has
        // a rule saying so in the terms the author can act on.
        if (raised.some((f) => f.kind === 'cycle' || f.kind === 'dangling' || f.kind === 'depth')) return [];
        if (results.some((text) => text !== '')) return [];
        const item = placeholderItem(ph.id, world);
        return [finding(
          placeholderEmptyRecord,
          placeholderKindNoun(ph) === 'Object'
            ? `${quote(item.name)} is an Object whose values join into empty text, so a chip of it shows no text`
            : `${quote(item.name)} is a Variable whose one value is empty, so a chip of it shows no text`,
          [item],
        )];
      });
  },
};

const placeholderDuplicateSlot: Rule = {
  id: 'placeholder-duplicate-slot',
  severity: 'warning',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} placeholders have two slots with one name, so a path that names it always resolves to the first`,
  check: (world) => allPlaceholders(world).flatMap((ph) => {
    const names = placeholderChildren(ph, allPlaceholders(world)).map((child) => child.target.name);
    const repeated = [...new Set(names.filter((name, i) => names.indexOf(name) !== i))];
    if (repeated.length === 0) return [];
    const item = placeholderItem(ph.id, world);
    return [finding(
      placeholderDuplicateSlot,
      `${quote(item.name)} has ${listNames(repeated.map(quote))} more than once. A path that names one always resolves to the first.`,
      [item],
    )];
  }),
};

// ── Ownership and sharing ─────────────────────────────────────────────────────────────────────────────────
//
// Three conditions the app's own gestures cannot produce: the store releases a stale owner reference on
// every write, and cutting a shared row prunes the override map with it. A hand-edited world is what gets
// here, and none of it is visible anywhere else — an owner reference is data, and a dead override key
// silently changes no odds at all.

/**
 * The original a shared row's override key names: the value holding the row's chip, then each placeholder
 * the key walks below it. `null` where any step is gone — a key routing through nothing weights nothing,
 * and the broken chip it routes through is already the dangling rule's finding.
 */
const sharedWeightOriginal = (
  placeholder: Placeholder, byId: Map<string, Placeholder>, key: string,
): Placeholder | null => {
  const [valueId, ...under] = key.split(SHARED_PATH_SEP);
  const value = (placeholder.values ?? []).find((v) => v.id === valueId);
  const lone = value && lonePlaceholderToken(value.text);
  let at = lone ? byId.get(decodePlaceholderToken(lone)?.id ?? '') : undefined;
  for (const id of under) {
    if (!at || !holdsAsChip(at, id)) return null;
    at = byId.get(id);
  }
  return at ?? null;
};

/** Each of a placeholder's overrides that weights values its original no longer carries — the twin of
 *  {@link deadWeightKeys} for a shared row, whose weights live on the placeholder rather than on the pool. */
const deadSharedWeights = (
  placeholder: Placeholder, byId: Map<string, Placeholder>,
): Array<{ key: string; original: Placeholder; dead: string[] }> =>
  Object.entries(placeholder.sharedWeights ?? {}).flatMap(([key, map]) => {
    const original = sharedWeightOriginal(placeholder, byId, key);
    if (!original) return [];
    const ids = new Set((original.values ?? []).map((v) => v.id));
    const dead = Object.keys(map).filter((id) => !ids.has(id));
    return dead.length ? [{ key, original, dead }] : [];
  });

const placeholdersById = (world: RuleWorld) =>
  new Map(allPlaceholders(world).map((ph) => [ph.id, ph]));

const placeholderSharedWeightUnknownValue: Rule = {
  id: 'placeholder-shared-weight-unknown-value',
  severity: 'warning',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} shared rows weight values their original doesn’t have`,
  check: (world) => {
    const byId = placeholdersById(world);
    return allPlaceholders(world).flatMap((ph) => deadSharedWeights(ph, byId).map(({ original, dead }) => {
      const item = placeholderItem(ph.id, world);
      const from = quote(placeholderItem(original.id, world).name);
      // Dead keys are value ids, which say nothing to an author, so the count carries the finding.
      return finding(
        placeholderSharedWeightUnknownValue,
        dead.length === 1
          ? `${quote(item.name)} weights a value ${from} doesn’t have, so that weight is ignored`
          : `${quote(item.name)} weights ${dead.length} values ${from} doesn’t have, so those weights are ignored`,
        [item],
      );
    }));
  },
  fix: (world) => {
    const byId = placeholdersById(world);
    return withMappedPlaceholders(world, (ph) => {
      const dead = deadSharedWeights(ph, byId);
      if (dead.length === 0) return ph;
      const drop = new Map(dead.map((d) => [d.key, new Set(d.dead)]));
      const kept = Object.entries(ph.sharedWeights ?? {}).flatMap(([key, map]) => {
        const gone = drop.get(key);
        if (!gone) return [[key, map] as const];
        const live = Object.entries(map).filter(([id]) => !gone.has(id));
        return live.length ? [[key, Object.fromEntries(live)] as const] : [];
      });
      // An override the repair empties goes entirely — absent already means the original's own odds.
      if (kept.length === 0) {
        const { sharedWeights: _dead, ...rest } = ph;
        return rest;
      }
      return { ...ph, sharedWeights: Object.fromEntries(kept) };
    });
  },
};

/** Every placeholder whose owner reference points at nothing that can hold it, split by which half is
 *  wrong: the owner is not in the world at all, or it is and no longer holds the placeholder as a value. */
const staleOwners = (world: RuleWorld, kind: 'orphan' | 'dropped'): Placeholder[] => {
  const byId = placeholdersById(world);
  return allPlaceholders(world).filter((ph) => {
    if (ph.ownerId === undefined) return false;
    const owner = byId.get(ph.ownerId);
    return kind === 'orphan' ? !owner : !!owner && !holdsAsChip(owner, ph.id);
  });
};

/** Clear the owner reference on exactly the placeholders the calling rule flagged — never on the other
 *  rule's, so a Fix button repairs only the rows its own finding named. */
const releaseOwners = (world: RuleWorld, kind: 'orphan' | 'dropped'): RuleWorld => {
  const stale = new Set(staleOwners(world, kind).map((ph) => ph.id));
  return withMappedPlaceholders(world, (ph) => {
    if (!stale.has(ph.id)) return ph;
    const { ownerId: _gone, ...rest } = ph;
    return rest;
  });
};

const placeholderOwnerOrphan: Rule = {
  id: 'placeholder-owner-orphan',
  severity: 'warning',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} placeholders belong to a placeholder that doesn’t exist`,
  check: (world) => staleOwners(world, 'orphan').map((ph) => {
    const item = placeholderItem(ph.id, world);
    return finding(
      placeholderOwnerOrphan,
      `${quote(item.name)} belongs to a placeholder that doesn’t exist, so it shows at the top level`,
      [item],
    );
  }),
  // Dropping the reference states what the tree already draws; whose it should be instead is the author's
  // call, made by dragging it there.
  fix: (world) => releaseOwners(world, 'orphan'),
};

const placeholderOwnerDropped: Rule = {
  id: 'placeholder-owner-dropped',
  severity: 'warning',
  section: 'placeholders',
  advanced: true,
  summary: (count) => `${count} owned placeholders aren’t held by the placeholder they belong to`,
  check: (world) => staleOwners(world, 'dropped').map((ph) => {
    const item = placeholderItem(ph.id, world);
    const owner = quote(placeholderItem(ph.ownerId ?? '', world).name);
    return finding(
      placeholderOwnerDropped,
      `${quote(item.name)} belongs to ${owner}, which doesn’t hold it, so it shows at the top level`,
      [item],
    );
  }),
  fix: (world) => releaseOwners(world, 'dropped'),
};

// ── Dictionary authoring, continued ───────────────────────────────────────────────────────────────────────

const dictionaryKeywordSubstring: Rule = {
  id: 'dictionary-keyword-substring',
  severity: 'warning',
  section: 'dictionary',
  matching: true,
  summary: (count) =>
    `${count} dictionary keywords are substrings of another entry’s keyword with ${quote('Whole Words')} off, so text meant for one activates both`,
  check: (world) => {
    const entries = allEntries(world);
    return entries.flatMap((entry) => {
      if (entry.useRegex || entry.matchWholeWords) return [];
      // Folding mirrors the matcher's own flags: this entry matches case-insensitively unless it says otherwise.
      const fold = (text: string) => (entry.caseSensitive ? text.trim() : text.trim().toLowerCase());
      return primaryKeys(entry).flatMap((keyword) => {
        const needle = fold(keyword);
        if (!needle) return [];
        return entries
          .filter((other) => other !== entry && !other.useRegex)
          .flatMap((other) => {
            const hit = primaryKeys(other).find((k) => {
              const hay = fold(k);
              return hay.length > needle.length && hay.includes(needle);
            });
            if (!hit) return [];
            const item = entryItem(entry, world);
            const otherItem = entryItem(other, world);
            return [finding(
              dictionaryKeywordSubstring,
              `${quote(item.name)}’s keyword ${quote(keyword)} is a substring of ${quote(hit)} on ${quote(otherItem.name)}, and ${quote('Whole Words')} is off, so text meant for one activates both`,
              [item, otherItem],
            )];
          });
      });
    });
  },
};

/** One write of an entry's `enabled` in code. A null name is computed, so it may be any book or entry. */
interface EntryEnabledWrite {
  book: string | null;
  entry: string | null;
}

// A `.name` or a plain string key; any other bracket is a computed name.
const LITERAL_KEY = /^\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*(?:"([^"\\\n]*)"|'([^'\\\n]*)'|`([^`\\$]*)`)\s*\])/;
const ANY_KEY = /^\s*(?:\.\s*[A-Za-z_$][\w$]*|\[[^\]]*\])/;
const ENABLED_ASSIGN = /^\s*\.\s*enabled\s*=(?!=)/;
const BOOK_BEFORE = /\bdictionaries\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*(?:"([^"\\\n]*)"|'([^'\\\n]*)')\s*\])\s*$/;

/** The key a member access starts with, null when computed. */
const keyAt = (code: string): { name: string | null; length: number } | undefined => {
  const literal = LITERAL_KEY.exec(code);
  if (literal) return { name: literal.slice(1).find((group) => group !== undefined) ?? '', length: literal[0].length };
  const computed = ANY_KEY.exec(code);
  return computed ? { name: null, length: computed[0].length } : undefined;
};

/** Every `….entries[…].enabled = …` in the code. A book reached any way but `dictionaries.Name` is unknown. */
const entryEnabledWrites = (code: string): EntryEnabledWrite[] => [...code.matchAll(/\.\s*entries\b/g)].flatMap((match) => {
  const after = match.index + match[0].length;
  const key = keyAt(code.slice(after));
  if (!key || !ENABLED_ASSIGN.test(code.slice(after + key.length))) return [];
  const book = BOOK_BEFORE.exec(code.slice(0, match.index));
  return [{ book: book ? book.slice(1).find((group) => group !== undefined) ?? '' : null, entry: key.name }];
});

/** Every filled script's code, every item script's code and every Tool script handler's code. */
const allScriptCode = (world: RuleWorld): string[] => [
  ...ruleScripts(world).map(({ listed }) => listed.box.code),
  ...(world.items ?? []).flatMap((item) => (item.scripts ?? []).map((script) => script.code)),
  ...(world.tools ?? []).flatMap((tool) => (tool.handler.kind === 'script' ? [tool.handler.code] : [])),
];

/** Deliberately not in the matching subset: the tracer already grays a muted book and its entries with the
 *  reason on the row, and the rule would say it a second time in the same place. A disabled entry that any
 *  script may switch on is authored that way, so it is left alone. */
const dictionaryDisabled: Rule = {
  id: 'dictionary-disabled',
  severity: 'info',
  section: 'dictionary',
  advanced: true,
  summary: (count) => `${count} dictionary books or entries are disabled`,
  check: (world) => {
    const writes = allScriptCode(world).flatMap(entryEnabledWrites);
    const placeholders = allPlaceholders(world);
    return (world.dictionaries ?? []).flatMap((bookRecord) => {
      if (bookRecord.enabled === false) {
        const item = namedItem(bookRecord.id, bookRecord.name, world);
        // The book is the broader diagnosis, so its entries' own toggles aren't repeated under it.
        return [finding(
          dictionaryDisabled,
          `The book ${quote(item.name)} is disabled, so none of its entries can activate`,
          [item],
        )];
      }
      const bookName = statCodeName(bookRecord.name, placeholders);
      const bookWrites = writes.filter((write) => write.book === null || write.book === bookName);
      return (bookRecord.entries ?? [])
        .filter((entry) => entry.enabled === false)
        .filter((entry) => {
          const entryName = statCodeName(entry.name, placeholders);
          return !bookWrites.some((write) => write.entry === null || write.entry === entryName);
        })
        .map((entry) => {
          const item = entryItem(entry, world);
          return finding(dictionaryDisabled, `${quote(item.name)} is disabled and no script turns it on, so it can’t activate`, [item]);
        });
    });
  },
};

// ── The world itself ──────────────────────────────────────────────────────────────────────────────────────

/** The world as a finding names it — for rules whose subject has no list row of its own. */
export const worldItem = (world: RuleWorld): FindingItem => ({
  id: 'overview',
  name: describePlaceholders(world.worldOverview?.name ?? '', allPlaceholders(world)).trim() || 'This World',
});

const worldEmptySystemPrompt: Rule = {
  id: 'world-empty-system-prompt',
  severity: 'warning',
  section: 'overview',
  summary: () => 'The world’s system prompt is empty',
  check: (world) => world.worldOverview?.systemPrompt?.trim() ? [] : [finding(
    worldEmptySystemPrompt,
    'The system prompt is empty, so the AI gets no instructions for this world',
    [worldItem(world)],
  )],
};

const worldNoReadme: Rule = {
  id: 'world-no-readme',
  severity: 'info',
  section: 'overview',
  summary: () => 'The world has no readme',
  // An introduction readme counts: the two share one show-on-enter toggle, so either one greets the player.
  check: (world) => world.worldOverview?.readme?.trim() || world.worldOverview?.introReadme?.trim() ? [] : [finding(
    worldNoReadme,
    'The world has no readme, so a player gets no introduction',
    [worldItem(world)],
  )],
};

const weatherNotAllowed: Rule = {
  id: 'weather-not-allowed',
  severity: 'warning',
  section: 'overview',
  summary: (count) => `${count} starting weathers are not on the allowed list`,
  // A kind taken off the allowed list after a pick is skipped at start; the game reads the next level instead.
  check: (world) => {
    const weather = world.worldOverview?.weather;
    // A world with one kind starts in it, whatever a row picks.
    if (!weather || !weatherChanges(weather)) return [];
    const allowed = allowedWeatherKinds(weather);
    const outside = (kind: WeatherKind | undefined): kind is WeatherKind => !!kind && !allowed.includes(kind);
    const out: Finding[] = [];
    const flag = (kind: WeatherKind, whose: string, item: FindingItem) => out.push(finding(
      weatherNotAllowed,
      `${whose} is ${WEATHER_LABELS[kind]}, which the world does not allow, so a game ignores it`,
      [item],
    ));
    if (outside(weather.defaultWeather)) flag(weather.defaultWeather, 'Default Weather', worldItem(world));
    const owners: Array<{ item: FindingItem; openings: Opening[] | undefined }> = [
      { item: worldItem(world), openings: world.worldOverview?.openings },
      ...(world.locations ?? []).map((l) => ({ item: namedItem(l.id, l.name, world, 'locations' as const), openings: l.openings })),
      ...(world.entities ?? []).map((e) => ({ item: asItem(e, world), openings: e.openings })),
    ];
    owners.forEach(({ item, openings }) => (openings ?? []).forEach((opening, i) => {
      if (outside(opening.weather)) flag(opening.weather, `Opening ${i + 1} of ${quote(item.name)}`, item);
    }));
    return out;
  },
};

/** Every weather Condition under `node`, wherever a rule sits in it: a trait's gate, a link's override, an image's rule. */
const weatherConditionsIn = (node: unknown, out: WeatherRequirement[] = []): WeatherRequirement[] => {
  if (Array.isArray(node)) node.forEach((child) => weatherConditionsIn(child, out));
  else if (node && typeof node === 'object') {
    const record = node as Record<string, unknown>;
    // The shape is checked above; no typed walk reaches every host's rules (traits, links, images).
    if (record.kind === 'weather' && Array.isArray(record.kinds)) out.push(record as unknown as WeatherRequirement);
    else Object.values(record).forEach((child) => weatherConditionsIn(child, out));
  }
  return out;
};

const weatherConditionNotAllowed: Rule = {
  id: 'weather-condition-not-allowed',
  severity: 'warning',
  section: 'overview',
  summary: (count) => `${count} weather Conditions name a weather the world does not allow`,
  // A kind taken off the allowed list leaves its Condition holding for no weather; the other kinds in it still work.
  check: (world) => {
    const allowed = allowedWeatherKinds(world.worldOverview?.weather);
    const hosts: Array<{ item: FindingItem; node: unknown }> = [
      { item: worldItem(world), node: world.worldOverview },
      ...(world.traits ?? []).map((t) => ({ item: traitItem(t.id, world), node: t })),
      ...(world.entities ?? []).map((e) => ({ item: asItem(e, world), node: e })),
      ...(world.locations ?? []).map((l) => ({ item: namedItem(l.id, l.name, world, 'locations' as const), node: l })),
      ...(world.items ?? []).map((i) => ({ item: namedItem(i.id, i.name, world, 'items' as const), node: i })),
    ];
    return hosts.flatMap(({ item, node }) => weatherConditionsIn(node).flatMap((req) => {
      const outside = req.kinds.filter((kind) => !allowed.includes(kind));
      return outside.length ? [finding(
        weatherConditionNotAllowed,
        `A weather Condition of ${quote(item.name)} names ${outside.map((kind) => WEATHER_LABELS[kind]).join(' and ')}, which the world does not allow, so it never holds for ${outside.length > 1 ? 'them' : 'it'}`,
        [item],
      )] : [];
    }));
  },
};

/** Every image with its display budget and the Media tab's Over Budget flag — the same slots the Optimize
 *  Images action walks. Only the byte budget is checked: measuring pixels needs a decode the live pass can't
 *  afford, so anything this flags, that action also flags — never the reverse. */
const embeddedImageSlots = (world: RuleWorld): Array<{ item: FindingItem; url: string; cap: ImageCap; overBudget: boolean }> =>
  worldImageItems(world).map((media) => ({ item: imageOwner(media, world), url: media.value, cap: media.budget, overBudget: media.overBudget }));

/** The row an image's finding opens: its entity, location or item, the world for the thumbnail, else its Media card. */
const imageOwner = (media: MediaItem, world: RuleWorld): FindingItem => {
  const { kind, id, name } = media.parent;
  const entity = kind === 'entity' ? world.entities?.find((e) => e.id === id) : undefined;
  if (entity) return { ...asItem(entity, world), section: 'entities' };
  if (kind === 'location') return namedItem(id, name, world, 'locations');
  if (kind === 'item') return namedItem(id, name, world, 'items');
  if (kind === 'world') return worldItem(world);
  return { id: media.id, name, section: 'media' };
};

const worldOversizedImages: Rule = {
  id: 'world-oversized-images',
  severity: 'info',
  section: 'overview',
  summary: (count) => `${count} embedded images are over their size budget. ${quote('Optimize Images')} can shrink them.`,
  check: (world) => embeddedImageSlots(world)
    .filter(({ overBudget }) => overBudget)
    .map(({ item, url, cap }) => finding(
      worldOversizedImages,
      `${quote(item.name)}’s image is ${formatBytes(dataUrlBytes(url))}, over its ${formatBytes(cap.maxBytes)} budget. ${quote('Optimize Images')} can shrink it.`,
      [item],
    )),
};

/** The id of the one rule whose repair can't be a pure `fix` — named here so the Bench hook that fulfills
 *  it and the row that offers it agree on which rule that is. */
export const IMAGE_WEBP_RULE_ID = 'image-not-webp';

const imageNotWebp: Rule = {
  id: IMAGE_WEBP_RULE_ID,
  severity: 'info',
  section: 'overview',
  // The repair decodes and re-encodes every image, which the pure pass can't do — `useTestBench` runs it.
  asyncFix: true,
  summary: (count) => `${count} embedded images would be smaller as lossless WebP`,
  check: (world) => embeddedImageSlots(world)
    .filter(({ url }) => isConvertibleImage(url))
    .map(({ item, url }) => finding(
      imageNotWebp,
      `${quote(item.name)}’s image is ${imageFormatLabel(dataUrlRealMime(url))}`
      + '. Lossless WebP makes it smaller with no quality loss.',
      [item],
    )),
};

/** True when this image's stored label claims a different format than its bytes are. */
const isMislabeledImage = (url: string): boolean => {
  const real = sniffDataUrlMime(url);
  return !!real && real !== dataUrlMime(url);
};

const imageMislabeled: Rule = {
  id: 'image-mislabeled',
  severity: 'info',
  section: 'overview',
  summary: (count) => `${count} embedded images are labeled as a format their bytes are not`,
  check: (world) => embeddedImageSlots(world)
    .filter(({ url }) => isMislabeledImage(url))
    .map(({ item, url }) => finding(
      imageMislabeled,
      `${quote(item.name)}’s image is labeled ${imageFormatLabel(dataUrlMime(url))} but its bytes are `
      + `${imageFormatLabel(sniffDataUrlMime(url))}. ${quote('Fix')} corrects the label.`,
      [item],
    )),
  // Format decisions everywhere already read the bytes, so the label is corrected, never trusted.
  fix: (world) => {
    const thumb = world.worldOverview?.thumbnail;
    const nextThumb = typeof thumb === 'string' && thumb ? relabelDataUrl(thumb) : thumb;
    const media = world.worldOverview?.mediaList;
    const nextMedia = mapMediaImages(media, relabelDataUrl);
    let out = nextThumb === thumb && nextMedia === media ? world
      : { ...world, worldOverview: { ...world.worldOverview, thumbnail: nextThumb, ...(nextMedia ? { mediaList: nextMedia } : {}) } };
    // A linked picture is relabeled once, through its Media List entry above.
    const relabelGalleries = <T extends { images?: GalleryLink[] }>(list: T[], imagesOf: (record: T) => GalleryLink[]): T[] =>
      mapChanged(list, (record) => {
        const images = imagesOf(record);
        const next = mapEmbeddedGallery(images, relabelDataUrl);
        return next === images ? record : { ...record, images: next };
      });
    out = withSlice(out, 'entities', relabelGalleries(world.entities ?? [], galleryLinks));
    out = withSlice(out, 'locations', relabelGalleries(world.locations ?? [], locationLinks));
    out = withSlice(out, 'items', relabelGalleries(world.items ?? [], galleryLinks));
    return out;
  },
};

/** Every rule the Bench runs, in catalog order. Display order comes from severity, not this list. */
export const RULES: readonly Rule[] = [
  aliasLeadingArticle, entityMatchCollision, aliasSelfDuplicate,
  entityLocationOrphan, linkConnectionBroken, traitToggleMissingStat, itemBecomesMissingItem, placeholderPinBroken,
  chipUnknownPlaceholder, placeholderUnused, placeholderPinnedUnused, scriptUnknownStat, scriptUnknownBlueprintOwnerStat, scriptUnknownBody, scriptUnknownMedia,
  scriptBeforeReadsDelta, scriptTwoWriters,
  entrySecondaryWithoutPrimary, entryInert, entryRegexInvalid,
  noStartingLocation, legacyStartLocation, entityNowhere, entityRowUnreachable, entityNoCodeName, statDisabledForever,
  statStartingOutOfRange, statStartNoDescriptor, statDescriptorDuplicateThreshold, statDescriptorOutOfRange,
  statDescriptorCoverageGap, statPercentageBounds,
  statTraitDeltaClamped, scriptOverridesTrait, statAiLockFrozen,
  locationParentOrphan, connectionEndpointOrphan, statUpdateUnknownStat,
  aliasLowercaseNoTwin, entityNameInWildcardPool,
  entityMissingPlayerDescription, entityMissingAiDescription, entityMissingBothDescriptions,
  entityLongDescriptionNoSummary, aiSummaryHidesDescription, locationNoEntities,
  traitGroupDefaultsOverMax, traitGroupAlwaysOnOverMax, traitGroupTooSmall, traitGroupMinAboveMax, traitGroupMinUnreachable,
  traitGroupDefaultsBelowMin, traitRequirementNeverUnlockable, traitRequirementUnstable, traitRequirementUnresolved,
  traitRequirementRowNeverHolds, traitRequirementGlobalSameOwner, traitGateReadsOwnStat, requirementPercentZeroSpan, traitDefaultGated,
  imageRuleMissingTarget, entityImagesAllHideable, imageRulePercentZeroSpan, traitLinkRedundant, traitStatNoTarget,
  copyPinRemovedValue, blueprintRefusedField, copyEditedUnused, copyMissing,
  placeholderWeightUnknownValue, wildcardSingleValue,
  placeholderPinUnknownValue, placeholderPinConflict, placeholderPinEntityTie, placeholderPinCycle, placeholderPinSelf,
  placeholderSlotMiss, placeholderDanglingReference, placeholderReferenceCycle, placeholderEmptyRecord,
  placeholderDuplicateSlot,
  placeholderSharedWeightUnknownValue, placeholderOwnerOrphan, placeholderOwnerDropped,
  dictionaryKeywordSubstring, dictionaryDisabled,
  worldEmptySystemPrompt, worldNoReadme, weatherNotAllowed, weatherConditionNotAllowed, worldOversizedImages, imageNotWebp, imageMislabeled,
  layeredNoLayers, layeredBottomEmpty, layeredRuleMissingTarget,
];

/**
 * The script execution check's row. It is a head without a `check` because it can't run in the live pass:
 * every stat costs a sandbox VM, and the badge has to stay instant. `lib/testBench/scriptCheck` raises its
 * findings from the explicit action; they group and sort here like any other row.
 */
export const SCRIPT_EXECUTION: RuleHead = {
  id: 'script-execution',
  severity: 'error',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} scripts fail when they run`,
};

/**
 * The script unknown-name row: a run wrote a placeholder or trait the world lacks, so the write was
 * dropped. Raised from the same explicit action as {@link SCRIPT_EXECUTION}; a warning, because the code
 * still runs and the stat still gets its value.
 */
export const SCRIPT_UNKNOWN_NAME: RuleHead = {
  id: 'script-unknown-name',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => `${count} scripts write names the world doesn’t have`,
};

/**
 * The publish-size check's row. It is a head without a `check` because the byte count comes from the
 * debounced worker measure, not the synchronous pure pass: `lib/testBench/worldTooLarge` raises its finding
 * from the measured size; it groups and sorts here like any other row.
 */
export const WORLD_TOO_LARGE: RuleHead = {
  id: 'world-too-large',
  severity: 'warning',
  section: 'media',
  summary: () => 'The world is over the publish limit',
};

/**
 * The removed-source row: the server gave a definite not-found answer for a source one of this world's
 * copies follows, so the author of that source deleted it. A head without a `check` because the answer
 * comes from a request the author asks for; `lib/testBench/missingSources` raises its findings.
 */
export const SOURCE_NOT_FOUND: RuleHead = {
  id: 'source-not-found',
  severity: 'error',
  section: 'entities',
  summary: (count) => `${count} linked copies follow a source the author removed`,
};

/**
 * The unreachable-source row: the check failed on something other than a not-found answer, so it says only
 * that this attempt could not reach the source. A warning, because installed content stays playable and
 * nothing here is evidence that anything was deleted.
 */
export const SOURCE_UNAVAILABLE: RuleHead = {
  id: 'source-unavailable',
  severity: 'warning',
  section: 'entities',
  summary: (count) => `Formamorph couldn’t check the sources of ${count} linked copies`,
};

/** Everything that can put a row in the Issues list — the live rules plus the on-demand checks. */
const RULE_HEADS: readonly RuleHead[] = [
  ...RULES, SCRIPT_EXECUTION, SCRIPT_UNKNOWN_NAME, WORLD_TOO_LARGE,
  SOURCE_NOT_FOUND, SOURCE_UNAVAILABLE, LAYERED_SIZE_MISMATCH, MASK_ASPECT_MISMATCH,
];

/** The one lookup from a finding's rule id back to what raised it. */
const HEAD_BY_ID = new Map(RULE_HEADS.map((rule) => [rule.id, rule]));

/**
 * The matching-related rules — the subset Triggers surfaces inline. Derived from the same array Issues
 * runs, so a rule cannot exist on one surface and not the other: a warning shown in the tracer is the
 * Issues row, and its Fix is the Issues fix.
 *
 * A broken regex pattern is deliberately not here: the tracer already flags it on the entry from the
 * matcher's own compilation, and the rule would say it a second time on the same row.
 */
export const MATCHING_RULES: readonly Rule[] = RULES.filter((rule) => rule.matching);

/** The rules Simple mode folds away, execution head included — every row the Issues list can show is
 *  classified, so the fold can never be decided by whether someone remembered to mark a rule. */
const ADVANCED_RULE_IDS = new Set(RULE_HEADS.filter((rule) => rule.advanced).map((rule) => rule.id));

/** Whether acting on this rule's findings needs a field Simple mode hides. An id no rule owns reads as
 *  Simple-visible: a row nothing can classify is better shown than silently folded away. */
export function isAdvancedRule(ruleId: string): boolean {
  return ADVANCED_RULE_IDS.has(ruleId);
}

/** Every finding the world raises. Pure — safe to run on each debounced world change. */
export function runRules(world: RuleWorld): Finding[] {
  return RULES.flatMap((rule) => rule.check(world));
}

/** The matching-related findings among `findings` — the tracer's filter over a pass that already ran, so
 *  the rules are never run twice for the two surfaces. */
export function selectMatchingFindings<F extends Finding>(findings: F[]): F[] {
  const matching = new Set(MATCHING_RULES.map((rule) => rule.id));
  return findings.filter((finding) => matching.has(finding.ruleId));
}

/** Whether the rule behind a finding carries a repair — what puts a Fix button on a row, wherever the row is.
 *  Either kind counts: a pure `fix` the pass applies, or the async one the Bench runs. */
export function isRuleFixable(ruleId: string): boolean {
  const head = HEAD_BY_ID.get(ruleId);
  return !!head?.fix || !!head?.asyncFix;
}

/** `world` with `ruleId`'s fix applied — the same world back when that rule carries none, or has nothing
 *  left to repair. */
export function applyRuleFix(world: RuleWorld, ruleId: string): RuleWorld {
  return HEAD_BY_ID.get(ruleId)?.fix?.(world) ?? world;
}

/** A rule's findings collapsed into the single row the Issues list shows for them. */
export interface FindingGroup {
  ruleId: string;
  severity: Severity;
  section: FindingSection;
  /** The row's line: the lone finding's own wording, or the rule's count-carrying summary. */
  headline: string;
  /** Whether the rule behind the row carries a repair — what puts the Fix button on it, pure or async. */
  fixable: boolean;
  /** How many of the row's findings the author has not been shown yet. Zero when newness isn't being tracked. */
  newCount: number;
  /** Every item the group's findings name, each once, in first-seen order. */
  items: FindingItem[];
  findings: Finding[];
}

/**
 * Collapse findings per rule so fourteen bad aliases read as one problem, and order the rows by severity.
 * Within a severity, rows carrying something new come first; the rest keep the order they fired in.
 *
 * `isNew` is how the caller reports newness — the rules themselves know nothing about what the author has
 * already been shown.
 */
export function groupFindings<F extends Finding>(findings: F[], isNew?: (finding: F) => boolean): FindingGroup[] {
  const byRule = new Map<string, F[]>();
  for (const finding of findings) {
    const bucket = byRule.get(finding.ruleId);
    if (bucket) bucket.push(finding);
    else byRule.set(finding.ruleId, [finding]);
  }
  const groups = [...byRule.entries()].map(([ruleId, ruleFindings]) => {
    const rule = HEAD_BY_ID.get(ruleId);
    const items: FindingItem[] = [];
    const seen = new Set<string>();
    for (const item of ruleFindings.flatMap((f) => f.items)) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      items.push(item);
    }
    return {
      ruleId,
      severity: ruleFindings[0].severity,
      section: ruleFindings[0].section,
      headline: ruleFindings.length === 1 || !rule
        ? ruleFindings[0].message
        : rule.summary(ruleFindings.length),
      fixable: isRuleFixable(ruleId),
      newCount: isNew ? ruleFindings.filter(isNew).length : 0,
      items,
      findings: ruleFindings,
    };
  });
  return groups.sort((a, b) =>
    SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity)
    || Number(b.newCount > 0) - Number(a.newCount > 0));
}
