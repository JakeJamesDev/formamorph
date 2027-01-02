/**
 * The Test Bench's rule engine: one pure pass over an authored world producing the findings the Issues
 * instrument lists. A rule is data — id, severity, owning editor section, and a `check` — so the same set
 * can be run whole (Issues) or filtered to a subset (Triggers) without a second implementation.
 *
 * Everything here is pure: no React, no storage, no world mutation. A rule diagnoses; where the repair is
 * unambiguous it also carries a `fix`, which returns a new world rather than editing the one it was given.
 */
import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import type { OpeningKey } from '@/lib/drawnOpening';
import {
  collectPlaceholderPlacements, decodePlaceholderToken, describePlaceholders, encodePlaceholderToken,
  hasPlaceholders, parsePlaceholderText, placeholderChildren, placeholderIsChoice,
  placeholderKindNoun, placeholderWeight, pinText, relinkedPin,
  resolvePlaceholders,
  type PlaceholderFinding, type PlaceholderPick, type PlaceholderToken,
} from '@/lib/placeholders';
import { labelPlaceholders, worldPlacementLetters, type PlacementLetters } from '@/lib/placementLetters';
import { travelEnds } from '@/lib/locationGraph';
import {
  allPinRows, entityPinTies, collectPins, hasDeadValueId, indexPlaceholders, isBlueprintSideSource, ownedName, pinConflict, pinSourceOwnerId, pinsTargeting, strandedLinkPins,
  valuePinners, type PinEditorWorld, type PinFinding, type PinRow, type PinSourceKind,
} from '@/lib/placeholderPins';
import { copyOf, effectiveCopy } from '@/lib/blueprints';
import { copyNeeds, isUntouchedCopy, type CopyNeed } from '@/lib/blueprintCopies';
import { acceptsBlueprintChips, type ChipField } from '@/lib/blueprintChips';
import { blueprintIds, copyName } from '@/lib/placeholderBlueprints';
import { holdsAsChip, qualifiedPlaceholderName, sharedWeightOriginal } from '@/lib/placeholderTree';
import {
  allPlaceholders, mapAllPlaceholders, placeholderOwners, withoutPlaceholders, type PlaceholderSlices,
} from '@/lib/placeholderHomes';
import { matchKey } from '@/lib/entityMatch';
import { statBoxLookups, type CodeCardWorld } from '@/lib/codeWorldLookup';
import { scriptBoxOptions } from '@/lib/scriptBoxOptions';
import { codeDiagnostics, type CodeDiagnostic, type SurfaceAnalysisOptions, type UnknownName } from '@/lib/statCodeAnalysis';
import { codeNames, type ScriptName, type ScriptNameKind } from '@/lib/statCodeResolver';
import { STAT_CODE_SURFACE } from '@/lib/statCodeSurface';
import { activeDescriptor } from '@/lib/statContext';
import {
  describeInThresholdUnits, describeThreshold, descriptorSpans, isThresholdOutOfRange, sortedDescriptors,
  statAuthoredStart, statStartValue, thresholdValue, uncoveredSpan, valueThreshold,
} from '@/lib/statDescriptorGeometry';
import { statCodeName } from '@/lib/statCodeNames';
import { filledCodeBoxes, noBoxes, TIMING_LABEL } from '@/lib/statCodeTiming';
import { filledScripts, hasCode, scriptLabel } from '@/lib/scripts';
import { scriptPlaceholderUses } from '@/lib/placeholderScriptUses';
import { scanStatWrites } from '@/lib/statCodeWriteScan';
import {
  effectScriptBoxes, itemScriptBoxes, routeTargets, skillScriptBoxes, statCodeOwners, traitCodeBoxes, worldToolBoxes, type CodeOwner, type CodeOwners, type TraitRun,
} from '@/lib/statCodeTargets';
import {
  allScriptEntries, rowKeyOf, runRowPlace, scriptEntryKey, worldScriptList, type ListedScript, type ScriptEntry, type ScriptTreeWorld,
} from '@/lib/worldScripts';
import { estimateTokens } from '@/lib/memoryUtils';
import { entityImages, galleryLinks } from '@/lib/entityImages';
import { galleryView, locationLinks, mapEmbeddedGallery, mapMediaImages } from '@/lib/mediaGallery';
import {
  dataUrlBytes, dataUrlMime, dataUrlRealMime, imageFormatLabel, isConvertibleImage,
  relabelDataUrl, sniffDataUrlMime,
} from '@/lib/imageBytes';
import { formatBytes, type ImageCap } from '@/lib/imageOptim';
import { MAP_PARENT, mediaItemId, worldImageItems, type MediaItem } from '@/lib/mediaIndex';
import { clamp } from '@/lib/utils';
import { withoutRoutinePlace } from '@/lib/entityKind';
import { namedPlacesOf, presenceIn, unreachedRowPlaces, withMembership, type PlacesWorld } from '@/lib/entityPlaces';
import { placeholderValueTexts } from '@/lib/chipFields';
import { worldChipRecords, type WorldChipRecord } from '@/lib/chipWorld';
import {
  broughtIds, canBePlayer, editorGateInput, linksInTreeOrder, originalOf, resolveOwners, type GlobalTree, type Owner,
  type OwnerWorld,
} from '@/lib/owners';
import { partOf, playedEntityIds, scopedEntries, scopeKey, type OwnerId } from '@/lib/scope';
import {
  NO_ACTIVE, activeOf, alwaysOnOverMax, gateIndexCache, gateTrees, gateTreeOf, complementary, deadRequirements, gateOf, gateStates, globalItems, groupPickState, neverUnlockable, sameCondition, settleDefaults,
  unstableCycles, ruleStates, holdGateInput, clauseText, conditionClauses, type ClauseHost, type RequirementState, type GateScopeTree, type GateInput, type GateOwner, type GateState, type GateStat, type GateStatSet, type GateStates, type GateStats, type GateTraitRef,
} from '@/lib/traitGates';
import { blueprintGateStats, startingGateStats } from '@/lib/gateStats';
import { locationRuleStates } from '@/lib/imageVisibility';
import { mediaEntry } from '@/lib/mediaList';
import { allowedWeatherKinds, weatherChanges, WEATHER_LABELS } from '@/lib/weather';
import { setupGates, setupWorldOf } from '@/lib/setupGates';
import { ruleText, requirementText } from '@/lib/traitGateLine';
import { conditionsOf } from '@/lib/requirements';
import { gatesOf, rigSubjects, worldGates, type GateAt, type RigSubject, type WorldGate } from '@/lib/gates';
import { isReadable, worldReach, type Reach, type ReadHost, type ReadableCondition } from '@/lib/canRead';
import { isAlwaysOn } from '@/lib/traitEffects';
import { blueprintItemIds, offeredWorldTraits, statRows, statRowSide, type StatRow } from '@/lib/traitTree';
import { globalStatsOf, resolvedEntityStats, resolvedEntityStatTree } from '@/lib/statLinks';
import { openingKeyId, openingLabelMap } from '@/lib/openingCondition';
import { traitStatRows } from '@/lib/traitRows';
import { openingPickGroups, type OpeningPickGroup } from './openingPick';
import { checkFailureDetails, type CheckFailureKind } from './checkFailure';
import type {
  DictionaryEntry, Entity, GalleryImage, GalleryLink, GameLocation, PersonaRef, Placeholder, PlaceholderPin, PlaceholderValue, Script, Stat, StatDescriptor,
  StatCondition, Trait, TraitGroup, TraitLink, Condition, Requirement, World, Opening, WeatherKind, Item,
  LayeredMediaEntry, MediaLayer,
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
// eslint-disable-next-line no-restricted-syntax -- severity ids, not text
export const SEVERITIES: readonly Severity[] = ['error', 'warning', 'info'] as const;

/** The editor tab that owns a finding's items — where Open navigates to. */
export type FindingSection =
  | 'overview' | 'stats' | 'entities' | 'items' | 'effects' | 'skills' | 'locations' | 'traits' | 'dictionary' | 'placeholders' | 'scripts' | 'tools' | 'media' | 'options';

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
  /** What tells apart two findings of one rule about the same items. */
  key?: string;
  /** Why this world's findings carry no Fix, where their rule has one. */
  fixOff?: string;
  /** On a {@link BENCH_CHECK_FAILED} finding: the rule that gave no findings. */
  failedRuleId?: string;
  failureKind?: CheckFailureKind;
  /** On a {@link BENCH_CHECK_FAILED} finding: the Copy Details text, with no world content. */
  details?: string;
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

/** A shared result several rules read, run as its own check before the first of them. */
export interface RuleReport extends RuleHead {
  /** Works the report out for `world`, so the rules that read it find it ready. */
  build(world: RuleWorld): void;
}

export interface Rule extends RuleHead {
  check(world: RuleWorld): Finding[];
  /** The report this rule reads. When the report times out or throws, the rule does not run. */
  reads?: RuleReport;
}

const quote = (text: string) => i18n.t(($) => $.editor.bench.quoted, { text });

/** What a finding calls an item the author left blank. */
const untitled = () => i18n.t(($) => $.editor.bench.rules.untitled);

/** What a finding calls the world when it has no name. */
const thisWorld = () => i18n.t(($) => $.editor.bench.rules.thisWorld);

/** The owner a world script's fallback name reads (Q6). */
export const worldScriptOwner = (): string => i18n.t(($) => $.editor.bench.rules.worldScriptOwner);

/** A script as a finding names it: by its name, its timing and its home; unnamed, by its home and timing (Q6, Q49).
 *  A null home is the world. `owner` names the entity that holds the home, as in `of “Mira”`. */
export const scriptRef = (script: Pick<Script, 'name' | 'timing'>, home: string | null, owner?: string): string => {
  const name = script.name?.trim();
  const timing = TIMING_LABEL[script.timing];
  if (!name) {
    if (home === null) {
      return owner === undefined
        ? i18n.t(($) => $.editor.bench.rules.scriptRef.unnamedWorld, { timing })
        : i18n.t(($) => $.editor.bench.rules.scriptRef.unnamedWorldOf, { timing, owner });
    }
    return owner === undefined
      ? i18n.t(($) => $.editor.bench.rules.scriptRef.unnamed, { home, timing })
      : i18n.t(($) => $.editor.bench.rules.scriptRef.unnamedOf, { home, timing, owner });
  }
  if (home === null) {
    return owner === undefined
      ? i18n.t(($) => $.editor.bench.rules.scriptRef.namedWorld, { name, timing })
      : i18n.t(($) => $.editor.bench.rules.scriptRef.namedWorldOf, { name, timing, owner });
  }
  return owner === undefined
    ? i18n.t(($) => $.editor.bench.rules.scriptRef.named, { name, timing, home })
    : i18n.t(($) => $.editor.bench.rules.scriptRef.namedOf, { name, timing, home, owner });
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

/** `world` carrying the four placeholder-bearing slices, each through `withSlice`. */
const withPlaceholderSlices = (world: RuleWorld, next: PlaceholderSlices): RuleWorld =>
  withSlice(withSlice(withSlice(withSlice(world, 'placeholders', next.placeholders), 'entities', next.entities),
    'items', next.items), 'dictionaries', next.dictionaries);

/** The world with `fn` applied to every placeholder, whichever list holds it — the world's own, an
 *  entity's, an item's or a book's — so a fix repairs exactly what its check reported. */
const withMappedPlaceholders = (world: RuleWorld, fn: (ph: Placeholder) => Placeholder): RuleWorld =>
  withPlaceholderSlices(world, mapAllPlaceholders(world, fn));

/** The world with the given placeholders removed from whichever list holds them. */
const withoutDeadPlaceholders = (world: RuleWorld, ids: ReadonlySet<string>): RuleWorld =>
  withPlaceholderSlices(world, withoutPlaceholders(world, ids));

/** "a, b, and c" — how a finding names the handful of items it covers. */
const listNames = (names: string[]): string => formatList(names, 'conjunction');

/** What the scripts of one world read from the placeholder maps. */
interface ScriptUses {
  names: ReadonlySet<string>;
  /** The scripts that can read any placeholder, in editor order. */
  open: CountedScript[];
}

type CountedScript = Pick<ScriptEntry, 'script' | 'ownerName' | 'entity'> & { home?: ScriptEntry['home'] };

/** Scripts stored on a Link that no listed entry carries, because the Link's original is gone. They cannot
 *  run, so only the delete Fix reads them: the stored work returns with the original. */
const strandedLinkScripts = (world: RuleWorld, listed: ReadonlySet<Script>): CountedScript[] =>
  (world.entities ?? []).flatMap((entity) => [...entity.statLinks ?? [], ...entity.traitLinks ?? []]
    .flatMap((link) => Object.values<{ scripts?: { value: Script[] } }>(link.overrides ?? {}))
    .flatMap((override) => override.scripts?.value ?? [])
    .filter((script) => !listed.has(script))
    .map((script) => ({ script, ownerName: entity.name, entity: null })));

const scriptUsesByWorld = new WeakMap<RuleWorld, ScriptUses>();

/** Every script box in the world, whatever gates or switches off what holds it. */
const scriptUsesOf = (world: RuleWorld): ScriptUses => {
  const hit = scriptUsesByWorld.get(world);
  if (hit) return hit;
  const tree: ScriptTreeWorld = {
    ...scriptTreeWorldOf(world), items: world.items, itemGroups: world.itemGroups, effects: world.effects,
    effectGroups: world.effectGroups, skills: world.skills, skillGroups: world.skillGroups, worldTools: world.tools,
  };
  const names = new Set<string>();
  const listed = allScriptEntries(tree);
  const stranded = strandedLinkScripts(world, new Set(listed.map(({ script }) => script)));
  const open = [...listed, ...stranded].filter(({ script }) => {
    if (!hasCode(script)) return false;
    const uses = scriptPlaceholderUses(script.code);
    for (const name of uses.names) names.add(name);
    return uses.open;
  });
  const uses = { names, open };
  scriptUsesByWorld.set(world, uses);
  return uses;
};

/** The line that says which scripts turn the delete Fix off, or undefined while it is on. */
const scriptFixOff = (world: RuleWorld): string | undefined => {
  const refs = scriptUsesOf(world).open.map(({ home, script, ownerName, entity }) => {
    if (home?.kind === 'world') return scriptRef(script, null);
    // A Tool's script carries the Tool's name, which the home already says.
    const named = home?.kind === 'tool' ? { timing: script.timing } : script;
    return scriptRef(named, labelOf(ownerName, world), entity ? labelOf(entity.name, world) : undefined);
  });
  if (!refs.length) return undefined;
  const shown = refs.slice(0, 3);
  const rest = refs.length - shown.length;
  const scripts = rest > 0
    ? i18n.t(($) => $.editor.bench.rules.placeholderUnused.namesAndMore, { names: formatList(shown, 'unit'), count: rest })
    : listNames(shown);
  return i18n.t(($) => $.editor.bench.rules.placeholderUnused.fixOff, { scripts });
};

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
  name: labelPlaceholders(entity.name ?? '', allPlaceholders(world), { letters: lettersOf(world) }) || untitled(),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.aliasLeadingArticle.summary, { count }),
  check: (world) => (world.entities ?? []).flatMap((entity) =>
    aliasesOf(entity, world)
      .filter((alias) => LEADING_ARTICLE.test(alias))
      .map((alias) => finding(
        aliasLeadingArticle,
        i18n.t(($) => $.editor.bench.rules.aliasLeadingArticle.message, { alias }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.entityMatchCollision.summary, { count }),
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
          items.length > 2
            ? i18n.t(($) => $.editor.bench.rules.entityMatchCollision.messageMany, { text: bucket.text, names: listNames(items.map((i) => i.name)) })
            : i18n.t(($) => $.editor.bench.rules.entityMatchCollision.messageTwo, { text: bucket.text, names: listNames(items.map((i) => i.name)) }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.aliasSelfDuplicate.summary, { count }),
  check: (world) => (world.entities ?? []).flatMap((entity) => {
    const name = describePlaceholders(entity.name ?? '', allPlaceholders(world));
    return aliasesOf(entity, world)
      // An articled alias of an articled name is the article rule's: its fix strips to a bare form the
      // name can't match on its own, where deleting the alias would drop that coverage.
      .filter((alias) => !LEADING_ARTICLE.test(alias))
      .filter((alias) => nameCoversAlias(name, alias))
      .map((alias) => finding(
        aliasSelfDuplicate,
        i18n.t(($) => $.editor.bench.rules.aliasSelfDuplicate.message, { alias }),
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
  labelPlaceholders(text ?? '', allPlaceholders(world), { letters: lettersOf(world) }).trim() || untitled();

/** The world's traits, then every trait an entity owns. */
const everyTrait = (world: RuleWorld): Trait[] => [
  ...(world.traits ?? []), ...(world.entities ?? []).flatMap((e) => e.traits ?? []),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.linkConnectionBroken.summary, { count }),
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
        i18n.t(($) => $.editor.bench.rules.linkConnectionBroken.message, { name: item.name }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.entityLocationOrphan.summary, { count }),
  check: (world) => {
    const known = new Set((world.locations ?? []).map((l) => l.id));
    return (world.entities ?? [])
      .filter((entity) => routineMissing(entity, known).length > 0)
      .map((entity) => {
        const item = asItem(entity, world);
        return finding(entityLocationOrphan, i18n.t(($) => $.editor.bench.rules.entityLocationOrphan.message, { name: item.name }), [item]);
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

const itemBecomesMissingItem: Rule = {
  id: 'item-becomes-missing-item',
  severity: 'error',
  section: 'items',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.itemBecomesMissingItem.summary, { count }),
  // An item with no Uses never reads its When Empty.
  check: (world) => {
    const known = new Set((world.items ?? []).map((i) => i.id));
    return (world.items ?? [])
      .filter((i) => i.uses !== undefined && i.whenEmpty?.kind === 'becomes' && !known.has(i.whenEmpty.itemId))
      .map((i) => {
        const item = namedItem(i.id, i.name, world, 'items');
        return finding(itemBecomesMissingItem, i18n.t(($) => $.editor.bench.rules.itemBecomesMissingItem.message, { name: item.name }), [item]);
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

/** Every pin in the world, walked once per world object — four rules read the same list. */
const allPinRowsByWorld = new WeakMap<RuleWorld, PinRow[]>();
const allPinRowsOf = (world: RuleWorld): PinRow[] => {
  let rows = allPinRowsByWorld.get(world);
  if (!rows) allPinRowsByWorld.set(world, (rows = allPinRows(pinEditorWorld(world))));
  return rows;
};
/** Those rows without a fresh Add Placeholder Pin row: it names no placeholder yet, so there is no pin to check. */
const pinRowsByWorld = new WeakMap<RuleWorld, PinRow[]>();
const pinRowsOf = (world: RuleWorld): PinRow[] => {
  let rows = pinRowsByWorld.get(world);
  if (!rows) {
    rows = allPinRowsOf(world).filter((row) => row.pin.placeholderId);
    pinRowsByWorld.set(world, rows);
  }
  return rows;
};

/** Which tab a pin source's finding item opens on, and whether the item reads by the source's own name or
 *  by the label every pin surface gives the row. One row per kind, beside the source table's own. */
/* eslint-disable no-restricted-syntax -- editor section ids, not text */
const PIN_SOURCE_TABS: Record<PinSourceKind, { section: FindingSection; byLabel?: boolean }> = {
  trait: { section: 'traits' },
  location: { section: 'locations' },
  descriptor: { section: 'stats', byLabel: true },
  value: { section: 'placeholders', byLabel: true },
  option: { section: 'options', byLabel: true },
};
/* eslint-enable no-restricted-syntax */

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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderPinBroken.summary, { count }),
  // Only the placeholder has to exist. Pinning a value its list doesn't carry is the feature — a source
  // forcing a shade nobody else rolls — and play applies it verbatim.
  check: (world) => {
    const known = new Set(allPlaceholders(world).map((p) => p.id));
    return pinRowsOf(world)
      .filter((row) => !known.has(row.pin.placeholderId))
      .map((row) => finding(
        placeholderPinBroken, i18n.t(($) => $.editor.bench.rules.placeholderPinBroken.message, { label: row.label }), [pinSourceItem(row, world)],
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderPinUnknownValue.summary, { count }),
  check: (world) => {
    const placeholders = allPlaceholders(world);
    const byId = indexPlaceholders(placeholders);
    return pinRowsOf(world)
      .filter((row) => deadPinTarget(row.pin, byId))
      .map((row) => {
        const target = placeholderItem(row.pin.placeholderId, world);
        const values = { label: row.label, target: target.name };
        return finding(
          placeholderPinUnknownValue,
          row.pin.value
            ? i18n.t(($) => $.editor.bench.rules.placeholderPinUnknownValue.appliesAsWritten, {
              ...values, value: describePlaceholders(row.pin.value, placeholders),
            })
            : i18n.t(($) => $.editor.bench.rules.placeholderPinUnknownValue.ignored, values),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderPinConflict.summary, { count }),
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
      const target = placeholderItem(id, world);
      const values = { target: target.name, names: listNames(contested.map((entry) => quote(entry.row.label))) };
      return [finding(
        placeholderPinConflict,
        winners.length === 1
          ? i18n.t(($) => $.editor.bench.rules.placeholderPinConflict.oneWinner, { ...values, winner: winners[0] })
          : i18n.t(($) => $.editor.bench.rules.placeholderPinConflict.eitherWinner, { ...values, winners: formatList(winners, 'disjunction') }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderPinEntityTie.summary, { count }),
  check: (world) => {
    const editor = pinEditorWorld(world);
    const byId = indexPlaceholders(editor.placeholders);
    const targets = [...new Set(pinRowsOf(world).map((row) => row.pin.placeholderId))].filter((id) => byId.has(id));
    return targets.flatMap((id) => entityPinTies(editor, id).map((tie) => {
      const target = placeholderItem(id, world);
      const values = { target: target.name, names: listNames(tie.rows.map((row) => quote(row.label))), winner: tie.winner.label };
      return finding(
        placeholderPinEntityTie,
        tie.unlessPlayed.length
          ? i18n.t(($) => $.editor.bench.rules.placeholderPinEntityTie.messageUnlessPlayed, {
            ...values, played: formatList(tie.unlessPlayed.map((e) => quote(labelOf(e.name, world))), 'disjunction'),
          })
          : i18n.t(($) => $.editor.bench.rules.placeholderPinEntityTie.message, values),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderPinCycle.summary, { count }),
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
    const readAs = (state: Record<string, string>, ids: string[]) => formatList(ids.map((id) => {
      const value = describePlaceholders(state[id] ?? '', placeholders);
      return value
        ? i18n.t(($) => $.editor.bench.rules.placeholderPinCycle.reads, { name: name(id), value })
        : i18n.t(($) => $.editor.bench.rules.placeholderPinCycle.readsNothing, { name: name(id) });
    }), 'unit');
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
        const values = {
          names: listNames(ids.map((id) => quote(name(id)))),
          loop: hit.loop.map((s) => readAs(s, ids)).join(i18n.t(($) => $.editor.bench.rules.thenSeparator)),
        };
        return [finding(
          placeholderPinCycle,
          start
            ? i18n.t(($) => $.editor.bench.rules.placeholderPinCycle.messageRolled, { ...values, start })
            : i18n.t(($) => $.editor.bench.rules.placeholderPinCycle.message, values),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderPinSelf.summary, { count }),
  // Direct self-pin only. A value pinning a placeholder that pins back is a loop, which the cycle rule
  // reports in the terms that loop needs.
  check: (world) => {
    return pinRowsOf(world)
      .filter((row) => row.source.kind === 'value' && row.source.placeholderId === row.pin.placeholderId)
      .map((row) => {
        const target = placeholderItem(row.pin.placeholderId, world);
        return finding(
          placeholderPinSelf,
          i18n.t(($) => $.editor.bench.rules.placeholderPinSelf.message, { label: row.label, target: target.name }),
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

/** One row a finding can name: the Chip Field texts of one record, or of one entity with its own stats. The item
 *  is built on demand: `chipBearingTexts` runs outside the editor gate and reads only the texts, so it must not
 *  read the item names' catalog text. */
interface ChipOwner {
  section: FindingSection;
  item: () => FindingItem;
  texts: string[];
  /** The entity whose own trait or trait group this is. */
  traitOwner?: Entity;
}

/** A location by id, as its tree row names it. */
const locationLabel = (id: string, world: RuleWorld): string =>
  labelOf(world.locations?.find((l) => l.id === id)?.name, world);

const chipOwner = (row: WorldChipRecord, world: RuleWorld): ChipOwner => {
  const { texts } = row;
  const named = (section: FindingSection, id: string, name: string | undefined): ChipOwner =>
    ({ section, texts, item: () => namedItem(id, name, world, section) });
  switch (row.kind) {
    case 'overview':
      return { section: 'overview', texts, item: () => ({ id: 'overview', name: row.record.name || i18n.t(($) => $.editor.bench.rules.overview), section: 'overview' }) };
    case 'entity':
      return { section: 'entities', texts, item: () => ({ ...asItem(row.record, world), section: 'entities' }) };
    case 'item':
      return named('items', row.record.id, row.record.name);
    case 'location':
      return named('locations', row.record.id, row.record.name);
    // Each leg is filed under the location it leaves, whose panel shows that box first.
    case 'connection':
      return {
        section: 'locations',
        texts,
        item: () => ({
          id: row.from,
          name: i18n.t(($) => $.editor.bench.rules.travelHintItem, { from: locationLabel(row.from, world), to: locationLabel(row.to, world) }),
          section: 'locations',
        }),
      };
    case 'entry':
      return { section: 'dictionary', texts, item: () => ({ ...entryItem(row.record, world), section: 'dictionary' }) };
    case 'trait':
    case 'traitGroup':
      return { ...named('traits', row.record.id, row.record.name), traitOwner: row.owner };
    case 'stat':
    case 'statGroup':
      return named('stats', row.record.id, row.record.name);
    default:
      throw new Error(`No finding row for a ${row.kind}`);
  }
};

/** Every row with Chip Field text, placeholder values and reworded values left out. An entity's own stats, stat
 *  groups and stat links read on the entity's row; its own traits and trait groups keep their rows. */
const chipOwners = (world: RuleWorld): ChipOwner[] => {
  const out: ChipOwner[] = [];
  const entityRows = new Map<Entity, ChipOwner>();
  for (const row of worldChipRecords(world, { values: false })) {
    const host = row.owner && row.kind !== 'trait' && row.kind !== 'traitGroup' ? entityRows.get(row.owner) : undefined;
    if (host) {
      host.texts.push(...row.texts);
      continue;
    }
    const owner = chipOwner(row, world);
    if (row.kind === 'entity') entityRows.set(row.record, owner);
    out.push(owner);
  }
  return out;
};

/** Every Chip Field text outside placeholder values and reworded values, flat. A drop in the Placeholders tree reads them. */
export const chipBearingTexts = (world: RuleWorld): string[] =>
  chipOwners(world).flatMap((owner) => owner.texts);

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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.chipUnknownPlaceholder.summary, { count }),
  check: (world) => {
    const known = new Set(allPlaceholders(world).map((p) => p.id));
    return chipOwners(world)
      .filter((owner) => [...chipIds(owner.texts)].some((id) => !known.has(id)))
      .map((owner) => {
        const item = owner.item();
        return finding(chipUnknownPlaceholder, i18n.t(($) => $.editor.bench.rules.chipUnknownPlaceholder.message, { name: item.name }), [item]);
      });
  },
};

/** A pin as this count reads it: the pin, and the item that opens its source. */
interface PinUse {
  pin: PlaceholderPin;
  source: FindingItem;
}

/** A listed pin's source, named as the Values tab names it. A link's override opens on the link's row. */
const pinUseSource = (row: PinRow, world: RuleWorld): FindingItem =>
  row.source.kind === 'trait' && row.source.link
    ? { id: row.source.link.linkId, name: row.label, section: 'traits' }
    : { ...pinSourceItem(row, world), name: row.label };

const pinUsesByWorld = new WeakMap<RuleWorld, PinUse[]>();
const pinUsesOf = (world: RuleWorld): PinUse[] => {
  let uses = pinUsesByWorld.get(world);
  if (!uses) {
    const rows = allPinRowsOf(world);
    uses = [
      ...rows.map((row) => ({ pin: row.pin, source: pinUseSource(row, world) })),
      ...strandedLinkPins(pinEditorWorld(world), new Set(rows.map((row) => row.pin))).map(({ entity, link, pin }): PinUse => ({
        pin,
        source: { id: entity.id, name: ownedName(labelOf(entity.name, world), labelOf(link.originalName, world)), section: 'entities' },
      })),
    ];
    pinUsesByWorld.set(world, uses);
  }
  return uses;
};

/** Every text in the world a chip token can sit in. "Never used" has to mean unmentioned *anywhere*, so this is
 *  wider than the Chip Fields: a chip parked in a box that takes none still keeps its placeholder. */
const allChipTexts = (world: RuleWorld): Array<string | undefined> => [
  ...worldChipRecords(world).flatMap((row) => row.texts),
  world.worldOverview?.description,
  ...(world.statUpdates ?? []).map((u) => u.prompt),
  ...pinUsesOf(world).map((use) => use.pin.value),
];

/** The placeholders no chip anywhere references, each with the sources that pin it. A pin is authored
 *  intent, not a placement: any row naming a placeholder counts, empty value included. So the two rules over
 *  this list exactly partition "unplaced", and the delete-fix can never orphan a pin. A blueprint is placed or
 *  pinned wherever a copy of it is, and a copy is never listed: it exists because a trait needs it (see
 *  lib/blueprintCopies). */
const unplacedPlaceholders = (world: RuleWorld): Array<{ placeholder: Placeholder; pinnedBy: FindingItem[] }> => {
  const placed = chipIds(allChipTexts(world));
  const all = allPlaceholders(world);
  const { names } = scriptUsesOf(world);
  for (const p of all) if (names.has(p.name)) placed.add(p.id);
  for (const p of all) if (p.blueprintId && placed.has(p.id)) placed.add(p.blueprintId);
  const blueprintOf = new Map(all.flatMap((p) => (p.blueprintId ? [[p.id, p.blueprintId] as const] : [])));
  const pinned = new Map<string, FindingItem[]>();
  for (const { pin, source } of pinUsesOf(world)) {
    const id = blueprintOf.get(pin.placeholderId) ?? pin.placeholderId;
    const sources = pinned.get(id);
    if (sources) sources.push(source);
    else pinned.set(id, [source]);
  }
  return all
    .filter((p) => !p.blueprintId && !placed.has(p.id))
    .map((placeholder) => ({ placeholder, pinnedBy: pinned.get(placeholder.id) ?? [] }));
};

const placeholderUnused: Rule = {
  id: 'placeholder-unused',
  severity: 'info',
  section: 'placeholders',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderUnused.summary, { count }),
  check: (world) => {
    const fixOff = scriptFixOff(world);
    return unplacedPlaceholders(world)
      .filter(({ pinnedBy }) => pinnedBy.length === 0)
      .map(({ placeholder }) => {
        const item = placeholderItem(placeholder.id, world);
        const found = finding(placeholderUnused, i18n.t(($) => $.editor.bench.rules.placeholderUnused.message, { name: item.name }), [item]);
        return fixOff ? { ...found, fixOff } : found;
      });
  },
  fix: (world) => {
    if (scriptUsesOf(world).open.length) return world;
    const dead = new Set(unplacedPlaceholders(world)
      .filter(({ pinnedBy }) => pinnedBy.length === 0)
      .map(({ placeholder }) => placeholder.id));
    if (dead.size === 0) return world;
    return withoutDeadPlaceholders(world, dead);
  },
};

/** The forgot-to-place case: a pin sets a value, but no text carries the chip, so the pinned value
 *  is never seen. No fix — only the author knows where the chip belongs. */
const placeholderPinnedUnused: Rule = {
  id: 'placeholder-pinned-unused',
  severity: 'warning',
  section: 'placeholders',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderPinnedUnused.summary, { count }),
  check: (world) => {
    const flagged = unplacedPlaceholders(world)
      .filter(({ pinnedBy }) => pinnedBy.length > 0)
      .map(({ placeholder, pinnedBy }) => ({ item: placeholderItem(placeholder.id, world), pinnedBy }));
    // The grouped row dedups items by id, so each record gets one entry that names every source on it and
    // every flagged placeholder those sources pin.
    const bySource = new Map<string, { source: FindingItem; labels: Set<string>; pinned: Set<string> }>();
    for (const { item, pinnedBy } of flagged) {
      for (const source of pinnedBy) {
        const record = bySource.get(source.id) ?? { source, labels: new Set<string>(), pinned: new Set<string>() };
        record.labels.add(source.name);
        record.pinned.add(quote(item.name));
        bySource.set(source.id, record);
      }
    }
    const merged = new Map([...bySource].map(([id, { source, labels, pinned }]) => [id, {
      ...source,
      name: i18n.t(($) => $.editor.bench.rules.placeholderPinnedUnused.sourceItem, {
        name: listNames([...labels]), pinned: listNames([...pinned]),
      }),
    }]));
    return flagged.map(({ item, pinnedBy }) => {
      // A flagged placeholder that also pins one is a source record too, and its entry has to say so.
      const items = new Map([[item.id, merged.get(item.id) ?? item]]);
      for (const { id } of pinnedBy) items.set(id, merged.get(id)!);
      return finding(
        placeholderPinnedUnused,
        i18n.t(($) => $.editor.bench.rules.placeholderPinnedUnused.message, {
          name: item.name, sources: listNames([...new Set(pinnedBy.map((source) => source.name))]),
        }),
        [...items.values()],
      );
    });
  },
};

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
      const worldLabel = label(worldScriptOwner());
      return { listed, ref: scriptRef(box, null), label: worldLabel, item: { id: listed.key, name: worldLabel, section } };
    }
    const { box: { entity } } = listed;
    const [id, name] = listed.kind === 'stat' ? [listed.box.stat.id, listed.box.stat.name] : [listed.box.trait.id, listed.box.trait.name];
    const home = labelOf(name, world);
    if (!entity) return { listed, ref: scriptRef(box, home), label: label(home), item: namedItem(id, name, world, section) };
    return {
      listed, ref: scriptRef(box, home, labelOf(entity.name, world)), label: label(home),
      item: { ...asItem(entity, world), section },
    };
  });
};

/** What a script's `owner` holds where the rules judge it. */
type OwnerReach =
  /** No owner: the sentence says which kind of script has none. */
  | { none: 'world' | 'stat' | 'trait' }
  /** An item's, Effect's or Skill's holder, which only play knows. The warning rule checks its names. */
  | { anyOwner: true }
  /** One owner's stats; `blueprint` marks a Blueprint stat's group, which an owner can outgrow. */
  | { stats: ReadonlyMap<string, Stat>; blueprint: boolean }
  /** A Blueprint trait's owners: each entity whose link runs its scripts (Q12). */
  | { linkers: readonly CodeOwner[] };

const ownerReachOf = ({ kind, box }: ListedScript): OwnerReach => {
  if (kind === 'world') return { none: 'world' };
  if (!box.owner) return { none: kind };
  const blueprint = !box.entity;
  if (kind === 'trait' && blueprint) return { linkers: box.runs.flatMap(({ owner }) => (owner ? [owner] : [])) };
  return { stats: box.owner.byCodeName, blueprint };
};

/** A lookup of `stat` on the owner of a script that has none, said for the kind of script it is. */
const ownerlessLookup = (ref: string, stat: string, kind: 'world' | 'stat' | 'trait'): string => {
  switch (kind) {
    case 'world': return i18n.t(($) => $.editor.bench.rules.statLookup.noOwnerWorld, { ref, stat });
    case 'stat': return i18n.t(($) => $.editor.bench.rules.statLookup.noOwnerGlobalStat, { ref, stat });
    case 'trait': return i18n.t(($) => $.editor.bench.rules.statLookup.noOwnerGlobalTrait, { ref, stat });
  }
};

/** One script of any home, with the reader options its editor gives its box. */
interface ReadScript {
  ref: string;
  item: FindingItem;
  label: string;
  code: string;
  /** What the box's `owner` holds. */
  reach: OwnerReach;
  options: SurfaceAnalysisOptions;
  /** Every Script Name in the code. */
  names: readonly ScriptName[];
}

/** `compute` run once for each world object. */
const oncePerWorld = <T>(compute: (world: RuleWorld) => T) => {
  const cache = new WeakMap<RuleWorld, T>();
  return (world: RuleWorld): T => {
    if (!cache.has(world)) cache.set(world, compute(world));
    return cache.get(world) as T;
  };
};

/** Every filled script a name rule reads: the world's, stats' and traits', then those of World Tools, items,
 *  Effects and Skills. */
const readScriptsOf = oncePerWorld((world): ReadScript[] => {
  const owners = codeOwnersOf(world);
  const cardWorld: CodeCardWorld = {
    ...world, stats: world.stats ?? [], traits: world.traits ?? [], traitGroups: world.traitGroups ?? [],
    entities: world.entities ?? [], worldScripts: world.scripts, worldTools: world.tools,
    placeholders: allPlaceholders(world), placeholderOwners: placeholderOwners(world),
  };
  const optionsOf = scriptBoxOptions(owners, cardWorld, statBoxLookups(cardWorld));
  const read = (code: string, options: SurfaceAnalysisOptions, rest: Pick<ReadScript, 'ref' | 'label' | 'item' | 'reach'>): ReadScript => ({
    ...rest, code, options, names: codeNames(code, options),
  });
  const listed = ruleScripts(world, owners).map(({ listed, ref, label, item }) => read(
    listed.box.code,
    listed.kind === 'world' ? optionsOf.world(listed.box) : listed.kind === 'stat' ? optionsOf.stat(listed.box) : optionsOf.trait(listed.box),
    { ref, label, item, reach: ownerReachOf(listed) },
  ));
  const recordScript = (box: Script, options: SurfaceAnalysisOptions, record: { id: string; name: string }, section: FindingSection) => {
    const home = labelOf(record.name, world);
    return read(box.code, options, {
      ref: scriptRef(box, home), label: scriptLabel(box, home), item: namedItem(record.id, record.name, world, section),
      reach: options.anyOwner ? { anyOwner: true } : { none: 'world' },
    });
  };
  const scripts = [
    ...listed,
    ...worldToolBoxes(cardWorld).map((box) => recordScript(box, optionsOf.tool(box), box.tool, 'tools')),
    ...itemScriptBoxes(cardWorld).map((box) => recordScript(box, optionsOf.held(box), box.item, 'items')),
    ...effectScriptBoxes(cardWorld).map((box) => recordScript(box, optionsOf.held(box), box.effect, 'effects')),
    ...skillScriptBoxes(cardWorld).map((box) => recordScript(box, optionsOf.held(box), box.skill, 'skills')),
  ];
  return scripts;
});

/** A name the code writes as a key of a stat map. */
const isStatKey = (name: ScriptName): name is Extract<ScriptName, { kind: 'stat' }> => name.kind === 'stat' && !!name.key;

/** Whether a name is text of this kind. */
const isTextOf = (name: ScriptName, kind: ScriptNameKind): name is Extract<ScriptName, { kind: 'text' }> =>
  name.kind === 'text' && name.kinds.includes(kind);

const unknownStatMisses = (world: RuleWorld): { item: FindingItem; miss: string; blueprintOwner: boolean }[] => {
  const owners = codeOwnersOf(world);
  const inWorld = owners.world.byCodeName;
  return readScriptsOf(world).flatMap(({ names, reach, ref, item }) => {
    const misses = new Map<string, boolean>();
    const miss = (text: string, blueprintOwner = false) => misses.set(text, blueprintOwner);
    for (const { key: stat, owner } of names.filter(isStatKey)) {
      if (owner.route === 'world') {
        if (!inWorld.has(stat)) miss(i18n.t(($) => $.editor.bench.rules.statLookup.unknownName, { ref, stat }));
      } else if (owner.route === 'owner') {
        if ('anyOwner' in reach) continue;
        else if ('none' in reach) miss(ownerlessLookup(ref, stat, reach.none));
        else if ('linkers' in reach) {
          for (const { entity: linker } of reach.linkers.filter((candidate) => !candidate.byCodeName.has(stat))) {
            miss(i18n.t(($) => $.editor.bench.rules.statLookup.linkerLacks, { ref, stat, linker: labelOf(linker?.name, world) }));
          }
        } else if (reach.stats.has(stat)) continue;
        else if (reach.blueprint) miss(i18n.t(($) => $.editor.bench.rules.statLookup.blueprintGroupLacks, { ref, stat }), true);
        else miss(i18n.t(($) => $.editor.bench.rules.statLookup.unknownOnOwner, { ref, stat }));
      } else if (owner.route === 'persona') {
        if (!owners.playable.some((o) => o.byCodeName.has(stat))) {
          miss(i18n.t(($) => $.editor.bench.rules.statLookup.noPlayableHas, { ref, stat }));
        }
      } else if (owner.route === 'entity') {
        const { entity } = owner;
        const target = owners.byName.get(entity);
        if (!target) miss(i18n.t(($) => $.editor.bench.rules.statLookup.unknownEntity, { ref, entity }));
        else if (!target.byCodeName.has(stat)) miss(i18n.t(($) => $.editor.bench.rules.statLookup.unknownOnEntity, { ref, stat, entity }));
      }
    }
    return [...misses].map(([text, blueprintOwner]) => ({ item, miss: text, blueprintOwner }));
  });
};

const scriptUnknownStat: Rule = {
  id: 'script-unknown-stat',
  severity: 'error',
  section: 'stats',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.scriptUnknownStat.summary, { count }),
  // Code reaches a stat by its code name, which is the same in every playthrough.
  check: (world) => unknownStatMisses(world)
    .filter(({ blueprintOwner }) => !blueprintOwner)
    .map(({ item, miss }) => finding(scriptUnknownStat, miss, [item])),
};

const scriptUnknownBlueprintOwnerStat: Rule = {
  id: 'script-unknown-blueprint-owner-stat',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.scriptUnknownBlueprintOwnerStat.summary, { count }),
  check: (world) => unknownStatMisses(world)
    .filter(({ blueprintOwner }) => blueprintOwner)
    .map(({ item, miss }) => finding(scriptUnknownBlueprintOwnerStat, miss, [item])),
};

/** One finding for each name that `pick` takes from a script and `known` lacks, each name once per script. */
const unknownTextFindings = (
  rule: RuleHead, world: RuleWorld, pick: (name: ScriptName) => boolean, known: ReadonlySet<string>,
  message: (values: { label: string; name: string }) => string,
): Finding[] => readScriptsOf(world).flatMap(({ names, label, item }) => [...new Set(names.filter(pick).map((name) => name.key))]
  .filter((name) => !!name && !known.has(name))
  .map((name) => scriptFinding(rule, message({ label, name }), item)));

const scriptUnknownBody: Rule = {
  id: 'script-unknown-body',
  severity: 'error',
  section: 'stats',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.scriptUnknownBody.summary, { count }),
  // A compared Body name is the warning rule's (Q10).
  check: (world) => unknownTextFindings(
    scriptUnknownBody, world, (name) => isTextOf(name, 'body') && name.form === 'assign',
    new Set((world.bodies ?? []).map((body) => body.name)),
    (values) => i18n.t(($) => $.editor.bench.rules.scriptUnknownBody.message, values),
  ),
};

const scriptUnknownMedia: Rule = {
  id: 'script-unknown-media',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.scriptUnknownMedia.summary, { count }),
  // Judged on the literals, so a branch no run reaches is read too.
  check: (world) => unknownTextFindings(
    scriptUnknownMedia, world, (name) => isTextOf(name, 'mediaEntry'),
    new Set(Object.values(world.worldOverview?.mediaList ?? {}).map((entry) => entry.name)),
    (values) => i18n.t(($) => $.editor.bench.rules.scriptUnknownMedia.message, values),
  ),
};

type NameProblem = CodeDiagnostic & { unknown: UnknownName };

/** Whether the unknown-stat rule names this entity itself, from a stat lookup under it. */
const statRuleNamesEntity = ({ names }: ReadScript, { kind, name }: UnknownName, owners: CodeOwners) =>
  kind === 'entity' && !owners.byName.has(name)
  && names.some((each) => isStatKey(each) && each.owner.route === 'entity' && each.owner.entity === name);

/** Every name the editor's reader marks as unknown that the stat and Body rules don't report under their own ids. */
const nameProblemsOf = oncePerWorld((world) => {
  const owners = codeOwnersOf(world);
  const problems = readScriptsOf(world).flatMap((script) => codeDiagnostics(script.code, script.options)
    .filter((found): found is NameProblem => {
      const { unknown } = found;
      return !!unknown && (unknown.form === 'compare' || !!found.anyOwner || (unknown.kind !== 'stat' && unknown.kind !== 'body'));
    })
    .filter(({ unknown }) => !statRuleNamesEntity(script, unknown, owners))
    .map((problem) => ({ script, problem })));
  return problems;
});

/** The findings of `rule`'s severity, each kind and name once per script. */
const wrongNameFindings = (rule: RuleHead, world: RuleWorld): Finding[] => {
  const found = new Map<string, Finding>();
  for (const { script: { ref, item }, problem } of nameProblemsOf(world)) {
    if (problem.severity !== rule.severity) continue;
    const key = `${problem.unknown.kind}:${problem.unknown.name}`;
    const message = i18n.t(($) => $.editor.bench.rules.scriptWrongName.message, { ref, problem: problem.message });
    found.set(`${item.id}|${ref}|${key}`, { ...scriptFinding(rule, message, item), key });
  }
  return [...found.values()];
};

const scriptWrongName: Rule = {
  id: 'script-wrong-name',
  severity: 'error',
  section: 'scripts',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.scriptWrongName.summary, { count }),
  check: (world) => wrongNameFindings(scriptWrongName, world),
};

const scriptDoubtfulName: Rule = {
  id: 'script-doubtful-name',
  severity: 'warning',
  section: 'scripts',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.scriptDoubtfulName.summary, { count }),
  check: (world) => wrongNameFindings(scriptDoubtfulName, world),
};

// A read of a stat's `delta`, in either lookup form. A bare `delta` is nothing the sandbox injects, so only
// a member read counts — which also leaves an author's own variable of that name alone.
const DELTA_READ = /\??\.\s*delta\b|\[\s*(["'`])delta\1\s*\]/;

const scriptBeforeReadsDelta: Rule = {
  id: 'script-before-reads-delta',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.scriptBeforeReadsDelta.summary, { count, timing: TIMING_LABEL.before }),
  check: (world) => ruleScripts(world)
    .filter(({ listed: { box } }) => box.timing === 'before' && DELTA_READ.test(box.code))
    .map(({ ref, item }) => finding(
      scriptBeforeReadsDelta,
      i18n.t(($) => $.editor.bench.rules.scriptBeforeReadsDelta.message, { ref }),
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

/** The two-writers sentence: two scripts by word, more by number, with the entity that holds the field. */
function twoWritersText(count: number, values: { field: string; target: string; order: string }, entity?: string): string {
  if (count === 2) {
    return entity === undefined
      ? i18n.t(($) => $.editor.bench.rules.scriptTwoWriters.two, values)
      : i18n.t(($) => $.editor.bench.rules.scriptTwoWriters.twoOn, { ...values, entity });
  }
  return entity === undefined
    ? i18n.t(($) => $.editor.bench.rules.scriptTwoWriters.many, { ...values, count })
    : i18n.t(($) => $.editor.bench.rules.scriptTwoWriters.manyOn, { ...values, count, entity });
}

const scriptTwoWriters: Rule = {
  id: 'script-two-writers',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.scriptTwoWriters.summary, { count }),
  // Judged per timing, owner and field across every world, stat and trait script. A Blueprint stat or trait runs
  // once per owner, so each owner's script is its own writer and each owner's copy its own target.
  check: (world) => {
    const owners = codeOwnersOf(world);
    const fields = new Map<string, WrittenField>();
    const authored = new Map((world.entities ?? []).map((entity) => [entity.id, entity]));
    const write = (writerKey: string, from: CodeOwner, label: string, rowKey: string | null, script: Script, run: TraitRun & { self?: Stat }) => {
      for (const route of scanStatWrites(script.code)) {
        for (const { owner: targetOwner, stat: target } of routeTargets(owners, run, route)) {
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
      for (const writer of owner.stats) {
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
      const { entity } = owner;
      // eslint-disable-next-line i18next/no-literal-string -- editor section id, not text
      const item = entity ? { ...asItem(entity, world), section: 'entities' as const } : namedItem(target.id, target.name, world);
      const placeOf = runRowPlace(treeWorld, timing);
      // A writer from another entity names it; a world script and a same-owner script need no owner.
      const labels = [...writers.values()].sort((a, b) => placeOf(a.rowKey) - placeOf(b.rowKey)).map(({ owner: from, label }) =>
        (from.entity && from !== owner
          ? i18n.t(($) => $.editor.bench.rules.scriptTwoWriters.writerOf, { label, owner: labelOf(from.entity.name, world) })
          : label));
      const values = {
        field, target: labelOf(target.name, world), order: labels.join(i18n.t(($) => $.editor.bench.rules.thenSeparator)),
      };
      return finding(scriptTwoWriters, twoWritersText(writers.size, values, entity ? labelOf(entity.name, world) : undefined), [item]);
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.entrySecondaryWithoutPrimary.summary, { count }),
  check: (world) => allEntries(world)
    // A constant entry fires regardless of keys, so "can never fire" would be false of it.
    .filter((entry) => !entry.constant && primaryKeys(entry).length === 0 && secondaryKeys(entry).length > 0)
    .map((entry) => {
      const item = entryItem(entry, world);
      return finding(
        entrySecondaryWithoutPrimary,
        i18n.t(($) => $.editor.bench.rules.entrySecondaryWithoutPrimary.message, { name: item.name }),
        [item],
      );
    }),
};

const entryInert: Rule = {
  id: 'dictionary-entry-inert',
  severity: 'error',
  section: 'dictionary',
  matching: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.entryInert.summary, { count }),
  check: (world) => allEntries(world)
    // Secondary-without-primary is the sharper diagnosis; this rule covers the entries with nothing at all.
    .filter((entry) => !entry.constant && primaryKeys(entry).length === 0 && secondaryKeys(entry).length === 0)
    .map((entry) => {
      const item = entryItem(entry, world);
      return finding(entryInert, i18n.t(($) => $.editor.bench.rules.entryInert.message, { name: item.name }), [item]);
    }),
};

const entryRegexInvalid: Rule = {
  id: 'dictionary-regex-invalid',
  severity: 'error',
  section: 'dictionary',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.entryRegexInvalid.summary, { count }),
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
      i18n.t(($) => $.editor.bench.rules.entryRegexInvalid.message, { name: item.name, pattern: broken[0] }),
      [item],
    )];
  }),
};

// ── Reachability: what can never happen ───────────────────────────────────────────────────────────────────

const noStartingLocation: Rule = {
  id: 'no-starting-location',
  severity: 'error',
  section: 'locations',
  summary: () => i18n.t(($) => $.editor.bench.rules.noStartingLocation.summary),
  check: (world) => (world.locations ?? []).some((l) => l.isStarting) ? [] : [finding(
    noStartingLocation,
    i18n.t(($) => $.editor.bench.rules.noStartingLocation.message),
    [{ id: 'locations', name: world.worldOverview?.name || thisWorld() }],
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.legacyStartLocation.summary, { count }),
  check: (world) => {
    // Mirrors the fix: only a truthy value signals start intent, and only while no live flag carries it —
    // once one does, the leftover has nothing left to say and just needs deleting.
    const hasLiveStart = (world.locations ?? []).some((l) => l.isStarting);
    return (world.locations ?? []).filter(hasLegacyStart).map((location) => {
      const item = namedItem(location.id, location.name, world);
      return finding(
        legacyStartLocation,
        legacyStartValue(location) && !hasLiveStart
          ? i18n.t(($) => $.editor.bench.rules.legacyStartLocation.markStarting, { name: item.name })
          : i18n.t(($) => $.editor.bench.rules.legacyStartLocation.deleteField, { name: item.name }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.entityNowhere.summary, { count }),
  // The Custom Persona entity is the player, never a scene's entity, so it stands nowhere.
  // A place the world lacks is the orphan rule's finding, so an entity that names one is not also "nowhere".
  check: (world) => {
    const places = presenceIn(placesWorld(world));
    return (world.entities ?? [])
      .filter((entity) => !entity.customPersona && places(entity).length === 0 && namedPlacesOf(entity).length === 0)
      .map((entity) => {
        const item = asItem(entity, world);
        return finding(entityNowhere, i18n.t(($) => $.editor.bench.rules.entityNowhere.message, { name: item.name }), [item]);
      });
  },
};

const entityRowUnreachable: Rule = {
  id: 'entity-row-unreachable',
  severity: 'warning',
  section: 'entities',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.entityRowUnreachable.summary, { count }),
  // Presence leaves such a place out (Q8), so this finding is the author's only sign of the broken row.
  check: (world) => {
    const graph = placesWorld(world);
    return (world.entities ?? []).flatMap((entity) => {
      const lost = unreachedRowPlaces(entity, graph);
      if (!lost.length) return [];
      const item = asItem(entity, world);
      const names = listNames(lost.map((id) => quote(locationLabel(id, world))));
      return [finding(entityRowUnreachable, i18n.t(($) => $.editor.bench.rules.entityRowUnreachable.message, { name: item.name, places: names }), [item])];
    });
  },
};

const entityNoCodeName: Rule = {
  id: 'entity-no-code-name',
  severity: 'warning',
  section: 'entities',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.entityNoCodeName.summary, { count }),
  check: (world) => {
    if (!(world.stats ?? []).some((stat) => filledCodeBoxes(stat).length)) return [];
    return (world.entities ?? [])
      .filter((entity) => !statCodeName(entity.name, allPlaceholders(world)))
      .map((entity) => {
        const item = asItem(entity, world);
        return finding(
          entityNoCodeName,
          (entity.name ?? '').trim()
            ? i18n.t(($) => $.editor.bench.rules.entityNoCodeName.message, { name: item.name })
            : i18n.t(($) => $.editor.bench.rules.entityNoCodeName.messageNoName),
          [item],
        );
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.statStartingOutOfRange.summary, { count }),
  check: (world) => (world.stats ?? []).filter((stat) => !startsInRange(stat)).map((stat) => {
    const item = namedItem(stat.id, stat.name, world);
    return finding(
      statStartingOutOfRange,
      i18n.t(($) => $.editor.bench.rules.statStartingOutOfRange.message, { name: item.name, start: statAuthoredStart(stat), min: stat.min, max: stat.max }),
      [item],
    );
  }),
};

const statStartNoDescriptor: Rule = {
  id: 'stat-start-no-descriptor',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.statStartNoDescriptor.summary, { count }),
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
        i18n.t(($) => $.editor.bench.rules.statStartNoDescriptor.message, {
          name: item.name, start: describeInThresholdUnits(stat, statAuthoredStart(stat)), top: describeInThresholdUnits(stat, top.to),
        }),
        [item],
      );
    }),
};

const statDescriptorOutOfRange: Rule = {
  id: 'stat-descriptor-out-of-range',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.statDescriptorOutOfRange.summary, { count }),
  check: (world) => (world.stats ?? []).flatMap((stat) => {
    const stray = (stat.descriptors ?? []).find((d) => isThresholdOutOfRange(stat, d.threshold));
    if (!stray) return [];
    const item = namedItem(stat.id, stat.name, world);
    const values = {
      name: item.name, band: stray.description, threshold: describeThreshold(stat, stray.threshold), min: stat.min, max: stat.max,
    };
    return [finding(
      statDescriptorOutOfRange,
      thresholdValue(stat, stray.threshold) > stat.max
        ? i18n.t(($) => $.editor.bench.rules.statDescriptorOutOfRange.above, values)
        : i18n.t(($) => $.editor.bench.rules.statDescriptorOutOfRange.below, values),
      [item],
    )];
  }),
};

const statDescriptorCoverageGap: Rule = {
  id: 'stat-descriptor-coverage-gap',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.statDescriptorCoverageGap.summary, { count }),
  // Every gap found in real worlds was the same misreading — thresholds taken as a band's floor, so the
  // top band silently covers nothing above it. Deliberate silence at the full end is legitimate but rare;
  // that author dismisses the row once.
  check: (world) => (world.stats ?? []).flatMap((stat) => {
    const gap = uncoveredSpan(stat);
    if (!gap) return [];
    const item = namedItem(stat.id, stat.name, world);
    return [finding(
      statDescriptorCoverageGap,
      i18n.t(($) => $.editor.bench.rules.statDescriptorCoverageGap.message, { name: item.name, from: describeInThresholdUnits(stat, gap.from) }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.statDescriptorDuplicateThreshold.summary, { count }),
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
      i18n.t(($) => $.editor.bench.rules.statDescriptorDuplicateThreshold.message, {
        name: item.name, threshold: describeThreshold(stat, dead[0].threshold), band: dead[0].description,
      }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.statPercentageBounds.summary, { count }),
  check: (world) => (world.stats ?? []).filter(isOffRangePercentage).map((stat) => {
    const item = namedItem(stat.id, stat.name, world);
    return finding(
      statPercentageBounds,
      i18n.t(($) => $.editor.bench.rules.statPercentageBounds.message, { name: item.name, min: stat.min, max: stat.max }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.statTraitDeltaClamped.summary, { count }),
  check: (world) => traitValueChanges(world)
    .filter(({ stat, trait, delta }) => delta < 0 && statStartValue(stat) <= traitFloor(stat, trait))
    .map(({ stat, trait, delta }) => {
      const items = statAndTrait(stat, trait, world);
      return finding(
        statTraitDeltaClamped,
        i18n.t(($) => $.editor.bench.rules.statTraitDeltaClamped.message, {
          trait: items[1].name, stat: items[0].name, amount: Math.abs(delta), floor: traitFloor(stat, trait),
        }),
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
  return codeNames(code, { surface: STAT_CODE_SURFACE })
    .some((name) => name.key === own && ((name.kind === 'stat' && name.owner.route === 'world') || isTextOf(name, 'stat')));
};

const scriptOverridesTrait: Rule = {
  id: 'script-overrides-trait',
  severity: 'warning',
  section: 'stats',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.scriptOverridesTrait.summary, { count }),
  // Judged per box, because a stat can read itself in one box and recompute from scratch in the other, and
  // only a box that recomputes erases the change. Reported per trait change, so the count stays a count of
  // changes: the message names every box at fault rather than raising the same change twice.
  check: (world) => traitValueChanges(world).flatMap(({ stat, trait, delta }) => {
    const guilty = filledCodeBoxes(stat).filter((box) => !codeReadsSelf(box.code, stat, world));
    if (!guilty.length) return [];
    const items = statAndTrait(stat, trait, world);
    const boxes = listNames(guilty.map((box) => TIMING_LABEL[box.timing]));
    const values = { trait: items[1].name, stat: items[0].name, amount: Math.abs(delta), boxes };
    const many = guilty.length > 1;
    const message = delta < 0
      ? (many
        ? i18n.t(($) => $.editor.bench.rules.scriptOverridesTrait.lowersMany, values)
        : i18n.t(($) => $.editor.bench.rules.scriptOverridesTrait.lowersOne, values))
      : (many
        ? i18n.t(($) => $.editor.bench.rules.scriptOverridesTrait.raisesMany, values)
        : i18n.t(($) => $.editor.bench.rules.scriptOverridesTrait.raisesOne, values));
    return [finding(scriptOverridesTrait, message, items)];
  }),
};

const statAiLockFrozen: Rule = {
  id: 'stat-ai-lock-frozen',
  severity: 'info',
  section: 'stats',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.statAiLockFrozen.summary, { count }),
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
          i18n.t(($) => $.editor.bench.rules.statAiLockFrozen.message, { name: item.name }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.locationParentOrphan.summary, { count }),
  check: (world) => {
    const known = new Set((world.locations ?? []).map((l) => l.id));
    return (world.locations ?? [])
      .filter((location) => location.parentId != null && !known.has(location.parentId))
      .map((location) => {
        const item = namedItem(location.id, location.name, world);
        return finding(
          locationParentOrphan,
          i18n.t(($) => $.editor.bench.rules.locationParentOrphan.message, { name: item.name }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.connectionEndpointOrphan.summary, { count }),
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
      const message = !survivor
        ? i18n.t(($) => $.editor.bench.rules.connectionEndpointOrphan.bothGone)
        : from
          ? i18n.t(($) => $.editor.bench.rules.connectionEndpointOrphan.from, { name: item.name })
          : i18n.t(($) => $.editor.bench.rules.connectionEndpointOrphan.to, { name: item.name });
      return [finding(connectionEndpointOrphan, message, [item])];
    });
  },
};

const statUpdateUnknownStat: Rule = {
  id: 'stat-update-unknown-stat',
  severity: 'warning',
  section: 'stats',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.statUpdateUnknownStat.summary, { count }),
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
          i18n.t(($) => $.editor.bench.rules.statUpdateUnknownStat.message, { name: item.name, stat: name }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.aliasLowercaseNoTwin.summary, { count }),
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
        i18n.t(($) => $.editor.bench.rules.aliasLowercaseNoTwin.message, { alias, capitalized: alias.charAt(0).toUpperCase() + alias.slice(1) }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.entityNameInWildcardPool.summary, { count }),
  check: (world) => (world.entities ?? []).flatMap((entity) => {
    const nameKey = matchKey(describePlaceholders(entity.name ?? '', allPlaceholders(world)));
    if (!nameKey) return [];
    return allPlaceholders(world)
      .filter((ph) => (ph.values ?? []).length >= 2 && (ph.values ?? []).some((v) => matchKey(v.text) === nameKey))
      .map((ph) => {
        const item = asItem(entity, world);
        return finding(
          entityNameInWildcardPool,
          i18n.t(($) => $.editor.bench.rules.entityNameInWildcardPool.message, { name: item.name, wildcard: ph.name }),
          [item, placeholderItem(ph.id, world, 'placeholders')],
        );
      });
  }),
};

// An authored summary is served wherever a prompt prefers one, so only the narrator's roster of who is
// here is left with a bare name. Saying "only its name" for that entity would simply be untrue.
const hasAiSummary = (entity: Entity): boolean => !!entity.aiSummary?.trim();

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
      return [finding(rule, message(entity, item.name), [item])];
    }),
  };
  return rule;
};

const entityMissingPlayerDescription = descriptionRule(
  'entity-missing-player-description',
  (count) => i18n.t(($) => $.editor.bench.rules.entityMissingPlayerDescription.summary, { count }),
  (noPlayer, noAi) => noPlayer && !noAi,
  (_entity, name) => i18n.t(($) => $.editor.bench.rules.entityMissingPlayerDescription.message, { name }),
);

const entityMissingAiDescription = descriptionRule(
  'entity-missing-ai-description',
  (count) => i18n.t(($) => $.editor.bench.rules.entityMissingAiDescription.summary, { count }),
  (noPlayer, noAi) => noAi && !noPlayer,
  (entity, name) => (hasAiSummary(entity)
    ? i18n.t(($) => $.editor.bench.rules.entityMissingAiDescription.withSummary, { name })
    : i18n.t(($) => $.editor.bench.rules.entityMissingAiDescription.nameOnly, { name })),
);

const entityMissingBothDescriptions = descriptionRule(
  'entity-missing-both-descriptions',
  (count) => i18n.t(($) => $.editor.bench.rules.entityMissingBothDescriptions.summary, { count }),
  (noPlayer, noAi) => noPlayer && noAi,
  (entity, name) => (hasAiSummary(entity)
    ? i18n.t(($) => $.editor.bench.rules.entityMissingBothDescriptions.withSummary, { name })
    : i18n.t(($) => $.editor.bench.rules.entityMissingBothDescriptions.nameOnly, { name })),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.entityLongDescriptionNoSummary.summary, { count }),
  check: (world) => summaryOwners(world).flatMap((owner) => {
    const tokens = resolvedTokens(owner.text.aiDescription, world);
    if (owner.text.aiSummary?.trim() || tokens <= LONG_AI_DESCRIPTION_TOKENS) return [];
    return [finding(
      entityLongDescriptionNoSummary,
      i18n.t(($) => $.editor.bench.rules.entityLongDescriptionNoSummary.message, { name: owner.item.name, tokens }),
      [owner.item],
    )];
  }),
};

const aiSummaryHidesDescription: Rule = {
  id: 'ai-summary-hides-description',
  severity: 'info',
  section: 'entities',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.aiSummaryHidesDescription.summary, { count }),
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
    const values = { name: owner.item.name, description, summary };
    return [finding(
      aiSummaryHidesDescription,
      savings > 0
        ? i18n.t(($) => $.editor.bench.rules.aiSummaryHidesDescription.savesLittle, { ...values, savings })
        : savings === 0
          ? i18n.t(($) => $.editor.bench.rules.aiSummaryHidesDescription.savesNothing, values)
          : i18n.t(($) => $.editor.bench.rules.aiSummaryHidesDescription.costsMore, { ...values, extra: -savings }),
      [owner.item],
    )];
  }),
};

const locationNoEntities: Rule = {
  id: 'location-no-entities',
  severity: 'info',
  section: 'locations',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.locationNoEntities.summary, { count }),
  check: (world) => {
    // The Custom Persona entity is the player, so it occupies nothing.
    const places = presenceIn(placesWorld(world));
    const occupied = new Set((world.entities ?? []).filter((e) => !e.customPersona).flatMap(places));
    return (world.locations ?? [])
      .filter((location) => !occupied.has(location.id))
      .map((location) => {
        const item = namedItem(location.id, location.name, world);
        return finding(locationNoEntities, i18n.t(($) => $.editor.bench.rules.locationNoEntities.message, { name: item.name }), [item]);
      });
  },
};

// ── Trait groups ──────────────────────────────────────────────────────────────────────────────────────────

/** A group as a pick-count finding names it: the group, then "on" its owner when an entity holds it. */
const groupSubject = (group: TraitGroup, owner: Owner | undefined, world: RuleWorld): string => {
  const on = entityNameOf(owner);
  return on === null
    ? quote(labelOf(group.name, world))
    : i18n.t(($) => $.editor.bench.rules.traitGroup.groupOn, { group: labelOf(group.name, world), owner: labelOf(on, world) });
};

const picksOf = (count: number) => i18n.t(($) => $.editor.bench.rules.traitGroup.picks, { count });

const traitGroupDefaultsOverMax: Rule = {
  id: 'trait-group-defaults-over-max',
  severity: 'warning',
  section: 'traits',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitGroupDefaultsOverMax.summary, { count }),
  check: (world) => treesOf(world).flatMap(({ owner, tree }) => tree.groups.flatMap((group) => {
    const max = group.maxPicks;
    if (max === undefined) return [];
    const defaults = tree.traits.filter((t) => (t.groupId ?? null) === group.id && t.isDefault && !isAlwaysOn(t));
    if (defaults.length <= max) return [];
    const groupItem = ownerTraitItem(group, owner, world);
    const defaultItems = defaults.map((t) => ownerTraitItem(t, owner, world));
    const values = { group: groupSubject(group, owner, world), defaults: listNames(defaultItems.map((i) => i.name)) };
    return [finding(
      traitGroupDefaultsOverMax,
      max === 1
        ? i18n.t(($) => $.editor.bench.rules.traitGroupDefaultsOverMax.messageOne, values)
        : i18n.t(($) => $.editor.bench.rules.traitGroupDefaultsOverMax.message, { ...values, max }),
      [groupItem, ...defaultItems],
    )];
  })),
};

const traitGroupAlwaysOnOverMax: Rule = {
  id: 'trait-group-always-on-over-max',
  severity: 'warning',
  section: 'traits',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitGroupAlwaysOnOverMax.summary, { count }),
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
        i18n.t(($) => $.editor.bench.rules.traitGroupAlwaysOnOverMax.message, {
          group: groupSubject(group, owner, world), picks: picksOf(group.maxPicks ?? 0), traits: listNames(items.map((i) => i.name)),
        }),
        [ownerTraitItem(group, owner, world), ...items],
      );
    });
  },
};

const traitGroupMinAboveMax: Rule = {
  id: 'trait-group-min-above-max',
  severity: 'error',
  section: 'traits',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitGroupMinAboveMax.summary, { count }),
  check: (world) => treesOf(world).flatMap(({ owner, tree }) => tree.groups.flatMap((group) => {
    const min = group.minPicks ?? 0;
    if (group.maxPicks === undefined || min <= group.maxPicks) return [];
    return [finding(
      traitGroupMinAboveMax,
      i18n.t(($) => $.editor.bench.rules.traitGroupMinAboveMax.message, { group: groupSubject(group, owner, world), picks: picksOf(min), max: group.maxPicks }),
      [ownerTraitItem(group, owner, world)],
    )];
  })),
};

/** A shortfall's rows: the group, then its traits. */
const shortfallItems = (p: PickShortfall, world: RuleWorld): FindingItem[] =>
  [ownerTraitItem(p.group, p.owner, world), ...p.traits.map((t) => ownerTraitItem(t, p.owner, world))];

/** The gate report the trait gate rules read: one check, so a slow or broken report gives one row. */
export const TRAIT_GATE_REPORT: RuleReport = {
  id: 'trait-gate-report',
  // eslint-disable-next-line no-restricted-syntax -- severity id, not text
  severity: 'error',
  // eslint-disable-next-line no-restricted-syntax -- editor section id, not text
  section: 'traits',
  summary: () => i18n.t(($) => $.editor.bench.rules.traitGateReport.summary),
  build: (world) => { gateReportOf(world); },
};

const traitGroupMinUnreachable: Rule = {
  id: 'trait-group-min-unreachable',
  severity: 'error',
  section: 'traits',
  reads: TRAIT_GATE_REPORT,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitGroupMinUnreachable.summary, { count }),
  check: (world) => gateReportOf(world).picks.filter((p) => p.kind === 'unreachable').map((p) => finding(
    traitGroupMinUnreachable,
    p.count === 0
      ? i18n.t(($) => $.editor.bench.rules.traitGroupMinUnreachable.none, { group: groupSubject(p.group, p.owner, world), picks: picksOf(p.min) })
      : i18n.t(($) => $.editor.bench.rules.traitGroupMinUnreachable.some, {
        group: groupSubject(p.group, p.owner, world), picks: picksOf(p.min), unlockable: p.count,
      }),
    shortfallItems(p, world),
  )),
};

const traitGroupDefaultsBelowMin: Rule = {
  id: 'trait-group-defaults-below-min',
  severity: 'error',
  section: 'traits',
  reads: TRAIT_GATE_REPORT,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitGroupDefaultsBelowMin.summary, { count }),
  check: (world) => gateReportOf(world).picks.filter((p) => p.kind === 'defaults').map((p) => finding(
    traitGroupDefaultsBelowMin,
    i18n.t(($) => $.editor.bench.rules.traitGroupDefaultsBelowMin.message, {
      group: groupSubject(p.group, p.owner, world), picks: picksOf(p.min), starting: p.count,
    }),
    shortfallItems(p, world),
  )),
};

const traitGroupTooSmall: Rule = {
  id: 'trait-group-too-small',
  severity: 'info',
  section: 'traits',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitGroupTooSmall.summary, { count }),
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
          size === 0
            ? i18n.t(($) => $.editor.bench.rules.traitGroupTooSmall.noTraits, { name: item.name })
            : i18n.t(($) => $.editor.bench.rules.traitGroupTooSmall.oneTrait, { name: item.name }),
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

// eslint-disable-next-line i18next/no-literal-string -- dedupe key, not text
export const pairKey = (a: OwnerId, b: string) => `${scopeKey(a)}\u0000${b}`;

/** The gates a report opens: world and owned traits by id, and link `requires` overrides by
 *  `pairKey(link id, trait id)`. */
export interface OpenGates {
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
const statReadOwners = (world: RuleWorld, stats: GateStats, ownerId: OwnerId, condition: StatCondition): OwnerId[] => {
  const named: OwnerId[] = condition.owner?.kind === 'entity' ? [condition.owner.id]
    : condition.owner?.kind === 'you' ? (world.entities ?? []).filter(canBePlayer).map((e) => e.id) : [ownerId];
  return named.some((id) => statSetOf(stats, id)?.[condition.id]) || !stats.global[condition.id] ? named : [null];
};

/** The stats `ownerId` holds; none for an owner the set lacks. */
const statSetOf = (stats: GateStats, ownerId: OwnerId): GateStatSet | undefined => partOf(stats, ownerId);

/** The stats a stat Condition on `ownerId` reads, one per owner that holds it. */
const statsReadBy = (world: RuleWorld, stats: GateStats, ownerId: OwnerId, condition: StatCondition): GateStat[] =>
  statReadOwners(world, stats, ownerId, condition).flatMap((id) => statSetOf(stats, id)?.[condition.id] ?? []);

const openingsByWorld = new WeakMap<RuleWorld, OpeningPickGroup[]>();
/** Every Opening the world holds, so a gate input knows a deleted one from one it can name. */
const openingsOf = (world: RuleWorld): OpeningPickGroup[] => {
  const held = openingsByWorld.get(world) ?? openingPickGroups(world);
  openingsByWorld.set(world, held);
  return held;
};

/** What a broken Condition lacks: a stat its owner should hold, a target the world should, or a pick. `part` is a
 *  target that leaves the Condition able to hold, `notGone` the target of a Not Condition, which never holds without it.
 *  `unheld` is a trait or group the world has and no reader does; with Not, it always holds. */
type Lost = 'stat' | 'part' | 'gone' | 'notGone' | 'unpicked' | 'unheld' | 'unheldNot' | 'unheldGroup' | 'unheldGroupNot';

const unheldAs = (condition: ReadableCondition): Lost => {
  if (condition.kind === 'group') return condition.not ? 'unheldGroupNot' : 'unheldGroup';
  return condition.not ? 'unheldNot' : 'unheld';
};

const reaches = new WeakMap<RuleWorld, Reach>();
const reachOf = (world: RuleWorld): Reach => {
  let reach = reaches.get(world);
  if (!reach) reaches.set(world, (reach = worldReach(world)));
  return reach;
};

const UNHELD: Partial<Record<Lost, true>> = { unheld: true, unheldNot: true, unheldGroup: true, unheldGroupNot: true };
/** The losses that leave the Requirement able to hold. */
const STILL_HOLDS: Partial<Record<Lost, true>> = { part: true, unpicked: true, unheldNot: true, unheldGroupNot: true };

/** The owner a Condition names; undefined for one that names none. */
const namedOwner = (condition: Condition) => ('owner' in condition ? condition.owner : undefined);

/** A trait or group Condition whose target exists and none of `host`'s readers can read. */
const unheld = (reach: Reach, condition: Condition, host: ReadHost): condition is ReadableCondition =>
  isReadable(condition) && condition.kind !== 'stat' && reach.outOfReach(condition, host);

function lostOf(condition: Condition, world: RuleWorld): Lost {
  switch (condition.kind) {
    case 'stat': return 'stat';
    case 'time': return 'unpicked';
    case 'weather': return 'unpicked';
    case 'opening': {
      if (!condition.openings.length) return 'unpicked';
      // The Openings it has left still count, and under Not it holds without the lost one.
      const held = openingLabelMap(openingsOf(world));
      return condition.not || condition.openings.some((key) => held.has(openingKeyId(key))) ? 'part' : 'gone';
    }
    default: return condition.not ? 'notGone' : 'gone';
  }
}

/** The quoted Requirement a broken Condition stops from ever holding; null when it stands alone or the Requirement can still hold. */
const lostRequirement = (lost: Lost, texts: string[]): string | null =>
  (texts.length > 1 && !STILL_HOLDS[lost] ? quote(requirementText(texts)) : null);

/** An owner as a finding names it: the entity, or null for global scope. */
const entityNameOf = (owner: Owner | undefined): string | null => (owner?.entity ? owner.name : null);

/** "“Smite”", or "“Smite” on “Albus”" for a trait an entity owns. Both names arrive quoted. */
const onOwner = (trait: string, owner: string | null): string =>
  (owner === null ? trait : i18n.t(($) => $.editor.bench.rules.gates.onOwner, { trait, owner }));

/** A trait on one owner, as a gate finding names it and opens it. */
interface GateTrait {
  ownerId: OwnerId;
  traitId: string;
  traitName: string;
  /** See {@link entityNameOf}. */
  ownerName: string | null;
  link?: TraitLink;
  /** The gate as its Requirements read, each Condition quoted: "“A” and “B”, or “C”". */
  requirements: string;
}

/** One trait's gate as one owner holds it in the editor. */
interface HeldGate {
  owner: GateScopeTree;
  trait: Trait;
  /** The link that brought the trait; absent for a world or owned trait. */
  link?: TraitLink;
  /** Each Requirement's Conditions as their editor chips read, unquoted. */
  requirements: string[][];
}

/** A Condition whose target this world no longer has. */
interface DeadCondition {
  gate: HeldGate;
  /** Quoted. */
  condition: string;
  /** The Requirement it sits in, quoted, when the Requirement holds other Conditions too. */
  requirement: string | null;
  lost: Lost;
}

/** A trait whose gate reads a stat whose regen the trait changes. */
interface OwnStatRead {
  gate: HeldGate;
  /** The stat's name, unquoted. */
  stat: string;
}

/** A default that starts unselected on every owner that holds its gate. */
interface OffDefault {
  traitId: string;
  /** A link override's gate with its owner; absent for the original's gate. */
  gate?: HeldGate;
  /** The gate as its Requirements read, each Condition quoted. */
  requirements: string;
}

interface GateReport {
  /** Every Condition whose target this world no longer has, one per Condition. */
  unresolved: DeadCondition[];
  /** Rows that can never hold, with the row quoted. */
  deadRequirements: Array<{ gate: HeldGate; requirement: string }>;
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
  const requirementTextsOf = (gate: GateState | undefined): string[][] =>
    (gate?.requirements ?? []).map((requirement) => requirement.conditions.map((c) => labelOf(c.clause, world)));
  const quotedRules = (requirements: string[][]) => ruleText(requirements.map((requirement) => requirement.map(quote)));

  // Stat Conditions read each stat's authored start, as the editor's authoring readers do (Q31).
  const stats = startingGateStats({ stats: world.stats, statGroups: world.statGroups, entities: world.entities ?? [] });
  const readOwners = (gate: HeldGate, condition: StatCondition): OwnerId[] => statReadOwners(world, stats, gate.owner.id, condition);
  const statsRead = (gate: HeldGate, condition: StatCondition): GateStat[] => statsReadBy(world, stats, gate.owner.id, condition);

  const plain = ownerWorldOf(world);
  const openings = openingsOf(world);
  const editor = { ...editorGateInput(plain), stats, openings };
  // One gate index per distinct input, reused across this report.
  const indexCache = gateIndexCache();
  const editorStates = gateStates(editor, 'ui', indexCache);
  const linksOf = new Map<OwnerId, ReadonlyMap<string, TraitLink>>(resolveOwners(plain, undefined).owners.map((b) => [b.id, b.linkOf]));
  const held: HeldGate[] = gateTrees(editor).flatMap((owner) => owner.traits.map((trait) => {
    const link = linksOf.get(owner.id)?.get(trait.id);
    return { owner, trait, ...(link ? { link } : {}), requirements: requirementTextsOf(gateOf(editorStates, owner.id, trait.id)) };
  }));
  // A linked copy reports only what its original does not: a Condition or a Requirement its link override adds.
  const originals = new Map(editor.global.traits.map((t) => [t.id, t]));
  const inOriginal = (gate: HeldGate, condition: Condition) =>
    conditionsOf(originals.get(gate.trait.id)?.requires).some((o) => sameCondition(o, condition));
  // A Blueprint original is never in play, so its same-owner stat Conditions are judged on each linked copy.
  const blueprinted = blueprintItemIds({ traits: world.traits ?? [], traitGroups: world.traitGroups ?? [] });
  const linkedIds = new Set(held.flatMap((g) => (g.link ? [g.trait.id] : [])));
  const perLink = (traitId: string, condition: Condition) => condition.kind === 'stat' && !condition.owner && blueprinted.has(traitId);

  const requirementTexts = new Map<string, string>();
  const unresolved: DeadCondition[] = [];
  const openTraits = new Set<string>();
  const openLinks = new Set<string>();
  for (const gate of held) {
    if (gate.owner.id === null) requirementTexts.set(gate.trait.id, quotedRules(gate.requirements));
    const requirements = gate.trait.requires ?? [];
    gateOf(editorStates, gate.owner.id, gate.trait.id)?.requirements.forEach((requirement, i) => requirement.conditions.forEach((c, j) => {
      if (!c.unresolved) return;
      const condition = requirements[i].all[j];
      // A stat some owner holds is not missing: a switched-off one is the stats rules' to judge, and You names no
      // owner in the editor.
      if (condition.kind === 'stat' && statsRead(gate, condition).length) return;
      if (gate.link) {
        if (gate.link.overrides?.[gate.trait.id]?.requires) openLinks.add(pairKey(gate.link.id, gate.trait.id));
        if (perLink(gate.trait.id, condition)) openTraits.add(gate.trait.id);
        else if (inOriginal(gate, condition)) return;
      } else if (perLink(gate.trait.id, condition) && linkedIds.has(gate.trait.id)) {
        return;
      } else {
        openTraits.add(gate.trait.id);
      }
      const lost = lostOf(condition, world);
      unresolved.push({ gate, condition: quote(gate.requirements[i][j]), requirement: lostRequirement(lost, gate.requirements[i]), lost });
    }));
  }

  // A link reports only a Condition its own override adds; the original's gate reports the rest.
  const ownStatReads: OwnStatRead[] = [];
  for (const gate of held) {
    const overridden = !!gate.link?.overrides?.[gate.trait.id]?.requires;
    // A gate leaves its trait's own rows out (Q32), but regen keeps moving the value turn by turn (Q34).
    const effects = traitStatRows({ modifiers: gate.trait.modifiers ?? [] }).filter((row) => row.facet === 'regen');
    const reported = new Set<string>();
    (gate.trait.requires ?? []).forEach((requirement) => requirement.all.forEach((condition) => {
      if (condition.kind !== 'stat' || (gate.link && (!overridden || inOriginal(gate, condition)))) return;
      const read = statsRead(gate, condition);
      const stat = labelOf(read[0]?.name ?? condition.name ?? '', world);
      // An effect applies to the trait's owner, or to the global stat for a `target: 'global'` row.
      const readers = readOwners(gate, condition);
      const changes = effects.some((row) => row.statId === condition.id && readers.includes(row.target === 'global' ? null : gate.owner.id));
      if (changes && !reported.has(condition.id)) {
        reported.add(condition.id);
        ownStatReads.push({ gate, stat });
      }
    }));
  }
  const heldAt = new Map(held.map((g) => [pairKey(g.owner.id, g.trait.id), g]));
  const neverHolding = deadRequirements(editor, indexCache);
  const deadInWorld = new Set(neverHolding.filter((r) => r.ownerId === null).map((r) => pairKey(r.traitId, String(r.requirement))));
  const sameRequirement = (a: Requirement, b: Requirement) =>
    a.all.length === b.all.length && a.all.every((x) => b.all.some((y) => sameCondition(x, y)));
  const dead = neverHolding.flatMap((r) => {
    const gate = heldAt.get(pairKey(r.ownerId, r.traitId))!;
    const requirement = (gate.trait.requires ?? [])[r.requirement];
    const original = originals.get(r.traitId)?.requires ?? [];
    if (gate.link && original.some((o, i) => deadInWorld.has(pairKey(r.traitId, String(i))) && sameRequirement(o, requirement))) return [];
    return [{ gate, requirement: quote(requirementText(gate.requirements[r.requirement])) }];
  });

  // A pass over each persona choice: the owners it holds and how a gate finding names their traits.
  const passOver = (source: OwnerWorld, persona: PersonaRef) => {
    const resolved = resolveOwners(source, persona);
    const { owners } = resolved;
    const gate = { ...resolved.gate, stats, openings };
    const byId = new Map(owners.map((b) => [b.id, b]));
    let states: GateStates | undefined;
    const named = (r: GateTraitRef): GateTrait => {
      const owner = r.ownerId === null ? undefined : byId.get(r.ownerId);
      const link = owner?.linkOf.get(r.traitId);
      states ??= gateStates({ ...gate, active: NO_ACTIVE }, 'ui', indexCache);
      return {
        ownerId: r.ownerId,
        traitId: r.traitId,
        traitName: gateTreeOf(gate, r.ownerId)?.traits.find((t) => t.id === r.traitId)?.name ?? '',
        ownerName: entityNameOf(owner),
        ...(link ? { link } : {}),
        requirements: quotedRules(requirementTextsOf(gateOf(states, r.ownerId, r.traitId))),
      };
    };
    return { owners: byId, gate, named, persona };
  };

  const openable = ownerWorldOf(world, { traits: openTraits, links: openLinks });
  const passes = personaChoices(world).map((persona) => {
    const pass = passOver(openable, persona);
    const holds = new Map(gateTrees(pass.gate).map((o) => [o.id, new Set(o.traits.map((t) => t.id))]));
    const sets = neverUnlockable(pass.gate, indexCache);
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
    return unstableCycles(pass.gate, indexCache).map((set) => ({ keys: set.map((r) => pairKey(r.ownerId, r.traitId)), traits: set.map(pass.named) }));
  });
  const unstable = loops.filter((loop, i) => !loops.some((other, j) => j !== i
    && (other.keys.length > loop.keys.length || (other.keys.length === loop.keys.length && j < i))
    && loop.keys.every((k) => other.keys.includes(k)))).map((loop) => loop.traits);

  const input = { ...editorGateInput(openable), stats, openings };
  // A link that overrides a trait's Requirements holds a gate of its own, judged apart from the original's.
  const overrideKey = (link: TraitLink | undefined, traitId: string): string | null =>
    (link?.overrides?.[traitId]?.requires ? pairKey(link.id, traitId) : null);
  const stuckIds = new Set([
    ...neverUnlockable(input, indexCache).flat().filter((r) => r.ownerId === null).map((r) => r.traitId),
    ...stuck.flat().filter((t) => t.ownerId === null && !t.link).map((t) => t.traitId),
    ...stuck.flat().flatMap((t) => overrideKey(t.link, t.traitId) ?? []),
  ]);
  // Each owner settles its own defaults, so a default is off only when no owner keeps it under any persona.
  const everOff = new Set<string>();
  const everOn = new Set<string>();
  const overridden = new Map<string, GateTraitRef>();
  // Defaults settle as a new game settles them: Setup Gates, each Option at its default, no Drawn Opening.
  const setupGate = (gate: Omit<GateInput, 'active'>, persona: PersonaRef) =>
    setupGates(setupWorldOf(world), { persona, optionValues: undefined, library: [], opening: null }).over(gate);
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
  for (const persona of personaChoices(world)) settleInto(setupGate(input, persona), (ownerId, traitId) => linksOf.get(ownerId)?.get(traitId));
  const isOff = (key: string) => !stuckIds.has(key) && everOff.has(key) && !everOn.has(key);
  const offDefaults: OffDefault[] = [
    ...traits.filter((t) => isOff(t.id)).map((t) => ({ traitId: t.id, requirements: requirementTexts.get(t.id) ?? '' })),
    ...[...overridden].filter(([key]) => isOff(key)).flatMap(([, r]) => {
      const gate = heldAt.get(pairKey(r.ownerId, r.traitId));
      return gate ? [{ traitId: r.traitId, gate, requirements: quotedRules(gate.requirements) }] : [];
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
  const entityHolds = (condition: Condition): boolean => (condition.kind === 'stat'
    ? Object.values(stats.owners).some((set) => !!set[condition.id])
    : condition.kind !== 'playingAs' && condition.kind !== 'item' && editor.owners.some((o) => (condition.kind === 'trait' ? o.traits : o.groups).some((x) => x.id === condition.id)));
  const crossings = held.filter((gate) => gate.owner.id === null && global.traits.some((t) => t.id === gate.trait.id))
    .flatMap((gate) => (gate.trait.requires ?? []).flatMap((requirement, i) => requirement.all.flatMap((condition, j) => {
      if (condition.kind === 'playingAs' || condition.kind === 'time' || condition.kind === 'weather' || condition.kind === 'opening' || condition.kind === 'item' || condition.kind === 'option' || condition.owner) return [];
      const isGlobal = condition.kind === 'stat' ? !!stats.global[condition.id] : globalIds.has(condition.id);
      return !isGlobal && entityHolds(condition) ? [{ gate, condition: quote(gate.requirements[i][j]) }] : [];
    })));

  // A trait or group no reader holds, unless another rule reports the Condition or says its trait never unlocks (D10).
  const reach = reachOf(world);
  const stuckKeys = new Set(stuck.flat().map((t) => pairKey(t.ownerId, t.traitId)));
  const deadAt = new Set(neverHolding.map((r) => `${pairKey(r.ownerId, r.traitId)} ${r.requirement}`));
  for (const gate of held) {
    const { owner, trait, link } = gate;
    const isBlueprint = owner.id === null && blueprinted.has(trait.id);
    // A Blueprint is judged on each entity that links it. A Condition that names its owner reads the same on all of
    // them, so the Blueprint reports it once, while one of them still carries it.
    const linkers = isBlueprint ? held.filter((g) => g.link && g.trait.id === trait.id) : [];
    if (isBlueprint && linkers.every((g) => stuckKeys.has(pairKey(g.owner.id, trait.id)))) continue;
    if (stuckKeys.has(pairKey(owner.id, trait.id))) continue;
    const carried = (condition: Condition) => linkers.some((g) => conditionsOf(g.trait.requires).some((c) => sameCondition(c, condition)));
    const host: ReadHost = owner.id === null ? { kind: 'world' } : { kind: 'entity', id: owner.id };
    const states = gateOf(editorStates, owner.id, trait.id)?.requirements;
    (trait.requires ?? []).forEach((requirement, i) => {
      if (deadAt.has(`${pairKey(owner.id, trait.id)} ${i}`)) return;
      requirement.all.forEach((condition, j) => {
        if (states?.[i]?.conditions[j]?.unresolved) return;
        if (isBlueprint && !(namedOwner(condition) && carried(condition))) return;
        if (link && namedOwner(condition) && inOriginal(gate, condition)) return;
        if (!unheld(reach, condition, host)) return;
        const quoted = quote(gate.requirements[i][j]);
        if (crossings.some((c) => c.gate === gate && c.condition === quoted)) return;
        const lost = unheldAs(condition);
        unresolved.push({ gate, condition: quoted, requirement: lostRequirement(lost, gate.requirements[i]), lost });
      });
    });
  }

  report = { unresolved, deadRequirements: dead, stuck, unstable, offDefaults, picks, ownStatReads, crossings };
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
    return set.length === 1
      ? i18n.t(($) => $.editor.bench.rules.gates.neverUnlockOne, { traits: onOwners(set, world) })
      : i18n.t(($) => $.editor.bench.rules.gates.neverUnlockMany, { traits: onOwners(set, world) });
  }
  const owner = labelOf(ownerLabel, world);
  const links = set.every((t) => t.link);
  if (set.length === 1) {
    const values = { owner, traits, requirements: set[0].requirements };
    return links
      ? i18n.t(($) => $.editor.bench.rules.gates.ownerLinksOne, values)
      : i18n.t(($) => $.editor.bench.rules.gates.ownerHasOne, values);
  }
  return links
    ? i18n.t(($) => $.editor.bench.rules.gates.ownerLinksMany, { owner, traits })
    : i18n.t(($) => $.editor.bench.rules.gates.ownerHasMany, { owner, traits });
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
  reads: TRAIT_GATE_REPORT,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitRequirementNeverUnlockable.summary, { count }),
  check: (world) => gateReportOf(world).stuck.map((set) => finding(traitRequirementNeverUnlockable, stuckMessage(set, world), gateItems(set, world))),
};

const traitRequirementUnstable: Rule = {
  id: 'trait-requirement-unstable',
  severity: 'error',
  section: 'traits',
  reads: TRAIT_GATE_REPORT,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitRequirementUnstable.summary, { count }),
  check: (world) => gateReportOf(world).unstable.map((set) => {
    return finding(
      traitRequirementUnstable,
      i18n.t(($) => $.editor.bench.rules.traitRequirementUnstable.message, { traits: onOwners(set, world) }),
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

/** A Condition the world lost, said by what it lost, with the Requirement it breaks when it shares one. */
function unresolvedText(lost: Lost, values: { subject: string; condition: string }, requirement: string | null): string {
  switch (lost) {
    case 'unpicked':
      return i18n.t(($) => $.editor.bench.rules.traitRequirementUnresolved.unpicked, values);
    case 'stat':
      return requirement
        ? i18n.t(($) => $.editor.bench.rules.traitRequirementUnresolved.statRow, { ...values, row: requirement })
        : i18n.t(($) => $.editor.bench.rules.traitRequirementUnresolved.stat, values);
    // The world lost a Not Condition's target, not the "not" the chip reads.
    case 'part':
    case 'notGone':
      return requirement
        ? i18n.t(($) => $.editor.bench.rules.traitRequirementUnresolved.notRow, { ...values, row: requirement })
        : i18n.t(($) => $.editor.bench.rules.traitRequirementUnresolved.not, values);
    case 'gone':
      return requirement
        ? i18n.t(($) => $.editor.bench.rules.traitRequirementUnresolved.goneRow, { ...values, row: requirement })
        : i18n.t(($) => $.editor.bench.rules.traitRequirementUnresolved.gone, values);
    case 'unheld':
      return requirement
        ? i18n.t(($) => $.editor.bench.rules.traitRequirementUnresolved.unheldRow, { ...values, row: requirement })
        : i18n.t(($) => $.editor.bench.rules.traitRequirementUnresolved.unheld, values);
    case 'unheldNot':
      return i18n.t(($) => $.editor.bench.rules.traitRequirementUnresolved.unheldNot, values);
    case 'unheldGroup':
      return requirement
        ? i18n.t(($) => $.editor.bench.rules.traitRequirementUnresolved.unheldGroupRow, { ...values, row: requirement })
        : i18n.t(($) => $.editor.bench.rules.traitRequirementUnresolved.unheldGroup, values);
    case 'unheldGroupNot':
      return i18n.t(($) => $.editor.bench.rules.traitRequirementUnresolved.unheldGroupNot, values);
  }
}

const traitRequirementUnresolved: Rule = {
  id: 'trait-requirement-unresolved',
  severity: 'error',
  section: 'traits',
  reads: TRAIT_GATE_REPORT,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitRequirementUnresolved.summary, { count }),
  check: (world) => gateReportOf(world).unresolved.map(({ gate, condition, requirement, lost }) => {
    const item = heldItem(gate, world);
    const subject = subjectOf(gate, item, world);
    return finding(traitRequirementUnresolved, unresolvedText(lost, { subject, condition }, requirement), [item]);
  }),
};

const traitRequirementRowNeverHolds: Rule = {
  id: 'trait-requirement-row-never-holds',
  severity: 'warning',
  section: 'traits',
  reads: TRAIT_GATE_REPORT,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitRequirementRowNeverHolds.summary, { count }),
  check: (world) => gateReportOf(world).deadRequirements.map(({ gate, requirement }) => {
    const item = heldItem(gate, world);
    const message = gate.link
      ? i18n.t(($) => $.editor.bench.rules.traitRequirementRowNeverHolds.links, { owner: labelOf(gate.owner.name, world), name: item.name, row: requirement })
      : i18n.t(($) => $.editor.bench.rules.traitRequirementRowNeverHolds.has, { name: item.name, row: requirement });
    return finding(traitRequirementRowNeverHolds, message, [item]);
  }),
};

const traitRequirementGlobalSameOwner: Rule = {
  id: 'trait-requirement-global-same-owner',
  severity: 'warning',
  section: 'traits',
  reads: TRAIT_GATE_REPORT,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitRequirementGlobalSameOwner.summary, { count }),
  check: (world) => gateReportOf(world).crossings.map(({ gate, condition }) => {
    const item = heldItem(gate, world);
    return finding(
      traitRequirementGlobalSameOwner,
      i18n.t(($) => $.editor.bench.rules.traitRequirementGlobalSameOwner.message, { name: item.name, condition }),
      [item],
    );
  }),
};

const traitGateReadsOwnStat: Rule = {
  id: 'trait-gate-reads-own-stat',
  severity: 'warning',
  section: 'traits',
  reads: TRAIT_GATE_REPORT,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitGateReadsOwnStat.summary, { count }),
  check: (world) => gateReportOf(world).ownStatReads.map(({ gate, stat }) => {
    const item = heldItem(gate, world);
    const subject = subjectOf(gate, item, world);
    return finding(
      traitGateReadsOwnStat,
      i18n.t(($) => $.editor.bench.rules.traitGateReadsOwnStat.message, { subject, stat }),
      [item],
    );
  }),
};

const traitDefaultGated: Rule = {
  id: 'trait-default-gated',
  severity: 'warning',
  section: 'traits',
  reads: TRAIT_GATE_REPORT,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitDefaultGated.summary, { count }),
  check: (world) => {
    return gateReportOf(world).offDefaults.map(({ traitId, gate, requirements }) => {
      const item = gate ? heldItem(gate, world) : traitItem(traitId, world);
      const subject = onOwner(quote(item.name), gate?.link ? quote(labelOf(gate.owner.name, world)) : null);
      return finding(
        traitDefaultGated,
        i18n.t(($) => $.editor.bench.rules.traitDefaultGated.message, { subject, requirements }),
        [item],
      );
    });
  },
};

// ── Image Visibility rules ────────────────────────────────────────────────────────────────────────────────

interface ImageRuleReport {
  /** Entities whose every image carries a rule, with no complementary pair and no full set of required picks. */
  hideable: Entity[];
}

/** The image-rule findings, once per world object. A ruled image reads as a stand-in trait on its entity's owner,
 *  so a Condition resolves as it does in a trait gate. */
/** The most pick combinations the all-hideable check walks before it gives up and reports. */
const MAX_PICK_COMBINATIONS = 4096;

/** Whether every way to fill the required groups the rows name leaves a row holding. A row counts when each
 *  Condition is a plain same-owner trait placed directly in a group with a minimum and maximum of one. */
export const picksCoveredBy = (
  input: GateInput, owners: readonly GateOwner[], ownerId: OwnerId, images: readonly { requires?: Requirement[] }[],
): boolean => {
  const globals = globalItems(input).traits;
  const own = owners.find((o) => o.id === ownerId);
  const picks = new Map<string, string[]>();
  const requirements: string[][] = [];
  for (const requirement of images.flatMap((img) => img.requires ?? [])) {
    const found = requirement.all.map((condition) => {
      if (condition.kind !== 'trait' || condition.not || condition.owner) return null;
      // Same Owner reads the entity's own trait, else a global one (Q10).
      const tree = own?.traits.some((t) => t.id === condition.id) ? own : globals.has(condition.id) ? gateTreeOf(input, null) : undefined;
      const groupId = tree?.traits.find((t) => t.id === condition.id)?.groupId;
      const group = tree?.groups.find((g) => g.id === groupId);
      return tree && group?.minPicks === 1 && group.maxPicks === 1 ? { tree, group, id: condition.id } : null;
    });
    // Any other row only adds showings, so the cover must come without it.
    if (found.some((f) => !f)) continue;
    for (const f of found) picks.set(`${scopeKey(f!.tree.id)} ${f!.group.id}`, f!.tree.traits.filter((t) => t.groupId === f!.group.id).map((t) => t.id));
    requirements.push(found.map((f) => f!.id));
  }
  const groups = [...picks.values()];
  if (!requirements.length || groups.reduce((n, g) => n * g.length, 1) > MAX_PICK_COMBINATIONS) return false;
  const holds = (chosen: string[], rest: string[][]): boolean => (rest.length === 0
    ? requirements.some((ids) => ids.every((id) => chosen.includes(id)))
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
  // eslint-disable-next-line i18next/no-literal-string -- dedupe key, not text
  const imageId = (entity: Entity, i: number) => `image\u0000${entity.id}\u0000${i}`;
  const asTrait = (entity: Entity, i: number, requires: Requirement[]): Trait =>
    ({ id: imageId(entity, i), name: '', modifiers: [], requires });
  const input = { ...editorGateInput(ownerWorldOf(world)), openings: openingsOf(world) };
  const ownerOf = (entity: Entity, images: readonly GalleryImage[]): GateOwner => {
    const existing = input.owners.find((o) => o.id === entity.id);
    const imageTraits = images.flatMap((img, i) => (img.requires?.length ? [asTrait(entity, i, img.requires)] : []));
    return { id: entity.id, name: entity.name ?? '', groups: [], ...existing, traits: [...(existing?.traits ?? []), ...imageTraits] };
  };
  const swapped = new Map(ruled.map(({ entity, images }) => [entity.id, ownerOf(entity, images)]));
  const owners = [...input.owners.map((o) => swapped.get(o.id) ?? o), ...[...swapped.values()].filter((o) => !input.owners.some((x) => x.id === o.id))];
  const states = gateStates({ ...input, owners, stats }, 'ui');
  const picksCovered = (ownerId: string, images: readonly GalleryImage[]): boolean => picksCoveredBy(input, owners, ownerId, images);

  const hideable: Entity[] = [];
  for (const { entity, images } of ruled) {
    const stateOf = (i: number) => gateOf(states, entity.id, imageId(entity, i));
    // An empty row always holds, so its image never hides.
    if (!images.every((img) => img.requires?.length && img.requires.every((requirement) => requirement.all.length))) continue;
    // Two complementary Conditions (X and not X, or `> n` and `<= n` on one reading), each alone in the only
    // row of its image, always leave one image showing.
    const single = images.flatMap((img, i) => {
      const condition = img.requires?.length === 1 && img.requires[0].all.length === 1 ? img.requires[0].all[0] : null;
      return condition && !stateOf(i)?.requirements[0]?.conditions[0]?.unresolved ? [condition] : [];
    });
    const covered = single.some((a, i) => single.some((b, j) => j > i && complementary(a, b))) || picksCovered(entity.id, images);
    if (!covered) hideable.push(entity);
  }
  report = { hideable };
  imageReportsByWorld.set(world, report);
  return report;
};

/** Requirements outside traits, with the subject their finding opens on. `host` is what a Condition
 *  with no owner reads. */
interface LooseGate {
  item: FindingItem;
  subject: string;
  host: ClauseHost;
  requirements: Requirement[] | undefined;
  /** A linked stat's rows as its Blueprint holds them. The Blueprint reports what the world lost, so the entity
   *  reports only what it lacks itself. */
  inherited?: boolean;
  /** A linked stat's Conditions as written on its Blueprint, which reports the ones that name their owner. */
  original?: Condition[];
  /** The Skill whose users read the Gate. */
  skillId?: string;
  /** On a Blueprint stat, the entities that carry a Condition of it. */
  linkers?: (condition: Condition) => string[];
}

const enabledSubject = (name: string): string => i18n.t(($) => $.editor.bench.rules.entityGateMissingTarget.enabled, { name });

/** One finding per Condition in `gates` whose target or owner is gone. */
function lostTargetFindings(rule: Rule, world: RuleWorld, gates: readonly LooseGate[]): Finding[] {
  const written = gates.filter((gate) => gate.requirements?.length);
  if (!written.length) return [];
  const entities = world.entities ?? [];
  const statWorld = { stats: world.stats ?? [], statGroups: world.statGroups ?? [] };
  const stats = startingGateStats({ ...statWorld, entities });
  const blueprintStats = blueprintGateStats(statWorld);
  const input = holdGateInput({ ...editorGateInput(ownerWorldOf(world), stats, blueprintStats), openings: openingsOf(world) });
  const clausesOf = conditionClauses(input, 'ui');
  const everyone: OwnerId[] = [null, ...entities.map((e) => e.id)];
  const reach = reachOf(world);
  /** Whether an owner the Condition can read holds its stat. Any entity may link a Blueprint stat. */
  const statHeld = (host: ClauseHost, condition: StatCondition, skillId?: string): boolean => {
    if (host.kind === 'blueprint' && !condition.owner && blueprintStats[condition.id]) return true;
    const from = host.kind === 'entity' ? [host.id ?? null] : host.kind === 'persona' ? [null]
      : host.kind === 'skill' && skillId ? reach.skillUsers(skillId) : everyone;
    const read: StatCondition = host.kind === 'persona' && !condition.owner ? { ...condition, owner: { kind: 'you' } } : condition;
    return from.some((id) => statsReadBy(world, stats, id, read).length > 0);
  };
  return written.flatMap(({ item, subject, host, requirements = [], inherited, original = [], skillId, linkers }) => {
    const states = ruleStates(input, host.kind === 'entity' ? host.id ?? null : null, requirements);
    return requirements.flatMap((requirement, r) => {
      const texts = requirement.all.map((condition) => labelOf(clauseText(clausesOf(condition, { host })), world));
      const readHost = (condition: Condition): ReadHost => (host.kind === 'entity' ? { kind: 'entity', id: host.id ?? '' }
        : host.kind === 'skill' ? { kind: 'skill', skillId: skillId! }
          : host.kind === 'blueprint' ? { kind: 'blueprint', linkers: linkers?.(condition) ?? [] } : { kind: host.kind });
      return requirement.all.flatMap((condition, c) => {
        let lost: Lost;
        if (condition.kind === 'stat') {
          if (statHeld(host, condition, skillId)) return [];
          if (inherited && (condition.owner || !statHeld({ kind: 'blueprint' }, condition))) return [];
          lost = 'stat';
        } else if (states[r].conditions[c].unresolved) {
          if (inherited) return [];
          lost = lostOf(condition, world);
        } else {
          // On a Blueprint, its linkers report a Condition with no owner, and the Blueprint one that names its owner.
          const elsewhere = namedOwner(condition) ? original.some((o) => sameCondition(o, condition)) : host.kind === 'blueprint';
          if (elsewhere || !unheld(reach, condition, readHost(condition))) return [];
          lost = unheldAs(condition);
        }
        const message = unresolvedText(lost, { subject, condition: quote(texts[c]) }, lostRequirement(lost, texts));
        return [{ ...finding(rule, message, [item]), section: item.section ?? rule.section }];
      });
    });
  });
}

/** A WorldGate with one host and no subject of its own; none for the kinds that other code reads. */
const looseGate = ({ at, hosts, requirements }: WorldGate, world: RuleWorld): LooseGate[] => {
  if (at.kind === 'trait' || at.kind === 'linkedTrait' || at.kind === 'linkedStat' || at.kind === 'layer' || at.kind === 'embeddedLayer' || isImageGate(at)) return [];
  const item = gateRecordItem(at, world);
  return [{ item, subject: gateSubject(at, item, world), host: hosts[0], requirements, ...(at.kind === 'skill' ? { skillId: at.skill.id } : {}) }];
};

const looseGatesOf = (world: RuleWorld, kinds: ReadonlyArray<GateAt['kind']>): LooseGate[] =>
  worldGates(world).filter(({ at }) => kinds.includes(at.kind)).flatMap((gate) => looseGate(gate, world));

/** The Gates of the stats each entity's Links bring, their Overrides applied. */
function linkedStatGates(entity: Entity, world: RuleWorld, gates: readonly WorldGate[]): LooseGate[] {
  const item = asItem(entity, world);
  const host: ClauseHost = { kind: 'entity', id: entity.id, name: entity.name };
  const originals = new Map((world.stats ?? []).map((s) => [s.id, s]));
  const { linkOf } = resolvedEntityStatTree({ stats: world.stats ?? [], statGroups: world.statGroups ?? [] }, entity);
  const overrides = new Map(gates.flatMap(({ at, requirements }) => (
    at.kind === 'linkedStat' && at.entity.id === entity.id ? [[at.statId, requirements] as const] : [])));
  // Only the stats a link still brings: it keeps its overrides of one that left the linked group.
  return [...linkOf].flatMap(([id, link]) => {
    const original = originals.get(id);
    if (!original) return [];
    const own = link.overrides?.[id]?.enabledWhen;
    const subject = i18n.t(($) => $.editor.bench.rules.entityGateMissingTarget.stat, { name: item.name, stat: labelOf(original.name, world) });
    const written = gatesOf('stat', original)[0]?.requirements;
    return [{
      item, host, subject, inherited: !own, original: conditionsOf(written),
      requirements: own ? overrides.get(id) : written,
    }];
  });
}

const entityGateMissingTarget: Rule = {
  id: 'entity-gate-missing-target',
  severity: 'error',
  section: 'entities',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.entityGateMissingTarget.summary, { count }),
  check: (world) => {
    const gates = worldGates(world);
    return lostTargetFindings(entityGateMissingTarget, world, [
      ...looseGatesOf(world, ['entityEnabled', 'routine']),
      ...gates.filter(({ at }) => at.kind === 'stat' && at.entity).flatMap((gate) => looseGate(gate, world)),
      ...(world.entities ?? []).flatMap((e) => linkedStatGates(e, world, gates)),
    ]);
  },
};

const statGateMissingTarget: Rule = {
  id: 'stat-gate-missing-target',
  severity: 'error',
  section: 'stats',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.statGateMissingTarget.summary, { count }),
  check: (world) => {
    const statWorld = { stats: world.stats ?? [], statGroups: world.statGroups ?? [] };
    const trees = (world.entities ?? []).map((entity) => ({ entity, linkOf: resolvedEntityStatTree(statWorld, entity).linkOf }));
    const carriers = (statId: string) => (condition: Condition) => trees.filter(({ linkOf }) => {
      const link = linkOf.get(statId);
      if (!link) return false;
      const own = link.overrides?.[statId]?.enabledWhen;
      return !own || conditionsOf(own.value).some((c) => sameCondition(c, condition));
    }).map(({ entity }) => entity.id);
    return lostTargetFindings(statGateMissingTarget, world, worldGates(world).flatMap((gate) => {
      const { at } = gate;
      if (at.kind !== 'stat' || at.entity) return [];
      return looseGate(gate, world).map((loose) => ({ ...loose, linkers: carriers(at.stat.id) }));
    }));
  },
};

const locationGateMissingTarget: Rule = {
  id: 'location-gate-missing-target',
  severity: 'error',
  section: 'locations',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.locationGateMissingTarget.summary, { count }),
  check: (world) => lostTargetFindings(locationGateMissingTarget, world, looseGatesOf(world, ['locationEnabled', 'locationUnlocked'])),
};

const skillRequirementMissingTarget: Rule = {
  id: 'skill-requirement-missing-target',
  severity: 'error',
  section: 'skills',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.skillRequirementMissingTarget.summary, { count }),
  check: (world) => lostTargetFindings(skillRequirementMissingTarget, world, looseGatesOf(world, ['skill'])),
};

const equipRequirementMissingTarget: Rule = {
  id: 'equip-requirement-missing-target',
  severity: 'error',
  section: 'items',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.equipRequirementMissingTarget.summary, { count }),
  check: (world) => lostTargetFindings(equipRequirementMissingTarget, world, looseGatesOf(world, ['itemEquip'])),
};

/** Each Visibility Rule of a gallery picture, numbered by the slots its editor shows. A picture that shows nothing has none. */
const imageGatesOf = (world: RuleWorld): LooseGate[] => worldGates(world).flatMap(({ at, hosts, requirements }) => {
  if (!isImageGate(at)) return [];
  const position = gatePosition(at, world);
  if (position === null) return [];
  const item = gateRecordItem(at, world);
  return [{
    item, host: hosts[0], requirements,
    subject: i18n.t(($) => $.editor.bench.rules.imageRuleMissingTarget.image, { name: item.name, position }),
  }];
});

const imageRuleMissingTarget: Rule = {
  id: 'image-rule-missing-target',
  severity: 'error',
  section: 'entities',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.imageRuleMissingTarget.summary, { count }),
  check: (world) => lostTargetFindings(imageRuleMissingTarget, world, imageGatesOf(world)),
};

const entityImagesAllHideable: Rule = {
  id: 'entity-images-all-hideable',
  severity: 'warning',
  section: 'entities',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.entityImagesAllHideable.summary, { count }),
  check: (world) => imageReportOf(world).hideable.map((entity) => {
    const item = asItem(entity, world);
    return finding(
      entityImagesAllHideable,
      i18n.t(($) => $.editor.bench.rules.entityImagesAllHideable.message, { name: item.name }),
      [item],
    );
  }),
};

