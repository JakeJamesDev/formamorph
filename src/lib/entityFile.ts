import { i18n } from '@/i18n/instance';
import { randomUUID } from "@/lib/uuid";
import type {
  Base64Data, BlueprintOverride, VrmPick, WorldVrmStore, EmbeddedLayeredImage, Entity, GalleryImage, Opening, PortableLayered, Placeholder, PlaceholderPin, LibraryDetails, RequirementOwner, Stat, StatComparison, TraitRow, ItemStatFacet, StatGroup,
  StatLink, Trait, TraitGroup, TraitMode, Script, MorphPin, ColorPin,
  TraitLink, TraitLinkOverrides, TraitRequirement, TraitRequirementRow,
} from '@/types';
import { SCRIPT_TIMINGS } from './scripts';
import { COLOR_CHANNELS } from './avatarLook';
import { readLibraryDetails } from './contentAuthor';
import { rowRegenUnit } from './regenUnits';
import { remintOpeningIds } from './openings';
import { readOpeningKey } from './drawnOpening';
import { WrittenImportError } from './writtenImportError';
import { backupFileMessage, isBackupFile } from './backupFileKind';
import { assertReadable, stampFields } from './contentFormat';
import { WORLD_FILE_KIND, SAVE_FILE_KIND, migrateLibraryEntity } from './version';
import { DICTIONARY_FILE_KIND } from './dictionaryFile';
import type { WorldAssociation } from './compatibleWorlds';
import { readComponentFileLinks, type ComponentFileLinks, type ComponentFileSource } from './componentFileLinks';
import { chipTexts } from './linkedContent';
import { carriedPlaceholders, sharedPlaceholdersUsed } from './placeholderHomes';
import { portablePlaceholders } from './placeholderGroups';
import type { Dictionary, MediaList, OnMap } from '@/types';
import { storedOnMap } from './onMap';
import { embedEntityCard, readEntityCard } from './entityCard';
import { readTavernCard, readTavernJson } from './tavernCard';
import { emptyImportReport, type ImportReport } from './importReport';
import { IMAGE_CAPS, bytesToDataUrl, dataUrlMime, measureDataUrl, optimizeImageDataUrl, optimizeToWebpDataUrl } from './imageOptim';
import { entityPicture } from './entityLook';
import { FLAT_LOSSLESS, pictureFile } from './layeredFlatten';
import { isEmbeddedLayered, mapVariants, readPortableLayered } from './portableLayered';
import { fetchAsDataUrl, isRemoteImage } from './imageSource';
import { morphCardImage } from './morphArtCanvas';
import { portableOwnedStats, type OwnedStatFields } from './portableStats';
import { SELF_ENTITY, portableEnabledGate, portableImages, portableLinkGates, portableOwnedTraits, portableStatGates, type TraitWorld } from './portableTraits';
import { parseSkillIds, skillIdsField } from './skills';
import { carriedBlueprints } from './blueprintTravel';
import { mapConditions, notFlag } from './requirementRows';
import { withEntityRules } from './entityRules';
import { daypartSet, isDaypart } from './gameClock';
import { isWeatherKind, weatherKindSet } from './weather';
import { isQuoteSwatch } from './coref/speakerPalette';
import { itemIdentity } from './items';
import { adoptCarriedVrm, withCarriedVrm, type CarriedVrm, type PortableEntity } from './entityVrmCarry';

/** Discriminator identifying a standalone character card (vs. a world, save, or dictionary file). */
// eslint-disable-next-line no-restricted-syntax -- a file kind id
export const ENTITY_FILE_KIND = 'entity' as const;

