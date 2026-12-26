// Visibility rules in play: which of an entity's, a location's or the Map Background's gallery images the story shows right now.

import type { Base64Data, Entity, GalleryImage, GalleryLink, Item, ItemInstance, LayeredMediaEntry, LayerSettings, MediaList, ConditionOwner, Condition, Requirement, WorldOverview } from '@/types';
import { galleryLinks } from './entityImages';
import { drawableLayered, pictureKey, resolveLayered, type Picture } from './layeredImages';
import { resolveGalleryImage, slotFields } from './mediaList';
import type { LocationImageBearing } from './locationImages';
import { mapImages } from './mapBackground';
import { mapConditions } from './requirements';
import { globalItems, ruleStates, type GateInput, type RequirementState } from './traitGates';
import type { ClauseText } from './conditionClauseWords';
import type { PictureOverride } from './mediaOverrides';

/** One image visible in play, with its slot in the authored gallery. */
export interface VisibleImage {
  slot: number;
  data: Base64Data;
}

/** The images whose rule is empty or has a Requirement that holds, read through `statesOf`, with their slots. */
const visibleBy = (images: readonly GalleryImage[], statesOf: (requirements: Requirement[]) => RequirementState[]): VisibleImage[] =>
  images.flatMap((img, slot) =>
    (!img.requires?.length || statesOf(img.requires).some((requirement) => requirement.holds) ? [{ slot, data: img.data }] : []));

/** One picture visible in play, with its slot in the authored gallery. */
export interface VisiblePicture {
  slot: number;
  data: Picture;
  /** The Mask entry id the picture's slot links, location galleries only. */
  weatherMask?: string;
}

/** A gallery slot that can show: an image's data or a Layered Image, with the link's rule and Weather Mask. */
type GallerySlot = Pick<GalleryImage, 'requires' | 'weatherMask'> & ({ data: Base64Data } | { layered: LayeredMediaEntry });

/** The gallery's slots that can show, in author order. A link naming no image or drawable Layered Image drops. */
const gallerySlots = (links: readonly GalleryLink[], media: MediaList | undefined): GallerySlot[] =>
  links.flatMap((link): GallerySlot[] => {
    const layered = drawableLayered(link, media);
    if (layered) return [{ layered, ...slotFields(link) }];
    const image = resolveGalleryImage(link, media);
    return image ? [image] : [];
  });

/** The slots of `links` that show, in author order, with their pictures: a Layered Image resolves through the same
 *  reader as its link's rule, so an ownerless Condition reads that bearer (Q7). */
const visiblePictures = (
  links: readonly GalleryLink[], media: MediaList | undefined, statesOf: (requirements: Requirement[]) => RequirementState[], layers: LayerSettings | undefined,
): VisiblePicture[] =>
  gallerySlots(links, media).flatMap((slot, i): VisiblePicture[] => {
    if (slot.requires?.length && !statesOf(slot.requires).some((requirement) => requirement.holds)) return [];
    const data = 'layered' in slot ? resolveLayered(slot.layered, media, { statesOf }, layers?.[slot.layered.id]) : slot.data;
    return data ? [{ slot: i, data, ...(slot.weatherMask ? { weatherMask: slot.weatherMask } : {}) }] : [];
  });

/** The slot an override's picture takes among the shown ones. */
export const OVERRIDE_SLOT = -1;

/** The gallery's pictures with a script's override first, an image or a Layered Image, and any rule-visible copy of
 *  it dropped (Q51). Script Layer settings beat the rules (Q10). */
function withPictureOverride(
  links: readonly GalleryLink[], media: MediaList | undefined, statesOf: (requirements: Requirement[]) => RequirementState[], override: PictureOverride | undefined,
): VisiblePicture[] {
  const visible = visiblePictures(links, media, statesOf, override?.layers);
  const entry = override?.id ? media?.[override.id] : undefined;
  const data = entry?.kind === 'image' ? entry.data
    : entry?.kind === 'layered' ? resolveLayered(entry, media, { statesOf }, override?.layers?.[entry.id]) : undefined;
  if (!data) return visible;
  const key = pictureKey(data);
  // The first slot linking the override's entry lends its Weather Mask; none otherwise.
  const weatherMask = links.find((link) => 'mediaId' in link && link.mediaId === override?.id)?.weatherMask;
  return [{ slot: OVERRIDE_SLOT, data, ...(weatherMask ? { weatherMask } : {}) }, ...visible.filter((shown) => pictureKey(shown.data) !== key)];
}

/**
 * The entity's pictures visible in play, in author order, so the first is the primary. A slot with no rule is
 * visible; one with a rule is visible while any Requirement holds, and an unresolved Condition never holds (Q12). A
 * Layered Image resolves for the entity, so its ownerless Conditions read it (Q7). A script's override shows
 * first (Q51).
 */
export function visibleImages(entity: Pick<Entity, 'id' | 'images'>, input: GateInput, media: MediaList | undefined, override?: PictureOverride): VisiblePicture[] {
  return withPictureOverride(galleryLinks(entity), media, (requirements) => ruleStates(input, entity.id, requirements), override);
}

/**
 * A location rule's Requirements as the gate module reads them: a Condition with no owner names the played persona
 * (Q48). One on a global target stays owner-less, so it reads global scope and its text names no owner.
 */
const PERSONA: ConditionOwner = { kind: 'you' };