// ── Layered Image rules ───────────────────────────────────────────────────────────────────────────────────

/** `whose` is who lacks the target: the subject's name, or null for the world. */
interface RigMissing { layer: string; variant: string; item: FindingItem; condition: string; requirement: string | null; whose: string | null; lost: Lost }
interface RigReport {
  missing: RigMissing[];
  /** Rigs whose bottom Layer can resolve empty, with the reason after "the bottom Layer". */
  emptyBottom: Array<{ rig: LayeredMediaEntry; layer: MediaLayer; why: 'noImage' | 'canHide' }>;
  noLayers: LayeredMediaEntry[];
}

const rigReportsByWorld = new WeakMap<RuleWorld, RigReport>();
const rigReportOf = (world: RuleWorld): RigReport => {
  let report = rigReportsByWorld.get(world);
  if (report) return report;
  report = { missing: [], emptyBottom: [], noLayers: [] };
  const media = world.worldOverview?.mediaList;
  const rigs = Object.values(media ?? {}).filter((e): e is LayeredMediaEntry => e.kind === 'layered');
  const gates = worldGates(world);
  const embedded = gates.filter(({ at }) => at.kind === 'embeddedLayer');
  const layerGates = gates.filter(({ at }) => at.kind === 'layer');
  if (rigs.length === 0 && !embedded.length) { rigReportsByWorld.set(world, report); return report; }
  const stats = startingGateStats({ stats: world.stats, statGroups: world.statGroups, entities: world.entities ?? [] });
  const input = { ...editorGateInput(ownerWorldOf(world), stats), openings: openingsOf(world) };
  const entityIds = (world.entities ?? []).map((e) => e.id);
  /** Each Condition's state for the subject. A subject with no one owner holds a Condition unresolved only when no owner resolves it. */
  const statesFor = (subject: RigSubject, requirements: Requirement[]): RequirementState[] => {
    if (subject.kind === 'entity') return ruleStates(input, subject.owner, requirements, undefined, 'ui');
    // A location reads the persona, and any persona the world can play may read it (Q7). An item reads its
    // instance's owner, so any owner may; a rig no slot links reads any subject.
    const tries = subject.kind === 'location'
      ? personaChoices(world).map((persona) => locationRuleStates({ ...input, persona }, requirements, 'ui'))
      : [null, ...entityIds].map((id) => ruleStates(input, id, requirements, undefined, 'ui'));
    return tries[0].map((requirement, r) => ({
      ...requirement, conditions: requirement.conditions.map((c, k) => ({ ...c, unresolved: tries.every((t) => t[r].conditions[k].unresolved) })),
    }));
  };
  /** The owners whose tree a Condition with no owner reads: the played entity for each persona of a location, else the subject. */
  const readers = (subject: RigSubject): OwnerId[] => (subject.kind === 'location'
    ? personaChoices(world).map((persona) => playedEntityIds(persona, world.entities)[0] ?? null)
    : [subject.owner]);
  /** Whether an owner the Condition can read holds its stat. With no one subject, only a switched-off stat counts:
   *  the tries judge the rest. */
  const statHeldFor = (subject: RigSubject, condition: StatCondition): boolean => (subject.kind === 'entity' || condition.owner?.kind === 'you'
    ? statsReadBy(world, stats, subject.owner, condition).length > 0
    : [null, ...entityIds].some((id) => statSetOf(stats, id)?.[condition.id]?.inert));

  const reach = reachOf(world);
  const readHost = (subject: RigSubject): ReadHost => (subject.kind === 'entity' ? { kind: 'entity', id: subject.owner! }
    : { kind: subject.kind === 'location' ? 'persona' : 'item' });
  const ownerName = (id: string) => (world.entities ?? []).find((e) => e.id === id)?.name ?? '';

  /** Reports each Condition of `variant` that `subjects` lack, once per `seen`. */
  const reportMissing = (
    layer: string, variant: string, item: FindingItem, requirements: Requirement[], subjects: readonly RigSubject[],
    key: string, seen: Set<string>,
  ) => {
    for (const subject of subjects) {
      const states = statesFor(subject, requirements);
      requirements.forEach((requirement, r) => requirement.all.forEach((condition, c) => {
        const state = states[r]?.conditions[c];
        const outOfReach = !state?.unresolved && unheld(reach, condition, readHost(subject));
        if (!state?.unresolved && !outOfReach) return;
        if (condition.kind === 'stat' && statHeldFor(subject, condition)) return;
        const lost = outOfReach ? unheldAs(condition as ReadableCondition) : lostOf(condition, world);
        const owner = namedOwner(condition);
        const named = owner?.kind === 'entity' ? owner.id : null;
        // A named owner or "You" reads the same for every subject, so it gives one finding.
        const perOwner = subject.kind === 'entity' && lost !== 'unpicked' && !(outOfReach && owner) ? subject.owner : '';
        const at = `${key}\n${r}\n${c}\n${perOwner}`;
        if (seen.has(at)) return;
        seen.add(at);
        const texts = states[r].conditions.map((cond) => labelOf(cond.clause, world));
        // Null takes the texts that say "its owner": no one entity is the reader that lacks it.
        const whose = !outOfReach ? subject.name || null
          : subject.kind !== 'entity' || owner?.kind === 'you' ? null : named ? ownerName(named) : subject.name || null;
        report!.missing.push({
          layer, variant, item, condition: quote(texts[c]), requirement: lostRequirement(lost, texts), whose, lost,
        });
      }));
    }
  };

  const unnamedVariant = () => i18n.t(($) => $.editor.bench.unnamed);
  const embeddedSeen = new Set<string>();
  for (const gate of embedded) {
    const { at, hosts, requirements } = gate;
    if (at.kind !== 'embeddedLayer') continue;
    const item = gateRecordItem(at, world);
    const subjects = hosts.map((host): RigSubject => (host.kind === 'entity'
      ? { owner: host.id ?? null, kind: 'entity', name: host.name }
      : { owner: null, kind: host.kind === 'persona' ? 'location' : 'anywhere' }));
    const name = at.variant.mediaId ? world.worldOverview?.mediaList?.[at.variant.mediaId]?.name : undefined;
    reportMissing(layerRef({ name: at.name }, at.layer), name || unnamedVariant(), item, requirements, subjects,
      `${item.id}\n${at.name}\n${at.layer.id}\n${at.layer.variants.indexOf(at.variant)}`, embeddedSeen);
  }

  for (const rig of rigs) {
    const subjects = rigSubjects(world, rig);
    if (rig.layers.length === 0) { report.noLayers.push(rig); continue; }
    const seen = new Set<string>();
    for (const { at, requirements } of layerGates) {
      // A Variant whose image is gone shows nothing; deleting an image removes it from every Layer (Q28).
      if (at.kind !== 'layer' || at.rig.id !== rig.id || !mediaEntry(media, at.variant.mediaId, 'image') || !requirements.length) continue;
      reportMissing(layerRef(rig, at.layer), media?.[at.variant.mediaId]?.name || unnamedVariant(), rigItem(rig), requirements, subjects,
        `${at.layer.id}\n${at.layer.variants.indexOf(at.variant)}`, seen);
    }
    const bottom = rig.layers[0];
    const shows = bottom.variants.filter((variant) => mediaEntry(media, variant.mediaId, 'image'));
    if (shows.length === 0) {
      report.emptyBottom.push({ rig, layer: bottom, why: 'noImage' });
      continue;
    }
    // An empty rule or an empty row always holds, so that Variant never hides.
    if (!shows.every((variant) => variant.requires?.length && variant.requires.every((requirement) => requirement.all.length))) continue;
    const uncovered = subjects.some((subject) => {
      const single = shows.flatMap((variant) => {
        const condition = variant.requires!.length === 1 && variant.requires![0].all.length === 1 ? variant.requires![0].all[0] : null;
        return condition && !statesFor(subject, variant.requires!)[0]?.conditions[0]?.unresolved ? [condition] : [];
      });
      return !(single.some((a, i) => single.some((b, j) => j > i && complementary(a, b)))
        || readers(subject).some((owner) => picksCoveredBy(input, input.owners, owner, shows)));
    });
    if (uncovered) {
      report.emptyBottom.push({
        rig, layer: bottom,
        why: 'canHide',
      });
    }
  }
  rigReportsByWorld.set(world, report);
  return report;
};