/** The text payload embedded in a character-card image. The portrait is the image itself, so `image` is omitted. */
export interface EntityCardData {
  formamorphKind: typeof ENTITY_FILE_KIND;
  format: number;
  appVersion: string;
  name: string;
  author?: string;
  aliases?: string[];
  pronouns?: string;
  /** The pinned quote swatch key. */
  quoteColor?: string;
  /** The Persona mark. A shared persona arrives as a persona. */
  persona?: boolean;
  /** How the map shows the entity; absent = Always. */
  onMap?: OnMap;
  type?: string;
  playerDescription?: string;
  aiDescription?: string;
  aiSummary?: string;
  /** Listing tags. Distinct from `imageTags`, which is the booru string for the image generator. */
  tags?: string[];
  imageTags?: string;
  /** Gallery slots past the first. The primary is the card's own pixels, so only these need carrying in the
   *  text — which is also why a multi-picture card is a much bigger file. A card written before Visibility
   *  rules holds data-URL strings here. */
  extraImages?: (GalleryImage | EmbeddedLayeredImage)[];
  /** The primary's Visibility rule, which has no other home since the primary travels as the card's pixels. */
  primaryImageRequires?: TraitRequirementRow[];
  /** The primary's Media Entry name, for the same reason. */
  primaryImageName?: string;
  /** The primary's rig when it is a Layered Image. The card's pixels then show only its default look (Q12). */
  primaryLayered?: PortableLayered;
  /** The entity's Enabled gate. */
  enabledWhen?: TraitRequirementRow[];
  /** The entity's own placeholders, as they are (see lib/placeholders). A card with no
   *  `sharedPlaceholders` carries everything its chips use here, and reads it all as owned. */
  placeholders?: Placeholder[];
  /** The shared placeholders the entity's chips and its own reach, so they resolve after import. */
  sharedPlaceholders?: Placeholder[];
  /** The blueprints the entity's copies read, so a receiving world can bind each copy (see lib/blueprintTravel). */
  blueprints?: Placeholder[];
  /** The entity's own openings and their weights (see lib/openings). Import mints fresh ids for both. */
  openings?: Opening[];
  openingWeights?: Record<string, number>;
  /** The entity's owned traits and groups (see lib/portableTraits). A requirement out of the entity also
   *  stores its target's name, so a receiving world can bind it. */
  traits?: Trait[];
  traitGroups?: TraitGroup[];
  /** The entity's links, each storing its original's name so a receiving world can bind it. */
  traitLinks?: TraitLink[];
  /** The entity's owned stats and stat groups (see lib/portableStats). */
  stats?: Stat[];
  statGroups?: StatGroup[];
  /** The entity's stat links, each storing its Blueprint's name so a receiving world can bind it. */
  statLinks?: StatLink[];
  /** The entity's Skill ids as they are. One the receiving world lacks does nothing. */
  skills?: string[];
  /** Where this character came from, so an importer can reconnect it (see lib/componentFileLinks). */
  source?: ComponentFileSource;
  /** The worlds this character is offered for, by listing id. Never the worlds themselves. */
  associations?: WorldAssociation[];
  /** The entity's Avatar pick. A library or world pick names an id on the author's device; `vrm` is the file. */
  vrmPick?: VrmPick;
  /** The picked Avatar's file. Import adds it to the Avatar library and points the pick at that record. */
  vrm?: CarriedVrm;
}

/** The card's text fields, stamped with the format their shape needs. `model`/`sound` are intentionally dropped;
 *  of the gallery only the slots past the primary are carried, the primary being the card's own pixels.
 *  `available` is the placeholder pool to resolve the entity's used chips from — the world's combined list
 *  for a world entity, or the entity's own carried pool for a library one. `links` is what the card says
 *  about its source and the worlds it suits; a card written without it says nothing about either. `world` is
 *  the world a world entity's requirements point into, for their names. `media` is a world entity's Media List,
 *  which its gallery links resolve against. */
export function buildEntityCardData(
  entity: PortableEntity,
  available: Placeholder[] = carriedPlaceholders(entity),
  links: ComponentFileLinks = {},
  libraryDetails?: LibraryDetails,
  world?: TraitWorld,
  media?: MediaList,
): EntityCardData {
  // Folders are the world's: a def leaves its folder reference behind.
  const owned = portablePlaceholders(entity.placeholders ?? []);
  const blueprints = portablePlaceholders(carriedBlueprints(entity, available));
  // The blueprints' values, and the copies' reworded ones, reach shared placeholders too.
  const reworded = owned.flatMap((p) => Object.values(p.valueOverrides ?? {}).flatMap((o) => (o.text ? [o.text.value] : [])));
  const shared = portablePlaceholders(sharedPlaceholdersUsed([...chipTexts(entity), ...reworded], [...owned, ...blueprints], available));
  const [primary, ...extras] = portableImages(entity, world, media);
  const enabledWhen = portableEnabledGate(entity, world);
  const gatedStats = portableStatGates(entity, world);
  const linked = portableLinkGates(entity, world);
  const body = {
    name: entity.name,
    ...(libraryDetails?.author ? { author: libraryDetails.author } : {}),
    ...(entity.aliases?.length ? { aliases: entity.aliases } : {}),
    ...(entity.pronouns ? { pronouns: entity.pronouns } : {}),
    ...(entity.quoteColor ? { quoteColor: entity.quoteColor } : {}),
    ...(entity.persona ? { persona: true } : {}),
    ...storedOnMap(entity.onMap),
    ...(entity.type ? { type: entity.type } : {}),
    ...(entity.playerDescription ? { playerDescription: entity.playerDescription } : {}),
    ...(entity.aiDescription ? { aiDescription: entity.aiDescription } : {}),
    ...(entity.aiSummary ? { aiSummary: entity.aiSummary } : {}),
    ...(entity.tags?.length ? { tags: entity.tags } : {}),
    ...(entity.imageTags ? { imageTags: entity.imageTags } : {}),
    ...(extras.length ? { extraImages: extras } : {}),
    ...(primary?.requires?.length ? { primaryImageRequires: primary.requires } : {}),
    ...(primary && isEmbeddedLayered(primary) ? { primaryLayered: primary.layered } : primary?.name ? { primaryImageName: primary.name } : {}),
    ...(enabledWhen ? { enabledWhen } : {}),
    ...(owned.length ? { placeholders: owned } : {}),
    ...(shared.length ? { sharedPlaceholders: shared } : {}),
    ...(blueprints.length ? { blueprints } : {}),
    ...(entity.openings?.length ? { openings: entity.openings } : {}),
    ...(entity.openings?.length && entity.openingWeights && Object.keys(entity.openingWeights).length
      ? { openingWeights: entity.openingWeights } : {}),
    ...portableOwnedTraits(linked, world),
    ...portableOwnedStats(linked, world),
    ...(gatedStats ? { stats: gatedStats } : {}),
    ...skillIdsField(entity.skills ?? []),
    ...(links.source ? { source: links.source } : {}),
    ...(links.associations?.length ? { associations: links.associations } : {}),
    ...(entity.vrmPick ? { vrmPick: entity.vrmPick } : {}),
    ...(entity.vrm ? { vrm: entity.vrm } : {}),
  };
  return { ...stampFields(ENTITY_FILE_KIND, body), ...body };
}