function locationRuleRequirements(input: GateInput, requirements: readonly Requirement[]): Requirement[] {
  const global = globalItems(input);
  const isGlobal = (condition: Condition & { id: string }) =>
    (condition.kind === 'stat' ? !!input.stats?.global[condition.id] : (condition.kind === 'trait' ? global.traits : global.groups).has(condition.id));
  return mapConditions(requirements, (condition): Condition =>
    ((condition.kind === 'trait' || condition.kind === 'group' || condition.kind === 'stat') && condition.owner === undefined && !isGlobal(condition)
      ? { ...condition, owner: PERSONA } : condition));
}

/** Each Requirement's state of a location image's rule. A location owns nothing, so global scope hosts it. */
export const locationRuleStates = (input: GateInput, requirements: readonly Requirement[], text?: ClauseText) =>
  ruleStates(input, null, locationRuleRequirements(input, requirements), undefined, text);

/** The owner an Item Instance's rule reads for a Condition with no owner (Q67); none while it lies at a location. */
const instanceOwner = (where: ItemInstance['where']): ConditionOwner | null =>
  (where.kind === 'you' ? PERSONA : where.kind === 'entity' ? { kind: 'entity', id: where.id } : null);

/**
 * Each Requirement's state of an item image's rule, for one Item Instance. A Condition with no owner reads the instance's
 * owner, and never holds while the instance lies at a location, Not included (Q67, Q91). An item has no owner of
 * its own, so global scope hosts the rule. `locale` joins the clauses' lists; default: the format locale.
 */
export function itemRuleStates(input: GateInput, instance: Pick<ItemInstance, 'where'>, requirements: readonly Requirement[], locale?: string): RequirementState[] {
  const owner = instanceOwner(instance.where);
  const ownerless = (condition: Condition) => condition.kind !== 'playingAs' && condition.kind !== 'time' && condition.kind !== 'weather' && condition.kind !== 'opening' && condition.owner === undefined;
  const states = ruleStates(input, null, mapConditions(requirements, (condition): Condition =>
    (owner && ownerless(condition) ? { ...condition, owner } as Condition : condition)), locale);
  if (owner) return states;
  return states.map((requirement, i) => {
    const conditions = requirement.conditions.map((c, j) => (ownerless(requirements[i].all[j]) ? { ...c, holds: false } : c));
    return { holds: conditions.every((c) => c.holds), conditions };
  });
}

/** The item's first picture visible for one Item Instance in play, or undefined when none shows. A Layered Image's
 *  ownerless Conditions read the instance's owner (Q7). The instance's override wins (Q49). */
export const visibleItemImage = (
  item: Pick<Item, 'images'>, instance: Pick<ItemInstance, 'where'>, input: GateInput, media: MediaList | undefined, override?: PictureOverride,
): Picture | undefined =>
  withPictureOverride(galleryLinks(item), media, (requirements) => itemRuleStates(input, instance, requirements), override)[0]?.data;

/** The links a location's gallery stores, the pre-gallery background included. */
export const locationLinks = (location: LocationImageBearing): GalleryLink[] =>
  galleryLinks(Array.isArray(location.images) ? { images: location.images } : { image: location.backgroundImage ?? undefined });

/** The location's pictures visible in play, in author order, after a script's override. An unresolved Condition never
 *  holds. A Layered Image's ownerless Conditions read the persona (Q7). */
export const visibleLocationImages = (location: LocationImageBearing, input: GateInput, media: MediaList | undefined, override?: PictureOverride): VisiblePicture[] =>
  withPictureOverride(locationLinks(location), media, (requirements) => locationRuleStates(input, requirements), override);

/** The entry id of the first rule-visible link to an image or a drawable Layered Image in `links`, or undefined (Q52). */
const firstVisibleLink = (links: readonly GalleryLink[], media: MediaList | undefined, statesOf: (requirements: Requirement[]) => RequirementState[]): string | undefined =>
  links.flatMap((link) => ('mediaId' in link && (media?.[link.mediaId]?.kind === 'image' || !!drawableLayered(link, media))
    && (!link.requires?.length || statesOf(link.requires).some((requirement) => requirement.holds)) ? [link.mediaId] : []))[0];

/** The entry the entity's rules show with no override, as a script's `image` reads it. */
export const ruleImageId = (entity: Pick<Entity, 'id' | 'images'>, input: GateInput, media: MediaList | undefined): string | undefined =>
  firstVisibleLink(galleryLinks(entity), media, (requirements) => ruleStates(input, entity.id, requirements));

/** The entry the location's rules show with no override. */
export const locationRuleImageId = (location: LocationImageBearing, input: GateInput, media: MediaList | undefined): string | undefined =>
  firstVisibleLink(Array.isArray(location.images) ? galleryLinks({ images: location.images }) : [], media, (requirements) => locationRuleStates(input, requirements));

/** The entry the item's rules show for one Item Instance with no override. */
export const itemRuleImageId = (item: Pick<Item, 'images'>, instance: Pick<ItemInstance, 'where'>, input: GateInput, media: MediaList | undefined): string | undefined =>
  firstVisibleLink(galleryLinks(item), media, (requirements) => itemRuleStates(input, instance, requirements));

/** The Map Background's images visible in play, in author order. Its Requirements read as a location's do (Q74). */
export const visibleMapImages = (overview: Pick<WorldOverview, 'mapBackground' | 'mediaList'>, input: GateInput): VisibleImage[] =>
  visibleBy(mapImages(overview), (requirements) => locationRuleStates(input, requirements));