/** A Layered Image's Media card as a finding opens it. */
export const rigItem = (rig: Pick<LayeredMediaEntry, 'id' | 'name'>): FindingItem => ({ id: rig.id, name: rig.name, section: 'media' });

/** "“Rig · Layer”", the way a finding names one Layer of a rig. */
export const layerRef = (rig: Pick<LayeredMediaEntry, 'name'>, layer: Pick<MediaLayer, 'name'>): string =>
  i18n.t(($) => $.editor.bench.rules.layerRef, { rig: rig.name, layer: layer.name });

/** A Layered Image Condition that names what its subject lacks, said by what is missing and whose it is. */
function rigMissingText(
  lost: Lost, whose: string | null, values: { layer: string; variant: string; condition: string }, requirement: string | null,
): string {
  if (lost === 'unpicked') return i18n.t(($) => $.editor.bench.rules.layeredRuleMissingTarget.unpicked, values);
  // A trait no reader holds still exists, so a rule with no one entity says what its readers lack (D9a).
  if (UNHELD[lost] && whose === null) {
    const subject = i18n.t(($) => $.editor.bench.rules.layeredRuleMissingTarget.variantSubject, values);
    return unresolvedText(lost, { subject, condition: values.condition }, requirement);
  }
  const stat = lost === 'stat';
  if (whose === null) {
    if (stat) {
      return requirement
        ? i18n.t(($) => $.editor.bench.rules.layeredRuleMissingTarget.worldStatRow, { ...values, row: requirement })
        : i18n.t(($) => $.editor.bench.rules.layeredRuleMissingTarget.worldStat, values);
    }
    return requirement
      ? i18n.t(($) => $.editor.bench.rules.layeredRuleMissingTarget.worldSomethingRow, { ...values, row: requirement })
      : i18n.t(($) => $.editor.bench.rules.layeredRuleMissingTarget.worldSomething, values);
  }
  if (stat) {
    return requirement
      ? i18n.t(($) => $.editor.bench.rules.layeredRuleMissingTarget.statRow, { ...values, whose, row: requirement })
      : i18n.t(($) => $.editor.bench.rules.layeredRuleMissingTarget.stat, { ...values, whose });
  }
  return requirement
    ? i18n.t(($) => $.editor.bench.rules.layeredRuleMissingTarget.somethingRow, { ...values, whose, row: requirement })
    : i18n.t(($) => $.editor.bench.rules.layeredRuleMissingTarget.something, { ...values, whose });
}