/** A card's Avatar pick and carried file as read, not yet adopted into the Avatar library. */
export interface CardVrmFields {
  vrmPick?: unknown;
  vrm?: unknown;
}

const cardVrmFields = (raw: unknown): CardVrmFields => {
  const { vrmPick, vrm } = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  return { vrmPick, vrm };
};

/** The parsed entity with the card's Avatar pick adopted into the Avatar library. */
export const adoptCardVrm = (entity: Entity, fields: CardVrmFields): Promise<Entity> =>
  adoptCarriedVrm<Entity>({ ...entity, ...fields });

/**
 * Parse an embedded card payload into a NEW entity (fresh id, so importing the same card twice never collides).
 * `pixels`, the card's own picture, leads the gallery as the primary with the card's primary rule; without it
 * the gallery holds only the carried extras. Rejects world/save/dictionary payloads with a targeted message.
 */
export function parseEntityCardData(raw: unknown, pixels?: Base64Data): Entity {
  return parseEntityCard(raw, pixels).entity;
}

/** {@link parseEntityCardData}, with the fresh id each of the card's opening ids became. */
function parseEntityCard(raw: unknown, pixels?: Base64Data): { entity: Entity; openingIds: ReadonlyMap<string, string> } {
  if (!raw || typeof raw !== 'object') throw new WrittenImportError(i18n.t(($) => $.game.entityFile.notEntityCard));
  const kind = (raw as Record<string, unknown>).formamorphKind;
  if (kind === WORLD_FILE_KIND) throw new WrittenImportError(i18n.t(($) => $.game.entityFile.worldFile));
  if (kind === SAVE_FILE_KIND) throw new WrittenImportError(i18n.t(($) => $.game.entityFile.saveFile));
  if (kind === DICTIONARY_FILE_KIND) throw new WrittenImportError(i18n.t(($) => $.game.entityFile.dictionaryFile));
  if (kind !== ENTITY_FILE_KIND) throw new WrittenImportError(i18n.t(($) => $.game.entityFile.notEntityCard));
  assertReadable('entity', raw);
  // The fields below read the file in its current shape, as a Library read does.
  const obj = migrateLibraryEntity(raw as Record<string, unknown>);
  const aliases = Array.isArray(obj.aliases)
    ? (obj.aliases as unknown[]).filter((a): a is string => typeof a === 'string' && !!a.trim())
    : [];
  const tags = Array.isArray(obj.tags)
    ? (obj.tags as unknown[]).filter((t): t is string => typeof t === 'string' && !!t.trim())
    : [];
  const extras = Array.isArray(obj.extraImages) ? (obj.extraImages as unknown[]).flatMap(cardImage) : [];
  const primaryRows = Array.isArray(obj.primaryImageRequires) ? cardRows(obj.primaryImageRequires) : [];
  const primaryName = typeof obj.primaryImageName === 'string' && obj.primaryImageName.trim() ? { name: obj.primaryImageName } : {};
  const primaryRule = primaryRows.length ? { requires: primaryRows } : {};
  // A layered primary rebuilds from its rig; the pixels are only its default look (Q12).
  const rig = cardLayered(obj.primaryLayered);
  const primary: (GalleryImage | EmbeddedLayeredImage)[] = rig ? [{ layered: rig, ...primaryRule }]
    : pixels ? [{ data: pixels, ...primaryName, ...primaryRule }] : [];
  const images = [...primary, ...extras];
  const enabledWhen = Array.isArray(obj.enabledWhen) ? cardRows(obj.enabledWhen) : [];
  const openings = Array.isArray(obj.openings) ? (obj.openings as unknown[]).flatMap(cardOpening) : [];
  const weights = obj.openingWeights && typeof obj.openingWeights === 'object' && !Array.isArray(obj.openingWeights)
    ? Object.fromEntries(Object.entries(obj.openingWeights as Record<string, unknown>)
      .filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1])))
    : undefined;
  const { carried, ids: openingIds } = remintOpeningIds({ openings, openingWeights: weights });
  const entity = withSelfOpeningIds({
    id: randomUUID(),
    name: typeof obj.name === 'string' && obj.name ? obj.name : i18n.t(($) => $.game.entityFile.importedCharacter),
    ...(aliases.length ? { aliases } : {}),
    ...(typeof obj.pronouns === 'string' && obj.pronouns ? { pronouns: obj.pronouns } : {}),
    ...(isQuoteSwatch(obj.quoteColor) ? { quoteColor: obj.quoteColor } : {}),
    ...(obj.persona === true ? { persona: true } : {}),
    ...storedOnMap(obj.onMap),
    ...(typeof obj.type === 'string' && obj.type ? { type: obj.type } : {}),
    ...(typeof obj.playerDescription === 'string' && obj.playerDescription ? { playerDescription: obj.playerDescription } : {}),
    ...(typeof obj.aiDescription === 'string' && obj.aiDescription ? { aiDescription: obj.aiDescription } : {}),
    ...(typeof obj.aiSummary === 'string' && obj.aiSummary ? { aiSummary: obj.aiSummary } : {}),
    ...(tags.length ? { tags } : {}),
    ...(typeof obj.imageTags === 'string' && obj.imageTags ? { imageTags: obj.imageTags } : {}),
    ...(images.length ? { images } : {}),
    ...(enabledWhen.length ? { enabledWhen } : {}),
    // Carried placeholders ride along: the owned ones stay the entity's when it is added to a world, the shared
    // ones merge into the world's list (see `adoptEntityPlaceholders`).
    ...(Array.isArray(obj.placeholders) ? { placeholders: obj.placeholders as Placeholder[] } : {}),
    ...(Array.isArray(obj.sharedPlaceholders) ? { sharedPlaceholders: obj.sharedPlaceholders as Placeholder[] } : {}),
    ...(Array.isArray(obj.blueprints) ? { blueprints: obj.blueprints as Placeholder[] } : {}),
    ...(carried.openings ? { openings: carried.openings } : {}),
    ...(carried.openingWeights ? { openingWeights: carried.openingWeights } : {}),
    ...cardOwnedTraits(obj),
    ...cardOwnedStats(obj),
    ...skillIdsField(parseSkillIds(obj.skills)),
  }, openingIds);
  return { entity, openingIds };
}