// ── A Condition in any Gate ───────────────────────────────────────────────────────────────────────────────

/** The place of a stored gallery image among the ones its editor shows; null for one that shows nothing. */
function shownPosition(images: readonly GalleryLink[] | undefined, index: number, world: RuleWorld): number | null {
  const media = world.worldOverview?.mediaList;
  const shown = (from: number) => galleryView(galleryLinks({ images: (images ?? []).slice(from, index + 1) }), media).images.length;
  return shown(index) ? shown(0) : null;
}

const gatePosition = (at: GateAt, world: RuleWorld): number | null => {
  switch (at.kind) {
    case 'entityImage': return shownPosition(at.entity.images, at.index, world);
    case 'locationImage': return shownPosition(at.location.images, at.index, world);
    case 'itemImage': return shownPosition(at.item.images, at.index, world);
    case 'mapImage': return shownPosition(world.worldOverview?.mapBackground?.images, at.index, world);
    default: return null;
  }
};

/** The record that holds a Gate, as a finding opens it. */
function gateRecordItem(at: GateAt, world: RuleWorld): FindingItem {
  const entityItem = (entity: Entity): FindingItem => ({ ...asItem(entity, world), section: 'entities' });
  const locationItem = (location: GameLocation) => namedItem(location.id, location.name, world, 'locations');
  const itemItem = (item: { id: string; name: string }) => namedItem(item.id, item.name, world, 'items');
  const traitName = (id: string) => (world.traits ?? []).find((t) => t.id === id)?.name;
  /** The Map Background's own slot in the Media tab; its first one for an image that shows nothing. */
  const mapSlot = (): FindingItem =>
    ({ id: mediaItemId(MAP_PARENT, `image:${(gatePosition(at, world) ?? 1) - 1}`), name: MAP_PARENT.name, section: 'media' });
  switch (at.kind) {
    case 'trait': return namedItem(at.trait.id, at.trait.name, world, 'traits');
    case 'linkedTrait': return linkItem(at.link, traitName(at.traitId), world);
    case 'stat': return at.entity ? entityItem(at.entity) : namedItem(at.stat.id, at.stat.name, world, 'stats');
    case 'linkedStat':
    case 'entityEnabled':
    case 'routine': return entityItem(at.entity);
    case 'locationEnabled':
    case 'locationUnlocked': return locationItem(at.location);
    case 'itemEquip': return itemItem(at.item);
    case 'skill': return namedItem(at.skill.id, at.skill.name, world, 'skills');
    case 'entityImage': return entityItem(at.entity);
    case 'locationImage': return locationItem(at.location);
    case 'itemImage': return itemItem(at.item);
    case 'mapImage': return mapSlot();
    case 'layer': return rigItem(at.rig);
    case 'embeddedLayer': {
      const record = at.record;
      if (!record) return mapSlot();
      if ((world.entities ?? []).includes(record as Entity)) return entityItem(record as Entity);
      return (world.locations ?? []).includes(record as GameLocation) ? locationItem(record as GameLocation) : itemItem(record as Item);
    }
  }
}

/** A Gate's holder as the percent warning's sentence names it. */
function gateSubject(at: Exclude<GateAt, { kind: 'entityImage' | 'locationImage' | 'itemImage' | 'mapImage' }>, item: FindingItem, world: RuleWorld): string {
  const statSubject = (statName: string | undefined) =>
    i18n.t(($) => $.editor.bench.rules.entityGateMissingTarget.stat, { name: item.name, stat: labelOf(statName, world) });
  switch (at.kind) {
    case 'trait':
    case 'skill': return quote(item.name);
    case 'linkedTrait': return onOwner(quote(item.name), quote(labelOf(at.entity.name, world)));
    case 'stat': return at.entity ? statSubject(at.stat.name) : enabledSubject(item.name);
    case 'linkedStat': return statSubject((world.stats ?? []).find((s) => s.id === at.statId)?.name);
    case 'entityEnabled':
    case 'locationEnabled': return enabledSubject(item.name);
    case 'locationUnlocked': return i18n.t(($) => $.editor.bench.rules.locationGateMissingTarget.unlocked, { name: item.name });
    case 'routine': return i18n.t(($) => $.editor.bench.rules.entityGateMissingTarget.routine, { name: item.name, routine: at.routine.name });
    case 'itemEquip': return i18n.t(($) => $.editor.bench.rules.equipRequirementMissingTarget.equip, { name: item.name });
    case 'layer': return layerRef(at.rig, at.layer);
    case 'embeddedLayer': return layerRef({ name: at.name }, at.layer);
  }
}