/** The entity with each Opening Condition on its own Openings following their fresh ids. */
function withSelfOpeningIds(entity: Entity, ids: ReadonlyMap<string, string>): Entity {
  if (!ids.size) return entity;
  const follow = (req: TraitRequirement): TraitRequirement => (req.kind === 'opening'
    ? { ...req, openings: req.openings.map((k) => (k.ownerId === SELF_ENTITY ? { ...k, openingId: ids.get(k.openingId) ?? k.openingId } : k)) }
    : req);
  const traits = entity.traits?.map((t) => (t.requires ? { ...t, requires: mapConditions(t.requires, follow) } : t));
  return withEntityRules(traits ? { ...entity, traits } : entity, follow);
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const hasIdAndName = (v: unknown): v is Record<string, unknown> & { id: string; name: string } =>
  isRecord(v) && typeof v.id === 'string' && !!v.id && typeof v.name === 'string';

const nameOf = (raw: Record<string, unknown>) => (typeof raw.name === 'string' && raw.name ? { name: raw.name } : {});

function cardOwner(raw: unknown): { owner?: RequirementOwner } {
  if (!isRecord(raw)) return {};
  if (raw.kind === 'you') return { owner: { kind: 'you' } };
  return raw.kind === 'entity' && typeof raw.id === 'string' ? { owner: { kind: 'entity', id: raw.id, ...nameOf(raw) } } : {};
}

// A record, so a new operator fails the compile here until the card reads it.
const STAT_COMPARISONS: Record<StatComparison, true> = { '>': true, '<': true, '>=': true, '<=': true, '=': true, '≠': true };
const isStatComparison = (v: unknown): v is StatComparison => typeof v === 'string' && Object.hasOwn(STAT_COMPARISONS, v);

function cardRequirement(raw: unknown): TraitRequirement[] {
  if (isRecord(raw) && raw.kind === 'time') {
    const dayparts = Array.isArray(raw.dayparts) ? daypartSet(raw.dayparts.filter(isDaypart)) : [];
    return dayparts.length ? [{ kind: 'time', dayparts, ...notFlag(raw.not) }] : [];
  }
  if (isRecord(raw) && raw.kind === 'weather') {
    const kinds = Array.isArray(raw.kinds) ? weatherKindSet(raw.kinds.filter(isWeatherKind)) : [];
    return kinds.length ? [{ kind: 'weather', kinds, ...notFlag(raw.not) }] : [];
  }
  // A card carries only keys on its own Openings. One left with none stays, unresolved, so an import never widens a gate.
  if (isRecord(raw) && raw.kind === 'opening') {
    const openings = Array.isArray(raw.openings) ? raw.openings.flatMap((k) => { const key = readOpeningKey(k); return key?.ownerId === SELF_ENTITY ? [{ ownerId: SELF_ENTITY, openingId: key.openingId }] : []; }) : [];
    return [{ kind: 'opening', openings, ...notFlag(raw.not) }];
  }
  if (!isRecord(raw) || typeof raw.id !== 'string') return [];
  const not = notFlag(raw.not);
  if (raw.kind === 'playingAs') return [{ kind: raw.kind, id: raw.id, ...nameOf(raw), ...not }];
  if (raw.kind === 'option') {
    const { operator, value, valueId } = raw;
    const valueName = typeof raw.valueName === 'string' && raw.valueName ? { valueName: raw.valueName } : {};
    if (operator !== undefined) {
      return isStatComparison(operator) && typeof value === 'number' && Number.isFinite(value)
        ? [{ kind: 'option', id: raw.id, ...nameOf(raw), operator, value }] : [];
    }
    return [{ kind: 'option', id: raw.id, ...nameOf(raw), ...(typeof valueId === 'string' && valueId ? { valueId, ...valueName } : {}), ...not }];
  }
  if (raw.kind === 'stat') {
    const { operator, value, unit } = raw;
    if (!isStatComparison(operator) || typeof value !== 'number' || !Number.isFinite(value) || (unit !== 'raw' && unit !== 'percent')) return [];
    return [{ kind: 'stat', id: raw.id, ...nameOf(raw), ...cardOwner(raw.owner), operator, value, unit, ...not }];
  }
  if (raw.kind === 'item') {
    if (raw.status !== 'owned' && raw.status !== 'equipped') return [];
    const state = typeof raw.state === 'string' ? raw.state.trim() : '';
    const identity = itemIdentity(raw.identity);
    return [{
      kind: 'item', id: raw.id, ...nameOf(raw), ...cardOwner(raw.owner), status: raw.status,
      ...(state && { state }), ...(identity && { identity }), ...not,
    }];
  }
  if (raw.kind !== 'trait' && raw.kind !== 'group') return [];
  return [{ kind: raw.kind, id: raw.id, ...nameOf(raw), ...cardOwner(raw.owner), ...not }];
}

/** A carried rig with each Variant rule read as card rows; null when it is no rig. */
function cardLayered(raw: unknown): PortableLayered | null {
  const rig = raw === undefined ? null : readPortableLayered(raw);
  return rig && mapVariants(rig, ({ requires, ...variant }) => {
    const rows = requires ? cardRows(requires) : [];
    return rows.length ? { ...variant, requires: rows } : variant;
  });
}

/** One carried gallery slot: a data-URL string, a rig, or an image whose rule reads as the card's rows do. */
function cardImage(raw: unknown): (GalleryImage | EmbeddedLayeredImage)[] {
  if (typeof raw === 'string') return raw ? [{ data: raw }] : [];
  if (!isRecord(raw)) return [];
  const requires = Array.isArray(raw.requires) ? cardRows(raw.requires) : [];
  const rig = cardLayered(raw.layered);
  if (rig) return [{ layered: rig, ...(requires.length ? { requires } : {}) }];
  if (typeof raw.data !== 'string' || !raw.data) return [];
  const name = typeof raw.name === 'string' && raw.name.trim() ? { name: raw.name } : {};
  return [{ data: raw.data, ...name, ...(requires.length ? { requires } : {}) }];
}

/** The card's Requirement Rows; a row left with no Condition is dropped. */
function cardRows(raw: unknown[]): TraitRequirementRow[] {
  return raw.flatMap((entry) => {
    const all = isRecord(entry) && Array.isArray(entry.all) ? entry.all.flatMap(cardRequirement) : [];
    return all.length ? [{ all }] : [];
  });
}

/** The record's entries that `read` accepts; absent when none is left. */
function recordOf<V>(raw: unknown, read: (v: unknown) => V | undefined): Record<string, V> | undefined {
  if (!isRecord(raw)) return undefined;
  const out = Object.fromEntries(Object.entries(raw).flatMap(([k, v]) => {
    const value = read(v);
    return value === undefined ? [] : [[k, value] as const];
  }));
  return Object.keys(out).length ? out : undefined;
}

const cardPins = (raw: unknown): PlaceholderPin[] => (Array.isArray(raw) ? raw : []).flatMap((p): PlaceholderPin[] =>
  (isRecord(p) && typeof p.placeholderId === 'string' && typeof p.value === 'string'
    ? [{ placeholderId: p.placeholderId, value: p.value, ...(typeof p.valueId === 'string' ? { valueId: p.valueId } : {}) }]
    : []));

/** A row's target as the card stores it. */
const rowTarget = (row: Record<string, unknown>): { target?: 'global' } => (row.target === 'global' ? { target: 'global' } : {});

const rowFacets: readonly unknown[] = ['value', 'min', 'max', 'regen'] satisfies ItemStatFacet[];

/** A card's trait rows, Stat Changes already moved into them. */
const cardTraitRows = (raw: unknown): TraitRow[] => (Array.isArray(raw) ? raw : []).flatMap((c): TraitRow[] => {
  if (!isRecord(c) || typeof c.id !== 'string') return [];
  if (c.kind === 'trait') return typeof c.traitId === 'string' ? [{ id: c.id, kind: 'trait', traitId: c.traitId }] : [];
  if (c.kind === 'skill') return typeof c.skillId === 'string' ? [{ id: c.id, kind: 'skill', skillId: c.skillId }] : [];
  if (c.kind === 'effect') {
    if (typeof c.effectId !== 'string') return [];
    return [{ id: c.id, kind: 'effect', effectId: c.effectId, ...(typeof c.power === 'number' && c.power > 0 && { power: c.power }) }];
  }
  return c.kind === 'stat' && typeof c.statId === 'string' && typeof c.amount === 'number' && rowFacets.includes(c.facet)
    ? [{ id: c.id, kind: 'stat', statId: c.statId, facet: c.facet as ItemStatFacet, amount: c.amount, ...rowRegenUnit(c), ...rowTarget(c) }]
    : [];
});

/** One override as the card stores it, both sides read through `read`; undefined when either side is not one. */
function cardOverride<V>(raw: unknown, read: (v: unknown) => V | undefined): BlueprintOverride<V> | undefined {
  if (!isRecord(raw)) return undefined;
  const value = read(raw.value);
  const blueprint = read(raw.blueprint);
  return value !== undefined && blueprint !== undefined ? { value, blueprint } : undefined;
}

const cardBoolean = (v: unknown) => (typeof v === 'boolean' ? v : undefined);
// A record, so a new mode fails the compile here until the card reads it.
const TRAIT_MODES: Record<TraitMode, true> = { alwaysOn: true, hidden: true };
const isTraitMode = (v: unknown): v is TraitMode => typeof v === 'string' && Object.hasOwn(TRAIT_MODES, v);
const cardMode = (v: unknown) => (v === 'optional' || isTraitMode(v) ? v : undefined);
const cardList = <T>(read: (raw: unknown[]) => T[]) => (v: unknown) => (Array.isArray(v) ? read(v) : undefined);
const cardRequirements = cardList(cardRows);

const isScriptTiming = (v: unknown): v is (typeof SCRIPT_TIMINGS)[number] => (SCRIPT_TIMINGS as readonly unknown[]).includes(v);
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const cardScripts = (raw: unknown[]): Script[] => raw.flatMap((s): Script[] =>
  (isRecord(s) && typeof s.id === 'string' && s.id && typeof s.code === 'string' && isScriptTiming(s.timing)
    ? [{
      id: s.id, timing: s.timing, code: s.code,
      ...(typeof s.name === 'string' ? { name: s.name } : {}),
      ...(typeof s.order === 'number' && Number.isFinite(s.order) ? { order: s.order } : {}),
    }]
    : []));

const cardMorphPins = (raw: unknown[]): MorphPin[] => raw.flatMap((p): MorphPin[] =>
  (isRecord(p) && typeof p.name === 'string' && p.name && typeof p.value === 'number' && Number.isFinite(p.value)
    ? [{ name: p.name, value: p.value }] : []));

/** The card's color pins; the first for each channel wins. */
const cardColorPins = (raw: unknown[]): ColorPin[] => raw.reduce<ColorPin[]>((out, p) => {
  if (!isRecord(p) || typeof p.color !== 'string' || !HEX_COLOR.test(p.color)) return out;
  const channel = COLOR_CHANNELS.find((c) => c === p.channel);
  return channel && !out.some((q) => q.channel === channel) ? [...out, { channel, color: p.color }] : out;
}, []);

/** A list field read by `read`; absent when it is not a list or nothing in it reads. */
const listField = <K extends string, T>(key: K, raw: unknown, read: (raw: unknown[]) => T[]): Partial<Record<K, T[]>> => {
  const list = Array.isArray(raw) ? read(raw) : [];
  return list.length ? { [key]: list } as Partial<Record<K, T[]>> : {};
};

/** A link's overrides on one trait, each field read in its own shape; undefined when none reads. */
function cardLinkOverrides(raw: unknown): TraitLinkOverrides | undefined {
  if (!isRecord(raw)) return undefined;
  const isDefault = cardOverride(raw.isDefault, cardBoolean);
  const playerToggle = cardOverride(raw.playerToggle, cardBoolean);
  const requires = cardOverride(raw.requires, cardRequirements);
  const placeholderPins = cardOverride(raw.placeholderPins, cardList(cardPins));
  const modifiers = cardOverride(raw.modifiers, cardList(cardTraitRows));
  const mode = cardOverride(raw.mode, cardMode);
  const scripts = cardOverride(raw.scripts, cardList(cardScripts));
  const out: TraitLinkOverrides = {
    ...(isDefault ? { isDefault } : {}),
    ...(mode ? { mode } : {}),
    ...(requires ? { requires } : {}),
    ...(placeholderPins ? { placeholderPins } : {}),
    ...(playerToggle ? { playerToggle } : {}),
    ...(modifiers ? { modifiers } : {}),
    ...(scripts ? { scripts } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

function cardLink(raw: unknown): TraitLink[] {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !raw.id || typeof raw.originalId !== 'string') return [];
  if (raw.kind !== 'trait' && raw.kind !== 'group') return [];
  const overrides = recordOf(raw.overrides, cardLinkOverrides);
  const keyNames = recordOf(raw.keyNames, (v) => (typeof v === 'string' && v ? v : undefined));
  return [{
    id: raw.id, originalId: raw.originalId, kind: raw.kind,
    originalName: typeof raw.originalName === 'string' ? raw.originalName : '',
    groupId: typeof raw.groupId === 'string' ? raw.groupId : null,
    ...(typeof raw.order === 'number' ? { order: raw.order } : {}),
    ...(overrides ? { overrides } : {}),
    ...(keyNames ? { keyNames } : {}),
  }];
}

/** The card's owned traits, groups and links. Stat effects are read as stored; a stat id the world lacks does nothing. */
function cardOwnedTraits(obj: Record<string, unknown>): Pick<Entity, 'traits' | 'traitGroups' | 'traitLinks'> {
  const traits: Trait[] = (Array.isArray(obj.traits) ? obj.traits : []).filter(hasIdAndName).map((t) => {
    const mode = isTraitMode(t.mode) ? t.mode : undefined;
    return {
      id: t.id,
      name: t.name,
      modifiers: cardTraitRows(t.modifiers),
      ...(typeof t.playerDescription === 'string' ? { playerDescription: t.playerDescription } : {}),
      ...(typeof t.aiDescription === 'string' ? { aiDescription: t.aiDescription } : {}),
      ...(typeof t.groupId === 'string' ? { groupId: t.groupId } : {}),
      ...(typeof t.order === 'number' ? { order: t.order } : {}),
      ...(t.isDefault === true ? { isDefault: true } : {}),
      ...(t.playerToggle === true ? { playerToggle: true } : {}),
      ...listField('placeholderPins', t.placeholderPins, cardPins),
      ...listField('requires', t.requires, cardRows),
      ...(mode ? { mode } : {}),
      ...listField('scripts', t.scripts, cardScripts),
      ...listField('morphPins', t.morphPins, cardMorphPins),
      ...listField('colorPins', t.colorPins, cardColorPins),
    };
  });
  const traitGroups: TraitGroup[] = (Array.isArray(obj.traitGroups) ? obj.traitGroups : []).filter(hasIdAndName).map((g) => ({
    id: g.id,
    name: g.name,
    parentId: typeof g.parentId === 'string' ? g.parentId : null,
    ...(typeof g.playerDescription === 'string' ? { playerDescription: g.playerDescription } : {}),
    ...(typeof g.aiDescription === 'string' ? { aiDescription: g.aiDescription } : {}),
    ...(g.aiVisible === false ? { aiVisible: false } : {}),
    ...(typeof g.order === 'number' ? { order: g.order } : {}),
    ...(typeof g.minPicks === 'number' ? { minPicks: g.minPicks } : {}),
    ...(typeof g.maxPicks === 'number' ? { maxPicks: g.maxPicks } : {}),
  }));
  const traitLinks = (Array.isArray(obj.traitLinks) ? obj.traitLinks : []).flatMap(cardLink);
  return {
    ...(traits.length ? { traits } : {}),
    ...(traitGroups.length ? { traitGroups } : {}),
    ...(traitLinks.length ? { traitLinks } : {}),
  };
}

/** The card's owned stats, groups and links, each list kept to the records it can hold. A card with none reads
 *  as an entity with none. */
function cardOwnedStats(obj: Record<string, unknown>): OwnedStatFields {
  const { stats: s, statGroups: g, statLinks: l } = obj as OwnedStatFields;
  // Each stat's Enabled rows are kept to the Conditions a card can hold, as the entity's own are.
  const gated = s?.map((stat) => {
    const raw: unknown = stat.enabledWhen;
    if (raw === undefined) return stat;
    const { enabledWhen: _raw, ...rest } = stat;
    const rows = Array.isArray(raw) ? cardRows(raw) : [];
    return rows.length ? { ...rest, enabledWhen: rows } : rest;
  });
  return { ...(gated ? { stats: gated } : {}), ...(g ? { statGroups: g } : {}), ...(l ? { statLinks: l } : {}) };
}

/** One card row as an opening, or nothing when it is not one. An unknown kind reads as a Player Action. The
 *  id is kept only so the weights can follow it through the re-mint. */
function cardOpening(raw: unknown): Opening[] {
  if (!raw || typeof raw !== 'object') return [];
  const row = raw as Record<string, unknown>;
  if (typeof row.text !== 'string') return [];
  return [{
    id: typeof row.id === 'string' && row.id ? row.id : randomUUID(),
    ...(typeof row.name === 'string' && row.name.trim() ? { name: row.name.trim() } : {}),
    text: row.text,
    kind: row.kind === 'narration' ? 'narration' : 'action',
    ...(row.self === true ? { self: true } : {}),
    ...(isDaypart(row.time) ? { time: row.time } : {}),
    ...(isWeatherKind(row.weather) ? { weather: row.weather } : {}),
  }];
}

/** A portrait as the pixels a card carries: downloaded, and in WebP. */
export async function asCardPixels(picture: string): Promise<string> {
  // A card is its pixels, so a linked portrait has to be downloaded here. Deliberately not falling back to
  // the generated placeholder: shipping a card with the wrong face is worse than a failure the author can act on.
  let imageUrl = isRemoteImage(picture) ? await fetchAsDataUrl(picture, IMAGE_CAPS.entity) : picture;
  // Force WebP even if it comes out larger than the source: the card embeds its metadata in a WebP chunk, so
  // a PNG/JPEG portrait (which the size-optimizing path would keep for an already-small image) is unusable.
  if (dataUrlMime(imageUrl) !== 'image/webp') imageUrl = await optimizeToWebpDataUrl(imageUrl, IMAGE_CAPS.entity);
  if (dataUrlMime(imageUrl) !== 'image/webp') throw new Error(i18n.t(($) => $.shared.entityFile.portraitNotWebp));
  return imageUrl;
}

/**
 * Encode an entity as a shareable WebP character card: its portrait carrying the text fields in a metadata chunk.
 * Entities without a portrait get Morph art so export always yields a valid image. The card carries the picked
 * Avatar's file; `vrmStore` and `media` are the world's Avatar store and Media List, for a world entity.
 */
export async function exportEntityCard(
  entity: PortableEntity, available?: Placeholder[], links: ComponentFileLinks = {}, libraryDetails?: LibraryDetails, world?: TraitWorld,
  vrmStore?: WorldVrmStore, media?: MediaList,
): Promise<Blob> {
  // The art follows the listing, else the library item, so a card matches the tile it came from.
  const primary = entityPicture(entity, media);
  let imageUrl = (primary && await pictureFile(primary, undefined, FLAT_LOSSLESS)) || await morphCardImage(
    links.source?.sourceId || links.source?.libraryId || entity.id,
    entity.name,
    available ?? carriedPlaceholders(entity),
  );
  imageUrl = await asCardPixels(imageUrl);
  const { w, h } = await measureDataUrl(imageUrl);
  const bytes = new Uint8Array(await (await fetch(imageUrl)).arrayBuffer());
  const card = embedEntityCard(bytes, JSON.stringify(buildEntityCardData(await withCarriedVrm(entity, vrmStore), available, links, libraryDetails, world, media)), { w, h });
  return new Blob([card], { type: 'image/webp' });
}

/** Read a character-card image file back into an entity, using the card's own pixels as its portrait. */
export async function importEntityCard(file: File): Promise<Entity> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const json = readEntityCard(bytes);
  if (!json) throw new WrittenImportError(i18n.t(($) => $.game.entityFile.notFormamorphCard));
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new WrittenImportError(i18n.t(($) => $.game.entityFile.cardCorrupted));
  }
  return adoptCardVrm(parseEntityCardData(raw, bytesToDataUrl(bytes, 'image/webp')), cardVrmFields(raw));
}

/**
 * Import a WebP, SillyTavern PNG, or SillyTavern JSON card with optional lorebook and library metadata.
 * Image cards use their pixels as the portrait; JSON cards keep their avatar URL. A Formamorph card adopts its
 * Avatar into the Avatar library, unless `deferVrm` asks for its fields back in `vrm` for `adoptCardVrm` later.
 */
/** Whether `text` parses to a backup; read only after the card read failed. */
function isBackupText(text: string): boolean {
  try { return isBackupFile(JSON.parse(text)); } catch { return false; }
}

export async function importCharacterFile(
  file: File,
  { deferVrm = false }: { deferVrm?: boolean } = {},
): Promise<{
  entity: Entity; book: Dictionary | null; links: ComponentFileLinks; libraryDetails?: LibraryDetails; vrm?: CardVrmFields;
  /** What the card lost; `bookReport` is what its book lost. */
  report: ImportReport; bookReport: ImportReport;
  /** A Formamorph card's opening ids, each mapped to the fresh id the entity holds. */
  openingIds?: ReadonlyMap<string, string>;
}> {
  if (file.type === 'application/json' || /\.json$/i.test(file.name)) {
    const text = await file.text();
    const tavern = readTavernJson(text);
    if (!tavern) throw new WrittenImportError(isBackupText(text) ? backupFileMessage() : i18n.t(($) => $.game.entityFile.notTavernJson));
    return { ...tavern, links: {} };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());

  const cardJson = readEntityCard(bytes);
  if (cardJson) {
    let raw: unknown;
    try {
      raw = JSON.parse(cardJson);
    } catch {
      throw new WrittenImportError(i18n.t(($) => $.game.entityFile.cardCorrupted));
    }
    const { entity: parsed, openingIds } = parseEntityCard(raw, bytesToDataUrl(bytes, 'image/webp'));
    const read = {
      book: null, links: readComponentFileLinks(raw), libraryDetails: readLibraryDetails(raw),
      report: emptyImportReport(), bookReport: emptyImportReport(), openingIds,
    };
    return deferVrm
      ? { entity: parsed, vrm: cardVrmFields(raw), ...read }
      : { entity: await adoptCardVrm(parsed, cardVrmFields(raw)), ...read };
  }

  const tavern = readTavernCard(bytes);
  if (tavern) {
    // The PNG's pixels are the portrait; re-encode to WebP to match how entity images are stored.
    tavern.entity.images = [{ data: await optimizeImageDataUrl(bytesToDataUrl(bytes, 'image/png'), IMAGE_CAPS.entity) }];
    // A foreign card carries no relationships of ours.
    return { ...tavern, links: {} };
  }

  throw new WrittenImportError(i18n.t(($) => $.game.entityFile.notAnyCard));
}