const isImageGate = (at: GateAt): at is Extract<GateAt, { kind: 'entityImage' | 'locationImage' | 'itemImage' | 'mapImage' }> =>
  at.kind === 'entityImage' || at.kind === 'locationImage' || at.kind === 'itemImage' || at.kind === 'mapImage';

/** A percent Condition on a stat with no range, in any Gate. */
interface ZeroSpan {
  at: GateAt;
  item: FindingItem;
  /** Quoted. */
  condition: string;
  /** The stat's name, unquoted. */
  stat: string;
}

const zeroSpansByWorld = new WeakMap<RuleWorld, ZeroSpan[]>();
/** Each percent Condition whose every readable stat has a min equal to its max. A Blueprint's is judged once,
 *  over the entities that link it; a link reports only a Condition its Override adds. */
const zeroSpansOf = (world: RuleWorld): ZeroSpan[] => {
  let found = zeroSpansByWorld.get(world);
  if (found) return found;
  const entities = world.entities ?? [];
  const statWorld = { stats: world.stats ?? [], statGroups: world.statGroups ?? [] };
  const stats = startingGateStats({ ...statWorld, entities });
  const blueprintStats = blueprintGateStats(statWorld);
  const input = holdGateInput({ ...editorGateInput(ownerWorldOf(world), stats, blueprintStats), openings: openingsOf(world) });
  const clausesOf = conditionClauses(input, 'ui');
  const traitOwners = resolveOwners(ownerWorldOf(world), undefined).owners;
  const statTrees = entities.map((entity) => ({ entity, linkOf: resolvedEntityStatTree(statWorld, entity).linkOf }));
  const everyone: OwnerId[] = [null, ...entities.map((e) => e.id)];
  const holds = (requirements: readonly Requirement[] | undefined, condition: Condition) =>
    conditionsOf(requirements).some((c) => sameCondition(c, condition));

  const reach = reachOf(world);
  const hostReads = (at: GateAt, host: ClauseHost, condition: StatCondition): GateStat[] => {
    if (host.kind === 'entity') return statsReadBy(world, stats, host.id ?? null, condition);
    if (host.kind === 'world') return statsReadBy(world, stats, null, condition);
    if (host.kind === 'persona') return statsReadBy(world, stats, null, condition.owner ? condition : { ...condition, owner: { kind: 'you' } });
    const from = host.kind === 'skill' && at.kind === 'skill' ? reach.skillUsers(at.skill.id) : everyone;
    return from.flatMap((id) => statsReadBy(world, stats, id, condition));
  };
  /** A Blueprint's Gate reads for each entity that links it; unlinked, it reads the Blueprint stats, then the world's. */
  const blueprintReads = (linkers: Array<{ id: string; requirements: readonly Requirement[] | undefined }>, condition: StatCondition): GateStat[] => {
    if (linkers.length) return linkers.filter((l) => holds(l.requirements, condition)).flatMap((l) => statsReadBy(world, stats, l.id, condition));
    if (condition.owner) return statsReadBy(world, stats, null, condition);
    const stat = blueprintStats[condition.id] ?? stats.global[condition.id];
    return stat ? [stat] : [];
  };

  /** The stats the Condition reads from its Gate; none for a Condition that another Gate reports. */
  const reads = ({ at, hosts, requirements }: WorldGate, condition: StatCondition): GateStat[] => {
    if (at.kind === 'linkedTrait') {
      const applied = traitOwners.find((o) => o.id === at.entity.id)?.linkOf.get(at.traitId)?.id === at.link.id;
      if (!applied || holds((world.traits ?? []).find((t) => t.id === at.traitId)?.requires, condition)) return [];
    }
    if (at.kind === 'linkedStat') {
      const applied = statTrees.find((t) => t.entity === at.entity)?.linkOf.get(at.statId)?.id === at.link.id;
      if (!applied || holds((world.stats ?? []).find((s) => s.id === at.statId)?.enabledWhen, condition)) return [];
    }
    if (hosts[0].kind === 'blueprint' && at.kind === 'trait') {
      return blueprintReads(traitOwners.flatMap((o) => {
        const link = o.linkOf.get(at.trait.id);
        return link && o.id !== null ? [{ id: o.id, requirements: link.overrides?.[at.trait.id]?.requires?.value ?? requirements }] : [];
      }), condition);
    }
    if (hosts[0].kind === 'blueprint' && at.kind === 'stat') {
      return blueprintReads(statTrees.flatMap(({ entity, linkOf }) => {
        const link = linkOf.get(at.stat.id);
        return link ? [{ id: entity.id, requirements: link.overrides?.[at.stat.id]?.enabledWhen?.value ?? requirements }] : [];
      }), condition);
    }
    return hosts.flatMap((host) => hostReads(at, host, condition));
  };

  found = worldGates(world).flatMap((gate) => {
    const { at, hosts, requirements } = gate;
    return conditionsOf(requirements).flatMap((condition) => {
      if (condition.kind !== 'stat' || condition.unit !== 'percent') return [];
      const read = reads(gate, condition);
      if (!read.length || !read.every((s) => s.min === s.max)) return [];
      // The percent sentence numbers an image, so one that shows nothing has none.
      if (isImageGate(at) && gatePosition(at, world) === null) return [];
      const item = gateRecordItem(at, world);
      // A Layered Image nothing but an item links is worded as the world reads it.
      const host = at.kind === 'layer' && hosts[0].kind === 'item' ? { kind: 'world' as const } : hosts[0];
      return [{
        at, item,
        condition: quote(labelOf(clauseText(clausesOf(condition, { host })), world)),
        stat: labelOf(read[0].name ?? condition.name ?? '', world),
      }];
    });
  });
  zeroSpansByWorld.set(world, found);
  return found;
};

const requirementPercentZeroSpan: Rule = {
  id: 'requirement-percent-zero-span',
  severity: 'warning',
  section: 'traits',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.requirementPercentZeroSpan.summary, { count }),
  check: (world) => zeroSpansOf(world).flatMap(({ at, item, condition, stat }) => {
    if (isImageGate(at)) return [];
    const subject = gateSubject(at, item, world);
    return [{
      ...finding(requirementPercentZeroSpan, i18n.t(($) => $.editor.bench.rules.requirementPercentZeroSpan.message, { subject, condition, stat }), [item]),
      section: item.section ?? requirementPercentZeroSpan.section,
    }];
  }),
};

const imageRulePercentZeroSpan: Rule = {
  id: 'image-rule-percent-zero-span',
  severity: 'warning',
  section: 'entities',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.imageRulePercentZeroSpan.summary, { count }),
  check: (world) => zeroSpansOf(world).flatMap(({ at, item, condition, stat }) => {
    if (!isImageGate(at)) return [];
    const position = gatePosition(at, world)!;
    return [{
      ...finding(imageRulePercentZeroSpan, i18n.t(($) => $.editor.bench.rules.imageRulePercentZeroSpan.message, { name: item.name, position, condition, stat }), [item]),
      section: item.section ?? imageRulePercentZeroSpan.section,
    }];
  }),
};

const layeredRuleMissingTarget: Rule = {
  id: 'layered-rule-missing-target',
  severity: 'error',
  section: 'media',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.layeredRuleMissingTarget.summary, { count }),
  check: (world) => rigReportOf(world).missing.map(({ layer, variant, item, condition, requirement, whose, lost }) => ({
    ...finding(layeredRuleMissingTarget, rigMissingText(lost, whose, { layer, variant, condition }, requirement), [item]),
    section: item.section ?? layeredRuleMissingTarget.section,
  })),
};

const layeredBottomEmpty: Rule = {
  id: 'layered-bottom-empty',
  severity: 'warning',
  section: 'media',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.layeredBottomEmpty.summary, { count }),
  check: (world) => rigReportOf(world).emptyBottom.map(({ rig, layer, why }) => finding(
    layeredBottomEmpty,
    why === 'noImage'
      ? i18n.t(($) => $.editor.bench.rules.layeredBottomEmpty.noImage, { layer: layerRef(rig, layer) })
      : i18n.t(($) => $.editor.bench.rules.layeredBottomEmpty.canHide, { layer: layerRef(rig, layer) }),
    [rigItem(rig)],
  )),
};

const layeredNoLayers: Rule = {
  id: 'layered-no-layers',
  severity: 'warning',
  section: 'media',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.layeredNoLayers.summary, { count }),
  check: (world) => rigReportOf(world).noLayers.map((rig) => finding(
    layeredNoLayers, i18n.t(($) => $.editor.bench.rules.layeredNoLayers.message, { name: rig.name }), [rigItem(rig)],
  )),
};

/**
 * The size-mismatch row. A head without a `check` because pixel sizes come from decoding the images, which
 * the synchronous pass can't do; `lib/testBench/layeredSizes` raises its findings from the decoded sizes.
 */
export const LAYERED_SIZE_MISMATCH: RuleHead = {
  id: 'layered-size-mismatch',
  // eslint-disable-next-line no-restricted-syntax -- severity id, not text
  severity: 'warning',
  // eslint-disable-next-line no-restricted-syntax -- editor section id, not text
  section: 'media',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.layeredSizeMismatch.summary, { count }),
};

/**
 * The Weather Mask aspect row. A head without a `check` for the same reason as the size row; the findings come
 * from `lib/testBench/maskAspects`.
 */
export const MASK_ASPECT_MISMATCH: RuleHead = {
  id: 'mask-aspect-mismatch',
  // eslint-disable-next-line no-restricted-syntax -- severity id, not text
  severity: 'warning',
  // eslint-disable-next-line no-restricted-syntax -- editor section id, not text
  section: 'locations',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.maskAspectMismatch.summary, { count }),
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

/** A redundant link as its finding says it: the link that already brings it, or the same link twice. */
function redundancyText(why: Redundancy, values: { owner: string; name: string }, originalName: (link: TraitLink) => string): string {
  return why.reason === 'reached'
    ? i18n.t(($) => $.editor.bench.rules.traitLinkRedundant.reached, { ...values, by: originalName(why.by) })
    : i18n.t(($) => $.editor.bench.rules.traitLinkRedundant.twice, values);
}

const traitLinkRedundant: Rule = {
  id: 'trait-link-redundant',
  severity: 'warning',
  section: 'traits',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitLinkRedundant.summary, { count }),
  // Any owner can hold one original twice through a linked group.
  check: (world) => {
    const lists = { traits: world.traits ?? [], traitGroups: world.traitGroups ?? [] };
    const originalName = (link: TraitLink) => labelOf(originalOf(lists, link.originalId)?.item.name ?? link.originalName, world);
    return (world.entities ?? []).flatMap((entity) => {
      const links = linksInTreeOrder(entity);
      const owner = labelOf(entity.name ?? '', world);
      return links.flatMap((link, i) => {
        if (!originalOf(lists, link.originalId)) return [];
        const why = redundancyOf(lists, links, i);
        if (!why) return [];
        const item = linkItem(link, originalName(link), world);
        return [finding(traitLinkRedundant, redundancyText(why, { owner, name: item.name }, originalName), [item])];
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.traitStatNoTarget.summary, { count }),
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
      const name = labelOf(entity.name, world);
      return owner.traits
        .filter((trait) => statRows(trait).some((row) => !namesOwnedStat(row)))
        .map((trait) => {
          const item = ownerTraitItem(trait, owner, world);
          return finding(traitStatNoTarget, i18n.t(($) => $.editor.bench.rules.traitStatNoTarget.message, { trait: item.name, entity: name }), [item]);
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.copyPinRemovedValue.summary, { count }),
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
          if (pin.placeholderId === copy.blueprintId) {
            add(pin, i18n.t(($) => $.editor.bench.rules.copyPinRemovedValue.traitSource, { name: labelOf(t.name, world) }), () => ownerTraitItem(t, resolvedOwner, world));
          }
        }
      }
      for (const row of pinRowsOf(world)) if (row.pin.placeholderId === copy.id) add(row.pin, row.label, () => pinSourceItem(row, world));
      const target = copyItem({ owner, copy }, world);
      const valueText = (id: string) => labelOf(byId.get(copy.blueprintId)?.values.find((v) => v.id === id)?.text, world);
      return [...hits.values()].map(({ valueId, label, item }) => finding(
        copyPinRemovedValue,
        i18n.t(($) => $.editor.bench.rules.copyPinRemovedValue.message, { copy: target.name, value: valueText(valueId), label }),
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
  const owners = chipOwners(world);
  return [
    ...owners.filter((o) => o.section !== 'traits').map(({ item, texts }) => ({ item, texts, field: text })),
    ...owners.flatMap(({ item, texts, traitOwner }): FieldTexts[] => {
      if (!traitOwner) return [];
      return [{
        item: () => {
          const at = item();
          return { ...at, name: i18n.t(($) => $.editor.bench.rules.blueprintRefusedField.ownedTrait, { owner: asItem(traitOwner, world).name, trait: at.name }) };
        },
        texts,
        field: { kind: 'trait', owned: true },
      }];
    }),
    { item: () => worldItem(world), texts: [world.worldOverview?.description], field: text },
    ...(world.statUpdates ?? []).map((u) => ({ item: () => namedItem(u.id, u.name, world, 'stats'), texts: [u.prompt], field: text })),
    ...allPlaceholders(world).map((p) => ({
      item: () => placeholderItem(p.id, world),
      texts: placeholderValueTexts(p),
      field: { kind: 'values', placeholderId: p.id } as const,
    })),
  ];
};

const blueprintRefusedField: Rule = {
  id: 'blueprint-refused-field',
  severity: 'warning',
  section: 'placeholders',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.blueprintRefusedField.summary, { count }),
  // Every insert path refuses these, so a hit is one that got through, such as in a hand-edited file.
  check: (world) => {
    const blueprints = blueprintIds(world);
    if (!blueprints.size) return [];
    const name = (id: string) => placeholderItem(id, world).name;
    const chips = blueprintChipFields(world).flatMap(({ item, texts, field }) => {
      const hit = [...chipIds(texts)].find((id) => blueprints.has(id));
      if (!hit || acceptsBlueprintChips(field, world)) return [];
      const at = item();
      return [finding(
        blueprintRefusedField,
        i18n.t(($) => $.editor.bench.rules.blueprintRefusedField.chip, { name: at.name, blueprint: name(hit) }),
        [at],
      )];
    });
    const editor = pinEditorWorld(world);
    const pins = pinRowsOf(world)
      .filter((row) => blueprints.has(row.pin.placeholderId) && !isBlueprintSideSource(editor, row.source))
      .map((row) => finding(
        blueprintRefusedField,
        i18n.t(($) => $.editor.bench.rules.blueprintRefusedField.pin, { label: row.label, blueprint: name(row.pin.placeholderId) }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.copyEditedUnused.summary, { count }),
  // An untouched copy goes with its last use; an edited one stays for the author to keep or delete.
  check: (world) => {
    const edited = [...copiesOf(world).values()].filter(({ copy }) => !isUntouchedCopy(copy));
    if (!edited.length) return [];
    const needs = needsOf(world);
    return edited
      .filter(({ owner, copy }) => !needs.get(owner.id)?.has(copy.blueprintId))
      .map((owned) => {
        const item = copyItem(owned, world);
        return finding(copyEditedUnused, i18n.t(($) => $.editor.bench.rules.copyEditedUnused.message, { name: item.name }), [item]);
      });
  },
};

const copyMissing: Rule = {
  id: 'copy-missing',
  severity: 'warning',
  section: 'entities',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.copyMissing.summary, { count }),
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
        // eslint-disable-next-line i18next/no-literal-string -- editor section id, not text
        const ownerItem = { ...asItem(entity, world), section: 'entities' as const };
        return [finding(
          copyMissing,
          i18n.t(($) => $.editor.bench.rules.copyMissing.message, {
            owner: ownerItem.name, blueprint: placeholderItem(blueprintId, world).name, source: source.name,
          }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderWeightUnknownValue.summary, { count }),
  check: (world) => allPlaceholders(world).flatMap((ph) => {
    const dead = deadWeightKeys(ph);
    if (dead.length === 0) return [];
    const item = placeholderItem(ph.id, world);
    // A dead key names a value id, which says nothing to an author, so the count carries the finding.
    return [finding(
      placeholderWeightUnknownValue,
      dead.length === 1
        ? i18n.t(($) => $.editor.bench.rules.placeholderWeightUnknownValue.one, { name: item.name })
        : i18n.t(($) => $.editor.bench.rules.placeholderWeightUnknownValue.many, { name: item.name, count: dead.length }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.wildcardSingleValue.summary, { count }),
  check: (world) => allPlaceholders(world)
    // One authored value is a Variable, which is supposed to be fixed — only weights can strand a Wildcard.
    .filter((ph) => (ph.values ?? []).length >= 2 && drawableValues(ph).length === 1)
    .map((ph) => {
      const item = placeholderItem(ph.id, world);
      return finding(
        wildcardSingleValue,
        i18n.t(($) => $.editor.bench.rules.wildcardSingleValue.message, { name: item.name, value: drawableValues(ph)[0].text }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderSlotMiss.summary, { count }),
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
        i18n.t(($) => $.editor.bench.rules.placeholderSlotMiss.message, { name: item.name, slot: asked }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderDanglingReference.summary, { count }),
  check: (world) => {
    const known = new Set(allPlaceholders(world).map((p) => p.id));
    const gone = (id: string) => !known.has(id);
    const drilledIntoNothing = (token: PlaceholderToken) =>
      (token.path ?? []).some((segment) => segment.kind === 'val' && gone(segment.ref));
    const inValues = allPlaceholders(world).flatMap((ph) => {
      const item = placeholderItem(ph.id, world);
      return placeholderValueTexts(ph)
        .flatMap(chipTokens)
        .filter((token) => gone(token.id) || drilledIntoNothing(token))
        .map(() => finding(
          placeholderDanglingReference,
          i18n.t(($) => $.editor.bench.rules.placeholderDanglingReference.inValue, { name: item.name }),
          [item],
        ));
    });
    const inText = chipOwners(world).flatMap((owner) => owner.texts
      .flatMap(chipTokens)
      .filter(drilledIntoNothing)
      .map(() => {
        const item = owner.item();
        return finding(placeholderDanglingReference, i18n.t(($) => $.editor.bench.rules.placeholderDanglingReference.inPath, { name: item.name }), [item]);
      }));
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderReferenceCycle.summary, { count }),
  check: (world) => {
    const placeholders = allPlaceholders(world);
    return referenceCycles(placeholders).map((ring) => {
      const items = ring.map((id) => placeholderItem(id, world));
      const message = items.length === 1
        ? i18n.t(($) => $.editor.bench.rules.placeholderReferenceCycle.self, { name: items[0].name })
        : i18n.t(($) => $.editor.bench.rules.placeholderReferenceCycle.loop, { names: listNames(items.map((i) => quote(i.name))) });
      return finding(placeholderReferenceCycle, message, items);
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderEmptyRecord.summary, { count }),
  // Never a Wildcard: one of those showing nothing is one empty value in a pool, which is the author's business.
  check: (world) => {
    const rounds = probeRounds(world);
    return allPlaceholders(world)
      .filter((ph) => (ph.values ?? []).length > 0 && !placeholderIsChoice(ph))
      .flatMap((ph) => {
        // eslint-disable-next-line i18next/no-literal-string -- placement id, not text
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
            ? i18n.t(($) => $.editor.bench.rules.placeholderEmptyRecord.object, { name: item.name })
            : i18n.t(($) => $.editor.bench.rules.placeholderEmptyRecord.variable, { name: item.name }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderDuplicateSlot.summary, { count }),
  check: (world) => allPlaceholders(world).flatMap((ph) => {
    const names = placeholderChildren(ph, allPlaceholders(world)).map((child) => child.target.name);
    const repeated = [...new Set(names.filter((name, i) => names.indexOf(name) !== i))];
    if (repeated.length === 0) return [];
    const item = placeholderItem(ph.id, world);
    return [finding(
      placeholderDuplicateSlot,
      i18n.t(($) => $.editor.bench.rules.placeholderDuplicateSlot.message, { name: item.name, slots: listNames(repeated.map(quote)) }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderSharedWeightUnknownValue.summary, { count }),
  check: (world) => {
    const byId = placeholdersById(world);
    return allPlaceholders(world).flatMap((ph) => deadSharedWeights(ph, byId).map(({ original, dead }) => {
      const item = placeholderItem(ph.id, world);
      const from = placeholderItem(original.id, world).name;
      // Dead keys are value ids, which say nothing to an author, so the count carries the finding.
      return finding(
        placeholderSharedWeightUnknownValue,
        dead.length === 1
          ? i18n.t(($) => $.editor.bench.rules.placeholderSharedWeightUnknownValue.one, { name: item.name, original: from })
          : i18n.t(($) => $.editor.bench.rules.placeholderSharedWeightUnknownValue.many, { name: item.name, original: from, count: dead.length }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderOwnerOrphan.summary, { count }),
  check: (world) => staleOwners(world, 'orphan').map((ph) => {
    const item = placeholderItem(ph.id, world);
    return finding(
      placeholderOwnerOrphan,
      i18n.t(($) => $.editor.bench.rules.placeholderOwnerOrphan.message, { name: item.name }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.placeholderOwnerDropped.summary, { count }),
  check: (world) => staleOwners(world, 'dropped').map((ph) => {
    const item = placeholderItem(ph.id, world);
    const owner = placeholderItem(ph.ownerId ?? '', world).name;
    return finding(
      placeholderOwnerDropped,
      i18n.t(($) => $.editor.bench.rules.placeholderOwnerDropped.message, { name: item.name, owner }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.dictionaryKeywordSubstring.summary, { count }),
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
              i18n.t(($) => $.editor.bench.rules.dictionaryKeywordSubstring.message, { name: item.name, keyword, hit, other: otherItem.name }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.dictionaryDisabled.summary, { count }),
  check: (world) => {
    const writes = allScriptCode(world).flatMap(entryEnabledWrites);
    const placeholders = allPlaceholders(world);
    return (world.dictionaries ?? []).flatMap((bookRecord) => {
      if (bookRecord.enabled === false) {
        const item = namedItem(bookRecord.id, bookRecord.name, world);
        // The book is the broader diagnosis, so its entries' own toggles aren't repeated under it.
        return [finding(
          dictionaryDisabled,
          i18n.t(($) => $.editor.bench.rules.dictionaryDisabled.book, { name: item.name }),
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
          return finding(dictionaryDisabled, i18n.t(($) => $.editor.bench.rules.dictionaryDisabled.entry, { name: item.name }), [item]);
        });
    });
  },
};

// ── The world itself ──────────────────────────────────────────────────────────────────────────────────────

/** The world as a finding names it — for rules whose subject has no list row of its own. */
export const worldItem = (world: RuleWorld): FindingItem => ({
  id: 'overview',
  name: describePlaceholders(world.worldOverview?.name ?? '', allPlaceholders(world)).trim() || thisWorld(),
});

const worldEmptySystemPrompt: Rule = {
  id: 'world-empty-system-prompt',
  severity: 'warning',
  section: 'overview',
  summary: () => i18n.t(($) => $.editor.bench.rules.worldEmptySystemPrompt.summary),
  check: (world) => world.worldOverview?.systemPrompt?.trim() ? [] : [finding(
    worldEmptySystemPrompt,
    i18n.t(($) => $.editor.bench.rules.worldEmptySystemPrompt.message),
    [worldItem(world)],
  )],
};

const worldNoReadme: Rule = {
  id: 'world-no-readme',
  severity: 'info',
  section: 'overview',
  summary: () => i18n.t(($) => $.editor.bench.rules.worldNoReadme.summary),
  // An introduction readme counts: the two share one show-on-enter toggle, so either one greets the player.
  check: (world) => world.worldOverview?.readme?.trim() || world.worldOverview?.introReadme?.trim() ? [] : [finding(
    worldNoReadme,
    i18n.t(($) => $.editor.bench.rules.worldNoReadme.message),
    [worldItem(world)],
  )],
};

const weatherNotAllowed: Rule = {
  id: 'weather-not-allowed',
  severity: 'warning',
  section: 'overview',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.weatherNotAllowed.summary, { count }),
  // A kind taken off the allowed list after a pick is skipped at start; the game reads the next level instead.
  check: (world) => {
    const weather = world.worldOverview?.weather;
    // A world with one kind starts in it, whatever a row picks.
    if (!weather || !weatherChanges(weather)) return [];
    const allowed = allowedWeatherKinds(weather);
    const outside = (kind: WeatherKind | undefined): kind is WeatherKind => !!kind && !allowed.includes(kind);
    const out: Finding[] = [];
    // `opening` is the 1-based Opening of `item` the weather belongs to; absent, it is the world's Default Weather.
    const flag = (kind: WeatherKind, item: FindingItem, opening?: number) => out.push(finding(
      weatherNotAllowed,
      opening === undefined
        ? i18n.t(($) => $.editor.bench.rules.weatherNotAllowed.defaultWeather, { weather: WEATHER_LABELS[kind] })
        : i18n.t(($) => $.editor.bench.rules.weatherNotAllowed.opening, { weather: WEATHER_LABELS[kind], index: opening, name: item.name }),
      [item],
    ));
    if (outside(weather.defaultWeather)) flag(weather.defaultWeather, worldItem(world));
    const owners: Array<{ item: FindingItem; openings: Opening[] | undefined }> = [
      { item: worldItem(world), openings: world.worldOverview?.openings },
      ...(world.locations ?? []).map((l) => ({ item: namedItem(l.id, l.name, world, 'locations' as const), openings: l.openings })),
      ...(world.entities ?? []).map((e) => ({ item: asItem(e, world), openings: e.openings })),
    ];
    owners.forEach(({ item, openings }) => (openings ?? []).forEach((opening, i) => {
      if (outside(opening.weather)) flag(opening.weather, item, i + 1);
    }));
    return out;
  },
};

const weatherConditionNotAllowed: Rule = {
  id: 'weather-condition-not-allowed',
  severity: 'warning',
  section: 'overview',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.weatherConditionNotAllowed.summary, { count }),
  // A kind taken off the allowed list leaves its Condition holding for no weather; the other kinds in it still work.
  check: (world) => {
    const allowed = allowedWeatherKinds(world.worldOverview?.weather);
    return worldGates(world).flatMap(({ at, requirements }) => conditionsOf(requirements).flatMap((condition) => {
      if (condition.kind !== 'weather') return [];
      const outside = condition.kinds.filter((kind) => !allowed.includes(kind));
      if (!outside.length) return [];
      const item = gateRecordItem(at, world);
      return [finding(
        weatherConditionNotAllowed,
        outside.length > 1
          ? i18n.t(($) => $.editor.bench.rules.weatherConditionNotAllowed.many, {
            name: item.name, weathers: listNames(outside.map((kind) => WEATHER_LABELS[kind])),
          })
          : i18n.t(($) => $.editor.bench.rules.weatherConditionNotAllowed.one, { name: item.name, weather: WEATHER_LABELS[outside[0]] }),
        [item],
      )];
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.worldOversizedImages.summary, { count }),
  check: (world) => embeddedImageSlots(world)
    .filter(({ overBudget }) => overBudget)
    .map(({ item, url, cap }) => finding(
      worldOversizedImages,
      i18n.t(($) => $.editor.bench.rules.worldOversizedImages.message, { name: item.name, size: formatBytes(dataUrlBytes(url)), budget: formatBytes(cap.maxBytes) }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.imageNotWebp.summary, { count }),
  check: (world) => embeddedImageSlots(world)
    .filter(({ url }) => isConvertibleImage(url))
    .map(({ item, url }) => finding(
      imageNotWebp,
      i18n.t(($) => $.editor.bench.rules.imageNotWebp.message, { name: item.name, format: imageFormatLabel(dataUrlRealMime(url)) }),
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
  summary: (count) => i18n.t(($) => $.editor.bench.rules.imageMislabeled.summary, { count }),
  check: (world) => embeddedImageSlots(world)
    .filter(({ url }) => isMislabeledImage(url))
    .map(({ item, url }) => finding(
      imageMislabeled,
      i18n.t(($) => $.editor.bench.rules.imageMislabeled.message, {
        name: item.name, labeled: imageFormatLabel(dataUrlMime(url)), actual: imageFormatLabel(sniffDataUrlMime(url)),
      }),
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
  entityLocationOrphan, linkConnectionBroken, itemBecomesMissingItem, placeholderPinBroken,
  chipUnknownPlaceholder, placeholderUnused, placeholderPinnedUnused, scriptUnknownStat, scriptUnknownBlueprintOwnerStat, scriptUnknownBody, scriptUnknownMedia, scriptWrongName, scriptDoubtfulName,
  scriptBeforeReadsDelta, scriptTwoWriters,
  entrySecondaryWithoutPrimary, entryInert, entryRegexInvalid,
  noStartingLocation, legacyStartLocation, entityNowhere, entityRowUnreachable, entityNoCodeName,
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
  entityGateMissingTarget, statGateMissingTarget, locationGateMissingTarget, skillRequirementMissingTarget, equipRequirementMissingTarget, imageRuleMissingTarget, entityImagesAllHideable, imageRulePercentZeroSpan, traitLinkRedundant, traitStatNoTarget,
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
  // eslint-disable-next-line no-restricted-syntax -- severity id, not text
  severity: 'error',
  // eslint-disable-next-line no-restricted-syntax -- editor section id, not text
  section: 'stats',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.scriptExecution.summary, { count }),
};

/**
 * The script unknown-name row: a run wrote a placeholder or trait the world lacks, so the write was
 * dropped. Raised from the same explicit action as {@link SCRIPT_EXECUTION}; a warning, because the code
 * still runs and the stat still gets its value.
 */
export const SCRIPT_UNKNOWN_NAME: RuleHead = {
  id: 'script-unknown-name',
  // eslint-disable-next-line no-restricted-syntax -- severity id, not text
  severity: 'warning',
  // eslint-disable-next-line no-restricted-syntax -- editor section id, not text
  section: 'stats',
  advanced: true,
  summary: (count) => i18n.t(($) => $.editor.bench.rules.scriptUnknownName.summary, { count }),
};

/**
 * The publish-size check's row. It is a head without a `check` because the byte count comes from the
 * debounced worker measure, not the synchronous pure pass: `lib/testBench/worldTooLarge` raises its finding
 * from the measured size; it groups and sorts here like any other row.
 */
export const WORLD_TOO_LARGE: RuleHead = {
  id: 'world-too-large',
  // eslint-disable-next-line no-restricted-syntax -- severity id, not text
  severity: 'warning',
  // eslint-disable-next-line no-restricted-syntax -- editor section id, not text
  section: 'media',
  summary: () => i18n.t(($) => $.editor.bench.rules.worldTooLarge.summary),
};

/**
 * The removed-source row: the server gave a definite not-found answer for a source one of this world's
 * copies follows, so the author of that source deleted it. A head without a `check` because the answer
 * comes from a request the author asks for; `lib/testBench/missingSources` raises its findings.
 */
export const SOURCE_NOT_FOUND: RuleHead = {
  id: 'source-not-found',
  // eslint-disable-next-line no-restricted-syntax -- severity id, not text
  severity: 'error',
  // eslint-disable-next-line no-restricted-syntax -- editor section id, not text
  section: 'entities',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.sourceNotFound.summary, { count }),
};

/**
 * The unreachable-source row: the check failed on something other than a not-found answer, so it says only
 * that this attempt could not reach the source. A warning, because installed content stays playable and
 * nothing here is evidence that anything was deleted.
 */
export const SOURCE_UNAVAILABLE: RuleHead = {
  id: 'source-unavailable',
  // eslint-disable-next-line no-restricted-syntax -- severity id, not text
  severity: 'warning',
  // eslint-disable-next-line no-restricted-syntax -- editor section id, not text
  section: 'entities',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.sourceUnavailable.summary, { count }),
};

/**
 * The failure row: a rule that threw or was stopped, so its findings are missing. Its own id keeps it out of
 * Simple mode's fold and off the Fix button, whatever the failed rule is.
 */
export const BENCH_CHECK_FAILED: RuleHead = {
  id: 'bench-check-failed',
  // eslint-disable-next-line no-restricted-syntax -- severity id, not text
  severity: 'error',
  // eslint-disable-next-line no-restricted-syntax -- editor section id, not text
  section: 'overview',
  summary: (count) => i18n.t(($) => $.editor.bench.rules.benchCheckFailed.summary, { count }),
};

/** Everything that can put a row in the Issues list — the live rules plus the on-demand checks. */
const RULE_HEADS: readonly RuleHead[] = [
  ...RULES, TRAIT_GATE_REPORT, BENCH_CHECK_FAILED, SCRIPT_EXECUTION, SCRIPT_UNKNOWN_NAME, WORLD_TOO_LARGE,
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

/** The failure finding for `rule`. Its headline names the check by the rule's own summary, when that builds. */
function failureFinding(rule: RuleHead, kind: CheckFailureKind, error?: unknown): Finding {
  let check: string | null = null;
  try { check = rule.summary(1); } catch { /* the headline goes without the check's name */ }
  const message = kind === 'timed-out'
    ? (check === null
      ? i18n.t(($) => $.editor.bench.rules.benchCheckFailed.timedOutUnnamed)
      : i18n.t(($) => $.editor.bench.rules.benchCheckFailed.timedOut, { check }))
    : (check === null
      ? i18n.t(($) => $.editor.bench.rules.benchCheckFailed.failedUnnamed)
      : i18n.t(($) => $.editor.bench.rules.benchCheckFailed.failed, { check }));
  return {
    ...finding(BENCH_CHECK_FAILED, message, []),
    failedRuleId: rule.id,
    failureKind: kind,
    details: checkFailureDetails(rule.id, kind, error),
  };
}

/* eslint-disable no-restricted-syntax -- dev-only world name markers, not text */
const FORCED_FAILURE = '__benchThrow:';
const FORCED_HANG = '__benchHang:';
/* eslint-enable no-restricted-syntax */

/** How long a forced hang holds its thread: well past the Bench heartbeat. */
const FORCED_HANG_MS = 60_000;

/** A check a DEV world name forces to throw or hang. */
interface ForcedCheck { id: string; hang: boolean }

/** In DEV, the check a world named `__benchThrow:<id>` makes throw, or `__benchHang:<id>` makes hang. */
const forcedCheck = (world: RuleWorld): ForcedCheck | null => {
  const name = world.worldOverview?.name ?? '';
  if (name.startsWith(FORCED_FAILURE)) return { id: name.slice(FORCED_FAILURE.length), hang: false };
  if (name.startsWith(FORCED_HANG)) return { id: name.slice(FORCED_HANG.length), hang: true };
  return null;
};

/** DEV only: throw, or hold the thread past the heartbeat, as `forced` asks for check `id`. */
function forceCheck(forced: ForcedCheck, id: string, world: RuleWorld): void {
  if (forced.id !== id) return;
  if (forced.hang) {
    const until = performance.now() + FORCED_HANG_MS;
    while (performance.now() < until) { /* hold the thread */ }
    return;
  }
  throw new Error(`Forced failure for “${world.worldOverview?.name}”`);
}

const LOG_RULE_TIMES = import.meta.env.DEV && import.meta.env.MODE !== 'test';

/* eslint-disable i18next/no-literal-string -- developer log */
function logRuleTimes(times: [string, number][]): void {
  const total = times.reduce((sum, [, ms]) => sum + ms, 0);
  const slowest = [...times].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, ms]) => `${id} ${ms.toFixed(1)} ms`);
  console.debug(`Test Bench rules: ${total.toFixed(1)} ms; slowest: ${slowest.join(', ')}`);
}
/* eslint-enable i18next/no-literal-string */

const NO_SKIP: ReadonlySet<string> = new Set();

/**
 * Every finding the world raises. No side effects outside DEV timing logs — safe to run on each debounced
 * world change. Each check runs on its own: one that throws gives a failure finding and the rest still
 * report. A check in `skip` does not run and gives a timed-out failure finding. A report runs as a check
 * before the first rule that reads it; when it gives a failure finding, the rules that read it do not run.
 * `onRule` hears each check's id before it runs.
 */
export function runRules(
  world: RuleWorld, skip: ReadonlySet<string> = NO_SKIP, onRule?: (ruleId: string) => void,
): Finding[] {
  const findings: Finding[] = [];
  const forced = import.meta.env.DEV ? forcedCheck(world) : null;
  const times: [string, number][] | null = LOG_RULE_TIMES ? [] : null;
  // Whether each report this pass reached is ready.
  const reports = new Map<RuleReport, boolean>();
  const run = (head: RuleHead, body: () => void): boolean => {
    if (skip.has(head.id)) {
      findings.push(failureFinding(head, 'timed-out'));
      return false;
    }
    onRule?.(head.id);
    const start = times ? performance.now() : 0;
    try {
      if (import.meta.env.DEV && forced) forceCheck(forced, head.id, world);
      body();
      return true;
    } catch (error: unknown) {
      findings.push(failureFinding(head, 'failed', error));
      return false;
    } finally {
      times?.push([head.id, performance.now() - start]);
    }
  };
  for (const rule of RULES) {
    const report = rule.reads;
    if (report) {
      let ready = reports.get(report);
      if (ready === undefined) {
        ready = run(report, () => report.build(world));
        reports.set(report, ready);
      }
      if (!ready) continue;
    }
    run(rule, () => { for (const found of rule.check(world)) findings.push(found); });
  }
  if (times) logRuleTimes(times);
  return findings;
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
  /** Why this world's row has no Fix, shown under the headline. */
  fixOff?: string;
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
      fixable: isRuleFixable(ruleId) && !ruleFindings[0].fixOff,
      fixOff: ruleFindings[0].fixOff,
      newCount: isNew ? ruleFindings.filter(isNew).length : 0,
      items,
      findings: ruleFindings,
    };
  });
  return groups.sort((a, b) =>
    SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity)
    || Number(b.newCount > 0) - Number(a.newCount > 0));
}
